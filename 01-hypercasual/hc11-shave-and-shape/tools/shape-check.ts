// Which shapes are hard to carve, and why: node tools/shape-check.ts [blade] [band]
// Prints each shape's area, the share of extra soap no blade can reach, and the thin-neck check.

import { measure } from "../src/logic/generator.ts";
import type { LevelDef } from "../src/logic/level.ts";
import { ALL_SHAPES } from "../src/logic/shapes.ts";

const blade = Number(process.argv[2] ?? 5);
const band = Number(process.argv[3] ?? 3);
for (const s of ALL_SHAPES)
  for (const holes of s.holes ? [false, true] : [false]) {
    const def: LevelDef = { n: 0, tag: "custom", shape: s.id, holes, rot: 0, flip: false, bar: { w: 132, h: 156 }, depth: 30, fill: 0.76, blade, band, soap: "milk", pumice: [], charms: [], mirror: false, d: 0 };
    const { grid, m } = measure(def);
    const pct = (m.unreachable / m.T) * 100;
    const neck = grid.neckOk(3 * band);
    if (pct > 4 || !neck || process.argv[4] === "all") console.log(`${(s.id + (holes ? "+holes" : "")).padEnd(18)} T ${String(m.T).padStart(5)} unreachable ${pct.toFixed(1).padStart(4)}% neck ${neck ? "ok" : "THIN"}`);
  }
