// Market progress (DESIGN.md §4): peel a fruit in one piece at ★★ or better and it joins its stall,
// with its peel kept as a sculpture (the best peel stays); eight fruits finish a stall, which gives
// its knife and opens the next stall (also gated by total stars). After all six, Encore rounds.

import { STALLS, STALL_STARS } from "../logic/fruits.ts";

export function stallOpen(i: number, totalStars: number): boolean {
  return totalStars >= (STALL_STARS[i] ?? Infinity);
}

export function nextStall(done: string[], totalStars: number, encores: number): { stall: number; encore: boolean } {
  for (let i = 0; i < STALLS.length; i++) if (stallOpen(i, totalStars) && !done.includes(STALLS[i].id)) return { stall: i, encore: false };
  const finished = STALLS.map((s, i) => ({ s, i })).filter(({ s }) => done.includes(s.id));
  if (!finished.length) return { stall: 0, encore: false };
  return { stall: finished[encores % finished.length].i, encore: true };
}

/** A collected fruit: best stars and the best one-piece coverage (the sculpture's quality). */
export interface Spot {
  s: number;
  c: number;
}

export class MarketProgress {
  stall: number;
  filled: Record<string, Spot>;
  encore: boolean;

  constructor(stall: number, filled: Record<string, Spot> = {}, encore = false) {
    this.stall = stall;
    this.filled = { ...filled };
    this.encore = encore;
  }

  get fruits() {
    return STALLS[this.stall].fruits;
  }

  get count(): number {
    return this.fruits.filter((f) => this.filled[f.id] !== undefined).length;
  }

  get complete(): boolean {
    return this.count >= this.fruits.length;
  }

  /** Index of the next fruit still to collect (null when the stall's done). */
  get next(): number | null {
    const i = this.fruits.findIndex((f) => this.filled[f.id] === undefined);
    return i < 0 ? null : i;
  }

  has(id: string): boolean {
    return this.fruits.some((f) => f.id === id);
  }

  /** A fruit was peeled: fill its spot (or improve it). Returns true if it's new. */
  add(id: string, spot: Spot): boolean {
    if (!this.has(id)) return false;
    const old = this.filled[id];
    this.filled[id] = old ? { s: Math.max(old.s, spot.s), c: Math.max(old.c, spot.c) } : spot;
    return !old;
  }

  serialize(): { stall: number; filled: Record<string, Spot>; encore: boolean } {
    return { stall: this.stall, filled: { ...this.filled }, encore: this.encore };
  }
}
