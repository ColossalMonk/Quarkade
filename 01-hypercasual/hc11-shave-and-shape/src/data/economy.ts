// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

export type PowerUpId = "guide" | "steady" | "rough" | "sponge";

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
  { id: "guide", icon: "📐", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "steady", icon: "🖐", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: true, key: "w" },
  { id: "rough", icon: "🔪", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: false, key: "e" },
  { id: "sponge", icon: "🧽", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: false, key: "r" },
];

export const ECONOMY = {
  cracks: 3,
  /** Match needed for ★, ★★, ★★★. */
  starAt: [0.7, 0.85, 0.95],
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
  /** "Mend the bar" ads when it breaks, per level (not counted in rewardedPerLevel). */
  mendAdsPerLevel: 1,
  steadySeconds: 15,
  charmCoins: 20,
  interstitial: { firstLevel: 6, everyLevels: 3, minGapSec: 90 },
  coins: { base: 6, perStar: 3, difficultyEvery: 40, difficultyMax: 8, firstTryBonus: 0.25, showpieceMultiplier: 2, grandBonus: 100 },
  startCoins: 100,
  streakBonusEvery: 7,
  shopLevel: 20,
  dailyLevel: 20,
};

export function levelCoins(n: number, stars: number, firstTry: boolean, tag: string): number {
  const c = ECONOMY.coins;
  let coins = c.base + c.perStar * stars + Math.min(c.difficultyMax, Math.floor(n / c.difficultyEvery));
  if (firstTry) coins = Math.round(coins * (1 + c.firstTryBonus));
  if (tag === "showpiece") coins *= c.showpieceMultiplier;
  if (tag === "grand") coins += c.grandBonus;
  return coins;
}

/** Stars by match (DESIGN.md §4): Steady Hand caps at 2, playing on after a mend gives 1. */
export function starsFor(match: number, capped: boolean, mended: boolean): number {
  let s = match >= ECONOMY.starAt[2] ? 3 : match >= ECONOMY.starAt[1] ? 2 : match >= ECONOMY.starAt[0] ? 1 : 0;
  if (s && mended) s = 1;
  if (capped) s = Math.min(2, s);
  return s;
}
