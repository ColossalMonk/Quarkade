// Cosmetics (DESIGN.md §4 Shop): cups and saucers, jugs, counters and the café light. Looks only.
// Each finished café gives its own cup.

export type CosmeticSlot = "cup" | "jug" | "counter" | "light";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Café whose finished menu gives this item. */
  album?: string;
  swatch: string;
  /** Cup: glaze, inner rim, saucer. */
  cup?: [string, string, string];
  /** Jug: body, shine. */
  jug?: [string, string];
  /** Counter: light, dark, surface (0 wood, 1 marble, 2 terrazzo, 3 tiles); null = the café's own. */
  counter?: [string, string, number] | null;
  /** Light: tint over the scene and the page background. */
  light?: { tint: string; strength: number; bg: [string, string]; rain: boolean };
}

const cup = (id: string, price: number, c: [string, string, string], album?: string): Cosmetic => ({ id: `cup_${id}`, slot: "cup", price, album, swatch: `radial-gradient(circle,${c[1]} 0 40%,${c[0]} 41% 62%,${c[2]} 63%)`, cup: c });

export const COSMETICS: Cosmetic[] = [
  cup("classic", 0, ["#f6f1e8", "#e6dccb", "#ece5d8"]),
  cup("speckled", 250, ["#efe6d6", "#d9cbb2", "#e4d9c4"]),
  cup("sage", 300, ["#b9cfae", "#9fb894", "#cfdcc6"]),
  cup("cobalt", 400, ["#3b5ba5", "#2c4687", "#e9edf5"]),
  cup("blush", 450, ["#f3c6c8", "#e2a9ad", "#f7e3e3"]),
  cup("corner", 300, ["#e9a15b", "#c98140", "#f4e4cf"], "corner"),
  cup("paris", 300, ["#ffffff", "#e8d9a8", "#f4ead0"], "paris"),
  cup("tokyo", 300, ["#5f6f52", "#46553b", "#d8cdb5"], "tokyo"),
  cup("nordic", 300, ["#2f3b45", "#222b33", "#d9d4cc"], "nordic"),
  cup("seaside", 300, ["#7fc8d6", "#5aa9b8", "#f2ead8"], "seaside"),
  cup("rooftop", 300, ["#d8e6cf", "#b7cba9", "#efe8da"], "rooftop"),
  { id: "jug_steel", slot: "jug", price: 0, swatch: "linear-gradient(135deg,#f3f5f7,#9aa3ad)", jug: ["#c9d0d6", "#ffffff"] },
  { id: "jug_copper", slot: "jug", price: 300, swatch: "linear-gradient(135deg,#f6c39a,#b8673a)", jug: ["#d38956", "#ffd9b8"] },
  { id: "jug_enamel", slot: "jug", price: 400, swatch: "linear-gradient(135deg,#ff9e9e,#e25c5c)", jug: ["#ef6f6f", "#ffd0d0"] },
  { id: "jug_gold", slot: "jug", price: 600, swatch: "linear-gradient(135deg,#fff3b0,#e8b93c)", jug: ["#e9bd45", "#fff3c2"] },
  { id: "counter_cafe", slot: "counter", price: 0, swatch: "linear-gradient(135deg,#c8925a,#e8e2da,#5d4a3a)", counter: null },
  { id: "counter_oak", slot: "counter", price: 300, swatch: "linear-gradient(135deg,#d9a66b,#b07c45)", counter: ["#d9a66b", "#b07c45", 0] },
  { id: "counter_marble", slot: "counter", price: 450, swatch: "linear-gradient(135deg,#f4f2ee,#c9c4bc)", counter: ["#f1eee8", "#c7c1b7", 1] },
  { id: "counter_terrazzo", slot: "counter", price: 500, swatch: "radial-gradient(circle at 30% 30%,#e58f6a 0 3px,transparent 4px),radial-gradient(circle at 70% 60%,#6aa58f 0 3px,transparent 4px),#ece4d8", counter: ["#ece4d8", "#cdbfac", 2] },
  { id: "counter_walnut", slot: "counter", price: 500, swatch: "linear-gradient(135deg,#7a5236,#4b3020)", counter: ["#7a5236", "#4b3020", 0] },
  { id: "light_morning", slot: "light", price: 0, swatch: "linear-gradient(135deg,#fff3d6,#ffd9a0)", light: { tint: "#fff1d6", strength: 0.08, bg: ["#f7e3c8", "#e8c9a0"], rain: false } },
  { id: "light_rainy", slot: "light", price: 400, swatch: "linear-gradient(135deg,#c9d6e3,#8ea3b8)", light: { tint: "#b9cbe0", strength: 0.16, bg: ["#c9d3dd", "#97a6b6"], rain: true } },
  { id: "light_night", slot: "light", price: 600, swatch: "linear-gradient(135deg,#2a2346,#f2b25c)", light: { tint: "#f2a65a", strength: 0.2, bg: ["#2b2440", "#4a3550"], rain: false } },
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { cup: "cup_classic", jug: "jug_steel", counter: "counter_cafe", light: "light_morning" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function cafeRewards(cafeId: string): Cosmetic[] {
  return COSMETICS.filter((c) => c.album === cafeId);
}
