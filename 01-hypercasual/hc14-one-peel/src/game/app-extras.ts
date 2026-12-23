// Phone-app-only features (DESIGN.md §6): One Peel's in-app products and the Daily Peel reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "peel_remove_ads", consumable: false },
  { id: "peel_starter_pack", consumable: false },
  { id: "peel_coins_small", consumable: true },
  { id: "peel_coins_medium", consumable: true },
  { id: "peel_coins_large", consumable: true },
  { id: "peel_powerup_bundle", consumable: true },
  { id: "peel_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4114);
