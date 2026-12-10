// Machine progress (DESIGN.md §4): every marble sorted powers the current machine; each piece needs
// its marbles, then the next one starts. A finished machine opens the next one.

import { MACHINES, MACHINE_STARS, marblesFor } from "../data/machines.ts";

export function machineOpen(i: number, totalStars: number): boolean {
  return totalStars >= (MACHINE_STARS[i] ?? Infinity);
}

/** Next machine: the first unfinished open one, else an Encore run on a finished one. */
export function nextMachine(done: string[], totalStars: number, encores: number): { machine: number; encore: boolean } {
  for (let i = 0; i < MACHINES.length; i++) if (machineOpen(i, totalStars) && !done.includes(MACHINES[i].id)) return { machine: i, encore: false };
  const finished = MACHINES.map((mc, i) => ({ mc, i })).filter(({ mc }) => done.includes(mc.id));
  if (!finished.length) return { machine: 0, encore: false };
  return { machine: finished[encores % finished.length].i, encore: true };
}

export class MachineProgress {
  machine: number;
  /** Pieces built. */
  built: number;
  /** Marbles towards the piece being built now. */
  filled: number;
  encore: boolean;

  constructor(machine: number, built = 0, filled = 0, encore = false) {
    this.machine = machine;
    this.built = built;
    this.filled = filled;
    this.encore = encore;
  }

  get complete(): boolean {
    return this.built >= MACHINES[this.machine].pieces.length;
  }

  get need(): number {
    return marblesFor(this.machine, this.built);
  }

  /** 0-1 over the whole machine. */
  get progress(): number {
    const n = MACHINES[this.machine].pieces.length;
    if (this.complete) return 1;
    return (this.built + this.filled / this.need) / n;
  }

  /** Marbles sorted. Returns the pieces that got built (indices). */
  add(count: number): number[] {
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

  serialize(): { machine: number; built: number; filled: number; encore: boolean } {
    return { machine: this.machine, built: this.built, filled: this.filled, encore: this.encore };
  }
}
