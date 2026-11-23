// Phone-app-only features (DESIGN.md §6): Harbor Hustle's in-app products and the Daily Regatta reminder,
// on top of forge's shared store/reminder code. Imported only when VITE_PLATFORM === "app".

import { makeAppExtras } from "../../../../forge/src/app/app-extras.ts";
import type { IapProduct } from "../../../../forge/src/app/app-extras.ts";

export const PRODUCTS: IapProduct[] = [
  { id: "harbor_remove_ads", consumable: false },
  { id: "harbor_starter_pack", consumable: false },
  { id: "harbor_coins_small", consumable: true },
  { id: "harbor_coins_medium", consumable: true },
  { id: "harbor_coins_large", consumable: true },
  { id: "harbor_powerup_bundle", consumable: true },
  { id: "harbor_cosmetics_all", consumable: false },
];

export const { initStore, productInfo, buy, restore, setDailyReminder } = makeAppExtras(PRODUCTS, 4107);
