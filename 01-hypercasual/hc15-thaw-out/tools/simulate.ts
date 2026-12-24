// Hall pacing (DESIGN.md §6): how many levels each hall takes for three kinds of player, against the
// star gates. Mirrors main.ts: levels 1-12 have their own items, later ones free the hall's next item
// (random on Breather/Tricky levels past 20); an item joins at ★★+; eight finish the hall.
// node tools/simulate.ts [levels=400]

import { tagOf } from "../src/logic/generator.ts";
import { READY } from "../src/logic/halls.ts";
import { HallProgress, nextHall } from "../src/game/museum.ts";
import { Rng } from "../../../forge/src/core/rng.ts";

const LEVELS = Number(process.argv[2] ?? 400);
const FIRST = "lantern compass lantern goggles penguin sled compass seal goggles radio sled fox".split(" ");
const players: Array<[string, number[]]> = [
  // Chance of ★, ★★, ★★★ per level.
  ["good", [0.05, 0.25, 0.7]],
  ["average", [0.2, 0.45, 0.35]],
  ["weak", [0.45, 0.4, 0.15]],
];

for (const [name, odds] of players) {
  const rng = new Rng(7);
  let hall = new HallProgress(0);
  const done: string[] = [], finished: string[] = [];
  let encores = 0, total = 0, startedAt = 1;
  for (let n = 1; n <= LEVELS; n++) {
    const r = rng.next();
    const stars = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
    total += stars;
    const nx = hall.next;
    const id = n <= 12 ? FIRST[n - 1] : hall.items[(n > 20 && tagOf(n) !== "normal") || nx === null ? rng.int(0, 7) : nx].id;
    if (stars >= 2 && hall.add(id, stars) && hall.complete) {
      finished.push(`${hall.encore ? "encore " : ""}${READY[hall.hall].id} ${n - startedAt + 1} lv (★${total})`);
      if (hall.encore) encores++;
      else done.push(READY[hall.hall].id);
      const next = nextHall(done, total, encores);
      hall = new HallProgress(next.hall, {}, next.encore);
      startedAt = n + 1;
    }
  }
  console.log(`${name.padEnd(8)} ${finished.length} halls in ${LEVELS} levels: ${finished.slice(0, 8).join(" · ")}`);
}
