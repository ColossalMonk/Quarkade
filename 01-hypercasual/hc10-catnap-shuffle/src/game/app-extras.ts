// Phone-app-only features (DESIGN.md §6): Catnap Shuffle's in-app products and the Daily Nap reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "catnap_remove_ads", consumable: false },
  { id: "catnap_starter_pack", consumable: false },
  { id: "catnap_coins_small", consumable: true },
  { id: "catnap_coins_medium", consumable: true },
  { id: "catnap_coins_large", consumable: true },
  { id: "catnap_powerup_bundle", consumable: true },
  { id: "catnap_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4110);
