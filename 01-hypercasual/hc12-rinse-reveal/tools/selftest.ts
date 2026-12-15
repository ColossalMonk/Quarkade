// Rinse Reveal self-test: node tools/selftest.ts
// The washing rules on small levels (nozzle strength against each grime, foam, gum, stickers,
// sparkles, drips, the counters, Rain Shower and Squeegee), then the tutorial and generated levels
// washed by the bot (always finishable within the tank, never chipping a sticker), determinism,
// specials at their intro levels, the Daily, every gallery object, and gallery progress.

import type { GrimeType, LevelDef } from "../src/logic/level.ts";
import { INTRO } from "../src/logic/level.ts";
import { EPS, WashGrid } from "../src/logic/wash.ts";
import { TUTORIAL, generateDaily, generateLevel, tutorialLevel } from "../src/logic/generator.ts";
import { botWash } from "../src/logic/bot.ts";
import { ALL_OBJECTS, SETS } from "../src/logic/objects.ts";
import { GalleryProgress, nextSet } from "../src/game/gallery.ts";
import { starsFor } from "../src/data/economy.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = ""): void {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`);
  if (!ok) failed++;
}

function level(type: GrimeType, extra: Partial<LevelDef> = {}): LevelDef {
  return {
    n: 30, tag: "custom", object: "fridge", grid: { w: 80, h: 100 }, size: 0.9, drips: false, tank: 100, nozzles: ["fan", "jet", "soap"], d: 0,
    pattern: { family: "stripes", palette: 0, seed: 1 }, layers: [{ type, cover: 1, seed: 7 }], gum: [], stickers: [], sparkles: [], ...extra,
  };
}

/** Hold a nozzle still over (x, y) for `t` seconds in small steps. */
function hold(g: WashGrid, x: number, y: number, id: "fan" | "jet" | "soap", t: number, turbo = false) {
  let removed = 0, chipped = false, tooHard = false;
  for (let s = 0; s < t; s += 1 / 30) {
    const r = g.spray(x, y, x, y, id, 1 / 30, turbo);
    removed += r.removed;
    chipped ||= r.chipped;
    tooHard ||= r.tooHard;
  }
  return { removed, chipped, tooHard };
}

// ---------------------------------------------------------------- washing rules
{
  const g = new WashGrid(level("dust"));
  const k = 50 * g.w + 40;
  check("the object fills the middle of the grid", g.inside[k] === 1 && g.total > 3000);
  const r = hold(g, 40, 50, "fan", 0.4);
  check("the Fan washes dust off quickly", r.removed > 50 && g.dirt(k) <= EPS, `${g.dirt(k).toFixed(3)}`);
  check("clean share goes up", g.cleanShare > 0.03);
}
{
  const g = new WashGrid(level("rust"));
  const k = 50 * g.w + 40;
  const fan = hold(g, 40, 50, "fan", 1);
  check("the Fan can't shift rust", fan.removed === 0 && fan.tooHard);
  const jet = hold(g, 40, 50, "jet", 0.5);
  check("the Jet washes rust off", jet.removed > 0 && g.dirt(k) <= EPS);
  hold(g, 20, 30, "soap", 0.1);
  const foamed = hold(g, 20, 30, "fan", 1.2);
  check("Soap foams rust so the Fan can wash it", foamed.removed > 0 && g.dirt(30 * g.w + 20) <= EPS);
  const turbo = hold(g, 60, 70, "fan", 0.6, true);
  check("Turbo lets the Fan shift rust", turbo.removed > 0);
}
{
  const g = new WashGrid(level("dust", { gum: [[40, 50, 5]] }));
  const k = 50 * g.w + 40;
  hold(g, 40, 50, "fan", 1.5);
  check("gum stays under the Fan", g.gum[k] > 0.5 && g.dirt(k) > EPS);
  hold(g, 40, 50, "jet", 1.5);
  check("the Jet shifts gum", g.gum[k] === 0 && g.dirt(k) <= EPS);
}
{
  const g = new WashGrid(level("mud", { stickers: [{ x: 40, y: 50, s: 8, kind: 0 }] }));
  check("a sticker is placed", g.sticker[50 * g.w + 40] === 1);
  const jetFirst = { chipped: g.spray(40, 50, 40, 50, "jet", 0.01, false).chipped };
  check("the Jet doesn't chip a sticker still under grime", !jetFirst.chipped);
  hold(g, 40, 50, "fan", 1.2);
  const fan = hold(g, 40, 50, "fan", 0.5);
  check("the Fan is safe on an uncovered sticker", !fan.chipped && !g.chipped);
  const jet = hold(g, 40, 50, "jet", 0.2);
  check("the Jet chips an uncovered sticker", jet.chipped && g.sticker[50 * g.w + 40] === 2);
}
{
  const g = new WashGrid(level("mud", { sparkles: [[40, 50]] }));
  let found = false;
  for (let s = 0; s < 1.5 && !found; s += 1 / 30) found = g.spray(40, 50, 40, 50, "fan", 1 / 30, false).sparkles.length > 0;
  check("washing over a sparkle uncovers it", found && g.sparkles[0].found);
}
{
  const g = new WashGrid(level("mud", { drips: true }));
  // Wash a band near the top and a clean patch below it, then let drips run.
  for (let x = 0; x <= 80; x += 2) for (let r = 0; r < 4; r++) g.spray(x, 80, x, 80, "fan", 1 / 30, false);
  for (let x = 30; x <= 50; x += 2) for (let r = 0; r < 6; r++) g.spray(x, 60, x, 60, "fan", 1 / 30, false);
  const before = g.clean;
  for (let i = 0; i < 90; i++) g.update(1 / 30);
  let streaked = 0;
  for (let k = 0; k < g.streak.length; k++) if (g.streak[k] > 0) streaked++;
  check("muddy drips run down and streak", streaked > 20, `${streaked} cells`);
  check("streaks make clean cells dirty again", g.clean <= before);
}
{
  const g = new WashGrid(level("dust"));
  let recount = 0;
  hold(g, 30, 40, "fan", 0.5);
  for (let k = 0; k < g.inside.length; k++) if (g.inside[k] && g.dirt(k) <= EPS) recount++;
  check("the clean counter matches a recount", recount === g.clean, `${recount} vs ${g.clean}`);
  g.finishAll();
  check("finishing cleans everything", g.cleanShare === 1);
}
{
  const g = new WashGrid({ ...level("mud"), layers: [{ type: "mud", cover: 1, seed: 1 }, { type: "rust", cover: 0.5, seed: 2 }] });
  g.shower();
  let mud = 0, rust = 0;
  for (let k = 0; k < g.inside.length; k++) (mud += g.layers[0][k]), (rust += g.layers[1][k]);
  check("Rain Shower washes mud off but leaves rust", mud === 0 && rust > 0);
  const g2 = new WashGrid(level("paint"));
  const n = g2.squeegee(50, 10);
  check("the Squeegee wipes a band clean", n > 300 && g2.dirt(50 * g2.w + 40) === 0);
}
check("stars by water left", starsFor(0.4, false, false, false) === 3 && starsFor(0.2, false, false, false) === 2 && starsFor(0.05, false, false, false) === 1 && starsFor(0.4, true, false, false) === 2 && starsFor(0.4, false, true, false) === 2 && starsFor(0.4, false, false, true) === 1);

// ---------------------------------------------------------------- levels, washed by the bot
function washes(def: LevelDef): { ok: boolean; note: string } {
  const a = botWash(def);
  const b = def.back ? botWash(def, def.back) : null;
  const water = a.water + (b?.water ?? 0);
  const clean = Math.min(a.clean, b?.clean ?? 1);
  const chipped = a.chipped || !!b?.chipped;
  const ok = clean >= 0.98 && !chipped && (def.tank === 0 || water <= def.tank * 0.8);
  return { ok, note: `n ${def.n} ${def.object} clean ${(clean * 100).toFixed(0)}% water ${water.toFixed(1)}/${def.tank}${chipped ? " chipped" : ""}` };
}
{
  const bad: string[] = [];
  for (let n = 1; n <= TUTORIAL.length; n++) {
    const w = washes(tutorialLevel(n)!);
    if (!w.ok) bad.push(w.note);
  }
  check("tutorial levels wash clean within the tank", bad.length === 0, bad.join("; "));
  const garage = SETS[0].objects.map((o) => o.id);
  check("the tutorial washes the whole Garage set", garage.every((id) => TUTORIAL.some((t) => t.object === id)));
}
{
  const bad: string[] = [];
  let slow = 0;
  for (let n = 21; n <= 420; n += 29) {
    const t0 = performance.now();
    const def = generateLevel(n).def;
    slow = Math.max(slow, performance.now() - t0);
    const w = washes(def);
    if (!w.ok) bad.push(w.note);
  }
  check("generated levels wash clean within the tank, no chips", bad.length === 0, bad.join("; "));
  check("generation stays quick enough for the worker", slow < 2500, `${Math.round(slow)} ms worst`);
  check("levels are deterministic", JSON.stringify(generateLevel(137).def) === JSON.stringify(generateLevel(137).def));
  const gum = generateLevel(INTRO.layers).def;
  check("layers intro has two layers", gum.layers.length === 2);
  const st = generateLevel(INTRO.stickers).def;
  check("stickers intro has stickers", st.stickers.length >= 1, `${st.stickers.length}`);
  const dr = generateLevel(INTRO.drips).def;
  check("drips intro drips", dr.drips && ["mud", "moss"].includes(dr.layers[0].type));
  const sd = generateLevel(INTRO.sides).def;
  check("two sides intro has a back", !!sd.back);
  check("tags: breather, big, grand", generateLevel(35).def.tag === "breather" && generateLevel(70).def.tag === "big" && generateLevel(200).def.tag === "grand");
  check("nozzles unlock by level", generateLevel(21).def.nozzles.join() === "fan,jet" && generateLevel(30).def.nozzles.join() === "fan,jet,soap");
  const d1 = JSON.stringify(generateDaily("2026-12-11").def), d2 = JSON.stringify(generateDaily("2026-12-11").def), d3 = JSON.stringify(generateDaily("2026-12-12").def);
  check("the Daily is the same all day and new the next", d1 === d2 && d1 !== d3);
}
{
  const missed: string[] = [];
  for (const o of ALL_OBJECTS) {
    const def = generateLevel(57, { object: o.id, candidates: 1 }).def;
    if (def.object !== o.id) missed.push(o.id);
    const g = new WashGrid(def);
    if (g.total < 1500) missed.push(`${o.id} too small (${g.total})`);
  }
  check(`all ${ALL_OBJECTS.length} objects can be asked for and fill the grid`, missed.length === 0, missed.join(", "));
  const ids = ALL_OBJECTS.map((o) => o.id);
  check("object ids are unique", new Set(ids).size === ids.length);
  check("six sets of eight", SETS.length === 6 && SETS.every((s) => s.objects.length === 8));
}

// ---------------------------------------------------------------- gallery
{
  const gp = new GalleryProgress(0);
  check("the first object to wash is the tyre", gp.next === "tyre");
  check("adding fills a spot once", gp.add("tyre", { s: 2, f: "dots", p: 1 }) && !gp.add("tyre", { s: 3, f: "stripes", p: 0 }) && gp.filled.tyre.s === 3);
  check("other sets' objects don't count", !gp.add("rocket", { s: 3, f: "dots", p: 0 }));
  for (const o of SETS[0].objects) gp.add(o.id, { s: 1, f: "dots", p: 0 });
  check("eight objects finish the set", gp.complete && gp.next === null);
  check("the next set needs its stars", nextSet(["garage"], 24, 0).encore && nextSet(["garage"], 25, 0).set === 1);
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
if (failed) process.exit(1);
