// Level source: the Web Worker makes every level (the hand-made tutorial 1-20 and generated ones).
// Levels are deterministic (seeded by level number, the gallery object asked for and the generator
// version), so no level packs are shipped. The next level is generated while the current one is played.

import type { LevelDef } from "../logic/level.ts";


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
function fetchLevel(n: number, object?: string): Promise<LevelDef> {
  const key = `${n}|${object ?? ""}`;
  let p = levelCache.get(key);
  if (!p) {
    p = ask<LevelDef>("generate", { n, object });
    levelCache.set(key, p);
  }
  return p;
}

/** Level n; `object` is the gallery object wanted (normal levels only). `nextObject` warms up level n+1. */
export async function getLevel(n: number, object?: string, nextObject?: string): Promise<LevelDef> {
  const p = fetchLevel(n, object);
  void p.then(() => fetchLevel(n + 1, nextObject));
  return copy(await p);
}
