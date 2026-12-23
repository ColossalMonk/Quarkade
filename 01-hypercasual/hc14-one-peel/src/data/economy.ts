// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

import { STAR_AT } from "../logic/peel.ts";

export type PowerUpId = "guide" | "spin" | "sharp" | "patch";

export interface PowerUpInfo {
  id: PowerUpId;
  icon: string;
  unlockLevel: number;
  price: number;
  adsPerLevel: number;
  adsPerDay?: number;
  capsStars: boolean;
  key: string;
}

export const POWER_UPS: PowerUpInfo[] = [
  { id: "guide", icon: "🧭", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "spin", icon: "🐢", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "sharp", icon: "🔪", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: false, key: "e" },
  { id: "patch", icon: "🩹", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  glueAdsPerLevel: 1,
  spinSeconds: 10,
  sharpSeconds: 15,
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
  fruitCoins: 10,
  interstitial: { firstLevel: 6, everyLevels: 3, minGapSec: 90 },
  coins: { base: 6, perStar: 3, difficultyEvery: 40, difficultyMax: 8, firstTryBonus: 0.25, bigMultiplier: 2, grandBonus: 100 },
  startCoins: 100,
  streakBonusEvery: 7,
  shopLevel: 20,
  dailyLevel: 20,
};

export function levelCoins(n: number, stars: number, firstTry: boolean, tag: string): number {
  const c = ECONOMY.coins;
  let coins = c.base + c.perStar * stars + Math.min(c.difficultyMax, Math.floor(n / c.difficultyEvery));
  if (firstTry) coins = Math.round(coins * (1 + c.firstTryBonus));
  if (tag === "big") coins *= c.bigMultiplier;
  if (tag === "grand") coins += c.grandBonus;
  return coins;
}

/** Stars by one-piece coverage (75 / 88 / 95 %, logic/peel.ts STAR_AT); glue and Patch Up cap at ★★. */
export function starsFor(coverage: number, capped: boolean): number {
  let s = coverage >= STAR_AT[2] ? 3 : coverage >= STAR_AT[1] ? 2 : coverage >= STAR_AT[0] ? 1 : 0;
  if (capped) s = Math.min(2, s);
  return s;
}
