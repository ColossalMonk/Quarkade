// Marble Junction level generator, fairness check, difficulty score and curve (DESIGN.md §5).
//
// 1. Lay out the run: a random tree of switches from the hopper down to a row of cups (an in-order
//    layout, so chutes never cross); adjacent leaves of one colour share a cup. Twists are placed on
//    it: flip-flops, a second tree with its own hopper, paint gates on the way into a cup (for clear
//    marbles), three-way turntables, and a lift from the bottom-left back up to the hopper.
// 2. Route every marble: the shortest way from its hopper to a cup of its colour.
// 3. Check fairness: for each switch, every change of way between two marbles must leave at least the
//    band's reaction window, and one human-paced tap at a time (earliest deadline first) must fit.
//    Where it doesn't, later drops are pushed back until it does.
// 4. Replay the resulting tap plan with the real simulation; every marble must land right.

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import type { EdgeDef, LevelDef, LevelTag, MarbleDef, NodeDef, Tap } from "./sim.ts";
import { CLEAR, edgeLen, edgeSpeed, isDone, newRun, outs, rolling, step, tap } from "./sim.ts";

export const GENERATOR_VERSION = "marble-v1";

/** Where each special first appears, alone, in an easier level with a tip. */
export const INTRO = { flipflops: 12, hoppers: 25, paint: 45, turntables: 61, lifts: 91 };

/** Seconds a player needs between two taps. */
export const TAP_GAP = 0.32;
/** A switch can be flipped this long after a marble has passed it. */
const CLEARANCE = 0.18;
/** Taps must land this long before the marble arrives (covers the 60 Hz step). */
const MARGIN = 0.06;
const LEAD = 1.6;
const LX = 1.0;
const LY = 1.05;

// ---------------------------------------------------------------- rhythm

export function tagFor(n: number): LevelTag {
  if (n <= 20) return "tutorial";
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "tricky";
  if (n % 5 === 0) return "breather";
  return "normal";
}

function chapterSlope(n: number): number {
  return -0.2 + (((n - 21) % 10) / 9) * 0.3;
}

// ---------------------------------------------------------------- bands

export interface Band {
  leaves: [number, number];
  colors: [number, number];
  marbles: [number, number];
  interval: [number, number];
  window: [number, number];
  speed: [number, number];
  /** Chance the next marble is the same colour as the last. */
  runs: [number, number];
  depth: number;
  flipflops: number;
  hoppers: number;
  paint: number;
  turntables: number;
  lifts: number;
}

export function bandFor(n: number): Band {
  const on = (k: keyof typeof INTRO, v: number) => (n >= INTRO[k] ? v : 0);
  if (n <= 20) return { leaves: [2, 4], colors: [2, 4], marbles: [3, 14], interval: [3.5, 2.4], window: [2.5, 1.8], speed: [1.3, 1.7], runs: [0.35, 0.3], depth: n < 9 ? 2 : 3, flipflops: on("flipflops", 0.35), hoppers: 0, paint: 0, turntables: 0, lifts: 0 };
  if (n <= 44) return { leaves: [3, 5], colors: [3, 4], marbles: [12, 20], interval: [2.4, 2.0], window: [1.8, 1.5], speed: [1.7, 2.0], runs: [0.45, 0.35], depth: 3, flipflops: 0.3, hoppers: on("hoppers", 0.3), paint: 0, turntables: 0, lifts: 0 };
  if (n <= 89) return { leaves: [4, 5], colors: [4, 5], marbles: [16, 26], interval: [2.0, 1.7], window: [1.5, 1.3], speed: [2.0, 2.3], runs: [0.35, 0.3], depth: 3, flipflops: 0.3, hoppers: 0.3, paint: on("paint", 0.4), turntables: on("turntables", 0.35), lifts: 0 };
  if (n <= 200) return { leaves: [4, 6], colors: [4, 6], marbles: [20, 32], interval: [1.7, 1.4], window: [1.3, 1.1], speed: [2.3, 2.6], runs: [0.3, 0.25], depth: 4, flipflops: 0.35, hoppers: 0.35, paint: 0.4, turntables: 0.35, lifts: on("lifts", 0.3) };
  if (n <= 400) return { leaves: [5, 7], colors: [5, 6], marbles: [24, 40], interval: [1.4, 1.1], window: [1.1, 0.9], speed: [2.6, 2.9], runs: [0.25, 0.2], depth: 4, flipflops: 0.4, hoppers: 0.4, paint: 0.45, turntables: 0.4, lifts: 0.35 };
  return { leaves: [4, 7], colors: [4, 6], marbles: [20, 40], interval: [1.6, 1.1], window: [1.2, 0.9], speed: [2.4, 2.9], runs: [0.3, 0.2], depth: 4, flipflops: 0.35, hoppers: 0.35, paint: 0.4, turntables: 0.35, lifts: 0.3 };
}

function bandProgress(n: number): number {
  const edges = [1, 21, 45, 90, 201, 401, 1000];
  for (let i = 0; i < edges.length - 1; i++) if (n < edges[i + 1]) return (n - edges[i]) / (edges[i + 1] - edges[i]);
  return 0.5;
}

// ---------------------------------------------------------------- parameters

export interface GenParams {
  leaves: number;
  colors: number;
  marbles: number;
  interval: number;
  window: number;
  speed: number;
  runs: number;
  depth: number;
  flipflops: number;
  hoppers: number;
  paint: number;
  turntables: number;
  lifts: number;
  need?: keyof typeof INTRO;
}

const lerp = (r: [number, number], t: number) => r[0] + (r[1] - r[0]) * t;

export function paramsFor(n: number, rng: Rng): GenParams {
  const band = bandFor(n);
  const tag = tagFor(n);
  const t = Math.max(0, Math.min(1, bandProgress(n) + (rng.next() - 0.5) * 0.4));
  const tune = tag === "breather" ? -0.35 : tag === "tricky" ? 0.25 : tag === "grand" ? 0.4 : 0;
  const tt = Math.max(0, Math.min(1, t + tune));
  const p: GenParams = {
    leaves: Math.round(lerp(band.leaves, tt)),
    colors: Math.round(lerp(band.colors, tt)),
    marbles: Math.round(lerp(band.marbles, tt)),
    interval: lerp(band.interval, tt),
    window: lerp(band.window, tt),
    speed: lerp(band.speed, tt),
    runs: lerp(band.runs, tt),
    depth: band.depth,
    flipflops: rng.chance(band.flipflops) ? 1 : 0,
    hoppers: rng.chance(band.hoppers) ? 2 : 1,
    paint: rng.chance(band.paint) ? 1 : 0,
    turntables: rng.chance(band.turntables) ? 1 : 0,
    lifts: rng.chance(band.lifts) ? 1 : 0,
  };
  if (tag === "grand") {
    p.leaves = Math.max(p.leaves, 6);
    p.marbles = Math.max(p.marbles, 34);
  }
  for (const [k, lv] of Object.entries(INTRO)) {
    if (n !== lv) continue;
    p.flipflops = k === "flipflops" ? 1 : 0;
    p.hoppers = k === "hoppers" ? 2 : 1;
    p.paint = k === "paint" ? 1 : 0;
    p.turntables = k === "turntables" ? 1 : 0;
    p.lifts = k === "lifts" ? 1 : 0;
    p.need = k as keyof typeof INTRO;
    p.window += 0.2;
    p.interval += 0.2;
  }
  if (p.hoppers === 2) p.leaves = Math.max(4, p.leaves);
  p.colors = Math.min(p.colors, p.leaves, 7);
  return p;
}

// ---------------------------------------------------------------- difficulty

export interface Metrics {
  marbles: number;
  cups: number;
  depth: number;
  interval: number;
  speed: number;
  /** The tightest gap a player gets for a needed flip (seconds). */
  tightest: number;
  onTrack: number;
  specials: number;
}

export function difficultyScore(m: Metrics): number {
  return 0.15 * m.marbles + 0.8 * m.cups + 1.2 * m.depth + 2 * (3.5 - m.interval) + 1.5 * m.speed + 3 * Math.max(0, 2.5 - m.tightest) + 0.4 * m.onTrack + m.specials;
}

export function targetD(n: number): number {
  return 3 + 14 * (1 - Math.exp(-n / 180));
}

export interface Built {
  def: LevelDef;
  metrics: Metrics;
}

// ---------------------------------------------------------------- layout

interface TNode {
  kids: TNode[];
  depth: number;
  x: number;
  colour: number;
  auto: boolean;
  /** This leaf is a lift (back up to the hopper) instead of a cup. */
  lift?: boolean;
}

function buildTree(rng: Rng, leaves: number, maxDepth: number, turntables: boolean): TNode {
  const root: TNode = { kids: [], depth: 0, x: 0, colour: -1, auto: false };
  const leafList = (t: TNode): TNode[] => (t.kids.length ? t.kids.flatMap(leafList) : [t]);
  // Start with the root's children, then split leaves until there are enough.
  const kidsOf = (d: number, k: number) => Array.from({ length: k }, () => ({ kids: [], depth: d, x: 0, colour: -1, auto: false }) as TNode);
  root.kids = kidsOf(1, turntables && rng.chance(0.5) && leaves >= 3 ? 3 : 2);
  for (let guard = 0; leafList(root).length < leaves && guard < 50; guard++) {
    const cands = leafList(root).filter((l) => l.depth < maxDepth);
    if (!cands.length) break;
    const l = rng.pick(cands);
    const k = turntables && rng.chance(0.3) && leafList(root).length + 2 <= leaves ? 3 : 2;
    l.kids = kidsOf(l.depth + 1, k);
  }
  return root;
}

const leavesOf = (t: TNode): TNode[] => (t.kids.length ? t.kids.flatMap(leavesOf) : [t]);
const switchesOf = (t: TNode): TNode[] => (t.kids.length ? [t, ...t.kids.flatMap(switchesOf)] : []);

interface Layout {
  nodes: NodeDef[];
  edges: EdgeDef[];
  hoppers: number[];
  cups: number[];
  /** Hopper node -> colours its tree can reach. */
  reach: Map<number, number[]>;
}

/** Turn one or two trees into nodes and edges. */
function layOut(rng: Rng, trees: TNode[], colours: number[][], p: GenParams): Layout | null {
  const nodes: NodeDef[] = [];
  const edges: EdgeDef[] = [];
  const hoppers: number[] = [];
  const cups: number[] = [];
  const reach = new Map<number, number[]>();
  const maxDepth = Math.max(...trees.flatMap((t) => leavesOf(t).map((l) => l.depth)));
  // Wide runs get taller rows, so they fill a portrait screen.
  const width = trees.reduce((a, t) => a + leavesOf(t).length * LX, 0) + (trees.length - 1) * 0.6 + (p.lifts ? 1.1 : 0);
  const ly = Math.max(LY, Math.min(2.0, (width * 1.3) / (maxDepth + 1.2)));
  const bottom = -maxDepth * ly - 0.35;
  let x0 = p.lifts ? 1.1 : 0;
  trees.forEach((tree, ti) => {
    const leaves = leavesOf(tree);
    // Leaves: colours in left-to-right order; adjacent equal colours share a cup.
    leaves.forEach((l, i) => {
      l.x = x0 + i * LX;
      l.colour = colours[ti][i];
    });
    const setX = (t: TNode): number => (t.kids.length ? (t.x = t.kids.map(setX).reduce((a, b) => a + b, 0) / t.kids.length) : t.x);
    setX(tree);
    const hopper = nodes.length;
    nodes.push({ k: "hopper", x: tree.x, y: 0.95 });
    hoppers.push(hopper);
    // A cup per run of equal colours.
    const cupOf = new Map<TNode, number>();
    for (let i = 0; i < leaves.length; ) {
      if (leaves[i].lift) {
        cupOf.set(leaves[i], nodes.length);
        nodes.push({ k: "lift", x: leaves[i].x, y: bottom });
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < leaves.length && !leaves[j + 1].lift && leaves[j + 1].colour === leaves[i].colour) j++;
      const cx = (leaves[i].x + leaves[j].x) / 2;
      const cup = nodes.length;
      nodes.push({ k: "cup", x: cx, y: bottom, c: leaves[i].colour });
      cups.push(cup);
      for (let k = i; k <= j; k++) cupOf.set(leaves[k], cup);
      i = j + 1;
    }
    const add = (t: TNode): number => {
      if (!t.kids.length) return cupOf.get(t)!;
      const id = nodes.length;
      const n = t.kids.length;
      nodes.push({ k: "switch", x: t.x, y: -t.depth * ly, s: rng.int(0, n - 1), auto: t.auto ? 1 : undefined });
      for (const kid of t.kids) {
        const b = add(kid);
        if (!edges.some((e) => e.a === id && e.b === b)) edges.push({ a: id, b });
      }
      return id;
    };
    const root = add(tree);
    edges.push({ a: hopper, b: root });
    reach.set(hopper, [...new Set(leaves.filter((l) => !l.lift).map((l) => l.colour))]);
    x0 += leaves.length * LX + 0.6;
  });
  // A switch whose ways all go to one cup is pointless: reject the layout.
  const o = new Map<number, Set<number>>();
  for (const e of edges) {
    if (nodes[e.a].k !== "switch") continue;
    if (!o.has(e.a)) o.set(e.a, new Set());
    o.get(e.a)!.add(e.b);
  }
  for (const [, s] of o) if (s.size < 2) return null;
  // Two ways into one cup collapse into one chute: the starting way must be one that exists.
  for (const [i, s] of o) nodes[i].s = (nodes[i].s ?? 0) % s.size;
  return { nodes, edges, hoppers, cups, reach };
}

/** Lift: the lift leaf (bottom-left of the first tree) carries marbles back up to its hopper. */
function addLift(lay: Layout): boolean {
  const hopper = lay.hoppers[0];
  const into = lay.edges.findIndex((e) => e.a === hopper);
  const root = lay.edges[into].b;
  const lift = lay.nodes.findIndex((nd) => nd.k === "lift");
  if (lift < 0) return false;
  const nd = lay.nodes[lift];
  const lx = nd.x - 0.85;
  const bottom = lay.nodes.length;
  lay.nodes.push({ k: "join", x: lx, y: nd.y });
  const top = lay.nodes.length;
  lay.nodes.push({ k: "join", x: lx, y: 0.5 });
  const join = lay.nodes.length;
  lay.nodes.push({ k: "join", x: lay.nodes[root].x, y: 0.5 });
  lay.edges.push({ a: lift, b: bottom }, { a: bottom, b: top, lift: 1 }, { a: top, b: join });
  lay.edges[into] = { a: hopper, b: join };
  lay.edges.push({ a: join, b: root });
  return true;
}

/** Paint gates: a gate on the way into one cup of each painted colour; clear marbles must use it. */
function addPaint(lay: Layout, rng: Rng): number[] {
  const painted: number[] = [];
  const cands = lay.edges.map((e, i) => ({ e, i })).filter(({ e }) => lay.nodes[e.b].k === "cup" && lay.nodes[e.a].k === "switch");
  rng.shuffle(cands);
  const pick = cands[0];
  if (!pick) return painted;
  const c = lay.nodes[pick.e.b].c!;
  pick.e.paint = c;
  painted.push(c);
  return painted;
}

// ---------------------------------------------------------------- routes

interface Hop {
  node: number;
  out: number;
  time: number;
}

/** The shortest way (by time) from a hopper to a cup that a marble of this colour may land in. */
function route(def: LevelDef, hopper: number, colour: number): number[] | null {
  const o = outs(def);
  // Dijkstra over (node, colour) states; lifts cost extra so they are only used if needed.
  const key = (n: number, c: number) => n * 16 + c;
  const best = new Map<number, number>();
  const prev = new Map<number, { k: number; edge: number }>();
  const queue: Array<{ n: number; c: number; d: number }> = [{ n: hopper, c: colour, d: 0 }];
  best.set(key(hopper, colour), 0);
  while (queue.length) {
    queue.sort((a, b) => a.d - b.d);
    const cur = queue.shift()!;
    const nd = def.nodes[cur.n];
    if (nd.k === "cup") {
      if (nd.c !== cur.c) continue;
      const path: number[] = [];
      let k = key(cur.n, cur.c);
      while (prev.has(k)) {
        const p = prev.get(k)!;
        path.unshift(p.edge);
        k = p.k;
      }
      return path;
    }
    for (const e of o[cur.n]) {
      const ed = def.edges[e];
      const c = ed.paint !== undefined && cur.c === CLEAR ? ed.paint : cur.c;
      const d = cur.d + edgeLen(def, e) / edgeSpeed(def, e) + (ed.lift ? 30 : 0);
      const k = key(ed.b, c);
      if (best.has(k) && best.get(k)! <= d) continue;
      best.set(k, d);
      prev.set(k, { k: key(cur.n, cur.c), edge: e });
      queue.push({ n: ed.b, c, d });
    }
  }
  return null;
}

/** The switches a marble passes on its route, with the way it needs and when it arrives. */
function hops(def: LevelDef, path: number[], t0: number): Hop[] {
  const o = outs(def);
  const out: Hop[] = [];
  let t = t0;
  for (let i = 0; i < path.length; i++) {
    const e = path[i];
    t += edgeLen(def, e) / edgeSpeed(def, e);
    const node = def.edges[e].b;
    if (def.nodes[node].k === "switch") out.push({ node, out: o[node].indexOf(path[i + 1]), time: t });
  }
  return out;
}

interface Job {
  node: number;
  release: number;
  deadline: number;
  /** The marble whose arrival is the deadline. */
  m: number;
}

/**
 * The fairness check. Returns the tap plan, or the marble to push back and by how much.
 * Every needed flip gets a window from just after the previous marble passed until just before the
 * next arrives; it must be at least `window` long, and one tap at a time (TAP_GAP apart, earliest
 * deadline first) must fit every window.
 */
function checkFair(def: LevelDef, routes: number[][], window: number): { plan: Tap[]; tightest: number } | { m: number; by: number } {
  const o = outs(def);
  const passes = new Map<number, Array<{ m: number; out: number; time: number }>>();
  def.marbles.forEach((mb, i) => {
    for (const h of hops(def, routes[i], mb.t)) {
      if (!passes.has(h.node)) passes.set(h.node, []);
      passes.get(h.node)!.push({ m: i, out: h.out, time: h.time });
    }
  });
  const jobs: Job[] = [];
  let tightest = 99;
  for (const [node, list] of passes) {
    list.sort((a, b) => a.time - b.time);
    const n = o[node].length;
    let state = def.nodes[node].s ?? 0;
    let release = 0;
    for (const p of list) {
      const taps = (p.out - state + n) % n;
      if (taps > 0) {
        const deadline = p.time - MARGIN;
        const need = window + (taps - 1) * TAP_GAP;
        const span = deadline - release;
        tightest = Math.min(tightest, span);
        if (span < need) return { m: p.m, by: need - span + 0.05 };
        for (let k = 0; k < taps; k++) jobs.push({ node, release, deadline, m: p.m });
      }
      state = p.out;
      if (def.nodes[node].auto) state = (state + 1) % n;
      release = p.time + CLEARANCE;
    }
  }
  // One tap at a time, earliest deadline first.
  jobs.sort((a, b) => a.deadline - b.deadline || a.release - b.release);
  const plan: Tap[] = [];
  let cursor = -TAP_GAP;
  for (const j of jobs) {
    const at = Math.max(j.release + 0.05, cursor + TAP_GAP);
    if (at > j.deadline) return { m: j.m, by: at - j.deadline + 0.05 };
    plan.push([Math.round(at * 1000) / 1000, j.node]);
    cursor = at;
  }
  plan.sort((a, b) => a[0] - b[0]);
  return { plan, tightest };
}

/** Play the tap plan with the real simulation. Returns whether every marble landed right, and the most marbles rolling at once. */
export function replay(def: LevelDef): { ok: boolean; onTrack: number } {
  const r = newRun(def);
  let i = 0;
  let onTrack = 0;
  for (let guard = 0; guard < 60 * 600 && !isDone(r); guard++) {
    while (i < def.plan.length && def.plan[i][0] <= r.t) tap(r, def.plan[i++][1]);
    step(r);
    onTrack = Math.max(onTrack, rolling(r));
  }
  return { ok: isDone(r) && r.wrong === 0, onTrack };
}

/**
 * Route every marble, push drops back until every flip has its reaction window (def.window), store
 * the tap plan, and play it with the real simulation. Returns null if the level can't be made fair.
 */
export function fitLevel(def: LevelDef): { routes: number[][]; tightest: number; onTrack: number } | null {
  const routes: number[][] = [];
  for (const m of def.marbles) {
    const r = route(def, m.h, m.c);
    if (!r) return null;
    routes.push(r);
  }
  let fair: { plan: Tap[]; tightest: number } | null = null;
  for (let iter = 0; iter < 200; iter++) {
    const res = checkFair(def, routes, def.window);
    if ("plan" in res) {
      fair = res;
      break;
    }
    const from = def.marbles[res.m].t;
    for (const m of def.marbles) if (m.t >= from) m.t = Math.round((m.t + res.by) * 100) / 100;
  }
  if (!fair) return null;
  def.plan = fair.plan;
  const rp = replay(def);
  if (!rp.ok) return null;
  return { routes, tightest: fair.tightest, onTrack: rp.onTrack };
}

// ---------------------------------------------------------------- one level

export function makeLevel(n: number, tag: LevelTag, p: GenParams, rng: Rng): Built | null {
  // 1. The trees and their colours.
  const treeLeaves = p.hoppers === 2 ? [Math.ceil(p.leaves / 2), Math.floor(p.leaves / 2)] : [p.leaves];
  const trees = treeLeaves.map((l) => buildTree(rng, Math.max(2, l), p.depth, !!p.turntables));
  if (p.lifts) {
    const left = leavesOf(trees[0])[0];
    left.kids = [
      { kids: [], depth: left.depth + 1, x: 0, colour: -1, auto: false, lift: true },
      { kids: [], depth: left.depth + 1, x: 0, colour: -1, auto: false },
    ];
  }
  if (p.flipflops) {
    const sws = trees.flatMap(switchesOf);
    rng.shuffle(sws);
    for (let i = 0; i < Math.max(1, Math.round(sws.length / 3)); i++) sws[i].auto = true;
  }
  const palette = [0, 1, 2, 3, 4, 5, 6, 7];
  rng.shuffle(palette);
  const colours = palette.slice(0, p.colors);
  const leafColours = trees.map((t, ti) => {
    const ls = leavesOf(t).filter((l) => !l.lift);
    // Each tree gets a share of the colours (two trees may share one); runs make shared cups.
    const own = p.hoppers === 2 ? (ti === 0 ? colours.slice(0, Math.ceil(colours.length / 2) + 1) : colours.slice(Math.floor(colours.length / 2))) : colours;
    const pickFrom = own.slice(0, Math.min(own.length, ls.length));
    const seq = pickFrom.slice();
    while (seq.length < ls.length) seq.push(rng.pick(pickFrom));
    // Keep equal colours side by side.
    seq.sort((a, b) => pickFrom.indexOf(a) - pickFrom.indexOf(b));
    const blocks: number[][] = [];
    for (const c of seq) {
      if (blocks.length && blocks[blocks.length - 1][0] === c) blocks[blocks.length - 1].push(c);
      else blocks.push([c]);
    }
    rng.shuffle(blocks);
    const flat = blocks.flat();
    // Lift leaves take no colour.
    return leavesOf(t).map((l) => (l.lift ? -1 : flat.shift()!));
  });
  const lay = layOut(rng, trees, leafColours, p);
  if (!lay) return null;
  if (p.lifts && !addLift(lay)) return null;
  const painted = p.paint ? addPaint(lay, rng) : [];
  const def: LevelDef = { n, nodes: lay.nodes, edges: lay.edges, marbles: [], speed: Math.round(p.speed * 100) / 100, window: Math.round(p.window * 100) / 100, plan: [], d: 0, tag };
  // 2. The marbles: runs of a colour, clear marbles where there's paint.
  let t = LEAD;
  let last = -1;
  for (let i = 0; i < p.marbles; i++) {
    const h = lay.hoppers[lay.hoppers.length === 2 ? rng.int(0, 1) : 0];
    const can = lay.reach.get(h)!.filter((c) => lay.cups.some((cu) => lay.nodes[cu].c === c));
    let c = last >= 0 && can.includes(last) && rng.chance(p.runs) ? last : rng.pick(can);
    if (painted.length && rng.chance(0.22) && i > 0) c = CLEAR;
    def.marbles.push({ c, t: Math.round(t * 100) / 100, h });
    last = c;
    t += p.interval * (0.85 + rng.next() * 0.3);
  }
  if (painted.length && !def.marbles.some((m) => m.c === CLEAR)) def.marbles[def.marbles.length - 1].c = CLEAR;
  // 3-5. Routes, fairness and the replay.
  const fit = fitLevel(def);
  if (!fit) return null;
  const { routes, tightest, onTrack } = fit;
  // Enough to do: at least one flip for every three marbles.
  if (def.plan.length < Math.ceil(def.marbles.length / 3)) return null;
  if (p.need === "flipflops" && !def.nodes.some((nd) => nd.auto)) return null;
  if (p.need === "turntables" && !def.nodes.some((nd, i) => nd.k === "switch" && outs(def)[i].length === 3)) return null;
  const sws = def.nodes.map((nd, i) => (nd.k === "switch" ? i : -1)).filter((i) => i >= 0);
  const depth = routes.reduce((a, r) => a + r.filter((e) => def.nodes[def.edges[e].b].k === "switch").length, 0) / routes.length;
  const span = def.marbles[def.marbles.length - 1].t - def.marbles[0].t;
  const metrics: Metrics = {
    marbles: def.marbles.length,
    cups: lay.cups.length,
    depth: Math.round(depth * 100) / 100,
    interval: Math.round((span / Math.max(1, def.marbles.length - 1)) * 100) / 100,
    speed: def.speed,
    tightest: Math.round(tightest * 100) / 100,
    onTrack,
    specials: 0.4 * def.nodes.filter((nd) => nd.auto).length + (lay.hoppers.length === 2 ? 1 : 0) + (painted.length ? 1 : 0) + 0.8 * sws.filter((i) => outs(def)[i].length === 3).length + (p.lifts ? 0.5 : 0),
  };
  def.d = Math.round(difficultyScore(metrics) * 100) / 100;
  return { def, metrics };
}

// ---------------------------------------------------------------- picking

function percentileFor(n: number, tag: LevelTag): number {
  if (Object.values(INTRO).includes(n)) return 0.1;
  if (tag === "breather") return 0.1;
  if (tag === "tricky") return 0.85;
  if (tag === "grand") return 0.95;
  if (tag === "tutorial") return 0.3;
  return Math.max(0.05, Math.min(0.95, (n >= 60 ? 0.6 : 0.5) + chapterSlope(n)));
}

function pickFrom(rated: Built[], p: number): Built {
  rated.sort((a, b) => a.def.d - b.def.d);
  return rated[Math.min(rated.length - 1, Math.round(p * (rated.length - 1)))];
}

const FALLBACK: GenParams = { leaves: 2, colors: 2, marbles: 6, interval: 3, window: 2.2, speed: 1.4, runs: 0.5, depth: 2, flipflops: 0, hoppers: 1, paint: 0, turntables: 0, lifts: 0 };

export function generateLevel(n: number, opts: { candidates?: number } = {}): Built {
  const tag = tagFor(n);
  const rng = new Rng(seedOf(n, GENERATOR_VERSION));
  const want = opts.candidates ?? 6;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 30; attempts++) {
    const built = makeLevel(n, tag, paramsFor(n, rng), rng);
    if (built) rated.push(built);
  }
  for (let i = 0; !rated.length; i++) {
    if (i > 500) throw new Error(`marble-junction: no level ${n}`);
    const built = makeLevel(n, tag, FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, percentileFor(n, tag));
}

/** Daily Run: one mid-curve run per UTC day, the same for everyone. */
export function generateDaily(dayKey: string, opts: { candidates?: number } = {}): Built {
  const rng = new Rng(seedOf(dayKey, "marble-daily"));
  const want = opts.candidates ?? 5;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 30; attempts++) {
    const p = paramsFor(119, rng);
    p.need = undefined;
    const built = makeLevel(0, "daily", p, rng);
    if (built) rated.push(built);
  }
  for (let i = 0; !rated.length; i++) {
    if (i > 500) throw new Error(`marble-junction: no daily ${dayKey}`);
    const built = makeLevel(0, "daily", FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, 0.6);
}
