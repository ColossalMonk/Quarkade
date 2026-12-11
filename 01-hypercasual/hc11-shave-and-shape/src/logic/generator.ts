// Level generator (DESIGN.md §5): pick a shape, size the bar, blade and safe band from the difficulty
// curve, place the specials, then check the level can reach 100% (the blade fits the extra soap) and
// that the shape has no neck thin enough to crack by accident. Deterministic per level number (and
// the shelf soap the game asks for), so no level packs are needed.

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import { Grid } from "./grid.ts";
import type { LevelDef, LevelTag } from "./level.ts";
import { INTRO } from "./level.ts";
import { ALL_SHAPES, EXTRA_SHAPES, SHELF_SHAPES, SIDE_SHAPES, resolveShape } from "./shapes.ts";

export const GENERATOR_VERSION = "shave-v1";
export { INTRO };

/** Soap types every level can draw from (the game swaps in one the player owns). */
const ANY_SOAP = ["milk", "lavender", "mint", "strawberry", "ocean", "citrus", "rose", "charcoal", "rainbow", "honey", "galaxy", "glycerin"];
/** Charm kinds (data/soaps.ts CHARMS). */
const CHARM_KINDS = 6;

export function targetD(n: number): number {
  return 3 + 14 * (1 - Math.exp(-n / 180));
}

export interface Metrics {
  T: number;
  perimeter: number;
  complexity: number;
  extra: number;
  unreachable: number;
}

/** Measure a level (builds its grid; `columns` for the side of a turned bar). */
export function measure(def: LevelDef, columns?: Uint8Array | null): { grid: Grid; m: Metrics } {
  const grid = new Grid(def, columns);
  let perimeter = 0;
  let extra = 0;
  const { w } = grid;
  for (let k = 0; k < grid.cells.length; k++) {
    if (grid.target[k]) {
      if (!grid.target[k - 1] || !grid.target[k + 1] || !grid.target[k - w] || !grid.target[k + w]) perimeter++;
    } else if (grid.reach[k]) extra++;
  }
  // A digital disc scores about 0.81 on perimeter² / (4π·area), so normalise to 0 for a circle.
  const complexity = Math.max(0, (perimeter * perimeter) / (4 * Math.PI * grid.T) / 0.81 - 1);
  return { grid, m: { T: grid.T, perimeter, complexity, extra, unreachable: grid.unreachable } };
}

/** Difficulty score (DESIGN.md §5, calibrated with tools/curve.ts). */
export function rate(def: LevelDef, m: Metrics): number {
  return (
    1.2 * Math.min(4, m.complexity) +
    0.035 * (m.perimeter / def.blade) +
    6 / def.band +
    0.9 * Math.min(4, m.extra / m.T) +
    (def.holes ? 1 : 0) +
    0.6 * (def.pumice.length + def.charms.length) +
    (def.mirror ? 1.5 : 0)
  );
}

/**
 * Is the level fair? If the blade doesn't fit the extra soap it gets smaller; if the shape has a neck
 * thinner than three safe bands, the band gets narrower; past those limits the shape grows.
 */
export function validate(def: LevelDef, columns?: Uint8Array | null): { ok: boolean; def: LevelDef; m?: Metrics; grid?: Grid } {
  for (let tries = 0; tries < 10; tries++) {
    const { grid, m } = measure(def, columns);
    if (m.T < 900) return { ok: false, def };
    if (m.unreachable > m.T * 0.04) {
      if (def.blade > 3.5) def = { ...def, blade: Math.max(3.5, def.blade - 0.75) };
      else if (def.fill < 0.9) def = { ...def, fill: Math.min(0.9, def.fill + 0.06) };
      else return { ok: false, def };
      continue;
    }
    if (!grid.neckOk(3 * def.band)) {
      if (def.band > 1.5) def = { ...def, band: Math.max(1.5, def.band - 0.5) };
      else if (def.fill < 0.9) def = { ...def, fill: Math.min(0.9, def.fill + 0.06) };
      else return { ok: false, def };
      continue;
    }
    return { ok: true, def, m, grid };
  }
  return { ok: false, def };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const half = (v: number) => Math.round(v * 2) / 2;

export function tagOf(n: number): LevelTag {
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "showpiece";
  if (n % 5 === 0) return "breather";
  return "normal";
}

/** Place pumice and charms in the extra soap, far enough from the shape to cut round them. */
function placeSpecials(def: LevelDef, rng: Rng, pumice: number, charms: number): LevelDef {
  if (!pumice && !charms) return def;
  const grid = new Grid({ ...def, pumice: [], charms: [] });
  const spots: Array<[number, number, number]> = [];
  const free = (x: number, y: number, r: number) => spots.every(([sx, sy, sr]) => Math.hypot(sx - x, sy - y) > sr + r + def.blade * 2);
  const want: Array<"p" | "c"> = [...Array(pumice).fill("p"), ...Array(charms).fill("c")];
  const out: LevelDef = { ...def, pumice: [], charms: [] };
  for (const kind of want) {
    const r = kind === "p" ? rng.int(3, 5) : 4;
    for (let tries = 0; tries < 80; tries++) {
      const x = rng.int(r + 1, def.bar.w - r - 2) + 0.5;
      const y = rng.int(r + 1, def.bar.h - r - 2) + 0.5;
      const gx = x + grid.pad, gy = y + grid.pad;
      const k = Math.floor(gy) * grid.w + Math.floor(gx);
      if (grid.target[k] || grid.distOut[k] < r + def.blade * 2 + 3 || !grid.reach[k] || !free(x, y, r)) continue;
      spots.push([x, y, r]);
      if (kind === "p") out.pumice.push([x, y, r]);
      else out.charms.push({ x, y, r, kind: rng.int(0, CHARM_KINDS - 1) });
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------- Turn the bar

/** Grid columns holding soap in a carved front (or, before it's carved, its target). */
export function frontColumns(front: Grid, target = false): Uint8Array {
  const cols = new Uint8Array(front.w);
  for (let k = 0; k < front.cells.length; k++) if (target ? front.target[k] : front.cells[k]) cols[k % front.w] = 1;
  return cols;
}

/** The side of a turned bar: the side outline fitted across the front shape's width and the bar's depth. */
export function sideDef(def: LevelDef, front: Grid): LevelDef {
  const t = def.turn!;
  let i0 = Infinity, i1 = -Infinity;
  for (let k = 0; k < front.target.length; k++)
    if (front.target[k]) {
      const i = k % front.w;
      i0 = Math.min(i0, i);
      i1 = Math.max(i1, i);
    }
  return {
    ...def,
    shape: t.shape,
    holes: false,
    rot: 0,
    flip: false,
    bar: { w: def.bar.w, h: def.depth },
    fill: t.fill,
    blade: t.blade,
    band: t.band,
    pumice: [],
    charms: [],
    mirror: false,
    offset: undefined,
    box: [i0 - front.pad, 0, i1 + 1 - front.pad, def.depth],
    turn: undefined,
  };
}

/** Give a level a side to carve; false if the side can't be made fair. */
function addTurn(def: LevelDef, front: Grid, rng: Rng, p: number): boolean {
  def.depth = Math.round(def.bar.w * (0.72 + rng.next() * 0.16));
  def.turn = { shape: SIDE_SHAPES[rng.int(0, SIDE_SHAPES.length - 1)].id, fill: 0.86 + rng.next() * 0.06, blade: def.blade, band: Math.max(1.5, half(lerp(4, 2.5, p))) };
  const v = validate(sideDef(def, front), frontColumns(front, true));
  if (!v.ok) {
    def.turn = undefined;
    def.depth = 34;
    return false;
  }
  def.turn = { ...def.turn, fill: v.def.fill, blade: v.def.blade, band: v.def.band };
  return true;
}

/** Shapes a generated level may use at level n (the shelves open up as the game goes on). */
function shapePool(n: number, tag: LevelTag): string[] {
  const shelves = Math.min(SHELF_SHAPES.length, 1 + Math.floor(n / 40));
  const shelf = SHELF_SHAPES.slice(0, shelves).flat().map((s) => s.id);
  const extras = EXTRA_SHAPES.map((s) => s.id);
  if (tag === "breather") return extras;
  if (tag === "showpiece" || tag === "grand") return shelf.slice(-16);
  return [...extras, ...shelf];
}

export interface GenOptions {
  /** The shelf soap the game wants carved (normal levels). */
  shape?: string;
  candidates?: number;
}

export function generateLevel(n: number, opts: GenOptions = {}): { def: LevelDef; metrics: Metrics } {
  const rng = new Rng(seedOf(n, GENERATOR_VERSION, opts.shape ?? ""));
  const tag = tagOf(n);
  const goal = targetD(n) * (tag === "breather" ? 0.7 : tag === "showpiece" ? 1.2 : tag === "grand" ? 1.3 : 1);
  const p0 = 1 - Math.exp(-n / 180);
  const p = tag === "breather" ? p0 * 0.5 : tag === "normal" ? p0 : Math.min(1, p0 + 0.15);
  const pool = shapePool(n, tag);
  const intro = Object.entries(INTRO).find(([, lv]) => lv === n)?.[0];
  let best: { def: LevelDef; m: Metrics; score: number } | null = null;
  const want = opts.candidates ?? 5;
  for (let attempt = 0; attempt < want * 6 && (!best || attempt < want); attempt++) {
    let id = opts.shape ?? pool[rng.int(0, pool.length - 1)];
    if (!opts.shape && n > 30 && tag === "normal" && rng.chance(0.15)) id = `made:${rng.int(1, 1e9)}`;
    const shape = resolveShape(id);
    const holes = !!shape.holes && (intro === "holes" || (n > INTRO.holes && !intro && rng.chance(0.3))) && intro !== "turn";
    // Turn the bar: at its intro, on Grand Carves, and now and then after (the front stays plain).
    const turn = intro === "turn" || (n > INTRO.turn && !intro && (tag === "grand" || (tag === "normal" && rng.chance(0.12))));
    const mirror = !turn && !!shape.sym && (intro === "mirror" || (n > INTRO.mirror && !intro && rng.chance(0.25)));
    const w = Math.round(tag === "grand" ? 156 : lerp(116, 148, p) + rng.int(-6, 6));
    let def: LevelDef = {
      n,
      tag,
      shape: id,
      holes,
      rot: mirror || shape.sym ? 0 : (rng.next() - 0.5) * 0.5,
      flip: !mirror && rng.chance(0.5),
      bar: { w, h: Math.round(w * (1.14 + rng.next() * 0.16)) },
      depth: 34,
      fill: tag === "grand" ? 0.58 : lerp(0.84, 0.64, p) + (rng.next() - 0.5) * 0.08,
      blade: half(lerp(6.5, 4.5, p) + (rng.next() - 0.5)),
      band: Math.max(1.5, half(lerp(4.5, 2, p) + (rng.next() - 0.5) * 0.6)),
      soap: ANY_SOAP[rng.int(0, ANY_SOAP.length - 1)],
      pumice: [],
      charms: [],
      mirror,
      d: 0,
    };
    const charms = turn ? 0 : intro === "charms" ? 1 : n > INTRO.charms && !intro && rng.chance(0.35) ? (n > 150 && rng.chance(0.3) ? 2 : 1) : 0;
    const pumice = turn ? 0 : intro === "pumice" ? 2 : n > INTRO.pumice && !intro && rng.chance(0.35) ? rng.int(1, 3) : 0;
    def = placeSpecials(def, rng, pumice, charms);
    const v = validate(def);
    if (!v.ok || !v.m) continue;
    def = v.def;
    if (turn && !addTurn(def, v.grid!, rng, p) && intro === "turn") continue;
    def.d = Math.round((rate(def, v.m) + (def.turn ? 2 : 0)) * 10) / 10;
    const score = Math.abs(def.d - goal);
    if (!best || score < best.score) best = { def, m: v.m, score };
  }
  if (!best) {
    // Always give something playable: the soap asked for (or a circle) at an easy size.
    const plain: LevelDef = { n, tag, shape: opts.shape ?? "circle", holes: false, rot: 0, flip: false, bar: { w: 124, h: 148 }, depth: 34, fill: 0.84, blade: 5, band: 2.5, soap: "milk", pumice: [], charms: [], mirror: false, d: 3 };
    const v = validate(plain);
    const def = v.ok ? v.def : { ...plain, shape: "circle" };
    return { def, metrics: measure(def).m };
  }
  return { def: best.def, metrics: best.m };
}

export function generateDaily(day: string): { def: LevelDef; metrics: Metrics } {
  const rng = new Rng(seedOf(day, GENERATOR_VERSION, "daily"));
  const n = 140 + rng.int(0, 40);
  const shapes = ALL_SHAPES.filter((s) => s.id !== "square" && s.id !== "circle");
  const g = generateLevel(n, { shape: shapes[rng.int(0, shapes.length - 1)].id, candidates: 4 });
  g.def.tag = "daily";
  g.def.soap = ["galaxy", "rainbow", "honey", "charcoal", "rose", "citrus"][rng.int(0, 5)];
  return g;
}

// ---------------------------------------------------------------- tutorial (levels 1-20, hand-made)

const T = (shape: string, soap: string, extra: Partial<LevelDef> = {}): Omit<LevelDef, "n"> => ({
  tag: "normal",
  shape,
  holes: false,
  rot: 0,
  flip: false,
  bar: { w: 120, h: 140 },
  depth: 34,
  fill: 0.82,
  blade: 6.5,
  band: 4.5,
  soap,
  pumice: [],
  charms: [],
  mirror: false,
  d: 0,
  ...extra,
});

/** DESIGN.md §4 Tutorial. The Garden shelf's 8 soaps are carved along the way. */
export const TUTORIAL: Array<Omit<LevelDef, "n">> = [
  T("square", "milk", { bar: { w: 120, h: 150 }, fill: 1, offset: [0, -15], band: 5, blade: 7 }),
  T("circle", "milk", { bar: { w: 120, h: 132 }, fill: 0.86, band: 5, blade: 7 }),
  T("heart", "milk", { fill: 0.84, band: 5 }),
  T("square", "milk", { bar: { w: 130, h: 136 }, rot: Math.PI / 4, fill: 0.7, band: 5, blade: 7 }),
  T("drop", "milk", { tag: "breather", fill: 0.84, band: 5 }),
  T("leaf", "milk", { fill: 0.84 }),
  T("tulip", "milk", { fill: 0.82, blade: 5.5 }),
  T("daisy", "milk", { fill: 0.84, blade: 5 }),
  T("mushroom", "lavender", { fill: 0.8 }),
  T("gem", "mint", { tag: "showpiece", fill: 0.78, band: 4 }),
  T("acorn", "mint", { fill: 0.8, band: 4 }),
  T("circle", "strawberry", { holes: true, fill: 0.84, band: 4 }),
  T("bee", "lavender", { fill: 0.8, blade: 5.5, band: 4 }),
  T("apple", "mint", { fill: 0.8, band: 4 }),
  T("oval", "milk", { tag: "breather", fill: 0.84, band: 4.5 }),
  T("snail", "strawberry", { fill: 0.82, blade: 5, band: 3.5 }),
  T("house", "lavender", { bar: { w: 128, h: 150 }, fill: 0.76, band: 3.5 }),
  T("bell", "mint", { bar: { w: 128, h: 150 }, fill: 0.76, band: 3.5 }),
  T("clover", "strawberry", { bar: { w: 128, h: 150 }, fill: 0.76, blade: 5.5, band: 3.5 }),
  T("butterfly", "lavender", { tag: "showpiece", bar: { w: 132, h: 150 }, fill: 0.84, blade: 5, band: 3.5 }),
];

export function tutorialLevel(n: number): LevelDef | null {
  const t = TUTORIAL[n - 1];
  if (!t) return null;
  const def: LevelDef = { ...t, n, pumice: [...t.pumice], charms: [...t.charms] };
  if (!def.d) def.d = Math.round(rate(def, measure(def).m) * 10) / 10;
  return def;
}
