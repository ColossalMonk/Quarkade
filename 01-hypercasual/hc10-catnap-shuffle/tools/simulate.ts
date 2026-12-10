// Coins and album pacing over the real levels for 3 player types: node tools/simulate.ts <levels>
// Reads the shipped packs (public/packs) and the tutorial; generates past them.

import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/rules.ts";
import { generateLevel } from "../src/logic/generator.ts";
import { FIRST_PACK_LEVEL, PACK_SIZE } from "../src/logic/packs.ts";
import { fromRow } from "../src/game/levels-row.ts";
import type { PackRow } from "../src/game/levels-row.ts";
import { AlbumProgress, nextPage } from "../src/game/album.ts";
import { PAGES, PAGE_STARS } from "../src/data/breeds.ts";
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
  return row ? fromRow(n, row) : generateLevel(n, { candidates: 1 }).def;
}

const total = Number(process.argv[2] ?? 300);
const players = [
  { name: "sharp (par)", over: () => 0, restartEvery: 0 },
  { name: "casual (a few extra slides)", over: (n: number) => 1 + (n % 4), restartEvery: 0 },
  { name: "struggling (many extra slides, restarts)", over: (n: number) => 5 + (n % 5), restartEvery: 4 },
];
const defs: LevelDef[] = [];
for (let n = 1; n <= total; n++) defs.push(level(n));

for (const pl of players) {
  let coins = 100;
  let stars = 0;
  let album = new AlbumProgress(0);
  const done: string[] = [];
  let encores = 0;
  let started = 1;
  const lengths: number[] = [];
  const reached: string[] = [];
  let cats = 0;
  for (let n = 1; n <= total; n++) {
    const def = defs[n - 1];
    cats += def.cats.length;
    const s = starsFor(def.par + pl.over(n), def.par, false);
    const firstTry = !(pl.restartEvery && n % pl.restartEvery === 0);
    coins += levelCoins(n, s, firstTry, def.tag);
    stars += s;
    album.add(def.cats.length);
    if (album.complete) {
      lengths.push(n - started + 1);
      if (album.encore) encores++;
      else done.push(PAGES[album.page].id);
      const before = album.page;
      const next = nextPage(done, stars, encores);
      album = new AlbumProgress(next.page, 0, 0, next.encore);
      if (album.page !== before && !next.encore) reached.push(`${PAGES[album.page].id}@${n}`);
      started = n + 1;
    }
  }
  const avg = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  console.log(`\n== ${pl.name} ==`);
  console.log(`  avg coins/level ${((coins - 100) / total).toFixed(1)}; avg cats/level ${(cats / total).toFixed(1)}; stars ${stars}`);
  console.log(`  pages finished ${lengths.length} (avg ${avg.toFixed(1)} levels, min ${Math.min(...lengths)}, max ${Math.max(...lengths)})`);
  console.log(`  pages reached: ${reached.join(", ") || "none"} (stars needed ${PAGE_STARS.join("/")})`);
}
