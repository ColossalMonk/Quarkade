// Thaw Out save data (stored through forge's tamper-checked SaveSlot).

import type { PowerUpId } from "../data/economy.ts";
import { ECONOMY } from "../data/economy.ts";
import type { DailyState } from "../../../../forge/src/ui/daily.ts";
import { emptyDailyState } from "../../../../forge/src/ui/daily.ts";
import type { AdDay } from "../../../../forge/src/ui/ads.ts";

export interface SaveData {
  level: number;
  stars: Record<string, number>;
  totalStars: number;
  coins: number;
  inv: Record<PowerUpId, number>;
  gifted: Record<PowerUpId, boolean>;
  museum: { hall: number; filled: Record<string, number>; encore: boolean };
  hallsDone: string[];
  encores: number;
  /** Every item ever freed (best stars), across halls. */
  items: Record<string, number>;
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  cosmetics: { owned: string[]; pick: string; ice: string; bench: string };
  skill: number[];
  noAds: boolean;
  reminder: boolean;
  daily: DailyState;
}

export const SAVE_VERSION = 1;

export function defaultSave(): SaveData {
  return {
    level: 1,
    stars: {},
    totalStars: 0,
    coins: ECONOMY.startCoins,
    inv: { xray: 0, pad: 0, hammer: 0, lamp: 0 },
    gifted: { xray: false, pad: false, hammer: false, lamp: false },
    museum: { hall: 0, filled: {}, encore: false },
    hallsDone: [],
    encores: 0,
    items: {},
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: { owned: ["pick_classic", "ice_glacier", "bench_dusk"], pick: "pick_classic", ice: "ice_glacier", bench: "bench_dusk" },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
