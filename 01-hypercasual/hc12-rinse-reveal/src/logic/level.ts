// A level (DESIGN.md §5 "What makes up a level"): an object, its hidden pattern, grime layers and a
// few placed things. The wash grid is built from it at play time, so levels are tiny and need no packs.

export type LevelTag = "normal" | "breather" | "big" | "grand" | "daily" | "custom";
export type GrimeType = "dust" | "mud" | "moss" | "rust" | "paint";
export type NozzleId = "fan" | "jet" | "soap";

export interface PatternDef {
  /** Family id (data/patterns.ts); the game swaps in one the player owns. */
  family: string;
  palette: number;
  seed: number;
}

export interface LayerDef {
  type: GrimeType;
  /** Share of the object covered (0-1). */
  cover: number;
  seed: number;
}

export interface SideDef {
  pattern: PatternDef;
  /** Grime layers, top first. */
  layers: LayerDef[];
  /** Gum blobs: [x, y, r] in grid cells. */
  gum: Array<[number, number, number]>;
  /** Delicate stickers: centre, size (cells) and shape. */
  stickers: Array<{ x: number; y: number; s: number; kind: number }>;
  /** Hidden sparkles: [x, y] in grid cells. */
  sparkles: Array<[number, number]>;
}

export interface LevelDef extends SideDef {
  n: number;
  tag: LevelTag;
  object: string;
  /** Grid size in cells. */
  grid: { w: number; h: number };
  /** How much of the grid the object's box fills (0-1). */
  size: number;
  /** Muddy drips run down from washed mud and moss. */
  drips: boolean;
  /** Two sides: the back, washed after the front. */
  back?: SideDef;
  /** Water in the tank (spray-seconds of the Fan); 0 = no tank (level 1). */
  tank: number;
  /** Nozzles available. */
  nozzles: NozzleId[];
  d: number;
}

/** Where each special is introduced (DESIGN.md §4 Specials). */
export const INTRO = { gum: 12, layers: 25, stickers: 45, drips: 61, sides: 91 } as const;

export const HARDNESS: Record<GrimeType, number> = { dust: 0.5, mud: 1, moss: 1.5, rust: 2.5, paint: 3 };
export const GUM_HARDNESS = 5;
export const STREAK_HARDNESS = 0.7;

export interface NozzleInfo {
  id: NozzleId;
  /** Spray radius (cells). */
  radius: number;
  strength: number;
  /** Water per second. */
  use: number;
  unlock: number;
}

export const NOZZLES: NozzleInfo[] = [
  { id: "fan", radius: 10, strength: 1, use: 1, unlock: 1 },
  { id: "jet", radius: 5.5, strength: 2.8, use: 1.2, unlock: INTRO.gum },
  { id: "soap", radius: 8, strength: 0, use: 0.5, unlock: INTRO.layers },
];

export function nozzle(id: NozzleId): NozzleInfo {
  return NOZZLES.find((z) => z.id === id)!;
}
