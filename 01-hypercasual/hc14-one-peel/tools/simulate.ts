// Stall pacing (DESIGN.md §4): how many levels each stall takes for three kinds of player, against the
// star gates. Mirrors main.ts: tutorial 1-20 at the Orchard (its own fruit table), normal levels
// peel the stall's next fruit, a fruit joins at ★★+, eight finish the stall, the next opens by stars.
// node tools/simulate.ts [levels=400]

import { tutorialLevel, tagOf } from "../src/logic/generator.ts";
import { STALLS } from "../src/logic/fruits.ts";
import { MarketProgress, nextStall } from "../src/game/market.ts";
import { Rng } from "../../../forge/src/core/rng.ts";

const LEVELS = Number(process.argv[2] ?? 400);
const players: Array<[string, number[]]> = [
  // Chance of ★, ★★, ★★★ per level.
  ["good", [0.05, 0.25, 0.7]],
  ["average", [0.2, 0.45, 0.35]],
  ["weak", [0.45, 0.4, 0.15]],
];
const tutorialRegs = Array.from({ length: 20 }, (_, i) => Math.max(0, STALLS[0].fruits.findIndex((f) => f.id === tutorialLevel(i + 1)!.fruit)));

for (const [name, odds] of players) {
  const rng = new Rng(7);
  let album = new MarketProgress(0);
  const done: string[] = [];
  let encores = 0, total = 0;
  const finished: string[] = [];
  let startedAt = 1;
  for (let n = 1; n <= LEVELS; n++) {
    const r = rng.next();
    const stars = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
    total += stars;
    const reg = n <= 20 ? tutorialRegs[n - 1] : tagOf(n) === "normal" && album.next !== null ? album.next : rng.int(0, 7);
    const fresh = stars >= 2 && album.add(STALLS[album.stall].fruits[reg].id, { s: stars, c: 0.9 });
    if (fresh && album.complete) {
      const c = STALLS[album.stall];
      finished.push(`${album.encore ? "encore " : ""}${c.id} ${n - startedAt + 1} lv (★${total})`);
      if (album.encore) encores++;
      else done.push(c.id);
      const next = nextStall(done, total, encores);
      album = new MarketProgress(next.stall, {}, next.encore);
      startedAt = n + 1;
    }
  }
  console.log(`${name.padEnd(8)} ${finished.length} stalls in ${LEVELS} levels: ${finished.slice(0, 8).join(" · ")}`);
}
