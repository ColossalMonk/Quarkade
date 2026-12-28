// The skyline tour (DESIGN.md §6): six districts of 8 buildings, one resident each. Districts marked
// `ready` have their buildings, residents and loads drawn (all of them since v1.0).

export interface Building {
  id: string;
  /** Look: floors, width, body and roof colours, roof kind (view/city.ts). */
  floors: number;
  w: number;
  wall: string;
  trim: string;
  roof: "gable" | "dome" | "flat" | "lamp" | "onion" | "wave" | "leaf" | "scoop" | "doughnut" | "lolly" | "rocket" | "dish" | "star";
  sign: string;
  topper: string;
}

export interface District {
  id: string;
  icon: string;
  ready: boolean;
  /** Sky by day: top, bottom; ground. */
  sky: [string, string];
  /** Sky further up. */
  noon: [string, string];
  ground: string;
  /** Ground in front. */
  front: string;
  items: Building[];
}

const b = (id: string, floors: number, w: number, wall: string, trim: string, roof: Building["roof"], sign: string): Building => ({ id, floors, w, wall, trim, roof, sign, topper: roof === "lamp" ? "lamproom" : roof === "dome" || roof === "onion" || roof === "scoop" || roof === "dish" ? "dome" : "roof" });

export const DISTRICTS: District[] = [
  {
    id: "harbour", icon: "⚓", ready: true, sky: ["#3aa8f5", "#d6f3ff"], noon: ["#1f8df0", "#a9e6ff"], ground: "#5fd07a", front: "#ffd9a0",
    items: [
      b("boatshed", 2, 1.15, "#ff6b57", "#ffffff", "gable", "⛵"),
      b("cafe", 2, 1, "#ffc93c", "#e8553f", "wave", "☕"),
      b("fishmarket", 2, 1.25, "#2fb8c4", "#ffe08a", "wave", "🐟"),
      b("clocktower", 5, 0.8, "#f2824a", "#fff1d6", "gable", "🕰️"),
      b("hotel", 4, 1.1, "#ff8fb1", "#ffffff", "flat", "🛎️"),
      b("sailloft", 3, 1, "#5b7cf0", "#ffffff", "gable", "🧵"),
      b("aquarium", 3, 1.25, "#35c8a0", "#eafff7", "dome", "🐙"),
      b("lighthouse", 6, 0.75, "#ffffff", "#e8384f", "lamp", "💡"),
    ],
  },
  {
    id: "desert", icon: "🐪", ready: true, sky: ["#ff9a5a", "#ffe9b8"], noon: ["#ff7a5c", "#ffd98a"], ground: "#e9b45c", front: "#f7cf86",
    items: [
      b("bazaar", 2, 1.25, "#ff9f43", "#d6336c", "wave", "🏮"),
      b("datestore", 2, 1, "#c8643c", "#ffe08a", "flat", "🌴"),
      b("tilehouse", 3, 1, "#22a6b3", "#ffffff", "flat", "💠"),
      b("caravaninn", 3, 1.2, "#f0b34a", "#8e44ad", "dome", "🛖"),
      b("bathhouse", 2, 1.2, "#6ab7ff", "#fff1d6", "onion", "🛁"),
      b("watertower", 4, 0.85, "#e17055", "#74e0ff", "dome", "💧"),
      b("windtower", 5, 0.85, "#f7d794", "#e15f41", "flat", "🌬️"),
      b("observatory", 4, 1.05, "#7d5fff", "#ffe08a", "onion", "🔭"),
    ],
  },
  {
    id: "snowtown", icon: "⛄", ready: true, sky: ["#6fb7ff", "#f2fbff"], noon: ["#3f8ff0", "#cfeaff"], ground: "#ffffff", front: "#dcefff",
    items: [
      b("skilodge", 3, 1.2, "#c96f3a", "#ffffff", "gable", "⛷️"),
      b("bakery", 2, 1.1, "#ffb84d", "#ff5a7a", "wave", "🥐"),
      b("toboggan", 2, 1, "#ff5a5a", "#ffffff", "gable", "🛷"),
      b("sauna", 2, 1.05, "#8a5fe8", "#ffd34d", "gable", "♨️"),
      b("cablecar", 5, 0.85, "#2fb8c4", "#ff4d5e", "flat", "🚡"),
      b("toyshop", 3, 1.05, "#ff7ab8", "#ffe45c", "dome", "🧸"),
      b("igloo", 3, 1.25, "#cfeeff", "#8fd3ff", "dome", "🧊"),
      b("postoffice", 4, 1, "#3b7de8", "#ffd34d", "gable", "📮"),
    ],
  },
  {
    id: "jungle", icon: "🌴", ready: true, sky: ["#19b88f", "#e2ffd6"], noon: ["#12a4c4", "#c8ffd8"], ground: "#3fae52", front: "#a7dd5a",
    items: [
      b("treehouse", 4, 0.95, "#a5622c", "#3fbf4a", "leaf", "🌳"),
      b("orchid", 2, 1.15, "#ff8fd0", "#e6fff2", "dome", "🌸"),
      b("ropeinn", 3, 1.15, "#ffb52e", "#2f9e44", "leaf", "🪢"),
      b("drumhall", 2, 1.25, "#ff5a3c", "#ffd34d", "onion", "🥁"),
      b("fruitbar", 2, 1, "#ffe14a", "#ff5a7a", "wave", "🍍"),
      b("frogspa", 2, 1.15, "#4fd6c0", "#8fe36a", "dome", "🐸"),
      b("ziptower", 5, 0.8, "#7d5fff", "#ffb52e", "leaf", "🧗"),
      b("riverschool", 3, 1.1, "#2f8fe8", "#ffffff", "gable", "📚"),
    ],
  },
  {
    id: "candy", icon: "🍭", ready: true, sky: ["#ff8fc7", "#fff0f8"], noon: ["#b98bff", "#ffe0f4"], ground: "#ff9fd0", front: "#fff0c4",
    items: [
      b("gingerbread", 2, 1.2, "#c9803a", "#ffffff", "gable", "🍪"),
      b("jellytower", 5, 0.85, "#ff3f6e", "#ffe45c", "dome", "🍮"),
      b("doughnut", 2, 1.15, "#ffe08a", "#ff6fae", "doughnut", "🍩"),
      b("lollymill", 4, 0.95, "#7be6f2", "#ff4d8d", "lolly", "🍭"),
      b("cakehall", 3, 1.25, "#ffc6e0", "#8a5fe8", "onion", "🎂"),
      b("cocoa", 3, 1.1, "#8a4b2a", "#ffd9a8", "flat", "🍫"),
      b("macaron", 4, 0.95, "#b6f0a8", "#ff9ecb", "dome", "🧁"),
      b("icecream", 2, 1.05, "#fff3d6", "#5cc8f5", "scoop", "🍦"),
    ],
  },
  {
    id: "moon", icon: "🚀", ready: true, sky: ["#2a2f7a", "#8a7bf0"], noon: ["#232768", "#c070e0"], ground: "#a9a6d2", front: "#d6d3f2",
    items: [
      b("moondome", 2, 1.25, "#e9eefc", "#35a8ff", "dome", "🌙"),
      b("rocketgarage", 4, 0.95, "#ff5a5a", "#ffffff", "rocket", "🚀"),
      b("greenhouse", 2, 1.2, "#5fe08a", "#e6fff2", "dome", "🌱"),
      b("cratercafe", 2, 1.05, "#ffb52e", "#8a5fe8", "wave", "☕"),
      b("radar", 4, 0.85, "#35c8d8", "#ffffff", "dish", "📡"),
      b("robotschool", 3, 1.1, "#b9c7e6", "#ff7a1a", "flat", "🤖"),
      b("starhotel", 5, 0.95, "#8a5fe8", "#ffe45c", "star", "⭐"),
      b("cinema", 3, 1.15, "#ff4d8d", "#ffe45c", "flat", "🎬"),
    ],
  },
];

export const READY = DISTRICTS.filter((d) => d.ready);
export const DISTRICT_STARS = [0, 20, 40, 60, 80, 100];
export const buildingById = (id: string): Building => READY.flatMap((d) => d.items).find((x) => x.id === id) ?? READY[0].items[0];
