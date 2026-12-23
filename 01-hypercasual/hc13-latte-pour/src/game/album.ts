// Café progress (DESIGN.md §4): serving a regular their usual at ★★ or better adds them to the album
// and their drink to the menu board; eight regulars finish the café, which gives its cup and opens
// the next café (also gated by total stars). After all six, Encore rounds bring regulars back.

import { CAFES, CAFE_STARS } from "../logic/cafes.ts";

export function cafeOpen(i: number, totalStars: number): boolean {
  return totalStars >= (CAFE_STARS[i] ?? Infinity);
}

export function nextCafe(done: string[], totalStars: number, encores: number): { cafe: number; encore: boolean } {
  for (let i = 0; i < CAFES.length; i++) if (cafeOpen(i, totalStars) && !done.includes(CAFES[i].id)) return { cafe: i, encore: false };
  const finished = CAFES.map((c, i) => ({ c, i })).filter(({ c }) => done.includes(c.id));
  if (!finished.length) return { cafe: 0, encore: false };
  return { cafe: finished[encores % finished.length].i, encore: true };
}

/** What an album spot holds: best stars. */
export interface Spot {
  s: number;
}

export class AlbumProgress {
  cafe: number;
  filled: Record<string, Spot>;
  encore: boolean;

  constructor(cafe: number, filled: Record<string, Spot> = {}, encore = false) {
    this.cafe = cafe;
    this.filled = { ...filled };
    this.encore = encore;
  }

  get regulars() {
    return CAFES[this.cafe].regulars;
  }

  get count(): number {
    return this.regulars.filter((r) => this.filled[r.id] !== undefined).length;
  }

  get complete(): boolean {
    return this.count >= this.regulars.length;
  }

  /** Index of the next regular still to win over (null when the café's done). */
  get next(): number | null {
    const i = this.regulars.findIndex((r) => this.filled[r.id] === undefined);
    return i < 0 ? null : i;
  }

  has(id: string): boolean {
    return this.regulars.some((r) => r.id === id);
  }

  /** A regular was served: fill their spot (or improve it). Returns true if they're new. */
  add(id: string, spot: Spot): boolean {
    if (!this.has(id)) return false;
    const old = this.filled[id];
    this.filled[id] = old && old.s > spot.s ? old : spot;
    return !old;
  }

  serialize(): { cafe: number; filled: Record<string, Spot>; encore: boolean } {
    return { cafe: this.cafe, filled: { ...this.filled }, encore: this.encore };
  }
}
