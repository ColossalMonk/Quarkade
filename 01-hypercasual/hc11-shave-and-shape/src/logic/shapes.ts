// Target shapes (DESIGN.md §2, §5): each shape is a short list of primitives combined with union,
// subtraction and intersection, in a unit space (about -1..1, y up). Only the sign of the result
// matters (inside or outside); distances for the safe band come from the carving grid's own
// distance transform. Shapes are text data, so the 48 shelf soaps and the extras cost a few KB.

export type Prim =
  | { t: "c"; x: number; y: number; r: number }
  | { t: "e"; x: number; y: number; rx: number; ry: number; a?: number }
  | { t: "b"; x: number; y: number; w: number; h: number; r?: number; a?: number }
  | { t: "p"; pts: number[]; r?: number }
  | { t: "k"; x1: number; y1: number; x2: number; y2: number; r: number };

/** "+" union, "-" subtract, "&" intersect; k > 0 makes a smooth union. */
export type Op = Prim & { op?: "+" | "-" | "&"; k?: number };

export interface ShapeDef {
  id: string;
  /** Everyday name for the shelf label (English; translated through `soap_<id>` keys). */
  name: string;
  icon: string;
  ops: Op[];
  /** Optional holes, punched only on levels with the Holes special. */
  holes?: Op[];
  /** Symmetric about x = 0 (so the mirror blade can be used). */
  sym?: boolean;
}

// ---------------------------------------------------------------- primitives

const C = (x: number, y: number, r: number, op?: Op["op"], k?: number): Op => ({ t: "c", x, y, r, op, k });
const E = (x: number, y: number, rx: number, ry: number, a = 0, op?: Op["op"], k?: number): Op => ({ t: "e", x, y, rx, ry, a, op, k });
const B = (x: number, y: number, w: number, h: number, r = 0, a = 0, op?: Op["op"], k?: number): Op => ({ t: "b", x, y, w, h, r, a, op, k });
const P = (pts: number[], r = 0, op?: Op["op"], k?: number): Op => ({ t: "p", pts, r, op, k });
const K = (x1: number, y1: number, x2: number, y2: number, r: number, op?: Op["op"], k?: number): Op => ({ t: "k", x1, y1, x2, y2, r, op, k });

/** A star (or sun) polygon with n points. */
function starPts(x: number, y: number, n: number, r1: number, r2: number, a0 = Math.PI / 2): number[] {
  const pts: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = a0 + (i * Math.PI) / n;
    const r = i % 2 ? r2 : r1;
    pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return pts;
}

/** Mirror a list of ops across x = 0 (for building symmetric shapes from one half). */
function mirror(ops: Op[]): Op[] {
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

const both = (ops: Op[]): Op[] => [...ops, ...mirror(ops)];
const deg = (d: number) => (d * Math.PI) / 180;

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

// ---------------------------------------------------------------- the shelves (6 x 8)

export const SHELF_SHAPES: ShapeDef[][] = [
  // Garden
  [
    { id: "leaf", name: "Leaf", icon: "🍃", ops: [C(0.42, -0.42, 1.1), C(-0.42, 0.42, 1.1, "&"), K(-0.55, -0.55, -0.88, -0.88, 0.07)] },
    {
      id: "tulip", name: "Tulip", icon: "🌷",
      ops: [P([-0.5, 0.15, -0.55, 0.85, -0.25, 0.55, 0, 0.9, 0.25, 0.55, 0.55, 0.85, 0.5, 0.15], 0.04), C(0, 0.2, 0.52), K(0, -0.2, 0, -0.95, 0.09), E(0.26, -0.6, 0.3, 0.12, deg(35))],
      holes: [C(0, 0.22, 0.11, "-")],
    },
    {
      id: "daisy", name: "Daisy", icon: "🌼", sym: true,
      ops: [C(0, 0, 0.34), ...Array.from({ length: 6 }, (_, i) => E(Math.cos(Math.PI / 2 + (i * Math.PI) / 3) * 0.56, Math.sin(Math.PI / 2 + (i * Math.PI) / 3) * 0.56, 0.38, 0.22, Math.PI / 2 + (i * Math.PI) / 3))],
      holes: [C(0, 0, 0.14, "-")],
    },
    { id: "mushroom", name: "Mushroom", icon: "🍄", sym: true, ops: [E(0, 0.1, 0.92, 0.75), B(0, 0.55, 1, 0.45, 0, 0, "&"), B(0, -0.36, 0.34, 0.5, 0.14)], holes: [C(-0.35, 0.45, 0.1, "-"), C(0.3, 0.6, 0.09, "-")] },
    { id: "acorn", name: "Acorn", icon: "🌰", sym: true, ops: [E(0, -0.2, 0.5, 0.62), E(0, 0.35, 0.66, 0.3), K(0, 0.55, 0.06, 0.9, 0.07)] },
    {
      id: "bee", name: "Bee", icon: "🐝",
      ops: [E(0, -0.1, 0.62, 0.42), C(-0.22, 0.45, 0.3), C(0.25, 0.45, 0.3), C(0.72, -0.05, 0.27), P([-0.58, 0.05, -0.95, -0.1, -0.58, -0.25])],
      holes: [C(-0.22, 0.47, 0.1, "-"), C(0.25, 0.47, 0.1, "-")],
    },
    { id: "snail", name: "Snail", icon: "🐌", ops: [C(-0.12, 0.15, 0.56), K(-0.8, -0.45, 0.62, -0.45, 0.17), K(0.6, -0.42, 0.74, -0.02, 0.15), K(0.66, -0.05, 0.56, 0.36, 0.07), K(0.8, -0.05, 0.94, 0.32, 0.07)], holes: [C(-0.12, 0.15, 0.18, "-")] },
    {
      id: "butterfly", name: "Butterfly", icon: "🦋", sym: true,
      ops: [...both([E(-0.47, 0.3, 0.46, 0.33, deg(30)), E(-0.37, -0.38, 0.34, 0.26, deg(-30))]), K(0, -0.62, 0, 0.48, 0.1), ...both([K(0, 0.45, -0.25, 0.85, 0.06)])],
      holes: both([C(-0.5, 0.32, 0.12, "-")]),
    },
  ],
  // Seaside
  [
    { id: "fish", name: "Fish", icon: "🐟", ops: [E(-0.12, 0, 0.7, 0.45), P([0.45, 0, 0.95, 0.48, 0.95, -0.48], 0.05)], holes: [C(-0.45, 0.1, 0.1, "-")] },
    {
      id: "shell", name: "Shell", icon: "🐚", sym: true,
      ops: [C(0, -0.55, 1.25), P([-0.22, -0.62, -0.95, 0.5, 0.95, 0.5, 0.22, -0.62], 0, "&"), ...[-0.72, -0.36, 0, 0.36, 0.72].map((x) => C(x, 0.62 - Math.abs(x) * 0.18, 0.2)), B(0, -0.62, 0.36, 0.18, 0.06)],
    },
    { id: "starfish", name: "Starfish", icon: "⭐", sym: true, ops: [P(starPts(0, -0.05, 5, 0.98, 0.42), 0.08)], holes: [C(0, -0.05, 0.14, "-")] },
    { id: "whale", name: "Whale", icon: "🐋", ops: [E(-0.18, -0.1, 0.78, 0.48), K(0.4, -0.05, 0.72, 0.3, 0.14), E(0.62, 0.5, 0.28, 0.12, deg(30)), E(0.92, 0.38, 0.12, 0.26, deg(-20))], holes: [C(-0.6, 0.02, 0.09, "-")] },
    {
      id: "crab", name: "Crab", icon: "🦀", sym: true,
      ops: [E(0, -0.15, 0.56, 0.38), ...both([K(-0.4, 0.05, -0.68, 0.38, 0.1), C(-0.72, 0.52, 0.23), K(-0.45, -0.32, -0.85, -0.6, 0.08), K(-0.25, -0.45, -0.55, -0.85, 0.08)])],
      holes: both([C(-0.72, 0.55, 0.08, "-")]),
    },
    {
      id: "octopus", name: "Octopus", icon: "🐙", sym: true,
      ops: [E(0, 0.35, 0.58, 0.55), ...both([K(-0.4, 0.0, -0.8, -0.8, 0.12), K(-0.15, -0.05, -0.28, -0.88, 0.12)])],
      holes: both([C(-0.22, 0.38, 0.1, "-")]),
    },
    {
      id: "anchor", name: "Anchor", icon: "⚓", sym: true,
      ops: [C(0, -0.1, 0.8), C(0, -0.1, 0.57, "-"), B(0, -0.5, 1, 0.42, 0, 0, "&"), K(0, 0.7, 0, -0.72, 0.12), K(-0.42, 0.48, 0.42, 0.48, 0.1), C(0, 0.78, 0.22), ...both([P([-0.78, -0.02, -0.98, 0.12, -0.62, 0.2])])],
      holes: [C(0, 0.78, 0.08, "-")],
    },
    { id: "seahorse", name: "Seahorse", icon: "🌊", ops: [C(0.02, 0.58, 0.26), K(0.15, 0.58, 0.58, 0.46, 0.1), E(0, 0.05, 0.3, 0.46, deg(10)), K(0.05, -0.32, -0.05, -0.74, 0.15), K(-0.05, -0.76, 0.28, -0.86, 0.1), E(-0.3, 0.08, 0.13, 0.27)], holes: [C(0.06, 0.62, 0.07, "-")] },
  ],
  // Pets
  [
    { id: "cat", name: "Cat", icon: "🐱", sym: true, ops: [C(0, -0.08, 0.66), ...both([P([-0.62, 0.15, -0.55, 0.92, -0.12, 0.5], 0.04)])], holes: both([E(-0.25, 0.0, 0.08, 0.12, 0, "-")]) },
    { id: "puppy", name: "Puppy", icon: "🐶", sym: true, ops: [E(0, 0, 0.55, 0.6), ...both([E(-0.62, 0.02, 0.2, 0.44, deg(-18))]), E(0, -0.42, 0.32, 0.26)], holes: both([C(-0.22, 0.12, 0.08, "-")]) },
    { id: "bunny", name: "Bunny", icon: "🐰", sym: true, ops: [C(0, -0.32, 0.52), ...both([E(-0.24, 0.5, 0.16, 0.46, deg(-10))])], holes: both([C(-0.2, -0.25, 0.08, "-")]) },
    { id: "duckling", name: "Duckling", icon: "🐥", ops: [E(0.08, -0.38, 0.72, 0.44), C(-0.35, 0.32, 0.36), P([-0.62, 0.42, -0.97, 0.3, -0.62, 0.18], 0.03), P([0.66, -0.3, 0.98, 0.12, 0.55, -0.05], 0.04)], holes: [C(-0.38, 0.4, 0.08, "-")] },
    { id: "hamster", name: "Hamster", icon: "🐹", sym: true, ops: [E(0, -0.12, 0.76, 0.62), ...both([C(-0.48, 0.45, 0.19)])], holes: both([C(-0.28, 0.02, 0.08, "-")]) },
    { id: "turtle", name: "Turtle", icon: "🐢", ops: [E(0, -0.15, 0.7, 0.62), B(0, 0.4, 1, 0.55, 0, 0, "&"), K(0.55, -0.08, 0.8, -0.02, 0.13), C(0.84, 0.0, 0.2), B(-0.4, -0.26, 0.14, 0.17, 0.06), B(0.36, -0.26, 0.14, 0.17, 0.06), P([-0.6, -0.06, -0.95, -0.18, -0.6, -0.26], 0.03)], holes: [C(0, 0.12, 0.14, "-")] },
    { id: "parrot", name: "Parrot", icon: "🦜", ops: [E(0, 0, 0.36, 0.6, deg(-15)), C(0.12, 0.55, 0.3), P([0.36, 0.66, 0.62, 0.5, 0.36, 0.34], 0.04), P([-0.05, -0.45, -0.32, -0.97, 0.12, -0.97], 0.03)], holes: [C(0.14, 0.62, 0.07, "-")] },
    {
      id: "hedgehog", name: "Hedgehog", icon: "🦔",
      ops: [E(0, -0.18, 0.76, 0.5), C(0.86, -0.28, 0.1), ...Array.from({ length: 7 }, (_, i) => {
        const a = deg(160 - i * 22);
        return P([Math.cos(a + 0.18) * 0.6, -0.18 + Math.sin(a + 0.18) * 0.42, Math.cos(a) * 0.92, -0.18 + Math.sin(a) * 0.72, Math.cos(a - 0.18) * 0.6, -0.18 + Math.sin(a - 0.18) * 0.42]);
      })],
      holes: [C(0.5, -0.12, 0.07, "-")],
    },
  ],
  // Sweet Treats
  [
    { id: "cupcake", name: "Cupcake", icon: "🧁", sym: true, ops: [P([-0.55, -0.1, 0.55, -0.1, 0.4, -0.92, -0.4, -0.92], 0.03), C(-0.36, 0.06, 0.3), C(0.36, 0.06, 0.3), C(0, 0.26, 0.38), C(0, 0.6, 0.22), C(0, 0.86, 0.12)] },
    { id: "icecream", name: "Ice Cream", icon: "🍦", sym: true, ops: [P([-0.4, -0.05, 0.4, -0.05, 0, -0.97], 0.03), C(0, 0.22, 0.46), C(0, 0.66, 0.3)], holes: [C(0, 0.22, 0.12, "-")] },
    { id: "donut", name: "Donut", icon: "🍩", sym: true, ops: [C(0, 0, 0.9), C(0, 0, 0.32, "-")] },
    { id: "lollipop", name: "Lollipop", icon: "🍭", sym: true, ops: [C(0, 0.32, 0.62), K(0, -0.2, 0, -0.97, 0.08)], holes: [C(0, 0.32, 0.18, "-")] },
    { id: "cherries", name: "Cherries", icon: "🍒", ops: [C(-0.42, -0.5, 0.32), C(0.36, -0.55, 0.32), K(-0.42, -0.22, 0.04, 0.72, 0.09), K(0.36, -0.26, 0.04, 0.72, 0.09), E(0.32, 0.76, 0.28, 0.11, deg(18))] },
    { id: "pear", name: "Pear", icon: "🍐", sym: true, ops: [C(0, -0.35, 0.56), C(0, 0.22, 0.36, "+", 0.35), K(0, 0.5, 0.1, 0.88, 0.06)], holes: [C(0, -0.35, 0.14, "-")] },
    { id: "strawberry", name: "Strawberry", icon: "🍓", sym: true, ops: [C(-0.3, 0.22, 0.46), C(0.3, 0.22, 0.46), P([-0.7, 0.1, 0.7, 0.1, 0, -0.95], 0.06, "+", 0.25), P(starPts(0, 0.66, 5, 0.38, 0.16), 0.02)] },
    { id: "cookie", name: "Cookie", icon: "🍪", ops: [C(0, 0, 0.88), C(0.78, 0.55, 0.32, "-"), C(0.98, 0.12, 0.26, "-")], holes: [C(-0.3, -0.2, 0.12, "-"), C(0.15, 0.3, 0.1, "-")] },
  ],
  // Sky
  [
    { id: "moon", name: "Moon", icon: "🌙", ops: [C(0, 0, 0.88), C(0.42, 0.26, 0.7, "-")] },
    { id: "star", name: "Star", icon: "🌟", sym: true, ops: [P(starPts(0, -0.05, 5, 0.98, 0.46), 0.05)], holes: [P(starPts(0, -0.05, 5, 0.3, 0.14), 0, "-")] },
    { id: "cloud", name: "Cloud", icon: "☁️", ops: [C(-0.52, -0.12, 0.36), C(0.02, 0.12, 0.5), C(0.52, -0.08, 0.4), B(0, -0.28, 0.8, 0.22, 0.2, 0, "+", 0.15)] },
    { id: "rainbow", name: "Rainbow", icon: "🌈", sym: true, ops: [C(0, -0.45, 0.98), C(0, -0.45, 0.52, "-"), B(0, 0.3, 1.1, 0.75, 0, 0, "&"), ...both([C(-0.76, -0.42, 0.24)])] },
    { id: "sun", name: "Sun", icon: "☀️", sym: true, ops: [C(0, 0, 0.5), P(starPts(0, 0, 8, 0.98, 0.5, Math.PI / 2), 0.04)], holes: [C(0, 0, 0.16, "-")] },
    { id: "rocket", name: "Rocket", icon: "🚀", sym: true, ops: [E(0, 0.12, 0.33, 0.8), ...both([P([-0.3, -0.25, -0.62, -0.78, -0.22, -0.6], 0.03)]), P([-0.16, -0.6, 0.16, -0.6, 0, -0.97], 0.02)], holes: [C(0, 0.3, 0.13, "-")] },
    { id: "planet", name: "Ringed Planet", icon: "🪐", ops: [C(0, 0, 0.56), E(0, 0, 0.98, 0.2, deg(-20))] },
    { id: "comet", name: "Comet", icon: "☄️", ops: [C(0.45, 0.42, 0.36), P([0.18, 0.66, -0.95, -0.72, 0.7, 0.16], 0.02, "+", 0.2)], holes: [C(0.45, 0.42, 0.12, "-")] },
  ],
  // Legends
  [
    {
      id: "dragon", name: "Dragon", icon: "🐉",
      ops: [E(0, -0.25, 0.48, 0.3), K(0.3, -0.1, 0.55, 0.42, 0.13), E(0.72, 0.5, 0.24, 0.15, deg(-15)), P([0.66, 0.6, 0.7, 0.86, 0.8, 0.62]), P([-0.12, -0.05, -0.62, 0.78, 0.05, 0.45, 0.28, 0.08], 0.03), K(-0.42, -0.35, -0.82, -0.6, 0.1), P([-0.78, -0.5, -0.98, -0.78, -0.7, -0.72]), K(-0.25, -0.48, -0.3, -0.78, 0.08), K(0.22, -0.48, 0.26, -0.78, 0.08)],
      holes: [C(0.74, 0.54, 0.05, "-")],
    },
    { id: "unicorn", name: "Unicorn", icon: "🦄", ops: [E(0, -0.05, 0.42, 0.62, deg(-25)), E(0.36, -0.52, 0.26, 0.22), P([0.0, 0.5, 0.42, 0.98, 0.18, 0.42], 0.02), P([-0.2, 0.48, -0.12, 0.82, 0.06, 0.52]), ...[0.35, 0.05, -0.25, -0.55].map((y, i) => C(-0.42 - i * 0.03, y, 0.18))], holes: [C(0.08, 0.15, 0.07, "-")] },
    { id: "crown", name: "Crown", icon: "👑", sym: true, ops: [B(0, -0.5, 0.82, 0.24, 0.06), P([-0.82, -0.4, -0.82, 0.5, -0.42, 0.08, 0, 0.72, 0.42, 0.08, 0.82, 0.5, 0.82, -0.4], 0.03), C(0, 0.8, 0.12), ...both([C(-0.82, 0.58, 0.12)])], holes: [C(0, -0.5, 0.1, "-"), ...both([C(-0.45, -0.5, 0.08, "-")])] },
    {
      id: "castle", name: "Castle", icon: "🏰", sym: true,
      ops: [B(0, -0.45, 0.6, 0.45), ...both([B(-0.68, -0.25, 0.22, 0.65), B(-0.68, 0.46, 0.08, 0.08), B(-0.88, 0.46, 0.06, 0.08), B(-0.48, 0.46, 0.06, 0.08), B(-0.3, 0.06, 0.08, 0.08)]), B(0, 0.06, 0.1, 0.08), K(0, 0.05, 0, 0.6, 0.04), P([0, 0.62, 0.32, 0.52, 0, 0.42])],
      holes: [B(0, -0.7, 0.16, 0.22, 0.14, 0, "-")],
    },
    { id: "phoenix", name: "Phoenix", icon: "🔥", sym: true, ops: [E(0, 0.05, 0.22, 0.48), C(0, 0.58, 0.2), P([0, 0.78, -0.08, 0.98, 0.08, 0.98]), ...both([P([-0.15, 0.25, -0.98, 0.72, -0.55, 0.1, -0.85, 0.15, -0.2, -0.2], 0.02)]), P([-0.18, -0.35, 0, -0.98, 0.18, -0.35], 0.02), ...both([P([-0.1, -0.4, -0.4, -0.92, -0.02, -0.6])])] },
    { id: "mermaid", name: "Mermaid Tail", icon: "🧜", ops: [E(-0.05, 0.45, 0.3, 0.5, deg(10)), K(0.02, 0.05, 0.12, -0.45, 0.2), K(0.12, -0.45, 0.02, -0.62, 0.12), P([0.02, -0.6, -0.65, -0.95, -0.15, -0.7, 0.05, -0.75, 0.6, -0.92, 0.2, -0.55], 0.03)] },
    { id: "griffin", name: "Griffin", icon: "🦅", ops: [E(-0.05, -0.25, 0.55, 0.32), K(0.22, -0.12, 0.5, 0.1, 0.16), C(0.55, 0.15, 0.24), P([0.72, 0.2, 0.95, 0.06, 0.7, 0.04]), P([0.2, -0.05, -0.5, 0.92, -0.2, 0.2, -0.65, 0.48, -0.3, -0.08], 0.03), K(-0.45, -0.45, -0.5, -0.85, 0.08), K(0.35, -0.45, 0.42, -0.85, 0.08), K(-0.5, -0.2, -0.86, 0.08, 0.09), C(-0.9, 0.12, 0.12)], holes: [C(0.6, 0.2, 0.06, "-")] },
    { id: "luckycat", name: "Lucky Cat", icon: "🐈", ops: [E(0, -0.38, 0.55, 0.5), C(0, 0.32, 0.42), P([-0.4, 0.42, -0.36, 0.92, -0.08, 0.68]), P([0.4, 0.42, 0.36, 0.92, 0.08, 0.68]), K(0.42, -0.15, 0.68, 0.45, 0.12), C(0.7, 0.55, 0.15)], holes: [C(-0.15, 0.35, 0.06, "-"), C(0.15, 0.35, 0.06, "-")] },
  ],
];

// ---------------------------------------------------------------- extras (breathers, showpieces, endless levels)

export const EXTRA_SHAPES: ShapeDef[] = [
  { id: "square", name: "Square", icon: "⬜", sym: true, ops: [B(0, 0, 0.8, 0.8, 0.1)], holes: [C(0, 0, 0.3, "-")] },
  { id: "circle", name: "Circle", icon: "⚪", sym: true, ops: [C(0, 0, 0.9)], holes: [C(0, 0, 0.35, "-")] },
  { id: "heart", name: "Heart", icon: "❤️", sym: true, ops: [C(-0.42, 0.3, 0.48), C(0.42, 0.3, 0.48), P([-0.86, 0.15, 0.86, 0.15, 0, -0.92], 0.05, "+", 0.2)], holes: [C(0, 0.12, 0.18, "-")] },
  { id: "triangle", name: "Triangle", icon: "🔺", sym: true, ops: [P([-0.95, -0.75, 0.95, -0.75, 0, 0.9], 0.08)], holes: [C(0, -0.2, 0.2, "-")] },
  { id: "diamond", name: "Diamond", icon: "💎", sym: true, ops: [P([-0.95, 0.3, -0.55, 0.75, 0.55, 0.75, 0.95, 0.3, 0, -0.95], 0.04)] },
  { id: "oval", name: "Oval", icon: "🥚", sym: true, ops: [E(0, 0, 0.62, 0.92)], holes: [E(0, 0, 0.2, 0.35, 0, "-")] },
  { id: "hexagon", name: "Hexagon", icon: "⬡", sym: true, ops: [P(starPts(0, 0, 3, 0.95, 0.95, 0), 0.05)], holes: [P(starPts(0, 0, 3, 0.35, 0.35, 0), 0, "-")] },
  { id: "plus", name: "Plus", icon: "➕", sym: true, ops: [B(0, 0, 0.9, 0.3, 0.08), B(0, 0, 0.3, 0.9, 0.08)] },
  { id: "arrow", name: "Arrow", icon: "➡️", ops: [B(-0.35, 0, 0.6, 0.2, 0.05), P([0.2, 0.62, 0.95, 0, 0.2, -0.62], 0.04)] },
  { id: "bell", name: "Bell", icon: "🔔", sym: true, ops: [E(0, 0.15, 0.55, 0.65), B(0, -0.4, 0.85, 0.15, 0.1, 0, "+", 0.3), C(0, -0.65, 0.15), C(0, 0.85, 0.12)] },
  { id: "house", name: "House", icon: "🏠", sym: true, ops: [B(0, -0.4, 0.68, 0.52, 0.04), P([-0.95, 0.08, 0, 0.92, 0.95, 0.08], 0.04), B(0.48, 0.55, 0.12, 0.25)], holes: [B(0, -0.6, 0.16, 0.3, 0.05, 0, "-")] },
  { id: "pine", name: "Pine Tree", icon: "🌲", sym: true, ops: [P([-0.85, -0.45, 0.85, -0.45, 0, 0.2], 0.04), P([-0.65, 0.02, 0.65, 0.02, 0, 0.62], 0.04), P([-0.45, 0.42, 0.45, 0.42, 0, 0.95], 0.04), B(0, -0.7, 0.15, 0.27)] },
  { id: "umbrella", name: "Umbrella", icon: "☂️", sym: true, ops: [C(0, 0.0, 0.95), B(0, 0.5, 1, 0.5, 0, 0, "&"), K(0, 0.05, 0, -0.75, 0.07), K(0, -0.75, 0.25, -0.82, 0.07), K(0.3, -0.82, 0.3, -0.62, 0.07)] },
  { id: "drop", name: "Drop", icon: "💧", sym: true, ops: [C(0, -0.32, 0.62), P([-0.55, -0.1, 0.55, -0.1, 0, 0.95], 0.03, "+", 0.25)], holes: [C(-0.15, -0.35, 0.15, "-")] },
  { id: "apple", name: "Apple", icon: "🍎", sym: true, ops: [C(-0.32, -0.12, 0.58), C(0.32, -0.12, 0.58), K(0, 0.4, 0.08, 0.85, 0.06), E(0.32, 0.72, 0.25, 0.1, deg(20))] },
  { id: "bone", name: "Bone", icon: "🦴", sym: true, ops: [B(0, 0, 0.62, 0.17), ...both([C(-0.7, 0.2, 0.22), C(-0.7, -0.2, 0.22)])] },
  { id: "bolt", name: "Lightning", icon: "⚡", ops: [P([0.15, 0.95, -0.6, -0.05, -0.05, -0.05, -0.25, -0.95, 0.6, 0.15, 0.05, 0.15], 0.04)] },
  { id: "note", name: "Music Note", icon: "🎵", ops: [E(-0.3, -0.6, 0.35, 0.26, deg(-20)), K(0.02, -0.55, 0.02, 0.8, 0.07), P([0, 0.85, 0.55, 0.55, 0.55, 0.3, 0.0, 0.55], 0.03)] },
  { id: "ghost", name: "Ghost", icon: "👻", sym: true, ops: [C(0, 0.25, 0.62), B(0, -0.3, 0.62, 0.55), ...[-0.42, 0, 0.42].map((x) => C(x, -0.85, 0.2, "-"))], holes: both([E(-0.22, 0.3, 0.09, 0.15, 0, "-")]) },
  { id: "flower", name: "Flower", icon: "🌸", sym: true, ops: [C(0, 0, 0.3), ...Array.from({ length: 5 }, (_, i) => C(Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 5) * 0.55, Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 5) * 0.55, 0.36))], holes: [C(0, 0, 0.14, "-")] },
  { id: "clover", name: "Clover", icon: "☘️", ops: [C(-0.3, 0.2, 0.34), C(0.3, 0.2, 0.34), C(0, 0.62, 0.34), K(0, 0.1, 0.25, -0.9, 0.07)] },
  { id: "gem", name: "Gem", icon: "🔷", sym: true, ops: [P(starPts(0, 0, 4, 0.95, 0.95, Math.PI / 2), 0.04)], holes: [P(starPts(0, 0, 4, 0.3, 0.3, Math.PI / 2), 0, "-")] },
  { id: "cactus", name: "Cactus", icon: "🌵", sym: true, ops: [B(0, -0.05, 0.22, 0.9, 0.22), K(-0.55, 0.45, -0.55, 0.05, 0.16), K(-0.55, 0.05, -0.1, 0.05, 0.16), K(0.55, 0.6, 0.55, 0.2, 0.16), K(0.55, 0.2, 0.1, 0.2, 0.16)] },
  { id: "bulb", name: "Light Bulb", icon: "💡", sym: true, ops: [C(0, 0.25, 0.62), B(0, -0.5, 0.26, 0.35, 0.08, 0, "+", 0.3)], holes: [C(0, 0.25, 0.2, "-")] },
];

export const ALL_SHAPES: ShapeDef[] = [...SHELF_SHAPES.flat(), ...EXTRA_SHAPES];

/**
 * Side outlines for Turn the bar: wide, simple profiles seen from above once the bar has tipped over
 * (x across the bar, y from the near face to the far one). Never named in the game.
 */
export const SIDE_SHAPES: ShapeDef[] = [
  { id: "side_dome", name: "Dome", icon: "◗", sym: true, ops: [E(0, -0.55, 0.95, 1.35), B(0, 0.1, 1, 0.9, 0, 0, "&")] },
  { id: "side_pillow", name: "Pillow", icon: "▢", sym: true, ops: [B(0, 0, 0.95, 0.72, 0.36)] },
  { id: "side_lozenge", name: "Lozenge", icon: "⬭", sym: true, ops: [E(0, 0, 0.95, 0.62)] },
  { id: "side_wedge", name: "Wedge", icon: "◢", ops: [P([-0.95, -0.7, 0.95, -0.7, 0.95, 0.05, -0.95, 0.7], 0.08)] },
  { id: "side_wave", name: "Wave", icon: "〰", ops: [B(0, -0.35, 0.95, 0.4, 0.1), C(-0.48, 0.12, 0.42, "+", 0.2), C(0.42, 0.18, 0.46, "+", 0.2)] },
  { id: "side_arch", name: "Arch", icon: "⌒", sym: true, ops: [B(0, 0, 0.95, 0.72, 0.18), E(0, -0.75, 0.42, 0.62, 0, "-")] },
  { id: "side_boat", name: "Boat", icon: "⛵", sym: true, ops: [P([-0.95, 0.55, 0.95, 0.55, 0.58, -0.6, -0.58, -0.6], 0.08)] },
  { id: "side_steps", name: "Steps", icon: "▟", ops: [B(0, -0.45, 0.95, 0.32, 0.06), B(-0.3, 0.1, 0.65, 0.3, 0.06), B(-0.6, 0.58, 0.35, 0.25, 0.06)] },
];
const BY_ID = new Map([...ALL_SHAPES, ...SIDE_SHAPES].map((s) => [s.id, s]));

export function shapeById(id: string): ShapeDef | undefined {
  return BY_ID.get(id);
}

// ---------------------------------------------------------------- made shapes (endless variety)

/** A small seeded generator so made shapes don't need forge's Rng (keeps this module standalone). */
function mulberry(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    let t = (s = (s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A made shape from a seed: a union of rounded primitives, a superformula blob or a mirrored doodle. */
export function madeShape(seed: number): ShapeDef {
  const r = mulberry(seed);
  const kind = Math.floor(r() * 3);
  const ops: Op[] = [];
  let sym = false;
  if (kind === 0) {
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * 0.9, y = (r() - 0.5) * 0.9;
      const pick = Math.floor(r() * 3);
      if (pick === 0) ops.push(C(x, y, 0.3 + r() * 0.3, "+", 0.15));
      else if (pick === 1) ops.push(B(x, y, 0.25 + r() * 0.35, 0.2 + r() * 0.3, 0.08 + r() * 0.1, r() * Math.PI, "+", 0.15));
      else ops.push(K(x, y, x + (r() - 0.5) * 1.2, y + (r() - 0.5) * 1.2, 0.18 + r() * 0.12, "+", 0.15));
    }
  } else if (kind === 1) {
    // Superformula blob as a polygon.
    const m = 2 + Math.floor(r() * 5), n1 = 0.6 + r() * 1.4, n2 = 0.6 + r() * 1.6, n3 = n2;
    const pts: number[] = [];
    let max = 0;
    const raw: number[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const t1 = Math.abs(Math.cos((m * a) / 4)) ** n2, t2 = Math.abs(Math.sin((m * a) / 4)) ** n3;
      const rr = (t1 + t2) ** (-1 / n1);
      raw.push(rr);
      max = Math.max(max, rr);
    }
    raw.forEach((rr, i) => {
      const a = (i / 72) * Math.PI * 2;
      const k = 0.35 + 0.6 * (rr / max);
      pts.push(Math.cos(a) * k, Math.sin(a) * k);
    });
    ops.push(P(pts, 0.02));
    sym = m % 2 === 0;
  } else {
    // Mirrored doodle: one half from a few bumps, mirrored.
    const half: Op[] = [C(-0.25, 0, 0.45)];
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) half.push(C(-0.2 - r() * 0.55, (r() - 0.5) * 1.4, 0.18 + r() * 0.2, "+", 0.12));
    ops.push(...both(half));
    sym = true;
  }
  return { id: `made:${seed}`, name: "Mystery Shape", icon: "✨", ops, sym, holes: [C(0, 0, 0.13, "-")] };
}

/** Any shape id, including made ones ("made:<seed>"). */
export function resolveShape(id: string): ShapeDef {
  if (id.startsWith("made:")) return madeShape(Number(id.slice(5)));
  return shapeById(id) ?? EXTRA_SHAPES[0];
}
