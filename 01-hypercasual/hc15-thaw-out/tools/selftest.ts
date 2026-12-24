// Thaw Out self-test: grain, strikes, chunks, specials, the generator, the museum and economy.
// node tools/selftest.ts
import { HALF_H, INTRO, OUTLINE, generateDaily, generateLevel, iceOf, tagOf } from "../src/logic/generator.ts";
import type { LevelDef } from "../src/logic/generator.ts";
import { Ice, areaCentre, bestStrike } from "../src/logic/ice.ts";
import { HALLS, ITEMS, READY } from "../src/logic/halls.ts";
import { HallProgress, nextHall } from "../src/game/museum.ts";
import { levelCoins, starsFor } from "../src/data/economy.ts";
import { COSMETICS, hallRewards } from "../src/data/cosmetics.ts";
import { hasArt } from "../src/view/items.ts";
import { EN } from "../src/data/strings.ts";

let pass = 0, fail = 0;
function ok(cond: boolean, msg: string): void {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL:", msg);
  }
}

/** Independent check of the "largest piece stays, open pieces fall" rule. */
function looseOpenPieces(ice: Ice): number {
  const s = ice.state, seen = new Set<number>(), pieces: Array<{ a: number; air: boolean }> = [];
  ice.g.cells.forEach((_, i) => {
    if (seen.has(i) || !ice.isIce(i)) return;
    const p = { a: 0, air: false }, stack = [i];
    seen.add(i);
    while (stack.length) {
      const c = stack.pop()!;
      p.a += ice.g.cells[c].area;
      ice.g.lines.forEach((l, li) => {
        if (l.l !== c && l.r !== c) return;
        const o = l.l === c ? l.r : l.l;
        if (o < 0 || s.gone[o]) p.air = true;
        else if (ice.isIce(o) && !s.crack[li] && !seen.has(o)) (seen.add(o), stack.push(o));
      });
    }
    pieces.push(p);
  });
  pieces.sort((x, y) => y.a - x.a);
  return pieces.slice(1).filter((p) => p.air).length;
}

const levels = [1, 2, 3, 5, 8, 12, 16, 20, 21, 25, 33, 45, 50, 61, 77, 91, 120, 150, 222, 333];
const defs = new Map<number, LevelDef>(levels.map((n) => [n, generateLevel(n, { hall: n % 2, item: n % 8 })]));
const blockArea = areaCentre(OUTLINE).area;
let gapMin = 9, tight = 0, joints = 0;
for (const [n, d] of defs) {
  const ice = iceOf(d);
  const area = ice.g.cells.reduce((a, c) => a + c.area, 0);
  ok(Math.abs(area - blockArea) / blockArea < 0.004, `level ${n}: cells tile the block (${(area / blockArea).toFixed(3)})`);
  ok(ice.g.lines.every((l) => l.l !== l.r), `level ${n}: every line has two sides`);
  const js = ice.strikable();
  for (const a of js) {
    let near = 9;
    for (const b of js) if (a !== b) near = Math.min(near, Math.hypot(ice.g.joints[a][0] - ice.g.joints[b][0], ice.g.joints[a][1] - ice.g.joints[b][1]));
    joints++;
    if (near * 173 < 24) tight++;
    gapMin = Math.min(gapMin, near);
  }
  // The plan, replayed through the real rules.
  let hits = 0, freed = false, loose = 0, stale = 0;
  for (const j of d.plan) {
    ok(ice.canStrike(j), `level ${n}: plan joint ${j} can be struck`);
    const before = ice.leftShare();
    const a = ice.strike(j), b = ice.strike(j);
    if (JSON.stringify(a.r) !== JSON.stringify(b.r)) stale++;
    ice.state = a.s;
    hits += a.r.hits.length;
    freed = a.r.freed;
    if (!freed) loose += looseOpenPieces(ice);
    if (ice.leftShare() > before + 1e-9) stale++;
  }
  ok(freed && hits === 0 && d.par === d.plan.length, `level ${n}: the plan frees the item without a hit`);
  ok(loose === 0, `level ${n}: no cut-off open piece is left hanging`);
  ok(stale === 0, `level ${n}: strikes are repeatable and ice never comes back`);
  ok(d.par <= 11, `level ${n}: par ${d.par}`);
}
console.log(`joints: closest pair ${(gapMin * 173).toFixed(0)} px on a 375 px phone; ${((100 * tight) / joints).toFixed(0)}% have a neighbour nearer than 24 px`);

// --- specials
ok(defs.get(INTRO.frost)!.frosted.length > 0, "12 frosts");
ok(defs.get(INTRO.bubbles)!.bubbles.length > 0, "25 has bubbles");
ok(defs.get(INTRO.tough)!.tough.length > 0, "45 has tough lines");
ok(defs.get(INTRO.two)!.items.length === 2, "61 has two items");
ok(defs.get(INTRO.freeze)!.heal > 0, "91 deep freezes");
{
  const d = defs.get(33)!;
  const base = { ...d, tough: [], bubbles: [], heal: 0 };
  const ice = iceOf(base);
  // Tough lines shorten cracks; the hammer lengthens them.
  const all = ice.g.lines.map((_, i) => i);
  let soft = 0, hard = 0, strong = 0;
  const tough = iceOf({ ...base, tough: all });
  for (const j of ice.strikable()) {
    soft += ice.strike(j).r.cracks.length;
    hard += tough.strike(j).r.cracks.length;
    strong += ice.strike(j, ice.state, d.force + 2).r.cracks.length;
  }
  ok(hard < soft && strong > soft, `tough ${hard} < plain ${soft} < hammer ${strong} cracks`);
  // Deep freeze: a crack that freed nothing heals after three more strikes.
  const cold = iceOf({ ...base, heal: 3, rest: 0 });
  let healed = 0;
  for (let k = 0; k < 8 && !healed; k++) {
    const j = cold.strikable().find((x) => !cold.strike(x).r.chunks.length);
    if (j === undefined) break;
    const x = cold.strike(j);
    healed += x.r.healed.length;
    cold.state = x.s;
    ok(k >= 3 || x.r.healed.length === 0, `nothing heals on strike ${k + 1}`);
  }
  ok(healed > 0, "deep freeze heals old cracks");
  // Bubbles burst when reached.
  let burst = 0;
  const b = iceOf({ ...base, bubbles: ice.strikable().slice(0, 12) });
  for (const j of b.strikable()) burst += b.strike(j).r.bursts.length;
  ok(burst > 0, "bubbles burst");
  // Warm Lamp melts an outer cell; X-ray always has an answer at the start.
  const c = ice.g.cells.findIndex((_, i) => ice.isOuter(i));
  ok(ice.melt(c).s.gone[c] === 1 && ice.state.gone[c] === 0, "Warm Lamp melts one cell, on a copy");
  ok(ice.canStrike(bestStrike(ice)), "X-ray suggests a joint that can be struck");
}

// --- generator
ok(tagOf(10) === "big" && tagOf(15) === "breather" && tagOf(150) === "grand", "rhythm tags");
ok(JSON.stringify(generateLevel(33, { hall: 1, item: 1 })) === JSON.stringify(defs.get(33)), "deterministic levels");
ok(JSON.stringify(generateDaily("2026-12-24")) === JSON.stringify(generateDaily("2026-12-24")), "the Daily Dig is the same for everyone");
ok(generateDaily("2026-12-24").seed !== generateDaily("2026-12-25").seed, "and new each day");
ok(HALF_H > 1, "portrait block");

// --- museum and economy
ok(HALLS.length === 6 && HALLS.every((h) => h.items.length === 8 && h.items.filter((i) => i.animal).length === 3), "6 halls of 5 finds and 3 animals");
ok(new Set(ITEMS.map((i) => i.id)).size === 48, "48 distinct items");
ok(READY.every((h) => h.items.every((i) => hasArt(i.id))), "every open hall's items are drawn");
{
  const m = new HallProgress(0);
  ok(m.next === 0 && m.add("lantern", 2) && !m.add("lantern", 3) && m.filled.lantern === 3, "collecting keeps the best stars");
  for (const f of READY[0].items) m.add(f.id, 2);
  ok(m.complete && m.next === null, "8 items finish a hall");
  ok(nextHall(["arctic"], 25, 0).hall === 1 && nextHall(["arctic"], 10, 0).encore, "star gates and Encore");
}
ok(starsFor(5, 4, 0, false) === 3 && starsFor(6, 4, 0, false) === 2 && starsFor(8, 4, 0, false) === 1, "stars by strikes");
ok(starsFor(4, 4, 1, false) === 2 && starsFor(9, 4, 3, true) === 1 && starsFor(4, 4, 0, true) === 2, "hearts and caps");
ok(levelCoins(10, 3, true, "big") > levelCoins(11, 3, true, "normal"), "Tricky block pays double");
ok(HALLS.every((h) => hallRewards(h.id).length === 1), "every hall gives a pick");
const missing = [...COSMETICS.map((c) => c.id), ...HALLS.map((h) => `hall_${h.id}`), ...READY.flatMap((h) => h.items.map((i) => `item_${i.id}`)), "tip_12", "tip_25", "tip_45", "tip_61", "tip_91"].filter((k) => !EN[k]);
ok(missing.length === 0, `strings (${missing.join(", ")})`);

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
