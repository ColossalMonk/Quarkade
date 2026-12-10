// Pack row format, shared by the game and the pack builder: the level without its number, with cats,
// mice and the solution packed into plain number arrays.

import type { CatDef, Dir, LevelDef, LevelTag } from "../logic/rules.ts";

export interface PackRow {
  w: number;
  h: number;
  /** Furniture tiles. */
  f: number[];
  /** Cats, 5 numbers each: x, y, axis, len, flags (breed slot | kitten 16 | wide 32). */
  c: number[];
  /** Mice, 2 numbers each: cell, direction. */
  m: number[];
  cu?: number[];
  /** Vacuum: [start, step (1 or -1), ...track]. */
  v?: number[];
  p: number;
  /** Solution, 2 numbers per slide: cat, distance. */
  s: number[];
  d: number;
  tag: LevelTag;
}

export function fromRow(n: number, r: PackRow): LevelDef {
  const cats: CatDef[] = [];
  for (let i = 0; i < r.c.length; i += 5) {
    const flags = r.c[i + 4];
    const cat: CatDef = { x: r.c[i], y: r.c[i + 1], axis: r.c[i + 2] as 0 | 1, len: r.c[i + 3], b: flags & 15 };
    if (flags & 16) cat.kit = 1;
    if (flags & 32) cat.wide = 1;
    cats.push(cat);
  }
  const mice = [];
  for (let i = 0; i < r.m.length; i += 2) mice.push({ cell: r.m[i], dir: r.m[i + 1] as Dir });
  const sol: Array<[number, number]> = [];
  for (let i = 0; i < r.s.length; i += 2) sol.push([r.s[i], r.s[i + 1]]);
  const def: LevelDef = { n, w: r.w, h: r.h, furniture: r.f.slice(), cats, mice, par: r.p, sol, d: r.d, tag: r.tag };
  if (r.cu) def.cushions = r.cu.slice();
  if (r.v) def.vacuum = { at: r.v[0], step: r.v[1] as 1 | -1, track: r.v.slice(2) };
  return def;
}

export function toRow(d: LevelDef): PackRow {
  const row: PackRow = {
    w: d.w,
    h: d.h,
    f: d.furniture,
    c: d.cats.flatMap((c) => [c.x, c.y, c.axis, c.len, (c.b & 15) | (c.kit ? 16 : 0) | (c.wide ? 32 : 0)]),
    m: d.mice.flatMap((m) => [m.cell, m.dir]),
    p: d.par,
    s: d.sol.flat(),
    d: d.d,
    tag: d.tag,
  };
  if (d.cushions?.length) row.cu = d.cushions;
  if (d.vacuum) row.v = [d.vacuum.at, d.vacuum.step, ...d.vacuum.track];
  return row;
}
