// Crane Day save data (stored through forge's tamper-checked SaveSlot).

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
  skyline: { district: number; filled: Record<string, number>; encore: boolean };
  districtsDone: string[];
  encores: number;
  /** Every building ever finished (best stars), across districts. */
  buildings: Record<string, number>;
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  cosmetics: { owned: string[]; crane: string; hook: string; sky: string };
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
    inv: { laser: 0, slow: 0, glue: 0, ropes: 0 },
    gifted: { laser: false, slow: false, glue: false, ropes: false },
    skyline: { district: 0, filled: {}, encore: false },
    districtsDone: [],
    encores: 0,
    buildings: {},
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: { owned: ["crane_classic", "hook_red", "sky_local"], crane: "crane_classic", hook: "hook_red", sky: "sky_local" },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
