// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

export type PowerUpId = "slowmo" | "hold" | "magnet" | "net";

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
  { id: "slowmo", icon: "🐢", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "hold", icon: "✋", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "magnet", icon: "🧲", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "net", icon: "🪣", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  hearts: 3,
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
  /** "+1 heart" ads when the hearts run out, per level (not counted in rewardedPerLevel). */
  heartAdsPerLevel: 1,
  slowmoSeconds: 10,
  slowmoFactor: 0.5,
  holdSeconds: 6,
  netSeconds: 15,
  /** Speed of the easier version after 3 restarts. */
  easierSpeed: 0.8,
  interstitial: { firstLevel: 6, everyLevels: 3, minGapSec: 90 },
  coins: { base: 6, perStar: 3, difficultyEvery: 40, difficultyMax: 8, firstTryBonus: 0.25, trickyMultiplier: 2, grandBonus: 100, perStreak10: 1 },
  startCoins: 100,
  streakBonusEvery: 7,
  shopLevel: 20,
  dailyLevel: 20,
};

/** Coins for a win; `bestStreak` is the most right cups in a row. */
export function levelCoins(n: number, stars: number, firstTry: boolean, tag: string, bestStreak = 0): number {
  const c = ECONOMY.coins;
  let coins = c.base + c.perStar * stars + Math.min(c.difficultyMax, Math.floor(n / c.difficultyEvery));
  if (firstTry) coins = Math.round(coins * (1 + c.firstTryBonus));
  if (tag === "tricky") coins *= c.trickyMultiplier;
  if (tag === "grand") coins += c.grandBonus;
  return coins + c.perStreak10 * Math.floor(bestStreak / 10);
}

/** Stars by hearts lost (DESIGN.md §4): three with none, two with one, one with two. */
export function starsFor(heartsLost: number, capped: boolean, continued: boolean): number {
  if (continued) return 1;
  let s = heartsLost === 0 ? 3 : heartsLost === 1 ? 2 : 1;
  if (capped) s = Math.min(2, s);
  return s;
}
