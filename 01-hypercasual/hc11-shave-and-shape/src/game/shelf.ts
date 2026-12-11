// Shelf progress (DESIGN.md §4): each won level whose soap is on the current shelf fills that spot;
// eight soaps finish the shelf, which gives its soap types and opens the next one (also gated by
// total stars). After all six, Encore shelves follow (gold-leaf versions of the same soaps).

import { SHELVES, SHELF_STARS } from "../data/shelves.ts";

export function shelfOpen(i: number, totalStars: number): boolean {
  return totalStars >= (SHELF_STARS[i] ?? Infinity);
}

/** Next shelf: the first unfinished open one, else an Encore round of a finished one. */
export function nextShelf(done: string[], totalStars: number, encores: number): { shelf: number; encore: boolean } {
  for (let i = 0; i < SHELVES.length; i++) if (shelfOpen(i, totalStars) && !done.includes(SHELVES[i].id)) return { shelf: i, encore: false };
  const finished = SHELVES.map((s, i) => ({ s, i })).filter(({ s }) => done.includes(s.id));
  if (!finished.length) return { shelf: 0, encore: false };
  return { shelf: finished[encores % finished.length].i, encore: true };
}

export class ShelfProgress {
  shelf: number;
  filled: Record<string, number>;
  encore: boolean;

  constructor(shelf: number, filled: Record<string, number> = {}, encore = false) {
    this.shelf = shelf;
    this.filled = { ...filled };
    this.encore = encore;
  }

  get soaps() {
    return SHELVES[this.shelf].soaps;
  }

  get count(): number {
    return this.soaps.filter((s) => this.filled[s.id] !== undefined).length;
  }

  get complete(): boolean {
    return this.count >= this.soaps.length;
  }

  /** The next soap to carve for this shelf, or null when it's full. */
  get next(): string | null {
    return this.soaps.find((s) => this.filled[s.id] === undefined)?.id ?? null;
  }

  has(id: string): boolean {
    return this.soaps.some((s) => s.id === id);
  }

  /** A soap was carved: fill its spot (or raise its stars). Returns true if the spot was new. */
  add(id: string, stars: number): boolean {
    if (!this.has(id)) return false;
    const fresh = this.filled[id] === undefined;
    this.filled[id] = Math.max(this.filled[id] ?? 0, stars);
    return fresh;
  }

  serialize(): { shelf: number; filled: Record<string, number>; encore: boolean } {
    return { shelf: this.shelf, filled: { ...this.filled }, encore: this.encore };
  }
}
