// District pacing (DESIGN.md §6): how many levels each district takes for three kinds of player, against
// the star gates. Mirrors main.ts: each level builds the district's next building (a random one on
// Breather/Tricky levels past 20); it joins the skyline at ★★+; eight finish the district.
// node tools/simulate.ts [levels=400]
import { tagOf } from "../src/logic/generator.ts";
import { READY } from "../src/logic/districts.ts";
import { DistrictProgress, nextDistrict } from "../src/game/skyline.ts";
import { Rng } from "../../../forge/src/core/rng.ts";

const LEVELS = Number(process.argv[2] ?? 400);
const players: Array<[string, number[]]> = [
  // Chance of ★, ★★, ★★★ per level.
  ["good", [0.05, 0.25, 0.7]],
  ["average", [0.2, 0.45, 0.35]],
  ["weak", [0.45, 0.4, 0.15]],
];

for (const [name, odds] of players) {
  const rng = new Rng(7);
  let sky = new DistrictProgress(0);
  const done: string[] = [], finished: string[] = [];
  let encores = 0, total = 0, startedAt = 1;
  for (let n = 1; n <= LEVELS; n++) {
    const r = rng.next();
    const stars = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
    total += stars;
    const nx = sky.next;
    const id = sky.items[(n > 20 && tagOf(n) !== "normal") || nx === null ? rng.int(0, 7) : nx].id;
    if (stars >= 2 && sky.add(id, stars) && sky.complete) {
      finished.push(`${sky.encore ? "encore " : ""}${READY[sky.district].id} ${n - startedAt + 1} lv (★${total})`);
      if (sky.encore) encores++;
      else done.push(READY[sky.district].id);
      const next = nextDistrict(done, total, encores);
      sky = new DistrictProgress(next.district, {}, next.encore);
      startedAt = n + 1;
    }
  }
  console.log(`${name.padEnd(8)} ${finished.length} districts in ${LEVELS} levels: ${finished.slice(0, 8).join(" · ")}`);
}
