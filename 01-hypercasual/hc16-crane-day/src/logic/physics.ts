// A small 2D rigid-body engine for calm toy towers (y up, metres-ish units, fixed 1/60 s steps).
// Bodies are made of convex parts. Contacts are solved with soft constraints over sub-steps, warm
// started, then relaxed, so tall stacks stand still. The whole world can be cloned: the builder bot, the
// sweet-spot search and Rewind all run on copies of the state being played.

export const DT = 1 / 60;
const SUB = 4;
const H = DT / SUB;
const G = 18;
const MARGIN = 0.03;
const MAX_FALL = 7;

export type Poly = number[]; // x0, y0, x1, y1 ... counter-clockwise, relative to the body's centre of mass

export interface Body {
  id: number;
  x: number;
  y: number;
  a: number;
  /** Cosine and sine of a, kept up to date by step(). */
  c: number;
  s: number;
  vx: number;
  vy: number;
  w: number;
  im: number;
  ii: number;
  mu: number;
  parts: Poly[];
  rad: number;
  /** Upward push as a share of its own weight (balloons > 1). */
  lift: number;
}

interface Pt {
  lax: number;
  lay: number;
  lbx: number;
  lby: number;
  sep: number;
  id: number;
  pn: number;
  pt: number;
  mn: number;
  mt: number;
}
interface Manifold {
  key: number;
  a: number;
  b: number;
  nx: number;
  ny: number;
  mu: number;
  pts: Pt[];
  A: Body;
  B: Body;
}

/** One contact point as the game sees it: b rests on a when ny > 0.5. */
export interface Touch {
  a: Body;
  b: Body;
  x: number;
  y: number;
  ny: number;
}

export class World {
  bodies: Body[] = [];
  private man: Manifold[] = [];

  clone(): World {
    const w = new World();
    w.bodies = this.bodies.map((b) => ({ ...b }));
    w.man = this.man.map((m) => ({ ...m, pts: m.pts.map((p) => ({ ...p })) }));
    return w;
  }

  get(id: number): Body | undefined {
    return this.bodies.find((b) => b.id === id);
  }

  remove(id: number): void {
    this.bodies = this.bodies.filter((b) => b.id !== id);
    this.man = this.man.filter((m) => m.a !== id && m.b !== id);
  }

  touches(): Touch[] {
    const out: Touch[] = [];
    for (const m of this.man) {
      const a = this.get(m.a), b = this.get(m.b);
      if (!a || !b) continue;
      for (const p of m.pts) {
        if (p.sep > 0.02) continue;
        const { c, s } = a;
        out.push({ a, b, x: a.x + c * p.lax - s * p.lay, y: a.y + s * p.lax + c * p.lay, ny: m.ny });
      }
    }
    return out;
  }

  /** Make b part of a: one rigid piece from here on. Returns b's old offset and angle inside a. */
  merge(aId: number, bId: number): void {
    const a = this.get(aId), b = this.get(bId);
    if (!a || !b || a === b || !a.im) return;
    const ma = 1 / a.im, mb = 1 / b.im, m = ma + mb;
    const cx = (a.x * ma + b.x * mb) / m, cy = (a.y * ma + b.y * mb) / m;
    const I = 1 / a.ii + ma * ((a.x - cx) ** 2 + (a.y - cy) ** 2) + 1 / b.ii + mb * ((b.x - cx) ** 2 + (b.y - cy) ** 2);
    const c = a.c, s = -a.s;
    const parts: Poly[] = [];
    for (const body of [a, b])
      for (const p of worldPolys(body)) {
        const q: Poly = [];
        for (let i = 0; i < p.length; i += 2) {
          const x = p[i] - cx, y = p[i + 1] - cy;
          q.push(c * x - s * y, s * x + c * y);
        }
        parts.push(q);
      }
    a.vx = (a.vx * ma + b.vx * mb) / m;
    a.vy = (a.vy * ma + b.vy * mb) / m;
    a.w = (a.w / a.ii + b.w / b.ii) * (1 / I);
    a.x = cx;
    a.y = cy;
    a.im = 1 / m;
    a.ii = 1 / I;
    a.mu = Math.max(a.mu, b.mu);
    a.lift = (a.lift * ma + b.lift * mb) / m;
    a.parts = parts;
    a.rad = radius(parts);
    this.man = this.man.filter((k) => k.a !== aId && k.b !== aId && k.a !== bId && k.b !== bId);
    this.bodies = this.bodies.filter((k) => k !== b);
  }

  speed(): number {
    // Measured against the base, which may be rocking (the barge).
    const o = this.bodies[0];
    let v = 0;
    for (const b of this.bodies) if (b.im) v = Math.max(v, Math.hypot(b.vx + o.w * (b.y - o.y), b.vy - o.w * (b.x - o.x)), Math.abs(b.w - o.w));
    return v;
  }

  step(wind = 0, falling = -1): void {
    const bs = this.bodies;
    const polys = bs.map(worldPolys);
    const old = new Map(this.man.map((m) => [m.key, m]));
    const next: Manifold[] = [];
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const A = bs[i], B = bs[j];
        if (!A.im && !B.im) continue;
        const dx = B.x - A.x, dy = B.y - A.y, R = A.rad + B.rad + MARGIN;
        if (dx * dx + dy * dy > R * R) continue;
        for (let p = 0; p < polys[i].length; p++)
          for (let q = 0; q < polys[j].length; q++) {
            const hit = collide(polys[i][p], polys[j][q]);
            if (!hit) continue;
            const key = ((A.id * 512 + B.id) * 64 + p) * 64 + q;
            const was = old.get(key);
            const m: Manifold = { key, a: A.id, b: B.id, nx: hit.nx, ny: hit.ny, mu: Math.sqrt(A.mu * B.mu), pts: [], A, B };
            const ca = A.c, sa = A.s, cb = B.c, sb = B.s;
            for (const h of hit.pts) {
              const rax = h.x - A.x, ray = h.y - A.y, rbx = h.x - B.x, rby = h.y - B.y;
              const o = was?.pts.find((k) => k.id === h.id);
              const ran = rax * m.ny - ray * m.nx, rbn = rbx * m.ny - rby * m.nx;
              const rat = rax * m.nx + ray * m.ny, rbt = rbx * m.nx + rby * m.ny;
              const im = A.im + B.im;
              m.pts.push({
                lax: ca * rax + sa * ray, lay: -sa * rax + ca * ray, lbx: cb * rbx + sb * rby, lby: -sb * rbx + cb * rby,
                sep: h.sep, id: h.id, pn: o?.pn ?? 0, pt: o?.pt ?? 0,
                mn: 1 / (im + A.ii * ran * ran + B.ii * rbn * rbn),
                mt: 1 / (im + A.ii * rat * rat + B.ii * rbt * rbt),
              });
            }
            next.push(m);
          }
      }
    this.man = next;
    for (let k = 0; k < SUB; k++) {
      for (const b of bs) {
        if (!b.im) continue;
        b.vy -= G * H * (1 - b.lift);
        if (b.id === falling) {
          b.vx += wind * H;
          if (b.vy < -MAX_FALL) b.vy = -MAX_FALL;
        }
        b.w *= 1 - 1.2 * H;
        b.vx *= 1 - 0.3 * H;
      }
      this.warm();
      this.solve(true);
      for (const b of bs) {
        if (!b.im && !b.vx && !b.vy && !b.w) continue;
        b.x += b.vx * H;
        b.y += b.vy * H;
        b.a += b.w * H;
        b.c = Math.cos(b.a);
        b.s = Math.sin(b.a);
      }
      this.solve(false);
    }
    // Towers come to rest instead of creeping.
    if (!bs[0].w) for (const b of bs)
      if (b.im && b.id !== falling && Math.abs(b.vx) < 0.03 && Math.abs(b.vy) < 0.03 && Math.abs(b.w) < 0.03) {
        b.vx *= 0.8;
        b.vy *= 0.8;
        b.w *= 0.8;
      }
  }

  private warm(): void {
    for (const m of this.man) {
      const { A, B } = m;
      const ca = A.c, sa = A.s, cb = B.c, sb = B.s;
      for (const p of m.pts) {
        const px = m.nx * p.pn + m.ny * p.pt, py = m.ny * p.pn - m.nx * p.pt;
        apply(A, B, ca * p.lax - sa * p.lay, sa * p.lax + ca * p.lay, cb * p.lbx - sb * p.lby, sb * p.lbx + cb * p.lby, px, py);
      }
    }
  }

  private solve(bias: boolean): void {
    for (const m of this.man) {
      const { A, B } = m;
      const ca = A.c, sa = A.s, cb = B.c, sb = B.s;
      const soft = A.im && B.im ? SOFT : SOFT_STATIC;
      const tx = m.ny, ty = -m.nx;
      for (const p of m.pts) {
        const rax = ca * p.lax - sa * p.lay, ray = sa * p.lax + ca * p.lay;
        const rbx = cb * p.lbx - sb * p.lby, rby = sb * p.lbx + cb * p.lby;
        // Both anchors were the same point (offset by start positions) when the step began.
        const dx = B.x + rbx - (A.x + rax), dy = B.y + rby - (A.y + ray);
        const s = dx * m.nx + dy * m.ny + p.sep;
        let bv = 0, ms = 1, is = 0;
        if (s > 0) bv = s / H;
        else if (bias) {
          bv = Math.max(soft.rate * (s + 0.004 < 0 ? s + 0.004 : 0), -3);
          ms = soft.mass;
          is = soft.impulse;
        }
        const vx = B.vx - B.w * rby - (A.vx - A.w * ray), vy = B.vy + B.w * rbx - (A.vy + A.w * rax);
        const vn = vx * m.nx + vy * m.ny;
        let d = -p.mn * ms * (vn + bv) - is * p.pn;
        const n = Math.max(p.pn + d, 0);
        d = n - p.pn;
        p.pn = n;
        apply(A, B, rax, ray, rbx, rby, m.nx * d, m.ny * d);
        const ux = B.vx - B.w * rby - (A.vx - A.w * ray), uy = B.vy + B.w * rbx - (A.vy + A.w * rax);
        const vt = ux * tx + uy * ty;
        const lim = m.mu * p.pn;
        const t = Math.max(-lim, Math.min(lim, p.pt - p.mt * vt));
        const e = t - p.pt;
        p.pt = t;
        apply(A, B, rax, ray, rbx, rby, tx * e, ty * e);
      }
    }
  }
}

const softness = (hz: number) => {
  const z = 8, o = 2 * Math.PI * hz, a1 = 2 * z + H * o, a2 = H * o * a1, a3 = 1 / (1 + a2);
  return { rate: o / a1, mass: a2 * a3, impulse: a3 };
};
const SOFT = softness(30);
const SOFT_STATIC = softness(60);

function apply(A: Body, B: Body, rax: number, ray: number, rbx: number, rby: number, px: number, py: number): void {
  A.vx -= A.im * px;
  A.vy -= A.im * py;
  A.w -= A.ii * (rax * py - ray * px);
  B.vx += B.im * px;
  B.vy += B.im * py;
  B.w += B.ii * (rbx * py - rby * px);
}

export function radius(parts: Poly[]): number {
  let r = 0;
  for (const p of parts) for (let i = 0; i < p.length; i += 2) r = Math.max(r, Math.hypot(p[i], p[i + 1]));
  return r;
}

export function worldPolys(b: Body): Poly[] {
  const { c, s } = b;
  return b.parts.map((p) => {
    const q = new Array<number>(p.length);
    for (let i = 0; i < p.length; i += 2) {
      q[i] = b.x + c * p[i] - s * p[i + 1];
      q[i + 1] = b.y + s * p[i] + c * p[i + 1];
    }
    return q;
  });
}

/** Largest gap between A's faces and B, and the face it's on. */
function gap(A: Poly, B: Poly): [number, number] {
  let best = -Infinity, face = 0;
  const n = A.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const ex = A[j] - A[i], ey = A[j + 1] - A[i + 1], l = Math.hypot(ex, ey);
    const nx = ey / l, ny = -ex / l;
    let d = Infinity;
    for (let k = 0; k < B.length; k += 2) d = Math.min(d, (B[k] - A[i]) * nx + (B[k + 1] - A[i + 1]) * ny);
    if (d > best) (best = d), (face = i);
  }
  return [best, face];
}

function collide(A: Poly, B: Poly): { nx: number; ny: number; pts: Array<{ x: number; y: number; sep: number; id: number }> } | null {
  const [ga, fa] = gap(A, B);
  if (ga > MARGIN) return null;
  const [gb, fb] = gap(B, A);
  if (gb > MARGIN) return null;
  const flip = gb > ga + 0.002;
  const R = flip ? B : A, I = flip ? A : B, f = flip ? fb : fa;
  const n = R.length, g = (f + 2) % n;
  const x1 = R[f], y1 = R[f + 1], x2 = R[g], y2 = R[g + 1];
  const l = Math.hypot(x2 - x1, y2 - y1), tx = (x2 - x1) / l, ty = (y2 - y1) / l, nx = ty, ny = -tx;
  // The other polygon's face that looks most directly back.
  let inc = 0, dot = Infinity;
  for (let i = 0; i < I.length; i += 2) {
    const j = (i + 2) % I.length, ex = I[j] - I[i], ey = I[j + 1] - I[i + 1], k = Math.hypot(ex, ey);
    const d = (ey / k) * nx - (ex / k) * ny;
    if (d < dot) (dot = d), (inc = i);
  }
  const j = (inc + 2) % I.length;
  let ax = I[inc], ay = I[inc + 1], bx = I[j], by = I[j + 1];
  const sa = (ax - x1) * tx + (ay - y1) * ty, sb = (bx - x1) * tx + (by - y1) * ty;
  const at = (s: number): [number, number] => {
    const u = (s - sa) / (sb - sa || 1e-9);
    return [ax + (bx - ax) * u, ay + (by - ay) * u];
  };
  const lo = Math.min(sa, sb), hi = Math.max(sa, sb);
  if (hi < 0 || lo > l) return null;
  const ends: Array<[number, number]> = [at(Math.max(0, Math.min(l, sa))), at(Math.max(0, Math.min(l, sb)))];
  const pts: Array<{ x: number; y: number; sep: number; id: number }> = [];
  ends.forEach(([x, y], k) => {
    const sep = (x - x1) * nx + (y - y1) * ny;
    if (sep <= MARGIN) pts.push({ x: x - nx * sep * 0.5, y: y - ny * sep * 0.5, sep, id: (flip ? 1000 : 0) + f * 40 + inc * 2 + k });
  });
  void bx;
  void by;
  if (!pts.length) return null;
  return { nx: flip ? -nx : nx, ny: flip ? -ny : ny, pts };
}
