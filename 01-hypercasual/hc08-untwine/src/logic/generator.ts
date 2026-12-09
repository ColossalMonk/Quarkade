// Untwine level generator, difficulty score and curve (DESIGN.md §5).
//
// Solvable by construction: BUILT BACKWARDS, CHECKED FORWARDS. Start from an empty board (the end of
// the level) and step back in time. Each step adds the strings that the step's move will light
// (usually 1-3, sometimes none for a "setup" move), and moves one hook back to where it came from,
// so that, played forwards, that single move lights exactly the new strings and leaves every older
// string tangled. Every step is checked forwards with the real rules. Twists are fitted to the plan
// (nails on hooks the plan never moves, padlocks opened by an earlier colour), and the finished
// plan is replayed from the start before the level is accepted.

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import type { Board, HookDef, LevelDef, LevelTag, Move, StringDef } from "./rules.ts";
import { applyMove, isWon, moveOf, newBoard, orient, settle, tangles } from "./rules.ts";
import { greedyFails, solve, trapRate } from "./solver.ts";

export const GENERATOR_VERSION = "untwine-v1";

/** Where each special first appears, alone, in an easier level with a tip. */
export const INTRO = { garlands: 12, nails: 25, posts: 45, shared: 61, locks: 91 };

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
  /** Lattice size (columns × rows). */
  w: [number, number];
  h: [number, number];
  strings: [number, number];
  slack: [number, number];
  colors: [number, number];
  /** Extra empty holes beyond what the plan needs. */
  decoys: [number, number];
  /** Chance of a setup move (lights nothing). */
  setup: number;
  /** Most strings one move may light. */
  perMove: number;
  garlands: number;
  nails: number;
  posts: number;
  shared: number;
  locks: number;
}

export function bandFor(n: number): Band {
  const on = (k: keyof typeof INTRO, v: number) => (n >= INTRO[k] ? v : 0);
  if (n <= 20) return { w: [4, 4], h: [5, 5], strings: [2, 5], slack: [4, 3], colors: [2, 3], decoys: [2, 1], setup: 0, perMove: 2, garlands: on("garlands", 0.25), nails: 0, posts: 0, shared: 0, locks: 0 };
  if (n <= 44) return { w: [5, 5], h: [6, 6], strings: [4, 7], slack: [3, 3], colors: [3, 4], decoys: [1, 1], setup: 0.1, perMove: 2, garlands: 0.2, nails: on("nails", 1), posts: 0, shared: 0, locks: 0 };
  if (n <= 89) return { w: [5, 5], h: [6, 7], strings: [6, 9], slack: [2, 2], colors: [4, 5], decoys: [1, 0], setup: 0.15, perMove: 3, garlands: 0.2, nails: 1, posts: on("posts", 1), shared: on("shared", 0.15), locks: 0 };
  if (n <= 200) return { w: [5, 6], h: [7, 7], strings: [7, 11], slack: [2, 2], colors: [5, 6], decoys: [1, 0], setup: 0.2, perMove: 3, garlands: 0.25, nails: 1.3, posts: 1, shared: 0.15, locks: on("locks", 1) };
  if (n <= 400) return { w: [6, 6], h: [7, 8], strings: [8, 14], slack: [2, 1], colors: [6, 7], decoys: [0, 0], setup: 0.25, perMove: 3, garlands: 0.25, nails: 1.5, posts: 1.2, shared: 0.2, locks: 1 };
  return { w: [5, 6], h: [6, 8], strings: [6, 14], slack: [2, 1], colors: [5, 7], decoys: [1, 0], setup: 0.2, perMove: 3, garlands: 0.25, nails: 1.3, posts: 1, shared: 0.15, locks: 1 };
}

function bandProgress(n: number): number {
  const edges = [1, 21, 45, 90, 201, 401, 1000];
  for (let i = 0; i < edges.length - 1; i++) if (n < edges[i + 1]) return (n - edges[i]) / (edges[i + 1] - edges[i]);
  return 0.5;
}

// ---------------------------------------------------------------- parameters

export interface GenParams {
  w: number;
  h: number;
  strings: number;
  slack: number;
  colors: number;
  decoys: number;
  setup: number;
  perMove: number;
  garlands: number;
  nails: number;
  posts: number;
  shared: number;
  locks: number;
  need?: keyof typeof INTRO;
}

/** Strings in the generated tutorial levels (index = level - 1; level 1 is hand-made). */
const TUTORIAL_STRINGS = [2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 5, 5, 5, 5];

const lerp = (r: [number, number], t: number) => r[0] + (r[1] - r[0]) * t;
const count = (rng: Rng, v: number) => Math.floor(v) + (rng.chance(v - Math.floor(v)) ? 1 : 0);

export function paramsFor(n: number, rng: Rng): GenParams {
  const band = bandFor(n);
  const tag = tagFor(n);
  const t = Math.max(0, Math.min(1, bandProgress(n) + (rng.next() - 0.5) * 0.4));
  const tune = tag === "breather" ? -0.3 : tag === "tricky" ? 0.25 : tag === "grand" ? 0.4 : 0;
  const tt = Math.max(0, Math.min(1, t + tune));
  const p: GenParams = {
    w: Math.round(lerp(band.w, tt)),
    h: Math.round(lerp(band.h, tt)),
    strings: Math.round(lerp(band.strings, tt)),
    slack: Math.round(lerp(band.slack, tt)),
    colors: Math.round(lerp(band.colors, tt)),
    decoys: Math.round(lerp(band.decoys, tt)),
    setup: band.setup,
    perMove: band.perMove,
    garlands: band.garlands,
    nails: count(rng, band.nails),
    posts: count(rng, band.posts),
    shared: band.shared,
    locks: count(rng, band.locks),
  };
  if (n <= 20) p.strings = TUTORIAL_STRINGS[n - 1];
  if (tag === "tricky") p.slack = Math.max(1, p.slack - 1);
  if (tag === "breather") p.slack += 1;
  if (tag === "grand") {
    p.w = 6;
    p.h = 8;
    p.strings = Math.max(p.strings, 12);
  }
  for (const [k, lv] of Object.entries(INTRO)) {
    if (n !== lv) continue;
    p.garlands = k === "garlands" ? 0.5 : 0;
    p.nails = k === "nails" ? 2 : 0;
    p.posts = k === "posts" ? 1 : 0;
    p.shared = k === "shared" ? 0.5 : 0;
    p.locks = k === "locks" ? 1 : 0;
    p.need = k as keyof typeof INTRO;
    p.slack += 1;
  }
  p.colors = Math.min(p.colors, p.strings);
  return p;
}

// ---------------------------------------------------------------- difficulty

export interface Metrics {
  strings: number;
  holes: number;
  empty: number;
  par: number;
  slack: number;
  traps: number;
  greedyFails: boolean;
  specials: number;
}

export function difficultyScore(m: Metrics): number {
  return 0.4 * m.strings + 0.15 * m.holes + 1.5 * (4 - Math.min(4, m.empty)) + 0.5 * m.par + 1.5 * (4 - Math.min(4, m.slack)) + 3 * m.traps + (m.greedyFails ? 1 : 0) + m.specials;
}

export function targetD(n: number): number {
  return 3 + 14 * (1 - Math.exp(-n / 180));
}

export interface Built {
  def: LevelDef;
  metrics: Metrics;
}

// ---------------------------------------------------------------- building backwards

interface Work {
  w: number;
  h: number;
  posts: number[];
  /** Current point of each hook (in the state being built). */
  pos: number[];
  strings: StringDef[];
  /** Hooks that are a garland's middle (never shared). */
  middles: Set<number>;
  /** Points that are already holes (a hook sits there at some time). */
  holes: Set<number>;
}

/** Pick a free point, preferring ones that are already holes (fewer, busier holes). */
function pickPoint(wk: Work, rng: Rng, free: number[], reuse: number): number {
  const old = free.filter((q) => wk.holes.has(q));
  return old.length && rng.chance(reuse) ? rng.pick(old) : rng.pick(free);
}

/** A board of the given strings, every string unlit, hooks at the given points. */
function stateBoard(wk: Work, strings: StringDef[], pos: number[]): Board {
  const def: LevelDef = { n: 0, w: wk.w, h: wk.h, holes: [], posts: wk.posts, hooks: pos.map((at) => ({ at })), strings, moves: 99, sol: [], d: 0, tag: "custom" };
  return { def, at: pos.slice(), lit: strings.map(() => false), litByColor: new Array(8).fill(0), moves: 99, movesMade: 0, undos: 0, extra: 0 };
}

const len2 = (w: number, a: number, b: number) => (Math.floor(a / w) - Math.floor(b / w)) ** 2 + ((a % w) - (b % w)) ** 2;

function used(wk: Work, strings: StringDef[], pos: number[]): Set<number> {
  const s = new Set<number>(wk.posts);
  const active = new Set<number>();
  for (const st of strings) for (const k of st.k) active.add(k);
  for (const k of active) s.add(pos[k]);
  return s;
}

function freePoints(wk: Work, occupied: Set<number>): number[] {
  const out: number[] = [];
  for (let p = 0; p < wk.w * wk.h; p++) if (!occupied.has(p)) out.push(p);
  return out;
}

/** A string is degenerate if a garland doubles back on itself. */
function goodGarland(w: number, a: number, m: number, b: number): boolean {
  const A = { x: a % w, y: Math.floor(a / w) };
  const M = { x: m % w, y: Math.floor(m / w) };
  const B = { x: b % w, y: Math.floor(b / w) };
  if (orient(A, M, B) !== 0) return true;
  return (A.x - M.x) * (B.x - M.x) + (A.y - M.y) * (B.y - M.y) < 0;
}

interface Step {
  hook: number;
  /** Where the move goes (the hook's point in the later state). */
  to: number;
  /** Strings it lights. */
  lights: number[];
}

/** One step back in time. Mutates wk on success. */
function stepBack(wk: Work, rng: Rng, p: GenParams, want: number): Step | null {
  const activeHooks = [...new Set(wk.strings.flatMap((s) => s.k))];
  for (let attempt = 0; attempt < 60; attempt++) {
    const strings = wk.strings.map((s) => ({ c: s.c, k: s.k.slice() }));
    const pos = wk.pos.slice();
    const middles = new Set(wk.middles);
    const added: number[] = [];
    // The moved hook: an existing one, or the first end of a new string.
    const useExisting = activeHooks.length > 0 && (want === 0 || rng.chance(0.55));
    let hook: number;
    let occ = used(wk, strings, pos);
    if (useExisting) {
      hook = rng.pick(activeHooks);
    } else {
      if (want === 0) return null;
      const free = freePoints(wk, occ);
      if (free.length < 3) return null;
      hook = pos.length;
      pos.push(pickPoint(wk, rng, free, 0.5));
      occ.add(pos[hook]);
    }
    const to = pos[hook];
    const freeBack = freePoints(wk, occ);
    if (!freeBack.length) return null;
    const back = pickPoint(wk, rng, freeBack, 0.8);
    // Add the strings this move will light.
    let ok = true;
    for (let i = 0; i < want && ok; i++) {
      ok = false;
      const firstNew = !useExisting && i === 0;
      for (let t = 0; t < 120; t++) {
        occ = used(wk, strings, pos);
        occ.add(back);
        const free = freePoints(wk, occ).filter((q) => q !== to);
        if (free.length < 2) break;
        const ends: number[] = [];
        const newPos: number[] = [];
        // First end: the new moved hook, a shared hook, or a fresh hook.
        let aHook: number;
        if (firstNew) aHook = hook;
        else if (rng.chance(p.shared)) {
          const cands = activeHooks.filter((k) => k !== hook && !middles.has(k) && strings.filter((s) => s.k.includes(k)).length === 1);
          if (!cands.length) continue;
          aHook = rng.pick(cands);
        } else {
          aHook = pos.length + newPos.length;
          newPos.push(pickPoint(wk, rng, free, 0.5));
        }
        ends.push(aHook);
        const aPt = aHook < pos.length ? pos[aHook] : newPos[0];
        const far = free.filter((q) => !newPos.includes(q) && len2(wk.w, q, aPt) >= 2 && len2(wk.w, q, aPt) <= 13);
        if (!far.length) continue;
        const bPt = pickPoint(wk, rng, far, 0.5);
        const garland = rng.chance(p.garlands);
        let mPt = -1;
        if (garland) {
          const mids = free.filter((q) => q !== bPt && !newPos.includes(q) && goodGarland(wk.w, aPt, q, bPt) && len2(wk.w, q, aPt) >= 1 && len2(wk.w, q, bPt) >= 1);
          if (!mids.length) continue;
          mPt = pickPoint(wk, rng, mids, 0.5);
        }
        const before = pos.length;
        const tryPos = pos.slice();
        for (const q of newPos) tryPos.push(q);
        const k: number[] = [aHook];
        if (garland) {
          k.push(tryPos.length);
          tryPos.push(mPt);
        }
        k.push(tryPos.length);
        tryPos.push(bPt);
        const st: StringDef = { c: 0, k };
        const tryStrings = [...strings, st];
        const sIdx = tryStrings.length - 1;
        // After the move (hook at `to`): the new string crosses nothing.
        const after = tangles(stateBoard(wk, tryStrings, tryPos));
        if (after.tangled[sIdx]) continue;
        // Before the move (hook at `back`): the new string is tangled.
        const prePos = tryPos.slice();
        prePos[hook] = back;
        // (The moved hook's own new string is tangled later, by the strings added after it.)
        if (!firstNew) {
          const pre = tangles(stateBoard(wk, tryStrings, prePos));
          if (!pre.tangled[sIdx]) continue;
        }
        strings.push(st);
        pos.length = before;
        for (let j = before; j < tryPos.length; j++) pos.push(tryPos[j]);
        if (garland) middles.add(k[1]);
        added.push(sIdx);
        ok = true;
        break;
      }
    }
    if (!ok) continue;
    if (!useExisting && !added.length) continue;
    // Check forwards with the real rules.
    const prePos = pos.slice();
    prePos[hook] = back;
    const P = stateBoard(wk, strings, prePos);
    const tp = tangles(P);
    if (tp.tangled.some((t) => !t) || tp.touches) continue;
    const fwd = stateBoard(wk, strings, prePos);
    fwd.at[hook] = to;
    settle(fwd);
    const litNow = fwd.lit.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
    if (litNow.length !== added.length || litNow.some((i) => !added.includes(i))) continue;
    // Accept: the built state moves back in time.
    wk.strings = strings;
    wk.pos = prePos;
    wk.middles = middles;
    for (const st of strings) for (const k of st.k) wk.holes.add(prePos[k]);
    wk.holes.add(to);
    return { hook, to, lights: added };
  }
  return null;
}

// ---------------------------------------------------------------- one level

export function makeLevel(n: number, tag: LevelTag, p: GenParams, rng: Rng, opts: { rate?: boolean } = {}): Built | null {
  const wk: Work = { w: p.w, h: p.h, posts: [], pos: [], strings: [], middles: new Set(), holes: new Set() };
  // Lamp posts first: they stand for the whole level.
  for (let i = 0; i < p.posts; i++) {
    const x = rng.int(1, p.w - 2);
    const y = rng.int(1, p.h - 2);
    const pt = y * p.w + x;
    if (!wk.posts.includes(pt)) wk.posts.push(pt);
  }
  const steps: Step[] = [];
  let fails = 0;
  while (wk.strings.length < p.strings) {
    let want: number;
    if (!wk.strings.length) want = 2;
    else if (wk.strings.length >= 2 && rng.chance(p.setup)) want = 0;
    else want = Math.min(p.strings - wk.strings.length, rng.weighted(p.perMove >= 3 ? [0, 5, 3, 1] : [0, 5, 2]));
    const st = stepBack(wk, rng, p, want) ?? (want > 1 ? stepBack(wk, rng, p, 1) : null);
    if (!st) {
      if (++fails > 6) return null;
      continue;
    }
    steps.push(st);
    if (steps.length > 30) return null;
  }
  if (steps.length < 1) return null;
  // Forward order and holes: every hook's start point and every move's target.
  const plan = steps.slice().reverse();
  const holes = new Set<number>(wk.pos);
  for (const s of plan) holes.add(s.to);
  // Decoy holes: extra empty holes somewhere free.
  const occ = new Set<number>([...wk.posts, ...holes]);
  const spare = freePoints(wk, occ);
  rng.shuffle(spare);
  for (let i = 0; i < p.decoys && i < spare.length; i++) holes.add(spare[i]);
  // Colours: every colour used once, the rest random.
  const strings = wk.strings.map((s, i) => ({ c: i < p.colors ? i : rng.int(0, p.colors - 1), k: s.k }));
  const order = strings.map((_, i) => i);
  rng.shuffle(order);
  const colors = order.map((i) => strings[i].c);
  strings.forEach((s, i) => (s.c = colors[i]));
  const hooks: HookDef[] = wk.pos.map((at) => ({ at }));
  const sol: Move[] = plan.map((s) => moveOf(s.hook, s.to));
  // Twists that agree with the plan.
  const movedAt = new Map<number, number>();
  plan.forEach((s, i) => {
    if (!movedAt.has(s.hook)) movedAt.set(s.hook, i);
  });
  const neverMoved = hooks.map((_, k) => k).filter((k) => !movedAt.has(k));
  rng.shuffle(neverMoved);
  for (let i = 0; i < p.nails && i < neverMoved.length; i++) hooks[neverMoved[i]].nail = 1;
  // Padlocks: a hook first moved after a string of the padlock's colour has lit.
  const litBefore: number[][] = [];
  const acc: number[] = [];
  plan.forEach((s) => {
    litBefore.push(acc.slice());
    for (const l of s.lights) acc.push(strings[l].c);
  });
  const lockable = [...movedAt.entries()].filter(([, i]) => i > 0 && litBefore[i].length);
  rng.shuffle(lockable);
  for (let i = 0; i < p.locks && i < lockable.length; i++) {
    const [k, at] = lockable[i];
    hooks[k].lock = rng.pick(litBefore[at]);
  }
  const par = plan.length;
  const def: LevelDef = {
    n,
    w: p.w,
    h: p.h,
    holes: [...holes].sort((a, b) => a - b),
    posts: wk.posts.length ? wk.posts : undefined,
    hooks,
    strings,
    moves: par + p.slack,
    sol,
    d: 0,
    tag,
  };
  // Replay the plan from the start with the real rules.
  const start = newBoard(def);
  if (start.lit.some(Boolean)) return null;
  const tp = tangles(start);
  if (p.need === "posts" && !tp.postHits) return null;
  const replay = newBoard(def);
  for (const m of def.sol) if (!applyMove(replay, m)) return null;
  if (!isWon(replay)) return null;
  if (p.need === "garlands" && !strings.some((s) => s.k.length === 3)) return null;
  if (p.need === "shared" && !hooks.some((_, k) => strings.filter((s) => s.k.includes(k)).length > 1)) return null;
  if (p.need === "nails" && !hooks.some((h) => h.nail)) return null;
  if (p.need === "locks" && !hooks.some((h) => h.lock !== undefined)) return null;
  // The move limit: the shortest plan the solver finds (often shorter than the built one) plus slack.
  if (opts.rate !== false) {
    const best = solve(newBoard(def), { width: 30, maxNodes: 60000 }).plan;
    if (best && best.length < par) {
      def.moves = best.length + p.slack;
      def.sol = best;
    }
  }
  const check = newBoard(def);
  for (const m of def.sol) if (!applyMove(check, m)) return null;
  if (!isWon(check)) return null;
  const empty = def.holes.length - hooks.length;
  const sharedCount = hooks.filter((_, k) => strings.filter((s) => s.k.includes(k)).length > 1).length;
  const metrics: Metrics = {
    strings: strings.length,
    holes: def.holes.length,
    empty,
    par: def.moves - p.slack,
    slack: p.slack,
    traps: opts.rate === false ? 0 : trapRate(newBoard(def)),
    greedyFails: opts.rate === false ? false : greedyFails(newBoard(def)),
    specials: 0.5 * strings.filter((s) => s.k.length === 3).length + 0.6 * hooks.filter((h) => h.nail).length + 0.8 * (wk.posts.length ? 1 : 0) + 0.6 * sharedCount + 1.0 * hooks.filter((h) => h.lock !== undefined).length,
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

const FALLBACK: GenParams = { w: 4, h: 5, strings: 3, slack: 3, colors: 2, decoys: 1, setup: 0, perMove: 2, garlands: 0, nails: 0, posts: 0, shared: 0, locks: 0 };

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
    if (i > 500) throw new Error(`untwine: no level ${n}`);
    const built = makeLevel(n, tag, FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, percentileFor(n, tag));
}

/** Daily Glow: one mid-curve board per UTC day, the same for everyone. */
export function generateDaily(dayKey: string, opts: { candidates?: number } = {}): Built {
  const rng = new Rng(seedOf(dayKey, "untwine-daily"));
  const want = opts.candidates ?? 5;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 30; attempts++) {
    const p = paramsFor(119, rng);
    p.need = undefined;
    const built = makeLevel(0, "daily", p, rng);
    if (built) rated.push(built);
  }
  for (let i = 0; !rated.length; i++) {
    if (i > 500) throw new Error(`untwine: no daily ${dayKey}`);
    const built = makeLevel(0, "daily", FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, 0.6);
}
