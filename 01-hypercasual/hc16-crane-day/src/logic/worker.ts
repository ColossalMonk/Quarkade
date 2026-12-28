// Web Worker: levels and the Daily Lift, off the main thread.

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
      const p = payload as { n: number; district?: number; building?: number };
      post({ id, ok: true, result: generateLevel(p.n, { district: p.district, building: p.building }) });
    } else post({ id, ok: true, result: generateDaily(payload as string) });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
