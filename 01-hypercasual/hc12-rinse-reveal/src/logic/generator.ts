// Level generator (DESIGN.md §5): pick an object and its pattern, lay grime layers by the difficulty
// curve, place gum, stickers, sparkles (and a back side), then size the tank: the water a tidy player
// needs (each cell washed with its cheapest nozzle, spread over the nozzle's footprint, times a route
// factor for overlapping strokes) times the curve's slack. tools/selftest.ts checks a real bot washing
// on the same grid stays within the tank. Deterministic per level number (and the object asked for).

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import type { GrimeType, LayerDef, LevelDef, LevelTag, NozzleId, SideDef } from "./level.ts";
import { GUM_HARDNESS, HARDNESS, INTRO, NOZZLES, STREAK_HARDNESS, nozzle } from "./level.ts";
import { WashGrid } from "./wash.ts";
import { botWash } from "./bot.ts";
import { ALL_OBJECTS, SETS } from "./objects.ts";
import { FAMILIES } from "../data/patterns.ts";

export const GENERATOR_VERSION = "rinse-v1";
export { INTRO };

/** Overlap and travel between strokes. */
export const ROUTE = 1.35;
/** Water for aiming and moving about, per level. */
export const OVERHEAD = 1.5;

export function targetD(n: number): number {
  return 3 + 10 * (1 - Math.exp(-n / 180));
}

export function tagOf(n: number): LevelTag {
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "big";
  if (n % 5 === 0) return "breather";
  return "normal";
}

export function nozzlesAt(n: number): NozzleId[] {
  return NOZZLES.filter((z) => n >= z.unlock).map((z) => z.id);
}

/** Water a tidy player needs for one side: every cell with its cheapest nozzle. */
export function waterNeeded(def: LevelDef, side: SideDef = def): number {
  const g = new WashGrid(def, side);
  const zs = def.nozzles.map(nozzle);
  const area = (r: number) => Math.PI * r * r;
  const soap = zs.find((z) => z.id === "soap");
  let total = 0;
  for (let k = 0; k < g.inside.length; k++) {
    if (!g.inside[k] || g.dirt(k) <= 0.04) continue;
    let best = Infinity;
    for (const z of zs) {
      if (z.id === "soap") continue;
      if (z.id === "jet" && g.sticker[k]) continue;
      for (const foam of soap ? [false, true] : [false]) {
        let t = 0;
        const add = (thick: number, h: number) => {
          if (thick <= 0) return;
          const rt = WashGrid.rate(z.strength, h, foam);
          t = rt > 0 ? t + thick / rt : Infinity;
        };
        add(g.gum[k], GUM_HARDNESS);
        add(g.streak[k], STREAK_HARDNESS);
        g.layers.forEach((l, li) => add(l[k], g.hardness[li]));
        let water = (z.use * t) / area(z.radius);
        if (foam && soap) water += (soap.use * 0.25) / area(soap.radius);
        best = Math.min(best, water);
      }
    }
    // Something only Turbo could shift: count it as a slow Jet (the level design avoids this).
    total += Number.isFinite(best) ? best : 0.02;
  }
  return total * ROUTE + OVERHEAD;
}

export interface Metrics {
  cells: number;
  need: number;
  hardness: number;
}

/** Difficulty score (DESIGN.md §5, calibrated with tools/curve.ts). */
export function rate(def: LevelDef, slack = 1.8): number {
  const layers = def.layers.length;
  const avgH = def.layers.reduce((a, l) => a + HARDNESS[l.type], 0) / Math.max(1, layers);
  const cover = def.layers.reduce((a, l) => a + l.cover, 0) / Math.max(1, layers);
  const size = (def.grid.w * def.grid.h) / (120 * 150);
  return (
    1.5 * layers +
    1.2 * avgH +
    2 * cover +
    3 * (2 - slack) +
    0.5 * size +
    0.4 * def.gum.length +
    0.6 * def.stickers.length +
    (def.drips ? 1.5 : 0) +
    (def.back ? 2 : 0)
  );
}

const needCache = new WeakMap<LevelDef, number>();
function waterNeededCached(def: LevelDef): number {
  let v = needCache.get(def);
  if (v === undefined) {
    v = waterNeeded(def) + (def.back ? waterNeeded(def, def.back) : 0);
    needCache.set(def, v);
  }
  return v;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Grime types a level may use at level n, softest first. */
function grimeAt(n: number): GrimeType[] {
  const out: GrimeType[] = ["dust", "mud"];
  if (n >= 6) out.push("moss");
  if (n >= INTRO.gum) out.push("rust");
  if (n >= 16) out.push("paint");
  return out;
}

/** Tank slack over a tidy bot's water: half the tank left early, just ★★★ (35% left) late. */
export function slackAt(n: number, tag: LevelTag): number {
  return lerp(2.0, 1.6, 1 - Math.exp(-n / 180)) + (tag === "breather" ? 0.2 : 0);
}

/** Size the tank from the bot washing the level for real (both sides). */
function sizeTank(def: LevelDef, slack: number): void {
  const water = botWash(def).water + (def.back ? botWash(def, def.back).water : 0);
  def.tank = Math.round(Math.max(4, water) * slack * 10) / 10;
}

/** A random point well inside the object (for gum, stickers and sparkles). */
function insidePoint(g: WashGrid, rng: Rng, margin: number): [number, number] | null {
  for (let tries = 0; tries < 200; tries++) {
    const x = rng.int(margin, g.w - margin - 1) + 0.5, y = rng.int(margin, g.h - margin - 1) + 0.5;
    let ok = true;
    for (let a = 0; a < 8 && ok; a++) {
      const px = Math.floor(x + Math.cos((a * Math.PI) / 4) * margin), py = Math.floor(y + Math.sin((a * Math.PI) / 4) * margin);
      if (px < 0 || py < 0 || px >= g.w || py >= g.h || !g.inside[py * g.w + px]) ok = false;
    }
    if (ok && g.inside[Math.floor(y) * g.w + Math.floor(x)]) return [x, y];
  }
  return null;
}

function makeSide(def: LevelDef, rng: Rng, n: number, p: number, opts: { layers: number; gum: number; stickers: number; drips: boolean }): SideDef {
  const kinds = grimeAt(n);
  const layers: LayerDef[] = [];
  // Harder grime underneath, softer on top.
  // Different grime types, from the harder end of what's open; drips need mud or moss on top.
  const pool = rng.shuffle(kinds.slice(Math.max(0, kinds.length - 4)));
  let picks = pool.slice(0, Math.min(opts.layers, pool.length));
  picks.sort((a, b) => HARDNESS[a] - HARDNESS[b]);
  if (opts.drips && !["mud", "moss"].includes(picks[0])) picks = [(rng.chance(0.5) ? "mud" : "moss") as GrimeType, ...picks.filter((t) => t !== "mud" && t !== "moss")].slice(0, Math.max(1, opts.layers));
  const uniq = [...new Set(picks)];
  // The top layer coats most of the object; the ones under it are patches.
  uniq.forEach((type, i) => layers.push({ type, cover: i === 0 ? Math.min(1, lerp(0.62, 1, p) + (rng.next() - 0.5) * 0.16) : 0.35 + rng.next() * 0.3, seed: rng.int(1, 1e9) }));
  const side: SideDef = {
    pattern: { family: FAMILIES[rng.int(0, FAMILIES.length - 1)].id, palette: rng.int(0, 7), seed: rng.int(1, 1e9) },
    layers,
    gum: [],
    stickers: [],
    sparkles: [],
  };
  const g = new WashGrid({ ...def, ...side, back: undefined }, side);
  for (let i = 0; i < opts.gum; i++) {
    const pt = insidePoint(g, rng, 6);
    if (pt) side.gum.push([pt[0], pt[1], rng.int(4, 6)]);
  }
  for (let i = 0; i < opts.stickers; i++) {
    const s = rng.int(7, 10);
    const pt = insidePoint(g, rng, s + 2);
    if (pt && side.stickers.every((o) => Math.hypot(o.x - pt[0], o.y - pt[1]) > o.s + s + 4) && side.gum.every(([gx, gy, gr]) => Math.hypot(gx - pt[0], gy - pt[1]) > gr + s + 2))
      side.stickers.push({ x: pt[0], y: pt[1], s, kind: rng.int(0, 4) });
  }
  const sparkles = rng.int(n < 3 ? 0 : 1, 3);
  for (let i = 0; i < sparkles; i++) {
    const pt = insidePoint(g, rng, 4);
    if (pt) side.sparkles.push(pt);
  }
  return side;
}

export interface GenOptions {
  /** The gallery object the game wants washed (normal levels). */
  object?: string;
  candidates?: number;
}

/** Objects a generated level may use at level n (the sets open up as the game goes on). */
function objectPool(n: number): string[] {
  const sets = Math.min(SETS.length, 1 + Math.floor(n / 40));
  return SETS.slice(0, sets).flatMap((s) => s.objects.map((o) => o.id));
}

export function generateLevel(n: number, opts: GenOptions = {}): { def: LevelDef } {
  const rng = new Rng(seedOf(n, GENERATOR_VERSION, opts.object ?? ""));
  const tag = tagOf(n);
  const goal = targetD(n) * (tag === "breather" ? 0.7 : tag === "big" ? 1.15 : tag === "grand" ? 1.3 : 1);
  const p0 = 1 - Math.exp(-n / 180);
  const p = tag === "breather" ? p0 * 0.5 : p0;
  const pool = objectPool(n);
  const intro = Object.entries(INTRO).find(([, lv]) => lv === n)?.[0];
  let best: { def: LevelDef; score: number } | null = null;
  const want = opts.candidates ?? 4;
  for (let c = 0; c < want || (!best && c < 24); c++) {
    const object = opts.object ?? pool[rng.int(0, pool.length - 1)];
    const big = tag === "big" || tag === "grand";
    const grid = big ? { w: 140, h: 172 } : { w: 120, h: 150 };
    const maxLayers = n < INTRO.layers ? 1 : n < 90 ? 2 : 3;
    const layers = intro === "layers" ? 2 : rng.int(1, maxLayers);
    const gum = n < INTRO.gum ? 0 : intro === "gum" ? 3 : rng.chance(0.4) ? rng.int(1, 4) : 0;
    const stickers = n < INTRO.stickers ? 0 : intro === "stickers" ? 2 : rng.chance(0.35) ? rng.int(1, 3) : 0;
    const drips = intro === "drips" || (n > INTRO.drips && !intro && rng.chance(0.3));
    const sides = intro === "sides" || tag === "grand" || (n > INTRO.sides && !intro && tag === "normal" && rng.chance(0.1));
    const base: LevelDef = {
      n,
      tag,
      object,
      grid,
      size: 0.84 + rng.next() * 0.08,
      drips,
      tank: 0,
      nozzles: nozzlesAt(n),
      d: 0,
      pattern: { family: "stripes", palette: 0, seed: 0 },
      layers: [],
      gum: [],
      stickers: [],
      sparkles: [],
    };
    const opt = { layers, gum: intro === "stickers" || intro === "drips" ? 0 : gum, stickers, drips };
    const front = makeSide(base, rng, n, p, opt);
    // The stickers intro needs room for them: try another object.
    if (intro === "stickers" && !front.stickers.length && c < 20) continue;
    const def: LevelDef = { ...base, ...front };
    if (sides) def.back = makeSide(base, rng, n, p, { ...opt, drips: false });
    // Keep a level to its time budget: thin the grime if a tidy wash would take too long.
    const budget = (big ? 34 : 24) + 14 * p0;
    let need = waterNeeded(def) + (def.back ? waterNeeded(def, def.back) : 0);
    for (let thin = 0; thin < 4 && need > budget * (def.back ? 1.6 : 1); thin++) {
      for (const sd of [def, def.back].filter(Boolean) as SideDef[]) for (const l of sd.layers) l.cover *= 0.82;
      need = waterNeeded(def) + (def.back ? waterNeeded(def, def.back) : 0);
    }
    def.tank = Math.round(need * slackAt(n, tag) * 10) / 10;
    needCache.set(def, need);
    def.d = Math.round(rate(def, slackAt(n, tag)) * 10) / 10;
    const score = Math.abs(def.d - goal);
    if (!best || score < best.score) best = { def, score };
  }
  const def = best!.def;
  sizeTank(def, slackAt(n, tag));
  return { def };
}

export function generateDaily(day: string): { def: LevelDef } {
  const rng = new Rng(seedOf(day, GENERATOR_VERSION, "daily"));
  const n = 130 + rng.int(0, 40);
  const g = generateLevel(n, { object: ALL_OBJECTS[rng.int(0, ALL_OBJECTS.length - 1)].id, candidates: 3 });
  g.def.tag = "daily";
  return g;
}

// ---------------------------------------------------------------- tutorial (levels 1-20, hand-made)

interface TutSpec {
  object: string;
  layers: Array<[GrimeType, number]>;
  tag?: LevelTag;
  gum?: number;
  sparkles?: number;
  slack?: number;
}

/** DESIGN.md §4 Tutorial. The Garage set's 8 objects are washed along the way. */
export const TUTORIAL: TutSpec[] = [
  { object: "tyre", layers: [["dust", 0.7]], sparkles: 0 },
  { object: "bench", layers: [["mud", 0.75]], sparkles: 0, slack: 2.4 },
  { object: "toolbox", layers: [["mud", 0.85]], sparkles: 1, slack: 2.2 },
  { object: "kettle", layers: [["mud", 0.9]], sparkles: 1, slack: 2.0 },
  { object: "beachball", layers: [["dust", 0.9]], tag: "breather", sparkles: 2, slack: 2.2 },
  { object: "cardoor", layers: [["moss", 0.75]], sparkles: 1, slack: 2.0 },
  { object: "teapot", layers: [["mud", 0.9]], sparkles: 1, slack: 1.9 },
  { object: "skateboard", layers: [["dust", 0.95]], sparkles: 2, slack: 1.8 },
  { object: "mailbox", layers: [["moss", 0.9]], sparkles: 1, slack: 1.8 },
  { object: "fridge", layers: [["mud", 1]], tag: "big", sparkles: 2, slack: 1.8 },
  { object: "gnome", layers: [["moss", 0.95]], sparkles: 1, slack: 1.75 },
  { object: "bike", layers: [["rust", 0.7]], gum: 3, sparkles: 1, slack: 1.8 },
  { object: "hydrant", layers: [["rust", 0.8]], sparkles: 1, slack: 1.75 },
  { object: "mower", layers: [["mud", 0.9]], gum: 2, sparkles: 1, slack: 1.7 },
  { object: "cone", layers: [["dust", 0.9]], tag: "breather", sparkles: 2, slack: 1.9 },
  { object: "pan", layers: [["paint", 0.7]], sparkles: 1, slack: 1.7 },
  { object: "hosereel", layers: [["rust", 0.9]], sparkles: 1, slack: 1.65 },
  { object: "phonebox", layers: [["mud", 1]], sparkles: 2, slack: 1.6 },
  { object: "rocket", layers: [["paint", 0.8]], sparkles: 1, slack: 1.6 },
  { object: "wheelbarrow", layers: [["rust", 0.95]], tag: "big", gum: 2, sparkles: 2, slack: 1.6 },
];

export function tutorialLevel(n: number): LevelDef | null {
  const t = TUTORIAL[n - 1];
  if (!t) return null;
  const rng = new Rng(seedOf(n, GENERATOR_VERSION, "tutorial"));
  const big = t.tag === "big";
  const base: LevelDef = {
    n,
    tag: t.tag ?? "normal",
    object: t.object,
    grid: big ? { w: 140, h: 172 } : { w: 120, h: 150 },
    size: n === 1 ? 0.78 : 0.86,
    drips: false,
    tank: 0,
    nozzles: nozzlesAt(n),
    d: 0,
    pattern: { family: ["stripes", "dots", "checks"][n % 3], palette: n % 8, seed: rng.int(1, 1e9) },
    layers: t.layers.map(([type, cover]) => ({ type, cover, seed: rng.int(1, 1e9) })),
    gum: [],
    stickers: [],
    sparkles: [],
  };
  const g = new WashGrid(base);
  for (let i = 0; i < (t.gum ?? 0); i++) {
    const pt = insidePoint(g, rng, 6);
    if (pt) base.gum.push([pt[0], pt[1], 5]);
  }
  for (let i = 0; i < (t.sparkles ?? 1); i++) {
    const pt = insidePoint(g, rng, 4);
    if (pt) base.sparkles.push(pt);
  }
  if (n > 1) {
    needCache.set(base, waterNeeded(base));
    sizeTank(base, t.slack ?? 1.8);
  }
  base.d = Math.round(rate(base, t.slack ?? 2) * 10) / 10;
  return base;
}
