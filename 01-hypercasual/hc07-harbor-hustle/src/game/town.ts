// Town progress (DESIGN.md §4): every passenger carried is a visitor to the current island; each
// building needs its visitors, then the next one starts. A finished town opens the next ferry route.

import { ISLANDS, ROUTE_STARS, visitorsFor } from "../data/islands.ts";

export function routeOpen(i: number, totalStars: number): boolean {
  return totalStars >= (ROUTE_STARS[i] ?? Infinity);
}

/** Next island: the first unfinished one with an open route, else an Encore visit to a finished one. */
export function nextIsland(done: string[], totalStars: number, encores: number): { island: number; encore: boolean } {
  for (let i = 0; i < ISLANDS.length; i++) if (routeOpen(i, totalStars) && !done.includes(ISLANDS[i].id)) return { island: i, encore: false };
  const finished = ISLANDS.map((is, i) => ({ is, i })).filter(({ is }) => done.includes(is.id));
  if (!finished.length) return { island: 0, encore: false };
  return { island: finished[encores % finished.length].i, encore: true };
}

export class TownProgress {
  island: number;
  /** Buildings finished on this island. */
  built: number;
  /** Visitors towards the building going up now. */
  filled: number;
  encore: boolean;

  constructor(island: number, built = 0, filled = 0, encore = false) {
    this.island = island;
    this.built = built;
    this.filled = filled;
    this.encore = encore;
  }

  get complete(): boolean {
    return this.built >= ISLANDS[this.island].buildings.length;
  }

  get need(): number {
    return visitorsFor(this.island, this.built);
  }

  /** 0-1 over the whole town (for the HUD and the chart). */
  get progress(): number {
    const n = ISLANDS[this.island].buildings.length;
    if (this.complete) return 1;
    return (this.built + this.filled / this.need) / n;
  }

  /** Visitors arrive. Returns the buildings that went up (indices). */
  visit(count: number): number[] {
    const done: number[] = [];
    let left = count;
    while (left > 0 && !this.complete) {
      const take = Math.min(left, this.need - this.filled);
      this.filled += take;
      left -= take;
      if (this.filled >= this.need) {
        done.push(this.built);
        this.built++;
        this.filled = 0;
      }
    }
    return done;
  }

  serialize(): { island: number; built: number; filled: number; encore: boolean } {
    return { island: this.island, built: this.built, filled: this.filled, encore: this.encore };
  }
}
