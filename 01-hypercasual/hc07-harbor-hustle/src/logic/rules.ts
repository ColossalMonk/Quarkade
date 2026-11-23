// Harbor Hustle rules (DESIGN.md §4). Ferries are moored nose to tail along piers; only the ferry at a
// pier's open end (the top, or either end of a double pier) can cast off, into a free berth at the dock.
// Passengers queue in order; the one at the front boards the first docked ferry of their colour with
// room, automatically, until the front can't board. A full ferry sails away and frees its berth.
//
// Pure data: rendering only reads a Board, so undo, the solver and the generator share this module.

export type LevelTag = "tutorial" | "normal" | "breather" | "tricky" | "regatta" | "daily" | "custom";

export interface FerryDef {
  /** Colour index. */
  c: number;
  /** Seats: 3 (small) or 6 (big). */
  size: 3 | 6;
  /** Under tarpaulin until it reaches its pier's open end. */
  mys?: 1;
  /** Chained with a padlock of this colour: free once a ferry of that colour has sailed away full. */
  chain?: number;
  /** Tug pair id: two neighbouring ferries with the same id leave together. */
  tug?: number;
}

export interface PierDef {
  /** Ferries, index 0 at the open (top) end. */
  f: FerryDef[];
  /** Open at both ends. */
  both?: 1;
}

export interface Pax {
  c: number;
  /** A family of two: they need two seats on the same ferry. */
  fam?: 1;
}

/** A move: pier * 2 + end (0 = top, 1 = back of a double pier). */
export type Move = number;

export interface LevelDef {
  n: number;
  piers: PierDef[];
  berths: number;
  colors: number;
  queue: Pax[];
  /** A cast-off order that never jams (from generation). */
  sol: Move[];
  d: number;
  tag: LevelTag;
}

export interface Docked {
  id: number;
  filled: number;
}

export interface Board {
  def: LevelDef;
  /** Every ferry, flat (pier by pier, top end first). */
  ferries: FerryDef[];
  /** Ferry ids still moored at each pier, index 0 at the top end. */
  piers: number[][];
  berth: Array<Docked | null>;
  queue: Pax[];
  qpos: number;
  departedByColor: number[];
  departed: number;
  undos: number;
  extra: number;
}

export type GameEvent =
  | { t: "cast"; pier: number; end: number; id: number; berth: number }
  | { t: "lift"; id: number; berth: number }
  | { t: "board"; berth: number; id: number; pax: number; seats: number }
  | { t: "depart"; berth: number; id: number };

// ---------------------------------------------------------------- setup

export function newBoard(def: LevelDef): Board {
  const ferries: FerryDef[] = [];
  const piers = def.piers.map((p) =>
    p.f.map((f) => {
      ferries.push(f);
      return ferries.length - 1;
    }),
  );
  const b: Board = {
    def,
    ferries,
    piers,
    berth: new Array(def.berths).fill(null),
    queue: def.queue.map((p) => ({ ...p })),
    qpos: 0,
    departedByColor: new Array(Math.max(1, def.colors)).fill(0),
    departed: 0,
    undos: 0,
    extra: 0,
  };
  return b;
}

export function cloneBoard(b: Board): Board {
  return {
    ...b,
    piers: b.piers.map((p) => p.slice()),
    berth: b.berth.map((d) => (d ? { ...d } : null)),
    queue: b.queue.slice(),
    departedByColor: b.departedByColor.slice(),
  };
}

export const freeBerths = (b: Board) => b.berth.filter((d) => !d).length;
export const remainingFerries = (b: Board) => b.piers.reduce((a, p) => a + p.length, 0) + b.berth.filter(Boolean).length;
export const paxLeft = (b: Board) => b.queue.length - b.qpos;

/** The ferry at a pier's end, or -1. */
export function endFerry(b: Board, pier: number, end: number): number {
  const q = b.piers[pier];
  if (!q.length) return -1;
  if (end === 1 && !b.def.piers[pier].both) return -1;
  return end === 1 ? q[q.length - 1] : q[0];
}

export function isChained(b: Board, id: number): boolean {
  const c = b.ferries[id].chain;
  return c !== undefined && b.departedByColor[c] === 0;
}

/** The ferries that leave if this end is tapped (one, or a tug pair). Empty if it can't go now. */
export function castGroup(b: Board, pier: number, end: number): number[] {
  const id = endFerry(b, pier, end);
  if (id < 0 || isChained(b, id)) return [];
  const q = b.piers[pier];
  const group = [id];
  const tug = b.ferries[id].tug;
  if (tug !== undefined) {
    const next = end === 1 ? q[q.length - 2] : q[1];
    if (next !== undefined && b.ferries[next].tug === tug) {
      if (isChained(b, next)) return [];
      group.push(next);
    }
  }
  return freeBerths(b) >= group.length ? group : [];
}

export function legalMoves(b: Board): Move[] {
  const out: Move[] = [];
  b.piers.forEach((_, p) => {
    if (castGroup(b, p, 0).length) out.push(p * 2);
    if (b.def.piers[p].both && b.piers[p].length > 1 && castGroup(b, p, 1).length) out.push(p * 2 + 1);
  });
  return out;
}

// ---------------------------------------------------------------- boarding

function dock(b: Board, id: number): number {
  const i = b.berth.findIndex((d) => !d);
  b.berth[i] = { id, filled: 0 };
  return i;
}

/** The berth the front passenger would board, or -1. */
export function frontBerth(b: Board): number {
  const p = b.queue[b.qpos];
  if (!p) return -1;
  const need = p.fam ? 2 : 1;
  return b.berth.findIndex((d) => !!d && b.ferries[d.id].c === p.c && b.ferries[d.id].size - d.filled >= need);
}

/** Board passengers from the front while they can; full ferries sail away. */
export function boardAll(b: Board, ev?: GameEvent[]): void {
  for (;;) {
    const i = frontBerth(b);
    if (i < 0) return;
    const d = b.berth[i]!;
    const seats = b.queue[b.qpos].fam ? 2 : 1;
    d.filled += seats;
    ev?.push({ t: "board", berth: i, id: d.id, pax: b.qpos, seats });
    b.qpos++;
    if (d.filled >= b.ferries[d.id].size) {
      b.berth[i] = null;
      b.departed++;
      b.departedByColor[b.ferries[d.id].c]++;
      ev?.push({ t: "depart", berth: i, id: d.id });
    }
  }
}

/** Cast off from a pier's end. Returns false (and changes nothing) if it can't go. */
export function applyMove(b: Board, m: Move, ev?: GameEvent[]): boolean {
  const pier = Math.floor(m / 2);
  const end = m % 2;
  if (!b.piers[pier]) return false;
  const group = castGroup(b, pier, end);
  if (!group.length) return false;
  const q = b.piers[pier];
  for (const id of group) {
    if (end === 1) q.pop();
    else q.shift();
    const berth = dock(b, id);
    ev?.push({ t: "cast", pier, end, id, berth });
  }
  boardAll(b, ev);
  return true;
}

// ---------------------------------------------------------------- power-ups

export function canExtraBerth(b: Board): boolean {
  return !isWon(b);
}

export function addBerth(b: Board, ev?: GameEvent[]): void {
  b.berth.push(null);
  b.extra++;
  boardAll(b, ev);
}

/** Crane: lift any moored ferry straight to a free berth. */
export function crane(b: Board, id: number, ev?: GameEvent[]): boolean {
  if (!freeBerths(b)) return false;
  const pier = b.piers.findIndex((q) => q.includes(id));
  if (pier < 0) return false;
  b.piers[pier].splice(b.piers[pier].indexOf(id), 1);
  const berth = dock(b, id);
  ev?.push({ t: "lift", id, berth });
  boardAll(b, ev);
  return true;
}

/** Megaphone: up to 3 passengers further down the queue who fit a docked ferry come to the front. */
export function megaphone(b: Board, ev?: GameEvent[]): number {
  const room = new Map<number, number>();
  for (const d of b.berth) if (d) room.set(b.ferries[d.id].c, (room.get(b.ferries[d.id].c) ?? 0) + b.ferries[d.id].size - d.filled);
  const picked: number[] = [];
  for (let i = b.qpos + 1; i < b.queue.length && picked.length < 3; i++) {
    const p = b.queue[i];
    const need = p.fam ? 2 : 1;
    if ((room.get(p.c) ?? 0) >= need) {
      room.set(p.c, room.get(p.c)! - need);
      picked.push(i);
    }
  }
  if (!picked.length) return 0;
  const moved = picked.map((i) => b.queue[i]);
  const rest = b.queue.filter((_, i) => i >= b.qpos && !picked.includes(i));
  b.queue = [...b.queue.slice(0, b.qpos), ...moved, ...rest];
  boardAll(b, ev);
  return picked.length;
}

// ---------------------------------------------------------------- state checks

export function isWon(b: Board): boolean {
  return b.qpos >= b.queue.length && b.berth.every((d) => !d) && b.piers.every((q) => !q.length);
}

/** Jammed: nothing can cast off and the front passenger can't board. */
export function isJammed(b: Board): boolean {
  return !isWon(b) && frontBerth(b) < 0 && legalMoves(b).length === 0;
}

/** A canonical key for the solver. */
export function stateKey(b: Board): string {
  const piers = b.piers.map((q) => (q.length ? `${q[0]}.${q.length}` : "-")).join(",");
  const berths = b.berth.map((d) => (d ? `${d.id}.${d.filled}` : "_")).join(",");
  return `${piers}|${berths}|${b.qpos}`;
}
