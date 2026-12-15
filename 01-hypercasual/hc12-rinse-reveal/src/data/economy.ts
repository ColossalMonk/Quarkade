// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

export type PowerUpId = "turbo" | "bucket" | "squeegee" | "rain";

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
  { id: "turbo", icon: "🌀", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "bucket", icon: "🪣", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "squeegee", icon: "🧽", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "rain", icon: "🌧", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  /** Water left needed for ★★★ and ★★ (share of the tank). */
  starAt: [0.35, 0.15],
  /** The refill ad when the tank runs dry. */
  refillShare: 0.5,
  refillAdsPerLevel: 1,
  bucketShare: 0.4,
  turboSeconds: 10,
  sparkleCoins: 5,
  /** Combo: new grime washed in one stroke raises the multiplier at these cell counts. */
  comboAt: [120, 360],
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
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

/** Stars by water left (DESIGN.md §4); a chipped sticker costs one; caps and the refill ad. */
export function starsFor(waterLeft: number, chipped: boolean, capped: boolean, refilled: boolean): number {
  let s = waterLeft >= ECONOMY.starAt[0] ? 3 : waterLeft >= ECONOMY.starAt[1] ? 2 : 1;
  if (chipped) s = Math.max(1, s - 1);
  if (capped) s = Math.min(2, s);
  if (refilled) s = 1;
  return s;
}
