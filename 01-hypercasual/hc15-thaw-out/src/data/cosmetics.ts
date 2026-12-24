// Cosmetics (DESIGN.md §6 Shop): ice picks, ice tints and benches (which set the light). Looks only.
// Each finished hall gives a pick.

export type CosmeticSlot = "pick" | "ice" | "bench";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** Hall whose finished collection gives this item. */
  album?: string;
  swatch: string;
  /** Pick: blade, handle. Ice: light, deep. Bench: backdrop top, bottom. */
  colours: [string, string];
  /** Bench: dark enough for light text. */
  dark?: boolean;
}

const pick = (id: string, price: number, c: [string, string], album?: string): Cosmetic => ({ id: `pick_${id}`, slot: "pick", price, album, swatch: `linear-gradient(90deg,${c[0]} 0 45%,${c[1]} 46%)`, colours: c });
const ice = (id: string, price: number, c: [string, string]): Cosmetic => ({ id: `ice_${id}`, slot: "ice", price, swatch: `linear-gradient(135deg,${c[0]},${c[1]})`, colours: c });
const bench = (id: string, price: number, c: [string, string], dark: boolean): Cosmetic => ({ id: `bench_${id}`, slot: "bench", price, swatch: `linear-gradient(${c[0]},${c[1]})`, colours: c, dark });

export const COSMETICS: Cosmetic[] = [
  pick("classic", 0, ["#e6edf5", "#c7663a"]),
  pick("coral", 250, ["#e6edf5", "#ff5a6e"]),
  pick("lime", 350, ["#e6edf5", "#6cc72e"]),
  pick("midnight", 450, ["#c9d6ff", "#2b2f77"]),
  pick("gold", 600, ["#ffe08a", "#b97a10"]),
  pick("arctic", 300, ["#e6edf5", "#3b6fd4"], "arctic"),
  pick("fossil", 300, ["#fff3da", "#a5522a"], "fossil"),
  pick("ship", 300, ["#e6edf5", "#14808f"], "ship"),
  pick("attic", 300, ["#e6edf5", "#a5488f"], "attic"),
  pick("kingdom", 300, ["#ffe08a", "#7a2fa0"], "kingdom"),
  pick("space", 300, ["#d8fff4", "#4a3fb0"], "space"),
  ice("glacier", 0, ["#d9f4ff", "#3f9fe0"]),
  ice("mint", 300, ["#dcfff0", "#2fbf93"]),
  ice("rose", 450, ["#ffe6f0", "#ee6fa4"]),
  ice("aurora", 600, ["#c8ffe6", "#8a5fe8"]),
  bench("dusk", 0, ["#2b3f8c", "#8fb8f0"], true),
  bench("morning", 400, ["#6fc3ff", "#ffe3b8"], false),
  bench("sunset", 500, ["#7a2f86", "#ff9a6a"], true),
  bench("northern", 600, ["#0d2b52", "#2fbf93"], true),
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { pick: "pick_classic", ice: "ice_glacier", bench: "bench_dusk" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function hallRewards(hallId: string): Cosmetic[] {
  return COSMETICS.filter((c) => c.album === hallId);
}
