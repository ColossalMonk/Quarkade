// Shave & Shape save data (stored through forge's tamper-checked SaveSlot).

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
  /** The shelf being filled: soap id -> best stars. */
  shelf: { shelf: number; filled: Record<string, number>; encore: boolean };
  shelvesDone: string[];
  encores: number;
  /** Soap types won or bought but not played yet (the next levels use them first). */
  newSoaps?: string[];
  /** Charms freed whole, by kind. */
  charms: number[];
  day: AdDay;
  levelsSinceAd: number;
  settings: { sound: boolean; haptics: boolean; music: boolean; colorblind: boolean; lang: string };
  /** Owned cosmetics (including scent_* soap types) and what's in use. */
  cosmetics: { owned: string[]; bench: string; blade: string; wrap: string };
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
    inv: { guide: 0, steady: 0, rough: 0, sponge: 0 },
    gifted: { guide: false, steady: false, rough: false, sponge: false },
    shelf: { shelf: 0, filled: {}, encore: false },
    shelvesDone: [],
    encores: 0,
    newSoaps: [],
    charms: [0, 0, 0, 0, 0, 0],
    day: { key: "", rewarded: 0, byItem: {} },
    levelsSinceAd: 0,
    settings: { sound: true, haptics: true, music: true, colorblind: false, lang: "" },
    cosmetics: {
      owned: ["scent_milk", "scent_lavender", "scent_mint", "scent_strawberry", "bench_bath", "blade_knife", "wrap_kraft"],
      bench: "bench_bath",
      blade: "blade_knife",
      wrap: "wrap_kraft",
    },
    skill: [],
    noAds: false,
    reminder: false,
    daily: emptyDailyState(),
  };
}
