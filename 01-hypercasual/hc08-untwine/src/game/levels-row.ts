// Pack row format, shared by the game and the pack builder: the level without its number, with hooks
// and strings packed into plain number arrays.

import type { HookDef, LevelDef, LevelTag } from "../logic/rules.ts";

export interface PackRow {
  w: number;
  h: number;
  /** Holes. */
  o: number[];
  /** Lamp posts. */
  p?: number[];
  /** Hook start points. */
  k: number[];
  /** Nailed hook ids. */
  nl?: number[];
  /** Padlocks: [hook, colour]. */
  lk?: Array<[number, number]>;
  /** Strings: [colour, ...hook ids]. */
  s: number[][];
  m: number;
  sol: number[];
  d: number;
  tag: LevelTag;
}

export function fromRow(n: number, r: PackRow): LevelDef {
  const hooks: HookDef[] = r.k.map((at) => ({ at }));
  for (const k of r.nl ?? []) hooks[k].nail = 1;
  for (const [k, c] of r.lk ?? []) hooks[k].lock = c;
  return {
    n,
    w: r.w,
    h: r.h,
    holes: r.o.slice(),
    posts: r.p ? r.p.slice() : undefined,
    hooks,
    strings: r.s.map(([c, ...k]) => ({ c, k })),
    moves: r.m,
    sol: r.sol.slice(),
    d: r.d,
    tag: r.tag,
  };
}

export function toRow(d: LevelDef): PackRow {
  const row: PackRow = { w: d.w, h: d.h, o: d.holes, k: d.hooks.map((h) => h.at), s: d.strings.map((s) => [s.c, ...s.k]), m: d.moves, sol: d.sol, d: d.d, tag: d.tag };
  if (d.posts?.length) row.p = d.posts;
  const nl = d.hooks.map((h, k) => (h.nail ? k : -1)).filter((k) => k >= 0);
  if (nl.length) row.nl = nl;
  const lk = d.hooks.map((h, k) => (h.lock !== undefined ? ([k, h.lock] as [number, number]) : null)).filter((x): x is [number, number] => !!x);
  if (lk.length) row.lk = lk;
  return row;
}
