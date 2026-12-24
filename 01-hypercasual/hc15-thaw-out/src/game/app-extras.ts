// Phone-app-only features (DESIGN.md §9): Thaw Out's in-app products and the Daily Dig reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "thaw_remove_ads", consumable: false },
  { id: "thaw_starter_pack", consumable: false },
  { id: "thaw_coins_small", consumable: true },
  { id: "thaw_coins_medium", consumable: true },
  { id: "thaw_coins_large", consumable: true },
  { id: "thaw_powerup_bundle", consumable: true },
  { id: "thaw_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4115);
