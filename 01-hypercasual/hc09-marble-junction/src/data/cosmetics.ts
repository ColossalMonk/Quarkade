// Cosmetics (DESIGN.md §4 Shop): table themes (one per machine, plus two for coins), marble sets
// (colours stay; only the pattern changes) and track trims.

import { MACHINES } from "./machines.ts";

export type CosmeticSlot = "theme" | "marble" | "trim";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Machine whose finished build gives this item (not sold). */
  album?: string;
  swatch: string;
  theme?: { wallTop: string; wallBottom: string; table: string };
  /** Marble look: 0 glass, 1 cat's-eye, 2 pearl, 3 galaxy. */
  marble?: number;
  trim?: string;
}

export const COSMETICS: Cosmetic[] = [
  ...MACHINES.map((mc) => ({
    id: `theme_${mc.id}`,
    slot: "theme" as const,
    price: 0,
    album: mc.id,
    swatch: `linear-gradient(160deg,${mc.wallTop},${mc.wallBottom} 60%,${mc.table} 61%)`,
    theme: { wallTop: mc.wallTop, wallBottom: mc.wallBottom, table: mc.table },
  })),
  { id: "theme_night", slot: "theme", price: 600, swatch: "linear-gradient(160deg,#1c2242,#2e2a52 60%,#4a3a3a 61%)", theme: { wallTop: "#1c2242", wallBottom: "#2e2a52", table: "#4a3a3a" } },
  { id: "theme_snow", slot: "theme", price: 900, swatch: "linear-gradient(160deg,#eef6ff,#cfe2f6 60%,#8aa0b8 61%)", theme: { wallTop: "#eef6ff", wallBottom: "#cfe2f6", table: "#8aa0b8" } },
  { id: "marble_glass", slot: "marble", price: 0, swatch: "radial-gradient(circle at 35% 35%,#fff 0 12%,#3a7fe0 40%,#1d3f80)", marble: 0 },
  { id: "marble_catseye", slot: "marble", price: 250, swatch: "radial-gradient(ellipse 18% 45% at 50% 50%,#fff 0 60%,transparent 61%),radial-gradient(circle,#3fae55,#1d5a2a)", marble: 1 },
  { id: "marble_pearl", slot: "marble", price: 350, swatch: "radial-gradient(circle at 35% 35%,#fff 0 25%,#f2e4f0 45%,#c8a8c8)", marble: 2 },
  { id: "marble_galaxy", slot: "marble", price: 500, swatch: "radial-gradient(circle at 60% 40%,#fff 0 4%,transparent 5%),radial-gradient(circle at 30% 65%,#fff 0 3%,transparent 4%),radial-gradient(circle,#9257d8,#1d1440)", marble: 3 },
  { id: "trim_pine", slot: "trim", price: 0, swatch: "repeating-linear-gradient(90deg,#e0b07a 0 6px,#d29e66 6px 12px)", trim: "pine" },
  { id: "trim_walnut", slot: "trim", price: 250, swatch: "repeating-linear-gradient(90deg,#7a5232 0 6px,#6a4428 6px 12px)", trim: "walnut" },
  { id: "trim_painted", slot: "trim", price: 350, swatch: "linear-gradient(90deg,#e8403a,#f5c42e,#3a7fe0)", trim: "painted" },
  { id: "trim_rainbow", slot: "trim", price: 500, swatch: "linear-gradient(90deg,#e8403a,#f28a2e,#f5c42e,#3fae55,#3a7fe0,#9257d8)", trim: "rainbow" },
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { theme: "theme_playroom", marble: "marble_glass", trim: "trim_pine" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function machineReward(machineId: string): Cosmetic | undefined {
  return COSMETICS.find((c) => c.album === machineId);
}
