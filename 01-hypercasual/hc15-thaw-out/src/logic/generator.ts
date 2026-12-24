// Level generator (DESIGN.md §7): grain from a seed, the item over the middle cells, the level's
// specials, then the solver. A level is kept only if it can be freed without a hit; of a few
// candidates the one whose par is nearest the curve wins. Deterministic per level (and item asked for).

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import { READY } from "./halls.ts";
import { Ice, buildGrain, greedy, solve } from "./ice.ts";
import type { Pt } from "./ice.ts";

export const GENERATOR_VERSION = "thaw-v1";
export const INTRO = { frost: 12, bubbles: 25, tough: 45, two: 61, freeze: 91 };
export type LevelTag = "normal" | "breather" | "big" | "grand" | "custom";
/** Strikes a crack survives in deep freeze. */
export const HEAL = 3;

export interface Placed {
  id: string;
  x: number;
  y: number;
  r: number;
}

export interface LevelDef {
  n: number;
  tag: LevelTag;
  hall: number;
  seed: number;
  cells: number;
  force: number;
  items: Placed[];
  frosted: number[];
  tough: number[];
  bubbles: number[];
  heal: number;
  rest: number;
  plan: number[];
  par: number;
  /** Strikes a careless (greedy) player needs; 0 when they get stuck. */
  greedy: number;
  D: number;
}

/** The block's half height (its half width is 1). */
export const HALF_H = 1.14;
const C = 0.13;
export const OUTLINE: Pt[] = [[-1 + C, -HALF_H], [1 - C, -HALF_H], [1, -HALF_H + C], [1, HALF_H - C], [1 - C, HALF_H], [-1 + C, HALF_H], [-1, HALF_H - C], [-1, -HALF_H + C]];

/** Rebuild a level's block (grain and rules) from its definition. */
export function iceOf(def: Pick<LevelDef, "seed" | "cells" | "force" | "items" | "tough" | "bubbles" | "heal" | "rest">): Ice {
  const rng = new Rng(def.seed);
  const pts: Pt[] = Array.from({ length: def.cells }, () => [(rng.next() * 2 - 1) * 0.96, (rng.next() * 2 - 1) * HALF_H * 0.96]);
  const g = buildGrain(pts, OUTLINE);
  const item = g.cells.map((c) => def.items.findIndex((it) => Math.hypot(c.c[0] - it.x, c.c[1] - it.y) < it.r));
  return new Ice(g, { item, force: def.force, tough: def.tough, bubbles: def.bubbles, heal: def.heal, rest: def.rest });
}

export function targetD(n: number): number {
  return 3 + 4 * (1 - Math.exp(-n / 150));
}

export function tagOf(n: number): LevelTag {
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "big";
  if (n % 5 === 0) return "breather";
  return "normal";
}

interface Want {
  cells: number;
  force: number;
  par: number;
  r: number;
  frost: number;
  bubbles: number;
  tough: number;
  heal: number;
  rest: number;
}

export function difficulty(d: LevelDef): number {
  const gap = d.greedy ? Math.max(0, Math.min(4, d.greedy - d.par)) : 2;
  const specials = (d.frosted.length ? 1 : 0) + (d.bubbles.length ? 1 : 0) + (d.tough.length ? 1 : 0) + (d.heal ? 1 : 0) + (d.items.length - 1);
  return Math.round((0.8 * d.par + 0.02 * d.cells + 0.25 * gap + 0.5 * specials) * 10) / 10;
}

function attempt(n: number, tag: LevelTag, hall: number, ids: string[], w: Want, seed: number): LevelDef | null {
  const rng = new Rng(seed ^ 0x5bd1);
  const items: Placed[] =
    ids.length > 1
      ? ids.map((id, i) => ({ id, x: i ? 0.38 : -0.38, y: i ? 0.5 : -0.5, r: w.r * 0.8 }))
      : [{ id: ids[0], x: (rng.next() - 0.5) * 0.16, y: (rng.next() - 0.5) * 0.24, r: w.r }];
  const def: LevelDef = { n, tag, hall, seed, cells: w.cells, force: w.force, items, frosted: [], tough: [], bubbles: [], heal: w.heal, rest: w.rest, plan: [], par: 0, greedy: 0, D: 0 };
  let ice = iceOf(def);
  // Every item needs a few cells of its own.
  for (let i = 0; i < items.length; i++) if (Array.from(ice.rules.item).filter((k) => k === i).length < 2) return null;
  const inner = ice.g.lines.map((_, i) => i).filter((i) => ice.open(i));
  def.tough = rng.shuffle(inner.slice()).slice(0, Math.round(inner.length * w.tough));
  const free = ice.strikable();
  // Bubbles away from the item: a burst beside it would always be a hit.
  const nearItem = (j: number) => ice.g.at[j].some((i) => ice.itemJoint[ice.g.lines[i].a] || ice.itemJoint[ice.g.lines[i].b]);
  def.bubbles = rng.shuffle(free.filter((j) => !nearItem(j))).slice(0, w.bubbles);
  const iceCells = ice.g.cells.map((_, i) => i).filter((i) => ice.isIce(i));
  def.frosted = rng.shuffle(iceCells).slice(0, Math.round(iceCells.length * w.frost));
  ice = iceOf(def);
  const plan = solve(ice, ice.state, 12, 11);
  if (!plan) return null;
  def.plan = plan;
  def.par = plan.length;
  def.greedy = greedy(ice, 16) ?? 0;
  def.D = difficulty(def);
  return def;
}

function search(n: number, tag: LevelTag, hall: number, ids: string[], w: Want, seed: number, tries: number): LevelDef {
  let best: LevelDef | null = null, bs = Infinity;
  for (let k = 0; k < 40; k++) {
    const d = attempt(n, tag, hall, ids, w, seedOf(seed, k));
    if (d) {
      // Past the early levels, prefer blocks where careless play costs strikes.
      const score = Math.abs(d.par - w.par) + (n > 40 && tag !== "breather" && d.greedy > 0 && d.greedy <= d.par ? 0.6 : 0);
      if (score < bs) (bs = score), (best = d);
      if (score === 0) break;
    }
    if (best && k >= tries - 1) break;
    // Nothing solvable yet: ease off.
    if (!best && k % 5 === 4) (w.tough *= 0.6), (w.bubbles = Math.max(0, w.bubbles - 1)), (w.force = 2);
  }
  if (!best) throw new Error(`no solvable block for level ${n}`);
  return best;
}

/** Tutorial levels 1-20: [item, cells, wanted par]. */
const TUTORIAL: Array<[string, number, number]> = [
  ["lantern", 16, 1], ["compass", 18, 2], ["lantern", 20, 2], ["goggles", 22, 3], ["penguin", 20, 2],
  ["sled", 24, 3], ["compass", 26, 3], ["seal", 26, 3], ["goggles", 28, 4], ["radio", 30, 4],
  ["sled", 28, 3], ["fox", 26, 3], ["penguin", 28, 3], ["radio", 30, 4], ["seal", 26, 3],
  ["lantern", 32, 4], ["fox", 32, 4], ["sled", 34, 4], ["radio", 34, 4], ["fox", 36, 5],
];

export function generateLevel(n: number, opts: { hall?: number; item?: number; daily?: string } = {}): LevelDef {
  const tut = !opts.daily && TUTORIAL[n - 1];
  const seed = seedOf(GENERATOR_VERSION, opts.daily ?? n, opts.hall ?? -1, opts.item ?? -1);
  if (tut) {
    const [id0, cells, par] = tut;
    // From level 13 the item is the museum's next one, so nothing freed is wasted.
    const own = n > INTRO.frost && opts.hall !== undefined && opts.item !== undefined;
    const hall = own ? Math.min(READY.length - 1, opts.hall!) : 0;
    const id = own ? READY[hall].items[opts.item!].id : id0;
    return search(n, tagOf(n), hall, [id], { cells, force: 2, par, r: 0.42, frost: n === INTRO.frost ? 0.3 : 0, bubbles: 0, tough: 0, heal: 0, rest: n === 1 ? 0.87 : Math.max(0.24, 0.62 - 0.03 * n) }, seedOf(GENERATOR_VERSION, "tutorial", n), 14);
  }
  const rng = new Rng(seed);
  const tag = opts.daily ? "normal" : tagOf(n);
  const p = 1 - Math.exp(-n / 150);
  const easy = tag === "breather";
  const hall = Math.min(READY.length - 1, opts.hall ?? rng.int(0, READY.length - 1));
  const pool = READY[hall].items;
  const id = pool[opts.item ?? rng.int(0, pool.length - 1)].id;
  // At most two specials at once; intro levels show theirs alone.
  const intro = (Object.entries(INTRO).find(([, v]) => v === n)?.[0] ?? "") as keyof typeof INTRO | "";
  const kinds = (Object.keys(INTRO) as Array<keyof typeof INTRO>).filter((k) => n > INTRO[k]);
  const on = new Set<string>(intro ? [intro] : rng.shuffle(kinds.slice()).slice(0, easy ? 0 : rng.int(0, Math.min(2, 1 + Math.floor(n / 40)))));
  const ids = [id];
  if (on.has("two")) ids.push(rng.pick(pool.filter((x) => x.id !== id)).id);
  const w: Want = {
    cells: Math.round((28 + 22 * p) * (easy ? 0.8 : 1)) + (tag === "grand" ? 6 : 0),
    force: 2,
    par: Math.round(easy ? 3 : 3.6 + 4.4 * p + (tag === "big" ? 1 : 0) + (tag === "grand" ? 2 : 0)),
    r: 0.44 - 0.06 * p,
    frost: on.has("frost") ? 0.3 + 0.2 * p : 0,
    bubbles: on.has("bubbles") ? 2 + Math.round(2 * p) : 0,
    tough: on.has("tough") ? 0.12 + 0.1 * p : 0,
    heal: on.has("freeze") ? HEAL : 0,
    rest: easy ? 0.26 : 0.24 - 0.16 * p,
  };
  return search(n, tag, hall, ids, w, seed, 6);
}

export function generateDaily(day: string): LevelDef {
  const rng = new Rng(seedOf(GENERATOR_VERSION, "daily", day));
  return generateLevel(70 + rng.int(0, 60), { hall: rng.int(0, READY.length - 1), item: rng.int(0, 7), daily: day });
}
