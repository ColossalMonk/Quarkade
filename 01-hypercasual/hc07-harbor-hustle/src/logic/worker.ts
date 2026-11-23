// Web Worker: the Compass and Hint (solving from the current harbour), levels past the packs, and the
// Daily Regatta.

import type { Board, Move } from "./rules.ts";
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
    if (type === "hint") {
      const { board, prefer } = payload as { board: Board; prefer: Move[] };
      post({ id, ok: true, result: nextMove(board, prefer) });
    } else if (type === "generate") post({ id, ok: true, result: generateLevel(payload as number, { candidates: 3 }).def });
    else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string, { candidates: 4 }).def });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
