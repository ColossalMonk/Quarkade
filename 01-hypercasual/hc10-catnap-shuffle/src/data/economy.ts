// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

export type PowerUpId = "hint" | "lullaby" | "basket" | "lure";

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
  { id: "hint", icon: "💡", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "lullaby", icon: "🎵", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "basket", icon: "🧺", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "lure", icon: "🧀", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
  /** "Calm the cat back to sleep" ads per level (not counted in rewardedPerLevel). */
  calmAdsPerLevel: 1,
  interstitial: { firstLevel: 6, everyLevels: 3, minGapSec: 90 },
  coins: { base: 6, perStar: 3, difficultyEvery: 40, difficultyMax: 8, firstTryBonus: 0.25, trickyMultiplier: 2, bigBonus: 100 },
  startCoins: 100,
  streakBonusEvery: 7,
  shopLevel: 20,
  dailyLevel: 20,
};

export function levelCoins(n: number, stars: number, firstTry: boolean, tag: string): number {
  const c = ECONOMY.coins;
  let coins = c.base + c.perStar * stars + Math.min(c.difficultyMax, Math.floor(n / c.difficultyEvery));
  if (firstTry) coins = Math.round(coins * (1 + c.firstTryBonus));
  if (tag === "tricky") coins *= c.trickyMultiplier;
  if (tag === "big") coins += c.bigBonus;
  return coins;
}

/** Stars by slides against par (DESIGN.md §4): ★★★ within par + 2, ★★ within par + 6, ★ for solving. */
export function starsFor(moves: number, par: number, capped: boolean): number {
  let s = moves <= par + 2 ? 3 : moves <= par + 6 ? 2 : 1;
  if (capped) s = Math.min(2, s);
  return s;
}
