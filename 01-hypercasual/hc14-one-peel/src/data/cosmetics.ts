// Cosmetics (DESIGN.md §4 Shop): knives, boards and the kitchen light. Looks only. Each finished
// market stall gives a knife.

export type CosmeticSlot = "knife" | "board" | "light";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Stall whose finished collection gives this item. */
  album?: string;
  swatch: string;
  /** Knife: blade, handle. */
  knife?: [string, string];
  /** Board: light, dark; null = the stall's own. */
  board?: [string, string] | null;
  light?: { tint: string; strength: number; bg: [string, string] };
}

const knife = (id: string, price: number, c: [string, string], album?: string): Cosmetic => ({ id: `knife_${id}`, slot: "knife", price, album, swatch: `linear-gradient(90deg,${c[0]} 0 55%,${c[1]} 56%)`, knife: c });
const board = (id: string, price: number, c: [string, string] | null, sw: string): Cosmetic => ({ id: `board_${id}`, slot: "board", price, swatch: sw, board: c });

export const COSMETICS: Cosmetic[] = [
  knife("classic", 0, ["#d8dee4", "#8a5a2a"]),
  knife("chef", 250, ["#c8d0d8", "#1d1d24"]),
  knife("ceramic", 350, ["#fafafa", "#3a3a3a"]),
  knife("copper", 450, ["#e0a070", "#5a3a2a"]),
  knife("gold", 600, ["#f2cf5b", "#2a2a2a"]),
  knife("orchard", 300, ["#d8dee4", "#c8303a"], "orchard"),
  knife("citrus", 300, ["#d8dee4", "#f7931e"], "citrus"),
  knife("tropical", 300, ["#d8dee4", "#2aa88a"], "tropical"),
  knife("berry", 300, ["#d8dee4", "#8a3a7a"], "berry"),
  knife("exotic", 300, ["#d8dee4", "#e8307a"], "exotic"),
  knife("giant", 300, ["#d8dee4", "#3a8a3a"], "giant"),
  board("stall", 0, null, "linear-gradient(135deg,#d9a66b,#f1eee8,#7ec8c8)"),
  board("oak", 300, ["#d9a66b", "#b07c45"], "linear-gradient(135deg,#d9a66b,#b07c45)"),
  board("walnut", 450, ["#7a5236", "#4b3020"], "linear-gradient(135deg,#7a5236,#4b3020)"),
  board("bamboo", 450, ["#e8d08a", "#c8a85a"], "repeating-linear-gradient(90deg,#e8d08a 0 8px,#c8a85a 9px 10px)"),
  board("olive", 600, ["#c8a878", "#8a6a3a"], "linear-gradient(135deg,#c8a878,#6a4a2a)"),
  { id: "light_morning", slot: "light", price: 0, swatch: "linear-gradient(135deg,#fff3d6,#ffd9a0)", light: { tint: "#fff1d6", strength: 0.06, bg: ["#f6efe2", "#e2d4bc"] } },
  { id: "light_garden", slot: "light", price: 400, swatch: "linear-gradient(135deg,#dff2d8,#9ccf8a)", light: { tint: "#d8f0c8", strength: 0.12, bg: ["#e6f4dc", "#bcd8a8"] } },
  { id: "light_night", slot: "light", price: 600, swatch: "linear-gradient(135deg,#2a2346,#f2b25c)", light: { tint: "#f2a65a", strength: 0.2, bg: ["#2b2440", "#4a3550"] } },
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { knife: "knife_classic", board: "board_stall", light: "light_morning" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function stallRewards(stallId: string): Cosmetic[] {
  return COSMETICS.filter((c) => c.album === stallId);
}
