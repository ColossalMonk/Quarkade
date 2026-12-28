// Skyline progress (DESIGN.md §6): finish a tower at ★★ or better and its building joins the district
// with its resident; eight finish the district, which gives its crane and opens the next (also gated
// by total stars). After the last district, Encore rounds.

import { DISTRICT_STARS, READY } from "../logic/districts.ts";

export function districtOpen(i: number, totalStars: number): boolean {
  return totalStars >= (DISTRICT_STARS[i] ?? Infinity);
}

export function nextDistrict(done: string[], totalStars: number, encores: number): { district: number; encore: boolean } {
  for (let i = 0; i < READY.length; i++) if (districtOpen(i, totalStars) && !done.includes(READY[i].id)) return { district: i, encore: false };
  const finished = READY.map((s, i) => ({ s, i })).filter(({ s }) => done.includes(s.id));
  if (!finished.length) return { district: 0, encore: false };
  return { district: finished[encores % finished.length].i, encore: true };
}

export class DistrictProgress {
  district: number;
  /** Building id → best stars. */
  filled: Record<string, number>;
  encore: boolean;

  constructor(district: number, filled: Record<string, number> = {}, encore = false) {
    this.district = district;
    this.filled = { ...filled };
    this.encore = encore;
  }

  get items() {
    return READY[this.district].items;
  }

  get count(): number {
    return this.items.filter((f) => this.filled[f.id] !== undefined).length;
  }

  get complete(): boolean {
    return this.count >= this.items.length;
  }

  /** Index of the next building still to build (null when the district's done). */
  get next(): number | null {
    const i = this.items.findIndex((f) => this.filled[f.id] === undefined);
    return i < 0 ? null : i;
  }

  /** A building was finished: true if it's new to the district. */
  add(id: string, stars: number): boolean {
    if (!this.items.some((f) => f.id === id)) return false;
    const fresh = this.filled[id] === undefined;
    this.filled[id] = Math.max(this.filled[id] ?? 0, stars);
    return fresh;
  }

  serialize(): { district: number; filled: Record<string, number>; encore: boolean } {
    return { district: this.district, filled: { ...this.filled }, encore: this.encore };
  }
}
