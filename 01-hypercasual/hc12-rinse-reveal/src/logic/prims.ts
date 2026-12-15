// Shape primitives (shared with Shave & Shape's shape library): an object is a short list of
// primitives combined with union, subtraction and intersection, in a unit space (about -1..1, y up).
// Only the sign of the result decides inside or outside.

export type Prim =
  | { t: "c"; x: number; y: number; r: number }
  | { t: "e"; x: number; y: number; rx: number; ry: number; a?: number }
  | { t: "b"; x: number; y: number; w: number; h: number; r?: number; a?: number }
  | { t: "p"; pts: number[]; r?: number }
  | { t: "k"; x1: number; y1: number; x2: number; y2: number; r: number };

/** "+" union, "-" subtract, "&" intersect; k > 0 makes a smooth union. */
export type Op = Prim & { op?: "+" | "-" | "&"; k?: number };


// ---------------------------------------------------------------- primitives

export const C = (x: number, y: number, r: number, op?: Op["op"], k?: number): Op => ({ t: "c", x, y, r, op, k });
export const E = (x: number, y: number, rx: number, ry: number, a = 0, op?: Op["op"], k?: number): Op => ({ t: "e", x, y, rx, ry, a, op, k });
export const B = (x: number, y: number, w: number, h: number, r = 0, a = 0, op?: Op["op"], k?: number): Op => ({ t: "b", x, y, w, h, r, a, op, k });
export const P = (pts: number[], r = 0, op?: Op["op"], k?: number): Op => ({ t: "p", pts, r, op, k });
export const K = (x1: number, y1: number, x2: number, y2: number, r: number, op?: Op["op"], k?: number): Op => ({ t: "k", x1, y1, x2, y2, r, op, k });

/** A star (or sun) polygon with n points. */
export function starPts(x: number, y: number, n: number, r1: number, r2: number, a0 = Math.PI / 2): number[] {
  const pts: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = a0 + (i * Math.PI) / n;
    const r = i % 2 ? r2 : r1;
    pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return pts;
}

/** Mirror a list of ops across x = 0 (for building symmetric shapes from one half). */
export function mirror(ops: Op[]): Op[] {
  return ops.map((o) => {
    switch (o.t) {
      case "c":
        return { ...o, x: -o.x };
      case "e":
        return { ...o, x: -o.x, a: -(o.a ?? 0) };
      case "b":
        return { ...o, x: -o.x, a: -(o.a ?? 0) };
      case "k":
        return { ...o, x1: -o.x1, x2: -o.x2 };
      case "p": {
        const pts: number[] = [];
        for (let i = o.pts.length - 2; i >= 0; i -= 2) pts.push(-o.pts[i], o.pts[i + 1]);
        return { ...o, pts };
      }
    }
  });
}

export const both = (ops: Op[]): Op[] => [...ops, ...mirror(ops)];
export const deg = (d: number) => (d * Math.PI) / 180;

// ---------------------------------------------------------------- distance functions

function sdPoly(px: number, py: number, v: number[]): number {
  const n = v.length / 2;
  let d = (px - v[0]) ** 2 + (py - v[1]) ** 2;
  let s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const ax = v[i * 2], ay = v[i * 2 + 1], bx = v[j * 2], by = v[j * 2 + 1];
    const ex = bx - ax, ey = by - ay;
    const wx = px - ax, wy = py - ay;
    const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    const dx = wx - ex * h, dy = wy - ey * h;
    d = Math.min(d, dx * dx + dy * dy);
    const c1 = py >= ay, c2 = py < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

function rot(px: number, py: number, a: number): [number, number] {
  if (!a) return [px, py];
  const c = Math.cos(a), s = Math.sin(a);
  return [c * px + s * py, -s * px + c * py];
}

function sdPrim(p: Prim, x: number, y: number): number {
  switch (p.t) {
    case "c":
      return Math.hypot(x - p.x, y - p.y) - p.r;
    case "e": {
      const [u, v] = rot(x - p.x, y - p.y, p.a ?? 0);
      const k = Math.hypot(u / p.rx, v / p.ry);
      return (k - 1) * Math.min(p.rx, p.ry);
    }
    case "b": {
      const [u, v] = rot(x - p.x, y - p.y, p.a ?? 0);
      const r = p.r ?? 0;
      const qx = Math.abs(u) - p.w + r, qy = Math.abs(v) - p.h + r;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    }
    case "p":
      return sdPoly(x, y, p.pts) - (p.r ?? 0);
    case "k": {
      const ex = p.x2 - p.x1, ey = p.y2 - p.y1;
      const wx = x - p.x1, wy = y - p.y1;
      const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
      return Math.hypot(wx - ex * h, wy - ey * h) - p.r;
    }
  }
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

/** Signed distance (approximate) of a list of ops at a point: negative inside. */
export function evalOps(ops: Op[], x: number, y: number): number {
  let d = Infinity;
  for (const o of ops) {
    const v = sdPrim(o, x, y);
    const op = o.op ?? "+";
    if (op === "+") d = o.k && d !== Infinity ? smin(d, v, o.k) : Math.min(d, v);
    else if (op === "-") d = Math.max(d, -v);
    else d = Math.max(d, v);
  }
  return d;
}

