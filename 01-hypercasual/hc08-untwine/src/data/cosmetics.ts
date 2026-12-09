// Cosmetics (DESIGN.md §4 Shop): night themes (one per place, plus two for coins), bulb styles and
// float-away trails.

import { PLACES } from "./places.ts";

export type CosmeticSlot = "theme" | "bulb" | "trail";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Place whose finished decorations give this item (not sold). */
  album?: string;
  swatch: string;
  theme?: { top: string; bottom: string; wood: string; glow: string };
  bulb?: number;
  trail?: string;
}

export const COSMETICS: Cosmetic[] = [
  ...PLACES.map((pl) => ({
    id: `theme_${pl.id}`,
    slot: "theme" as const,
    price: 0,
    album: pl.id,
    swatch: `linear-gradient(160deg,${pl.top},${pl.bottom})`,
    theme: { top: pl.top, bottom: pl.bottom, wood: pl.wood, glow: pl.glow },
  })),
  { id: "theme_snow", slot: "theme", price: 600, swatch: "linear-gradient(160deg,#2a3a5a,#8aa0c0)", theme: { top: "#1e2c4a", bottom: "#6a80a8", wood: "#7a6a62", glow: "#dff2ff" } },
  { id: "theme_neon", slot: "theme", price: 900, swatch: "linear-gradient(160deg,#0a0a1a,#3a0a4a)", theme: { top: "#07071a", bottom: "#2a0a3a", wood: "#1e1e2a", glow: "#3affe0" } },
  { id: "bulb_classic", slot: "bulb", price: 0, swatch: "radial-gradient(circle,#fff6c0 0 25%,#ffc53d 26% 55%,transparent 56%),#1d2340", bulb: 0 },
  { id: "bulb_stars", slot: "bulb", price: 250, swatch: "radial-gradient(circle,#fff 0 18%,#ff6fcf 19% 45%,transparent 46%),#1d2340", bulb: 1 },
  { id: "bulb_lanterns", slot: "bulb", price: 350, swatch: "linear-gradient(#ff4d5e,#ff9a3d)", bulb: 2 },
  { id: "bulb_hearts", slot: "bulb", price: 500, swatch: "radial-gradient(circle at 35% 40%,#ff6f9a 0 22%,transparent 23%),radial-gradient(circle at 65% 40%,#ff6f9a 0 22%,transparent 23%),#1d2340", bulb: 3 },
  { id: "trail_fireflies", slot: "trail", price: 0, swatch: "radial-gradient(circle,#fff6a0 0 30%,#c8ff8a 31% 45%,#1d2340 46%)", trail: "fireflies" },
  { id: "trail_sparkles", slot: "trail", price: 250, swatch: "radial-gradient(circle,#fff6a0 0 40%,#f2c14e 41%)", trail: "✨" },
  { id: "trail_confetti", slot: "trail", price: 350, swatch: "linear-gradient(90deg,#ff4d5e,#ffc53d,#2fd6c3,#a77bff)", trail: "🎊" },
  { id: "trail_snow", slot: "trail", price: 500, swatch: "radial-gradient(circle,#ffffff 0 40%,#bfe3ff 41%)", trail: "❄️" },
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { theme: "theme_lane", bulb: "bulb_classic", trail: "trail_fireflies" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function placeReward(placeId: string): Cosmetic | undefined {
  return COSMETICS.find((c) => c.album === placeId);
}
