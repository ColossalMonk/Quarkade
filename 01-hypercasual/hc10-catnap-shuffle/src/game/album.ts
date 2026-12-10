// Album progress (DESIGN.md §4): every cat the player tiptoes past is a sighting on the current page;
// each breed needs its sightings, then the next breed on the page starts. A finished page gives a
// room theme and opens the next page (also gated by total stars).

import { PAGES, PAGE_STARS, sightingsFor } from "../data/breeds.ts";

export function pageOpen(i: number, totalStars: number): boolean {
  return totalStars >= (PAGE_STARS[i] ?? Infinity);
}

/** Next page: the first unfinished open one, else an Encore round of a finished one. */
export function nextPage(done: string[], totalStars: number, encores: number): { page: number; encore: boolean } {
  for (let i = 0; i < PAGES.length; i++) if (pageOpen(i, totalStars) && !done.includes(PAGES[i].id)) return { page: i, encore: false };
  const finished = PAGES.map((p, i) => ({ p, i })).filter(({ p }) => done.includes(p.id));
  if (!finished.length) return { page: 0, encore: false };
  return { page: finished[encores % finished.length].i, encore: true };
}

export class AlbumProgress {
  page: number;
  /** Breeds joined on this page. */
  met: number;
  /** Sightings towards the breed joining now. */
  seen: number;
  encore: boolean;

  constructor(page: number, met = 0, seen = 0, encore = false) {
    this.page = page;
    this.met = met;
    this.seen = seen;
    this.encore = encore;
  }

  get complete(): boolean {
    return this.met >= PAGES[this.page].breeds.length;
  }

  get need(): number {
    return sightingsFor(this.page, Math.min(this.met, 7));
  }

  /** 0-1 over the whole page. */
  get progress(): number {
    if (this.complete) return 1;
    return (this.met + this.seen / this.need) / PAGES[this.page].breeds.length;
  }

  /** Sightings go in. Returns the breeds that joined (slots). */
  add(count: number): number[] {
    const done: number[] = [];
    let left = count;
    while (left > 0 && !this.complete) {
      const take = Math.min(left, this.need - this.seen);
      this.seen += take;
      left -= take;
      if (this.seen >= this.need) {
        done.push(this.met);
        this.met++;
        this.seen = 0;
      }
    }
    return done;
  }

  serialize(): { page: number; met: number; seen: number; encore: boolean } {
    return { page: this.page, met: this.met, seen: this.seen, encore: this.encore };
  }
}

/** Breeds the room may show: the House Cats, every breed met so far and the one joining now (global indices). */
export function breedsForRoom(donePages: string[], cur: AlbumProgress): number[] {
  // The House Cats are always about, so even the first rooms are a mix.
  const out: number[] = [0, 1, 2, 3, 4, 5, 6, 7];
  PAGES.forEach((p, i) => {
    if (donePages.includes(p.id)) for (let s = 0; s < 8; s++) out.push(i * 8 + s);
  });
  if (!cur.encore) for (let s = 0; s <= Math.min(cur.met, 7); s++) out.push(cur.page * 8 + s);
  return [...new Set(out)];
}
