// Harbor Hustle level generator, difficulty score and curve (DESIGN.md §5).
//
// Solvable by construction: fill the piers, then PLAY A PLAN FORWARD to build the passenger queue.
// At each step the plan either casts off the ferry at a pier's open end (if a berth is free), or adds
// passengers to the queue for the ferries now docked (mixing their colours) until one fills and sails.
// Twists are fitted to the plan (chains unlocked by earlier departures, tug pairs on back-to-back
// casts, double piers used from both ends), and the plan is replayed with the real rules.

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import type { FerryDef, LevelDef, LevelTag, Move, Pax, PierDef } from "./rules.ts";
import { applyMove, isWon, newBoard } from "./rules.ts";
import { greedyJams, trapRate } from "./solver.ts";

export const GENERATOR_VERSION = "harbor-v1";

/** Where each special first appears, alone, in an easier level with a tip. */
export const INTRO = { mystery: 12, chains: 25, tugs: 45, double: 61, families: 91 };

// ---------------------------------------------------------------- rhythm

export function tagFor(n: number): LevelTag {
  if (n <= 20) return "tutorial";
  if (n >= 150 && n % 50 === 0) return "regatta";
  if (n % 10 === 0) return "tricky";
  if (n % 5 === 0) return "breather";
  return "normal";
}

function chapterSlope(n: number): number {
  return -0.2 + (((n - 21) % 10) / 9) * 0.3;
}

// ---------------------------------------------------------------- bands

export interface Band {
  piers: [number, number];
  ferries: [number, number];
  berths: [number, number];
  colors: [number, number];
  big: [number, number];
  /** How much the queue mixes several docked ferries at once (0-1). */
  mix: [number, number];
  mystery: number;
  chains: number;
  tugs: number;
  double: number;
  families: number;
}

export function bandFor(n: number): Band {
  const on = (k: keyof typeof INTRO, v: number) => (n >= INTRO[k] ? v : 0);
  if (n <= 20) return { piers: [1, 3], ferries: [2, 10], berths: n >= 16 ? [4, 3] : n >= 4 ? [4, 4] : [5, 5], colors: [2, 3], big: [0, 0.15], mix: [0.1, 0.4], mystery: on("mystery", 0.25), chains: 0, tugs: 0, double: 0, families: 0 };
  if (n <= 44) return { piers: [3, 4], ferries: [8, 15], berths: [4, 4], colors: [3, 4], big: [0.15, 0.25], mix: [0.3, 0.55], mystery: 0.25, chains: on("chains", 1), tugs: 0, double: 0, families: 0 };
  if (n <= 89) return { piers: [3, 5], ferries: [12, 20], berths: [4, 3], colors: [4, 5], big: [0.2, 0.3], mix: [0.45, 0.65], mystery: 0.3, chains: 1, tugs: on("tugs", 1), double: on("double", 0.6), families: 0 };
  if (n <= 200) return { piers: [4, 5], ferries: [15, 25], berths: [4, 3], colors: [5, 6], big: [0.25, 0.35], mix: [0.55, 0.75], mystery: 0.35, chains: 1.3, tugs: 1, double: 0.6, families: on("families", 0.2) };
  if (n <= 400) return { piers: [4, 6], ferries: [18, 30], berths: [3, 3], colors: [6, 7], big: [0.25, 0.35], mix: [0.6, 0.8], mystery: 0.4, chains: 1.5, tugs: 1.2, double: 0.7, families: 0.25 };
  return { piers: [3, 6], ferries: [15, 30], berths: [4, 3], colors: [5, 7], big: [0.2, 0.35], mix: [0.55, 0.8], mystery: 0.35, chains: 1.3, tugs: 1, double: 0.6, families: 0.2 };
}

function bandProgress(n: number): number {
  const edges = [1, 21, 45, 90, 201, 401, 1000];
  for (let i = 0; i < edges.length - 1; i++) if (n < edges[i + 1]) return (n - edges[i]) / (edges[i + 1] - edges[i]);
  return 0.5;
}

// ---------------------------------------------------------------- parameters

export interface GenParams {
  piers: number;
  ferries: number;
  berths: number;
  colors: number;
  big: number;
  mix: number;
  mystery: number;
  chains: number;
  tugs: number;
  double: number;
  families: number;
  need?: keyof typeof INTRO;
}

const lerp = (r: [number, number], t: number) => r[0] + (r[1] - r[0]) * t;
const count = (rng: Rng, v: number) => Math.floor(v) + (rng.chance(v - Math.floor(v)) ? 1 : 0);

export function paramsFor(n: number, rng: Rng): GenParams {
  const band = bandFor(n);
  const tag = tagFor(n);
  const t = Math.max(0, Math.min(1, bandProgress(n) + (rng.next() - 0.5) * 0.4));
  const tune = tag === "breather" ? -0.3 : tag === "tricky" ? 0.25 : tag === "regatta" ? 0.4 : 0;
  const tt = Math.max(0, Math.min(1, t + tune));
  const p: GenParams = {
    piers: Math.round(lerp(band.piers, tt)),
    ferries: Math.round(lerp(band.ferries, tt)),
    berths: Math.round(lerp(band.berths, tt)),
    colors: Math.round(lerp(band.colors, tt)),
    big: lerp(band.big, tt),
    mix: lerp(band.mix, tt),
    mystery: band.mystery,
    chains: count(rng, band.chains),
    tugs: count(rng, band.tugs),
    double: count(rng, band.double),
    families: band.families,
  };
  if (tag === "regatta") {
    p.piers = 6;
    p.ferries = Math.max(p.ferries, 24);
  }
  for (const [k, lv] of Object.entries(INTRO)) {
    if (n !== lv) continue;
    p.mystery = k === "mystery" ? 0.35 : 0;
    p.chains = k === "chains" ? 1 : 0;
    p.tugs = k === "tugs" ? 1 : 0;
    p.double = k === "double" ? 1 : 0;
    p.families = k === "families" ? 0.3 : 0;
    p.need = k as keyof typeof INTRO;
  }
  p.colors = Math.min(p.colors, p.ferries);
  return p;
}

// ---------------------------------------------------------------- difficulty

export interface Metrics {
  ferries: number;
  colors: number;
  berths: number;
  depth: number;
  mixing: number;
  traps: number;
  greedyJams: boolean;
  specials: number;
}

export function difficultyScore(m: Metrics): number {
  return 0.25 * m.ferries + 0.6 * m.colors + 1.5 * (5 - m.berths) + 0.4 * m.depth + 2 * m.mixing + 3 * m.traps + (m.greedyJams ? 1 : 0) + m.specials;
}

export function targetD(n: number): number {
  return 3 + 14 * (1 - Math.exp(-n / 180));
}

export interface Built {
  def: LevelDef;
  metrics: Metrics;
}

// ---------------------------------------------------------------- one level

export function makeLevel(n: number, tag: LevelTag, p: GenParams, rng: Rng, opts: { rate?: boolean } = {}): Built | null {
  // 1. Piers and ferries (every colour used at least once).
  const P = Math.max(1, p.piers);
  const colours: number[] = [];
  for (let i = 0; i < p.ferries; i++) colours.push(i < p.colors ? i : rng.int(0, p.colors - 1));
  rng.shuffle(colours);
  const piers: PierDef[] = Array.from({ length: P }, () => ({ f: [] as FerryDef[] }));
  colours.forEach((c, i) => {
    // Spread across piers, uneven depths.
    const pier = i < P ? i : rng.int(0, P - 1);
    piers[pier].f.push({ c, size: rng.chance(p.big) ? 6 : 3 });
  });
  if (piers.some((pr) => !pr.f.length)) return null;
  const doubles = rng.shuffle(piers.map((_, i) => i).filter((i) => piers[i].f.length >= 3)).slice(0, p.double);
  for (const i of doubles) piers[i].both = 1;

  // Flat ids, as newBoard numbers them.
  const ferries: FerryDef[] = piers.flatMap((pr) => pr.f);
  const pierIds: number[][] = [];
  let k = 0;
  for (const pr of piers) pierIds.push(pr.f.map(() => k++));

  // 2-3. Play a plan forward to build the queue.
  const B = p.berths;
  const berth: Array<{ id: number; left: number } | null> = new Array(B).fill(null);
  const queue: Pax[] = [];
  const plan: Move[] = [];
  const castInfo: Array<{ move: Move; ids: number[]; free: number; time: number }> = [];
  const departTimes: Array<{ c: number; time: number }> = [];
  let time = 0;
  const q = pierIds.map((ids) => ids.slice());
  const ends = () => {
    const out: Move[] = [];
    q.forEach((ids, i) => {
      if (ids.length) out.push(i * 2);
      if (piers[i].both && ids.length > 1) out.push(i * 2 + 1);
    });
    return out;
  };
  const free = () => berth.filter((x) => !x).length;
  for (let guard = 0; guard < 4000; guard++) {
    const docked = berth.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    const options = ends();
    if (!options.length && !docked.length) break;
    // Cast now? Always if nothing is docked; with "mix", keep several ferries docked at once.
    const wantCast = options.length > 0 && free() > 0 && (docked.length === 0 || (docked.length < B - (rng.chance(0.5) ? 1 : 0) && rng.chance(p.mix)));
    if (wantCast) {
      const m = rng.pick(options);
      const pier = Math.floor(m / 2);
      const id = m % 2 ? q[pier].pop()! : q[pier].shift()!;
      castInfo.push({ move: m, ids: [id], free: free(), time: time++ });
      plan.push(m);
      const i = berth.findIndex((x) => !x);
      berth[i] = { id, left: ferries[id].size };
      continue;
    }
    if (!docked.length) {
      // Berths full of... nothing docked but can't cast: impossible (free() > 0 then).
      return null;
    }
    // A passenger (or a family) for a docked ferry; boarding follows the real rule (lowest berth first).
    const pickBerth = rng.chance(p.mix) ? rng.pick(docked) : docked.reduce((a, b2) => (castOrder(berth[a]!.id) < castOrder(berth[b2]!.id) ? a : b2));
    const c = ferries[berth[pickBerth]!.id].c;
    const fam = p.families > 0 && rng.chance(p.families);
    const need = fam ? 2 : 1;
    const target = berth.findIndex((x) => !!x && ferries[x.id].c === c && x.left >= need);
    if (target < 0) {
      // No room for a family: a single passenger instead.
      const single = berth.findIndex((x) => !!x && ferries[x.id].c === c && x.left >= 1);
      if (single < 0) return null;
      queue.push({ c });
      berth[single]!.left--;
      finish(single);
    } else {
      queue.push(fam ? { c, fam: 1 } : { c });
      berth[target]!.left -= need;
      finish(target);
    }
    time++;
  }
  function castOrder(id: number): number {
    return castInfo.findIndex((x) => x.ids.includes(id));
  }
  function finish(i: number): void {
    if (berth[i]!.left > 0) return;
    departTimes.push({ c: ferries[berth[i]!.id].c, time });
    berth[i] = null;
  }
  if (q.some((ids) => ids.length) || berth.some(Boolean)) return null;

  // 4. Twists that agree with the plan.
  // Mystery covers: anywhere except the open ends at the start.
  if (p.mystery > 0) ferries.forEach((f, id) => {
    const atEnd = pierIds.some((ids) => ids[0] === id);
    if (!atEnd && rng.chance(p.mystery)) f.mys = 1;
  });
  // Chains: a padlock in the colour of a ferry that sails away before this one casts off.
  let chains = 0;
  for (const ci of rng.shuffle(castInfo.slice())) {
    if (chains >= p.chains) break;
    const id = ci.ids[0];
    const before = departTimes.filter((d) => d.time < ci.time && d.c !== ferries[id].c);
    if (!before.length) continue;
    ferries[id].chain = rng.pick(before).c;
    chains++;
  }
  // Tug pairs: two casts in a row from the same pier end, with two berths free at the first.
  let tugs = 0;
  const merged = new Set<number>();
  for (let s = 0; s + 1 < castInfo.length && tugs < p.tugs; s++) {
    const a = castInfo[s];
    const b2 = castInfo[s + 1];
    if (a.move !== b2.move || a.free < 2 || merged.has(s) || ferries[b2.ids[0]].chain !== undefined || ferries[a.ids[0]].chain !== undefined) continue;
    if (b2.time !== a.time + 1) continue;
    ferries[a.ids[0]].tug = tugs;
    ferries[b2.ids[0]].tug = tugs;
    merged.add(s + 1);
    tugs++;
  }
  const finalPlan = plan.filter((_, s) => !merged.has(s));

  const def: LevelDef = { n, piers, berths: B, colors: p.colors, queue, sol: finalPlan, d: 0, tag };
  // 5. Replay with the real rules.
  const b = newBoard(def);
  for (const m of def.sol) if (!applyMove(b, m)) return null;
  if (!isWon(b)) return null;
  const has = {
    mystery: ferries.some((f) => f.mys),
    chains: ferries.some((f) => f.chain !== undefined),
    tugs: ferries.some((f) => f.tug !== undefined),
    double: piers.some((pr) => pr.both),
    families: queue.some((x) => x.fam),
  };
  if (p.need && !has[p.need]) return null;

  // 6. Rate.
  const start = newBoard(def);
  let switches = 0;
  for (let i = 1; i < queue.length; i++) if (queue[i].c !== queue[i - 1].c) switches++;
  const metrics: Metrics = {
    ferries: ferries.length,
    colors: p.colors,
    berths: B,
    depth: Math.max(...piers.map((pr) => pr.f.length)),
    mixing: queue.length > 1 ? switches / (queue.length - 1) : 0,
    traps: opts.rate === false ? 0 : trapRate(start, 3000),
    greedyJams: opts.rate === false ? false : greedyJams(start),
    specials: 0.4 * ferries.filter((f) => f.mys).length + 1.0 * chains + 0.8 * tugs + 0.8 * piers.filter((pr) => pr.both).length + 0.5 * queue.filter((x) => x.fam).length,
  };
  def.d = Math.round(difficultyScore(metrics) * 100) / 100;
  return { def, metrics };
}

// ---------------------------------------------------------------- picking

function percentileFor(n: number, tag: LevelTag): number {
  if (Object.values(INTRO).includes(n)) return 0.1;
  if (tag === "breather") return 0.1;
  if (tag === "tricky") return 0.85;
  if (tag === "regatta") return 0.95;
  if (tag === "tutorial") return 0.3;
  return Math.max(0.05, Math.min(0.95, (n >= 60 ? 0.6 : 0.5) + chapterSlope(n)));
}

function pickFrom(rated: Built[], p: number): Built {
  rated.sort((a, b) => a.def.d - b.def.d);
  return rated[Math.min(rated.length - 1, Math.round(p * (rated.length - 1)))];
}

const FALLBACK: GenParams = { piers: 2, ferries: 4, berths: 5, colors: 2, big: 0, mix: 0.2, mystery: 0, chains: 0, tugs: 0, double: 0, families: 0 };

export function generateLevel(n: number, opts: { candidates?: number } = {}): Built {
  const tag = tagFor(n);
  const rng = new Rng(seedOf(n, GENERATOR_VERSION));
  const want = opts.candidates ?? 6;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 30; attempts++) {
    const built = makeLevel(n, tag, paramsFor(n, rng), rng);
    if (built) rated.push(built);
  }
  while (!rated.length) {
    const built = makeLevel(n, tag, FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, percentileFor(n, tag));
}

/** Daily Regatta: one mid-curve harbour per UTC day, the same for everyone, with one twist. */
export function generateDaily(dayKey: string, opts: { candidates?: number } = {}): Built {
  const rng = new Rng(seedOf(dayKey, "harbor-daily"));
  const want = opts.candidates ?? 5;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 30; attempts++) {
    const p = paramsFor(119, rng);
    p.need = undefined;
    p.families = 0;
    const built = makeLevel(0, "daily", p, rng);
    if (built) rated.push(built);
  }
  while (!rated.length) {
    const built = makeLevel(0, "daily", FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, 0.6);
}
