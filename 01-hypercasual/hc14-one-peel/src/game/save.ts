// One Peel save data (stored through forge's tamper-checked SaveSlot).

import type { PowerUpId } from "../data/economy.ts";
import { ECONOMY } from "../data/economy.ts";
import type { Spot } from "./market.ts";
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
  market: { stall: number; filled: Record<string, Spot>; encore: boolean };
  stallsDone: string[];
  encores: number;
  /** Every fruit ever collected (best spot), across stalls. */
  fruits: Record<string, Spot>;
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  cosmetics: { owned: string[]; knife: string; board: string; light: string };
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
    inv: { guide: 0, spin: 0, sharp: 0, patch: 0 },
    gifted: { guide: false, spin: false, sharp: false, patch: false },
    market: { stall: 0, filled: {}, encore: false },
    stallsDone: [],
    encores: 0,
    fruits: {},
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: { owned: ["knife_classic", "board_stall", "light_morning"], knife: "knife_classic", board: "board_stall", light: "light_morning" },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
