// Phone-app-only features (DESIGN.md §6): Untwine's in-app products and the Daily Glow reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "untwine_remove_ads", consumable: false },
  { id: "untwine_starter_pack", consumable: false },
  { id: "untwine_coins_small", consumable: true },
  { id: "untwine_coins_medium", consumable: true },
  { id: "untwine_coins_large", consumable: true },
  { id: "untwine_powerup_bundle", consumable: true },
  { id: "untwine_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4108);
