// Level generator (DESIGN.md §5): the stall's fruit, a band width, spin, blemishes, waxy slip and
// wobble by the difficulty curve and specials; then a peeling bot (a steady spiral with human-like
// wobble) must reach ★★★ coverage without snapping, and the strip's strain cap is set from the bot's
// peak strain times the curve's slack. Deterministic per level number (and the fruit asked for).

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import { ALL_FRUITS, STALLS, fruitById, profile } from "./fruits.ts";
import type { Blemish, PeelRules } from "./peel.ts";
import { DT, PeelSim, STAR_AT } from "./peel.ts";

export const GENERATOR_VERSION = "peel-v1";
export const INTRO = { shapes: 12, blemishes: 25, waxy: 45, wobble: 61, giant: 91 };
export type LevelTag = "normal" | "breather" | "big" | "grand" | "custom";

export interface LevelDef {
  n: number;
  tag: LevelTag;
  fruit: string;
  stall: number;
  band: number;
  spin: number;
  wobble: number;
  slip: number;
  blemishes: Blemish[];
  cap: number;
  D: number;
  seed: number;
}

export function targetD(n: number): number {
  // Fitted to where the levers top out (tools/curve.ts).
  return 2 + 8 * (1 - Math.exp(-n / 180));
}

export function tagOf(n: number): LevelTag {
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "big";
  if (n % 5 === 0) return "breather";
  return "normal";
}

export function rulesOf(def: LevelDef, easier = false): PeelRules {
  const fr = fruitById(def.fruit);
  return {
    profile: profile(fr),
    band: def.band * (easier ? 1.15 : 1),
    spin: def.spin * (easier ? 0.8 : 1),
    wobble: def.wobble,
    slip: def.slip,
    blemishes: def.blemishes,
    cap: def.cap * (easier ? 1.5 : 1),
  };
}

/**
 * The bot: aim down the fruit at the ideal pace (a band a turn, a touch slower so turns meet), with
 * a smooth wobble of `noise` × band. Returns the sim (for coverage, peak strain, snap).
 */
export function botPeel(rules: PeelRules, seed: number, noise = 0.12, pace = 0.97): PeelSim {
  const sim = new PeelSim(rules);
  const r = new Rng(seed);
  const ph = [r.next() * 6.3, r.next() * 6.3, r.next() * 6.3];
  let target = sim.blade;
  for (let i = 0; i < 60 * 120 && !sim.finished && !sim.snapped; i++) {
    const t = i * DT;
    target += sim.idealSpeed(target) * DT * pace;
    const wob = noise * rules.band * (0.6 * Math.sin(t * 1.3 + ph[0]) + 0.3 * Math.sin(t * 3.1 + ph[1]) + 0.1 * Math.sin(t * 7.7 + ph[2]));
    sim.update(DT, { target: Math.min(1, target + wob), spinScale: 1, strainScale: 1 });
  }
  return sim;
}

function difficulty(def: LevelDef): number {
  const fr = fruitById(def.fruit);
  const turns = 1 / def.band;
  const shape = Math.abs(fr.aspect - 1) * 2 + Math.abs(fr.bias) * 2 + Math.max(0, fr.point - 1) * 2;
  return 1.5 * (turns / 10) + 3 * Math.max(0, 1 - def.cap) + 1.2 * shape + 0.8 * def.blemishes.length + 6 * def.wobble + 20 * def.slip + 0.8 * (fr.size - 1) + 1.5 * (def.spin - 1);
}

export interface Variation {
  band: number;
  spin: number;
  wobble: number;
  slip: number;
  blem: number;
  capBase: number;
  slack: number;
}

/** Build a level from a fruit and variation: places bruises, sets the cap from the bot and checks it. */
export function buildLevel(n: number, tag: LevelTag, fruit: string, stall: number, v: Variation, seed: number): { def: LevelDef; ok: boolean; bot: number } {
  return build(n, tag, fruit, stall, v, seed);
}

function build(n: number, tag: LevelTag, fruit: string, stall: number, v: Variation, seed: number): { def: LevelDef; ok: boolean; bot: number } {
  const rng = new Rng(seed);
  const blemishes: Blemish[] = [];
  for (let i = 0; i < v.blem; i++) blemishes.push({ u: rng.next(), s: 0.2 + rng.next() * 0.6, r: 2.5 + rng.next() * 2.5 });
  const def: LevelDef = { n, tag, fruit, stall, band: v.band, spin: v.spin, wobble: v.wobble, slip: v.slip, blemishes, cap: 99, D: 0, seed };
  // The cap: room for steering (the bot's peak without bruises × slack, never below the base), plus
  // what the bruises add at the bot's pace.
  const steer = botPeel(rulesOf({ ...def, blemishes: [] }), seed, 0.12).peakStrain;
  const all = blemishes.length ? botPeel(rulesOf(def), seed, 0.12).peakStrain : steer;
  def.cap = Math.round((Math.max(v.capBase, steer * v.slack) + Math.max(0, all - steer) * 1.15) * 1000) / 1000;
  let ok = true, bot = 1;
  for (const s of [seed + 1, seed + 2]) {
    const sim = botPeel(rulesOf(def), s, 0.15);
    bot = Math.min(bot, sim.snapped ? 0 : sim.coverage);
    if (sim.snapped || sim.coverage < STAR_AT[2]) ok = false;
  }
  def.D = Math.round(difficulty(def) * 10) / 10;
  return { def, ok, bot };
}

/** Level n for a stall fruit (the stall's next fruit on normal levels). */
export function generateLevel(n: number, opts: { stall?: number; fruit?: number; daily?: string } = {}): { def: LevelDef; tries: number; bot: number } {
  const seed = seedOf(GENERATOR_VERSION, opts.daily ?? n, opts.stall ?? -1, opts.fruit ?? -1);
  const rng = new Rng(seed);
  const tag = opts.daily ? "normal" : tagOf(n);
  const p = 1 - Math.exp(-n / 180);
  const stall = opts.stall ?? rng.int(0, STALLS.length - 1);
  let fr = STALLS[stall].fruits[opts.fruit ?? rng.int(0, 7)];
  // Before the specials, keep to round fruit and normal sizes.
  const round = (x: typeof fr) => Math.abs(x.aspect - 1) < 0.12 && Math.abs(x.bias) < 0.1 && x.point <= 1.05;
  if (n < INTRO.shapes && !round(fr)) fr = ALL_FRUITS.find((x) => round(x) && x.size === 1)!;
  if (fr.size > 1.5 && n < INTRO.giant) fr = STALLS[stall].fruits.find((x) => x.size <= 1.4) ?? ALL_FRUITS[0];
  if (tag === "grand" && n >= INTRO.giant) fr = rng.pick(STALLS[5].fruits);
  if (n === INTRO.shapes) fr = fruitById("pear");
  if (n === INTRO.giant) fr = fruitById("watermelon");
  const easy = tag === "breather" ? 0.5 : 1;
  const v = {
    band: Math.max(0.045, (0.13 - 0.07 * p) * (tag === "breather" ? 1.2 : 1) / Math.sqrt(fr.size)),
    spin: 1 + 0.5 * p * easy,
    wobble: n === INTRO.wobble || (n > INTRO.wobble && tag !== "breather" && rng.chance(0.3)) ? 0.25 + 0.25 * p : 0,
    slip: n === INTRO.waxy || (n > INTRO.waxy && tag !== "breather" && rng.chance(0.25)) ? 0.012 + 0.012 * p : 0,
    blem: n === INTRO.blemishes ? 2 : n > INTRO.blemishes && tag !== "breather" ? rng.int(0, Math.round(1 + 4 * p)) : 0,
    capBase: (1.1 - 0.55 * p) * (tag === "breather" ? 1.3 : 1),
    slack: 1.8 - 0.6 * p,
  };
  let res = build(n, tag, fr.id, stall, v, seed);
  let tries = 1;
  while (!res.ok && tries < 4) {
    // Simplify: wider band, fewer blemishes, less slip and wobble, more room.
    v.band *= 1.12;
    v.blem = Math.max(0, v.blem - 1);
    v.slip *= 0.6;
    v.wobble *= 0.6;
    v.slack += 0.25;
    res = build(n, tag, fr.id, stall, v, seed + tries * 101);
    tries++;
  }
  return { def: res.def, tries: res.ok ? tries : 5, bot: res.bot };
}

export function generateDaily(day: string): { def: LevelDef; tries: number; bot: number } {
  const rng = new Rng(seedOf(GENERATOR_VERSION, "daily", day));
  const n = 80 + rng.int(0, 60);
  return generateLevel(n, { stall: rng.int(0, 5), fruit: rng.int(0, 7), daily: day });
}

// ---------------------------------------------------------------- tutorial

/** Levels 1-20 (DESIGN.md §4 Tutorial), Orchard and round fruit: [fruit, band, capBase, blemishes]. */
const TUTORIAL: Array<[string, number, number, number]> = [
  ["redapple", 0.16, 2.0, 0],
  ["greenapple", 0.15, 1.6, 0],
  ["redapple", 0.14, 1.1, 0],
  ["goldapple", 0.14, 1.1, 0],
  ["nashi", 0.16, 1.6, 0],
  ["pinklady", 0.13, 1.1, 0],
  ["redapple", 0.13, 1.0, 0],
  ["greenapple", 0.12, 1.0, 0],
  ["crabapple", 0.12, 1.0, 0],
  ["goldapple", 0.11, 1.0, 0],
  ["orange", 0.12, 1.0, 0],
  ["pear", 0.12, 1.1, 0],
  ["quince", 0.12, 1.0, 0],
  ["pinklady", 0.11, 0.95, 0],
  ["mandarin", 0.12, 1.2, 0],
  ["pear", 0.11, 0.95, 0],
  ["nashi", 0.11, 0.95, 0],
  ["quince", 0.105, 0.95, 0],
  ["greenapple", 0.105, 0.9, 0],
  ["crabapple", 0.1, 0.9, 0],
];

export function tutorialLevel(n: number): LevelDef | null {
  const row = TUTORIAL[n - 1];
  if (!row) return null;
  const [fruit, band, capBase, blem] = row;
  const stall = STALLS.findIndex((s) => s.fruits.some((x) => x.id === fruit));
  return build(n, n % 10 === 0 ? "big" : n % 5 === 0 ? "breather" : "normal", fruit, Math.max(0, stall), { band, spin: 1, wobble: 0, slip: 0, blem, capBase, slack: 2 }, seedOf(GENERATOR_VERSION, "tutorial", n)).def;
}
