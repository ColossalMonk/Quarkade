// Every tunable number for prices, rewards, stars and ad limits (DESIGN.md §2-6).

export type PowerUpId = "xray" | "pad" | "hammer" | "lamp";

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
  { id: "xray", icon: "🩻", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "pad", icon: "🧣", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "hammer", icon: "🔨", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "lamp", icon: "🔥", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  hearts: 3,
  hammerForce: 2,
  /** Undoing this many strikes in a level caps it at two stars. */
  undoCap: 3,
  /** Easier version: extra heart, and the ice shatters with this much more left. */
  easierRest: 0.14,
  repairAdsPerLevel: 1,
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

/** ★★★ at par + 0-1, ★★ at par + 2-3, else ★; each heart lost costs one; never below ★. */
export function starsFor(strikes: number, par: number, heartsLost: number, capped: boolean): number {
  let s = strikes <= par + 1 ? 3 : strikes <= par + 3 ? 2 : 1;
  s -= heartsLost;
  if (capped) s = Math.min(2, s);
  return Math.max(1, s);
}
