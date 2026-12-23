// Web Worker: every level (pouring the card and the shaky checks take 0.1-1 s) and the Daily Pour,
// kept off the main thread.

import { generateDaily, generateLevel, tutorialLevel } from "./generator.ts";

interface Req {
  id: number;
  type: "generate" | "daily";
  payload: unknown;
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, type, payload } = e.data;
  const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg);
  try {
    if (type === "generate") {
      const p = payload as { n: number; cafe?: number; regular?: number };
      post({ id, ok: true, result: tutorialLevel(p.n) ?? generateLevel(p.n, { cafe: p.cafe, regular: p.regular }).def });
    } else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string).def });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
