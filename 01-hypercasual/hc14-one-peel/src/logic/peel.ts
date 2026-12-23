// The peel model (DESIGN.md §5): the skin is a grid of (angle × row) cells, rows evenly spaced down
// the fruit's side. While the player holds, the fruit turns at a steady *surface* speed (wide parts
// turn slower), and the blade at the front cuts a band of rows as it passes; dragging moves the blade
// up or down. Fast or jerky steering, and cutting bruised skin, strain the strip; it cools when calm;
// too much and it snaps. Coverage = skin removed in the one strip, minus overlap waste.
// Fixed steps of DT; the finger is interpolated between frames, so 30 fps plays like 60 fps.

import { ROWS } from "./fruits.ts";
import type { Profile } from "./fruits.ts";

export const DT = 1 / 60;
export const COLS = 256;
/** Equator turn time (s) at normal spin. */
export const TURN = 1.7;
/** Blade lag (s). */
const LAG = 0.06;
/** Strain tuning: free speed (× the ideal pitch speed), weights, cooling (per s). */
export const STRAIN = { vFree: 2.2, kv: 2.2, aFree: 1.2, ka: 0.05, blemish: 0.012, cool: 0.45 };
/** Extra rows each side of the band that take leftover skin without counting overlap. */
const SLIVER = 1;
/** Rows narrower than this share of the widest radius count as the stalk/base: no need to peel. */
const CAP_R = 0.22;

export interface Blemish {
  /** Angle (0-1 round the fruit) and row position (0-1 down the side), radius in rows. */
  u: number;
  s: number;
  r: number;
}

export interface PeelRules {
  profile: Profile;
  /** Band width (share of the side cut per pass). */
  band: number;
  /** Spin multiplier (1 normal). */
  spin: number;
  /** Wobbly spin: amplitude of the speed swing (0 none). */
  wobble: number;
  /** Waxy skin: the blade slips down by this much per second unless held back. */
  slip: number;
  blemishes: Blemish[];
  /** Strain the strip can take (1 = the default meter). */
  cap: number;
}

export interface PeelInput {
  /** Pressed: the target blade position (0 top … 1 bottom); null when released. */
  target: number | null;
  /** Steady Spin: spin at this share. */
  spinScale: number;
  /** Sharp Blade: strain builds at this share. */
  strainScale: number;
}

export type PeelEvent = "start" | "snap" | "finish" | "creak";

export class PeelSim {
  readonly rules: PeelRules;
  /** 0 skin, 1 cut, 2 cut twice (overlap), 3 taken by the band's edge sliver. */
  readonly cut = new Uint8Array(COLS * ROWS);
  /** Rows that need peeling (wide enough). */
  readonly need = new Uint8Array(ROWS);
  readonly blem = new Uint8Array(COLS * ROWS);
  /** Fruit rotation (rad, cumulative). */
  angle = 0;
  /** Blade position (0 top … 1 bottom). */
  blade = 0;
  vel = 0;
  strain = 0;
  peakStrain = 0;
  time = 0;
  pressed = false;
  started = false;
  snapped = false;
  finished = false;
  cutCount = 0;
  overlap = 0;
  needCount = 0;
  /** The strip so far: per cutting step, total angle turned, blade position and strain. */
  readonly strip: Array<{ a: number; s: number; k: number }> = [];
  private acc = 0;
  private lastTarget: number | null = null;
  private slipOff = 0;
  private creakAt = 0;

  constructor(rules: PeelRules) {
    this.rules = rules;
    const r = rules.profile.r;
    for (let j = 0; j < ROWS; j++) {
      this.need[j] = (r[j] + r[j + 1]) / 2 >= CAP_R ? 1 : 0;
      if (this.need[j]) this.needCount += COLS;
    }
    for (const b of rules.blemishes)
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < COLS; i++) {
          let du = Math.abs(i / COLS - b.u);
          du = Math.min(du, 1 - du);
          const rr = (r[j] + r[j + 1]) / 2;
          // Distance on the skin in rows (angle scaled by the radius at that row).
          const d = Math.hypot(du * Math.PI * 2 * rr * (ROWS / (2 * this.rules.profile.half + 2)), j + 0.5 - b.s * ROWS);
          if (d < b.r) this.blem[j * COLS + i] = 1;
        }
    this.blade = rules.band / 2;
  }

  /** Coverage: skin removed in the strip, less half the overlap, as a share of the skin to peel. */
  get coverage(): number {
    return Math.max(0, (this.cutCount - 0.5 * this.overlap) / Math.max(1, this.needCount));
  }

  /** The ideal downward speed at a blade position right now (share of the side per second): a band a turn. */
  idealSpeed(s: number, spinScale = 1): number {
    return (this.rules.band * this.omega(s, spinScale, this.time)) / (Math.PI * 2);
  }

  /** Angular speed at a blade position (rad/s): steady surface speed. */
  omega(s: number, spinScale: number, t: number): number {
    const j = Math.max(0, Math.min(ROWS - 1, Math.floor(s * ROWS)));
    const rr = Math.max(0.42, (this.rules.profile.r[j] + this.rules.profile.r[j + 1]) / 2);
    const wob = this.rules.wobble ? 1 + this.rules.wobble * Math.sin((t * Math.PI * 2) / 2.3) : 1;
    return ((Math.PI * 2) / TURN / rr) * this.rules.spin * spinScale * wob;
  }

  update(dt: number, input: PeelInput): PeelEvent[] {
    const ev: PeelEvent[] = [];
    if (this.snapped || this.finished) return ev;
    const pressed = input.target !== null;
    const from = pressed && this.lastTarget !== null ? this.lastTarget : input.target;
    const before = this.acc;
    this.acc += dt;
    this.pressed = pressed;
    let s = 0;
    while (this.acc >= DT) {
      this.acc -= DT;
      s++;
      let tg = input.target;
      if (tg !== null && from !== null && dt > 0) tg = from + (tg - from) * Math.max(0, Math.min(1, (s * DT - before) / dt));
      this.step(tg, input, ev);
      if (this.snapped || this.finished) break;
    }
    this.lastTarget = input.target;
    return ev;
  }

  private step(target: number | null, input: PeelInput, ev: PeelEvent[]): void {
    if (target === null) {
      // Resting: the fruit stops and the strip cools.
      this.strain = Math.max(0, this.strain - STRAIN.cool * DT);
      this.vel = 0;
      return;
    }
    this.time += DT;
    if (!this.started) {
      this.started = true;
      ev.push("start");
    }
    const R = this.rules;
    // Waxy skins: the blade slips down unless the player holds it back.
    this.slipOff += R.slip * DT;
    const want = Math.max(0, Math.min(1, target + this.slipOff));
    const prev = this.blade;
    this.blade += (want - this.blade) * (1 - Math.exp(-DT / LAG));
    const v = (this.blade - prev) / DT;
    const a = (v - this.vel) / DT;
    this.vel = v;
    // Spin.
    const w = this.omega(this.blade, input.spinScale, this.time);
    const a0 = this.angle;
    this.angle += w * DT;
    // Cut the band under the blade across the columns swept this step (fruit frame: the blade sits at -angle).
    const u0 = -a0 / (Math.PI * 2), u1 = -this.angle / (Math.PI * 2);
    // Half-open: each column is swept by exactly one step.
    const c0 = Math.ceil(u1 * COLS), c1 = Math.ceil(u0 * COLS) - 1;
    const half = R.band / 2;
    // Rows whose centres are under the band.
    const j0 = Math.max(0, Math.ceil((this.blade - half) * ROWS - 0.5)), j1 = Math.min(ROWS - 1, Math.floor((this.blade + half) * ROWS - 0.5));
    let blemishCut = 0;
    for (let c = c0; c <= c1; c++) {
      const i = ((c % COLS) + COLS) % COLS;
      // The band, plus a sliver row each side that only takes skin still left (no overlap), so a
      // slight wobble doesn't leave hairline gaps.
      for (let j = j0 - SLIVER; j <= j1 + SLIVER; j++) {
        if (j < 0 || j >= ROWS || !this.need[j]) continue;
        const k = j * COLS + i;
        const core = j >= j0 && j <= j1;
        const c = this.cut[k];
        if (c === 0) {
          this.cut[k] = core ? 1 : 3;
          this.cutCount++;
          if (this.blem[k]) blemishCut++;
        } else if (core && c === 3) this.cut[k] = 1;
        else if (core && c === 1) {
          this.cut[k] = 2;
          this.overlap++;
        }
      }
    }
    // Strain: steering faster than a free pace, jerky changes, bruised skin; cooling all the time.
    const ideal = Math.max(1e-4, this.idealSpeed(this.blade, input.spinScale));
    const over = Math.max(0, Math.abs(v) / ideal - STRAIN.vFree);
    const jerk = Math.max(0, Math.abs(a) / (ideal * 60) - STRAIN.aFree);
    // Bruised skin tears more when the blade's moving: slow down over it.
    const bruise = STRAIN.blemish * blemishCut * (0.35 + 0.65 * Math.min(2, Math.abs(v) / ideal) / 2);
    const gain = (STRAIN.kv * over + STRAIN.ka * jerk) * DT + bruise;
    this.strain = Math.max(0, this.strain + gain * input.strainScale - STRAIN.cool * DT);
    this.peakStrain = Math.max(this.peakStrain, this.strain);
    this.strip.push({ a: this.angle, s: this.blade, k: this.strain / R.cap });
    if (this.strain / R.cap > 0.7 && this.time - this.creakAt > 0.5) {
      this.creakAt = this.time;
      ev.push("creak");
    }
    if (this.strain >= R.cap) {
      this.snapped = true;
      ev.push("snap");
      return;
    }
    // Done when the blade's band reaches the bottom of the skin to peel.
    let last = ROWS - 1;
    while (last > 0 && !this.need[last]) last--;
    if (this.blade + half >= (last + 1) / ROWS - 0.002) {
      // The spiral always leaves a wedge at its start and end; the peel's first and last little
      // circle take them off (the cap and the base come away with the strip).
      const top = Math.ceil(R.band * ROWS), bottom = Math.floor((this.blade - half) * ROWS);
      for (let j = 0; j < ROWS; j++) {
        if (!this.need[j] || (j >= top && j < bottom)) continue;
        for (let i = 0; i < COLS; i++) {
          const k = j * COLS + i;
          if (this.cut[k] === 0) {
            this.cut[k] = 1;
            this.cutCount++;
          }
        }
      }
      this.finished = true;
      ev.push("finish");
    }
  }

  /** The glue ad: the snapped peel holds again, strain halfway. */
  glue(): void {
    this.snapped = false;
    this.strain = this.rules.cap * 0.45;
  }

  /** Patch Up: every missed bit of skin counts as peeled. */
  patch(): void {
    for (let j = 0; j < ROWS; j++)
      if (this.need[j])
        for (let i = 0; i < COLS; i++) {
          const k = j * COLS + i;
          if (this.cut[k] === 0) {
            this.cut[k] = 1;
            this.cutCount++;
          }
        }
  }
}

/** Stars by coverage: 75 / 88 / 95 % (DESIGN.md said 80/90/97; a careful steady peel lands ~96%). */
export const STAR_AT = [0.75, 0.88, 0.95];
