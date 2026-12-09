// Untwine rules (DESIGN.md §4). Light strings run straight between brass hooks that sit in holes on
// a board. Drag a hook to an empty hole (one move). After every move, each string that crosses
// nothing lights up and floats away, which frees its hooks' holes and can free others (a cascade).
//
// Positions are lattice points (pt = y * w + x) and every test is exact integer maths, so the rule
// is exactly what's drawn. Pure data: undo, the solver and the generator all share this module.

export type LevelTag = "tutorial" | "normal" | "breather" | "tricky" | "grand" | "daily" | "custom";

export interface HookDef {
  /** Lattice point the hook starts in (always one of the holes). */
  at: number;
  /** Nailed in place: never moves. */
  nail?: 1;
  /** Padlocked: can't move until a string of this colour has lit up. */
  lock?: number;
}

export interface StringDef {
  /** Colour index. */
  c: number;
  /** Hook ids: 2, or 3 for a garland (the middle one is the garland's middle hook). */
  k: number[];
}

/** A move: hook * 100 + target point. */
export type Move = number;
export const moveOf = (hook: number, pt: number): Move => hook * 100 + pt;
export const moveHook = (m: Move) => Math.floor(m / 100);
export const movePt = (m: Move) => m % 100;

export interface LevelDef {
  n: number;
  w: number;
  h: number;
  /** Lattice points that have a hole. */
  holes: number[];
  /** Lamp posts (lattice points, not holes): any string touching one is tangled. */
  posts?: number[];
  hooks: HookDef[];
  strings: StringDef[];
  /** Move limit. */
  moves: number;
  /** A move list that lights every string within the limit (from generation). */
  sol: Move[];
  d: number;
  tag: LevelTag;
}

export interface Board {
  def: LevelDef;
  /** Point each hook sits in. */
  at: number[];
  lit: boolean[];
  litByColor: number[];
  /** Moves left. */
  moves: number;
  movesMade: number;
  undos: number;
  /** Moves added by the out-of-moves ad (caps stars). */
  extra: number;
}

export type GameEvent =
  | { t: "move"; hook: number; from: number; to: number }
  | { t: "swap"; a: number; b: number }
  | { t: "light"; s: number; round: number }
  | { t: "cut"; s: number };

// ---------------------------------------------------------------- geometry

export interface P {
  x: number;
  y: number;
}

export const ptXY = (w: number, pt: number): P => ({ x: pt % w, y: Math.floor(pt / w) });

export function orient(a: P, b: P, c: P): number {
  const v = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

/** c lies on the closed segment ab. */
export function onSeg(a: P, b: P, c: P): boolean {
  return orient(a, b, c) === 0 && Math.min(a.x, b.x) <= c.x && c.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= c.y && c.y <= Math.max(a.y, b.y);
}

/** 0 = apart, 1 = a proper crossing (an X), 2 = touching or overlapping. */
export function segContact(a: P, b: P, c: P, d: P): 0 | 1 | 2 {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 * o2 < 0 && o3 * o4 < 0) return 1;
  if ((o1 === 0 && onSeg(a, b, c)) || (o2 === 0 && onSeg(a, b, d)) || (o3 === 0 && onSeg(c, d, a)) || (o4 === 0 && onSeg(c, d, b))) return 2;
  return 0;
}

// ---------------------------------------------------------------- setup

export function newBoard(def: LevelDef): Board {
  const colors = Math.max(1, ...def.strings.map((s) => s.c + 1));
  const b: Board = {
    def,
    at: def.hooks.map((h) => h.at),
    lit: def.strings.map(() => false),
    litByColor: new Array(Math.max(8, colors)).fill(0),
    moves: def.moves,
    movesMade: 0,
    undos: 0,
    extra: 0,
  };
  // A custom board might start with clear strings: they light at once (no move used).
  settle(b);
  return b;
}

export function cloneBoard(b: Board): Board {
  return { ...b, at: b.at.slice(), lit: b.lit.slice(), litByColor: b.litByColor.slice() };
}

export const stringsLeft = (b: Board) => b.lit.filter((l) => !l).length;

const hookStringsCache = new WeakMap<LevelDef, number[][]>();

/** The strings each hook holds (cached per level). */
export function hookStrings(def: LevelDef): number[][] {
  let hs = hookStringsCache.get(def);
  if (!hs || hs.length !== def.hooks.length) {
    hs = def.hooks.map(() => [] as number[]);
    def.strings.forEach((s, i) => s.k.forEach((k) => hs![k]?.push(i)));
    hookStringsCache.set(def, hs);
  }
  return hs;
}

/** A hook is on the board while any of its strings is still unlit. */
export function hookActive(b: Board, k: number): boolean {
  for (const s of hookStrings(b.def)[k]) if (!b.lit[s]) return true;
  return false;
}

/** Hook in each occupied point (active hooks only); posts are -2. */
export function occupancy(b: Board): Map<number, number> {
  const occ = new Map<number, number>();
  for (const p of b.def.posts ?? []) occ.set(p, -2);
  b.def.hooks.forEach((_, k) => {
    if (hookActive(b, k)) occ.set(b.at[k], k);
  });
  return occ;
}

export function freeHoles(b: Board): number[] {
  const occ = occupancy(b);
  return b.def.holes.filter((p) => !occ.has(p));
}

export function isLocked(b: Board, k: number): boolean {
  const l = b.def.hooks[k].lock;
  return l !== undefined && b.litByColor[l] === 0;
}

export function canMoveHook(b: Board, k: number): boolean {
  return hookActive(b, k) && !b.def.hooks[k].nail && !isLocked(b, k);
}

// ---------------------------------------------------------------- tangles

interface Seg {
  s: number;
  ka: number;
  kb: number;
  a: P;
  b: P;
}

function segments(b: Board): Seg[] {
  const out: Seg[] = [];
  const w = b.def.w;
  b.def.strings.forEach((st, s) => {
    if (b.lit[s]) return;
    for (let i = 0; i + 1 < st.k.length; i++) {
      const ka = st.k[i];
      const kb = st.k[i + 1];
      out.push({ s, ka, kb, a: ptXY(w, b.at[ka]), b: ptXY(w, b.at[kb]) });
    }
  });
  return out;
}

/** How two segments of different strings meet: 0 apart, 1 crossing, 2 touching/overlapping. */
function contact(x: Seg, y: Seg): 0 | 1 | 2 {
  const shared = x.ka === y.ka || x.ka === y.kb ? x.ka : x.kb === y.ka || x.kb === y.kb ? x.kb : -1;
  if (shared >= 0) {
    // Meeting at a shared hook is fine, unless they run along the same line from it.
    const P0 = shared === x.ka ? x.a : x.b;
    const q = shared === x.ka ? x.b : x.a;
    const r = shared === y.ka ? y.b : y.a;
    if (orient(P0, q, r) === 0 && (q.x - P0.x) * (r.x - P0.x) + (q.y - P0.y) * (r.y - P0.y) > 0) return 2;
    return 0;
  }
  return segContact(x.a, x.b, y.a, y.b);
}

export interface TangleInfo {
  /** Per string: tangled or not (lit strings are false). */
  tangled: boolean[];
  /** Crossing points (in lattice units, may be fractional) for the view. */
  points: P[];
  /** Pairs of segments in contact, and how many of those are touches (not clean crossings). */
  pairs: number;
  touches: number;
  /** Contacts with lamp posts. */
  postHits: number;
}

export function tangles(b: Board, wantPoints = false): TangleInfo {
  const segs = segments(b);
  const tangled = b.def.strings.map(() => false);
  const points: P[] = [];
  let pairs = 0;
  let touches = 0;
  let postHits = 0;
  const posts = (b.def.posts ?? []).map((p) => ptXY(b.def.w, p));
  for (let i = 0; i < segs.length; i++) {
    const x = segs[i];
    for (const p of posts) {
      if (onSeg(x.a, x.b, p)) {
        tangled[x.s] = true;
        pairs++;
        postHits++;
        if (wantPoints) points.push(p);
      }
    }
    for (let j = i + 1; j < segs.length; j++) {
      const y = segs[j];
      if (x.s === y.s) continue;
      const c = contact(x, y);
      if (!c) continue;
      tangled[x.s] = true;
      tangled[y.s] = true;
      pairs++;
      if (c === 2) touches++;
      if (wantPoints) points.push(meet(x, y));
    }
  }
  return { tangled, points, pairs, touches, postHits };
}

function meet(x: Seg, y: Seg): P {
  const d = (x.b.x - x.a.x) * (y.b.y - y.a.y) - (x.b.y - x.a.y) * (y.b.x - y.a.x);
  if (d === 0) {
    // Touching or overlapping: the first endpoint lying on the other segment.
    for (const p of [y.a, y.b]) if (onSeg(x.a, x.b, p)) return p;
    return x.a;
  }
  const t = ((y.a.x - x.a.x) * (y.b.y - y.a.y) - (y.a.y - x.a.y) * (y.b.x - y.a.x)) / d;
  return { x: x.a.x + t * (x.b.x - x.a.x), y: x.a.y + t * (x.b.y - x.a.y) };
}

/** Light every clear string, round by round (a cascade). Returns the rounds. */
export function settle(b: Board, ev?: GameEvent[]): number[][] {
  const rounds: number[][] = [];
  for (;;) {
    const t = tangles(b).tangled;
    const clear = b.def.strings.map((_, i) => i).filter((i) => !b.lit[i] && !t[i]);
    if (!clear.length) break;
    for (const s of clear) {
      b.lit[s] = true;
      b.litByColor[b.def.strings[s].c]++;
      ev?.push({ t: "light", s, round: rounds.length });
    }
    rounds.push(clear);
  }
  return rounds;
}

// ---------------------------------------------------------------- moves

export function legalMoves(b: Board): Move[] {
  const free = freeHoles(b);
  const out: Move[] = [];
  b.def.hooks.forEach((_, k) => {
    if (!canMoveHook(b, k)) return;
    for (const p of free) out.push(moveOf(k, p));
  });
  return out;
}

export function isLegal(b: Board, m: Move): boolean {
  const k = moveHook(m);
  const p = movePt(m);
  return k < b.def.hooks.length && canMoveHook(b, k) && freeHoles(b).includes(p);
}

/** Move a hook to an empty hole (one move), then light what's clear. */
export function applyMove(b: Board, m: Move, ev?: GameEvent[]): boolean {
  if (!isLegal(b, m) || b.moves <= 0) return false;
  const k = moveHook(m);
  ev?.push({ t: "move", hook: k, from: b.at[k], to: movePt(m) });
  b.at[k] = movePt(m);
  b.moves--;
  b.movesMade++;
  settle(b, ev);
  return true;
}

/** Swap power-up: two hooks trade holes in one move. */
export function swapHooks(b: Board, x: number, y: number, ev?: GameEvent[]): boolean {
  if (x === y || !canMoveHook(b, x) || !canMoveHook(b, y) || b.moves <= 0) return false;
  ev?.push({ t: "swap", a: x, b: y });
  [b.at[x], b.at[y]] = [b.at[y], b.at[x]];
  b.moves--;
  b.movesMade++;
  settle(b, ev);
  return true;
}

/** Scissors power-up: a string lights up at once (no move used). */
export function cutString(b: Board, s: number, ev?: GameEvent[]): boolean {
  if (b.lit[s]) return false;
  b.lit[s] = true;
  b.litByColor[b.def.strings[s].c]++;
  ev?.push({ t: "cut", s });
  settle(b, ev);
  return true;
}

export function addMoves(b: Board, n: number): void {
  b.moves += n;
}

export const isWon = (b: Board) => b.lit.every(Boolean);
export const isOutOfMoves = (b: Board) => !isWon(b) && b.moves <= 0;

/** A canonical key for the solver. */
export function stateKey(b: Board): string {
  let s = "";
  for (let k = 0; k < b.at.length; k++) s += hookActive(b, k) ? `${b.at[k]},` : "_,";
  return s;
}
