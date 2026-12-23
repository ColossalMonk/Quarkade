// Does frame timing change a pour? Replays a card's script the way the browser does (one aim per
// frame, frame times of 1/57 s with jitter) and scores it against the card.
// node tools/framecheck.ts [level=16]
import { tutorialLevel, generateLevel } from "../src/logic/generator.ts";
import { PourSim, strokeAt } from "../src/logic/pour.ts";
import { scoreCup } from "../src/logic/score.ts";

const n = Number(process.argv[2] ?? 16);
const def = tutorialLevel(n) ?? generateLevel(n, { cafe: 0, regular: n % 8 }).def;
function run(frameDt: () => number): string {
  const sim = new PourSim({ r: def.r, rim: def.rim, capacity: 999, drift: def.drift, seed: 5 });
  for (const k of def.script) {
    if (k.kind === "lift") {
      let t = 0;
      while (t < k.dur + 0.06) { const dt = frameDt(); t += dt; sim.update(dt, { aim: null, etch: false, jug: 0, flow: 1 }); }
      continue;
    }
    // The press lands at the stroke's start; each frame then reports where the finger is.
    let t = 0;
    for (;;) {
      const [x, y] = strokeAt(k, t);
      const dt = frameDt();
      sim.update(dt, { aim: { x: x * def.r, y: y * def.r }, etch: k.kind === "etch", jug: k.jug ?? 0, flow: 1 });
      if (t >= k.dur) break;
      t = Math.min(k.dur, t + dt);
    }
    sim.update(1 / 60, { aim: null, etch: false, jug: 0, flow: 1 });
  }
  // Serve a second later (the surface settles), like a player.
  for (let i = 0; i < 60; i++) sim.update(1 / 60, { aim: null, etch: false, jug: 0, flow: 1 });
  return `${scoreCup(sim.foam, def.target, {})}${sim.spills ? `(${sim.spills} spill)` : ""}`;
}
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
console.log(def.design, "60 fps:", run(() => 1 / 60), " 57 fps:", run(() => 1 / 57), " jittery:", run(() => 1 / 60 + (rnd() - 0.5) * 0.012), " 30 fps:", run(() => 1 / 30));
