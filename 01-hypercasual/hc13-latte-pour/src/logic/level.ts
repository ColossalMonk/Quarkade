// Level data (DESIGN.md §5 "What makes up a level"): the card's design (its pour script and the
// foam it makes), the cup, the milks, and who's ordering.

import type { DesignId } from "./designs.ts";
import type { Script } from "./pour.ts";
import type { Field } from "./score.ts";

export type CupId = "cup" | "mug" | "cortado" | "bowl";
export type MilkId = "plain" | "matcha" | "ube" | "golden";
export type LevelTag = "normal" | "breather" | "big" | "grand" | "custom";

/** Cup sizes: radius in cells (the grid is 128 wide). */
export const CUPS: Record<CupId, { r: number; icon: string }> = {
  cortado: { r: 40, icon: "🥃" },
  cup: { r: 50, icon: "☕" },
  mug: { r: 54, icon: "🍺" },
  bowl: { r: 60, icon: "🥣" },
};

/** Coloured milks (the second jug), with the colour drawn and a texture hint for colour-blind play. */
export const MILKS: Record<MilkId, { colour: string; dark: string }> = {
  plain: { colour: "#fffaf0", dark: "#e9dcc4" },
  matcha: { colour: "#a8cf6a", dark: "#7fa848" },
  ube: { colour: "#b493e0", dark: "#8c6bc0" },
  golden: { colour: "#f5c451", dark: "#d9a02c" },
};

/** Levels where each special is introduced alone (DESIGN.md §4 Specials). */
export const INTRO = { sizes: 12, colours: 25, etching: 45, drift: 61, bowls: 91 };

export interface LevelDef {
  n: number;
  tag: LevelTag;
  design: DesignId;
  knob: number;
  /** The pour that made the card (units of the cup radius). */
  script: Script;
  /** The card's foam (what's scored against). */
  target: Field;
  /** The card's picture: base64 of GRID × GRID × 2 bytes (foam with layer lines, coloured share). */
  card: string;
  /** Drifting cups: the cup's turn when the card's pour ended (the card is shown turned by it). */
  cardRot: number;
  cup: CupId;
  r: number;
  /** Rim band (share of R). */
  rim: number;
  /** Pouring seconds the cup holds. */
  capacity: number;
  /** Cup turning speed (rad/s). */
  drift: number;
  /** The second jug's milk ("plain": one jug). */
  milk: MilkId;
  /** Etching after the pour. */
  etch: boolean;
  /** Who's ordering: café index and regular index in it. */
  cafe: number;
  regular: number;
  D: number;
  seed: number;
}
