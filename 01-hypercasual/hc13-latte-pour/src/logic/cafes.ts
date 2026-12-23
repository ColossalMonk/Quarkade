// The cafés and their regulars (DESIGN.md §4 Progression): six cafés, each with 8 drinks on its
// menu and 8 regulars; each regular's usual is one of the menu's drinks. Faces are drawn in code
// from a look (view/draw.ts). Names are made up and kept short so they fit any language's UI.

import type { DesignId } from "./designs.ts";
import type { CupId, MilkId } from "./level.ts";

export interface Drink {
  design: DesignId;
  knob: number;
  milk: MilkId;
  cup: CupId;
}

export interface Look {
  skin: number;
  hair: number;
  hairColour: number;
  /** 0 none, 1 round glasses, 2 square glasses, 3 sunglasses. */
  glasses: number;
  /** 0 none, 1 beanie, 2 cap, 3 beret, 4 bow, 5 headphones. */
  hat: number;
  top: string;
  /** 0 smile, 1 grin, 2 calm, 3 surprised. */
  mood: number;
  beard: boolean;
}

export interface Regular {
  id: string;
  name: string;
  look: Look;
  /** Trait string key (trait_0 …). */
  trait: number;
}

export interface Cafe {
  id: string;
  icon: string;
  /** Counter colours: wood or stone, light and dark. */
  counter: [string, string];
  /** Counter pattern: 0 wood, 1 marble, 2 terrazzo, 3 tiles. */
  surface: number;
  cupColour: string;
  menu: Drink[];
  regulars: Regular[];
}

const d = (design: DesignId, knob: number, cup: CupId = "cup", milk: MilkId = "plain"): Drink => ({ design, knob, milk, cup });

/** Regulars: [name, skin, hair, hairColour, glasses, hat, top, mood, beard, trait]. */
type R = [string, number, number, number, number, number, string, number, boolean, number];
const regs = (cafe: string, list: R[]): Regular[] =>
  list.map(([name, skin, hair, hairColour, glasses, hat, top, mood, beard, trait], i) => ({
    id: `${cafe}_${i}`,
    name,
    look: { skin, hair, hairColour, glasses, hat, top, mood, beard },
    trait,
  }));

export const CAFES: Cafe[] = [
  {
    id: "corner",
    icon: "☕",
    counter: ["#c8925a", "#a4703e"],
    surface: 0,
    cupColour: "#f4efe6",
    menu: [d("blob", 1), d("heart", 1), d("heart", 1, "mug"), d("tulip", 2), d("tulip", 3), d("heart", 1, "cortado"), d("rosetta", 5), d("rosetta", 6)],
    regulars: regs("corner", [
      ["Mia", 1, 0, 1, 0, 0, "#ff8a65", 0, false, 0],
      ["Omar", 3, 1, 0, 1, 0, "#4db6ac", 1, true, 1],
      ["Lena", 0, 2, 3, 0, 1, "#ba68c8", 0, false, 2],
      ["Kofi", 4, 3, 0, 0, 2, "#ffd54f", 1, false, 3],
      ["Sana", 2, 4, 0, 2, 0, "#64b5f6", 2, false, 4],
      ["Theo", 1, 5, 2, 0, 0, "#81c784", 0, true, 5],
      ["Ines", 2, 6, 1, 1, 4, "#f06292", 3, false, 6],
      ["Raj", 3, 1, 0, 0, 5, "#9575cd", 1, false, 7],
    ]),
  },
  {
    id: "paris",
    icon: "🥐",
    counter: ["#e8e2da", "#c9c0b4"],
    surface: 1,
    cupColour: "#ffffff",
    menu: [d("heart", 1, "cup", "golden"), d("invheart", 1), d("tulip", 3), d("hearthearts", 2), d("rosetta", 7), d("tulip", 4, "mug"), d("slowrosetta", 5), d("hearthearts", 3, "cup", "ube")],
    regulars: regs("paris", [
      ["Amélie", 0, 2, 2, 0, 3, "#e57373", 0, false, 8],
      ["Jules", 1, 1, 1, 2, 0, "#90a4ae", 2, true, 9],
      ["Noor", 3, 6, 0, 0, 0, "#ffb74d", 0, false, 10],
      ["Félix", 0, 5, 3, 1, 3, "#7986cb", 1, false, 11],
      ["Chloé", 1, 4, 1, 0, 4, "#f48fb1", 3, false, 0],
      ["Malik", 4, 0, 0, 0, 0, "#4dd0e1", 1, true, 1],
      ["Elise", 0, 3, 2, 1, 0, "#aed581", 0, false, 2],
      ["Yann", 2, 1, 1, 3, 2, "#ff8a65", 2, false, 3],
    ]),
  },
  {
    id: "tokyo",
    icon: "🍡",
    counter: ["#5d4a3a", "#3f3128"],
    surface: 0,
    cupColour: "#e9e1d0",
    menu: [d("heart", 1, "cortado", "matcha"), d("tulip", 3, "cup", "matcha"), d("rosetta", 6), d("feather", 3), d("flower", 4), d("wingtulip", 2), d("invheart", 1, "cortado"), d("rosetta", 8, "mug", "matcha")],
    regulars: regs("tokyo", [
      ["Yuki", 1, 2, 0, 0, 0, "#ef9a9a", 0, false, 4],
      ["Haru", 1, 1, 0, 2, 5, "#80cbc4", 2, false, 5],
      ["Aiko", 0, 6, 0, 0, 4, "#ce93d8", 1, false, 6],
      ["Ren", 2, 5, 0, 1, 1, "#9fa8da", 0, false, 7],
      ["Mei", 1, 4, 3, 0, 0, "#ffcc80", 3, false, 8],
      ["Daichi", 2, 3, 0, 0, 2, "#a5d6a7", 1, true, 9],
      ["Sora", 0, 0, 1, 3, 0, "#81d4fa", 2, false, 10],
      ["Kenji", 2, 1, 0, 1, 0, "#bcaaa4", 0, true, 11],
    ]),
  },
  {
    id: "nordic",
    icon: "🌲",
    counter: ["#e3d3b8", "#c7b394"],
    surface: 0,
    cupColour: "#2f3b45",
    menu: [d("tulip", 4), d("rosetta", 8), d("slowrosetta", 6), d("feather", 4, "mug"), d("hearthearts", 3), d("flower", 5, "cup", "ube"), d("wingtulip", 3), d("tulipheart", 2)],
    regulars: regs("nordic", [
      ["Freja", 0, 2, 3, 0, 1, "#90caf9", 0, false, 0],
      ["Nils", 0, 1, 3, 1, 0, "#a1887f", 2, true, 1],
      ["Saga", 0, 6, 2, 0, 0, "#f8bbd0", 1, false, 2],
      ["Emil", 1, 5, 1, 2, 1, "#80deea", 0, false, 3],
      ["Astrid", 0, 4, 3, 0, 3, "#c5e1a5", 3, false, 4],
      ["Leif", 1, 3, 2, 0, 0, "#ffab91", 1, true, 5],
      ["Ingrid", 0, 0, 1, 1, 0, "#b39ddb", 2, false, 6],
      ["Odin", 1, 1, 2, 3, 2, "#ffe082", 0, true, 7],
    ]),
  },
  {
    id: "seaside",
    icon: "🐚",
    counter: ["#7ec8c8", "#5aa9a9"],
    surface: 3,
    cupColour: "#fff6e5",
    menu: [d("rosetta", 7, "cup", "golden"), d("tulipheart", 3), d("swan", 2), d("feather", 5), d("slowrosetta", 7, "mug"), d("hearthearts", 3, "cortado"), d("flower", 6), d("wingtulip", 3, "cup", "ube")],
    regulars: regs("seaside", [
      ["Kai", 2, 1, 1, 3, 2, "#4fc3f7", 1, false, 8],
      ["Luana", 3, 6, 0, 0, 4, "#ffb74d", 0, false, 9],
      ["Marco", 2, 3, 0, 0, 0, "#e57373", 2, true, 10],
      ["Nalu", 4, 2, 0, 0, 0, "#aed581", 3, false, 11],
      ["Rosa", 2, 4, 1, 1, 0, "#f06292", 0, false, 0],
      ["Tomás", 3, 5, 0, 0, 2, "#ffd54f", 1, true, 1],
      ["Ava", 1, 0, 2, 3, 0, "#80cbc4", 2, false, 2],
      ["Joon", 1, 1, 0, 0, 5, "#9575cd", 0, false, 3],
    ]),
  },
  {
    id: "rooftop",
    icon: "🌿",
    counter: ["#d9cfc1", "#b5a894"],
    surface: 2,
    cupColour: "#e8f0e2",
    menu: [d("swan", 3), d("twinhearts", 1, "bowl"), d("tulipheart", 3, "mug", "matcha"), d("rosetta", 9), d("feather", 5, "cup", "golden"), d("flower", 6, "mug"), d("slowrosetta", 7, "cup", "ube"), d("twinhearts", 1, "bowl", "matcha")],
    regulars: regs("rooftop", [
      ["Zara", 3, 6, 0, 1, 0, "#ba68c8", 0, false, 4],
      ["Ezra", 1, 1, 1, 0, 1, "#4db6ac", 2, true, 5],
      ["Lila", 2, 2, 1, 0, 4, "#ff8a65", 1, false, 6],
      ["Bo", 0, 3, 3, 2, 0, "#64b5f6", 0, false, 7],
      ["Priya", 3, 4, 0, 0, 0, "#f48fb1", 3, false, 8],
      ["Diego", 2, 5, 0, 3, 2, "#81c784", 1, true, 9],
      ["Hana", 1, 0, 0, 1, 3, "#ffcc80", 2, false, 10],
      ["Sami", 4, 1, 0, 0, 5, "#9fa8da", 0, false, 11],
    ]),
  },
];

/** Total stars needed to open each café. */
export const CAFE_STARS = [0, 30, 60, 90, 115, 140];

export function regular(cafe: number, i: number): Regular {
  return CAFES[cafe % CAFES.length].regulars[i % 8];
}

export function usual(cafe: number, i: number): Drink {
  return CAFES[cafe % CAFES.length].menu[i % 8];
}
