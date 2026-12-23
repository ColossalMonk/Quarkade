// One Peel self-test: the peel model, frame-rate independence, the generator, the market and economy.
// node tools/selftest.ts
import { ALL_FRUITS, STALLS, ROWS, fruitById, profile } from "../src/logic/fruits.ts";
import { COLS, DT, PeelSim, STAR_AT } from "../src/logic/peel.ts";
import type { PeelRules } from "../src/logic/peel.ts";
import { botPeel, generateDaily, generateLevel, rulesOf, tagOf, tutorialLevel } from "../src/logic/generator.ts";
import { MarketProgress, nextStall } from "../src/game/market.ts";
import { levelCoins, starsFor } from "../src/data/economy.ts";
import { COSMETICS, stallRewards } from "../src/data/cosmetics.ts";
import { EN } from "../src/data/strings.ts";

let pass = 0, fail = 0;
function ok(cond: boolean, msg: string): void {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL:", msg);
  }
}

const rules = (over: Partial<PeelRules> = {}): PeelRules => ({ profile: profile(fruitById("redapple")), band: 0.12, spin: 1, wobble: 0, slip: 0, blemishes: [], cap: 1, ...over });

// --- profiles
for (const fr of ALL_FRUITS) {
  const p = profile(fr);
  ok(p.r.length === ROWS + 1 && Math.max(...p.r) <= 1.0001 && p.y[0] > p.y[ROWS], `${fr.id}: profile top to bottom, radius ≤ 1`);
}

// --- the model
{
  const steady = botPeel(rules(), 3, 0);
  ok(steady.finished && !steady.snapped, "a steady spiral reaches the bottom without snapping");
  ok(steady.coverage >= STAR_AT[2], `a steady spiral earns ★★★ (${(steady.coverage * 100).toFixed(1)}%)`);
  ok(steady.peakStrain < 0.2, "a steady spiral barely strains the peel");
  // Holding still cuts the same ring: overlap, no progress.
  const still = new PeelSim(rules());
  for (let i = 0; i < 300; i++) still.update(DT, { target: still.rules.band / 2, spinScale: 1, strainScale: 1 });
  ok(still.overlap > 0 && !still.finished, "holding the knife still overlaps and doesn't finish");
  // Jerky steering snaps it.
  const jerk = new PeelSim(rules());
  for (let i = 0; i < 240 && !jerk.snapped; i++) jerk.update(DT, { target: 0.3 + (i % 20 < 10 ? 0.25 : 0), spinScale: 1, strainScale: 1 });
  ok(jerk.snapped, "jerky steering snaps the peel");
  // Releasing cools and stops the spin.
  const rest = new PeelSim(rules());
  rest.update(DT * 10, { target: rest.blade, spinScale: 1, strainScale: 1 });
  rest.strain = 0.5;
  const a = rest.angle;
  rest.update(1, { target: null, spinScale: 1, strainScale: 1 });
  ok(rest.angle === a && rest.strain < 0.1, "letting go stops the fruit and cools the strain");
  // Sharp Blade halves strain; Steady Spin slows the turn.
  const sh = new PeelSim(rules()), no = new PeelSim(rules());
  for (let i = 0; i < 30; i++) {
    sh.update(DT, { target: 0.2 + i * 0.01, spinScale: 1, strainScale: 0.5 });
    no.update(DT, { target: 0.2 + i * 0.01, spinScale: 1, strainScale: 1 });
  }
  ok(sh.peakStrain < no.peakStrain, "Sharp Blade strains less");
  const slow = new PeelSim(rules()), fast = new PeelSim(rules());
  slow.update(1, { target: 0.3, spinScale: 0.5, strainScale: 1 });
  fast.update(1, { target: 0.3, spinScale: 1, strainScale: 1 });
  ok(slow.angle < fast.angle * 0.6, "Steady Spin halves the spin");
  // Patch Up and glue.
  still.patch();
  ok(still.cutCount === still.needCount, "Patch Up covers all skin");
  jerk.glue();
  ok(!jerk.snapped && jerk.strain < jerk.rules.cap, "glue un-snaps the peel");
  ok(COLS === 256, "grid width");
}

// --- frame-rate independence: the same finger path at 60, 30 and jittery fps
{
  const run = (frame: () => number) => {
    const sim = new PeelSim(rules());
    let t = 0, target = sim.blade;
    while (!sim.finished && t < 60) {
      const dt = frame();
      target += sim.idealSpeed(target) * dt * 0.97;
      sim.update(dt, { target, spinScale: 1, strainScale: 1 });
      t += dt;
    }
    return sim.coverage;
  };
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const c60 = run(() => 1 / 60), c30 = run(() => 1 / 30), cj = run(() => 1 / 60 + (rnd() - 0.5) * 0.012);
  ok(Math.abs(c60 - c30) < 0.02 && Math.abs(c60 - cj) < 0.02, `same pour at 60/30/jittery fps (${[c60, c30, cj].map((c) => (c * 100).toFixed(1)).join(" / ")})`);
}

// --- the generator
{
  for (let n = 1; n <= 20; n++) ok(!!tutorialLevel(n), `tutorial ${n}`);
  ok(tutorialLevel(21) === null, "tutorial ends at 20");
  ok(tagOf(10) === "big" && tagOf(15) === "breather" && tagOf(150) === "grand", "rhythm tags");
  let fellBack = 0;
  for (const n of [21, 25, 33, 45, 61, 77, 91, 120, 160, 250, 333]) {
    const r = generateLevel(n, { stall: Math.floor(n / 10) % 6, fruit: n % 8 });
    if (r.tries > 4) fellBack++;
    if (n === 25) ok(r.def.blemishes.length > 0, "level 25 introduces bruises");
    if (n === 45) ok(r.def.slip > 0, "level 45 introduces waxy skins");
    if (n === 61) ok(r.def.wobble > 0, "level 61 introduces wobbly spin");
    if (n === 91) ok(fruitById(r.def.fruit).size > 1.5, "level 91 introduces giant fruit");
    const bot = botPeel(rulesOf(r.def), 99, 0.15);
    ok(!bot.snapped && bot.coverage >= STAR_AT[1], `level ${n}: a wobbly bot peels it (${(bot.coverage * 100).toFixed(1)}%)`);
  }
  ok(fellBack <= 1, `at most one sampled level falls back (${fellBack})`);
  ok(JSON.stringify(generateLevel(40, { stall: 2, fruit: 3 }).def) === JSON.stringify(generateLevel(40, { stall: 2, fruit: 3 }).def), "deterministic levels");
  ok(generateDaily("2026-12-23").def.seed === generateDaily("2026-12-23").def.seed, "the Daily Peel is the same for everyone");
}

// --- market and economy
{
  ok(STALLS.length === 6 && STALLS.every((s) => s.fruits.length === 8), "6 stalls × 8 fruits");
  ok(new Set(ALL_FRUITS.map((f) => f.id)).size === 48, "48 distinct fruits");
  const m = new MarketProgress(0);
  ok(m.next === 0, "a new stall starts with its first fruit");
  for (const f of STALLS[0].fruits) m.add(f.id, { s: 2, c: 0.9 });
  ok(m.complete && m.next === null, "8 fruits finish a stall");
  m.add(STALLS[0].fruits[0].id, { s: 3, c: 0.97 });
  ok(m.filled[STALLS[0].fruits[0].id].c === 0.97, "a better peel replaces the sculpture");
  ok(nextStall(["orchard"], 25, 0).stall === 1 && nextStall(["orchard"], 10, 0).encore, "stall gates and Encore");
  ok(starsFor(0.96, false) === 3 && starsFor(0.9, false) === 2 && starsFor(0.8, false) === 1 && starsFor(0.7, false) === 0 && starsFor(0.99, true) === 2, "stars by coverage, caps");
  ok(levelCoins(10, 3, true, "big") > levelCoins(11, 3, true, "normal"), "Tricky fruit pays double");
  ok(STALLS.every((s) => stallRewards(s.id).length === 1), "every stall gives a knife");
  const missing = [...COSMETICS.map((c) => c.id), ...STALLS.map((s) => `stall_${s.id}`), ...ALL_FRUITS.map((f) => `fruit_${f.id}`)].filter((k) => !EN[k]);
  ok(missing.length === 0, `strings for cosmetics, stalls and fruits (${missing.join(", ")})`);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
