// Cosmetics (DESIGN.md §4 Shop): harbour themes (one per island, plus two for coins), ferry paints
// and wakes.

import { ISLANDS } from "./islands.ts";

export type CosmeticSlot = "theme" | "paint" | "wake";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Island whose finished town gives this item (not sold). */
  album?: string;
  swatch: string;
  theme?: { deep: string; shallow: string; stone: string; grass: string; wood: string; bg: string; dark?: boolean };
  paint?: number;
  wake?: string;
}

const bg = (a: string, b: string) => `radial-gradient(ellipse at 50% 35%, ${a} 0%, ${b} 100%)`;

export const COSMETICS: Cosmetic[] = [
  ...ISLANDS.map((is) => ({
    id: `theme_${is.id}`,
    slot: "theme" as const,
    price: 0,
    album: is.id,
    swatch: `linear-gradient(135deg,${is.shallow},${is.deep})`,
    theme: { deep: is.deep, shallow: is.shallow, stone: is.stone, grass: is.grass, wood: is.wood, bg: bg(is.grass, is.stone) },
  })),
  { id: "theme_night", slot: "theme", price: 600, swatch: "linear-gradient(135deg,#2a3a6a,#0e1428)", theme: { deep: "#0e1a33", shallow: "#284a7a", stone: "#5a6070", grass: "#2a3a3a", wood: "#6a5040", bg: bg("#2a3a5a", "#10162a"), dark: true } },
  { id: "theme_winter", slot: "theme", price: 900, swatch: "linear-gradient(135deg,#ffffff,#9fc0d8)", theme: { deep: "#2a5a7a", shallow: "#8ab8d0", stone: "#b8c0c8", grass: "#eef4f8", wood: "#9a8070", bg: bg("#ffffff", "#cfe0ea") } },
  { id: "paint_classic", slot: "paint", price: 0, swatch: "linear-gradient(#e0402e,#3a7fd5)", paint: 0 },
  { id: "paint_stripes", slot: "paint", price: 250, swatch: "repeating-linear-gradient(90deg,#fff 0 6px,#3a7fd5 6px 12px)", paint: 1 },
  { id: "paint_dots", slot: "paint", price: 350, swatch: "radial-gradient(circle at 30% 30%,#fff 0 3px,transparent 4px) 0 0/12px 12px,#ec6fa8", paint: 2 },
  { id: "paint_wood", slot: "paint", price: 500, swatch: "repeating-linear-gradient(90deg,#a77b4f 0 5px,#8a5f3a 5px 10px)", paint: 3 },
  { id: "wake_plain", slot: "wake", price: 0, swatch: "radial-gradient(circle,#fff 0 30%,#bfe3ff 31%)", wake: "💧" },
  { id: "wake_sparkle", slot: "wake", price: 250, swatch: "radial-gradient(circle,#fff6a0 0 40%,#f2c14e 41%)", wake: "✨" },
  { id: "wake_bubbles", slot: "wake", price: 350, swatch: "radial-gradient(circle,#dff4ff 0 40%,#7ac0e8 41%)", wake: "🫧" },
  { id: "wake_rainbow", slot: "wake", price: 500, swatch: "linear-gradient(90deg,#e0402e,#f2c230,#3fa65a,#3a7fd5,#8e5bd6)", wake: "🌈" },
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { theme: "theme_cove", paint: "paint_classic", wake: "wake_plain" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function islandReward(islandId: string): Cosmetic | undefined {
  return COSMETICS.find((c) => c.album === islandId);
}
