// Rinse Reveal save data (stored through forge's tamper-checked SaveSlot).

import type { PowerUpId } from "../data/economy.ts";
import { ECONOMY } from "../data/economy.ts";
import type { Spot } from "./gallery.ts";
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
  gallery: { set: number; filled: Record<string, Spot>; encore: boolean };
  setsDone: string[];
  encores: number;
  /** Pattern families won or bought but not seen yet (the next levels use them first). */
  newPatterns: string[];
  sparkles: number;
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  /** Owned cosmetics (including pattern_* families) and what's in use. */
  cosmetics: { owned: string[]; nozzle: string; water: string; yard: string };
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
    inv: { turbo: 0, bucket: 0, squeegee: 0, rain: 0 },
    gifted: { turbo: false, bucket: false, squeegee: false, rain: false },
    gallery: { set: 0, filled: {}, encore: false },
    setsDone: [],
    encores: 0,
    newPatterns: [],
    sparkles: 0,
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: {
      owned: ["pattern_stripes", "pattern_dots", "pattern_checks", "nozzle_brass", "water_clear", "yard_driveway"],
      nozzle: "nozzle_brass",
      water: "water_clear",
      yard: "yard_driveway",
    },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
