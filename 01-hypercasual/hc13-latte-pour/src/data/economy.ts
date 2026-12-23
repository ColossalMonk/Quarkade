// Every tunable number for prices, rewards and ad limits (DESIGN.md §3-4).

export type PowerUpId = "ghost" | "slow" | "spoon" | "rich";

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
  { id: "ghost", icon: "👻", unlockLevel: 8, price: 100, adsPerLevel: 1, capsStars: false, key: "q" },
  { id: "slow", icon: "🐢", unlockLevel: 15, price: 150, adsPerLevel: 1, capsStars: false, key: "w" },
  { id: "spoon", icon: "🥄", unlockLevel: 25, price: 200, adsPerLevel: 1, capsStars: true, key: "e" },
  { id: "rich", icon: "☁️", unlockLevel: 40, price: 250, adsPerLevel: 1, adsPerDay: 5, capsStars: true, key: "r" },
];

export const ECONOMY = {
  /** Match % for ★, ★★, ★★★. */
  starAt: [60, 75, 90],
  /** Spills that ruin the cup. */
  maxSpills: 3,
  /** Serving opens once the cup is this full. */
  serveAt: 0.5,
  freshCupAdsPerLevel: 1,
  slowSeconds: 10,
  /** Spoon scoop radius (× R). */
  spoonRadius: 0.13,
  /** Coins per regular joining the album. */
  regularCoins: 10,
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

/** Stars by match % (DESIGN.md §4); Spoon/Rich Foam cap at ★★, a fresh cup from the ad gives ★. 0 = not passed. */
export function starsFor(match: number, capped: boolean, freshCup: boolean): number {
  const [one, two, three] = ECONOMY.starAt;
  let s = match >= three ? 3 : match >= two ? 2 : match >= one ? 1 : 0;
  if (capped) s = Math.min(2, s);
  if (freshCup && s > 0) s = 1;
  return s;
}
