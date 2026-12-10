// Builds Catnap Shuffle's levels.
//   node tools/build-packs.ts tutorial      -> src/data/levels-tutorial.json (levels 1-20)
//   node tools/build-packs.ts packs 1 <i>   -> public/packs/pack-<i>.json (500 levels from 21 + 500·i)
//   node tools/build-packs.ts daily <from> <days> -> public/packs/daily.json (one room per UTC day)
//   node tools/build-packs.ts parallel <threads> <packs> -> packs 0..packs-1 on worker threads. Each level
//     is saved to .pack-cache/ as it's built (so a stopped run picks up where it left off); the packs are
//     written when every level is there. Levels are seeded by their number, so the result is the same as
//     the one-thread build.
// Every level's stored solution is replayed with the real rules before it's written.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { cpus } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/rules.ts";
import { isWon, newBoard, slide } from "../src/logic/rules.ts";
import { parOf } from "../src/logic/solver.ts";
import { GENERATOR_VERSION, generateDaily, generateLevel } from "../src/logic/generator.ts";
import { FIRST_PACK_LEVEL, PACK_SIZE } from "../src/logic/packs.ts";
import { toRow } from "../src/game/levels-row.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function playsOut(def: LevelDef): boolean {
  const b = newBoard(def);
  if (isWon(b)) return false;
  return def.sol.every(([c, d]) => slide(b, c, d)) && isWon(b) && b.woke < 0;
}

/** Hand-made opening levels (DESIGN.md §4 Tutorial). Rooms are 6 × 6; tiles are y·6 + x. */
const HAND: Record<number, () => LevelDef> = {
  // 1: one cat across the mouse's way: slide it down.
  1: () => ({
    n: 1,
    w: 6,
    h: 6,
    furniture: [],
    cats: [{ x: 3, y: 1, axis: 1, len: 3, b: 0 }],
    mice: [{ cell: 2 * 6 + 1, dir: 1 }],
    par: 1,
    sol: [[0, 2]],
    d: 0,
    tag: "tutorial",
  }),
  // 2: cats slide only along their length: move the lower cat aside first.
  2: () => ({
    n: 2,
    w: 6,
    h: 6,
    furniture: [],
    cats: [
      { x: 2, y: 1, axis: 1, len: 3, b: 1 },
      { x: 1, y: 4, axis: 0, len: 3, b: 2 },
    ],
    mice: [{ cell: 2 * 6 + 0, dir: 1 }],
    par: 2,
    sol: [
      [1, 2],
      [0, 2],
    ],
    d: 0,
    tag: "tutorial",
  }),
};

function buildTutorial(): LevelDef[] {
  const out: LevelDef[] = [];
  for (let n = 1; n <= 20; n++) {
    let def: LevelDef;
    if (HAND[n]) {
      def = HAND[n]();
      const best = parOf(def, 100000).plan;
      if (!best) throw new Error(`hand level ${n} has no solution`);
      def.par = best.length;
      def.sol = best;
    } else def = generateLevel(n, { candidates: 6 }).def;
    def.n = n;
    def.tag = n === 10 ? "tricky" : "tutorial";
    if (!playsOut(def)) throw new Error(`tutorial level ${n} does not play out`);
    out.push(def);
    console.log(`L${n}: ${def.w}x${def.h} cats ${def.cats.length} (kittens ${def.cats.filter((c) => c.kit).length}) furniture ${def.furniture.length} mice ${def.mice.length} par ${def.par} D ${def.d}`);
  }
  return out;
}

function buildPack(index: number): void {
  const from = FIRST_PACK_LEVEL + index * PACK_SIZE;
  const to = from + PACK_SIZE - 1;
  const t0 = performance.now();
  const levels = [];
  for (let n = from; n <= to; n++) {
    const lvl = generateLevel(n, { candidates: 3 });
    const back: LevelDef = JSON.parse(JSON.stringify(lvl.def));
    if (!playsOut(back)) throw new Error(`level ${n} failed re-check`);
    levels.push(toRow(lvl.def));
    if ((n - from) % 25 === 24) console.log(`pack ${index}: ${n - from + 1}/${PACK_SIZE} (${Math.round((performance.now() - t0) / 1000)}s)`);
  }
  const dir = join(root, "public", "packs");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `pack-${index}.json`);
  writeFileSync(file, JSON.stringify({ v: GENERATOR_VERSION, from, to, levels }));
  console.log(`wrote ${file} (${levels.length} levels, ${Math.round((performance.now() - t0) / 1000)}s)`);
}

function buildDaily(fromDay: string, days: number): void {
  const dir = join(root, "public", "packs");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "daily.json");
  const existing = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { days: Record<string, unknown> }).days : {};
  const out: Record<string, unknown> = { ...existing };
  const start = new Date(`${fromDay}T00:00:00Z`).getTime();
  const t0 = performance.now();
  for (let i = 0; i < days; i++) {
    const key = new Date(start + i * 86400000).toISOString().slice(0, 10);
    if (out[key]) continue;
    const g = generateDaily(key, { candidates: 3 });
    if (!playsOut(JSON.parse(JSON.stringify(g.def)))) throw new Error(`daily ${key} failed re-check`);
    out[key] = toRow(g.def);
    if (i % 25 === 24) console.log(`daily: ${i + 1}/${days} (${Math.round((performance.now() - t0) / 1000)}s)`);
  }
  writeFileSync(file, JSON.stringify({ v: GENERATOR_VERSION, days: out }));
  console.log(`wrote ${file} (${Object.keys(out).length} days)`);
}

// ---------------------------------------------------------------- parallel build

const cacheDir = join(root, ".pack-cache");

/** One level, checked, as a pack row. */
function buildRow(n: number): unknown {
  const lvl = generateLevel(n, { candidates: 3 });
  if (!playsOut(JSON.parse(JSON.stringify(lvl.def)))) throw new Error(`level ${n} failed re-check`);
  return toRow(lvl.def);
}

async function buildParallel(threads: number, packs: number): Promise<void> {
  mkdirSync(cacheDir, { recursive: true });
  const last = FIRST_PACK_LEVEL + packs * PACK_SIZE - 1;
  // Hardest (highest) levels first, so no thread is left with a slow level at the end.
  const todo: number[] = [];
  for (let n = last; n >= FIRST_PACK_LEVEL; n--) if (!existsSync(join(cacheDir, `${n}.json`))) todo.push(n);
  const total = todo.length;
  console.log(`parallel: ${total} levels to build on ${threads} threads (${last - FIRST_PACK_LEVEL + 1 - total} already cached)`);
  const t0 = performance.now();
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(threads, total) }, () =>
      new Promise<void>((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url));
        const next = () => {
          const n = todo.shift();
          if (n === undefined) {
            void w.terminate();
            resolve();
          } else w.postMessage(n);
        };
        w.on("message", ({ n, row }: { n: number; row: unknown }) => {
          writeFileSync(join(cacheDir, `${n}.json`), JSON.stringify(row));
          done++;
          if (done % 25 === 0 || done === total) console.log(`parallel: ${done}/${total} (${Math.round((performance.now() - t0) / 1000)}s)`);
          next();
        });
        w.on("error", reject);
        next();
      }),
    ),
  );
  const dir = join(root, "public", "packs");
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < packs; i++) {
    const from = FIRST_PACK_LEVEL + i * PACK_SIZE;
    const to = from + PACK_SIZE - 1;
    const levels = [];
    for (let n = from; n <= to; n++) levels.push(JSON.parse(readFileSync(join(cacheDir, `${n}.json`), "utf8")));
    const file = join(dir, `pack-${i}.json`);
    writeFileSync(file, JSON.stringify({ v: GENERATOR_VERSION, from, to, levels }));
    console.log(`wrote ${file} (${levels.length} levels)`);
  }
  rmSync(cacheDir, { recursive: true, force: true });
  console.log(`parallel: done in ${Math.round((performance.now() - t0) / 1000)}s`);
}

if (!isMainThread) {
  parentPort!.on("message", (n: number) => parentPort!.postMessage({ n, row: buildRow(n) }));
}

const [cmd, a1, a2] = isMainThread ? process.argv.slice(2) : [];
if (cmd === "parallel") {
  await buildParallel(Number(a1 ?? Math.max(1, cpus().length - 1)), Number(a2 ?? 2));
} else if (!isMainThread) {
  // worker thread: waits for levels
} else if (cmd === "tutorial") {
  const levels = buildTutorial();
  writeFileSync(join(root, "src", "data", "levels-tutorial.json"), JSON.stringify(levels));
  console.log("wrote src/data/levels-tutorial.json");
} else if (cmd === "packs") {
  const n = Number(a1 ?? 1);
  const s = Number(a2 ?? 0);
  for (let i = s; i < s + n; i++) buildPack(i);
} else if (cmd === "daily") buildDaily(a1 ?? "2026-12-01", Number(a2 ?? 400));
else console.log("usage: node tools/build-packs.ts tutorial | packs <count> <start> | daily <from YYYY-MM-DD> <days> | parallel <threads> <packs>");
