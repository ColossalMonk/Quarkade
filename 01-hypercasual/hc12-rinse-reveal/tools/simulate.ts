// Coins, stars and gallery pacing for 3 player types: node tools/simulate.ts <levels>
// Uses the real level tags, coin formula, star gates and gallery rules (no washing: each player type
// has a typical share of water left, and a level fills a gallery spot the way the game asks for one).

import { TUTORIAL, tagOf } from "../src/logic/generator.ts";
import { INTRO } from "../src/logic/level.ts";
import { GalleryProgress, nextSet } from "../src/game/gallery.ts";
import { SETS } from "../src/logic/objects.ts";
import { ECONOMY, levelCoins, starsFor } from "../src/data/economy.ts";

const total = Number(process.argv[2] ?? 300);
const players = [
  { name: "sharp (45% water left)", left: () => 0.45, restartEvery: 0 },
  { name: "casual (20-40% left)", left: (n: number) => (n % 3 === 0 ? 0.4 : 0.22), restartEvery: 0 },
  { name: "struggling (5-20% left, restarts)", left: (n: number) => (n % 2 ? 0.2 : 0.05), restartEvery: 4 },
];
const intro = new Set<number>(Object.values(INTRO));

for (const pl of players) {
  let coins = ECONOMY.startCoins;
  let stars = 0;
  let gallery = new GalleryProgress(0);
  const done: string[] = [];
  let encores = 0;
  const finished: string[] = [];
  for (let n = 1; n <= total; n++) {
    const tag = n <= 20 ? TUTORIAL[n - 1].tag ?? "normal" : tagOf(n);
    const s = starsFor(pl.left(n), false, false, false);
    const firstTry = !(pl.restartEvery && n % pl.restartEvery === 0);
    // Sparkles (about 2 a level) and a combo now and then.
    coins += levelCoins(n, s, firstTry, tag) + 2 * ECONOMY.sparkleCoins + (n % 3 === 0 ? 1 : 0);
    stars += s;
    const object = n <= 20 ? TUTORIAL[n - 1].object : tag === "normal" && !intro.has(n) ? gallery.next : null;
    if (object && gallery.add(object, { s, f: "dots", p: 0 }) && gallery.complete) {
      const id = SETS[gallery.set].id;
      if (gallery.encore) encores++;
      else if (!done.includes(id)) done.push(id);
      finished.push(`${gallery.encore ? "encore " : ""}${id} @${n}`);
      const next = nextSet(done, stars, encores);
      gallery = new GalleryProgress(next.set, {}, next.encore);
    }
  }
  console.log(`${pl.name}: ${stars} ★, ${coins} coins after ${total} levels (${Math.round(coins / total)} a level)`);
  console.log(`  sets: ${finished.join(", ")}`);
}
