// Level generator (DESIGN.md §5): the regular's usual drink, varied by the level (size, offset, tilt,
// tighter cups), poured into the milk model to make the card, then checked by two shaky "human"
// replays that must reach ★★★ without spilling. If they can't, the variation is simplified.
// Deterministic per level number (and the regular asked for).

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import type { CupId, LevelDef, LevelTag, MilkId } from "./level.ts";
import { CUPS, INTRO } from "./level.ts";
import type { DesignId } from "./designs.ts";
import { DESIGNS, colourFrom, complexity, design } from "./designs.ts";
import type { Script } from "./pour.ts";
import { PourSim, jitter, playScript, pourTime, scriptTime, strokeAt, transform } from "./pour.ts";
import { fieldOf, matchPct, overlap } from "./score.ts";
import { GRID, layerLine } from "./foam.ts";
import type { Foam } from "./foam.ts";
import type { Field } from "./score.ts";
import { CAFES, usual } from "./cafes.ts";
import type { Drink } from "./cafes.ts";

export const GENERATOR_VERSION = "latte-v1";
export { INTRO };

/** ★★★ needs this match %; shaky replays must average it. */
export const CHECK_MATCH = 90;
/** …and none may fall below this. */
export const CHECK_WORST = 80;
/** Shaky replays per check. */
export const CHECK_TRIES = 3;

export function targetD(n: number): number {
  return 2 + 11 * (1 - Math.exp(-n / 180));
}

export function tagOf(n: number): LevelTag {
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "big";
  if (n % 5 === 0) return "breather";
  return "normal";
}

/** Difficulty of a level (DESIGN.md §5 "Difficulty score"). */
export function difficulty(def: Pick<LevelDef, "script" | "capacity" | "rim" | "milk" | "drift" | "cup">, angle = 0, offset = 0): number {
  const c = complexity(def.script);
  const slack = def.capacity / Math.max(0.1, pourTime(def.script)) - 1;
  return (
    1.0 * c.strokes +
    0.35 * c.wiggles +
    0.6 * c.etches +
    5 * Math.max(0, 0.8 - slack) +
    20 * Math.max(0, def.rim - 0.04) +
    (def.milk !== "plain" ? 1.5 : 0) +
    30 * def.drift +
    (def.cup === "cortado" ? 0.8 : 0) +
    1.5 * Math.abs(angle) +
    4 * offset
  );
}

/** What's allowed at level n: the drink adapted (plain milk before 25, no etching before 45 …). */
export function adaptDrink(dr: Drink, n: number): Drink {
  let { design: id, knob, milk, cup } = dr;
  const info = design(id);
  if (info.etch && n < INTRO.etching) id = n >= 9 ? "tulip" : "heart";
  if (info.wide && n < INTRO.bowls) id = "hearthearts";
  if (design(id).from > n) id = n >= 9 ? "tulip" : n >= 3 ? "heart" : "blob";
  const d2 = design(id);
  knob = Math.max(d2.knob[0], Math.min(d2.knob[1], id === dr.design ? knob : d2.knob[0]));
  if (n < 9 && id === "tulip") knob = 2;
  if (n < INTRO.colours) milk = "plain";
  if (n < INTRO.sizes) cup = "cup";
  if (cup === "bowl" && n < INTRO.bowls) cup = "mug";
  if (d2.wide) cup = "bowl";
  return { design: id, knob, milk, cup };
}

export interface Variation {
  scale: number;
  dx: number;
  dy: number;
  angle: number;
  slack: number;
  rim: number;
  drift: number;
}

/** The script for a drink and variation (coloured milk from the middle stroke on). */
export function scriptFor(dr: Drink, v: Variation): Script {
  let s = design(dr.design).build(dr.knob);
  if (dr.milk !== "plain") {
    const pours = s.filter((k) => k.kind === "pour").length;
    // Hearts and blooms are poured all in the coloured milk; longer designs switch halfway.
    s = colourFrom(s, pours <= 2 ? 0 : Math.floor(pours / 2));
  }
  return transform(s, { dx: v.dx, dy: v.dy, angle: v.angle, scale: v.scale, time: v.scale * v.scale });
}

/** Furthest the script reaches from the centre (units of R). */
function reach(s: Script): number {
  let m = 0;
  for (const k of s) {
    if (k.kind === "lift") continue;
    const steps = Math.max(2, Math.round(k.dur * 30));
    for (let i = 0; i <= steps; i++) {
      const [x, y] = strokeAt(k, (i / steps) * k.dur);
      m = Math.max(m, Math.hypot(x, y));
    }
  }
  return m;
}

export interface Rules {
  r: number;
  rim: number;
  capacity: number;
  drift: number;
}

const cf = new Float32Array(GRID * GRID), ct = new Float32Array(GRID * GRID), cp = new Float32Array(GRID * GRID);
/** The card's picture: foam (with layer lines darkened) and the coloured share, as base64 bytes. */
export function cardOf(foam: Foam): string {
  foam.raster(cf, ct, 0, 1, cp);
  const bytes = new Uint8Array(GRID * GRID * 2);
  for (let k = 0; k < GRID * GRID; k++) {
    const v = Math.max(0, Math.min(1, cf[k])) * (1 - 0.75 * layerLine(cp[k]));
    bytes[k * 2] = Math.round(v * 255);
    bytes[k * 2 + 1] = Math.round(Math.max(0, Math.min(1, ct[k] / Math.max(0.05, cf[k]))) * 255);
  }
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/** Decode a card picture. */
export function decodeCard(card: string): Uint8Array {
  const s = atob(card);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Pour a script into a cup with these rules. */
export function pour(script: Script, rules: Rules, seed: number): PourSim {
  const sim = new PourSim({ ...rules, seed });
  playScript(sim, script);
  return sim;
}

/** Check a level by shaky replays: the mean and worst match %, and the spills. */
export function check(script: Script, rules: Rules, target: Field, seed: number, tries = CHECK_TRIES): { worst: number; mean: number; spills: number } {
  let worst = 100, sum = 0, spills = 0;
  for (let t = 0; t < tries; t++) {
    const sim = pour(jitter(script, seed * 7 + t * 131), rules, seed + t + 1);
    spills += sim.spills;
    const m = matchPct(overlap(fieldOf(sim.foam, target.tint.length > 0), target));
    worst = Math.min(worst, m);
    sum += m;
  }
  return { worst, mean: Math.round(sum / tries), spills };
}

/** Fair: shaky hands average ★★★ and none falls below ★★, with no spills. */
export function fair(res: { worst: number; mean: number; spills: number }): boolean {
  return res.spills === 0 && res.mean >= CHECK_MATCH && res.worst >= CHECK_WORST;
}

/** Build a level from a drink and variation (or an explicit script): pours the card and rates it. */
export function buildLevel(n: number, tag: LevelTag, dr: Drink, v: Variation, cafe: number, reg: number, seed: number, explicit?: Script): LevelDef {
  return build(n, tag, dr, v, cafe, reg, seed, explicit);
}

function build(n: number, tag: LevelTag, dr: Drink, v: Variation, cafe: number, reg: number, seed: number, explicit?: Script): LevelDef {
  const script = explicit ?? scriptFor(dr, v);
  const r = CUPS[dr.cup].r;
  const capacity = Math.round(pourTime(script) * (1 + v.slack) * 10) / 10;
  const rules = { r, rim: v.rim, capacity: Math.max(capacity, pourTime(script) + 0.6), drift: v.drift };
  const sim = pour(script, { ...rules, capacity: 999 }, seed);
  const target = fieldOf(sim.foam, dr.milk !== "plain");
  const card = cardOf(sim.foam);
  const def: LevelDef = {
    n,
    tag,
    design: dr.design,
    knob: dr.knob,
    script,
    target,
    card,
    cardRot: sim.theta,
    cup: dr.cup,
    r,
    rim: v.rim,
    capacity: rules.capacity,
    drift: v.drift,
    milk: dr.milk,
    etch: script.some((k) => k.kind === "etch"),
    cafe,
    regular: reg,
    D: 0,
    seed,
  };
  def.D = Math.round(difficulty(def, v.angle, Math.hypot(v.dx, v.dy)) * 10) / 10;
  return def;
}

/** Make level n for a café regular (their usual, varied), checked to be pourable. */
export function generateLevel(n: number, opts: { cafe?: number; regular?: number; daily?: string } = {}): { def: LevelDef; tries: number; worst: number } {
  const seed = seedOf(GENERATOR_VERSION, opts.daily ?? n, opts.cafe ?? -1, opts.regular ?? -1);
  const rng = new Rng(seed);
  const tag = opts.daily ? "normal" : tagOf(n);
  const p = 1 - Math.exp(-n / 180);
  let cafe = opts.cafe ?? rng.int(0, CAFES.length - 1);
  let reg = opts.regular ?? rng.int(0, 7);
  let dr = adaptDrink(usual(cafe, reg), n);
  // Rhythm: breathers are simple, Signature drinks the café's hardest, intro levels show the special.
  if (tag === "breather") dr = adaptDrink({ ...dr, design: rng.pick<DesignId>(["heart", "blob", "tulip"]), knob: 2 }, Math.min(n, 30));
  if (tag === "big" || tag === "grand") {
    const menu = CAFES[cafe].menu.map((m) => adaptDrink(m, n));
    dr = menu.reduce((a, b) => (DESIGNS.findIndex((x) => x.id === b.design) > DESIGNS.findIndex((x) => x.id === a.design) ? b : a));
    if (tag === "grand" && n >= INTRO.bowls) dr = { design: "twinhearts", knob: 1, milk: rng.pick<MilkId>(["plain", "matcha", "golden"]), cup: "bowl" };
  }
  if (n === INTRO.sizes) dr = { design: "heart", knob: 1, milk: "plain", cup: "cortado" };
  if (n === INTRO.colours) dr = { design: "heart", knob: 1, milk: "golden", cup: "cup" };
  if (n === INTRO.etching) dr = { design: "flower", knob: 4, milk: "plain", cup: "cup" };
  if (n === INTRO.bowls) dr = { design: "twinhearts", knob: 1, milk: "plain", cup: "bowl" };
  if (n > INTRO.sizes && dr.cup === "cup" && rng.chance(0.25)) dr = { ...dr, cup: rng.pick<CupId>(n >= INTRO.bowls ? ["mug", "cortado", "mug"] : ["mug", "cortado"]) };
  if (dr.cup === "cortado" && (design(dr.design).knob[1] > 3 || design(dr.design).wide)) dr = { ...dr, cup: "cup" };
  if (n > INTRO.colours && dr.milk === "plain" && rng.chance(0.2)) dr = { ...dr, milk: rng.pick<MilkId>(["matcha", "ube", "golden"]) };
  const d0 = design(dr.design);
  const intro = (Object.values(INTRO) as number[]).includes(n);
  const knobVar = d0.knob[1] > d0.knob[0] && !intro ? Math.max(d0.knob[0], Math.min(d0.knob[1], dr.knob + rng.int(-1, 1))) : dr.knob;
  dr = { ...dr, knob: knobVar };

  const easy = tag === "breather" ? 0.4 : 1;
  const want: Variation = {
    scale: 1 + (rng.next() - 0.5) * 0.2 * (0.5 + p),
    dx: (rng.next() - 0.5) * 0.3 * p * easy,
    dy: (rng.next() - 0.5) * 0.24 * p * easy,
    angle: n >= 30 ? (rng.next() - 0.5) * 1.1 * p * easy : 0,
    slack: (tag === "breather" ? 0.9 : 0.85 - 0.5 * p) + (n <= 5 ? 0.6 : 0),
    rim: Math.min(0.13, 0.04 + 0.09 * p + (dr.cup === "cortado" ? 0.03 : 0)) * (tag === "breather" ? 0.6 : 1),
    drift: n === INTRO.drift || (n > INTRO.drift && tag !== "breather" && rng.chance(0.25)) ? 0.03 + 0.04 * p : 0,
  };
  let v = { ...want };
  let best: { def: LevelDef; worst: number; grade: number } | null = null;
  for (let tries = 1; tries <= 4; tries++) {
    const script = scriptFor(dr, v);
    // Keep the pour clear of the rim band.
    const limit = 1 - v.rim - 0.05;
    const rr = reach(script);
    if (rr > limit) {
      const k = limit / rr;
      v = { ...v, dx: v.dx * k, dy: v.dy * k, scale: v.scale * Math.min(1, k + 0.05) };
    }
    const def = build(n, tag, dr, v, cafe, reg, seed + tries);
    const res = check(def.script, def, def.target, seed + tries);
    if (fair(res)) return { def, tries, worst: res.worst };
    const grade = res.mean - res.spills * 10;
    if (!best || grade > best.grade) best = { def, worst: res.worst, grade };
    // Simplify: less tilt and offset, then a smaller knob, then more room.
    v = { ...v, angle: v.angle * 0.5, dx: v.dx * 0.5, dy: v.dy * 0.5, scale: (v.scale + 1) / 2, slack: v.slack + 0.15, rim: Math.max(0.03, v.rim - 0.02) };
    if (tries >= 2) dr = { ...dr, knob: Math.max(design(dr.design).knob[0], dr.knob - 1) };
    if (tries >= 3 && design(dr.design).from > 20) dr = { ...dr, design: "tulip", knob: 3 };
  }
  return { def: best!.def, tries: 5, worst: best!.worst };
}

/** The Daily Pour: a mid-curve order, the same for everyone. */
export function generateDaily(day: string): { def: LevelDef; tries: number; worst: number } {
  const rng = new Rng(seedOf(GENERATOR_VERSION, "daily", day));
  const n = 80 + rng.int(0, 60);
  return generateLevel(n, { cafe: rng.int(0, CAFES.length - 1), regular: rng.int(0, 7), daily: day });
}

// ---------------------------------------------------------------- tutorial

/** Levels 1-20 (DESIGN.md §4 Tutorial), all at the Corner Café: [design, knob, cup, slack, rim, regular]. */
const TUTORIAL: Array<[DesignId, number, CupId, number, number, number]> = [
  ["blob", 1, "cup", 1.6, 0.03, 0],
  ["blob", 1, "cup", 1.0, 0.03, 0],
  ["heart", 1, "cup", 1.2, 0.03, 1],
  ["heart", 1, "cup", 1.0, 0.06, 1],
  ["blob", 1, "mug", 1.2, 0.03, 0],
  ["heart", 1, "cup", 0.9, 0.05, 1],
  ["heart", 1, "mug", 0.9, 0.05, 2],
  ["heart", 1, "cup", 0.8, 0.06, 2],
  ["tulip", 2, "cup", 1.0, 0.05, 3],
  ["tulip", 2, "cup", 0.9, 0.05, 3],
  ["tulip", 3, "cup", 0.9, 0.06, 4],
  ["heart", 1, "cortado", 0.9, 0.07, 5],
  ["tulip", 2, "mug", 0.8, 0.06, 4],
  ["heart", 1, "cup", 0.8, 0.07, 2],
  ["tulip", 3, "cup", 0.8, 0.07, 4],
  ["rosetta", 5, "cup", 1.0, 0.05, 6],
  ["rosetta", 5, "cup", 0.9, 0.06, 6],
  ["rosetta", 6, "cup", 0.9, 0.06, 7],
  ["tulip", 3, "mug", 0.8, 0.07, 4],
  ["rosetta", 6, "cup", 0.8, 0.07, 7],
];

export function tutorialLevel(n: number): LevelDef | null {
  const row = TUTORIAL[n - 1];
  if (!row) return null;
  const [id, knob, cup, slack, rim, reg] = row;
  const v: Variation = { scale: 1, dx: 0, dy: 0, angle: 0, slack, rim, drift: 0 };
  return build(n, n % 10 === 0 ? "big" : n % 5 === 0 ? "breather" : "normal", { design: id, knob, milk: "plain", cup }, v, 0, reg, seedOf(GENERATOR_VERSION, "tutorial", n));
}

/** Time the script takes (for the ghost guide's replay). */
export { scriptTime };
