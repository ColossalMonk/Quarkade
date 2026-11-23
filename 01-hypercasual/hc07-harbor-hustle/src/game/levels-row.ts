// Pack row format, shared by the game and the pack builder: the level without its number, with the
// passenger queue packed into one hex character per passenger (colour, plus 8 for a family).

import type { LevelDef, Pax } from "../logic/rules.ts";

export type PackRow = Omit<LevelDef, "n" | "queue"> & { q: string };

function packQueue(q: Pax[]): string {
  return q.map((p) => (p.c + (p.fam ? 8 : 0)).toString(16)).join("");
}

function unpackQueue(s: string): Pax[] {
  return [...s].map((ch) => {
    const v = parseInt(ch, 16);
    return v >= 8 ? { c: v - 8, fam: 1 as const } : { c: v };
  });
}

export function fromRow(n: number, r: PackRow): LevelDef {
  const { q, ...rest } = JSON.parse(JSON.stringify(r)) as PackRow;
  return { n, ...rest, queue: unpackQueue(q) };
}

export function toRow(d: LevelDef): PackRow {
  const { n, queue, ...rest } = d;
  void n;
  return { ...rest, q: packQueue(queue) };
}
