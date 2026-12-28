// The tower: loads, dropping, settling, balance, sweet spots, perfect locks, hats and topples
// (DESIGN.md §2). Pure logic on top of physics.ts; the game, the bot and the tests all use it.

import { DT, World, radius } from "./physics.ts";
import type { Body, Poly } from "./physics.ts";

export interface LoadShape {
  id: string;
  /** Boxes [centre x, bottom y, width, height], or a list of points; bottom of the load at y = 0. */
  parts: Array<[number, number, number, number] | { pts: Poly }>;
  mass: number;
  /** Heavy point's offset from the middle. */
  heavy: number;
  mu?: number;
  live?: boolean;
  /** Balloons: pull up with this many times their own weight, for BALLOON_DROPS drops. */
  balloon?: number;
}

export interface Load {
  shape: LoadShape;
  /** Mirrored left to right. */
  flip: boolean;
}

/** A load standing in the tower: where its art sits inside the body that carries it. */
export interface Piece {
  k: number;
  body: number;
  /** Position (bottom middle) and angle in the body's frame. */
  px: number;
  py: number;
  pa: number;
  settled: boolean;
  lost: boolean;
  perfect: boolean;
  mass: number;
  live: boolean;
  /** Balloons: drops left before they pop (0 = none). */
  air: number;
  lift: number;
}

export const PAD_H = 0.4;
export const WIN_STILL = 2;
export const REACH = 1.75;
export const BALLOON_DROPS = 3;
/** How far a live load's weight wanders, and how long one sway takes. */
const LIVE = 0.22, LIVE_T = 3.2;
/** The crane lets go this far above the tower. */
export const DROP_H = 2.6;

/** Where wind carries a load during a fall of height h. */
export function windShift(wind: number, h = DROP_H): number {
  let y = 0, vy = 0, x = 0, vx = 0;
  const H = DT / 4;
  while (y < h) {
    vy = Math.min(7, vy + 18 * H);
    vx = (vx + wind * H) * (1 - 0.3 * H);
    y += vy * H;
    x += vx * H;
  }
  return x;
}

export function sizeOf(s: LoadShape): { w: number; h: number } {
  let x0 = 0, x1 = 0, h = 0;
  for (const p of s.parts) {
    const pts = Array.isArray(p) ? [p[0] - p[2] / 2, p[1], p[0] + p[2] / 2, p[1] + p[3]] : p.pts;
    for (let i = 0; i < pts.length; i += 2) (x0 = Math.min(x0, pts[i])), (x1 = Math.max(x1, pts[i])), (h = Math.max(h, pts[i + 1]));
  }
  return { w: x1 - x0, h };
}

/** The body for a load, and the bottom-middle point relative to its centre of mass. */
export function makeBody(load: Load, id: number, x: number, y: number): { body: Body; ox: number; oy: number } {
  const f = load.flip ? -1 : 1, s = load.shape;
  const polys: Poly[] = s.parts.map((p) => {
    if (Array.isArray(p)) {
      const cx = p[0] * f, w = p[2] / 2;
      return [cx - w, p[1], cx + w, p[1], cx + w, p[1] + p[3], cx - w, p[1] + p[3]];
    }
    if (f > 0) return [...p.pts];
    const q: Poly = [];
    for (let i = p.pts.length - 2; i >= 0; i -= 2) q.push(-p.pts[i], p.pts[i + 1]);
    return q;
  });
  let area = 0, my = 0;
  const info = polys.map((p) => {
    let a = 0, cx = 0, cy = 0, I = 0;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, c = p[i] * p[j + 1] - p[j] * p[i + 1];
      a += c / 2;
      cx += ((p[i] + p[j]) * c) / 6;
      cy += ((p[i + 1] + p[j + 1]) * c) / 6;
      I += (c * (p[i] ** 2 + p[i] * p[j] + p[j] ** 2 + p[i + 1] ** 2 + p[i + 1] * p[j + 1] + p[j + 1] ** 2)) / 12;
    }
    area += a;
    my += cy;
    return { I, a };
  });
  const comX = s.heavy * f, comY = (my / area) * 0.9;
  const den = s.mass / area;
  let I0 = 0;
  for (const k of info) I0 += k.I * den;
  const I = Math.max(0.05 * s.mass, I0 - s.mass * (comX * comX + comY * comY));
  const parts = polys.map((p) => p.map((v, i) => (i % 2 ? v - comY : v - comX)));
  return {
    body: { id, x: x + comX, y: y + comY, a: 0, c: 1, s: 0, vx: 0, vy: 0, w: 0, im: 1 / s.mass, ii: 1 / I, mu: s.mu ?? 0.75, parts, rad: radius(parts), lift: 0 },
    ox: -comX,
    oy: -comY,
  };
}

export interface TowerEvent {
  type: "land" | "perfect" | "lost" | "topple" | "settled" | "chain" | "pop";
  k: number;
  speed?: number;
}

export class Tower {
  world = new World();
  pieces: Piece[] = [];
  padW: number;
  /** The load now falling or settling. */
  active = -1;
  hats = 3;
  toppled = false;
  perfects = 0;
  chain = 0;
  events: TowerEvent[] = [];
  still = 0;
  time = 0;
  /** Barge: how far the base rocks (radians). */
  rock: number;
  /** Next load sticks to whatever it lands on. */
  glue = false;
  private sweet: number | null = null;
  private landed = false;
  private count = 0;
  private lostNow = 0;
  private baseSettled = 0;

  constructor(padW: number, rock = 0) {
    this.padW = padW;
    this.rock = rock;
    const box = (id: number, w: number, h: number, y: number): Body => {
      const p = [-w / 2, -h / 2, w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2];
      return { id, x: 0, y, a: 0, c: 1, s: 0, vx: 0, vy: 0, w: 0, im: 0, ii: 0, mu: 0.9, parts: [p], rad: Math.hypot(w, h) / 2, lift: 0 };
    };
    this.world.bodies.push(box(0, padW, PAD_H, -PAD_H / 2), box(1, 40, 1, -PAD_H - 0.5));
  }

  clone(): Tower {
    const t = Object.create(Tower.prototype) as Tower;
    Object.assign(t, this);
    t.world = this.world.clone();
    t.pieces = this.pieces.map((p) => ({ ...p }));
    t.events = [];
    return t;
  }

  /** Bottom-middle point and angle of a piece in the world. */
  where(p: Piece): { x: number; y: number; a: number } | null {
    const b = this.world.get(p.body);
    if (!b) return null;
    const { c, s } = b;
    return { x: b.x + c * p.px - s * p.py, y: b.y + s * p.px + c * p.py, a: b.a + p.pa };
  }

  /** Highest point of the standing tower. */
  top(): number {
    let y = 0;
    for (const b of this.world.bodies) {
      if (!b.im) continue;
      const { c, s } = b;
      for (const p of b.parts) for (let i = 0; i < p.length; i += 2) y = Math.max(y, b.y + s * p[i] + c * p[i + 1]);
    }
    return y;
  }

  get busy(): boolean {
    return this.active >= 0;
  }

  /** Let load k go at x. `sweet` is its sweet spot when the drop was perfect. */
  drop(k: number, load: Load, x: number, y: number, vy = 0, sweet: number | null = null): void {
    const id = 2 + k;
    const { body, ox, oy } = makeBody(load, id, x, y);
    body.vy = vy;
    this.world.bodies.push(body);
    this.pieces.push({ k, body: id, px: ox, py: oy, pa: 0, settled: false, lost: false, perfect: sweet !== null, mass: load.shape.mass, live: !!load.shape.live, air: 0, lift: load.shape.balloon ?? 0 });
    this.active = k;
    this.sweet = sweet;
    this.landed = false;
    this.count = 0;
    this.still = 0;
    this.lostNow = 0;
    this.baseSettled = this.pieces.filter((p) => p.settled && !p.lost).length;
  }

  /** Sideways pull of a live load's weight right now, -1 to 1. */
  sway(p: Piece): number {
    return Math.sin((this.time * 2 * Math.PI) / LIVE_T + p.k);
  }

  step(wind = 0): void {
    this.time += DT;
    const base = this.world.bodies[0];
    if (this.rock) {
      // Speed that brings the deck to its next angle; stops drift from adding up.
      const want = this.rock * Math.sin((this.time * 2 * Math.PI) / 5) * Math.min(1, this.time / 2);
      base.w = (want - base.a) / DT;
    }
    for (const p of this.pieces)
      if (p.live && p.settled && !p.lost) {
        const b = this.world.get(p.body);
        if (b) b.w -= b.ii * p.mass * 18 * LIVE * this.sway(p) * DT;
      }
    const act = this.active >= 0 ? this.pieces.find((p) => p.k === this.active && !p.lost) : undefined;
    this.world.step(act && !this.landed ? wind : 0, act && !this.landed ? act.body : -1);
    this.count++;
    if (act && !this.landed) {
      const b = this.world.get(act.body)!;
      if (this.sweet !== null && !wind) b.x += (this.sweet - act.px - b.x) * 0.2;
      if (this.world.touches().some((t) => t.a === b || t.b === b)) {
        this.landed = true;
        this.events.push({ type: "land", k: act.k, speed: 1 });
        // A toy tower takes the knock softly.
        b.vy *= 0.35;
        b.vx *= 0.3;
      }
    }
    this.checkLost();
    const v = this.world.speed();
    this.still = v < 0.035 ? this.still + DT : 0;
    if (act && this.landed && !act.lost && this.sweet !== null && this.still > 0.12) this.lock(act);
    if (act && this.landed && !act.lost && this.sweet === null && this.glue && this.still > 0.12) {
      this.glue = false;
      this.stick(act);
    }
    if (this.active >= 0 && (this.still > 0.25 || this.count > 300)) this.settle();
  }

  private checkLost(): void {
    const ground = this.world.get(1)!;
    const gone = new Set<number>();
    for (const t of this.world.touches()) {
      if (t.a === ground) gone.add(t.b.id);
      if (t.b === ground) gone.add(t.a.id);
    }
    for (const b of this.world.bodies) if (b.im && b.y < -PAD_H - 1) gone.add(b.id);
    for (const id of gone) {
      for (const p of this.pieces) {
        if (p.body !== id || p.lost) continue;
        p.lost = true;
        if (p.settled) this.lostNow++;
        this.hats--;
        this.events.push({ type: "lost", k: p.k });
      }
    }
    const need = this.baseSettled < 6 ? Math.max(2, Math.ceil(this.baseSettled / 2)) : 3;
    if (!this.toppled && this.lostNow >= need) {
      this.toppled = true;
      this.events.push({ type: "topple", k: this.active });
    }
  }

  /** Fallen loads can be swept away once they've been shown. */
  sweep(): void {
    for (const p of this.pieces) if (p.lost && this.world.get(p.body)) this.world.remove(p.body);
  }

  /** Join a piece to what's holding it up. */
  private stick(p: Piece): boolean {
    const b = this.world.get(p.body);
    if (!b) return false;
    const under = this.world.touches().filter((t) => (t.b === b && t.ny > 0.5) || (t.a === b && t.ny < -0.5)).map((t) => (t.a === b ? t.b : t.a));
    const on = under.find((u) => u.im);
    if (on) this.join(on.id, b.id);
    return !!on;
  }

  /** Guy Ropes: the whole tower becomes one piece. */
  tie(): void {
    const ids = this.world.bodies.filter((k) => k.im && !this.pieces.some((q) => q.body === k.id && (q.lost || !q.settled))).map((k) => k.id);
    for (let i = 1; i < ids.length; i++) this.join(ids[0], ids[i]);
  }

  private setLift(p: Piece, lift: number): void {
    const b = this.world.get(p.body);
    if (b) b.lift += lift * p.mass * b.im;
  }

  private lock(p: Piece): void {
    this.sweet = null;
    this.perfects++;
    this.chain++;
    this.events.push({ type: "perfect", k: p.k });
    this.stick(p);
    if (this.chain % 3 === 0) {
      p.settled = true;
      this.tie();
      this.events.push({ type: "chain", k: p.k });
    }
  }

  /** Merge body b into a, keeping every piece's art in place. */
  join(a: number, b: number): void {
    if (a === b) return;
    const at = this.pieces.filter((p) => p.body === a || p.body === b).map((p) => ({ p, w: this.where(p)! }));
    this.world.merge(a, b);
    const B = this.world.get(a);
    if (!B) return;
    const { c, s } = B;
    for (const { p, w } of at) {
      const dx = w.x - B.x, dy = w.y - B.y;
      p.body = a;
      p.px = c * dx + s * dy;
      p.py = -s * dx + c * dy;
      p.pa = w.a - B.a;
    }
  }

  private settle(): void {
    const p = this.pieces.find((q) => q.k === this.active);
    if (p) {
      if (!p.lost) p.settled = true;
      if (!p.perfect || p.lost) this.chain = 0;
      for (const q of this.pieces) {
        if (!q.air || q.lost || --q.air) continue;
        this.setLift(q, -q.lift);
        this.events.push({ type: "pop", k: q.k });
      }
      if (p.lift && !p.lost) {
        this.stick(p);
        p.air = BALLOON_DROPS;
        this.setLift(p, p.lift);
      }
    }
    this.events.push({ type: "settled", k: this.active });
    this.active = -1;
    this.sweep();
  }

  /**
   * How close the weakest joint is to tipping: 0 = balanced, ±1 = about to go, signed by side.
   * For every piece: everything resting on it (and itself) must keep its weight over what holds it up.
   */
  balance(): number {
    const ts = this.world.touches().filter((t) => Math.abs(t.ny) > 0.4);
    const on = new Map<number, Set<number>>();
    for (const t of ts) {
      const [lo, hi] = t.ny > 0 ? [t.a, t.b] : [t.b, t.a];
      if (!on.has(lo.id)) on.set(lo.id, new Set());
      on.get(lo.id)!.add(hi.id);
    }
    let worst = 0;
    for (const b of this.world.bodies) {
      if (!b.im) continue;
      const set = new Set([b.id]);
      const q = [b.id];
      while (q.length) for (const u of on.get(q.pop()!) ?? []) if (!set.has(u)) set.add(u), q.push(u);
      let m = 0, mx = 0, lo = Infinity, hi = -Infinity;
      for (const id of set) {
        const c = this.world.get(id)!;
        if (!c.im) continue;
        const k = (1 / c.im) * (1 - c.lift);
        m += k;
        mx += k * c.x;
        for (const p of this.pieces) if (p.live && p.settled && p.body === id) mx += p.mass * LIVE * this.sway(p);
      }
      for (const t of ts) if (set.has(t.a.id) !== set.has(t.b.id)) (lo = Math.min(lo, t.x)), (hi = Math.max(hi, t.x));
      if (hi < lo || m <= 0) continue;
      const half = Math.max(0.05, (hi - lo) / 2);
      const r = (mx / m - (lo + hi) / 2) / half;
      if (Math.abs(r) > Math.abs(worst)) worst = r;
    }
    return Math.max(-1.2, Math.min(1.2, worst));
  }

  /** Where the whole tower's weight sits over the base: 0 = centre, ±1 = the edge. */
  lean(): number {
    let m = 0, mx = 0;
    for (const b of this.world.bodies) if (b.im && b.y > 0) (m += (1 / b.im) * (1 - b.lift)), (mx += (b.x / b.im) * (1 - b.lift));
    return m > 0 ? mx / m / (this.padW / 2) : 0;
  }

  /** What dropping `load` at x leads to: lower is better. Yields every few steps, so the game can spread it out. */
  *trial(k: number, load: Load, x: number): Generator<void, number> {
    const t = this.clone();
    t.drop(k, load, x, this.top() + 0.3, -7);
    for (let i = 0; i < 110 && t.active >= 0; i++) {
      t.step(0);
      if (i % 8 === 7) yield;
    }
    const p = t.pieces[t.pieces.length - 1], w = t.where(p);
    const lost = this.hats - t.hats;
    const tilt = w ? Math.abs(w.a) : 1;
    const slid = w ? Math.abs(w.x - x) : 1;
    // Build up, not a second column beside the first.
    const low = w ? Math.max(0, this.top() - w.y - 0.1) : 0;
    const bal = Math.abs(t.balance());
    return lost * 10 + (t.toppled ? 30 : 0) + bal + (bal > 0.75 ? (bal - 0.75) * 6 : 0) + Math.abs(t.lean()) * 1.1 + low * 0.7 + tilt * 2.5 + slid * 0.6 + (t.active >= 0 ? 0.5 : 0);
  }
}

/** The sweet spot for a load: the calmest, most balanced place to land it. */
export function* sweetSearch(tower: Tower, k: number, load: Load, near?: number): Generator<void, { x: number; score: number }> {
  let best = { x: 0, score: Infinity };
  const tried = new Map<number, number>();
  const test = function* (x: number): Generator<void, void> {
    const key = Math.round(x * 100);
    if (tried.has(key) || Math.abs(x) > REACH) return;
    const score = (yield* tower.trial(k, load, x)) + Math.abs(x) * 0.02;
    tried.set(key, score);
    if (score < best.score) best = { x, score };
  };
  // `near`: a good guess to refine (the bot's shaky replays); otherwise the whole width.
  for (const x of near === undefined ? [0, -0.3, 0.3, -0.6, 0.6, -0.9, 0.9, -1.25, 1.25] : [near, near - 0.3, near + 0.3]) {
    yield* test(x);
  }
  for (const d of near === undefined ? [0.17, 0.08] : [0.14]) {
    const c = best.x;
    yield* test(c - d);
    yield* test(c + d);
  }
  return best;
}

export function sweetSpot(tower: Tower, k: number, load: Load, near?: number): { x: number; score: number } {
  const it = sweetSearch(tower, k, load, near);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
