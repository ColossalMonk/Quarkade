// Every tunable number for prices, rewards, stars and ad limits (DESIGN.md §2-6).

export type PowerUpId = "laser" | "slow" | "glue" | "ropes";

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
  { id: "laser", icon: "🎯", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "slow", icon: "🐌", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "glue", icon: "🍯", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "ropes", icon: "🪢", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  hats: 3,
  /** Slow Swing: loads at half speed. */
  slowLoads: 4,
  /** Easier version: slower swing, wider perfect window. */
  easierPeriod: 1.35,
  easierWindow: 1.5,
  rewindAdsPerLevel: 1,
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
  itemCoins: 10,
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

/** ★★★ no hats lost and at least half the drops perfect; ★★ at most one hat lost; ★ finished. */
export function starsFor(hatsLost: number, perfects: number, loads: number, capped: boolean): number {
  if (hatsLost > 1) return 1;
  return hatsLost === 0 && perfects * 2 >= loads && !capped ? 3 : 2;
}
