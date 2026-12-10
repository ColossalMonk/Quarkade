// Level source: tutorial JSON (1-20), then the generator in a Web Worker. Levels generate in a few
// milliseconds and are deterministic (seeded by level number and generator version), so no level
// packs are shipped.

import type { LevelDef } from "../logic/sim.ts";
import tutorial from "../data/levels-tutorial.json";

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

const levelCache = new Map<number, Promise<LevelDef>>();
export async function getLevel(n: number): Promise<LevelDef> {
  const tut = (tutorial as unknown as LevelDef[])[n - 1];
  if (tut) return { ...copy(tut), n };
  let p = levelCache.get(n);
  if (!p) {
    p = ask<LevelDef>("generate", n);
    levelCache.set(n, p);
    // Get the next one ready while this one is played.
    void p.then(() => {
      if (!levelCache.has(n + 1)) levelCache.set(n + 1, ask<LevelDef>("generate", n + 1));
    });
  }
  return copy(await p);
}
