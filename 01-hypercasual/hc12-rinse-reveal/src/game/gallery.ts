// Gallery progress (DESIGN.md §4): each won level whose object is in the current set fills that spot
// (with the pattern it revealed); eight objects finish the set, which gives its pattern families and
// opens the next set (also gated by total stars). After all six, Encore sets follow.

import { SETS } from "../logic/objects.ts";

/** Total stars needed to open each set. */
export const SET_STARS = [0, 25, 40, 55, 70, 85];

export function setOpen(i: number, totalStars: number): boolean {
  return totalStars >= (SET_STARS[i] ?? Infinity);
}

export function nextSet(done: string[], totalStars: number, encores: number): { set: number; encore: boolean } {
  for (let i = 0; i < SETS.length; i++) if (setOpen(i, totalStars) && !done.includes(SETS[i].id)) return { set: i, encore: false };
  const finished = SETS.map((s, i) => ({ s, i })).filter(({ s }) => done.includes(s.id));
  if (!finished.length) return { set: 0, encore: false };
  return { set: finished[encores % finished.length].i, encore: true };
}

/** What a gallery spot shows: best stars and the pattern revealed. */
export interface Spot {
  s: number;
  f: string;
  p: number;
}

export class GalleryProgress {
  set: number;
  filled: Record<string, Spot>;
  encore: boolean;

  constructor(set: number, filled: Record<string, Spot> = {}, encore = false) {
    this.set = set;
    this.filled = { ...filled };
    this.encore = encore;
  }

  get objects() {
    return SETS[this.set].objects;
  }

  get count(): number {
    return this.objects.filter((o) => this.filled[o.id] !== undefined).length;
  }

  get complete(): boolean {
    return this.count >= this.objects.length;
  }

  get next(): string | null {
    return this.objects.find((o) => this.filled[o.id] === undefined)?.id ?? null;
  }

  has(id: string): boolean {
    return this.objects.some((o) => o.id === id);
  }

  /** An object was washed: fill its spot (or improve it). Returns true if the spot was new. */
  add(id: string, spot: Spot): boolean {
    if (!this.has(id)) return false;
    const old = this.filled[id];
    this.filled[id] = old && old.s > spot.s ? { ...spot, s: old.s } : spot;
    return !old;
  }

  serialize(): { set: number; filled: Record<string, Spot>; encore: boolean } {
    return { set: this.set, filled: { ...this.filled }, encore: this.encore };
  }
}
