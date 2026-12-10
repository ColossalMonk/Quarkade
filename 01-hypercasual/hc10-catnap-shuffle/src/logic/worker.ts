// Web Worker: the Whisker Hint (solving from the current room), levels past the packs, and Daily Naps
// past the shipped daily pack.

import type { Board } from "./rules.ts";
import { nextMove } from "./solver.ts";
import { generateLevel, generateDaily } from "./generator.ts";

interface Req {
  id: number;
  type: "hint" | "generate" | "daily";
  payload: unknown;
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, type, payload } = e.data;
  const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg);
  try {
    if (type === "hint") post({ id, ok: true, result: nextMove((payload as { board: Board }).board) });
    else if (type === "generate") post({ id, ok: true, result: generateLevel(payload as number, { candidates: 1 }).def });
    else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string, { candidates: 1 }).def });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
