// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

export type PowerUpId = "spark" | "moves" | "scissors" | "swap";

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
  { id: "spark", icon: "✨", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "moves", icon: "➕", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "scissors", icon: "✂️", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "swap", icon: "🔁", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  freeOnUnlock: 3,
  rewardedPerLevel: 3,
  rewardedPerDay: 20,
  /** "+5 moves" ads when the moves run out, per level (not counted in rewardedPerLevel). */
  outAdsPerLevel: 1,
  outAdMoves: 5,
  /** Moves the Extra Moves power-up and the pre-level boost give. */
  extraMoves: 3,
  interstitial: { firstLevel: 6, everyLevels: 3, minGapSec: 90 },
  coins: { base: 6, perStar: 3, difficultyEvery: 40, difficultyMax: 8, firstTryBonus: 0.25, trickyMultiplier: 2, grandBonus: 100, perCascadeString: 2 },
  startCoins: 100,
  streakBonusEvery: 7,
  shopLevel: 20,
  dailyLevel: 20,
};

/** Coins for a win; `cascade` is the strings lit beyond the first in the level's best cascade. */
export function levelCoins(n: number, stars: number, firstTry: boolean, tag: string, cascade = 0): number {
  const c = ECONOMY.coins;
  let coins = c.base + c.perStar * stars + Math.min(c.difficultyMax, Math.floor(n / c.difficultyEvery));
  if (firstTry) coins = Math.round(coins * (1 + c.firstTryBonus));
  if (tag === "tricky") coins *= c.trickyMultiplier;
  if (tag === "grand") coins += c.grandBonus;
  return coins + c.perCascadeString * Math.max(0, cascade);
}

/** Stars by undos (DESIGN.md §4): three with none, two with up to 3, one for finishing. */
export function starsFor(undos: number, capped: boolean): number {
  let s = undos === 0 ? 3 : undos <= 3 ? 2 : 1;
  if (capped) s = Math.min(2, s);
  return s;
}
