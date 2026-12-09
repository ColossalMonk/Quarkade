// Coins and festival pacing over the real levels for 3 player types: node tools/simulate.ts <levels>
// Reads the shipped packs (public/packs) and the tutorial; generates past them.

import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/rules.ts";
import { generateLevel } from "../src/logic/generator.ts";
import { FIRST_PACK_LEVEL, PACK_SIZE } from "../src/logic/packs.ts";
import { fromRow } from "../src/game/levels-row.ts";
import type { PackRow } from "../src/game/levels-row.ts";
import { PlaceProgress, nextPlace } from "../src/game/festival.ts";
import { PLACES, PLACE_STARS } from "../src/data/places.ts";
import { levelCoins, starsFor } from "../src/data/economy.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tutorial = JSON.parse(readFileSync(join(root, "src", "data", "levels-tutorial.json"), "utf8")) as LevelDef[];
const packs = new Map<number, PackRow[]>();

function level(n: number): LevelDef {
  if (n < FIRST_PACK_LEVEL) return tutorial[n - 1];
  const pi = Math.floor((n - FIRST_PACK_LEVEL) / PACK_SIZE);
  if (!packs.has(pi)) {
    const f = join(root, "public", "packs", `pack-${pi}.json`);
    packs.set(pi, existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")).levels as PackRow[]) : []);
  }
  const row = packs.get(pi)![n - FIRST_PACK_LEVEL - pi * PACK_SIZE];
  return row ? fromRow(n, row) : generateLevel(n, { candidates: 2 }).def;
}

const total = Number(process.argv[2] ?? 300);
const players = [
  { name: "sharp (no undo)", undos: () => 0, restartEvery: 0 },
  { name: "casual (an undo now and then)", undos: (n: number) => (n % 3 === 0 ? 1 : 0), restartEvery: 0 },
  { name: "struggling (undos, restarts)", undos: (n: number) => 2 + (n % 3), restartEvery: 4 },
];
const defs: LevelDef[] = [];
for (let n = 1; n <= total; n++) defs.push(level(n));

for (const pl of players) {
  let coins = 100;
  let stars = 0;
  let place = new PlaceProgress(0);
  const done: string[] = [];
  let encores = 0;
  let started = 1;
  const lengths: number[] = [];
  const reached: string[] = [];
  let strings = 0;
  for (let n = 1; n <= total; n++) {
    const def = defs[n - 1];
    strings += def.strings.length;
    const s = starsFor(pl.undos(n), false);
    const firstTry = !(pl.restartEvery && n % pl.restartEvery === 0);
    coins += levelCoins(n, s, firstTry, def.tag, 1);
    stars += s;
    place.add(def.strings.length);
    if (place.complete) {
      lengths.push(n - started + 1);
      if (place.encore) encores++;
      else done.push(PLACES[place.place].id);
      const before = place.place;
      const next = nextPlace(done, stars, encores);
      place = new PlaceProgress(next.place, 0, 0, next.encore);
      if (place.place !== before && !next.encore) reached.push(`${PLACES[place.place].id}@${n}`);
      started = n + 1;
    }
  }
  const avg = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  console.log(`\n== ${pl.name} ==`);
  console.log(`  avg coins/level ${((coins - 100) / total).toFixed(1)}; avg strings/level ${(strings / total).toFixed(1)}; stars ${stars}`);
  console.log(`  places finished ${lengths.length} (avg ${avg.toFixed(1)} levels, min ${Math.min(...lengths)}, max ${Math.max(...lengths)})`);
  console.log(`  places reached: ${reached.join(", ") || "none"} (stars needed ${PLACE_STARS.join("/")})`);
}
