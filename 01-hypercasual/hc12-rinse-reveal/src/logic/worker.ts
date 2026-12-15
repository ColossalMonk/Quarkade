// Web Worker: every level (the tutorial too: sizing a tank runs the washing bot, 50-400 ms) and the
// Daily Wash, kept off the main thread.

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
      const p = payload as { n: number; object?: string };
      post({ id, ok: true, result: tutorialLevel(p.n) ?? generateLevel(p.n, { object: p.object }).def });
    } else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string).def });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
