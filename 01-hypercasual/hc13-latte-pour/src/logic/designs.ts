// The design library (DESIGN.md §4 Progression): every design is a pour script with a few knobs
// (stacks, leaves, size). Cards are made by running these scripts through the same milk model the
// player pours into, so every card can be poured. Units: cup radius, y up = away from the barista.

import type { Script, Stroke } from "./pour.ts";
import { FLOW } from "./foam.ts";

export type DesignId =
  | "blob"
  | "heart"
  | "tulip"
  | "rosetta"
  | "slowrosetta"
  | "wingtulip"
  | "invheart"
  | "hearthearts"
  | "tulipheart"
  | "flower"
  | "twinhearts"
  | "feather"
  | "swan";

export interface DesignInfo {
  id: DesignId;
  icon: string;
  /** Lowest level it appears from (before that it's too hard). */
  from: number;
  /** Range of its main knob (stacks / leaves); one value means no knob. */
  knob: [number, number];
  /** Needs the etching toothpick. */
  etch?: boolean;
  /** Two designs side by side (big bowls). */
  wide?: boolean;
  /** Complexity for the difficulty score: strokes and wiggles at the knob's middle. */
  build: (knob: number) => Script;
}

const pour = (from: [number, number], to: [number, number], dur: number, extra: Partial<Stroke> = {}): Stroke => ({ kind: "pour", from, to, dur, ...extra });
const still = (at: [number, number], dur: number, jug = 0): Stroke => pour(at, at, dur, { jug });
const lift = (dur = 0.15): Stroke => ({ kind: "lift", from: [0, 0], to: [0, 0], dur });
const etch = (from: [number, number], to: [number, number], dur: number): Stroke => ({ kind: "etch", from, to, dur });
/** The pull-through: a quick stroke through the design (up unless told otherwise). */
const pull = (y0: number, y1: number, x = 0, dur = 0.3): Stroke => pour([x, y0], [x, y1], dur);

function heart(x: number, y: number, size: number, blob = 3.2): Script {
  return [still([x, y], blob * size * size), lift(), pull(y - 0.62 * size, y + 0.68 * size, x, 0.3 * size)];
}

/** Blooms poured one behind another (each starts just behind the last one's back edge). */
function stack(durs: number[], centre = 0.08): { strokes: Script; back: number } {
  const ys: number[] = [0];
  for (let i = 1; i < durs.length; i++) ys.push(ys[i - 1] - Math.sqrt(FLOW * durs[i - 1]) * 0.95 - 0.06);
  const shift = centre - (ys[0] + ys[ys.length - 1]) / 2;
  const strokes: Script = [];
  durs.forEach((d, i) => strokes.push(still([0, ys[i] + shift], d), lift(0.12)));
  const last = ys[ys.length - 1] + shift;
  return { strokes, back: last - Math.sqrt(FLOW * durs[durs.length - 1]) };
}

function tulip(stacks: number): Script {
  const durs = Array.from({ length: stacks }, (_, i) => Math.max(0.5, (stacks <= 3 ? 1.3 : 1.0) - i * 0.12));
  const st = stack(durs);
  return [...st.strokes, pull(st.back - 0.12, 0.74)];
}

function rosetta(leaves: number, hz: number, amp: number): Script {
  const len = Math.min(0.85, 0.3 + leaves * 0.06);
  const y0 = 0.35, y1 = y0 - len;
  return [still([0, y0], 0.9), pour([0, y0 - 0.05], [0, y1], leaves / hz, { wig: [amp, hz] }), lift(), pull(y1 - 0.1, 0.74)];
}

export const DESIGNS: DesignInfo[] = [
  { id: "blob", icon: "⚪", from: 1, knob: [1, 1], build: () => [still([0, 0], 3.2)] },
  { id: "heart", icon: "🤍", from: 3, knob: [1, 1], build: () => heart(0, -0.05, 1) },
  { id: "tulip", icon: "🌷", from: 9, knob: [2, 5], build: (n) => tulip(n) },
  { id: "rosetta", icon: "🌿", from: 16, knob: [5, 10], build: (n) => rosetta(n, 2.6, 0.27) },
  { id: "slowrosetta", icon: "🍃", from: 30, knob: [4, 7], build: (n) => rosetta(n, 2.3, 0.28) },
  { id: "invheart", icon: "💗", from: 22, knob: [1, 1], build: () => [still([0, 0.05], 3.2), lift(), pull(0.68, -0.62)] },
  {
    id: "hearthearts",
    icon: "💞",
    from: 35,
    knob: [2, 3],
    build: (n) => {
      const st = stack(n === 2 ? [1.7, 1.3] : [1.3, 1.0, 0.8]);
      return [...st.strokes, pull(st.back - 0.1, 0.72)];
    },
  },
  {
    id: "wingtulip",
    icon: "🪽",
    from: 50,
    knob: [2, 3],
    build: (n) => {
      const s: Script = [still([0, 0.4], 0.8), pour([0, 0.4], [0, 0.1], 1.2, { wig: [0.26, 2.6] }), lift(0.12)];
      for (let i = 0; i < n; i++) s.push(still([0, 0.02 - i * 0.24], 1.1 - i * 0.15), lift(0.12));
      s.push(pull(0.02 - (n - 1) * 0.24 - 0.32, 0.68));
      return s;
    },
  },
  {
    id: "tulipheart",
    icon: "🌼",
    from: 70,
    knob: [2, 3],
    build: (n) => [...rosetta(4, 2.6, 0.24).slice(0, 2), lift(0.12), ...tulip(n).map((k) => (k.kind === "pour" && !k.accel ? { ...k, from: [k.from[0], k.from[1] - 0.25] as [number, number], to: [k.to[0], k.to[1] - 0.25] as [number, number], dur: k.dur * 0.8 } : k))],
  },
  {
    id: "flower",
    icon: "🌸",
    from: 45,
    etch: true,
    knob: [4, 6],
    build: (n) => {
      const s: Script = [still([0, 0], 3.4), lift()];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + Math.PI / 2;
        s.push(etch([Math.cos(a) * 0.82, Math.sin(a) * 0.82], [Math.cos(a) * 0.08, Math.sin(a) * 0.08], 0.3));
      }
      return s;
    },
  },
  {
    id: "feather",
    icon: "🪶",
    from: 48,
    etch: true,
    knob: [3, 5],
    build: (n) => {
      const s: Script = [still([0, 0.05], 3.0), lift()];
      for (let i = 0; i < n; i++) {
        const y = 0.45 - (i * 0.9) / Math.max(1, n - 1);
        s.push(etch([-0.55, y], [0.55, y], 0.3));
      }
      s.push(etch([0, -0.6], [0, 0.6], 0.4));
      return s;
    },
  },
  {
    id: "swan",
    icon: "🦢",
    from: 80,
    knob: [2, 3],
    build: (n) => {
      // The wing: blooms stacked down to the lower left, pulled through diagonally; then the neck (a
      // steady line) and the head (a small bloom) up to the right.
      const blooms: Array<[number, number, number]> = n === 2 ? [[-0.15, -0.05, 1.2], [-0.38, -0.32, 0.8]] : [[-0.1, 0, 1.0], [-0.3, -0.22, 0.8], [-0.47, -0.43, 0.55]];
      const s: Script = [];
      for (const [x, y, t] of blooms) s.push(still([x, y], t), lift(0.12));
      const last = blooms[blooms.length - 1];
      s.push(pour([last[0] - 0.1, last[1] - 0.1], [0.05, 0.2], 0.3, { accel: true }), lift(0.12));
      s.push(pour([0.15, -0.15], [0.38, 0.32], 0.6), lift(0.12), still([0.4, 0.48], 0.5));
      return s;
    },
  },
  { id: "twinhearts", icon: "💕", from: 91, wide: true, knob: [1, 1], build: () => [...heart(-0.42, -0.02, 0.62), lift(), ...heart(0.42, -0.02, 0.62)] },
];

export function design(id: DesignId): DesignInfo {
  return DESIGNS.find((d) => d.id === id) ?? DESIGNS[0];
}

/** Strokes and wiggle cycles: what the difficulty score counts. */
export function complexity(s: Script): { strokes: number; wiggles: number; etches: number } {
  let strokes = 0, wiggles = 0, etches = 0;
  for (const k of s) {
    if (k.kind === "pour") strokes++;
    if (k.kind === "etch") etches++;
    if (k.wig) wiggles += k.dur * k.wig[1];
  }
  return { strokes, wiggles, etches };
}

/** Give a script a second milk: the strokes from `from` on are poured with the coloured jug. */
export function colourFrom(s: Script, from: number): Script {
  let pours = 0;
  return s.map((k) => {
    if (k.kind !== "pour") return k;
    const j = pours++ >= from ? 1 : 0;
    return { ...k, jug: j };
  });
}
