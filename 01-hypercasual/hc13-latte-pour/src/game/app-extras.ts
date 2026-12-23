// Phone-app-only features (DESIGN.md §6): Latte Pour's in-app products and the Daily Pour reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "latte_remove_ads", consumable: false },
  { id: "latte_starter_pack", consumable: false },
  { id: "latte_coins_small", consumable: true },
  { id: "latte_coins_medium", consumable: true },
  { id: "latte_coins_large", consumable: true },
  { id: "latte_powerup_bundle", consumable: true },
  { id: "latte_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4113);
