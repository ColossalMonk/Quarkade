// One cup being poured (DESIGN.md §4 rules): the jug follows the aim with a little lag, milk flows
// while held, the cup fills, and spills happen inside the rim band or when the jug is whipped
// around too fast. The drifting cup turns under the stream. After the pour, etching drags a toothpick.
// Used the same way by the player's controller and by the generator's checks (replaying scripts).

import { DT, Foam } from "./foam.ts";
import type { Stream } from "./foam.ts";

/** Jug lag (s): the stream eases toward the aim. */
const LAG = 0.035;
/** A spill: the jug moving faster than this (× R per second). */
export const SPILL_SPEED = 11;
/** At this share of the spill speed the jug starts to wobble (a warning). */
export const WOBBLE_AT = 0.72;
const SPILL_COOLDOWN = 0.8;
/** A swing counts once the jug moves this fast (× R/s). */
const SWING_SPEED = 0.8;
/** Frames of jug history for straightness (a quarter second). */
const TRAIL = 15;

export interface CupRules {
  /** Cup radius in cells. */
  r: number;
  /** Rim band (share of R): pouring outside 1 - rim spills. */
  rim: number;
  /** Pouring seconds the cup holds. */
  capacity: number;
  /** The cup's turning speed (rad/s). */
  drift: number;
  seed: number;
}

export interface PourInput {
  /** Where the player aims, in cells from the cup centre (screen frame); null when not pressed. */
  aim: { x: number; y: number } | null;
  /** Etching mode: the toothpick instead of the jug. */
  etch: boolean;
  jug: number;
  /** Milk flow (Slow Pour: 0.5, and fast moves don't spill). */
  flow: number;
}

export type PourEvent = "spill" | "full" | "bloom";

export class PourSim {
  readonly rules: CupRules;
  readonly foam: Foam;
  fill = 0;
  spills = 0;
  /** Cup rotation (rad). */
  theta = 0;
  time = 0;
  /** The stream's landing point (screen frame, cells) and speed. */
  jug = { x: 0, y: 0, vx: 0, vy: 0, on: false, straight: 1 };
  /** Where the finger was at the last update (for interpolating between frames). */
  private lastAim: { x: number; y: number } | null = null;
  /** The foam layer being poured: a new press or a wiggle's swing starts the next. */
  layer = 0;
  /** The swing direction the current layer started with, and reversals so far. */
  private swing: [number, number] | null = null;
  private turns = 0;
  /** The jug's recent positions (for straightness). */
  private trail: Array<[number, number]> = [];
  /** How close the jug is to a speed spill (0-1+). */
  wobble = 0;
  /** Inside the rim band right now. */
  nearRim = false;
  private spillCool = 0;
  private pouredAny = false;
  private acc = 0;

  constructor(rules: CupRules) {
    this.rules = rules;
    this.foam = new Foam(rules.r, rules.seed);
  }

  get full(): boolean {
    return this.fill >= 1;
  }

  /** Advance by `dt` seconds of real time (in fixed steps). Returns the events that happened. */
  update(dt: number, input: PourInput): PourEvent[] {
    const ev: PourEvent[] = [];
    this.acc += dt;
    const pressed = !!input.aim;
    if (pressed && !this.jug.on) {
      // A new press: the jug starts where the finger is (no sweep from the last spot).
      this.jug.x = input.aim!.x;
      this.jug.y = input.aim!.y;
      this.jug.vx = this.jug.vy = 0;
      this.jug.straight = 1;
      this.layer++;
      this.swing = null;
      this.trail = [[this.jug.x, this.jug.y]];
    }
    // The finger only reports once a frame; fixed steps in between follow a straight line from the
    // last report to this one (by time), so a 30 fps phone pours the same as a 60 fps laptop.
    const from = pressed && this.lastAim ? this.lastAim : input.aim;
    const before = this.acc - dt;
    this.jug.on = pressed;
    let s = 0;
    while (this.acc >= DT) {
      this.acc -= DT;
      s++;
      if (input.aim && from && dt > 0) {
        const f = Math.max(0, Math.min(1, (s * DT - before) / dt));
        this.stepOnce({ ...input, aim: { x: from.x + (input.aim.x - from.x) * f, y: from.y + (input.aim.y - from.y) * f } }, ev);
      } else this.stepOnce(input, ev);
    }
    this.lastAim = input.aim ? { ...input.aim } : null;
    return ev;
  }

  private stepOnce(input: PourInput, ev: PourEvent[]): void {
    const R = this.rules.r;
    this.time += DT;
    this.spillCool = Math.max(0, this.spillCool - DT);
    const j = this.jug;
    let stream: Stream | null = null;
    let etch: Stream | null = null;
    if (j.on && input.aim) {
      const k = 1 - Math.exp(-DT / LAG);
      const nx = j.x + (input.aim.x - j.x) * k, ny = j.y + (input.aim.y - j.y) * k;
      const vx = (nx - j.x) / DT, vy = (ny - j.y) / DT;
      j.vx = vx;
      j.vy = vy;
      // Straightness of the last quarter second: chord over path (a wiggle folds back on itself).
      this.trail.push([nx, ny]);
      if (this.trail.length > TRAIL) this.trail.shift();
      let path = 0;
      for (let i = 1; i < this.trail.length; i++) path += Math.hypot(this.trail[i][0] - this.trail[i - 1][0], this.trail[i][1] - this.trail[i - 1][1]);
      const t0 = this.trail[0];
      j.straight = path > 1e-6 ? Math.hypot(nx - t0[0], ny - t0[1]) / path : 1;
      j.x = nx;
      j.y = ny;
      // A wiggle's swing reverses: the next swing is a new layer (its leaf gets a line).
      const sp = Math.hypot(vx, vy);
      if (sp > SWING_SPEED * R) {
        if (!this.swing) this.swing = [vx / sp, vy / sp];
        else if (vx * this.swing[0] + vy * this.swing[1] < -0.3 * sp) {
          // Every second reversal (a full back-and-forth) is one leaf.
          if (++this.turns % 2 === 0) this.layer++;
          this.swing = [vx / sp, vy / sp];
        }
      }
      // Cup frame: undo the cup's turn and its surface speed under the stream.
      const c = Math.cos(-this.theta), s = Math.sin(-this.theta);
      const om = this.rules.drift;
      const wx = j.vx + om * j.y, wy = j.vy - om * j.x;
      const sTo = { x: j.x * c - j.y * s, y: j.x * s + j.y * c, wx: wx * c - wy * s, wy: wx * s + wy * c, jug: input.jug, straight: j.straight, layer: this.layer };
      const r = Math.hypot(j.x, j.y);
      if (input.etch) etch = sTo;
      else if (!this.full) {
        stream = sTo;
        this.nearRim = r > R * (1 - this.rules.rim);
        const speed = Math.hypot(j.vx, j.vy) / R;
        this.wobble = speed / SPILL_SPEED;
        if (this.spillCool <= 0 && (this.nearRim || (speed > SPILL_SPEED && input.flow >= 1) || r > R)) {
          this.spills++;
          this.spillCool = SPILL_COOLDOWN;
          ev.push("spill");
        }
        if (!this.pouredAny) {
          this.pouredAny = true;
          ev.push("bloom");
        }
        this.fill += (DT * input.flow) / this.rules.capacity;
        if (this.full) ev.push("full");
      }
    } else {
      this.wobble = 0;
      this.nearRim = false;
    }
    this.foam.step(DT, stream, etch, input.flow);
    this.theta += this.rules.drift * DT;
  }
}

// ---------------------------------------------------------------- scripts

/** One stroke of a pour script. Positions are in units of the cup radius, y up (screen frame). */
export interface Stroke {
  /** pour: milk flows; etch: the toothpick; lift: nothing (the jug moves to the next stroke). */
  kind: "pour" | "etch" | "lift";
  from: [number, number];
  to: [number, number];
  dur: number;
  /** A side-to-side wiggle across the stroke's direction (amplitude × R, cycles per second). */
  wig?: [number, number];
  jug?: number;
  /** Ease-in timing (a pull-through speeds up). */
  accel?: boolean;
}

export type Script = Stroke[];

export function scriptTime(s: Script): number {
  return s.reduce((a, k) => a + k.dur, 0);
}

export function pourTime(s: Script): number {
  return s.reduce((a, k) => a + (k.kind === "pour" ? k.dur : 0), 0);
}

/** Where the script aims at time `t` into a stroke (units of R). */
export function strokeAt(k: Stroke, t: number): [number, number] {
  let u = k.dur > 0 ? Math.min(1, t / k.dur) : 1;
  if (k.accel) u = u * u * (2 - u) * 0.4 + u * u * 0.6;
  let x = k.from[0] + (k.to[0] - k.from[0]) * u, y = k.from[1] + (k.to[1] - k.from[1]) * u;
  if (k.wig) {
    let dx = k.to[0] - k.from[0], dy = k.to[1] - k.from[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) (dx = 1), (dy = 0);
    else (dx /= len), (dy /= len);
    // Fade the wiggle in and out so leaves start and end small.
    const env = Math.min(1, u * 4, (1 - u) * 3 + 0.35);
    const w = Math.sin(t * k.wig[1] * Math.PI * 2) * k.wig[0] * env;
    x += -dy * w;
    y += dx * w;
  }
  return [x, y];
}

/** Turn and shift a script (the generator's variations). */
export function transform(s: Script, o: { dx?: number; dy?: number; angle?: number; scale?: number; time?: number }): Script {
  const c = Math.cos(o.angle ?? 0), sn = Math.sin(o.angle ?? 0), sc = o.scale ?? 1;
  const tp = (p: [number, number]): [number, number] => [(p[0] * c - p[1] * sn) * sc + (o.dx ?? 0), (p[0] * sn + p[1] * c) * sc + (o.dy ?? 0)];
  return s.map((k) => ({ ...k, from: tp(k.from), to: tp(k.to), dur: k.dur * (k.kind === "pour" ? (o.time ?? 1) : 1), wig: k.wig ? [k.wig[0] * sc, k.wig[1]] : undefined }));
}

/** A tiny seeded random for jitter (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A person's version of a script: a little off in place and timing, with a slight tremor. */
export function jitter(s: Script, seed: number, amount = 1): Script {
  const r = rng(seed);
  const g = () => (r() + r() + r() - 1.5) * 0.8;
  return s.map((k) => {
    const off = (): [number, number] => [g() * 0.025 * amount, g() * 0.025 * amount];
    const o = off();
    return {
      ...k,
      from: [k.from[0] + o[0], k.from[1] + o[1]],
      to: [k.to[0] + o[0] + g() * 0.02 * amount, k.to[1] + o[1] + g() * 0.02 * amount],
      dur: k.dur * (1 + g() * 0.08 * amount),
    };
  });
}

/**
 * Play a script into a cup. `onStep` is called every frame (the view's replay and the press art).
 * Each stroke is a separate press: lifts let the jug jump.
 */
export function playScript(sim: PourSim, s: Script, opts: { onStep?: (t: number) => void; settle?: number } = {}): void {
  const R = sim.rules.r;
  for (const k of s) {
    const steps = Math.max(1, Math.round(k.dur / DT));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) * DT;
      const [x, y] = strokeAt(k, t);
      const aim = k.kind === "lift" ? null : { x: x * R, y: y * R };
      sim.update(DT, { aim, etch: k.kind === "etch", jug: k.jug ?? 0, flow: 1 });
      opts.onStep?.(sim.time);
    }
    // Each stroke ends with the finger up for a frame (a new press next).
    sim.update(DT, { aim: null, etch: false, jug: 0, flow: 1 });
  }
  // Let the surface settle (dragged foam drifts on for a moment), as it has by the time a player serves.
  const settle = Math.round((opts.settle ?? SETTLE) / DT);
  for (let i = 0; i < settle; i++) sim.update(DT, { aim: null, etch: false, jug: 0, flow: 1 });
}

/** Seconds the surface settles after a scripted pour before it's looked at. */
export const SETTLE = 1;
