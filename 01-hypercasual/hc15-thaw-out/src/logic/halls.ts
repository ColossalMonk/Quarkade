// The museum (DESIGN.md §6): six halls of 5 finds and 3 animals. Halls marked `ready` have their
// drawings (view/items.ts, items-more.ts).

export interface Item {
  id: string;
  animal: boolean;
}

export interface Hall {
  id: string;
  icon: string;
  ready: boolean;
  /** Hall colours: wall, floor. */
  wall: string;
  floor: string;
  items: Item[];
}

const hall = (id: string, icon: string, ready: boolean, wall: string, floor: string, list: string): Hall => ({
  id, icon, ready, wall, floor,
  items: list.split(" ").map((s) => ({ id: s.replace("*", ""), animal: s.endsWith("*") })),
});

export const HALLS: Hall[] = [
  hall("arctic", "🏔️", true, "#3b6fd4", "#dff1ff", "lantern compass penguin* goggles sled seal* radio fox*"),
  hall("fossil", "🦴", true, "#c7663a", "#ffe6c2", "ammonite egg mammoth* amber footprint sabre* tooth dodo*"),
  hall("ship", "⚓", true, "#14808f", "#c9f2ee", "anchor chest turtle* bell spyglass octopus* bottle otter*"),
  hall("attic", "🧸", true, "#a5488f", "#ffe0f2", "teddy top kitten* robot musicbox hedgehog* kite owl*"),
  hall("kingdom", "👑", true, "#b98317", "#fff0bf", "crown goblet snake* mask scarab falcon* vase desertfox*"),
  hall("space", "🚀", true, "#4a3fb0", "#dcd8ff", "satellite helmet puppy* meteorite rover bunny* raygun alien*"),
];

export const READY = HALLS.filter((h) => h.ready);
export const HALL_STARS = [0, 20, 40, 60, 80, 100];
export const ITEMS = HALLS.flatMap((h) => h.items);
export const itemById = (id: string): Item => ITEMS.find((i) => i.id === id) ?? ITEMS[0];
