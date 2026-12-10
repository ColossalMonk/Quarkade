// Catnap Shuffle level generator, difficulty score and curve (DESIGN.md §5).
//
// Solvable by construction, then solved properly:
// 1. Start solved: mice with clear lines to their holes, furniture, and sleeping cats elsewhere.
// 2. Shuffle backwards: random slides (every slide can be undone by sliding back), preferring ones
//    that put cats across a mouse's line, while no cat is slid more than its sleep limit. Played
//    forwards, the shuffle reversed is a solution that wakes no cat.
// 3. Add the twists that don't need the shuffle (cushions, the vacuum), then solve with the
//    sleep-aware breadth-first search for par, and rate the room (cats slid twice, traps).

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import type { Board, CatDef, Dir, LevelDef, LevelTag, MouseDef } from "./rules.ts";
import { DX, DY, catCells, isWon, mouseLine, newBoard, occupancy, slide, slideRange } from "./rules.ts";
import { furthestArrangements, parOf, trapRate, twiceMoved } from "./solver.ts";

export const GENERATOR_VERSION = "catnap-v1";

/** Where each special first appears, alone, in an easier level with a tip. */
export const INTRO = { kittens: 12, cushions: 25, mice: 45, big: 61, vacuum: 91 };

// ---------------------------------------------------------------- rhythm

export function tagFor(n: number): LevelTag {
  if (n <= 20) return "tutorial";
  if (n >= 150 && n % 50 === 0) return "big";
  if (n % 10 === 0) return "tricky";
  if (n % 5 === 0) return "breather";
  return "normal";
}

function chapterSlope(n: number): number {
  return -0.2 + (((n - 21) % 10) / 9) * 0.3;
}

// ---------------------------------------------------------------- bands

export interface Band {
  w: [number, number];
  h: [number, number];
  cats: [number, number];
  furniture: [number, number];
  /** Random rooms tried per candidate (the deepest wins). */
  shuffle: [number, number];
  /** Smallest par accepted. */
  minPar: [number, number];
  kittens: number;
  cushions: number;
  mice: number;
  big: number;
  vacuum: number;
}

export function bandFor(n: number): Band {
  const on = (k: keyof typeof INTRO, v: number) => (n >= INTRO[k] ? v : 0);
  if (n <= 20) return { w: [6, 6], h: [6, 6], cats: [2, 6], furniture: [0, 1], shuffle: [3, 6], minPar: [1, 3], kittens: on("kittens", 0.3), cushions: 0, mice: 0, big: 0, vacuum: 0 };
  if (n <= 44) return { w: [6, 6], h: [6, 7], cats: [5, 8], furniture: [1, 2], shuffle: [5, 8], minPar: [3, 5], kittens: 0.25, cushions: on("cushions", 0.35), mice: 0, big: 0, vacuum: 0 };
  if (n <= 89) return { w: [6, 6], h: [7, 7], cats: [7, 10], furniture: [1, 2], shuffle: [6, 9], minPar: [4, 6], kittens: 0.25, cushions: 0.3, mice: on("mice", 0.25), big: on("big", 0.35), vacuum: 0 };
  if (n <= 200) return { w: [6, 7], h: [7, 7], cats: [8, 11], furniture: [1, 3], shuffle: [6, 10], minPar: [5, 7], kittens: 0.25, cushions: 0.3, mice: 0.25, big: 0.4, vacuum: on("vacuum", 0.3) };
  if (n <= 400) return { w: [7, 7], h: [7, 7], cats: [10, 12], furniture: [2, 3], shuffle: [7, 10], minPar: [6, 8], kittens: 0.25, cushions: 0.3, mice: 0.3, big: 0.4, vacuum: 0.3 };
  return { w: [6, 7], h: [7, 7], cats: [8, 12], furniture: [1, 3], shuffle: [6, 10], minPar: [5, 8], kittens: 0.25, cushions: 0.3, mice: 0.25, big: 0.35, vacuum: 0.25 };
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
  cats: number;
  furniture: number;
  shuffle: number;
  minPar: number;
  kittens: number;
  cushions: number;
  mice: number;
  big: number;
  vacuum: number;
  need?: keyof typeof INTRO;
}

const lerp = (r: [number, number], t: number) => r[0] + (r[1] - r[0]) * t;

export function paramsFor(n: number, rng: Rng): GenParams {
  const band = bandFor(n);
  const tag = tagFor(n);
  const t = Math.max(0, Math.min(1, bandProgress(n) + (rng.next() - 0.5) * 0.4));
  const tune = tag === "breather" ? -0.35 : tag === "tricky" ? 0.25 : tag === "big" ? 0.4 : 0;
  const tt = Math.max(0, Math.min(1, t + tune));
  const p: GenParams = {
    w: Math.round(lerp(band.w, tt)),
    h: Math.round(lerp(band.h, tt)),
    cats: Math.round(lerp(band.cats, tt)),
    furniture: Math.round(lerp(band.furniture, tt)),
    shuffle: Math.round(lerp(band.shuffle, tt)),
    minPar: Math.round(lerp(band.minPar, tt)),
    kittens: band.kittens,
    cushions: rng.chance(band.cushions) ? 1 : 0,
    mice: rng.chance(band.mice) ? 2 : 1,
    big: rng.chance(band.big) ? 1 : 0,
    vacuum: rng.chance(band.vacuum) ? 1 : 0,
  };
  if (tag === "big") {
    p.w = 7;
    p.h = 7;
    p.cats = Math.max(p.cats, 11);
    p.shuffle += 4;
  }
  for (const [k, lv] of Object.entries(INTRO)) {
    if (n !== lv) continue;
    p.kittens = k === "kittens" ? 0.5 : 0;
    p.cushions = k === "cushions" ? 1 : 0;
    p.mice = k === "mice" ? 2 : 1;
    p.big = k === "big" ? 1 : 0;
    p.vacuum = k === "vacuum" ? 1 : 0;
    p.need = k as keyof typeof INTRO;
    p.minPar = Math.max(2, p.minPar - 2);
  }
  return p;
}

// ---------------------------------------------------------------- difficulty

export interface Metrics {
  cats: number;
  tiles: number;
  par: number;
  twice: number;
  traps: number;
  furniture: number;
  specials: number;
}

export function difficultyScore(m: Metrics): number {
  return 0.4 * m.cats + 0.1 * m.tiles + 0.5 * m.par + 1.5 * m.twice + 3 * m.traps + 0.5 * m.furniture + m.specials;
}

export function targetD(n: number): number {
  return 3 + 14 * (1 - Math.exp(-n / 180));
}

export interface Built {
  def: LevelDef;
  metrics: Metrics;
}

// ---------------------------------------------------------------- building

function lineCells(w: number, h: number, m: MouseDef): number[] {
  const out: number[] = [];
  let x = m.cell % w;
  let y = Math.floor(m.cell / w);
  for (;;) {
    x += DX[m.dir];
    y += DY[m.dir];
    if (x < 0 || y < 0 || x >= w || y >= h) return out;
    out.push(y * w + x);
  }
}

function placeMice(rng: Rng, p: GenParams, n: number): MouseDef[] | null {
  const mice: MouseDef[] = [];
  const used = new Set<number>();
  for (let i = 0; i < p.mice; i++) {
    for (let t = 0; t < 40; t++) {
      // Early levels: the mouse heads right, like the classic; later any wall.
      const dir = (n < 30 && i === 0 ? 1 : rng.int(0, 3)) as Dir;
      const horiz = dir === 1 || dir === 3;
      const lineLen = rng.int(3, (horiz ? p.w : p.h) - 1);
      const along = horiz ? (dir === 1 ? p.w - 1 - lineLen : lineLen) : dir === 2 ? p.h - 1 - lineLen : lineLen;
      const across = rng.int(1, (horiz ? p.h : p.w) - 2);
      const x = horiz ? along : across;
      const y = horiz ? across : along;
      if (x < 0 || y < 0 || x >= p.w || y >= p.h) continue;
      const m: MouseDef = { cell: y * p.w + x, dir };
      const cells = [m.cell, ...lineCells(p.w, p.h, m)];
      if (cells.some((c) => used.has(c))) continue;
      for (const c of cells) used.add(c);
      mice.push(m);
      break;
    }
  }
  return mice.length === p.mice ? mice : null;
}

/** A random cat that fits on free tiles, or null. */
function randomCat(rng: Rng, p: GenParams, def: LevelDef, taken: Set<number>, slot: number, allowBig: boolean): CatDef | null {
  for (let t = 0; t < 40; t++) {
    const big = allowBig && rng.chance(0.5);
    const kit = !big && rng.chance(p.kittens);
    const len = big ? 3 : kit ? 2 : rng.chance(0.7) ? 3 : 2;
    const axis = rng.int(0, 1) as 0 | 1;
    const wide = big ? 2 : 1;
    const maxX = p.w - (axis === 0 ? len : wide);
    const maxY = p.h - (axis === 1 ? len : wide);
    if (maxX < 0 || maxY < 0) continue;
    const cat: CatDef = { x: rng.int(0, maxX), y: rng.int(0, maxY), axis, len, b: slot };
    if (big) cat.wide = 1;
    if (kit) cat.kit = 1;
    const tmp = { ...def, cats: [cat] } as LevelDef;
    const cells = catCells(tmp, 0, cat.x, cat.y);
    if (cells.some((c) => taken.has(c))) continue;
    return cat;
  }
  return null;
}

/** Tiles no cat may cover: furniture, mice, cushions and the vacuum's track. */
function fixedTiles(def: LevelDef): Set<number> {
  const s = new Set<number>([...def.furniture, ...def.mice.map((m) => m.cell), ...(def.cushions ?? []), ...(def.vacuum?.track ?? [])]);
  return s;
}

function catTiles(def: LevelDef, skip = -1): Set<number> {
  const s = new Set<number>();
  def.cats.forEach((_, c) => {
    if (c === skip) return;
    for (const cell of catCells(def, c, def.cats[c].x, def.cats[c].y)) s.add(cell);
  });
  return s;
}

/** Every mouse starts blocked. */
function allBlocked(def: LevelDef): boolean {
  const b = newBoard(def);
  const occ = occupancy(b);
  for (let i = 0; i < def.mice.length; i++) {
    const o = Int16Array.from(occ);
    o[def.mice[i].cell] = -1;
    if (mouseLine(b, i, o)) return false;
  }
  return true;
}

/** Sleep-aware par of a room as it stands (-1 if a mouse is already free, it can't be solved, or the search is too big). */
function parNow(def: LevelDef, maxNodes: number): { par: number; plan: Array<[number, number]> | null } {
  if (!allBlocked(def)) return { par: -1, plan: null };
  const r = parOf(def, maxNodes);
  return r.plan && !r.capped ? { par: r.plan.length, plan: r.plan } : { par: -1, plan: null };
}

export function makeLevel(n: number, tag: LevelTag, p: GenParams, rng: Rng, opts: { rate?: boolean } = {}): Built | null {
  const mice = placeMice(rng, p, n);
  if (!mice) return null;
  const lines = new Set<number>();
  for (const m of mice) for (const c of lineCells(p.w, p.h, m)) lines.add(c);
  const def: LevelDef = { n, w: p.w, h: p.h, furniture: [], cats: [], mice, par: 0, sol: [], d: 0, tag };
  for (let i = 0; i < p.furniture * 4 && def.furniture.length < p.furniture; i++) {
    const c = rng.int(0, p.w * p.h - 1);
    if (!lines.has(c) && !mice.some((m) => m.cell === c) && !def.furniture.includes(c)) def.furniture.push(c);
  }
  if (p.cushions) {
    const cands = [...Array(p.w * p.h).keys()].filter((c) => !lines.has(c) && !def.furniture.includes(c) && !mice.some((m) => m.cell === c));
    rng.shuffle(cands);
    def.cushions = cands.slice(0, rng.int(1, 2));
  }
  const slots = [0, 1, 2, 3, 4, 5, 6, 7];
  rng.shuffle(slots);
  // 1-2. Many random rooms (the cats' lanes, anywhere but the mice and furniture; a cat lying along a
  //      mouse's line could never leave it, so cats only cross the lines). For each, explore the
  //      arrangements (ignoring sleep), and try the furthest from solved with the sleep-aware solver.
  //      Keep the deepest room that can be solved without waking a cat.
  const fixed = fixedTiles(def);
  const along = (cat: CatDef) =>
    mice.some((m) => {
      const horiz = m.dir === 1 || m.dir === 3;
      if ((cat.axis === 0) !== horiz) return false;
      const tmp = { ...def, cats: [cat] } as LevelDef;
      const line = new Set(lineCells(p.w, p.h, m));
      return catCells(tmp, 0, cat.x, cat.y).some((c) => line.has(c));
    });
  let cur: { par: number; plan: Array<[number, number]>; cats: CatDef[] } | null = null;
  const score = (par: number, plan: Array<[number, number]>) => par * 10 + twiceMoved(plan) * 3;
  for (let room = 0; room < p.shuffle; room++) {
    def.cats = [];
    for (let i = 0; i < p.cats * 10 && def.cats.length < p.cats; i++) {
      const taken = new Set<number>([...fixed, ...catTiles(def)]);
      const cat = randomCat(rng, p, def, taken, slots[def.cats.length % 8], p.big > 0 && !def.cats.some((c) => c.wide));
      if (cat && !along(cat)) def.cats.push(cat);
    }
    if (def.cats.length < Math.max(1, p.cats - 2)) continue;
    const far = furthestArrangements(def, 5000);
    if (!far.length || (cur && far[0].dist * 10 + 6 <= score(cur.par, cur.plan))) continue;
    for (let k = 0; k < Math.min(far.length, 4); k++) {
      if (cur && far[k].dist * 10 + 6 <= score(cur.par, cur.plan)) break;
      def.cats.forEach((cat, c) => {
        if (cat.axis === 0) cat.x = far[k].offsets[c];
        else cat.y = far[k].offsets[c];
      });
      const r = parNow(def, 10000);
      if (!r.plan) continue;
      if (!cur || score(r.par, r.plan) > score(cur.par, cur.plan)) cur = { par: r.par, plan: r.plan, cats: def.cats.map((c) => ({ ...c })) };
    }
  }
  if (!cur || cur.par <= 0) return null;
  def.cats = cur.cats;
  let plan = cur.plan;
  // 3. The vacuum goes on a free straight track across a mouse's line; check the room again with it.
  if (p.vacuum) {
    const occ0 = occupancy(newBoard(def));
    const tracks: number[][] = [];
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++)
        for (const axis of [0, 1]) {
          const t: number[] = [];
          for (let k = 0; k < 5; k++) {
            const cx = axis === 0 ? x + k : x;
            const cy = axis === 0 ? y : y + k;
            if (cx >= p.w || cy >= p.h) break;
            const cell = cy * p.w + cx;
            if (occ0[cell] !== -1 || def.cushions?.includes(cell)) break;
            t.push(cell);
          }
          if (t.length >= 3 && t.some((c) => lines.has(c))) tracks.push(t);
        }
    if (!tracks.length) return null;
    def.vacuum = { track: rng.pick(tracks), at: 0, step: 1 };
    const r = parNow(def, 30000);
    if (!r.plan) return null;
    plan = r.plan;
  }
  if (plan.length < p.minPar) return null;
  def.par = plan.length;
  def.sol = plan;
  const replay = newBoard(def);
  for (const [c, d] of def.sol) if (!slide(replay, c, d)) return null;
  if (!isWon(replay) || replay.woke >= 0) return null;
  const twice = twiceMoved(def.sol);
  if (p.need === "kittens" && !def.cats.some((c) => c.kit)) return null;
  if (p.need === "big" && !def.cats.some((c) => c.wide)) return null;
  if (p.need === "mice" && mice.length < 2) return null;
  const traps = opts.rate === false ? 0 : trapRate(newBoard(def));
  const metrics: Metrics = {
    cats: def.cats.length,
    tiles: p.w * p.h,
    par: def.par,
    twice,
    traps,
    furniture: def.furniture.length,
    specials: 0.3 * def.cats.filter((c) => c.kit).length + (def.cushions ? 0.8 : 0) + (mice.length > 1 ? 1 : 0) + (def.cats.some((c) => c.wide) ? 0.8 : 0) + (def.vacuum ? 1.2 : 0),
  };
  def.d = Math.round(difficultyScore(metrics) * 100) / 100;
  return { def, metrics };
}

// ---------------------------------------------------------------- picking

function percentileFor(n: number, tag: LevelTag): number {
  if (Object.values(INTRO).includes(n)) return 0.1;
  if (tag === "breather") return 0.1;
  if (tag === "tricky") return 0.85;
  if (tag === "big") return 0.95;
  if (tag === "tutorial") return 0.3;
  return Math.max(0.05, Math.min(0.95, (n >= 60 ? 0.6 : 0.5) + chapterSlope(n)));
}

function pickFrom(rated: Built[], p: number): Built {
  rated.sort((a, b) => a.def.d - b.def.d);
  return rated[Math.min(rated.length - 1, Math.round(p * (rated.length - 1)))];
}

const FALLBACK: GenParams = { w: 6, h: 6, cats: 3, furniture: 0, shuffle: 4, minPar: 1, kittens: 0, cushions: 0, mice: 1, big: 0, vacuum: 0 };

export function generateLevel(n: number, opts: { candidates?: number } = {}): Built {
  const tag = tagFor(n);
  const rng = new Rng(seedOf(n, GENERATOR_VERSION));
  const want = opts.candidates ?? 6;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 40; attempts++) {
    const built = makeLevel(n, tag, paramsFor(n, rng), rng);
    if (built) rated.push(built);
  }
  for (let i = 0; !rated.length; i++) {
    if (i > 500) throw new Error(`catnap: no level ${n}`);
    const built = makeLevel(n, tag, FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, percentileFor(n, tag));
}

/** Daily Nap: one mid-curve room per UTC day, the same for everyone. */
export function generateDaily(dayKey: string, opts: { candidates?: number } = {}): Built {
  const rng = new Rng(seedOf(dayKey, "catnap-daily"));
  const want = opts.candidates ?? 5;
  const rated: Built[] = [];
  for (let attempts = 0; rated.length < want && attempts < want * 40; attempts++) {
    const p = paramsFor(119, rng);
    p.need = undefined;
    const built = makeLevel(0, "daily", p, rng);
    if (built) rated.push(built);
  }
  for (let i = 0; !rated.length; i++) {
    if (i > 500) throw new Error(`catnap: no daily ${dayKey}`);
    const built = makeLevel(0, "daily", FALLBACK, rng);
    if (built) rated.push(built);
  }
  return pickFrom(rated, 0.6);
}

/** For the board type import (keeps the module's public surface tidy). */
export type { Board };
