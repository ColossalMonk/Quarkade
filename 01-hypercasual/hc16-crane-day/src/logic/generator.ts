// Levels (DESIGN.md §7): a base, a queue of loads and a topper, checked by a builder bot that plays them
// in the game's own physics. The bot must finish cleanly when it's exact and nearly so with shaky timing;
// past level 20, always dropping in the middle should cost hats. Endless and seeded.

import { Rng, seedOf } from "../../../../forge/src/core/rng.ts";
import { READY } from "./districts.ts";
import { LOADS, loadById } from "./loads.ts";
import { REACH, Tower, sweetSpot } from "./tower.ts";
import type { Load } from "./tower.ts";

export const GENERATOR_VERSION = 1;
export type LevelTag = "normal" | "breather" | "big" | "grand" | "custom";

export interface LevelDef {
  n: number;
  tag: LevelTag;
  district: number;
  building: string;
  pad: number;
  /** Load ids in order, "-" in front = mirrored; the last is the topper. */
  loads: string[];
  period: number;
  /** Sideways push on each falling load (0 = calm). */
  wind: number[];
  rock: number;
  /** Perfect window, half-width. */
  window: number;
  /** Where the bot drops each load. */
  plan: number[];
  D: number;
  /** Hats lost by always dropping in the middle (4 = toppled). */
  odd: number;
  seed: number;
}

/** First level of each special. */
export const INTRO = { wind: 12, slip: 25, live: 45, barge: 61, balloon: 91 };

export function targetD(n: number): number {
  return Math.round((3.4 + 5 * (1 - Math.exp(-n / 130))) * 10) / 10;
}

export function tagOf(n: number): LevelTag {
  if (n >= 150 && n % 50 === 0) return "grand";
  if (n % 10 === 0) return "big";
  if (n % 5 === 0) return "breather";
  return "normal";
}

export const parseLoad = (s: string): Load => (s[0] === "-" ? { shape: loadById(s.slice(1)), flip: true } : { shape: loadById(s), flip: false });

export interface BotRun {
  hats: number;
  toppled: boolean;
  plan: number[];
  height: number;
}

/** Play a level: `miss` ms of timing error (standard deviation), aiming at the sweet spot or the middle. */
export function botPlay(def: LevelDef, miss: number, seed: number, aim: "sweet" | "middle" = "sweet"): BotRun {
  const rng = new Rng(seed), t = new Tower(def.pad, def.rock);
  const plan: number[] = [];
  for (let k = 0; k < def.loads.length && t.hats > 0 && !t.toppled; k++) {
    const load = parseLoad(def.loads[k]);
    const x0 = aim === "middle" ? 0 : sweetSpot(t, k, load, miss ? def.plan[k] : undefined).x;
    // Timing error turns into distance at the crane's speed there.
    const v = ((2 * Math.PI) / def.period) * Math.sqrt(Math.max(0, REACH * REACH - x0 * x0));
    const x = x0 + (rng.next() + rng.next() + rng.next() + rng.next() - 2) * 1.73 * (miss / 1000) * v;
    plan.push(Math.round(x0 * 100) / 100);
    const perfect = Math.abs(x - x0) <= def.window;
    t.drop(k, load, x, t.top() + 0.3, -7, perfect ? x0 : null);
    while (t.active >= 0) t.step();
  }
  return { hats: 3 - t.hats, toppled: t.toppled, plan, height: t.top() };
}

interface Want {
  count: number;
  odd: number;
  pad: number;
  period: number;
  window: number;
  extra: string[];
  wind: number;
  gusty: boolean;
  rock: number;
}

function attempt(n: number, tag: LevelTag, district: number, building: string, topper: string, w: Want, seed: number, picky: boolean): LevelDef | null {
  const rng = new Rng(seed);
  const pool = LOADS.filter((l) => !l.topper && !l.live && (l.from === "" || l.from === READY[district].id) && l.odd <= Math.ceil(w.odd));
  const ids: string[] = [];
  for (let k = 0; k < w.count; k++) {
    // Odder loads get likelier as `odd` grows; never the same load twice in a row.
    const c = pool.filter((l) => l.id !== ids[k - 1] && l.id !== ids[k - 2]);
    const wts = c.map((l) => (l.odd === 0 ? 1.2 : Math.max(0.1, w.odd - l.odd + 1)));
    let r = rng.next() * wts.reduce((a, b) => a + b, 0), i = 0;
    while (i < c.length - 1 && (r -= wts[i]) > 0) i++;
    ids.push(c[i].id);
  }
  for (const x of w.extra) ids[rng.int(1, Math.max(1, w.count - 2))] = x;
  const loads = [...ids.map((id) => (rng.next() < 0.5 ? `-${id}` : id)), topper];
  const dir = rng.next() < 0.5 ? -1 : 1;
  const wind = loads.map(() => (w.wind ? w.wind * (w.gusty ? rng.pick([-1, -0.5, 0.5, 1]) : dir) : 0));
  const def: LevelDef = { n, tag, district, building, pad: w.pad, loads, period: w.period, wind, rock: w.rock, window: w.window, plan: [], D: 0, odd: 0, seed };
  // Cheapest test first: a queue that forgives "always the middle" isn't worth solving.
  const mid = botPlay(def, 0, seed, "middle");
  if (picky && !mid.hats && !mid.toppled) return null;
  const exact = botPlay(def, 0, seed);
  if (exact.hats || exact.toppled || exact.plan.length < loads.length) return null;
  def.plan = exact.plan;
  const shaky = [botPlay(def, 45, seed + 1), botPlay(def, 45, seed + 2)];
  if (shaky.some((r) => r.toppled || r.hats > 1)) return null;
  difficulty(def, mid, botPlay(def, 100, seed + 3), shaky);
  return def;
}

/** Hats lost, with a topple as 4. */
export const cost = (r: BotRun) => (r.toppled ? 4 : r.hats);

/** Fill in `odd` and `D` from the bots' runs: always the middle, 100 ms off, and two at 45 ms off. */
export function difficulty(def: LevelDef, mid: BotRun, rough: BotRun, shaky: BotRun[]): void {
  def.odd = cost(mid);
  def.D = Math.round((1.2 + 0.25 * def.loads.length + 0.45 * cost(mid) + 0.45 * cost(rough) + (shaky[0].hats + shaky[1].hats) * 0.5 + (4.6 - def.period) * 1.2 + (def.wind.some(Boolean) ? 0.5 : 0) + (def.rock ? 0.6 : 0)) * 10) / 10;
}

function search(n: number, tag: LevelTag, district: number, building: string, topper: string, w: Want, seed: number, tries: number): LevelDef {
  let best: LevelDef | null = null, bs = Infinity;
  const goal = targetD(n) + (tag === "breather" ? -1.5 : tag === "big" ? 1 : tag === "grand" ? 1.5 : 0);
  let built = 0;
  for (let k = 0; k < 60; k++) {
    const d = attempt(n, tag, district, building, topper, w, seedOf(seed, k), tag !== "breather" && k < 24);
    if (d) {
      built++;
      const s = Math.abs(d.D - goal);
      if (s < bs) (bs = s), (best = d);
      if (s < 1) break;
    }
    if (built >= tries) break;
    if (!best && k % 8 === 7) (w.count = Math.max(4, w.count - 1)), (w.odd = Math.max(1, w.odd - 0.5)), (w.pad = Math.min(2.8, w.pad + 0.15));
  }
  if (!best) throw new Error(`no buildable tower for level ${n}`);
  return best;
}

/** Tutorial levels 1-20: loads (the topper is the building's), period, pad. */
const TUTORIAL: Array<[string, number, number]> = [
  ["crate bed crate", 5.4, 3],
  ["crate -piano bed", 5.2, 2.6],
  ["tank -sofa crate", 5, 2.6],
  ["crate -piano barrels bed", 5, 2.4],
  ["crate cow bed", 5.2, 2.6],
  ["barrels lframe crate bed", 4.8, 2.4],
  ["tank plank piano crabpot", 4.8, 2.3],
  ["bed fridge -sofa crate", 4.8, 2.4],
  ["crate boat -piano plank", 4.8, 2.3],
  ["barrels -lframe tank bookcase crate", 4.7, 2.2],
  ["bed -piano plank crate tank", 4.7, 2.2],
  ["barrels bed crate sofa", 5, 2.5],
  ["tank bathtub crate plank", 4.7, 2.2],
  ["crabpot piano -sofa fridge", 4.6, 2.2],
  ["bed crate barrels plank", 4.9, 2.5],
  ["tank -lframe boat crate bed", 4.6, 2.2],
  ["crate -bookcase plank -piano barrels", 4.6, 2.1],
  ["barrels fridge bed -bathtub crate", 4.6, 2.2],
  ["tank sofa -piano crabpot plank", 4.5, 2.1],
  ["bed lframe tank boat -piano crate", 4.5, 2.1],
];

export function generateLevel(n: number, opts: { district?: number; building?: number; daily?: string } = {}): LevelDef {
  const rng = new Rng(seedOf(GENERATOR_VERSION, opts.daily ?? n, opts.district ?? -1, opts.building ?? -1));
  const district = Math.min(READY.length - 1, opts.district ?? rng.int(0, READY.length - 1));
  const b = READY[district].items[opts.building ?? rng.int(0, 7)];
  const tag = opts.daily ? "normal" : tagOf(n);
  if (!opts.daily && n <= TUTORIAL.length) {
    const [ids, period, pad] = TUTORIAL[n - 1];
    const loads = [...ids.split(" "), b.topper];
    const def: LevelDef = { n, tag, district, building: b.id, pad, loads, period, wind: loads.map(() => (n === INTRO.wind ? 1.6 : 0)), rock: 0, window: 0.26, plan: [], D: 0, odd: 0, seed: n };
    def.plan = botPlay(def, 0, n).plan;
    def.D = Math.round((1.2 + 0.25 * loads.length + (4.8 - period) * 0.6) * 10) / 10;
    return def;
  }
  const p = 1 - Math.exp(-n / 150);
  const easy = tag === "breather";
  // At most two specials at once; intro levels show theirs alone.
  const intro = (Object.entries(INTRO).find(([, v]) => v === n)?.[0] ?? "") as keyof typeof INTRO | "";
  const kinds = (Object.keys(INTRO) as Array<keyof typeof INTRO>).filter((k) => n > INTRO[k]);
  const on = new Set<string>(intro ? [intro] : rng.shuffle(kinds.slice()).slice(0, easy ? 0 : rng.int(0, Math.min(2, 1 + Math.floor(n / 60)))));
  const extra: string[] = [];
  if (on.has("slip")) extra.push(rng.pick(["iceblock", "soap"]));
  if (on.has("live")) extra.push(rng.pick(["cow", ...LOADS.filter((l) => l.live && l.from === READY[district].id).map((l) => l.id)]));
  if (on.has("balloon")) extra.push("balloon");
  const w: Want = {
    count: Math.round((easy ? 4 : 5) + 4 * p) + (tag === "big" ? 1 : 0) + (tag === "grand" ? 3 : 0),
    odd: easy ? 1 : 1.3 + 1.5 * p,
    pad: easy ? 2.4 : 2.1 - 0.35 * p,
    period: (easy ? 4.8 : 4.5) - 1 * p,
    window: 0.24 - 0.08 * p,
    extra,
    wind: on.has("wind") ? 1.4 + 1.6 * p : 0,
    gusty: n > 60,
    rock: on.has("barge") ? 0.025 + 0.015 * p : 0,
  };
  return search(n, tag, district, b.id, b.topper, w, seedOf(rng.int(0, 1 << 30), "level"), tag === "grand" ? 1 : 2);
}

export function generateDaily(day: string): LevelDef {
  const rng = new Rng(seedOf(GENERATOR_VERSION, "daily", day));
  return generateLevel(60 + rng.int(0, 60), { district: rng.int(0, READY.length - 1), building: rng.int(0, 7), daily: day });
}
