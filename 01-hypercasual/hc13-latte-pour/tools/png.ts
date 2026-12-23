// A tiny PNG writer for the tools (RGB, no dependencies), plus a latte drawing of a foam field.

import { deflateSync, crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";
import { GRID, layerLine } from "../src/logic/foam.ts";

export class Image {
  readonly data: Uint8Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number, bg: [number, number, number] = [40, 30, 26]) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) this.data.set(bg, i * 3);
  }
  set(x: number, y: number, c: [number, number, number]): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data.set(c, (y * this.w + x) * 3);
  }
  save(path: string): void {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 3 + 1)] = 0;
      Buffer.from(this.data.buffer, y * this.w * 3, this.w * 3).copy(raw, y * (this.w * 3 + 1) + 1);
    }
    const chunk = (type: string, body: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(body.length);
      const tb = Buffer.concat([Buffer.from(type, "ascii"), body]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(tb) >>> 0);
      return Buffer.concat([len, tb, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
  }
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Draw a GRID field as a cup (crema + foam) at (ox, oy), `scale` pixels per cell. Grid y up. */
export function drawCup(img: Image, field: Float32Array, R: number, ox: number, oy: number, scale = 2, tint?: Float32Array, parity?: Float32Array): void {
  const size = GRID * scale;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const gx = px / scale, gy = GRID - py / scale;
      const dx = gx - GRID / 2, dy = gy - GRID / 2;
      const r = Math.hypot(dx, dy);
      if (r > R + 3) continue;
      if (r > R) {
        img.set(ox + px, oy + py, [235, 232, 226]);
        continue;
      }
      const i = Math.min(GRID - 2, Math.floor(gx)), j = Math.min(GRID - 2, Math.floor(gy));
      const fx = gx - i, fy = gy - j;
      const at = (f: Float32Array) => f[j * GRID + i] * (1 - fx) * (1 - fy) + f[j * GRID + i + 1] * fx * (1 - fy) + f[(j + 1) * GRID + i] * (1 - fx) * fy + f[(j + 1) * GRID + i + 1] * fx * fy;
      const v = smooth(0.4, 0.6, at(field)) * (parity ? 1 - 0.75 * layerLine(at(parity)) : 1);
      const tv = tint ? Math.min(1, at(tint) / Math.max(0.01, at(field))) : 0;
      const crema: [number, number, number] = [150 - r * 0.5, 92 - r * 0.4, 48 - r * 0.2];
      const milk: [number, number, number] = [255 - tv * 100, 250 - tv * 50, 240 - tv * 140];
      img.set(ox + px, oy + py, [0, 1, 2].map((c) => Math.round(crema[c] + (milk[c] - crema[c]) * v)) as [number, number, number]);
    }
}
