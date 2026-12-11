// Cosmetics (DESIGN.md §4 Shop): soap types (scents) join the pool levels draw from; benches,
// blades and wrapping are looks only.

import { SOAPS, soapSwatch } from "./soaps.ts";

export type CosmeticSlot = "soap" | "bench" | "blade" | "wrap";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Shelf whose completion gives this item. */
  album?: string;
  swatch: string;
  bench?: { wallTop: string; wallBottom: string; tile: string; grout: string };
  /** Blade look: 0 knife, 1 wooden spatula, 2 wire loop, 3 gold knife. */
  blade?: number;
  /** Wrapping paper: [paper, pattern, ribbon]. */
  wrap?: [string, string, string];
}

export const COSMETICS: Cosmetic[] = [
  ...SOAPS.map((s) => ({ id: `scent_${s.id}`, slot: "soap" as const, price: s.price, album: s.shelf, swatch: soapSwatch(s) })),
  { id: "bench_bath", slot: "bench", price: 0, swatch: "linear-gradient(160deg,#fff3e4,#ffe0ea 55%,#e9f6f3 56%)", bench: { wallTop: "#fff3e4", wallBottom: "#ffe3ea", tile: "#eaf6f2", grout: "#cfe3dc" } },
  { id: "bench_market", slot: "bench", price: 600, swatch: "linear-gradient(160deg,#fff7d6,#ffd9a8 55%,#c08a55 56%)", bench: { wallTop: "#fff7d6", wallBottom: "#ffd9a8", tile: "#d8a46c", grout: "#b07d4a" } },
  { id: "bench_spa", slot: "bench", price: 900, swatch: "linear-gradient(160deg,#e6f2ef,#cfe3e6 55%,#8f9aa0 56%)", bench: { wallTop: "#e6f2ef", wallBottom: "#cfe3e6", tile: "#a7b2b6", grout: "#8a959a" } },
  { id: "blade_knife", slot: "blade", price: 0, swatch: "linear-gradient(135deg,#f4f6f8 0 50%,#d86a4a 51%)", blade: 0 },
  { id: "blade_spatula", slot: "blade", price: 250, swatch: "linear-gradient(135deg,#e3b47c 0 50%,#b07d4a 51%)", blade: 1 },
  { id: "blade_wire", slot: "blade", price: 350, swatch: "radial-gradient(circle,transparent 0 40%,#9aa3ad 42% 52%,transparent 54%),#f4f6f8", blade: 2 },
  { id: "blade_gold", slot: "blade", price: 500, swatch: "linear-gradient(135deg,#ffe28a 0 50%,#3b2a1e 51%)", blade: 3 },
  { id: "wrap_kraft", slot: "wrap", price: 0, swatch: "linear-gradient(90deg,#c9a274 0 45%,#e8403a 45% 55%,#c9a274 55%)", wrap: ["#c9a274", "#b88f5f", "#e8403a"] },
  { id: "wrap_dots", slot: "wrap", price: 250, swatch: "radial-gradient(circle at 30% 30%,#fff 0 3px,transparent 4px) 0 0/12px 12px,#7fc8f8", wrap: ["#7fc8f8", "#ffffff", "#ff8fab"] },
  { id: "wrap_floral", slot: "wrap", price: 350, swatch: "radial-gradient(circle at 50% 50%,#ff8fab 0 3px,transparent 4px) 0 0/14px 14px,#fff1d6", wrap: ["#fff1d6", "#ff8fab", "#5fae6a"] },
  { id: "wrap_gold", slot: "wrap", price: 500, swatch: "linear-gradient(135deg,#fff3b0,#e8b93c 50%,#fff3b0)", wrap: ["#f2cf5b", "#fff3b0", "#9b2f52"] },
];

export const DEFAULT_EQUIPPED: Record<Exclude<CosmeticSlot, "soap">, string> = { bench: "bench_bath", blade: "blade_knife", wrap: "wrap_kraft" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function shelfRewards(shelfId: string): Cosmetic[] {
  return COSMETICS.filter((c) => c.album === shelfId);
}
