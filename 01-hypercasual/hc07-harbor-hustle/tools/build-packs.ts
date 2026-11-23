// Builds Harbor Hustle's levels.
//   node tools/build-packs.ts tutorial      -> src/data/levels-tutorial.json (levels 1-20)
//   node tools/build-packs.ts packs 1 <i>   -> public/packs/pack-<i>.json (500 levels from 21 + 500·i)
// Every level's stored cast-off plan is replayed with the real rules before it's written.

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef, PierDef } from "../src/logic/rules.ts";
import { applyMove, isWon, newBoard } from "../src/logic/rules.ts";
import { GENERATOR_VERSION, generateLevel } from "../src/logic/generator.ts";
import { FIRST_PACK_LEVEL, PACK_SIZE } from "../src/logic/packs.ts";
import { toRow } from "../src/game/levels-row.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function playsOut(def: LevelDef): boolean {
  const b = newBoard(def);
  return def.sol.every((m) => applyMove(b, m)) && isWon(b);
}

const pax = (...cs: number[]) => cs.map((c) => ({ c }));
const hand = (n: number, berths: number, piers: PierDef[], queue: Array<{ c: number }>, sol: number[]): LevelDef => ({ n, piers, berths, colors: 2, queue, sol, d: 0, tag: "tutorial" });
const S = (c: number) => ({ c, size: 3 as const });

/** Hand-made opening levels (DESIGN.md §4 Tutorial). */
const HAND: Record<number, () => LevelDef> = {
  // 1: one pier, two ferries: tap the pier.
  1: () => hand(1, 5, [{ f: [S(0), S(1)] }], pax(0, 0, 0, 1, 1, 1), [0, 0]),
  // 2: passengers board their colour; a full ferry sails away.
  2: () => hand(2, 5, [{ f: [S(1), S(0), S(1)] }], pax(1, 1, 1, 0, 0, 0, 1, 1, 1), [0, 0, 0]),
  // 3: two piers: only the ferry at the open end can leave.
  3: () => hand(3, 2, [{ f: [S(1), S(0)] }, { f: [S(0)] }], pax(0, 0, 0, 1, 1, 1, 0, 0, 0), [2, 0, 0]),
};

function buildTutorial(): LevelDef[] {
  const out: LevelDef[] = [];
  for (let n = 1; n <= 20; n++) {
    const def = HAND[n] ? HAND[n]() : generateLevel(n, { candidates: 8 }).def;
    def.n = n;
    def.tag = n === 10 ? "tricky" : "tutorial";
    if (!playsOut(def)) throw new Error(`tutorial level ${n} does not play out`);
    out.push(def);
    console.log(`L${n}: piers ${def.piers.length} ferries ${def.piers.reduce((a, p) => a + p.f.length, 0)} berths ${def.berths} colours ${def.colors} pax ${def.queue.length}`);
  }
  return out;
}

function buildPack(index: number): void {
  const from = FIRST_PACK_LEVEL + index * PACK_SIZE;
  const to = from + PACK_SIZE - 1;
  const t0 = performance.now();
  const levels = [];
  for (let n = from; n <= to; n++) {
    const lvl = generateLevel(n);
    const back: LevelDef = JSON.parse(JSON.stringify(lvl.def));
    if (!playsOut(back)) throw new Error(`level ${n} failed re-check`);
    levels.push(toRow(lvl.def));
    if ((n - from) % 50 === 49) console.log(`pack ${index}: ${n - from + 1}/${PACK_SIZE} (${Math.round((performance.now() - t0) / 1000)}s)`);
  }
  const dir = join(root, "public", "packs");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `pack-${index}.json`);
  writeFileSync(file, JSON.stringify({ v: GENERATOR_VERSION, from, to, levels }));
  console.log(`wrote ${file} (${levels.length} levels, ${Math.round((performance.now() - t0) / 1000)}s)`);
}

const [cmd, count, start] = process.argv.slice(2);
if (cmd === "tutorial") {
  const levels = buildTutorial();
  writeFileSync(join(root, "src", "data", "levels-tutorial.json"), JSON.stringify(levels));
  console.log("wrote src/data/levels-tutorial.json");
} else if (cmd === "packs") {
  const n = Number(count ?? 1);
  const s = Number(start ?? 0);
  for (let i = s; i < s + n; i++) buildPack(i);
} else console.log("usage: node tools/build-packs.ts tutorial | packs <count> <start>");
