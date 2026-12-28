// Cosmetics (DESIGN.md §6 Shop): cranes, hooks and skies. Looks only. Each finished district gives a crane.

export type CosmeticSlot = "crane" | "hook" | "sky";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  price: number;
  /** District whose finished skyline gives this item. */
  album?: string;
  swatch: string;
  /** Crane: body, shade. Hook: colour twice. */
  colours: [string, string];
  face?: "giraffe" | "robot";
  /** Sky: morning, noon, sunset, night, each [top, bottom]; empty = the district's own. */
  skies?: Array<[string, string]>;
}

const crane = (id: string, price: number, c: [string, string], more: Partial<Cosmetic> = {}): Cosmetic => ({ id: `crane_${id}`, slot: "crane", price, swatch: `linear-gradient(90deg,${c[0]} 0 60%,${c[1]} 61%)`, colours: c, ...more });
const hook = (id: string, price: number, c: string): Cosmetic => ({ id: `hook_${id}`, slot: "hook", price, swatch: c, colours: [c, c] });
const sky = (id: string, price: number, skies: Array<[string, string]>): Cosmetic => ({ id: `sky_${id}`, slot: "sky", price, swatch: `linear-gradient(${(skies[0] ?? ["#1f8df0", "#a9e6ff"]).join(",")})`, colours: ["", ""], skies });

export const COSMETICS: Cosmetic[] = [
  crane("classic", 0, ["#ffc21a", "#e88a00"]),
  crane("mint", 250, ["#3fd6a4", "#129a72"]),
  crane("pink", 350, ["#ff8fc0", "#e0488a"]),
  crane("robot", 450, ["#b9c7e6", "#6b7fb0"], { face: "robot" }),
  crane("giraffe", 600, ["#ffd35c", "#c9762b"], { face: "giraffe" }),
  crane("harbour", 300, ["#ff5a5a", "#b9262f"], { album: "harbour" }),
  crane("desert", 300, ["#ff9f5a", "#8e44ad"], { album: "desert" }),
  crane("snowtown", 300, ["#e8f6ff", "#5aa7e8"], { album: "snowtown" }),
  crane("jungle", 300, ["#7bd84a", "#2f8f3a"], { album: "jungle" }),
  crane("candy", 300, ["#ffc1e3", "#8ad7ff"], { album: "candy" }),
  crane("moon", 300, ["#d5d2ff", "#5a4fd0"], { album: "moon" }),
  hook("red", 0, "#ff4d5e"),
  hook("blue", 200, "#35a8ff"),
  hook("gold", 400, "#ffd21f"),
  hook("green", 300, "#4fd05a"),
  sky("local", 0, []),
  sky("peach", 400, [["#ff9ec0", "#fff0c9"], ["#ff8a6b", "#ffe1a8"], ["#b052d6", "#ff8fa8"], ["#33205e", "#c65fb0"]]),
  sky("lagoon", 500, [["#19c7c0", "#d5fff0"], ["#128fd6", "#8ff2ea"], ["#3e5fd8", "#7de0e6"], ["#0c2a5c", "#2fb0a8"]]),
  sky("aurora", 600, [["#5a6cf0", "#c8e6ff"], ["#3a3fb8", "#7af0c8"], ["#2a2a86", "#5fe0a8"], ["#10143f", "#2fbf93"]]),
];

export const DEFAULT_EQUIPPED: Record<CosmeticSlot, string> = { crane: "crane_classic", hook: "hook_red", sky: "sky_local" };

export function cosmetic(id: string): Cosmetic {
  return COSMETICS.find((c) => c.id === id) ?? COSMETICS[0];
}

export function districtRewards(id: string): Cosmetic[] {
  return COSMETICS.filter((c) => c.album === id);
}
