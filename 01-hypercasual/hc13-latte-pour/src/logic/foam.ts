// The milk model (DESIGN.md §5): the coffee's surface is a cloud of marker particles, crema and foam.
// - Pouring is a 2D source: new foam appears at the landing point and pushes the whole surface
//   outward (velocity A/(2π) · r/(r² + a²)), so a still pour blooms a disc, and the crema between two
//   blooms is squeezed into the thin brown line that separates tulip stacks and rosetta leaves.
// - A moving stream (or the etching toothpick) drags the surface along with it; particles keep a
//   little of that speed and slow down, so a pull-through drags crema in to pinch a heart.
// - The cup wall stops everything; crema crowds into a brown ring at the rim.
// What a spot shows is the share of foam among the particles there. Positions are in cells (the grid
// is GRID × GRID with the cup centred, radius R cells), cup frame, y up. Fixed steps of DT keep it
// deterministic: the card, the player's pour and the generator's checks all agree.

export const GRID = 128;
export const DT = 1 / 60;
/** Foam area added per second of pouring, as a share of the cup's area. */
export const FLOW = 0.07;
/** Particles per cell. */
export const RHO = 2;
const MAX_PARTICLES = 48000;
/**
 * Tuning (tools/tune.ts tries variations):
 * - dragK, dragCouple, dragSigma: how much of the stream's speed the surface under it takes, how
 *   fast, and how wide (× R); etchSigma for the toothpick.
 * - tau: how long dragged surface keeps moving (s).
 * - core: source core size (× R), so speeds stay finite at the landing point.
 * - thinAt: the flow eases off when the jug moves fast (a lifted, thinner stream); at this speed (× R/s) it halves.
 */
export const TUNE = { dragK: 0.8, dragCouple: 15, dragSigma: 0.16, etchSigma: 0.05, etchGrip: 0.6, tau: 0.3, core: 0.07, thinAt: 3, thinPow: 2, dragFrom: 1.6, dragFull: 2.8, straightFrom: 0.6, straightFull: 0.85, dragMax: 4.5 };

/** Particle kinds. */
export const CREMA = 0, MILK = 1, TINT = 2;

export interface Stream {
  /** Landing point, cells from the cup centre (cup frame). */
  x: number;
  y: number;
  /** Its velocity, cells/s (cup frame). */
  wx: number;
  wy: number;
  /** 0 plain milk, 1 the coloured jug. */
  jug: number;
  /** How straight its last quarter second was (1 a straight sweep, low for a wiggle). */
  straight?: number;
  /** Which layer new foam belongs to (a new press or a wiggle's swing starts a new one). */
  layer?: number;
}

export class Foam {
  readonly R: number;
  n = 0;
  readonly x = new Float32Array(MAX_PARTICLES);
  readonly y = new Float32Array(MAX_PARTICLES);
  readonly vx = new Float32Array(MAX_PARTICLES);
  readonly vy = new Float32Array(MAX_PARTICLES);
  readonly kind = new Uint8Array(MAX_PARTICLES);
  /** Foam layer (a press or a wiggle's swing): where layers meet, a thin line shows. */
  readonly layer = new Uint16Array(MAX_PARTICLES);
  /** Rich Foam: dragged foam smears less. */
  stiff = false;
  private carry = 0;
  private seed: number;

  constructor(R: number, seed = 1) {
    this.R = R;
    this.seed = seed >>> 0 || 1;
    // The crema: a jittered lattice over the whole surface.
    const step = 1 / Math.sqrt(RHO);
    for (let y = -R; y <= R; y += step)
      for (let x = -R; x <= R; x += step) {
        const px = x + (this.rand() - 0.5) * step, py = y + (this.rand() - 0.5) * step;
        if (px * px + py * py > (R - 0.6) ** 2 || this.n >= MAX_PARTICLES) continue;
        const i = this.n++;
        this.x[i] = px;
        this.y[i] = py;
        this.kind[i] = CREMA;
      }
  }

  private rand(): number {
    // xorshift32: cheap and the same everywhere.
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s >>> 0;
    return this.seed / 4294967296;
  }

  /** How much milk flows for a jug moving at this speed (cells/s). */
  flowAt(speed: number): number {
    const s = speed / (TUNE.thinAt * this.R);
    return 1 / (1 + s ** TUNE.thinPow);
  }

  /** One step. `pour` adds foam and pushes; `etch` only drags (the toothpick). */
  step(dt: number, pour: Stream | null, etch: Stream | null, flow = 1): void {
    const R = this.R;
    const n0 = this.n;
    const speed = pour ? Math.hypot(pour.wx, pour.wy) : 0;
    const A = pour ? FLOW * Math.PI * R * R * this.flowAt(speed) * flow : 0;
    const a2 = (TUNE.core * R) ** 2;
    const tauK = Math.exp(-dt / (this.stiff ? TUNE.tau * 0.6 : TUNE.tau));
    // The jug drags the surface only when it sweeps fast (a pull-through), the toothpick always.
    const sweep = pour ? smoothstep(TUNE.dragFrom * R, TUNE.dragFull * R, speed) * smoothstep(TUNE.straightFrom, TUNE.straightFull, pour.straight ?? 1) : 0;
    const drag = pour && sweep > 0 ? pour : etch && Math.hypot(etch.wx, etch.wy) > 0.05 * R ? etch : null;
    const sig = (drag === etch ? TUNE.etchSigma : TUNE.dragSigma) * R;
    const inv2s = 1 / (sig * sig);
    const reach = 9 * sig * sig;
    // The toothpick grabs the foam it touches firmly; the jug's drag builds up.
    // The surface can only be dragged so fast: a quicker flick doesn't stretch it further.
    let dwx = 0, dwy = 0;
    if (drag) {
      const ds = Math.hypot(drag.wx, drag.wy), cap = TUNE.dragMax * R;
      const k2 = ds > cap ? cap / ds : 1;
      dwx = drag.wx * k2;
      dwy = drag.wy * k2;
    }
    const couple = drag === etch ? TUNE.etchGrip : Math.min(1, dt * TUNE.dragCouple) * (this.stiff ? 0.7 : 1) * sweep;
    const k = A / (2 * Math.PI);
    const wallR = R - 0.6;
    const X = this.x, Y = this.y, VX = this.vx, VY = this.vy;
    for (let i = 0; i < n0; i++) {
      let px = X[i], py = Y[i];
      let vx = VX[i], vy = VY[i];
      let sx = 0, sy = 0;
      if (pour) {
        const dx = px - pour.x, dy = py - pour.y;
        const f = k / (dx * dx + dy * dy + a2);
        sx = dx * f;
        sy = dy * f;
      }
      if (drag) {
        const dx = px - drag.x, dy = py - drag.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < reach) {
          const g = Math.exp(-d2 * inv2s) * couple;
          vx += (TUNE.dragK * dwx - vx) * g;
          vy += (TUNE.dragK * dwy - vy) * g;
        }
      }
      if (vx !== 0 || vy !== 0) {
        vx *= tauK;
        vy *= tauK;
        if (vx * vx + vy * vy < 1e-4) vx = vy = 0;
      }
      px += (sx + vx) * dt;
      py += (sy + vy) * dt;
      const r2 = px * px + py * py;
      if (r2 > wallR * wallR) {
        const r = Math.sqrt(r2);
        const nx = px / r, ny = py / r;
        px = nx * wallR;
        py = ny * wallR;
        const out = vx * nx + vy * ny;
        if (out > 0) {
          vx -= out * nx;
          vy -= out * ny;
        }
      }
      X[i] = px;
      Y[i] = py;
      VX[i] = vx;
      VY[i] = vy;
    }
    if (pour) {
      // New foam at the landing point, moving with the stream.
      this.carry += A * dt * RHO;
      const core = TUNE.core * R * 0.8;
      const carryV = TUNE.dragK * sweep;
      while (this.carry >= 1 && this.n < MAX_PARTICLES) {
        this.carry -= 1;
        const ang = this.rand() * Math.PI * 2, rr = Math.sqrt(this.rand()) * core;
        const i = this.n++;
        X[i] = pour.x + Math.cos(ang) * rr;
        Y[i] = pour.y + Math.sin(ang) * rr;
        VX[i] = carryV * dwx;
        VY[i] = carryV * dwy;
        this.kind[i] = pour.jug ? TINT : MILK;
        this.layer[i] = pour.layer ?? 0;
      }
      if (this.n >= MAX_PARTICLES) this.carry = 0;
    }
  }

  /** Scoop foam out within `radius` cells of (x, y) (the Spoon): it turns back to crema. */
  scoop(x: number, y: number, radius: number): number {
    let n = 0;
    const r2 = radius * radius;
    for (let i = 0; i < this.n; i++) {
      const dx = this.x[i] - x, dy = this.y[i] - y;
      if (this.kind[i] !== CREMA && dx * dx + dy * dy < r2) {
        this.kind[i] = CREMA;
        n++;
      }
    }
    return n;
  }

  /**
   * What the surface shows on a GRID × GRID field (cup centred): the share of foam at each spot
   * (0 crema … 1 foam), and the coloured share in `tintOut`. `rot` turns the cup frame (drift).
   * `passes` smooths it (2 for scoring, 1 for a crisper display). `parityOut` (display only) gets the
   * share of odd layers among the foam: where it crosses 0.5, two layers meet and a line is drawn.
   */
  raster(out: Float32Array, tintOut?: Float32Array, rot = 0, passes = 2, parityOut?: Float32Array): void {
    const all = tmpAll;
    all.fill(0);
    out.fill(0);
    tintOut?.fill(0);
    parityOut?.fill(0);
    const c = GRID / 2;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    for (let i = 0; i < this.n; i++) {
      const gx = c + this.x[i] * cs - this.y[i] * sn - 0.5;
      const gy = c + this.x[i] * sn + this.y[i] * cs - 0.5;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      if (ix < 0 || iy < 0 || ix >= GRID - 1 || iy >= GRID - 1) continue;
      const fx = gx - ix, fy = gy - iy;
      const k = iy * GRID + ix;
      const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), cc = (1 - fx) * fy, d = fx * fy;
      all[k] += a;
      all[k + 1] += b;
      all[k + GRID] += cc;
      all[k + GRID + 1] += d;
      const kd = this.kind[i];
      if (kd === CREMA) continue;
      out[k] += a;
      out[k + 1] += b;
      out[k + GRID] += cc;
      out[k + GRID + 1] += d;
      if (tintOut && kd === TINT) {
        tintOut[k] += a;
        tintOut[k + 1] += b;
        tintOut[k + GRID] += cc;
        tintOut[k + GRID + 1] += d;
      }
      if (parityOut && this.layer[i] & 1) {
        parityOut[k] += a;
        parityOut[k + 1] += b;
        parityOut[k + GRID] += cc;
        parityOut[k + GRID + 1] += d;
      }
    }
    if (parityOut) {
      blur121(parityOut, GRID, 1);
      const foam = tmpFoam;
      foam.set(out);
      blur121(foam, GRID, 1);
      for (let k = 0; k < foam.length; k++) parityOut[k] = foam[k] > 0.2 ? parityOut[k] / foam[k] : 0.5;
    }
    blur121(all, GRID, passes);
    blur121(out, GRID, passes);
    if (tintOut) blur121(tintOut, GRID, passes);
    for (let k = 0; k < all.length; k++) {
      // Thin spots (few particles) read as crema.
      const tot = Math.max(all[k], RHO * 0.5);
      out[k] = out[k] / tot;
      if (tintOut) tintOut[k] = tintOut[k] / tot;
    }
    fillIslands(out, tintOut);
  }
}

const tmpAll = new Float32Array(GRID * GRID);
const tmpFoam = new Float32Array(GRID * GRID);
const seen = new Uint8Array(GRID * GRID);
const queue = new Int32Array(GRID * GRID);
/** Crema islands smaller than this (cells) inside foam get covered over. */
export const ISLAND_MAX = 260;

/** How strongly a layer line shows at a parity value (0 none … 1 a full crema line). */
export function layerLine(parity: number): number {
  const d = Math.abs(parity - 0.5);
  return d >= 0.2 ? 0 : 1 - d / 0.2;
}

/**
 * Foam spreads over small specks of crema trapped inside it: fill crema islands (below half foam)
 * that are small and don't reach the open crema around the design. Lines that reach it stay.
 */
function fillIslands(f: Float32Array, tint?: Float32Array): void {
  seen.fill(0);
  const comp: number[] = [];
  for (let start = 0; start < f.length; start++) {
    if (seen[start] || f[start] >= 0.55) continue;
    let head = 0, tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    comp.length = 0;
    let open = false;
    while (head < tail) {
      const k = queue[head++];
      comp.push(k);
      const i = k % GRID, j = (k / GRID) | 0;
      if (i === 0 || j === 0 || i === GRID - 1 || j === GRID - 1) open = true;
      if (comp.length > ISLAND_MAX) open = true;
      for (const n of [k - 1, k + 1, k - GRID, k + GRID]) {
        if (n < 0 || n >= f.length || seen[n] || f[n] >= 0.55) continue;
        if ((n === k - 1 && i === 0) || (n === k + 1 && i === GRID - 1)) continue;
        seen[n] = 1;
        queue[tail++] = n;
      }
    }
    if (open) continue;
    for (const k of comp) {
      f[k] = 0.85;
      if (tint) {
        // Take the surrounding foam's colour.
        const i = k % GRID;
        const nb = [k - 1, k + 1, k - GRID, k + GRID].filter((n) => n >= 0 && n < f.length && !(n === k - 1 && i === 0) && !(n === k + 1 && i === GRID - 1));
        tint[k] = Math.max(...nb.map((n) => tint[n]));
      }
    }
  }
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const tmp = new Float32Array(GRID * GRID);
/** A separable 1-2-1 blur, `passes` times. */
export function blur121(f: Float32Array, size = GRID, passes = 2): void {
  const t = size === GRID ? tmp : new Float32Array(size * size);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const k = j * size + i;
        const l = i > 0 ? f[k - 1] : f[k], r = i < size - 1 ? f[k + 1] : f[k];
        t[k] = (l + 2 * f[k] + r) * 0.25;
      }
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const k = j * size + i;
        const u = j > 0 ? t[k - size] : t[k], dn = j < size - 1 ? t[k + size] : t[k];
        f[k] = (u + 2 * t[k] + dn) * 0.25;
      }
  }
}
