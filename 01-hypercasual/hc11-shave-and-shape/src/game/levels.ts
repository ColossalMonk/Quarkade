// Level source: the hand-made tutorial (1-20), then the generator in a Web Worker. Levels are
// deterministic (seeded by level number, the shelf soap asked for and the generator version), so no
// level packs are shipped. The next level is generated while the current one is played.

import type { LevelDef } from "../logic/level.ts";
import { tutorialLevel } from "../logic/generator.ts";

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (msg: { ok: boolean; result?: unknown; error?: string }) => void>();
function ask<T>(type: "generate" | "daily", payload: unknown): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("../logic/worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const fn = waiting.get(e.data.id);
      if (fn) {
        waiting.delete(e.data.id);
        fn(e.data);
      }
    };
  }
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, (msg) => (msg.ok ? resolve(msg.result as T) : reject(new Error(msg.error))));
    worker!.postMessage({ id, type, payload });
  });
}

const copy = (d: LevelDef): LevelDef => JSON.parse(JSON.stringify(d)) as LevelDef;

const dailyCache = new Map<string, Promise<LevelDef>>();
export function getDaily(day: string): Promise<LevelDef> {
  let p = dailyCache.get(day);
  if (!p) {
    p = ask<LevelDef>("daily", day);
    dailyCache.set(day, p);
  }
  return p.then(copy);
}

const levelCache = new Map<string, Promise<LevelDef>>();
function fetchLevel(n: number, shape?: string): Promise<LevelDef> {
  const key = `${n}|${shape ?? ""}`;
  let p = levelCache.get(key);
  if (!p) {
    p = ask<LevelDef>("generate", { n, shape });
    levelCache.set(key, p);
  }
  return p;
}

/** Level n; `shape` is the shelf soap wanted (normal levels only). `nextShape` warms up level n+1. */
export async function getLevel(n: number, shape?: string, nextShape?: string): Promise<LevelDef> {
  const tut = tutorialLevel(n);
  if (tut) return tut;
  const p = fetchLevel(n, shape);
  void p.then(() => fetchLevel(n + 1, nextShape));
  return copy(await p);
}
