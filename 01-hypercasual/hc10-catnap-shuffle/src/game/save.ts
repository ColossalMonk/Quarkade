// Catnap Shuffle save data (stored through forge's tamper-checked SaveSlot).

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
  /** Current album page. */
  album: { page: number; met: number; seen: number; encore: boolean };
  pagesDone: string[];
  encores: number;
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  cosmetics: { owned: string[]; theme: string; hat: string; zzz: string };
  /** Recent levels' slides over par (for struggling players). */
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
    inv: { hint: 0, lullaby: 0, basket: 0, lure: 0 },
    gifted: { hint: false, lullaby: false, basket: false, lure: false },
    album: { page: 0, met: 0, seen: 0, encore: false },
    pagesDone: [],
    encores: 0,
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: { owned: ["theme_house", "hat_none", "zzz_bubbles"], theme: "theme_house", hat: "hat_none", zzz: "zzz_bubbles" },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
