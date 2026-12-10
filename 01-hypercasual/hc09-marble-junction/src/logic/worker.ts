// Web Worker: levels past the tutorial, and the Daily Run.

import { generateLevel, generateDaily } from "./generator.ts";

interface Req {
  id: number;
  type: "generate" | "daily";
  payload: unknown;
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, type, payload } = e.data;
  const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg);
  try {
    if (type === "generate") post({ id, ok: true, result: generateLevel(payload as number).def });
    else if (type === "daily") post({ id, ok: true, result: generateDaily(payload as string).def });
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};
