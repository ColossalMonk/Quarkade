// Builds Untwine's levels.
//   node tools/build-packs.ts tutorial      -> src/data/levels-tutorial.json (levels 1-20)
//   node tools/build-packs.ts packs 1 <i>   -> public/packs/pack-<i>.json (500 levels from 21 + 500·i)
// Every level's stored plan is replayed with the real rules before it's written.

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/rules.ts";
import { applyMove, isWon, moveOf, newBoard, tangles } from "../src/logic/rules.ts";
import { GENERATOR_VERSION, generateLevel } from "../src/logic/generator.ts";
import { FIRST_PACK_LEVEL, PACK_SIZE } from "../src/logic/packs.ts";
import { toRow } from "../src/game/levels-row.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function playsOut(def: LevelDef): boolean {
  const b = newBoard(def);
  return def.sol.every((m) => applyMove(b, m)) && isWon(b);
}

/** Hand-made opening levels (DESIGN.md §4 Tutorial). Points are y·w + x on a 4 × 5 board. */
const HAND: Record<number, () => LevelDef> = {
  // 1: two strings in an X, three empty holes: drag a hook to an empty hole.
  1: () => ({
    n: 1,
    w: 4,
    h: 5,
    holes: [1, 4, 7, 12, 15, 17, 19],
    hooks: [{ at: 4 }, { at: 15 }, { at: 12 }, { at: 7 }],
    strings: [
      { c: 0, k: [0, 1] },
      { c: 1, k: [2, 3] },
    ],
    moves: 3,
    sol: [moveOf(3, 17)],
    d: 0,
    tag: "tutorial",
  }),
};

function buildTutorial(): LevelDef[] {
  const out: LevelDef[] = [];
  for (let n = 1; n <= 20; n++) {
    const def = HAND[n] ? HAND[n]() : generateLevel(n, { candidates: 8 }).def;
    def.n = n;
    def.tag = n === 10 ? "tricky" : "tutorial";
    if (!playsOut(def)) throw new Error(`tutorial level ${n} does not play out`);
    out.push(def);
    if (newBoard(def).lit.some(Boolean) || tangles(newBoard(def)).touches) throw new Error(`tutorial level ${n} starts with a clear or touching string`);
    console.log(`L${n}: ${def.w}x${def.h} strings ${def.strings.length} hooks ${def.hooks.length} holes ${def.holes.length} par ${def.sol.length} moves ${def.moves} D ${def.d}`);
  }
  return out;
}

function buildPack(index: number): void {
  const from = FIRST_PACK_LEVEL + index * PACK_SIZE;
  const to = from + PACK_SIZE - 1;
  const t0 = performance.now();
  const levels = [];
  for (let n = from; n <= to; n++) {
    const lvl = generateLevel(n, { candidates: 4 });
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
