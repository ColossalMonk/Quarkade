// Latte Pour self-test: the milk model, scoring, the generator, progression and the economy.
// node tools/selftest.ts
import { DESIGNS } from "../src/logic/designs.ts";
import { PourSim, jitter, playScript } from "../src/logic/pour.ts";
import { GRID } from "../src/logic/foam.ts";
import { fieldOf, matchPct, overlap, scoreCup } from "../src/logic/score.ts";
import { adaptDrink, cardOf, decodeCard, generateDaily, generateLevel, tagOf, tutorialLevel } from "../src/logic/generator.ts";
import { CAFES } from "../src/logic/cafes.ts";
import { AlbumProgress, nextCafe } from "../src/game/album.ts";
import { starsFor, levelCoins } from "../src/data/economy.ts";
import { COSMETICS, cafeRewards } from "../src/data/cosmetics.ts";
import { EN } from "../src/data/strings.ts";

let pass = 0, fail = 0;
function ok(cond: boolean, msg: string): void {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL:", msg);
  }
}

const cup = (seed = 1, rim = 0.04, capacity = 99) => new PourSim({ r: 50, rim, capacity, drift: 0, seed });

// --- the milk model
{
  const a = cup(3), b = cup(3);
  const s = DESIGNS.find((d) => d.id === "heart")!.build(1);
  playScript(a, s);
  playScript(b, s);
  const fa = fieldOf(a.foam, false), fb = fieldOf(b.foam, false);
  ok(JSON.stringify(fa) === JSON.stringify(fb), "same pour, same seed: identical foam");
  ok(a.spills === 0, "the heart script doesn't spill");
  const still = cup();
  playScript(still, [{ kind: "pour", from: [0, 0], to: [0, 0], dur: 3 }]);
  const f = new Float32Array(GRID * GRID);
  still.foam.raster(f);
  ok(f[64 * GRID + 64] > 0.9 && f[64 * GRID + 64 + 40] < 0.2, "a still pour blooms a disc in the middle");
  const big = cup();
  playScript(big, [{ kind: "pour", from: [0, 0], to: [0, 0], dur: 6 }]);
  ok(big.foam.n > still.foam.n, "pouring longer adds foam");
  // Spills: pouring in the rim band, and a whipped jug.
  const rimCup = cup(1, 0.1);
  playScript(rimCup, [{ kind: "pour", from: [0.95, 0], to: [0.95, 0], dur: 0.5 }]);
  ok(rimCup.spills >= 1, "pouring in the rim band spills");
  const whip = cup();
  playScript(whip, [{ kind: "pour", from: [-0.6, 0], to: [0.6, 0], dur: 0.05 }]);
  ok(whip.spills >= 1, "whipping the jug across spills");
  const slow = cup();
  slow.update(1 / 60, { aim: { x: 0, y: 0 }, etch: false, jug: 0, flow: 1 });
  for (let i = 0; i < 60; i++) slow.update(1 / 60, { aim: { x: 0, y: 0 }, etch: false, jug: 0, flow: 0.5 });
  const normal = cup();
  for (let i = 0; i < 61; i++) normal.update(1 / 60, { aim: { x: 0, y: 0 }, etch: false, jug: 0, flow: 1 });
  ok(slow.fill < normal.fill * 0.6, "Slow Pour halves the flow");
  const full = cup(1, 0.04, 1);
  let gotFull = false;
  for (let i = 0; i < 90; i++) if (full.update(1 / 60, { aim: { x: 0, y: 0 }, etch: false, jug: 0, flow: 1 }).includes("full")) gotFull = true;
  ok(gotFull && full.full, "the cup fills up");
  const sp = cup();
  playScript(sp, [{ kind: "pour", from: [0, 0], to: [0, 0], dur: 3 }]);
  const gone = sp.foam.scoop(0, 0, 6);
  ok(gone > 50, "the Spoon scoops foam back to crema");
}

// --- scoring
{
  const heart = DESIGNS.find((d) => d.id === "heart")!.build(1);
  const a = cup(2);
  playScript(a, heart);
  const target = fieldOf(a.foam, false);
  const b = cup(9);
  playScript(b, jitter(heart, 5));
  ok(matchPct(overlap(fieldOf(b.foam, false), target)) >= 90, "a shaky heart still scores ★★★");
  const blob = cup(4);
  playScript(blob, [{ kind: "pour", from: [0, 0], to: [0, 0], dur: 3.4 }]);
  ok(matchPct(overlap(fieldOf(blob.foam, false), target)) < 75, "a plain blob doesn't pass for a heart");
  ok(scoreCup(cup().foam, target) === 0, "an empty cup scores 0%");
  const card = cardOf(a.foam);
  ok(decodeCard(card).length === GRID * GRID * 2, "card pictures decode to GRID² × 2 bytes");
}

// --- every design pours a recognisable card that a shaky hand can match
for (const d of DESIGNS) {
  const knob = Math.round((d.knob[0] + d.knob[1]) / 2);
  const s = d.build(knob);
  const a = cup(7);
  playScript(a, s);
  const t = fieldOf(a.foam, false);
  const scores = [1, 2, 3].map((k) => {
    const sim = cup(k);
    playScript(sim, jitter(s, k * 31));
    return matchPct(overlap(fieldOf(sim.foam, false), t));
  });
  const best = Math.max(...scores);
  ok(best >= 85, `${d.id}: a shaky replay reaches 85% (best ${best}, ${scores.join("/")})`);
  ok(a.foam.n < 48000, `${d.id}: stays under the particle cap`);
}

// --- the generator
{
  for (let n = 1; n <= 20; n++) {
    const def = tutorialLevel(n)!;
    ok(!!def && def.cafe === 0, `tutorial level ${n} exists, at the Corner Café`);
    ok(def.capacity > 0 && def.card.length > 0, `tutorial ${n}: capacity and card`);
  }
  ok(tutorialLevel(21) === null, "tutorial ends at 20");
  ok(tagOf(10) === "big" && tagOf(15) === "breather" && tagOf(150) === "grand" && tagOf(11) === "normal", "level rhythm tags");
  let fellBack = 0;
  for (const n of [21, 25, 33, 45, 61, 77, 91, 120, 160]) {
    const r = generateLevel(n, { cafe: Math.floor(n / 10) % 6, regular: n % 8 });
    if (r.tries > 4) fellBack++;
    ok(r.def.n === n && r.def.target.foam.length === 64 * 64, `level ${n} generated`);
    if (n >= 61 && n === 61) ok(r.def.drift > 0, "level 61 introduces the drifting cup");
    if (n === 25) ok(r.def.milk !== "plain", "level 25 introduces coloured milk");
    if (n === 45) ok(r.def.etch, "level 45 introduces etching");
    if (n === 91) ok(r.def.cup === "bowl", "level 91 introduces big bowls");
    if (r.tries <= 4) ok(r.worst >= 80, `level ${n}: no shaky replay below 80% (${r.worst})`);
  }
  ok(fellBack <= 2, `at most two sampled levels fall back (${fellBack})`);
  const a = generateLevel(33, { cafe: 1, regular: 2 }), b = generateLevel(33, { cafe: 1, regular: 2 });
  ok(a.def.card === b.def.card, "levels are deterministic");
  const d1 = generateDaily("2026-12-17"), d2 = generateDaily("2026-12-17");
  ok(d1.def.card === d2.def.card, "the Daily Pour is the same for everyone");
  ok(adaptDrink({ design: "flower", knob: 5, milk: "ube", cup: "mug" }, 30).design !== "flower", "no etching before level 45");
  ok(adaptDrink({ design: "heart", knob: 1, milk: "ube", cup: "cup" }, 20).milk === "plain", "no coloured milk before level 25");
  ok(adaptDrink({ design: "twinhearts", knob: 1, milk: "plain", cup: "bowl" }, 60).cup !== "bowl", "no bowls before level 91");
}

// --- cafés, album and economy
{
  ok(CAFES.length === 6 && CAFES.every((c) => c.menu.length === 8 && c.regulars.length === 8), "6 cafés × 8 drinks × 8 regulars");
  const names = new Set(CAFES.flatMap((c) => c.regulars.map((r) => r.id)));
  ok(names.size === 48, "48 distinct regulars");
  const al = new AlbumProgress(0);
  ok(al.next === 0 && al.count === 0, "a new album starts with the first regular");
  for (const r of CAFES[0].regulars) al.add(r.id, { s: 2 });
  ok(al.complete && al.next === null, "8 regulars finish a café");
  ok(nextCafe(["corner"], 30, 0).cafe === 1, "the next café opens with enough stars");
  ok(nextCafe(["corner"], 10, 0).encore, "without the stars, Encore at a finished café");
  ok(starsFor(95, false, false) === 3 && starsFor(80, false, false) === 2 && starsFor(65, false, false) === 1 && starsFor(50, false, false) === 0, "stars by match");
  ok(starsFor(95, true, false) === 2 && starsFor(95, false, true) === 1, "caps and the fresh cup");
  ok(levelCoins(10, 3, true, "big") > levelCoins(11, 3, true, "normal"), "Signature drinks pay double");
  ok(CAFES.every((c) => cafeRewards(c.id).length === 1), "every café gives a cup");
  const missing = [...COSMETICS.map((c) => c.id), ...CAFES.map((c) => `cafe_${c.id}`), ...DESIGNS.map((d) => `design_${d.id}`)].filter((k) => !EN[k]);
  ok(missing.length === 0, `strings exist for cosmetics, cafés and designs (${missing.join(", ")})`);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
