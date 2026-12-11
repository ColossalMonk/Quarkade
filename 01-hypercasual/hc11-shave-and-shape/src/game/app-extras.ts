// Phone-app-only features (DESIGN.md §6): Shave & Shape's in-app products and the Daily Run reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "shaveshape_remove_ads", consumable: false },
  { id: "shaveshape_starter_pack", consumable: false },
  { id: "shaveshape_coins_small", consumable: true },
  { id: "shaveshape_coins_medium", consumable: true },
  { id: "shaveshape_coins_large", consumable: true },
  { id: "shaveshape_powerup_bundle", consumable: true },
  { id: "shaveshape_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4111);
