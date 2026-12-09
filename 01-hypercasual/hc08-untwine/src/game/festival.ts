// Festival progress (DESIGN.md §4): every string lit goes up in the current place; each decoration
// needs its strings, then the next one starts. A finished place opens the next one.

import { PLACES, PLACE_STARS, stringsFor } from "../data/places.ts";

export function placeOpen(i: number, totalStars: number): boolean {
  return totalStars >= (PLACE_STARS[i] ?? Infinity);
}

/** Next place: the first unfinished open one, else an Encore night in a finished one. */
export function nextPlace(done: string[], totalStars: number, encores: number): { place: number; encore: boolean } {
  for (let i = 0; i < PLACES.length; i++) if (placeOpen(i, totalStars) && !done.includes(PLACES[i].id)) return { place: i, encore: false };
  const finished = PLACES.map((pl, i) => ({ pl, i })).filter(({ pl }) => done.includes(pl.id));
  if (!finished.length) return { place: 0, encore: false };
  return { place: finished[encores % finished.length].i, encore: true };
}

export class PlaceProgress {
  place: number;
  /** Decorations lit in this place. */
  lit: number;
  /** Strings towards the decoration being lit now. */
  filled: number;
  encore: boolean;

  constructor(place: number, lit = 0, filled = 0, encore = false) {
    this.place = place;
    this.lit = lit;
    this.filled = filled;
    this.encore = encore;
  }

  get complete(): boolean {
    return this.lit >= PLACES[this.place].decorations.length;
  }

  get need(): number {
    return stringsFor(this.place, this.lit);
  }

  /** 0-1 over the whole place (for the HUD and the map). */
  get progress(): number {
    const n = PLACES[this.place].decorations.length;
    if (this.complete) return 1;
    return (this.lit + this.filled / this.need) / n;
  }

  /** Strings go up. Returns the decorations that lit (indices). */
  add(count: number): number[] {
    const done: number[] = [];
    let left = count;
    while (left > 0 && !this.complete) {
      const take = Math.min(left, this.need - this.filled);
      this.filled += take;
      left -= take;
      if (this.filled >= this.need) {
        done.push(this.lit);
        this.lit++;
        this.filled = 0;
      }
    }
    return done;
  }

  serialize(): { place: number; lit: number; filled: number; encore: boolean } {
    return { place: this.place, lit: this.lit, filled: this.filled, encore: this.encore };
  }
}
