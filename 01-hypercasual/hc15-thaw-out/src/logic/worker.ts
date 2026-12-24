// Web Worker: levels, the Daily Dig and X-ray's next-strike search, off the main thread.

import { generateDaily, generateLevel, iceOf } from "./generator.ts";
import type { LevelDef } from "./generator.ts";
import { bestStrike } from "./ice.ts";
import type { IceState } from "./ice.ts";

interface Req {
  id: number;
  type: "generate" | "daily" | "hint";
  payload: unknown;
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, type, payload } = e.data;
  const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg);
  try {
    if (type === "generate") {
      const p = payload as { n: number; hall?: number; item?: number };
      post({ id, ok: true, result: generateLevel(p.n, { hall: p.hall, item: p.item }) });
    } else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string) });
    else {
      const p = payload as { def: LevelDef; state: IceState };
      const ice = iceOf(p.def);
      ice.state = p.state;
      post({ id, ok: true, result: bestStrike(ice) });
    }
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
