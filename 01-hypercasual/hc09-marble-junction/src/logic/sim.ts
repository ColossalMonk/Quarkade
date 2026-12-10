// Marble Junction simulation (DESIGN.md §4-5). A track is a graph: the hopper drops marbles onto
// edges (straight wooden chutes); at a switch a marble takes the way the switch points; joins and
// lifts pass it on; a cup catches it (right if its colour matches). Paint gates on an edge recolour
// any marble that rolls through.
//
// Fixed-step (60 Hz) and deterministic: the game, the generator's fairness check and the selftest
// all step this same module, so what's checked is exactly what's played.

export type LevelTag = "tutorial" | "normal" | "breather" | "tricky" | "grand" | "daily" | "custom";
export type NodeKind = "hopper" | "switch" | "join" | "lift" | "cup";

/** Colour index for a clear (unpainted) marble. */
export const CLEAR = 8;
export const STEP = 1 / 60;
/** Lifts carry marbles a little slower than they roll. */
export const LIFT_SPEED = 0.7;

export interface NodeDef {
  k: NodeKind;
  x: number;
  y: number;
  /** Cup colour. */
  c?: number;
  /** Switch: flip-flop (turns by itself after each marble). */
  auto?: 1;
  /** Switch: the way it starts pointing (index into its outgoing edges, left to right). */
  s?: number;
}

export interface EdgeDef {
  a: number;
  b: number;
  /** Paint gate: marbles leave this edge in this colour. */
  paint?: number;
  /** A lift (carries marbles upwards). */
  lift?: 1;
}

export interface MarbleDef {
  /** Colour (CLEAR for a clear marble). */
  c: number;
  /** Drop time in seconds (on the drop clock). */
  t: number;
  /** Hopper node. */
  h: number;
}

/** A planned tap: [time in seconds, switch node]. */
export type Tap = [number, number];

export interface LevelDef {
  n: number;
  nodes: NodeDef[];
  edges: EdgeDef[];
  marbles: MarbleDef[];
  /** Rolling speed in track units per second. */
  speed: number;
  /** The reaction window the level was checked against (seconds). */
  window: number;
  /** A tap schedule that sorts every marble (from the fairness check). */
  plan: Tap[];
  d: number;
  tag: LevelTag;
}

export interface Marble {
  id: number;
  c: number;
  /** Original colour (for Catch Net re-drops). */
  c0: number;
  /** Drop time on the drop clock. */
  t: number;
  h: number;
  /** Current edge; -1 waiting in the hopper; -2 done. */
  edge: number;
  dist: number;
  result: "" | "right" | "wrong";
}

export interface Run {
  def: LevelDef;
  /** Simulation time (seconds). */
  t: number;
  /** Drop clock (stops while the hopper is held). */
  clock: number;
  holdLeft: number;
  marbles: Marble[];
  /** Switch states by node (other nodes are 0). */
  sw: number[];
  right: number;
  wrong: number;
  /** Right cups in a row (for the streak bonus). */
  streak: number;
  bestStreak: number;
}

export type SimEvent =
  | { t: "drop"; m: number }
  | { t: "pass"; m: number; node: number; out: number }
  | { t: "flip"; node: number; state: number; auto: boolean }
  | { t: "paint"; m: number; c: number }
  | { t: "land"; m: number; node: number; ok: boolean };

// ---------------------------------------------------------------- graph helpers

const outsCache = new WeakMap<LevelDef, number[][]>();

/** Outgoing edge ids per node, left to right by the far end's x. */
export function outs(def: LevelDef): number[][] {
  let o = outsCache.get(def);
  if (!o || o.length !== def.nodes.length) {
    o = def.nodes.map(() => [] as number[]);
    def.edges.forEach((e, i) => o![e.a].push(i));
    for (const list of o) list.sort((p, q) => def.nodes[def.edges[p].b].x - def.nodes[def.edges[q].b].x);
    outsCache.set(def, o);
  }
  return o;
}

export function edgeLen(def: LevelDef, e: number): number {
  const ed = def.edges[e];
  const a = def.nodes[ed.a];
  const b = def.nodes[ed.b];
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function edgeSpeed(def: LevelDef, e: number): number {
  return def.speed * (def.edges[e].lift ? LIFT_SPEED : 1);
}

export const switches = (def: LevelDef) => def.nodes.map((nd, i) => (nd.k === "switch" ? i : -1)).filter((i) => i >= 0);

// ---------------------------------------------------------------- setup

export function newRun(def: LevelDef): Run {
  const order = def.marbles.map((m, i) => ({ m, i })).sort((p, q) => p.m.t - q.m.t || p.i - q.i);
  return {
    def,
    t: 0,
    clock: 0,
    holdLeft: 0,
    marbles: order.map(({ m }, id) => ({ id, c: m.c, c0: m.c, t: m.t, h: m.h, edge: -1, dist: 0, result: "" })),
    sw: def.nodes.map((nd) => (nd.k === "switch" ? (nd.s ?? 0) : 0)),
    right: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0,
  };
}

export function cloneRun(r: Run): Run {
  return { ...r, marbles: r.marbles.map((m) => ({ ...m })), sw: r.sw.slice() };
}

// ---------------------------------------------------------------- input

/** Flip a switch to its next way. */
export function tap(r: Run, node: number, ev?: SimEvent[]): boolean {
  if (r.def.nodes[node]?.k !== "switch") return false;
  const n = outs(r.def)[node].length;
  r.sw[node] = (r.sw[node] + 1) % n;
  ev?.push({ t: "flip", node, state: r.sw[node], auto: false });
  return true;
}

/** Hold power-up: the hopper stops dropping for a while. */
export function hold(r: Run, seconds: number): void {
  r.holdLeft = Math.max(r.holdLeft, seconds);
}

/** Magnet power-up: a rolling marble goes straight into its cup (counts as right). */
export function magnet(r: Run, id: number, ev?: SimEvent[]): boolean {
  const m = r.marbles[id];
  if (!m || m.edge < 0) return false;
  const cup = r.def.nodes.findIndex((nd) => nd.k === "cup" && nd.c === m.c);
  land(r, m, cup, true, ev);
  return true;
}

/** Catch Net: a marble that went wrong goes back to the hopper, to drop again soon. */
export function requeue(r: Run, id: number, delay = 0.6): void {
  const m = r.marbles[id];
  m.edge = -1;
  m.dist = 0;
  m.result = "";
  m.t = r.clock + delay;
  r.wrong = Math.max(0, r.wrong - 1);
}

function land(r: Run, m: Marble, node: number, ok: boolean, ev?: SimEvent[]): void {
  m.edge = -2;
  m.result = ok ? "right" : "wrong";
  if (ok) {
    r.right++;
    r.streak++;
    r.bestStreak = Math.max(r.bestStreak, r.streak);
  } else {
    r.wrong++;
    r.streak = 0;
  }
  ev?.push({ t: "land", m: m.id, node, ok });
}

// ---------------------------------------------------------------- the step

/** Advance one fixed step (1/60 s). */
export function step(r: Run, ev?: SimEvent[]): void {
  const def = r.def;
  const o = outs(def);
  r.t += STEP;
  if (r.holdLeft > 0) r.holdLeft = Math.max(0, r.holdLeft - STEP);
  else r.clock += STEP;
  // Drops.
  for (const m of r.marbles) {
    if (m.edge !== -1 || m.t > r.clock) continue;
    m.edge = o[m.h][0];
    m.dist = 0;
    ev?.push({ t: "drop", m: m.id });
  }
  // Rolling.
  for (const m of r.marbles) {
    if (m.edge < 0) continue;
    m.dist += edgeSpeed(def, m.edge) * STEP;
    for (let guard = 0; guard < 8; guard++) {
      const len = edgeLen(def, m.edge);
      if (m.dist < len) break;
      const over = m.dist - len;
      const ed = def.edges[m.edge];
      if (ed.paint !== undefined && m.c !== ed.paint) {
        m.c = ed.paint;
        ev?.push({ t: "paint", m: m.id, c: m.c });
      }
      const node = ed.b;
      const nd = def.nodes[node];
      if (nd.k === "cup") {
        land(r, m, node, m.c === nd.c, ev);
        break;
      }
      let out = 0;
      if (nd.k === "switch") {
        out = r.sw[node];
        ev?.push({ t: "pass", m: m.id, node, out });
        if (nd.auto) {
          r.sw[node] = (r.sw[node] + 1) % o[node].length;
          ev?.push({ t: "flip", node, state: r.sw[node], auto: true });
        }
      }
      // Speed changes on lifts: keep the time left over, not the distance.
      const nextEdge = o[node][out];
      const scale = edgeSpeed(def, nextEdge) / edgeSpeed(def, m.edge);
      m.edge = nextEdge;
      m.dist = over * scale;
    }
  }
}

export const isDone = (r: Run) => r.marbles.every((m) => m.edge === -2);
export const marblesLeft = (r: Run) => r.marbles.filter((m) => m.edge !== -2).length;
export const rolling = (r: Run) => r.marbles.filter((m) => m.edge >= 0).length;

/** Where a marble is (track units), for drawing. Waiting marbles return null. */
export function marblePos(r: Run, m: Marble): { x: number; y: number } | null {
  if (m.edge < 0) return null;
  const ed = r.def.edges[m.edge];
  const a = r.def.nodes[ed.a];
  const b = r.def.nodes[ed.b];
  const f = Math.min(1, m.dist / Math.max(1e-6, edgeLen(r.def, m.edge)));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
