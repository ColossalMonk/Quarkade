// Catnap Shuffle rules (DESIGN.md §4). Sleeping cats lie along a row or a column of a grid and slide
// only along their length, any distance. A mouse runs out by itself the moment every tile between it
// and its hole (in the wall at the end of its row or column) is free. Each slide stirs the cat; a cat
// slid more than its limit (2, or 1 for a kitten) wakes up and the level is lost. Cushions put a
// cat back into deep sleep; a robot vacuum steps along its track after every slide.
//
// Pure data: rendering only reads a Board, so undo, the solver and the generator share this module.

export type LevelTag = "tutorial" | "normal" | "breather" | "tricky" | "big" | "daily" | "custom";

/** Direction: 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export interface CatDef {
  x: number;
  y: number;
  /** 0 lies along a row (slides left/right), 1 along a column (slides up/down). */
  axis: 0 | 1;
  /** Tiles along its length. */
  len: number;
  /** Big cat: two tiles wide. */
  wide?: 1;
  /** Kitten: a light sleeper (wakes on its second slide). */
  kit?: 1;
  /** Breed index (looks only). */
  b: number;
}

export interface MouseDef {
  cell: number;
  /** The way to its hole. */
  dir: Dir;
}

export interface LevelDef {
  n: number;
  w: number;
  h: number;
  /** Furniture tiles (never move). */
  furniture: number[];
  cats: CatDef[];
  mice: MouseDef[];
  cushions?: number[];
  /** Robot vacuum: a straight track of tiles, where it starts on it, and which way it heads. */
  vacuum?: { track: number[]; at: number; step: 1 | -1 };
  /** Shortest number of slides that wakes no cat. */
  par: number;
  /** A solution that wakes no cat: [cat, distance] pairs (distance signed along the cat's axis). */
  sol: Array<[number, number]>;
  d: number;
  tag: LevelTag;
}

export interface Board {
  def: LevelDef;
  /** Top-left tile of each cat. */
  x: number[];
  y: number[];
  /** Slides since the cat was last in deep sleep. */
  stir: number[];
  /** Extra slides allowed for every cat (the easier version). */
  bonus: number;
  /** Cats lifted out by the Basket. */
  gone: boolean[];
  out: boolean[];
  vac: number;
  vacStep: 1 | -1;
  /** A cat that woke up (-1 none). */
  woke: number;
  moves: number;
  undos: number;
  /** Cheese Lure: mice may turn corners. */
  lure: boolean;
}

export type GameEvent =
  | { t: "slide"; cat: number; from: [number, number]; to: [number, number] }
  | { t: "cushion"; cat: number }
  | { t: "stir"; cat: number; left: number }
  | { t: "wake"; cat: number }
  | { t: "vacuum"; from: number; to: number }
  | { t: "run"; mouse: number; path: number[] }
  | { t: "lift"; cat: number };

// ---------------------------------------------------------------- setup

export function newBoard(def: LevelDef): Board {
  const v = def.vacuum;
  return {
    def,
    x: def.cats.map((c) => c.x),
    y: def.cats.map((c) => c.y),
    stir: def.cats.map(() => 0),
    bonus: 0,
    gone: def.cats.map(() => false),
    out: def.mice.map(() => false),
    vac: v ? v.at : -1,
    vacStep: v ? v.step : 1,
    woke: -1,
    moves: 0,
    undos: 0,
    lure: false,
  };
}

export function cloneBoard(b: Board): Board {
  return { ...b, x: b.x.slice(), y: b.y.slice(), stir: b.stir.slice(), gone: b.gone.slice(), out: b.out.slice() };
}

export const limitOf = (b: Board, c: number) => (b.def.cats[c].kit ? 1 : 2) + b.bonus;
export const slidesLeft = (b: Board, c: number) => Math.max(0, limitOf(b, c) - b.stir[c]);

/** Tiles a cat covers at a given top-left. */
export function catCells(def: LevelDef, c: number, x: number, y: number): number[] {
  const cat = def.cats[c];
  const wide = cat.wide ? 2 : 1;
  const cells: number[] = [];
  for (let i = 0; i < cat.len; i++)
    for (let j = 0; j < wide; j++) {
      const cx = cat.axis === 0 ? x + i : x + j;
      const cy = cat.axis === 0 ? y + j : y + i;
      cells.push(cy * def.w + cx);
    }
  return cells;
}

/** Which tile is taken by what: -1 free, -2 furniture, -3 vacuum, -4 a mouse, otherwise a cat id. */
export function occupancy(b: Board): Int16Array {
  const def = b.def;
  const occ = new Int16Array(def.w * def.h).fill(-1);
  for (const f of def.furniture) occ[f] = -2;
  def.mice.forEach((m, i) => {
    if (!b.out[i]) occ[m.cell] = -4;
  });
  if (b.vac >= 0 && def.vacuum) occ[def.vacuum.track[b.vac]] = -3;
  def.cats.forEach((_, c) => {
    if (b.gone[c]) return;
    for (const cell of catCells(def, c, b.x[c], b.y[c])) occ[cell] = c;
  });
  return occ;
}

/** How far a cat can slide each way along its axis: [back, forward] (both ≥ 0). */
export function slideRange(b: Board, c: number, occ = occupancy(b)): [number, number] {
  const def = b.def;
  const cat = def.cats[c];
  const wide = cat.wide ? 2 : 1;
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < def.w && y < def.h && (occ[y * def.w + x] === -1 || occ[y * def.w + x] === c);
  const fits = (d: number) => {
    for (let i = 0; i < cat.len; i++)
      for (let j = 0; j < wide; j++) {
        const x = cat.axis === 0 ? b.x[c] + i + d : b.x[c] + j;
        const y = cat.axis === 0 ? b.y[c] + j : b.y[c] + i + d;
        if (!free(x, y)) return false;
      }
    return true;
  };
  let back = 0;
  while (fits(-(back + 1))) back++;
  let fwd = 0;
  while (fits(fwd + 1)) fwd++;
  return [back, fwd];
}

// ---------------------------------------------------------------- mice

/** The tiles from a mouse to the wall (its hole), or null if something is in the way. */
export function mouseLine(b: Board, i: number, occ = occupancy(b)): number[] | null {
  const def = b.def;
  const m = def.mice[i];
  let x = m.cell % def.w;
  let y = Math.floor(m.cell / def.w);
  const path: number[] = [m.cell];
  for (;;) {
    x += DX[m.dir];
    y += DY[m.dir];
    if (x < 0 || y < 0 || x >= def.w || y >= def.h) return path;
    const cell = y * def.w + x;
    if (occ[cell] !== -1) return null;
    path.push(cell);
  }
}

/** Cheese Lure: any free path from the mouse to its hole's wall tile, or null. */
function mousePath(b: Board, i: number, occ: Int16Array): number[] | null {
  const def = b.def;
  const m = def.mice[i];
  // The hole is at the wall edge in the mouse's direction, on the mouse's own row/column.
  const mx = m.cell % def.w;
  const my = Math.floor(m.cell / def.w);
  const exit = m.dir === 0 ? mx : m.dir === 1 ? my * def.w + def.w - 1 : m.dir === 2 ? (def.h - 1) * def.w + mx : my * def.w;
  const prev = new Map<number, number>([[m.cell, -1]]);
  const queue = [m.cell];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === exit) {
      const path: number[] = [];
      for (let c = cur; c !== -1; c = prev.get(c)!) path.unshift(c);
      return path;
    }
    const cx = cur % def.w;
    const cy = Math.floor(cur / def.w);
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= def.w || ny >= def.h) continue;
      const nc = ny * def.w + nx;
      if (prev.has(nc) || occ[nc] !== -1) continue;
      prev.set(nc, cur);
      queue.push(nc);
    }
  }
  return null;
}

/** Let every mouse whose way is clear run out. */
function runMice(b: Board, ev?: GameEvent[]): void {
  for (let pass = 0; pass < 2; pass++) {
    b.def.mice.forEach((_, i) => {
      if (b.out[i]) return;
      const occ = occupancy(b);
      occ[b.def.mice[i].cell] = -1;
      const path = mouseLine(b, i, occ) ?? (b.lure ? mousePath(b, i, occ) : null);
      if (!path) return;
      b.out[i] = true;
      ev?.push({ t: "run", mouse: i, path });
    });
  }
}

// ---------------------------------------------------------------- the vacuum

function stepVacuum(b: Board, ev?: GameEvent[]): void {
  const v = b.def.vacuum;
  if (!v || b.vac < 0) return;
  const occ = occupancy(b);
  const tryStep = (s: 1 | -1) => {
    const next = b.vac + s;
    if (next < 0 || next >= v.track.length) return false;
    if (occ[v.track[next]] !== -1) return false;
    ev?.push({ t: "vacuum", from: v.track[b.vac], to: v.track[next] });
    b.vac = next;
    return true;
  };
  if (tryStep(b.vacStep)) return;
  b.vacStep = b.vacStep === 1 ? -1 : 1;
  tryStep(b.vacStep);
}

// ---------------------------------------------------------------- moves

/** Slide a cat by a signed distance along its axis. Returns false if it can't. */
export function slide(b: Board, c: number, dist: number, ev?: GameEvent[]): boolean {
  if (dist === 0 || b.gone[c] || b.woke >= 0) return false;
  const [back, fwd] = slideRange(b, c);
  if (dist < -back || dist > fwd) return false;
  const cat = b.def.cats[c];
  const from: [number, number] = [b.x[c], b.y[c]];
  if (cat.axis === 0) b.x[c] += dist;
  else b.y[c] += dist;
  b.moves++;
  ev?.push({ t: "slide", cat: c, from, to: [b.x[c], b.y[c]] });
  const cushions = b.def.cushions ?? [];
  if (cushions.length && catCells(b.def, c, b.x[c], b.y[c]).some((cell) => cushions.includes(cell))) {
    b.stir[c] = 0;
    ev?.push({ t: "cushion", cat: c });
  } else {
    b.stir[c]++;
    if (b.stir[c] > limitOf(b, c)) {
      b.woke = c;
      ev?.push({ t: "wake", cat: c });
      return true;
    }
    ev?.push({ t: "stir", cat: c, left: slidesLeft(b, c) });
  }
  stepVacuum(b, ev);
  runMice(b, ev);
  return true;
}

/** Ad: the woken cat curls back up in deep sleep. */
export function calm(b: Board): void {
  if (b.woke < 0) return;
  b.stir[b.woke] = 0;
  b.woke = -1;
  runMice(b);
}

/** Lullaby: a cat's sleep meter refills. */
export function lullaby(b: Board, c: number): void {
  b.stir[c] = 0;
}

/** Basket: a cat is lifted out of the room. */
export function lift(b: Board, c: number, ev?: GameEvent[]): boolean {
  if (b.gone[c]) return false;
  b.gone[c] = true;
  ev?.push({ t: "lift", cat: c });
  runMice(b, ev);
  return true;
}

/** Cheese Lure: mice may turn corners from now on. */
export function lure(b: Board, ev?: GameEvent[]): void {
  b.lure = true;
  runMice(b, ev);
}

/** Run the mice once at the start (a custom board might already be open). */
export function settle(b: Board, ev?: GameEvent[]): void {
  runMice(b, ev);
}

export const isWon = (b: Board) => b.out.every(Boolean);
export const isWoken = (b: Board) => b.woke >= 0;

/** Every slide that wakes no cat: [cat, distance]. */
export function safeMoves(b: Board): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const occ = occupancy(b);
  b.def.cats.forEach((cat, c) => {
    if (b.gone[c]) return;
    const [back, fwd] = slideRange(b, c, occ);
    const cushions = b.def.cushions ?? [];
    for (let d = -back; d <= fwd; d++) {
      if (d === 0) continue;
      // A slide is safe if the cat has a slide left, or if it lands on a cushion.
      if (slidesLeft(b, c) > 0) out.push([c, d]);
      else if (cushions.length) {
        const nx = cat.axis === 0 ? b.x[c] + d : b.x[c];
        const ny = cat.axis === 0 ? b.y[c] : b.y[c] + d;
        if (catCells(b.def, c, nx, ny).some((cell) => cushions.includes(cell))) out.push([c, d]);
      }
    }
  });
  return out;
}

/** A canonical key for the solver. */
export function stateKey(b: Board): string {
  let s = "";
  for (let c = 0; c < b.x.length; c++) s += b.gone[c] ? "_," : `${b.x[c]}.${b.y[c]}.${b.stir[c]},`;
  return `${s}|${b.vac}.${b.vacStep}|${b.out.map((o) => (o ? 1 : 0)).join("")}`;
}
