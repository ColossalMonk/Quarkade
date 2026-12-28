// Phone-app-only features (DESIGN.md §9): Crane Day's in-app products and the Daily Lift reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "crane_remove_ads", consumable: false },
  { id: "crane_starter_pack", consumable: false },
  { id: "crane_coins_small", consumable: true },
  { id: "crane_coins_medium", consumable: true },
  { id: "crane_coins_large", consumable: true },
  { id: "crane_powerup_bundle", consumable: true },
  { id: "crane_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4116);
