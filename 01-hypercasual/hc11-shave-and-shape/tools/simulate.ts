// Coins, stars and shelf pacing for 3 player types: node tools/simulate.ts <levels>
// Uses the real level tags, coin formula, star gates and shelf rules (no carving: each player type
// has a typical match, and a level fills a shelf spot the way the game asks for one).

import { tagOf } from "../src/logic/generator.ts";
import { INTRO } from "../src/logic/level.ts";
import { TUTORIAL } from "../src/logic/generator.ts";
import { ShelfProgress, nextShelf } from "../src/game/shelf.ts";
import { SHELVES } from "../src/data/shelves.ts";
import { ECONOMY, levelCoins, starsFor } from "../src/data/economy.ts";

const total = Number(process.argv[2] ?? 300);
const players = [
  { name: "sharp (97% match)", match: () => 0.97, restartEvery: 0 },
  { name: "casual (88-96%)", match: (n: number) => (n % 3 === 0 ? 0.96 : 0.88), restartEvery: 0 },
  { name: "struggling (75-86%, restarts)", match: (n: number) => (n % 2 ? 0.86 : 0.75), restartEvery: 4 },
];
const intro = new Set<number>(Object.values(INTRO));

for (const pl of players) {
  let coins = ECONOMY.startCoins;
  let stars = 0;
  let shelf = new ShelfProgress(0);
  const done: string[] = [];
  let encores = 0;
  const finished: string[] = [];
  for (let n = 1; n <= total; n++) {
    const tag = n <= 20 ? TUTORIAL[n - 1].tag : tagOf(n);
    const s = starsFor(pl.match(n), false, false);
    const firstTry = !(pl.restartEvery && n % pl.restartEvery === 0);
    coins += levelCoins(n, s, firstTry, tag);
    stars += s;
    // Which soap: the tutorial's own, or the shelf's next on normal levels.
    const shape = n <= 20 ? TUTORIAL[n - 1].shape : tag === "normal" && !intro.has(n) ? shelf.next : null;
    if (shape && shelf.add(shape, s) && shelf.complete) {
      const id = SHELVES[shelf.shelf].id;
      if (shelf.encore) encores++;
      else if (!done.includes(id)) done.push(id);
      finished.push(`${shelf.encore ? "encore " : ""}${id} @${n}`);
      const next = nextShelf(done, stars, encores);
      shelf = new ShelfProgress(next.shelf, {}, next.encore);
    }
  }
  console.log(`${pl.name}: ${stars} ★, ${coins} coins after ${total} levels (${Math.round(coins / total)} a level)`);
  console.log(`  shelves: ${finished.join(", ")}`);
}
