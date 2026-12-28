// Every load the crane can carry: shape, weight and heavy side (DESIGN.md §2). Drawn in view/loads.ts.
// Boxes are [centre x, bottom y, width, height]; units are about 1 = a big crate.

import type { LoadShape } from "./tower.ts";
import { sizeOf } from "./tower.ts";

export interface LoadInfo extends LoadShape {
  /** District it belongs to ("" = everywhere). */
  from: string;
  /** How awkward it is, 0-3: later levels ask for more. */
  odd: number;
  topper?: boolean;
}

const L = (id: string, from: string, odd: number, mass: number, heavy: number, parts: LoadShape["parts"], more: Partial<LoadInfo> = {}): LoadInfo => ({ id, from, odd, mass, heavy, parts, ...more });
/** Wide at the bottom, narrower at the top. */
const trap = (b: number, t: number, h: number, y = 0) => ({ pts: [-b / 2, y, b / 2, y, t / 2, y + h, -t / 2, y + h] });

export const LOADS: LoadInfo[] = [
  // Everywhere
  L("crate", "", 0, 1.1, 0, [[0, 0, 1.15, 1.05]]),
  L("bed", "", 0, 1.3, 0, [[0, 0, 2.2, 0.55]]),
  L("tank", "", 0, 3, 0, [[0, 0, 1.6, 1.1]]),
  L("piano", "", 1, 3.2, 0.6, [[0, 0, 1.9, 1.15]]),
  L("fridge", "", 1, 2.2, 0.16, [[0, 0, 0.95, 1.55]]),
  L("plank", "", 1, 0.8, 0, [[0, 0, 3, 0.28]]),
  L("sofa", "", 1, 1.5, 0, [[0, 0, 2, 0.55], [-0.86, 0.55, 0.28, 0.28], [0.86, 0.55, 0.28, 0.28]]),
  L("bookcase", "", 1, 2, 0.36, [[0, 0, 1.25, 1.3]]),
  L("lframe", "", 2, 1.5, -0.55, [[0, 0, 2, 0.5], [-0.72, 0.5, 0.56, 0.75]]),
  L("cow", "", 2, 1.9, 0.3, [[0, 0, 1.7, 1.05]], { live: true }),
  // Harbour
  L("barrels", "harbour", 0, 1.8, 0, [[0, 0, 1.7, 0.9]]),
  L("crabpot", "harbour", 0, 1, 0, [trap(1.5, 1.3, 0.75)]),
  L("bathtub", "harbour", 2, 2.4, 0.62, [[0, 0, 2, 0.45], [-0.9, 0.45, 0.2, 0.35], [0.9, 0.45, 0.2, 0.35]]),
  L("boat", "harbour", 1, 1.4, -0.5, [{ pts: [-0.85, 0, 0.85, 0, 1.25, 0.7, -1.25, 0.7] }]),
  L("anchorbox", "harbour", 2, 2.8, -0.55, [[0, 0, 1.7, 0.7]]),
  // Desert
  L("rug", "desert", 0, 1.1, 0, [[0, 0, 2.5, 0.48]]),
  L("trunk", "desert", 0, 1.8, 0.38, [[0, 0, 1.6, 0.95]]),
  L("jars", "desert", 1, 1.6, 0, [trap(1.5, 1.2, 1)]),
  L("melon", "desert", 1, 2.1, -0.42, [[0, 0, 1.4, 0.85]]),
  L("camel", "desert", 2, 2.4, 0.45, [[0, 0, 1.9, 1.25]], { live: true }),
  // Snowtown
  L("stove", "snowtown", 1, 2.7, 0.34, [[0, 0, 1.4, 1.12]]),
  L("sled", "snowtown", 0, 1.1, 0, [[-0.05, 0, 2.3, 0.56]]),
  L("snowman", "snowtown", 1, 1.6, 0, [trap(1.3, 0.8, 1.27)]),
  L("penguinload", "snowtown", 2, 1.5, 0, [[0, 0, 1, 1.17]], { live: true }),
  // Jungle
  L("log", "jungle", 0, 2, 0, [[0, 0, 2.6, 0.6]]),
  L("drum", "jungle", 0, 1.3, 0, [trap(1.3, 1.5, 0.95)]),
  L("pineapple", "jungle", 1, 2, -0.22, [[0, 0, 1.1, 1.2]]),
  L("tortoise", "jungle", 2, 2.2, -0.28, [[-0.08, 0, 1.5, 0.95]], { live: true }),
  // Candy Town
  L("cake", "candy", 0, 1.9, 0, [[0, 0, 1.9, 1]]),
  L("doughnutload", "candy", 1, 1.4, 0, [{ pts: [-0.5, 0, 0.5, 0, 0.82, 0.3, 0.82, 0.7, 0.5, 1, -0.5, 1, -0.82, 0.7, -0.82, 0.3] }]),
  L("jelly", "candy", 1, 1.5, 0, [trap(1.6, 1.16, 0.9)], { mu: 1.1 }),
  L("wafer", "candy", 1, 0.8, 0, [[0, 0, 2.7, 0.42]]),
  L("gummy", "candy", 2, 1.5, 0, [[0, 0, 0.9, 1.2]], { live: true }),
  // Moon Base
  L("oxygen", "moon", 1, 2.6, -0.45, [[0, 0, 1.9, 0.9]]),
  L("rover", "moon", 1, 2, 0.5, [[0, 0, 2.2, 0.95]]),
  L("cheese", "moon", 0, 1.6, 0.2, [[0, 0, 1.6, 0.9]]),
  L("dish", "moon", 1, 1.2, 0, [{ pts: [-0.62, 0, 0.62, 0, 1.1, 0.75, -1.1, 0.75] }]),
  L("robodog", "moon", 2, 1.8, 0.2, [[0, 0, 1.5, 1.05]], { live: true }),
  // Specials
  L("iceblock", "ice", 2, 1.7, 0, [[0, 0, 1.5, 0.85]], { mu: 0.1 }),
  L("soap", "ice", 2, 1.2, 0, [[0, 0, 1.9, 0.6]], { mu: 0.1 }),
  L("balloon", "balloon", 2, 0.9, 0, [[0, 0, 1.3, 0.8]], { balloon: 2.6 }),
  // Toppers
  L("roof", "top", 0, 1.1, 0, [trap(2.1, 0.5, 0.95)], { topper: true }),
  L("lamproom", "top", 0, 1.2, 0, [trap(1.6, 1.2, 1.2)], { topper: true }),
  L("dome", "top", 0, 1.2, 0, [{ pts: [-0.95, 0, 0.95, 0, 0.8, 0.55, 0.35, 0.95, -0.35, 0.95, -0.8, 0.55] }], { topper: true }),
];

const BY_ID = new Map(LOADS.map((l) => [l.id, l]));
export const loadById = (id: string): LoadInfo => BY_ID.get(id)!;
export const loadSize = (id: string) => sizeOf(loadById(id));
