// The ice (DESIGN.md §2): a block cut into cells by its grain (a relaxed Voronoi pattern). Striking a
// joint sends cracks along every grain line there; they carry on along the straightest line until their
// force runs out or they meet the edge, a crack or the item. Pieces cut off from the largest one fall
// if they touch open air. Deterministic: the same strike always gives the same cracks.

export type Pt = [number, number];

export interface Line {
  a: number;
  b: number;
  /** Cells on each side; -1 outside the block. */
  l: number;
  r: number;
}

export interface Grain {
  joints: Pt[];
  lines: Line[];
  /** Lines meeting at each joint. */
  at: number[][];
  cells: Array<{ poly: Pt[]; c: Pt; area: number; lines: number[] }>;
  outline: Pt[];
}

/** Clip a convex polygon to the side of the bisector nearer p than q; edges remember the neighbour. */
function clip(poly: Array<{ p: Pt; n: number }>, p: Pt, q: Pt, id: number): Array<{ p: Pt; n: number }> {
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[0] - p[0], ny = q[1] - p[1];
  const side = (v: Pt) => (v[0] - mx) * nx + (v[1] - my) * ny;
  const out: Array<{ p: Pt; n: number }> = [];
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length];
    const sa = side(A.p), sb = side(B.p);
    // A.n is the neighbour across edge A→B.
    if (sa <= 0) out.push(A);
    if (sa <= 0 !== sb <= 0) {
      const t = sa / (sa - sb);
      const x: Pt = [A.p[0] + (B.p[0] - A.p[0]) * t, A.p[1] + (B.p[1] - A.p[1]) * t];
      out.push(sa <= 0 ? { p: x, n: id } : { p: x, n: A.n });
    }
  }
  return out;
}

function voronoi(pts: Pt[], outline: Pt[]): Array<Array<{ p: Pt; n: number }>> {
  return pts.map((p, i) => {
    let poly = outline.map((v) => ({ p: v, n: -1 }));
    for (let j = 0; j < pts.length; j++) if (j !== i && poly.length) poly = clip(poly, p, pts[j], j);
    return poly;
  });
}

export function areaCentre(poly: Pt[]): { area: number; c: Pt } {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
    const k = x0 * y1 - x1 * y0;
    a += k;
    x += (x0 + x1) * k;
    y += (y0 + y1) * k;
  }
  return { area: Math.abs(a / 2), c: [x / (3 * a), y / (3 * a)] };
}

/** Relax the points and build the grain. Joints closer than `merge` become one. */
export function buildGrain(points: Pt[], outline: Pt[], relax = 3, merge = 0.14): Grain {
  let pts = points;
  for (let k = 0; k < relax; k++) pts = voronoi(pts, outline).map((v) => areaCentre(v.map((e) => e.p)).c);
  const raw = voronoi(pts, outline);
  const joints: Pt[] = [];
  // Every corner is given its joint once, so neighbouring cells always agree. The block's corners come
  // first, then points on its edge, so merging never pulls the edge inwards.
  const near = (p: Pt, d: number, list: Pt[]): number => {
    let best = -1;
    list.forEach((q, i) => {
      const k = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (k < d) (d = k), (best = i);
    });
    return best;
  };
  const corners: Pt[] = [];
  const onEdge: boolean[] = [];
  for (const v of raw)
    v.forEach((e, k) => {
      const edge = e.n < 0 || v[(k + v.length - 1) % v.length].n < 0;
      const i = near(e.p, 1e-6, corners);
      if (i < 0) corners.push(e.p), onEdge.push(edge);
      else if (edge) onEdge[i] = true;
    });
  for (const p of outline) joints.push(p);
  const joint = new Array<number>(corners.length);
  for (const edge of [true, false])
    corners.forEach((p, i) => {
      if (onEdge[i] !== edge) return;
      const k = near(p, merge, joints);
      joint[i] = k >= 0 ? k : joints.push(p) - 1;
    });
  const idOf = (p: Pt): number => joint[near(p, 1e-6, corners)];
  const lines: Line[] = [];
  const seen = new Map<string, number>();
  const polys = raw.map((v) => v.map((e) => ({ j: idOf(e.p), n: e.n })));
  const cells = polys.map((v, i) => {
    const ids: number[] = [], ls: number[] = [];
    v.forEach((e, k) => {
      const f = v[(k + 1) % v.length];
      if (e.j === f.j) return;
      ids.push(e.j);
      const key = `${Math.min(e.j, f.j)}_${Math.max(e.j, f.j)}`;
      let li = seen.get(key);
      if (li === undefined) {
        li = lines.length;
        seen.set(key, li);
        lines.push({ a: e.j, b: f.j, l: i, r: -1 });
      } else if (lines[li].l !== i) lines[li].r = i;
      ls.push(li);
    });
    const poly = ids.map((j) => joints[j]);
    return { poly, ...areaCentre(poly), lines: ls };
  });
  const at: number[][] = joints.map(() => []);
  lines.forEach((l, i) => (at[l.a].push(i), at[l.b].push(i)));
  return { joints, lines, at, cells, outline };
}

// ---------------------------------------------------------------- state and strikes

export interface IceRules {
  /** Item index per cell, -1 for ice. */
  item: Int8Array | number[];
  /** Force of a strike. */
  force: number;
  /** Tough lines (cost 2) and bubble joints. */
  tough: number[];
  bubbles: number[];
  /** Deep freeze: cracks heal after this many strikes (0 never). */
  heal: number;
  /** The rest shatters when this share of the ice is left (generous early, small late). */
  rest: number;
}

export interface IceState {
  /** Per line: 0 whole, else 1 + the strike number that cracked it. */
  crack: Uint8Array;
  gone: Uint8Array;
  popped: Uint8Array;
  strikes: number;
}

export interface StrikeResult {
  /** Lines cracked, with the step they crack at (for the animation and preview). */
  cracks: Array<{ line: number; from: number; step: number }>;
  /** Pieces that fell, in order. */
  chunks: number[][];
  /** Item joints struck with force left (a hit), and touched by a spent crack (safe). */
  hits: number[];
  kisses: number[];
  bursts: number[];
  healed: number[];
  /** Too little left: the rest shattered. */
  freed: boolean;
}


export class Ice {
  readonly g: Grain;
  readonly rules: IceRules;
  state: IceState;
  readonly total: number;
  private toughSet: Set<number>;
  private bubbleSet: Set<number>;
  /** Joints on an item's outline. */
  readonly itemJoint: Uint8Array;

  constructor(g: Grain, rules: IceRules) {
    this.g = g;
    this.rules = rules;
    this.toughSet = new Set(rules.tough);
    this.bubbleSet = new Set(rules.bubbles);
    this.itemJoint = new Uint8Array(g.joints.length);
    g.lines.forEach((l) => {
      if (this.isItem(l.l) || this.isItem(l.r)) this.itemJoint[l.a] = this.itemJoint[l.b] = 1;
    });
    this.total = g.cells.reduce((s, c, i) => s + (rules.item[i] < 0 ? c.area : 0), 0);
    this.state = { crack: new Uint8Array(g.lines.length), gone: new Uint8Array(g.cells.length), popped: new Uint8Array(g.joints.length), strikes: 0 };
  }

  isItem(c: number): boolean {
    return c >= 0 && this.rules.item[c] >= 0;
  }

  isIce(c: number, s = this.state): boolean {
    return c >= 0 && this.rules.item[c] < 0 && !s.gone[c];
  }

  /** A grain line a crack can still run along: ice both sides, not cracked. */
  open(i: number, s = this.state): boolean {
    const l = this.g.lines[i];
    return !s.crack[i] && this.isIce(l.l, s) && this.isIce(l.r, s);
  }

  canStrike(j: number, s = this.state): boolean {
    return !this.itemJoint[j] && this.g.at[j].some((i) => this.open(i, s));
  }

  strikable(s = this.state): number[] {
    const out: number[] = [];
    for (let j = 0; j < this.g.joints.length; j++) if (this.canStrike(j, s)) out.push(j);
    return out;
  }

  leftShare(s = this.state): number {
    let a = 0;
    this.g.cells.forEach((c, i) => this.isIce(i, s) && (a += c.area));
    return a / this.total;
  }

  clone(s = this.state): IceState {
    return { crack: s.crack.slice(), gone: s.gone.slice(), popped: s.popped.slice(), strikes: s.strikes };
  }

  /** Strike joint `j` on a copy of the state: what happens, and the new state. */
  strike(j: number, s0 = this.state, force = this.rules.force): { s: IceState; r: StrikeResult } {
    const g = this.g, s = this.clone(s0);
    const r: StrikeResult = { cracks: [], chunks: [], hits: [], kisses: [], bursts: [], healed: [], freed: false };
    s.strikes++;
    const mark = s.strikes + 1;
    // All arms advance together, one line a step.
    let arms = g.at[j].filter((i) => this.open(i, s)).map((line) => ({ from: j, line, force }));
    if (this.bubbleSet.has(j)) s.popped[j] = 1;
    for (let step = 0; arms.length && step < 60; step++) {
      const next: typeof arms = [];
      for (const arm of arms) {
        const cost = this.toughSet.has(arm.line) ? 2 : 1;
        if (!this.open(arm.line, s) || arm.force < cost) continue;
        const l = g.lines[arm.line], to = l.a === arm.from ? l.b : l.a;
        const metCrack = g.at[to].some((i) => i !== arm.line && s.crack[i] > 0);
        s.crack[arm.line] = mark;
        r.cracks.push({ line: arm.line, from: arm.from, step });
        if (this.itemJoint[to]) {
          // A spent crack only touches the item; one with force left hits it.
          (arm.force > cost ? r.hits : r.kisses).push(to);
          continue;
        }
        if (this.bubbleSet.has(to) && !s.popped[to]) {
          s.popped[to] = 1;
          r.bursts.push(to);
          for (const i of g.at[to]) if (i !== arm.line && this.open(i, s)) next.push({ from: to, line: i, force: 2 });
          continue;
        }
        // Stops at an existing crack, or at open air (nothing left to run along).
        if (metCrack) continue;
        if (g.at[to].some((i) => !this.isIce(g.lines[i].l, s) || !this.isIce(g.lines[i].r, s))) continue;
        const left = arm.force - cost;
        if (left <= 0) continue;
        const P = g.joints[arm.from], Q = g.joints[to];
        const dir = Math.atan2(Q[1] - P[1], Q[0] - P[0]);
        let best = -1, bt = Infinity, bd = 0;
        for (const i of g.at[to]) {
          if (i === arm.line || !this.open(i, s)) continue;
          const m = g.lines[i], e = g.joints[m.a === to ? m.b : m.a];
          let t = Math.abs(Math.atan2(e[1] - Q[1], e[0] - Q[0]) - dir);
          if (t > Math.PI) t = Math.PI * 2 - t;
          const d = Math.hypot(e[0], e[1]);
          if (best < 0 || t < bt - 0.087 || (Math.abs(t - bt) <= 0.087 && d > bd)) (best = i), (bt = t), (bd = d);
        }
        if (best >= 0) next.push({ from: to, line: best, force: left });
      }
      arms = next;
    }
    this.fall(s, r);
    if (this.rules.heal && !r.freed)
      for (let i = 0; i < s.crack.length; i++)
        if (s.crack[i] && mark - s.crack[i] >= this.rules.heal) {
          const l = g.lines[i];
          if (this.isIce(l.l, s) && this.isIce(l.r, s)) {
            s.crack[i] = 0;
            r.healed.push(i);
          }
        }
    return { s, r };
  }

  /** An ice cell with a side open to the air. */
  isOuter(c: number, s = this.state): boolean {
    return this.isIce(c, s) && this.g.cells[c].lines.some((li) => {
      const l = this.g.lines[li], o = l.l === c ? l.r : l.l;
      return o < 0 || s.gone[o] > 0;
    });
  }

  /** Melt one cell away (Warm Lamp). */
  melt(c: number): { s: IceState; r: StrikeResult } {
    const s = this.clone();
    const r: StrikeResult = { cracks: [], chunks: [], hits: [], kisses: [], bursts: [], healed: [], freed: false };
    s.gone[c] = 1;
    this.fall(s, r);
    return { s, r };
  }

  /** Drop every piece but the largest that touches open air, until nothing more falls. */
  private fall(s: IceState, r: StrikeResult): void {
    const g = this.g;
    for (;;) {
      const comp = new Int16Array(g.cells.length).fill(-1);
      const pieces: Array<{ cells: number[]; area: number; air: boolean }> = [];
      for (let i = 0; i < g.cells.length; i++) {
        if (comp[i] >= 0 || !this.isIce(i, s)) continue;
        const p = { cells: [i], area: 0, air: false };
        comp[i] = pieces.length;
        for (let q = 0; q < p.cells.length; q++) {
          const c = p.cells[q];
          p.area += g.cells[c].area;
          for (const li of g.cells[c].lines) {
            const l = g.lines[li], o = l.l === c ? l.r : l.l;
            if (o < 0 || s.gone[o]) p.air = true;
            else if (!s.crack[li] && this.isIce(o, s) && comp[o] < 0) (comp[o] = pieces.length), p.cells.push(o);
          }
        }
        pieces.push(p);
      }
      const big = pieces.reduce((b, p, i) => (p.area > pieces[b].area ? i : b), 0);
      const out = pieces.filter((p, i) => i !== big && p.air);
      if (!out.length) break;
      for (const p of out) {
        for (const c of p.cells) s.gone[c] = 1;
        r.chunks.push(p.cells);
      }
    }
    // Free when little is left, or when there's nothing left to strike.
    if (this.leftShare(s) <= this.rules.rest || !this.strikable(s).length) {
      const rest = g.cells.map((_, i) => i).filter((i) => this.isIce(i, s));
      for (const c of rest) s.gone[c] = 1;
      if (rest.length) r.chunks.push(rest);
      r.freed = true;
    }
  }
}

// ---------------------------------------------------------------- solver

/** Beam search for a short plan that never hits the item. Null if none within `max` strikes. */
export function solve(ice: Ice, from = ice.state, width = 24, max = 14): number[] | null {
  let beam: Array<{ s: IceState; plan: number[]; score: number }> = [{ s: from, plan: [], score: 0 }];
  for (let depth = 0; depth < max; depth++) {
    const next: typeof beam = [];
    const seen = new Set<string>();
    for (const b of beam)
      for (const j of ice.strikable(b.s)) {
        const { s, r } = ice.strike(j, b.s);
        if (r.hits.length) continue;
        const plan = [...b.plan, j];
        if (r.freed) return plan;
        const key = s.crack.join("") + s.gone.join("");
        if (seen.has(key)) continue;
        seen.add(key);
        let cracks = 0;
        for (let i = 0; i < s.crack.length; i++) if (s.crack[i] && ice.isIce(ice.g.lines[i].l, s) && ice.isIce(ice.g.lines[i].r, s)) cracks++;
        next.push({ s, plan, score: (1 - ice.leftShare(s)) * 100 + cracks * 0.7 });
      }
    if (!next.length) return null;
    beam = next.sort((a, b) => b.score - a.score).slice(0, width);
  }
  return null;
}

/** The strike to suggest now (X-ray): the solver's next, else the safe one that drops most; -1 none. */
export function bestStrike(ice: Ice): number {
  const plan = solve(ice, ice.state, 12, 12);
  if (plan) return plan[0];
  let best = -1, bs = -1;
  for (const j of ice.strikable()) {
    const x = ice.strike(j);
    if (x.r.hits.length) continue;
    const sc = (1 - ice.leftShare(x.s)) * 1000 + x.r.cracks.length;
    if (sc > bs) (bs = sc), (best = j);
  }
  return best;
}

/** A careless player: always the strike that drops the most ice now (ties: most cracks). */
export function greedy(ice: Ice, max = 40): number | null {
  let s = ice.state;
  for (let n = 1; n <= max; n++) {
    let best: IceState | null = null, bs = -1, freed = false;
    for (const j of ice.strikable(s)) {
      const x = ice.strike(j, s);
      if (x.r.hits.length) continue;
      const sc = (1 - ice.leftShare(x.s)) * 1000 + x.r.cracks.length;
      if (sc > bs) (bs = sc), (best = x.s), (freed = x.r.freed);
    }
    if (!best) return null;
    if (freed) return n;
    s = best;
  }
  return null;
}
