// Café pacing (DESIGN.md §4): how many levels each café takes for three kinds of player, against the
// star gates. Mirrors main.ts: tutorial 1-20 at the Corner Café (its own regular table), normal levels
// serve the café's next regular, a regular joins at ★★+, eight finish the café, the next opens by stars.
// node tools/simulate.ts [levels=400]

import { tutorialLevel, tagOf } from "../src/logic/generator.ts";
import { CAFES } from "../src/logic/cafes.ts";
import { AlbumProgress, nextCafe } from "../src/game/album.ts";
import { Rng } from "../../../forge/src/core/rng.ts";

const LEVELS = Number(process.argv[2] ?? 400);
const players: Array<[string, number[]]> = [
  // Chance of ★, ★★, ★★★ per level.
  ["good", [0.05, 0.25, 0.7]],
  ["average", [0.2, 0.45, 0.35]],
  ["weak", [0.45, 0.4, 0.15]],
];
const tutorialRegs = Array.from({ length: 20 }, (_, i) => tutorialLevel(i + 1)!.regular);

for (const [name, odds] of players) {
  const rng = new Rng(7);
  let album = new AlbumProgress(0);
  const done: string[] = [];
  let encores = 0, total = 0;
  const finished: string[] = [];
  let startedAt = 1;
  for (let n = 1; n <= LEVELS; n++) {
    const r = rng.next();
    const stars = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
    total += stars;
    const reg = n <= 20 ? tutorialRegs[n - 1] : tagOf(n) === "normal" && album.next !== null ? album.next : rng.int(0, 7);
    const fresh = stars >= 2 && album.add(CAFES[album.cafe].regulars[reg].id, { s: stars });
    if (fresh && album.complete) {
      const c = CAFES[album.cafe];
      finished.push(`${album.encore ? "encore " : ""}${c.id} ${n - startedAt + 1} lv (★${total})`);
      if (album.encore) encores++;
      else done.push(c.id);
      const next = nextCafe(done, total, encores);
      album = new AlbumProgress(next.cafe, {}, next.encore);
      startedAt = n + 1;
    }
  }
  console.log(`${name.padEnd(8)} ${finished.length} cafés in ${LEVELS} levels: ${finished.slice(0, 8).join(" · ")}`);
}
