// Cosmetics (DESIGN.md §4 Shop): room themes (one per album page, plus two for coins), mouse hats and
// Zzz styles.

import { PAGES } from "./breeds.ts";

export type CosmeticSlot = "theme" | "hat" | "zzz";

export interface RoomTheme {
  /** Page background top and bottom, floorboards, rug, rug pattern, skirting. */
  top: string;
  bottom: string;
  floor: string;
  rug: string;
  rug2: string;
  wall: string;
}

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Album page whose completion gives this item (not sold). */
  album?: string;
  swatch: string;
  theme?: RoomTheme;
  hat?: number;
  zzz?: number;
}

const ROOMS: Record<string, RoomTheme> = {
  house: { top: "#fbe9d4", bottom: "#f2cfa8", floor: "#c48a58", rug: "#3f9a8c", rug2: "#ffd98a", wall: "#8a5a3a" },
  shorthair: { top: "#e6f0e4", bottom: "#c4dcc0", floor: "#b8916a", rug: "#d8645a", rug2: "#e8e0b8", wall: "#6a5a44" },
  fluffy: { top: "#f4e6f4", bottom: "#e0c8e6", floor: "#c8a488", rug: "#9a7ac8", rug2: "#f6dcef", wall: "#7a5a6a" },
  curious: { top: "#e4eef8", bottom: "#c6d8ee", floor: "#a8825e", rug: "#4a7ab0", rug2: "#f2d27a", wall: "#5a4a3e" },
  travellers: { top: "#fff0d6", bottom: "#f6d49a", floor: "#9a6a44", rug: "#c2563a", rug2: "#2e7a7a", wall: "#6a4028" },
  legends: { top: "#2a2a4a", bottom: "#4a3a6a", floor: "#6a4a3a", rug: "#3a4a8a", rug2: "#ffd36a", wall: "#3a2a2a" },
};

export const COSMETICS: Cosmetic[] = [
  ...PAGES.map((p) => {
    const th = ROOMS[p.id];
    return { id: `theme_${p.id}`, slot: "theme" as const, price: 0, album: p.id, swatch: `linear-gradient(160deg,${th.rug} 0 50%,${th.floor} 50%)`, theme: th };
  }),
  { id: "theme_moonlit", slot: "theme", price: 600, swatch: "linear-gradient(160deg,#3a4a7a 0 50%,#4a3e4a 50%)", theme: { top: "#1e2440", bottom: "#3a3a66", floor: "#4e4048", rug: "#3a4a7a", rug2: "#c8d4ff", wall: "#2a2030" } },
  { id: "theme_cabin", slot: "theme", price: 900, swatch: "linear-gradient(160deg,#a83a3a 0 50%,#8a5a3a 50%)", theme: { top: "#e8f2fa", bottom: "#bcd4ea", floor: "#8a5a3a", rug: "#a83a3a", rug2: "#f2ece0", wall: "#5a3a26" } },
  { id: "hat_none", slot: "hat", price: 0, swatch: "radial-gradient(circle,#9aa0aa 0 35%,#f2ece4 36%)", hat: 0 },
  { id: "hat_party", slot: "hat", price: 250, swatch: "conic-gradient(from 200deg at 50% 20%,#ff6f9a 0 20%,transparent 20%),#f2ece4", hat: 1 },
  { id: "hat_crown", slot: "hat", price: 400, swatch: "linear-gradient(#ffd34a,#e0962a)", hat: 2 },
  { id: "hat_chef", slot: "hat", price: 500, swatch: "radial-gradient(circle at 50% 35%,#ffffff 0 40%,#d8d0c6 41%)", hat: 3 },
  { id: "zzz_bubbles", slot: "zzz", price: 0, swatch: "radial-gradient(circle,#ffffff 0 30%,#bfe3ff 31% 45%,#f2ece4 46%)", zzz: 0 },
  { id: "zzz_stars", slot: "zzz", price: 250, swatch: "radial-gradient(circle,#fff6a0 0 30%,#ffc53d 31% 45%,#f2ece4 46%)", zzz: 1 },
  { id: "zzz_notes", slot: "zzz", price: 350, swatch: "linear-gradient(135deg,#a77bff,#4da3ff)", zzz: 2 },
  { id: "zzz_hearts", slot: "zzz", price: 500, swatch: "radial-gradient(circle at 35% 40%,#ff6f9a 0 22%,transparent 23%),radial-gradient(circle at 65% 40%,#ff6f9a 0 22%,transparent 23%),#f2ece4", zzz: 3 },
];

export const ZZZ_GLYPHS = ["z", "★", "♪", "♥"];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { theme: "theme_house", hat: "hat_none", zzz: "zzz_bubbles" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function pageReward(pageId: string): Cosmetic | undefined {
  return COSMETICS.find((c) => c.album === pageId);
}
