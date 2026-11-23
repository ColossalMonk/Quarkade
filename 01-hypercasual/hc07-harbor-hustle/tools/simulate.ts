// Coins and town pacing over the real levels for 3 player types: node tools/simulate.ts <levels>
// Reads the shipped packs (public/packs) and the tutorial; generates past them.

import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/rules.ts";
import { generateLevel } from "../src/logic/generator.ts";
import { FIRST_PACK_LEVEL, PACK_SIZE } from "../src/logic/packs.ts";
import { fromRow } from "../src/game/levels-row.ts";
import type { PackRow } from "../src/game/levels-row.ts";
import { TownProgress, nextIsland } from "../src/game/town.ts";
import { ISLANDS, ROUTE_STARS } from "../src/data/islands.ts";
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

for (const pl of players) {
  let coins = 100;
  let stars = 0;
  let town = new TownProgress(0);
  const done: string[] = [];
  let encores = 0;
  let started = 1;
  const lengths: number[] = [];
  const reached: string[] = [];
  let pax = 0;
  for (let n = 1; n <= total; n++) {
    const def = level(n);
    pax += def.queue.length;
    const s = starsFor(pl.undos(n), false);
    const firstTry = !(pl.restartEvery && n % pl.restartEvery === 0);
    coins += levelCoins(n, s, firstTry, def.tag);
    stars += s;
    town.visit(def.queue.length);
    if (town.complete) {
      lengths.push(n - started + 1);
      if (town.encore) encores++;
      else done.push(ISLANDS[town.island].id);
      const before = town.island;
      const next = nextIsland(done, stars, encores);
      town = new TownProgress(next.island, 0, 0, next.encore);
      if (town.island !== before && !next.encore) reached.push(`${ISLANDS[town.island].id}@${n}`);
      started = n + 1;
    }
  }
  const avg = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  console.log(`\n== ${pl.name} ==`);
  console.log(`  avg coins/level ${((coins - 100) / total).toFixed(1)}; avg passengers/level ${(pax / total).toFixed(1)}; stars ${stars}`);
  console.log(`  towns finished ${lengths.length} (avg ${avg.toFixed(1)} levels, min ${Math.min(...lengths)}, max ${Math.max(...lengths)})`);
  console.log(`  islands reached: ${reached.join(", ") || "none"} (stars needed ${ROUTE_STARS.join("/")})`);
}
