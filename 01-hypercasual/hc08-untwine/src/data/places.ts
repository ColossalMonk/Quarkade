// The festival town (DESIGN.md §4): six places lit one after another, each with 8 decorations.
// Every string the player lights goes up in the current place; decorations light one after another.

export interface Decoration {
  id: string;
  name: string;
  icon: string;
}

export interface Place {
  id: string;
  icon: string;
  /** Night theme: sky top and bottom, board wood, bokeh tint. */
  top: string;
  bottom: string;
  wood: string;
  glow: string;
  decorations: Decoration[];
}

const D = (id: string, name: string, icon: string): Decoration => ({ id, name, icon });

export const PLACES: Place[] = [
  {
    id: "lane", icon: "🏮", top: "#141c3a", bottom: "#3a2a5a", wood: "#6a4a32", glow: "#ffb35a",
    decorations: [D("shops", "Shop Lights", "🏪"), D("cafe", "Café Lanterns", "☕"), D("bunting", "Bunting", "🎏"), D("stars", "Window Stars", "⭐"), D("tree", "Plane Tree", "🌳"), D("garland", "Lamp Garland", "💡"), D("fountain", "Fountain", "⛲"), D("bigstar", "Big Star", "🌟")],
  },
  {
    id: "market", icon: "🧺", top: "#13243a", bottom: "#2e4a5a", wood: "#7a5236", glow: "#ffd27a",
    decorations: [D("fruit", "Fruit Stalls", "🍊"), D("flowers", "Flower Cart", "💐"), D("bakery", "Bakery", "🥐"), D("cheese", "Cheese Hall", "🧀"), D("cocoa", "Cocoa Stand", "🍫"), D("fiddler", "Fiddlers", "🎻"), D("clock", "Clock Tower", "🕰️"), D("squaretree", "Square Tree", "🎄")],
  },
  {
    id: "canal", icon: "🌉", top: "#0f2238", bottom: "#1f4a6a", wood: "#5a4a3a", glow: "#8fd6ff",
    decorations: [D("boats", "Gondolas", "🛶"), D("swans", "Swans", "🦢"), D("teahouse", "Canal Café", "🍵"), D("willow", "Willow", "🌿"), D("lilies", "Water Lanterns", "🪷"), D("boathouse", "Boathouse", "🏠"), D("bridge", "Bridge Lights", "🌉"), D("fireworks", "Fireworks", "🎆")],
  },
  {
    id: "park", icon: "🌳", top: "#112a2a", bottom: "#2a4a3a", wood: "#5e4a30", glow: "#c8ff8a",
    decorations: [D("bandstand", "Bandstand", "🎺"), D("picnic", "Picnic Lights", "🧺"), D("pond", "Duck Pond", "🦆"), D("roses", "Rose Garden", "🌹"), D("kites", "Kites", "🪁"), D("rink", "Ice Rink", "⛸️"), D("meadow", "Firefly Meadow", "🌾"), D("oak", "Old Oak", "🌲")],
  },
  {
    id: "castle", icon: "🏰", top: "#1a1830", bottom: "#4a2a3a", wood: "#4e3a2e", glow: "#ff9a6a",
    decorations: [D("gate", "Gatehouse", "🚪"), D("banners", "Banners", "🚩"), D("torches", "Torches", "🔥"), D("hall", "Knights' Hall", "🛡️"), D("bells", "Tower Bells", "🔔"), D("dragon", "Dragon Kite", "🐉"), D("garden", "Castle Garden", "🌷"), D("crown", "Crown Tower", "👑")],
  },
  {
    id: "fair", icon: "🎪", top: "#24163a", bottom: "#5a2a4a", wood: "#6e4a3a", glow: "#ff8ad8",
    decorations: [D("carousel", "Carousel", "🎠"), D("candy", "Candy Floss", "🍭"), D("hoopla", "Ring Toss", "🎯"), D("tent", "Big Top", "🎪"), D("balloon", "Balloon Ride", "🎈"), D("telescope", "Star Gazers", "🔭"), D("wheel", "Big Wheel", "🎡"), D("skylanterns", "Sky Lanterns", "🌠")],
  },
];

/** Total stars needed to open each place. */
export const PLACE_STARS = [0, 60, 150, 250, 360, 480];

/** Strings a decoration needs: a little more further along and later in the place. */
export function stringsFor(place: number, decoration: number): number {
  return Math.round((6 + place * 2.2) * (0.85 + decoration * 0.05));
}
