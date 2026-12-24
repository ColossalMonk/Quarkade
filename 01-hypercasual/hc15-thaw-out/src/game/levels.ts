// Level source: the Web Worker makes every level (the hand-made tutorial 1-20 and generated ones).
// Levels are deterministic (seeded by level number, the item asked for and the generator version),
// so no level packs are shipped. The next level is generated while the current one is played.

import type { LevelDef } from "../logic/generator.ts";
import type { IceState } from "../logic/ice.ts";


let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (msg: { ok: boolean; result?: unknown; error?: string }) => void>();
function ask<T>(type: "generate" | "daily" | "hint", payload: unknown): Promise<T> {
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

/** Which item: a museum hall and one of its items. */
export interface Order {
  hall: number;
  item: number;
}

const levelCache = new Map<string, Promise<LevelDef>>();
function fetchLevel(n: number, order: Order): Promise<LevelDef> {
  const key = `${n}|${order.hall}|${order.item}`;
  let p = levelCache.get(key);
  if (!p) {
    p = ask<LevelDef>("generate", { n, ...order });
    levelCache.set(key, p);
  }
  return p;
}

/** Level n for this order. `nextOrder` warms up level n+1. */
export async function getLevel(n: number, order: Order, nextOrder?: Order): Promise<LevelDef> {
  const p = fetchLevel(n, order);
  if (nextOrder) void p.then(() => fetchLevel(n + 1, nextOrder));
  return copy(await p);
}

/** X-ray: the best next strike from here (-1 none). */
export function getHint(def: LevelDef, state: IceState): Promise<number> {
  return ask<number>("hint", { def, state });
}
