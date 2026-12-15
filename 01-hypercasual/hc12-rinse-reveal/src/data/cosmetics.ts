// Cosmetics (DESIGN.md §4 Shop): pattern families join the pool levels draw from; nozzle skins,
// water colours and yards are looks only.

import { FAMILIES, patternSwatch } from "./patterns.ts";

export type CosmeticSlot = "pattern" | "nozzle" | "water" | "yard";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Gallery set whose completion gives this item. */
  album?: string;
  swatch: string;
  /** Nozzle skin: [body, tip]. */
  nozzle?: [string, string];
  /** Water: spray colour and how rainbow it is (0-1), bubbles. */
  water?: { color: string; rainbow: number; bubbles: boolean };
  yard?: { skyTop: string; skyBottom: string; ground: string; groundDark: string };
}

export const COSMETICS: Cosmetic[] = [
  ...FAMILIES.map((f) => ({ id: `pattern_${f.id}`, slot: "pattern" as const, price: f.price, album: f.set, swatch: patternSwatch(f, 0) })),
  { id: "nozzle_brass", slot: "nozzle", price: 0, swatch: "linear-gradient(135deg,#e8c26a,#b8862a)", nozzle: ["#e0b04a", "#7a5a1a"] },
  { id: "nozzle_chrome", slot: "nozzle", price: 250, swatch: "linear-gradient(135deg,#f4f6f8,#9aa3ad)", nozzle: ["#d8dee4", "#6a737c"] },
  { id: "nozzle_gold", slot: "nozzle", price: 450, swatch: "linear-gradient(135deg,#fff3b0,#e8b93c)", nozzle: ["#f2cf5b", "#b8862a"] },
  { id: "nozzle_rainbow", slot: "nozzle", price: 600, swatch: "linear-gradient(90deg,#ff6b6b,#ffd93d,#6bcb77,#4d96ff,#9b5de5)", nozzle: ["#ff6fb5", "#6be3ff"] },
  { id: "water_clear", slot: "water", price: 0, swatch: "radial-gradient(circle,#ffffff,#bfe6ff)", water: { color: "#d8f0ff", rainbow: 0, bubbles: false } },
  { id: "water_sky", slot: "water", price: 250, swatch: "radial-gradient(circle,#e0f6ff,#5fc2ff)", water: { color: "#7fd0ff", rainbow: 0, bubbles: false } },
  { id: "water_bubbles", slot: "water", price: 400, swatch: "radial-gradient(circle at 30% 30%,#fff 0 4px,transparent 5px),radial-gradient(circle at 70% 60%,#fff 0 3px,transparent 4px),#bfe6ff", water: { color: "#e6f6ff", rainbow: 0, bubbles: true } },
  { id: "water_rainbow", slot: "water", price: 600, swatch: "linear-gradient(90deg,#ff9aa2,#ffdac1,#e2f0cb,#b5ead7,#c7ceea)", water: { color: "#ffffff", rainbow: 1, bubbles: false } },
  { id: "yard_driveway", slot: "yard", price: 0, swatch: "linear-gradient(#bfe6ff 55%,#c9c4bd 56%)", yard: { skyTop: "#9fd8ff", skyBottom: "#e6f6ff", ground: "#cfc8bf", groundDark: "#b4ada3" } },
  { id: "yard_patio", slot: "yard", price: 500, swatch: "linear-gradient(#cdeccf 55%,#d9a87a 56%)", yard: { skyTop: "#bde8c0", skyBottom: "#f1fbe8", ground: "#d9a87a", groundDark: "#c08e60" } },
  { id: "yard_seaside", slot: "yard", price: 700, swatch: "linear-gradient(#7fd3ff 55%,#e8d6a8 56%)", yard: { skyTop: "#5fc2ff", skyBottom: "#d8f4ff", ground: "#e8d6a8", groundDark: "#d2bd8a" } },
  { id: "yard_night", slot: "yard", price: 900, swatch: "linear-gradient(#1d2a5a 55%,#4a4f66 56%)", yard: { skyTop: "#18204a", skyBottom: "#3a3f7a", ground: "#4a4f66", groundDark: "#3a3e52" } },
];

export const DEFAULT_EQUIPPED: Record<Exclude<CosmeticSlot, "pattern">, string> = { nozzle: "nozzle_brass", water: "water_clear", yard: "yard_driveway" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function setRewards(setId: string): Cosmetic[] {
  return COSMETICS.filter((c) => c.album === setId);
}
