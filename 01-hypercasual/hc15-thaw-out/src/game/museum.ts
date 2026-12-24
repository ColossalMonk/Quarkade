// Museum progress (DESIGN.md §6): free an item at ★★ or better and it joins its hall (finds on
// plinths, animals wandering); eight finish the hall, which gives its ice pick and opens the next
// (also gated by total stars). After the last hall, Encore rounds.

import { HALL_STARS, READY } from "../logic/halls.ts";

export function hallOpen(i: number, totalStars: number): boolean {
  return totalStars >= (HALL_STARS[i] ?? Infinity);
}

export function nextHall(done: string[], totalStars: number, encores: number): { hall: number; encore: boolean } {
  for (let i = 0; i < READY.length; i++) if (hallOpen(i, totalStars) && !done.includes(READY[i].id)) return { hall: i, encore: false };
  const finished = READY.map((s, i) => ({ s, i })).filter(({ s }) => done.includes(s.id));
  if (!finished.length) return { hall: 0, encore: false };
  return { hall: finished[encores % finished.length].i, encore: true };
}

export class HallProgress {
  hall: number;
  /** Item id → best stars. */
  filled: Record<string, number>;
  encore: boolean;

  constructor(hall: number, filled: Record<string, number> = {}, encore = false) {
    this.hall = hall;
    this.filled = { ...filled };
    this.encore = encore;
  }

  get items() {
    return READY[this.hall].items;
  }

  get count(): number {
    return this.items.filter((f) => this.filled[f.id] !== undefined).length;
  }

  get complete(): boolean {
    return this.count >= this.items.length;
  }

  /** Index of the next item still to free (null when the hall's done). */
  get next(): number | null {
    const i = this.items.findIndex((f) => this.filled[f.id] === undefined);
    return i < 0 ? null : i;
  }

  /** An item was freed: true if it's new to the hall. */
  add(id: string, stars: number): boolean {
    if (!this.items.some((f) => f.id === id)) return false;
    const fresh = this.filled[id] === undefined;
    this.filled[id] = Math.max(this.filled[id] ?? 0, stars);
    return fresh;
  }

  serialize(): { hall: number; filled: Record<string, number>; encore: boolean } {
    return { hall: this.hall, filled: { ...this.filled }, encore: this.encore };
  }
}
