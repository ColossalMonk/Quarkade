// Scoring a cup against its card (DESIGN.md §4 "Match %"): both foam fields are shrunk to SG × SG,
// and compared with a soft overlap (Dice), taking the best over small shifts so a design poured a
// touch off-centre still scores well. Coloured milk is compared on its own channel. The raw overlap
// maps to the match % players see (calibrated with tools/calibrate.ts).

import { GRID, blur121 } from "./foam.ts";
import type { Foam } from "./foam.ts";

/** Score grid size. */
export const SG = 64;
/** Shifts tried (score cells, each way). */
const SHIFT = 2;
/** Raw overlap → match %: below LO is 0%, at HI or more 100%. */
export const MAP = { lo: 0.55, hi: 0.91 };

export interface Field {
  /** All foam (0-1), SG × SG, row 0 at the bottom. */
  foam: number[];
  /** The coloured share (0-1), or empty when there's one milk. */
  tint: number[];
  /** Outlines and lines (how fast the foam changes), softened a little. */
  edge: number[];
}

/** How much the outlines count against the overall foam. */
const EDGE_WEIGHT = 0.6;

const big = new Float32Array(GRID * GRID);
const bigT = new Float32Array(GRID * GRID);

/** A cup's foam as a score field. `rot` turns the cup frame to the screen (drifting cups). */
export function fieldOf(foam: Foam, tinted: boolean, rot = 0): Field {
  foam.raster(big, tinted ? bigT : undefined, rot, 1);
  const shrink = (f: Float32Array) => {
    const out = new Float32Array(SG * SG);
    const k = GRID / SG;
    for (let j = 0; j < SG; j++)
      for (let i = 0; i < SG; i++) {
        let s = 0;
        for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) s += f[(j * k + b) * GRID + i * k + a];
        out[j * SG + i] = sharpen(s / (k * k));
      }
    return out;
  };
  const f = shrink(big);
  const e = new Float32Array(SG * SG);
  for (let j = 1; j < SG - 1; j++)
    for (let i = 1; i < SG - 1; i++) {
      const k = j * SG + i;
      e[k] = Math.min(1, Math.hypot(f[k + 1] - f[k - 1], f[k + SG] - f[k - SG]));
    }
  blur121(e, SG, 1);
  const r3 = (a: Float32Array) => Array.from(a, (v) => Math.round(v * 1000) / 1000);
  return { foam: r3(f), tint: tinted ? r3(shrink(bigT)) : [], edge: r3(e) };
}

function sharpen(v: number): number {
  const t = Math.max(0, Math.min(1, (v - 0.3) / 0.4));
  return t * t * (3 - 2 * t);
}

/** Sizes tried for the card (a hand-timed bloom is never exactly the card's size). */
const SCALES = [0.9, 1, 1.1];

/** A field resampled about the centre by `k` (k > 1 grows the design). */
function scaled(f: Field, k: number): Field {
  if (k === 1) return f;
  const res = (src: number[]) => {
    if (!src.length) return src;
    const out = new Array<number>(SG * SG);
    const c = SG / 2;
    for (let j = 0; j < SG; j++)
      for (let i = 0; i < SG; i++) {
        const x = c + (i + 0.5 - c) / k - 0.5, y = c + (j + 0.5 - c) / k - 0.5;
        const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        const at = (a: number, b: number) => (a < 0 || b < 0 || a >= SG || b >= SG ? 0 : src[b * SG + a]);
        out[j * SG + i] = at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
      }
    return out;
  };
  return { foam: res(f.foam), tint: res(f.tint), edge: res(f.edge) };
}

/** Raw overlap of two fields (0-1), best over small shifts and sizes; `loose` widens the shifts (Rich Foam). */
export function overlap(a: Field, b: Field, loose = false): number {
  let best = 0;
  for (const k of SCALES) best = Math.max(best, overlapAt(a, scaled(b, k), loose));
  return best;
}

function overlapAt(a: Field, b: Field, loose: boolean): number {
  const sh = loose ? SHIFT + 2 : SHIFT;
  const tinted = a.tint.length > 0 && b.tint.length > 0;
  let best = 0;
  for (let dy = -sh; dy <= sh; dy++)
    for (let dx = -sh; dx <= sh; dx++) {
      let inter = 0, sum = 0, ei = 0, es = 0;
      for (let j = 0; j < SG; j++) {
        const jj = j + dy;
        for (let i = 0; i < SG; i++) {
          const ii = i + dx;
          const k = j * SG + i;
          const inside = ii >= 0 && jj >= 0 && ii < SG && jj < SG;
          const kb = jj * SG + ii;
          if (tinted) {
            const pa = a.foam[k] - a.tint[k], ta = a.tint[k];
            const pb = inside ? b.foam[kb] - b.tint[kb] : 0, tb = inside ? b.tint[kb] : 0;
            inter += Math.min(pa, pb) + Math.min(ta, tb);
            sum += pa + pb + ta + tb;
          } else {
            const fa = a.foam[k], fb = inside ? b.foam[kb] : 0;
            inter += Math.min(fa, fb);
            sum += fa + fb;
          }
          const ea = a.edge[k], eb = inside ? b.edge[kb] : 0;
          ei += Math.min(ea, eb);
          es += ea + eb;
        }
      }
      const dice = (1 - EDGE_WEIGHT) * (sum > 0 ? (2 * inter) / sum : 0) + EDGE_WEIGHT * (es > 0 ? (2 * ei) / es : 0);
      if (dice > best) best = dice;
    }
  return best;
}

/** The match % a player sees (0-100). */
export function matchPct(raw: number): number {
  return Math.round(100 * Math.max(0, Math.min(1, (raw - MAP.lo) / (MAP.hi - MAP.lo))));
}

/** Score a cup against its card: match %. */
export function scoreCup(foam: Foam, target: Field, opts: { rot?: number; loose?: boolean; spills?: number } = {}): number {
  const f = fieldOf(foam, target.tint.length > 0, opts.rot ?? 0);
  const m = matchPct(overlap(f, target, opts.loose));
  return Math.max(0, m - 3 * (opts.spills ?? 0));
}
