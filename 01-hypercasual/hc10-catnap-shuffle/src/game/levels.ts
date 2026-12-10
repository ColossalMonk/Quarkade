// Level source: tutorial JSON (1-20) -> shipped packs (21+) -> worker generator (past the packs).

import type { Board, LevelDef } from "../logic/rules.ts";
import { fromRow } from "./levels-row.ts";
import type { PackRow } from "./levels-row.ts";

interface PackFile {
  v: string;
  from: number;
  to: number;
  levels: PackRow[];
}
import { FIRST_PACK_LEVEL, PACK_SIZE, SHIPPED_PACKS, packIndexFor } from "../logic/packs.ts";
import tutorial from "../data/levels-tutorial.json";

const packCache = new Map<number, Promise<PackFile>>();
function loadPack(i: number): Promise<PackFile> {
  let p = packCache.get(i);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}packs/pack-${i}.json`).then((r) => {
      if (!r.ok) throw new Error(`pack ${i}: HTTP ${r.status}`);
      return r.json() as Promise<PackFile>;
    });
    packCache.set(i, p);
    p.catch(() => packCache.delete(i));
  }
  return p;
}

/** Two workers: one answers Whisker Hints at once, the other builds levels (which can take seconds). */
const workers: Record<"hint" | "gen", Worker | null> = { hint: null, gen: null };
let nextId = 1;
const waiting = new Map<number, (msg: { ok: boolean; result?: unknown; error?: string }) => void>();
function ask<T>(type: "hint" | "generate" | "daily", payload: unknown): Promise<T> {
  const which = type === "hint" ? "hint" : "gen";
  let worker = workers[which];
  if (!worker) {
    worker = new Worker(new URL("../logic/worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const fn = waiting.get(e.data.id);
      if (fn) {
        waiting.delete(e.data.id);
        fn(e.data);
      }
    };
    workers[which] = worker;
  }
  const id = nextId++;
  const w = worker;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, (msg) => (msg.ok ? resolve(msg.result as T) : reject(new Error(msg.error))));
    w.postMessage({ id, type, payload });
  });
}

/** Levels past the packs, built in the worker; the next one is started while this one is played. */
const genCache = new Map<number, Promise<LevelDef>>();
function generated(n: number): Promise<LevelDef> {
  let p = genCache.get(n);
  if (!p) {
    p = ask<LevelDef>("generate", n);
    genCache.set(n, p);
    p.catch(() => genCache.delete(n));
  }
  for (const k of genCache.keys()) if (k < n - 1) genCache.delete(k);
  return p;
}

/** The next slide from here that wakes no cat, or null if there is none. */
export function hintInWorker(board: Board): Promise<[number, number] | null> {
  return ask("hint", { board });
}

const copy = (d: LevelDef): LevelDef => JSON.parse(JSON.stringify(d)) as LevelDef;

const dailyCache = new Map<string, Promise<LevelDef>>();
/** The Daily Nap: from the shipped daily pack when it has the day, else generated in the worker. */
export function getDaily(day: string): Promise<LevelDef> {
  let p = dailyCache.get(day);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}packs/daily.json`)
      .then((r) => (r.ok ? (r.json() as Promise<{ days: Record<string, PackRow> }>) : null))
      .then((pack) => (pack?.days[day] ? fromRow(0, pack.days[day]) : ask<LevelDef>("daily", day)))
      .catch(() => ask<LevelDef>("daily", day));
    dailyCache.set(day, p);
  }
  return p.then(copy);
}

export async function getLevel(n: number): Promise<LevelDef> {
  const tut = (tutorial as unknown as LevelDef[])[n - 1];
  if (n < FIRST_PACK_LEVEL && tut) return { ...copy(tut), n };
  const pi = packIndexFor(n);
  const forceGen = import.meta.env.DEV && new URLSearchParams(location.search).has("gen");
  if (n >= FIRST_PACK_LEVEL && pi < SHIPPED_PACKS && !forceGen) {
    try {
      const pack = await loadPack(pi);
      if (n - pack.from > PACK_SIZE - 20 && pi + 1 < SHIPPED_PACKS) void loadPack(pi + 1).catch(() => {});
      return fromRow(n, pack.levels[n - pack.from]);
    } catch (err) {
      console.warn("[catnap-shuffle] pack missing, generating instead", err);
    }
  }
  const level = await generated(n);
  void generated(n + 1).catch(() => {});
  return copy(level);
}
