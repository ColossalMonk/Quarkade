// Phone-app-only features (DESIGN.md §6): Marble Junction's in-app products and the Daily Run reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "marble_remove_ads", consumable: false },
  { id: "marble_starter_pack", consumable: false },
  { id: "marble_coins_small", consumable: true },
  { id: "marble_coins_medium", consumable: true },
  { id: "marble_coins_large", consumable: true },
  { id: "marble_powerup_bundle", consumable: true },
  { id: "marble_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4109);
