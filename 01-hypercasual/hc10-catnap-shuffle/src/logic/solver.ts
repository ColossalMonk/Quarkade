// Catnap Shuffle solver (DESIGN.md §5): breadth-first search over cat positions, sleep meters, the
// vacuum and which mice are out, using only slides that wake no cat. It gives par (the shortest
// solution), the Whisker Hint (from the board as it is now) and the difficulty rating (traps).
//
// Cats only ever slide along their own lane, so the search stores each cat as one offset along its
// lane in a small typed array and builds one occupancy grid per state; the rules are the same as
// rules.ts (the selftest replays every plan through rules.ts to make sure).

import type { Board, LevelDef } from "./rules.ts";
import { DX, DY, isWon } from "./rules.ts";

export interface SolveResult {
  plan: Array<[number, number]> | null;
  nodes: number;
  /** The search hit its node limit before finishing. */
  capped: boolean;
}

/** A room prepared for fast search. */
interface Fast {
  w: number;
  h: number;
  n: number;
  /** Per cat: the tiles of each of its 1-2 lanes, in order along the lane. */
  lanes: number[][][];
  len: number[];
  limit: number[];
  /** Per cat and offset: whether it covers a cushion there. */
  cushion: boolean[][];
  base: Int16Array;
  mice: number[];
  /** Per mouse: the tiles from beside it to the wall. */
  lines: number[][];
  track: number[];
}

const FIXED = -2;

function prepare(def: LevelDef, bonus: number): Fast {
  const w = def.w;
  const lanes: number[][][] = [];
  const len: number[] = [];
  const limit: number[] = [];
  const cushion: boolean[][] = [];
  const cush = new Set(def.cushions ?? []);
  def.cats.forEach((cat) => {
    const wide = cat.wide ? 2 : 1;
    const ls: number[][] = [];
    for (let j = 0; j < wide; j++) {
      const lane: number[] = [];
      if (cat.axis === 0) for (let x = 0; x < def.w; x++) lane.push((cat.y + j) * w + x);
      else for (let y = 0; y < def.h; y++) lane.push(y * w + cat.x + j);
      ls.push(lane);
    }
    lanes.push(ls);
    len.push(cat.len);
    limit.push((cat.kit ? 1 : 2) + bonus);
    const along = cat.axis === 0 ? def.w : def.h;
    const cu: boolean[] = [];
    for (let o = 0; o + cat.len <= along; o++) cu.push(ls.some((lane) => lane.slice(o, o + cat.len).some((c) => cush.has(c))));
    cushion.push(cu);
  });
  const base = new Int16Array(def.w * def.h).fill(-1);
  for (const f of def.furniture) base[f] = FIXED;
  const lines = def.mice.map((m) => {
    const out: number[] = [];
    let x = (m.cell % w) + DX[m.dir];
    let y = Math.floor(m.cell / w) + DY[m.dir];
    while (x >= 0 && y >= 0 && x < def.w && y < def.h) {
      out.push(y * w + x);
      x += DX[m.dir];
      y += DY[m.dir];
    }
    return out;
  });
  return { w, h: def.h, n: def.cats.length, lanes, len, limit, cushion, base, mice: def.mice.map((m) => m.cell), lines, track: def.vacuum?.track ?? [] };
}

/** Search state: per cat [offset, stir] (offset -1 = lifted out), then vacuum index, vacuum step (0/1), mice-out bits. */
type S = Int16Array;

function offsetOf(def: LevelDef, b: Board, c: number): number {
  return def.cats[c].axis === 0 ? b.x[c] : b.y[c];
}

function fromBoard(f: Fast, b: Board): S {
  const s = new Int16Array(f.n * 2 + 3);
  for (let c = 0; c < f.n; c++) {
    s[c * 2] = b.gone[c] ? -1 : offsetOf(b.def, b, c);
    s[c * 2 + 1] = b.stir[c];
  }
  s[f.n * 2] = b.vac;
  s[f.n * 2 + 1] = b.vacStep === 1 ? 1 : 0;
  let bits = 0;
  b.out.forEach((o, i) => (bits |= o ? 1 << i : 0));
  s[f.n * 2 + 2] = bits;
  return s;
}

function occupancyOf(f: Fast, s: S): Int16Array {
  const occ = Int16Array.from(f.base);
  const bits = s[f.n * 2 + 2];
  f.mice.forEach((cell, i) => {
    if (!(bits & (1 << i))) occ[cell] = FIXED - 2;
  });
  const vac = s[f.n * 2];
  if (vac >= 0 && f.track.length) occ[f.track[vac]] = FIXED - 1;
  for (let c = 0; c < f.n; c++) {
    const o = s[c * 2];
    if (o < 0) continue;
    for (const lane of f.lanes[c]) for (let i = 0; i < f.len[c]; i++) occ[lane[o + i]] = c;
  }
  return occ;
}

/** After a slide: the vacuum steps, then every mouse with a clear line runs out. Mutates s and occ. */
function settleState(f: Fast, s: S, occ: Int16Array): void {
  const vi = f.n * 2;
  if (s[vi] >= 0 && f.track.length) {
    const tryStep = (step: number) => {
      const next = s[vi] + step;
      if (next < 0 || next >= f.track.length || occ[f.track[next]] !== -1) return false;
      occ[f.track[s[vi]]] = -1;
      s[vi] = next;
      occ[f.track[next]] = FIXED - 1;
      return true;
    };
    const step = s[vi + 1] ? 1 : -1;
    if (!tryStep(step)) {
      s[vi + 1] = s[vi + 1] ? 0 : 1;
      tryStep(-step);
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < f.mice.length; i++) {
      if (s[vi + 2] & (1 << i)) continue;
      if (f.lines[i].every((cell) => occ[cell] === -1)) {
        s[vi + 2] |= 1 << i;
        occ[f.mice[i]] = -1;
      }
    }
  }
}

const allOut = (f: Fast, s: S) => s[f.n * 2 + 2] === (1 << f.mice.length) - 1;
function keyOf(s: S): string {
  let k = "";
  for (let i = 0; i < s.length; i++) k += String.fromCharCode(s[i] + 2);
  return k;
}

/** Every safe slide from a state: [cat, distance, resulting state]. */
function expand(f: Fast, s: S): Array<[number, number, S]> {
  const occ = occupancyOf(f, s);
  const out: Array<[number, number, S]> = [];
  for (let c = 0; c < f.n; c++) {
    const o = s[c * 2];
    if (o < 0) continue;
    const lanes = f.lanes[c];
    const L = f.len[c];
    const free = (cell: number) => occ[cell] === -1 || occ[cell] === c;
    let back = 0;
    while (o - back - 1 >= 0 && lanes.every((lane) => free(lane[o - back - 1]))) back++;
    let fwd = 0;
    while (o + L + fwd < lanes[0].length && lanes.every((lane) => free(lane[o + L + fwd]))) fwd++;
    for (let d = -back; d <= fwd; d++) {
      if (!d) continue;
      const no = o + d;
      const onCushion = f.cushion[c][no];
      const stir = onCushion ? 0 : s[c * 2 + 1] + 1;
      if (stir > f.limit[c]) continue;
      const ns = Int16Array.from(s);
      ns[c * 2] = no;
      ns[c * 2 + 1] = stir;
      const nocc = Int16Array.from(occ);
      for (const lane of lanes) {
        for (let i = 0; i < L; i++) nocc[lane[o + i]] = -1;
        for (let i = 0; i < L; i++) nocc[lane[no + i]] = c;
      }
      settleState(f, ns, nocc);
      out.push([c, d, ns]);
    }
  }
  return out;
}

export function solve(start: Board, maxNodes = 150000): SolveResult {
  if (isWon(start)) return { plan: [], nodes: 0, capped: false };
  if (start.woke >= 0) return { plan: null, nodes: 0, capped: false };
  const f = prepare(start.def, start.bonus);
  const s0 = fromBoard(f, start);
  const seen = new Set<string>([keyOf(s0)]);
  // Parent links instead of copied paths.
  const states: S[] = [s0];
  const parent: number[] = [-1];
  const move: Array<[number, number]> = [[-1, 0]];
  let frontier = [0];
  let nodes = 0;
  while (frontier.length) {
    const next: number[] = [];
    for (const i of frontier) {
      for (const [c, d, ns] of expand(f, states[i])) {
        if (++nodes > maxNodes) return { plan: null, nodes, capped: true };
        const k = keyOf(ns);
        if (seen.has(k)) continue;
        seen.add(k);
        states.push(ns);
        parent.push(i);
        move.push([c, d]);
        const j = states.length - 1;
        if (allOut(f, ns)) {
          const plan: Array<[number, number]> = [];
          for (let x = j; x > 0; x = parent[x]) plan.unshift(move[x]);
          return { plan, nodes, capped: false };
        }
        next.push(j);
      }
    }
    frontier = next;
  }
  return { plan: null, nodes, capped: false };
}

/** The next slide from here (Whisker Hint), or null if the room can't be cleared without waking a cat. */
export function nextMove(b: Board): [number, number] | null {
  const r = solve(b, 300000);
  return r.plan && r.plan.length ? r.plan[0] : null;
}

/** How many cats a solution slides at least twice. */
export function twiceMoved(plan: Array<[number, number]>): number {
  const n = new Map<number, number>();
  for (const [c] of plan) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n.values()].filter((k) => k >= 2).length;
}

/** Share of the first slides after which the room can no longer be cleared without waking a cat. */
export function trapRate(b: Board, maxNodes = 8000): number {
  const f = prepare(b.def, b.bonus);
  const s0 = fromBoard(f, b);
  // A spread of at most 8 first slides is enough for a rating.
  const all = expand(f, s0);
  const step = Math.max(1, Math.ceil(all.length / 8));
  const firsts = all.filter((_, i) => i % step === 0);
  if (!firsts.length) return 0;
  let traps = 0;
  let tried = 0;
  for (const [, , ns] of firsts) {
    if (allOut(f, ns)) {
      tried++;
      continue;
    }
    // A small search from the resulting state.
    const seen = new Set<string>([keyOf(ns)]);
    let frontier = [ns];
    let nodes = 0;
    let found = false;
    let capped = false;
    while (frontier.length && !found && !capped) {
      const next: S[] = [];
      for (const s of frontier) {
        for (const [, , t] of expand(f, s)) {
          if (++nodes > maxNodes) {
            capped = true;
            break;
          }
          if (allOut(f, t)) {
            found = true;
            break;
          }
          const k = keyOf(t);
          if (!seen.has(k)) {
            seen.add(k);
            next.push(t);
          }
        }
        if (found || capped) break;
      }
      frontier = next;
    }
    if (capped) continue;
    tried++;
    if (!found) traps++;
  }
  return tried ? traps / tried : 0;
}

/** Shortest safe solution length from a room as defined (for the generator); -1 if none (or too big). */
export function parOf(def: LevelDef, maxNodes: number): { plan: Array<[number, number]> | null; capped: boolean } {
  const b: Board = {
    def,
    x: def.cats.map((c) => c.x),
    y: def.cats.map((c) => c.y),
    stir: def.cats.map(() => 0),
    bonus: 0,
    gone: def.cats.map(() => false),
    out: def.mice.map(() => false),
    vac: def.vacuum ? def.vacuum.at : -1,
    vacStep: def.vacuum ? def.vacuum.step : 1,
    woke: -1,
    moves: 0,
    undos: 0,
    lure: false,
  };
  const r = solve(b, maxNodes);
  return { plan: r.plan, capped: r.capped };
}

/**
 * The arrangements furthest from solved (for the generator). Cats keep their lanes, so a room's
 * arrangements form a graph in which every slide can be slid back. This explores it from the room as
 * placed (up to `cap` arrangements), then measures each one's distance, ignoring sleep, to the nearest
 * arrangement where every mouse's line is clear. Returns cat offsets along their lanes, furthest first.
 */
export function furthestArrangements(def: LevelDef, cap: number): Array<{ offsets: number[]; dist: number }> {
  const f = prepare(def, 0);
  const n = f.n;
  const start = new Int16Array(n);
  for (let c = 0; c < n; c++) start[c] = def.cats[c].axis === 0 ? def.cats[c].x : def.cats[c].y;
  const states: Int16Array[] = [start];
  const index = new Map<string, number>([[keyOf(start), 0]]);
  const adj: number[][] = [[]];
  const solved: number[] = [];
  const baseOcc = Int16Array.from(f.base);
  f.mice.forEach((cell) => (baseOcc[cell] = FIXED - 2));
  for (let i = 0; i < states.length; i++) {
    const st = states[i];
    const occ = Int16Array.from(baseOcc);
    for (let c = 0; c < n; c++) for (const lane of f.lanes[c]) for (let k = 0; k < f.len[c]; k++) occ[lane[st[c] + k]] = c;
    if (f.lines.every((line) => line.every((cell) => occ[cell] === -1))) solved.push(i);
    if (states.length >= cap) continue;
    for (let c = 0; c < n; c++) {
      const o = st[c];
      const lanes = f.lanes[c];
      const L = f.len[c];
      const free = (cell: number) => occ[cell] === -1 || occ[cell] === c;
      for (const dir of [-1, 1]) {
        for (let d = dir; ; d += dir) {
          const lead = dir < 0 ? o + d : o + L - 1 + d;
          if (lead < 0 || lead >= lanes[0].length) break;
          if (!lanes.every((lane) => free(lane[lead]))) break;
          const ns = Int16Array.from(st);
          ns[c] = o + d;
          const k = keyOf(ns);
          let j = index.get(k);
          if (j === undefined) {
            if (states.length >= cap) continue;
            j = states.length;
            index.set(k, j);
            states.push(ns);
            adj.push([]);
          }
          adj[i].push(j);
        }
      }
    }
  }
  if (!solved.length) return [];
  const dist = new Int32Array(states.length).fill(-1);
  let frontier = solved;
  for (const x of frontier) dist[x] = 0;
  while (frontier.length) {
    const next: number[] = [];
    for (const i of frontier) for (const j of adj[i]) if (dist[j] < 0) {
      dist[j] = dist[i] + 1;
      next.push(j);
    }
    frontier = next;
  }
  const out: Array<{ offsets: number[]; dist: number }> = [];
  states.forEach((st, i) => {
    if (dist[i] > 0) out.push({ offsets: Array.from(st), dist: dist[i] });
  });
  return out.sort((a, b) => b.dist - a.dist);
}
