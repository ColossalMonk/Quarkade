// The carving grid (DESIGN.md §4 rules, Build notes): the soap bar is a byte grid of cells. The blade
// stamps capsules between pointer samples; cells inside the target's safe band can be shaved (a nick),
// deeper ones chip and crack the bar. After every stamp, pieces no longer joined to the shape drop off.
// Grid coordinates: cell (i, j) covers [i, i+1) x [j, j+1), j grows upwards (as in the world).

import type { LevelDef } from "./level.ts";
import { evalOps, resolveShape } from "./shapes.ts";
import type { Op } from "./shapes.ts";

export const EMPTY = 0;
export const SOAP = 1;
export const PUMICE = 2;
export const CHARM = 3;

export interface Charm {
  kind: number;
  x: number;
  y: number;
  r: number;
  cells: number[];
  chipped: boolean;
  freed: boolean;
}

export interface Chunk {
  cells: number[];
  /** Target cells lost with this chunk (a crack cut the shape apart). */
  lost: number;
  charms: number[];
}

export interface StampResult {
  removed: number;
  /** Cells shaved inside the safe band. */
  nick: number;
  /** The blade cut past the band: a chip and a crack (once per stroke). */
  crack: boolean;
  /** Centre of the chip, for the crack line. */
  chipAt: { x: number; y: number } | null;
  pumice: boolean;
  charm: boolean;
  chunks: Chunk[];
}

export interface Snapshot {
  cells: Uint8Array;
  leftover: number;
  lost: number;
  charms: Array<{ chipped: boolean; freed: boolean }>;
}

const INF = 1e20;
/** How much a cut-away shape cell costs against the shape's area. */
export const LOST_WEIGHT = 2.5;
/** Soap this close outside the line counts as shaved (the finishing polish takes it). */
export const OUTER_TOL = 1.5;

/** Exact squared Euclidean distance transform (Felzenszwalb & Huttenlocher) of a 2D grid. */
function edt(w: number, h: number, feature: (c: number) => boolean): Float32Array {
  const out = new Float32Array(w * h);
  for (let c = 0; c < w * h; c++) out[c] = feature(c) ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const pass = (len: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = out[y * w + x];
    pass(h);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}

/** Where a shape sits in the grid: unit space -> cell space. */
export interface Placement {
  cx: number;
  cy: number;
  scale: number;
  rot: number;
  flip: boolean;
}

/** Empty cells round every bar (enough for the biggest blade), so grids of one level line up. */
export const PAD = 10;

export function placeShape(ops: Op[], def: Pick<LevelDef, "bar" | "fill" | "rot" | "flip" | "offset" | "box">, pad: number): Placement {
  // Bounding box of the shape after rotation and flip, sampled in unit space.
  const c = Math.cos(def.rot), s = Math.sin(def.rot);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const N = 110;
  for (let a = 0; a <= N; a++)
    for (let b = 0; b <= N; b++) {
      const u = -1.3 + (2.6 * a) / N, v = -1.3 + (2.6 * b) / N;
      // (u, v) is the placed position; map back into shape space.
      let px = c * u + s * v, py = -s * u + c * v;
      if (def.flip) px = -px;
      if (evalOps(ops, px, py) <= 0) {
        x0 = Math.min(x0, u);
        x1 = Math.max(x1, u);
        y0 = Math.min(y0, v);
        y1 = Math.max(y1, v);
      }
    }
  const bw = Math.max(0.1, x1 - x0), bh = Math.max(0.1, y1 - y0);
  const [bx0, by0, bx1, by1] = def.box ?? [0, 0, def.bar.w, def.bar.h];
  const scale = def.fill * Math.min((bx1 - bx0) / bw, (by1 - by0) / bh);
  const [ox, oy] = def.offset ?? [0, 0];
  return { scale, rot: def.rot, flip: def.flip, cx: pad + (bx0 + bx1) / 2 - ((x0 + x1) / 2) * scale + ox, cy: pad + (by0 + by1) / 2 - ((y0 + y1) / 2) * scale + oy };
}

export class Grid {
  readonly w: number;
  readonly h: number;
  /** Empty cells around the bar, so the blade can reach every edge. */
  readonly pad: number;
  readonly cells: Uint8Array;
  readonly target: Uint8Array;
  /** Target cells within the safe band of the outline. */
  readonly band: Uint8Array;
  /** Extra soap the blade can reach without touching the shape (the rest is never scored). */
  readonly reach: Uint8Array;
  /** Distance from each cell to the nearest target cell (0 inside). */
  readonly distOut: Float32Array;
  /** Distance from each target cell to the nearest outside cell (0 outside). */
  readonly distIn: Float32Array;
  readonly blade: number;
  readonly bandWidth: number;
  /** Mirror blade axis (cell x), or null. */
  readonly axis: number | null;
  readonly charms: Charm[] = [];
  readonly placement: Placement;
  /** Target cell count. */
  readonly T: number;
  /** Reachable extra soap (plus pumice and charms) still on the bar. */
  leftover = 0;
  /** Target cells cut away. */
  lost = 0;
  /** Extra soap to remove at the start. */
  readonly L0: number;
  /** Unreachable extra soap at the start (for the generator's check). */
  readonly unreachable: number;
  /** Bumped on every change (the view re-uploads its textures). */
  version = 0;
  private label: Int32Array;
  private queue: Int32Array;

  /** `columns` (Turn the bar): only grid columns marked 1 hold soap. */
  constructor(def: LevelDef, columns?: Uint8Array | null) {
    this.blade = def.blade;
    this.bandWidth = def.band;
    this.pad = PAD;
    this.w = def.bar.w + this.pad * 2;
    this.h = def.bar.h + this.pad * 2;
    const N = this.w * this.h;
    this.cells = new Uint8Array(N);
    this.target = new Uint8Array(N);
    this.band = new Uint8Array(N);
    this.reach = new Uint8Array(N);
    this.label = new Int32Array(N);
    this.queue = new Int32Array(N);
    const shape = resolveShape(def.shape);
    const ops = def.holes && shape.holes ? [...shape.ops, ...shape.holes] : shape.ops;
    // The bounding box ignores holes (they're inside anyway).
    this.placement = placeShape(shape.ops, def, this.pad);
    const pl = this.placement;
    const c = Math.cos(pl.rot), s = Math.sin(pl.rot);
    const { w, pad } = this;
    for (let j = pad; j < pad + def.bar.h; j++)
      for (let i = pad; i < pad + def.bar.w; i++) {
        const k = j * w + i;
        this.cells[k] = SOAP;
        const u = (i + 0.5 - pl.cx) / pl.scale, v = (j + 0.5 - pl.cy) / pl.scale;
        let px = c * u + s * v;
        const py = -s * u + c * v;
        if (pl.flip) px = -px;
        if (evalOps(ops, px, py) <= 0) this.target[k] = 1;
        if (columns && !columns[i]) this.cells[k] = this.target[k] = 0;
      }
    let T = 0;
    for (let k = 0; k < N; k++) T += this.target[k];
    this.T = Math.max(1, T);
    this.distOut = edt(this.w, this.h, (k) => this.target[k] === 1);
    const dIn = edt(this.w, this.h, (k) => this.target[k] === 0);
    this.distIn = dIn;
    for (let k = 0; k < N; k++) if (this.target[k] && dIn[k] <= def.band) this.band[k] = 1;
    // Reach: cells within the blade's radius of a centre whose disc misses the shape.
    const r = def.blade;
    const toCentre = edt(this.w, this.h, (k) => !this.target[k] && this.distOut[k] > r);
    let unreachable = 0;
    for (let k = 0; k < N; k++) {
      if (this.cells[k] && !this.target[k]) {
        if (toCentre[k] <= r) this.reach[k] = 1;
        else unreachable++;
      }
    }
    this.unreachable = unreachable;
    // Specials: pumice and charms (bar-local cell coordinates in the def).
    for (const [x, y, pr] of def.pumice) this.disc(pad + x, pad + y, pr, (k) => (this.cells[k] = PUMICE));
    def.charms.forEach((ch, idx) => {
      const cells: number[] = [];
      this.disc(pad + ch.x, pad + ch.y, ch.r, (k) => {
        this.cells[k] = CHARM;
        cells.push(k);
      });
      this.charms.push({ kind: ch.kind, x: pad + ch.x, y: pad + ch.y, r: ch.r, cells, chipped: false, freed: false });
      void idx;
    });
    for (let k = 0; k < N; k++) if (this.counts(k)) this.leftover++;
    this.L0 = Math.max(1, this.leftover);
    this.axis = def.mirror ? pad + def.bar.w / 2 : null;
  }

  private disc(x: number, y: number, r: number, fn: (k: number) => void): void {
    for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++)
      for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
        if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        const k = j * this.w + i;
        if (this.cells[k] && !this.target[k] && (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r) fn(k);
      }
  }

  /** Does this cell count as soap still to remove? */
  private counts(k: number): boolean {
    const v = this.cells[k];
    return v !== EMPTY && !this.target[k] && (v !== SOAP || (this.reach[k] === 1 && this.distOut[k] > OUTER_TOL));
  }

  private removeCell(k: number): void {
    if (this.target[k]) this.lost++;
    else if (this.counts(k)) this.leftover--;
    this.cells[k] = EMPTY;
  }

  /**
   * How well the bar matches the shape: 1 = perfect. The share of the extra soap that's gone, less
   * the shape cut away (weighted, since a nick or a chip is worse than soap left on).
   */
  get match(): number {
    return Math.max(0, 1 - this.leftover / this.L0 - LOST_WEIGHT * (this.lost / this.T));
  }

  /** Signed distance (cells) from a point to the outline: negative inside the shape. */
  signedDist(x: number, y: number): number {
    const i = Math.floor(x), j = Math.floor(y);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 99;
    const k = j * this.w + i;
    return this.target[k] ? -this.distIn[k] + 0.5 : this.distOut[k] - 0.5;
  }

  /** What the blade would touch here: "free", "band" (a nick) or "deep" (a crack). */
  bladeState(x: number, y: number): "free" | "band" | "deep" {
    const sd = this.signedDist(x, y);
    if (sd >= this.blade) return "free";
    return sd >= this.blade - this.bandWidth ? "band" : "deep";
  }

  /**
   * One stamp of the blade along a segment (cell coordinates). `guard` (Steady Hand, or a stroke that
   * already cracked) keeps the blade off the shape entirely.
   */
  stamp(x0: number, y0: number, x1: number, y1: number, guard: boolean): StampResult {
    const res: StampResult = { removed: 0, nick: 0, crack: false, chipAt: null, pumice: false, charm: false, chunks: [] };
    const segs: Array<[number, number, number, number]> = [[x0, y0, x1, y1]];
    if (this.axis !== null) segs.push([2 * this.axis - x0, y0, 2 * this.axis - x1, y1]);
    const deep: number[] = [];
    const band: number[] = [];
    const free: number[] = [];
    const r = this.blade;
    for (const [ax, ay, bx, by] of segs) {
      const ex = bx - ax, ey = by - ay;
      const len2 = ex * ex + ey * ey || 1;
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)), i1 = Math.min(this.w - 1, Math.ceil(Math.max(ax, bx) + r));
      const j0 = Math.max(0, Math.floor(Math.min(ay, by) - r)), j1 = Math.min(this.h - 1, Math.ceil(Math.max(ay, by) + r));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * this.w + i;
          const v = this.cells[k];
          if (v === EMPTY) continue;
          const wx = i + 0.5 - ax, wy = j + 0.5 - ay;
          const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / len2));
          if ((wx - ex * h) ** 2 + (wy - ey * h) ** 2 > r * r) continue;
          if (v === PUMICE) res.pumice = true;
          else if (v === CHARM) {
            res.charm = true;
            for (const ch of this.charms) if (!ch.chipped && ch.cells.includes(k)) ch.chipped = true;
          } else if (!this.target[k]) free.push(k);
          else if (this.band[k]) band.push(k);
          else deep.push(k);
        }
    }
    for (const k of free) if (this.cells[k]) (this.removeCell(k), res.removed++);
    if (!guard) {
      for (const k of band) if (this.cells[k]) (this.removeCell(k), res.removed++, res.nick++);
      if (deep.length) {
        res.crack = true;
        let sx = 0, sy = 0;
        for (const k of deep) {
          if (this.cells[k]) (this.removeCell(k), res.removed++);
          sx += k % this.w;
          sy += Math.floor(k / this.w);
        }
        res.chipAt = { x: sx / deep.length + 0.5, y: sy / deep.length + 0.5 };
      }
    }
    if (res.removed) {
      this.version++;
      res.chunks = this.dropLoose();
    }
    return res;
  }

  /** Pieces no longer joined to the shape (the part holding the most of it) fall off. */
  dropLoose(): Chunk[] {
    const N = this.w * this.h;
    const label = this.label;
    label.fill(0);
    const comps: Array<{ cells: number[]; target: number }> = [];
    for (let s = 0; s < N; s++) {
      if (!this.cells[s] || label[s]) continue;
      const id = comps.length + 1;
      const cells: number[] = [];
      let target = 0;
      let head = 0, tail = 0;
      this.queue[tail++] = s;
      label[s] = id;
      while (head < tail) {
        const k = this.queue[head++];
        cells.push(k);
        target += this.target[k];
        const i = k % this.w;
        if (i > 0 && this.cells[k - 1] && !label[k - 1]) (label[k - 1] = id, (this.queue[tail++] = k - 1));
        if (i < this.w - 1 && this.cells[k + 1] && !label[k + 1]) (label[k + 1] = id, (this.queue[tail++] = k + 1));
        if (k >= this.w && this.cells[k - this.w] && !label[k - this.w]) (label[k - this.w] = id, (this.queue[tail++] = k - this.w));
        if (k + this.w < N && this.cells[k + this.w] && !label[k + this.w]) (label[k + this.w] = id, (this.queue[tail++] = k + this.w));
      }
      comps.push({ cells, target });
    }
    if (comps.length <= 1) return [];
    let main = 0;
    for (let c = 1; c < comps.length; c++) {
      const a = comps[c], b = comps[main];
      if (a.target > b.target || (a.target === b.target && a.cells.length > b.cells.length)) main = c;
    }
    const chunks: Chunk[] = [];
    comps.forEach((comp, ci) => {
      if (ci === main) return;
      const chunk: Chunk = { cells: comp.cells, lost: comp.target, charms: [] };
      this.charms.forEach((ch, idx) => {
        if (!ch.freed && ch.cells.length && label[ch.cells[0]] === ci + 1) {
          ch.freed = true;
          chunk.charms.push(idx);
        }
      });
      for (const k of comp.cells) this.removeCell(k);
      chunks.push(chunk);
    });
    this.version++;
    return chunks;
  }

  /** Rough Cut: all soap more than `dist` cells from the shape goes at once. Returns the dropped pieces. */
  roughCut(dist: number): Chunk[] {
    const N = this.w * this.h;
    const cut: number[] = [];
    for (let k = 0; k < N; k++) if (this.cells[k] && !this.target[k] && this.distOut[k] > dist) cut.push(k);
    if (!cut.length) return [];
    const charms: number[] = [];
    this.charms.forEach((ch, idx) => {
      if (!ch.freed && ch.cells.some((k) => cut.includes(k))) {
        ch.freed = true;
        charms.push(idx);
      }
    });
    for (const k of cut) this.removeCell(k);
    this.version++;
    return [{ cells: cut, lost: 0, charms }, ...this.dropLoose()];
  }

  snapshot(): Snapshot {
    return { cells: this.cells.slice(), leftover: this.leftover, lost: this.lost, charms: this.charms.map((c) => ({ chipped: c.chipped, freed: c.freed })) };
  }

  restore(s: Snapshot): void {
    this.cells.set(s.cells);
    this.leftover = s.leftover;
    this.lost = s.lost;
    s.charms.forEach((c, i) => Object.assign(this.charms[i], c));
    this.version++;
  }

  /** The thinnest neck check: does the shape stay in one piece once its edge band is eroded? */
  neckOk(minWidth: number): boolean {
    const N = this.w * this.h;
    const keep = (k: number) => this.target[k] === 1 && this.distIn[k] > minWidth / 2;
    const seen = new Uint8Array(N);
    let comps = 0;
    let biggest = 0;
    let total = 0;
    for (let s = 0; s < N; s++) {
      if (!keep(s) || seen[s]) continue;
      comps++;
      let size = 0;
      const stack = [s];
      seen[s] = 1;
      while (stack.length) {
        const k = stack.pop()!;
        size++;
        for (const n of [k - 1, k + 1, k - this.w, k + this.w]) if (n >= 0 && n < N && !seen[n] && keep(n)) (seen[n] = 1, stack.push(n));
      }
      biggest = Math.max(biggest, size);
      total += size;
    }
    // Tiny islands (a pointy tip) are fine; a real second part means a thin neck.
    return comps <= 1 || biggest >= total * 0.97;
  }

  /** Bar-local cell -> grid cell index helpers. */
  index(i: number, j: number): number {
    return j * this.w + i;
  }
}
