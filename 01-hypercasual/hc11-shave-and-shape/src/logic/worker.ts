// Web Worker: generated levels and the Daily Bar (a few hundred ms each, kept off the main thread).

import { generateDaily, generateLevel } from "./generator.ts";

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
      const p = payload as { n: number; shape?: string };
      post({ id, ok: true, result: generateLevel(p.n, { shape: p.shape }).def });
    } else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string).def });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
