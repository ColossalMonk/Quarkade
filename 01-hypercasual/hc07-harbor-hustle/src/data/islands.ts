// The sea chart (DESIGN.md §4): six islands joined by ferry routes, each with a town of 8 buildings.
// Every passenger carried is a visitor to the current island; buildings go up one after another.

export interface Building {
  id: string;
  name: string;
  icon: string;
}

export interface Island {
  id: string;
  icon: string;
  /** Harbour theme: water deep/shallow, quay stone, grass, pier wood. */
  deep: string;
  shallow: string;
  stone: string;
  grass: string;
  wood: string;
  buildings: Building[];
}

const B = (id: string, name: string, icon: string): Building => ({ id, name, icon });

export const ISLANDS: Island[] = [
  {
    id: "cove", icon: "⚓", deep: "#1d5a7a", shallow: "#4aa0c0", stone: "#9a9488", grass: "#6f9a4a", wood: "#a77b4f",
    buildings: [B("bait", "Bait Shop", "🪝"), B("cafe", "Harbour Café", "☕"), B("market", "Fish Market", "🐟"), B("cottages", "Cottage Row", "🏠"), B("netloft", "Net Loft", "🕸️"), B("boathouse", "Boathouse", "🛶"), B("chapel", "Sea Chapel", "⛪"), B("lighthouse", "Old Lighthouse", "🗼")],
  },
  {
    id: "lighthouse", icon: "🗼", deep: "#1a4f6e", shallow: "#3f8fb0", stone: "#a8a090", grass: "#7a9a5a", wood: "#9a6e45",
    buildings: [B("keeper", "Keeper's Lodge", "🏡"), B("bell", "Fog Bell", "🔔"), B("gulls", "Gull Cliff", "🕊️"), B("tearoom", "Tea Room", "🫖"), B("museum", "Ship Museum", "🏛️"), B("garden", "Cliff Garden", "🌼"), B("radio", "Radio Hut", "📻"), B("beacon", "Great Beacon", "💡")],
  },
  {
    id: "market", icon: "🧺", deep: "#235a6a", shallow: "#57a8a8", stone: "#b0a08a", grass: "#8aa95a", wood: "#b0844f",
    buildings: [B("stalls", "Fruit Stalls", "🍊"), B("bakery", "Bakery", "🥖"), B("spices", "Spice Shop", "🌶️"), B("cheese", "Cheese Hall", "🧀"), B("flowers", "Flower Stand", "💐"), B("tailor", "Tailor", "🧵"), B("clock", "Clock Tower", "🕰️"), B("hall", "Market Hall", "🏪")],
  },
  {
    id: "shipwright", icon: "🛠️", deep: "#1f4a5a", shallow: "#4f8a96", stone: "#8f8a86", grass: "#5f8a4a", wood: "#8a5f3a",
    buildings: [B("sawmill", "Sawmill", "🪚"), B("ropewalk", "Ropewalk", "🪢"), B("sails", "Sail Loft", "⛵"), B("forge", "Anchor Forge", "⚒️"), B("paint", "Paint Shed", "🎨"), B("drydock", "Dry Dock", "🚢"), B("crane", "Harbour Crane", "🏗️"), B("launch", "Launch Ramp", "🎉")],
  },
  {
    id: "festival", icon: "🎪", deep: "#24406e", shallow: "#5a7ac0", stone: "#a49aa8", grass: "#7a9a6a", wood: "#a0704a",
    buildings: [B("bunting", "Bunting Street", "🎏"), B("bandstand", "Bandstand", "🎺"), B("carousel", "Carousel", "🎠"), B("icecream", "Ice-Cream Hut", "🍦"), B("lanterns", "Lantern Walk", "🏮"), B("stage", "Open-Air Stage", "🎭"), B("wheel", "Big Wheel", "🎡"), B("fireworks", "Fireworks Pier", "🎆")],
  },
  {
    id: "sunset", icon: "🌅", deep: "#3a2f5a", shallow: "#8a6aa8", stone: "#b0948a", grass: "#a08a5a", wood: "#9a6040",
    buildings: [B("villas", "Beach Villas", "🏖️"), B("palms", "Palm Walk", "🌴"), B("spa", "Shell Spa", "🐚"), B("dock", "Yacht Club", "🛥️"), B("terrace", "Sunset Terrace", "🍹"), B("observatory", "Star Deck", "🔭"), B("gardens", "Moon Gardens", "🌙"), B("grand", "Grand Hotel", "🏨")],
  },
];

/** Total stars needed to open each island's route. */
export const ROUTE_STARS = [0, 60, 150, 250, 360, 480];

/** Visitors a building needs: a little more up the chart and later in the town. */
export function visitorsFor(island: number, building: number): number {
  return Math.round((50 + island * 14) * (0.85 + building * 0.05));
}
