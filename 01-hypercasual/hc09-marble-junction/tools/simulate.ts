// Coins and machine pacing over the real levels for 3 player types: node tools/simulate.ts <levels>
// Uses the tutorial and the generator (the same levels the game plays).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/sim.ts";
import { generateLevel } from "../src/logic/generator.ts";
import { MachineProgress, nextMachine } from "../src/game/machine.ts";
import { MACHINES, MACHINE_STARS } from "../src/data/machines.ts";
import { levelCoins, starsFor } from "../src/data/economy.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tutorial = JSON.parse(readFileSync(join(root, "src", "data", "levels-tutorial.json"), "utf8")) as LevelDef[];
const level = (n: number): LevelDef => (n <= tutorial.length ? tutorial[n - 1] : generateLevel(n, { candidates: 2 }).def);

const total = Number(process.argv[2] ?? 300);
const players = [
  { name: "sharp (no hearts lost)", lost: () => 0, restartEvery: 0 },
  { name: "casual (a heart now and then)", lost: (n: number) => (n % 3 === 0 ? 1 : 0), restartEvery: 0 },
  { name: "struggling (hearts lost, restarts)", lost: (n: number) => 1 + (n % 2), restartEvery: 4 },
];
const defs: LevelDef[] = [];
for (let n = 1; n <= total; n++) defs.push(level(n));

for (const pl of players) {
  let coins = 100;
  let stars = 0;
  let mp = new MachineProgress(0);
  const done: string[] = [];
  let encores = 0;
  let started = 1;
  const lengths: number[] = [];
  const reached: string[] = [];
  let marbles = 0;
  for (let n = 1; n <= total; n++) {
    const def = defs[n - 1];
    marbles += def.marbles.length;
    const s = starsFor(pl.lost(n), false, false);
    const firstTry = !(pl.restartEvery && n % pl.restartEvery === 0);
    coins += levelCoins(n, s, firstTry, def.tag, pl.lost(n) ? 6 : def.marbles.length);
    stars += s;
    mp.add(def.marbles.length - pl.lost(n));
    if (mp.complete) {
      lengths.push(n - started + 1);
      if (mp.encore) encores++;
      else done.push(MACHINES[mp.machine].id);
      const before = mp.machine;
      const next = nextMachine(done, stars, encores);
      mp = new MachineProgress(next.machine, 0, 0, next.encore);
      if (mp.machine !== before && !next.encore) reached.push(`${MACHINES[mp.machine].id}@${n}`);
      started = n + 1;
    }
  }
  const avg = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  console.log(`\n== ${pl.name} ==`);
  console.log(`  avg coins/level ${((coins - 100) / total).toFixed(1)}; avg marbles/level ${(marbles / total).toFixed(1)}; stars ${stars}`);
  console.log(`  machines finished ${lengths.length} (avg ${avg.toFixed(1)} levels, min ${Math.min(...lengths)}, max ${Math.max(...lengths)})`);
  console.log(`  machines reached: ${reached.join(", ") || "none"} (stars needed ${MACHINE_STARS.join("/")})`);
}
