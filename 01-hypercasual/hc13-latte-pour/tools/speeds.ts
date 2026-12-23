// How forgiving is the pull-through? Score hearts pulled at different speeds and start/end points
// against the level-3 card.  node tools/speeds.ts
import { PourSim, playScript } from "../src/logic/pour.ts";
import type { Script } from "../src/logic/pour.ts";
import { tutorialLevel } from "../src/logic/generator.ts";
import { fieldOf, matchPct, overlap } from "../src/logic/score.ts";

const def = tutorialLevel(3)!;
const run = (s: Script) => {
  const sim = new PourSim({ r: def.r, rim: def.rim, capacity: 99, drift: 0, seed: 3 });
  playScript(sim, s);
  return matchPct(overlap(fieldOf(sim.foam, false), def.target));
};
const heart = (blob: number, y0: number, y1: number, dur: number, accel: boolean): Script => [
  { kind: "pour", from: [0, -0.05], to: [0, -0.05], dur: blob },
  { kind: "lift", from: [0, 0], to: [0, 0], dur: 0.2 },
  { kind: "pour", from: [0, y0], to: [0, y1], dur, accel },
];
for (const dur of [0.15, 0.25, 0.35, 0.5, 0.7, 1.0]) console.log(`pull ${dur}s`, run(heart(3.2, -0.62, 0.68, dur, false)), run(heart(3.2, -0.62, 0.68, dur, true)));
for (const blob of [2.6, 3.0, 3.6, 4.0]) console.log(`blob ${blob}s`, run(heart(blob, -0.62, 0.68, 0.3, true)));
for (const [y0, y1] of [[-0.45, 0.6], [-0.75, 0.8], [-0.6, 0.4]]) console.log(`pull ${y0}..${y1}`, run(heart(3.2, y0, y1, 0.3, true)));
