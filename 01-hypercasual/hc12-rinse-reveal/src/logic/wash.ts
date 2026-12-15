// The wash grid (DESIGN.md §4 rules, Build notes): per cell, the remaining thickness of each grime
// layer (top first), gum, drip streaks, foam and wetness. A spray stamp wears grime away from the top
// down inside the nozzle's footprint: each layer comes off at RATE × max(0, strength − 0.4 × hardness)
// thickness per second (hardness halved where foamed), so a soft Fan can't touch rust until it's
// foamed, and only a Jet (or Turbo) shifts gum. Clean % comes from running counters.
// Grid coordinates: cell (i, j) covers [i, i+1) × [j, j+1), j grows upwards.

import type { LevelDef, NozzleId, SideDef } from "./level.ts";
import { GUM_HARDNESS, HARDNESS, STREAK_HARDNESS, nozzle } from "./level.ts";
import { evalOps } from "./prims.ts";
import { inSticker, objectById } from "./objects.ts";

/** Thickness per second at full effective pressure. */
export const RATE = 5;
/** A cell counts as clean below this much grime. */
export const EPS = 0.04;
/** Seconds foam keeps grime soft. */
export const FOAM_TIME = 15;
/** The last specks rinse away on their own at this clean share. */
export const AUTO_FINISH = 0.98;

/** Seeded 2D value noise (fbm), so grime looks the same for everyone on a level. */
export function noise2(seed: number): (x: number, y: number) => number {
  const hash = (i: number, j: number) => {
    let h = (i * 374761393 + j * 668265263 + seed * 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const vn = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y);
    const fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  return (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 17, y * 2.1 + 5) * 0.3 + vn(x * 4.3 + 3, y * 4.3 + 11) * 0.15;
}

export interface Placement {
  cx: number;
  cy: number;
  scale: number;
}

/** Fit an object's box into a grid: unit space -> cells. */
export function placeObject(id: string, w: number, h: number, size: number): Placement {
  const ops = objectById(id).ops;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const N = 100;
  for (let a = 0; a <= N; a++)
    for (let b = 0; b <= N; b++) {
      const u = -1.2 + (2.4 * a) / N, v = -1.2 + (2.4 * b) / N;
      if (evalOps(ops, u, v) <= 0) {
        x0 = Math.min(x0, u);
        x1 = Math.max(x1, u);
        y0 = Math.min(y0, v);
        y1 = Math.max(y1, v);
      }
    }
  const scale = size * Math.min(w / Math.max(0.1, x1 - x0), h / Math.max(0.1, y1 - y0));
  return { scale, cx: w / 2 - ((x0 + x1) / 2) * scale, cy: h / 2 - ((y0 + y1) / 2) * scale };
}

export interface Drip {
  x: number;
  y: number;
  left: number;
}

export interface SprayResult {
  /** Grime thickness washed off (all layers). */
  removed: number;
  /** Cells that came fully clean. */
  newlyClean: number;
  /** Sparkles uncovered (indices). */
  sparkles: number[];
  /** A sticker was chipped (Jet or Turbo on an uncovered sticker). */
  chipped: boolean;
  /** Grime under the nozzle that this nozzle can't shift (a hint to switch). */
  tooHard: boolean;
  /** Where most was washed, for splashes. */
  at: { x: number; y: number } | null;
  /** Mud or moss washed (for the drip sound). */
  muddy: number;
}

export class WashGrid {
  readonly w: number;
  readonly h: number;
  readonly inside: Uint8Array;
  /** Object cells. */
  readonly total: number;
  /** Grime layers, top first: thickness 0-1 per cell. */
  readonly layers: Float32Array[];
  readonly hardness: number[];
  readonly types: string[];
  readonly gum: Float32Array;
  readonly streak: Float32Array;
  readonly foam: Float32Array;
  readonly wet: Float32Array;
  /** 0 none, 1 sticker, 2 chipped sticker; `stickerOf` gives which one. */
  readonly sticker: Uint8Array;
  readonly stickerOf: Int16Array;
  readonly sparkles: Array<{ x: number; y: number; found: boolean }>;
  readonly placement: Placement;
  readonly drips: Drip[] = [];
  readonly dripsOn: boolean;
  clean = 0;
  chipped = false;
  /** Bumped on every change (the view re-uploads its textures). */
  version = 0;
  private isClean: Uint8Array;
  private dripCharge = 0;
  private rng: () => number;

  constructor(def: LevelDef, side: SideDef = def) {
    this.w = def.grid.w;
    this.h = def.grid.h;
    const N = this.w * this.h;
    this.inside = new Uint8Array(N);
    this.placement = placeObject(def.object, this.w, this.h, def.size);
    const ops = objectById(def.object).ops;
    const pl = this.placement;
    let total = 0;
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const u = (i + 0.5 - pl.cx) / pl.scale, v = (j + 0.5 - pl.cy) / pl.scale;
        if (evalOps(ops, u, v) <= 0) {
          this.inside[j * this.w + i] = 1;
          total++;
        }
      }
    this.total = Math.max(1, total);
    this.layers = side.layers.map(() => new Float32Array(N));
    this.hardness = side.layers.map((l) => HARDNESS[l.type]);
    this.types = side.layers.map((l) => l.type);
    side.layers.forEach((l, li) => {
      const nz = noise2(l.seed);
      const t = 1 - l.cover;
      const arr = this.layers[li];
      for (let k = 0; k < N; k++) {
        if (!this.inside[k]) continue;
        const x = (k % this.w) / 18, y = Math.floor(k / this.w) / 18;
        const n = nz(x, y);
        const base = l.cover >= 0.999 ? 1 : Math.max(0, Math.min(1, (n - t) / 0.08));
        arr[k] = base * (0.7 + 0.3 * nz(x * 3 + 40, y * 3 + 40));
        if (arr[k] < EPS) arr[k] = 0;
      }
    });
    this.gum = new Float32Array(N);
    for (const [gx, gy, gr] of side.gum) this.disc(gx, gy, gr, (k, d) => (this.gum[k] = Math.max(this.gum[k], 1 - 0.3 * d)));
    this.streak = new Float32Array(N);
    this.foam = new Float32Array(N);
    this.wet = new Float32Array(N);
    this.sticker = new Uint8Array(N);
    this.stickerOf = new Int16Array(N).fill(-1);
    side.stickers.forEach((st, si) => {
      for (let j = Math.floor(st.y - st.s); j <= st.y + st.s; j++)
        for (let i = Math.floor(st.x - st.s); i <= st.x + st.s; i++) {
          if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
          const k = j * this.w + i;
          if (this.inside[k] && inSticker(st.kind, (i + 0.5 - st.x) / st.s, (j + 0.5 - st.y) / st.s)) {
            this.sticker[k] = 1;
            this.stickerOf[k] = si;
          }
        }
    });
    this.sparkles = side.sparkles.map(([x, y]) => ({ x, y, found: false }));
    this.dripsOn = def.drips;
    this.isClean = new Uint8Array(N);
    for (let k = 0; k < N; k++) if (this.inside[k] && this.dirt(k) <= EPS) (this.isClean[k] = 1, this.clean++);
    let s = (def.n * 7919 + 13) >>> 0;
    this.rng = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  private disc(x: number, y: number, r: number, fn: (k: number, d: number) => void): void {
    for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++)
      for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
        if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        const k = j * this.w + i;
        const d = Math.hypot(i + 0.5 - x, j + 0.5 - y) / r;
        if (this.inside[k] && d <= 1) fn(k, d);
      }
  }

  /** Total grime left on a cell. */
  dirt(k: number): number {
    let s = this.gum[k] + this.streak[k];
    for (const l of this.layers) s += l[k];
    return s;
  }

  /** Share of the object that's clean (0-1). */
  get cleanShare(): number {
    return this.clean / this.total;
  }

  /** Effective washing rate of one layer for a strength (0 = can't shift it). */
  static rate(strength: number, hardness: number, foamed: boolean): number {
    return RATE * Math.max(0, strength - 0.4 * (foamed ? hardness / 2 : hardness));
  }

  /**
   * Spray along a segment (cells) for dt seconds. `turbo` triples the strength. The Soap nozzle
   * only foams (no washing).
   */
  spray(x0: number, y0: number, x1: number, y1: number, id: NozzleId, dt: number, turbo: boolean): SprayResult {
    const nz = nozzle(id);
    const res: SprayResult = { removed: 0, newlyClean: 0, sparkles: [], chipped: false, tooHard: false, at: null, muddy: 0 };
    const r = nz.radius;
    const s = nz.strength * (turbo ? 3 : 1);
    const hard = id === "jet" || turbo;
    const ex = x1 - x0, ey = y1 - y0;
    const len2 = ex * ex + ey * ey || 1;
    const i0 = Math.max(0, Math.floor(Math.min(x0, x1) - r)), i1 = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + r));
    const j0 = Math.max(0, Math.floor(Math.min(y0, y1) - r)), j1 = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + r));
    // A moving nozzle spreads its time over the cells it passes: each cell gets the share of dt it
    // was under the spray (the swept length over the stroke's length plus the footprint).
    const sweep = Math.hypot(ex, ey);
    const share = (2 * r) / (2 * r + sweep);
    const t0 = dt * share;
    let sx = 0, sy = 0, sw = 0;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.w + i;
        if (!this.inside[k]) continue;
        const wx = i + 0.5 - x0, wy = j + 0.5 - y0;
        const hh = Math.max(0, Math.min(1, (wx * ex + wy * ey) / len2));
        if ((wx - ex * hh) ** 2 + (wy - ey * hh) ** 2 > r * r) continue;
        this.wet[k] = 1;
        if (id === "soap") {
          if (this.dirt(k) > EPS) this.foam[k] = FOAM_TIME;
          continue;
        }
        const foamed = this.foam[k] > 0;
        let t = t0;
        let removed = 0;
        // Gum and streaks sit on top, then the layers from the top down.
        const peel = (arr: Float32Array, h: number): boolean => {
          if (arr[k] <= 0) return true;
          const rt = WashGrid.rate(s, h, foamed);
          if (rt <= 0) {
            res.tooHard = true;
            return false;
          }
          const need = arr[k] / rt;
          if (need <= t) {
            removed += arr[k];
            arr[k] = 0;
            t -= need;
            return true;
          }
          removed += rt * t;
          arr[k] -= rt * t;
          t = 0;
          return false;
        };
        let ok = peel(this.gum, GUM_HARDNESS) && peel(this.streak, STREAK_HARDNESS);
        for (let li = 0; ok && li < this.layers.length; li++) {
          const before = this.layers[li][k];
          ok = peel(this.layers[li], this.hardness[li]);
          if (this.types[li] === "mud" || this.types[li] === "moss") res.muddy += before - this.layers[li][k];
        }
        if (removed > 0) {
          res.removed += removed;
          sx += (i + 0.5) * removed;
          sy += (j + 0.5) * removed;
          sw += removed;
        }
        if (!this.isClean[k] && this.dirt(k) <= EPS) {
          this.gum[k] = this.streak[k] = 0;
          for (const l of this.layers) l[k] = 0;
          this.isClean[k] = 1;
          this.clean++;
          res.newlyClean++;
        }
        if (hard && this.isClean[k] && this.sticker[k] === 1) {
          const si = this.stickerOf[k];
          for (let q = 0; q < this.sticker.length; q++) if (this.stickerOf[q] === si) this.sticker[q] = 2;
          res.chipped = true;
          this.chipped = true;
        }
      }
    for (let si = 0; si < this.sparkles.length; si++) {
      const sp = this.sparkles[si];
      if (sp.found) continue;
      const k = Math.floor(sp.y) * this.w + Math.floor(sp.x);
      if (this.isClean[k]) {
        sp.found = true;
        res.sparkles.push(si);
      }
    }
    if (sw > 0) res.at = { x: sx / sw, y: sy / sw };
    if (this.dripsOn && res.muddy > 0 && res.at) {
      this.dripCharge += res.muddy;
      if (this.dripCharge > 6 && this.drips.length < 14) {
        this.dripCharge = 0;
        this.drips.push({ x: res.at.x + (this.rng() - 0.5) * r, y: res.at.y - r * 0.6, left: 24 + this.rng() * 18 });
      }
    }
    this.version++;
    return res;
  }

  /** Time passes: foam and wetness fade, drips run down and streak clean soap below. */
  update(dt: number): boolean {
    let changed = false;
    for (let k = 0; k < this.foam.length; k++) {
      if (this.foam[k] > 0) {
        this.foam[k] = Math.max(0, this.foam[k] - dt);
        changed = true;
      }
      if (this.wet[k] > 0) {
        this.wet[k] = Math.max(0, this.wet[k] - dt * 0.45);
        changed = true;
      }
    }
    for (let d = this.drips.length - 1; d >= 0; d--) {
      const dr = this.drips[d];
      const step = Math.min(dr.left, 30 * dt);
      const yb = dr.y;
      dr.y -= step;
      dr.left -= step;
      for (let y = Math.floor(yb); y >= Math.floor(dr.y); y--) {
        const i = Math.floor(dr.x);
        if (i < 0 || y < 0 || i >= this.w || y >= this.h) continue;
        const k = y * this.w + i;
        if (!this.inside[k]) continue;
        if (this.streak[k] < 0.45) {
          this.streak[k] = Math.min(0.45, this.streak[k] + 0.3);
          if (this.isClean[k] && this.dirt(k) > EPS) {
            this.isClean[k] = 0;
            this.clean--;
          }
          changed = true;
        }
      }
      if (dr.left <= 0 || dr.y < 0) this.drips.splice(d, 1);
    }
    if (changed) this.version++;
    return changed;
  }

  /** The last specks rinse away (the auto-finish, and the polish at the end). */
  finishAll(): void {
    for (let k = 0; k < this.inside.length; k++) {
      if (!this.inside[k]) continue;
      this.gum[k] = this.streak[k] = this.foam[k] = 0;
      for (const l of this.layers) l[k] = 0;
      this.wet[k] = 1;
      if (!this.isClean[k]) (this.isClean[k] = 1, this.clean++);
    }
    for (const sp of this.sparkles) sp.found = true;
    this.drips.length = 0;
    this.version++;
  }

  /** Rain Shower: all dust, mud and streaks wash off everywhere. */
  shower(): number {
    let n = 0;
    for (let k = 0; k < this.inside.length; k++) {
      if (!this.inside[k]) continue;
      this.streak[k] = 0;
      this.layers.forEach((l, li) => {
        if (this.types[li] === "dust" || this.types[li] === "mud") l[k] = 0;
      });
      this.wet[k] = 1;
      if (!this.isClean[k] && this.dirt(k) <= EPS) (this.isClean[k] = 1, this.clean++, n++);
    }
    this.version++;
    return n;
  }

  /** Squeegee: one band across the object (cells y0..y1) wiped clean of everything. */
  squeegee(yc: number, half: number): number {
    let n = 0;
    for (let j = Math.max(0, Math.floor(yc - half)); j <= Math.min(this.h - 1, Math.ceil(yc + half)); j++)
      for (let i = 0; i < this.w; i++) {
        const k = j * this.w + i;
        if (!this.inside[k]) continue;
        this.gum[k] = this.streak[k] = 0;
        for (const l of this.layers) l[k] = 0;
        this.wet[k] = 1;
        if (!this.isClean[k]) (this.isClean[k] = 1, this.clean++, n++);
      }
    for (const sp of this.sparkles) if (!sp.found && this.isClean[Math.floor(sp.y) * this.w + Math.floor(sp.x)]) sp.found = true;
    this.version++;
    return n;
  }

  /** Cells still dirty (for the pulse near the end). */
  isDirty(k: number): boolean {
    return this.inside[k] === 1 && !this.isClean[k];
  }
}
