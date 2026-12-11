// The soap shop's shelves (DESIGN.md §4 Progression): six shelves of eight soaps, opened by stars.
// The soaps themselves are the shelf shapes in logic/shapes.ts.

import { SHELF_SHAPES } from "../logic/shapes.ts";
import type { ShapeDef } from "../logic/shapes.ts";

export interface Shelf {
  id: string;
  icon: string;
  /** Shelf wood and the wall behind it on the shelf screen. */
  wood: string;
  wall: string;
  soaps: ShapeDef[];
}

const LOOK: Array<Omit<Shelf, "soaps">> = [
  { id: "garden", icon: "🌷", wood: "#c99a62", wall: "#e8f4dc" },
  { id: "seaside", icon: "🐚", wood: "#b98b5e", wall: "#dcefff" },
  { id: "pets", icon: "🐾", wood: "#a8724c", wall: "#fff0dc" },
  { id: "sweets", icon: "🧁", wood: "#c4956a", wall: "#ffe6ef" },
  { id: "sky", icon: "🌙", wood: "#8f7aa8", wall: "#e3e4ff" },
  { id: "legends", icon: "🐉", wood: "#7f5b3a", wall: "#f6ecd2" },
];

export const SHELVES: Shelf[] = LOOK.map((l, i) => ({ ...l, soaps: SHELF_SHAPES[i] }));

/** Total stars needed to open each shelf. */
export const SHELF_STARS = [0, 25, 40, 55, 70, 85];
