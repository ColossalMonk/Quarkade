// A level (DESIGN.md §5 "What makes up a level"): a shape id plus a few numbers. The carving grid
// is built from it at play time, so levels are tiny and need no packs.

export type LevelTag = "normal" | "breather" | "showpiece" | "grand" | "daily" | "custom";

export interface CharmDef {
  /** Bar-local cell coordinates. */
  x: number;
  y: number;
  r: number;
  /** Which charm (CHARMS in data/soaps.ts). */
  kind: number;
}

/** Turn the bar (DESIGN.md §4 Specials): after the front, the bar tips over and the side is carved. */
export interface TurnDef {
  /** Side outline (a SIDE_SHAPES id). */
  shape: string;
  fill: number;
  blade: number;
  band: number;
}

export interface LevelDef {
  n: number;
  tag: LevelTag;
  /** Shape id from shapes.ts, or "made:<seed>". */
  shape: string;
  /** Punch the shape's holes (the Holes special). */
  holes: boolean;
  rot: number;
  flip: boolean;
  /** The bar in cells (width, height); depth is only for the look. */
  bar: { w: number; h: number };
  depth: number;
  /** How much of the bar the shape's box fills (0-1). */
  fill: number;
  /** Shift of the shape inside the bar (cells), for the tutorial's one-strip level. */
  offset?: [number, number];
  /** Blade tip radius (cells). */
  blade: number;
  /** Safe band width (cells). */
  band: number;
  /** Soap type id (the game swaps in one the player owns). */
  soap: string;
  /** Pumice pebbles: [x, y, r] in bar-local cells. */
  pumice: Array<[number, number, number]>;
  charms: CharmDef[];
  mirror: boolean;
  /** Fit the shape into this part of the bar instead ([x0, y0, x1, y1], bar-local cells). */
  box?: [number, number, number, number];
  /** Turn the bar: the side outline (the bar's depth is then the side's height). */
  turn?: TurnDef;
  /** Difficulty score. */
  d: number;
}

/** Where each special is introduced (DESIGN.md §4 Specials). */
export const INTRO = { holes: 12, charms: 25, pumice: 45, mirror: 61, turn: 91 } as const;
