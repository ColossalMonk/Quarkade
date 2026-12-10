// Builds Marble Junction's tutorial levels.
//   node tools/build-packs.ts tutorial   -> src/data/levels-tutorial.json (levels 1-20)
// Levels past the tutorial are generated in the game's Web Worker (a few milliseconds each), so no
// level packs are shipped. Every level's tap plan is replayed with the real simulation.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LevelDef } from "../src/logic/sim.ts";
import { fitLevel, generateLevel, replay } from "../src/logic/generator.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Hand-made opening levels (DESIGN.md §4 Tutorial). */
const HAND: Record<number, () => LevelDef> = {
  // 1: one switch, two cups, three slow marbles; the switch starts pointing the wrong way.
  1: () => ({
    n: 1,
    nodes: [
      { k: "hopper", x: 0.5, y: 0.95 },
      { k: "switch", x: 0.5, y: 0, s: 1 },
      { k: "cup", x: -0.1, y: -1.4, c: 0 },
      { k: "cup", x: 1.1, y: -1.4, c: 1 },
    ],
    edges: [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
      { a: 1, b: 3 },
    ],
    marbles: [
      { c: 0, t: 2.2, h: 0 },
      { c: 1, t: 6.8, h: 0 },
      { c: 0, t: 11.2, h: 0 },
    ],
    speed: 1.1,
    window: 2.6,
    plan: [],
    d: 0,
    tag: "tutorial",
  }),
};

function buildTutorial(): LevelDef[] {
  const out: LevelDef[] = [];
  for (let n = 1; n <= 20; n++) {
    let def: LevelDef;
    if (HAND[n]) {
      def = HAND[n]();
      if (!fitLevel(def)) throw new Error(`tutorial level ${n} can't be made fair`);
    } else def = generateLevel(n, { candidates: 8 }).def;
    def.n = n;
    def.tag = n === 10 ? "tricky" : "tutorial";
    if (!replay(def).ok) throw new Error(`tutorial level ${n} does not play out`);
    out.push(def);
    const cups = def.nodes.filter((x) => x.k === "cup").length;
    const sws = def.nodes.filter((x) => x.k === "switch").length;
    console.log(`L${n}: switches ${sws} cups ${cups} marbles ${def.marbles.length} speed ${def.speed} window ${def.window} taps ${def.plan.length} ends ${def.marbles[def.marbles.length - 1].t}s D ${def.d}`);
  }
  return out;
}

const [cmd] = process.argv.slice(2);
if (cmd === "tutorial") {
  const levels = buildTutorial();
  writeFileSync(join(root, "src", "data", "levels-tutorial.json"), JSON.stringify(levels));
  console.log("wrote src/data/levels-tutorial.json");
} else console.log("usage: node tools/build-packs.ts tutorial");
