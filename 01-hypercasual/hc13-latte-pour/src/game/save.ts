// Latte Pour save data (stored through forge's tamper-checked SaveSlot).

import type { PowerUpId } from "../data/economy.ts";
import { ECONOMY } from "../data/economy.ts";
import type { Spot } from "./album.ts";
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
  album: { cafe: number; filled: Record<string, Spot>; encore: boolean };
  cafesDone: string[];
  encores: number;
  /** Every regular ever won over (for the album across cafés). */
  regulars: Record<string, number>;
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  cosmetics: { owned: string[]; cup: string; jug: string; counter: string; light: string };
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
    inv: { ghost: 0, slow: 0, spoon: 0, rich: 0 },
    gifted: { ghost: false, slow: false, spoon: false, rich: false },
    album: { cafe: 0, filled: {}, encore: false },
    cafesDone: [],
    encores: 0,
    regulars: {},
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: { owned: ["cup_classic", "jug_steel", "counter_cafe", "light_morning"], cup: "cup_classic", jug: "jug_steel", counter: "counter_cafe", light: "light_morning" },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
