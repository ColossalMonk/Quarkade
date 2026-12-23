// Calibrate the score: for each design, the raw overlap of shaky replays (should be ★★★), a plain
// blob of similar size (should fail or scrape ★), and an empty cup (0).
// node tools/calibrate.ts
import { DESIGNS } from "../src/logic/designs.ts";
import { PourSim, jitter, playScript, pourTime } from "../src/logic/pour.ts";
import { fieldOf, overlap, matchPct } from "../src/logic/score.ts";

const R = 50;
const run = (s: Parameters<typeof playScript>[1], seed = 7) => {
  const sim = new PourSim({ r: R, rim: 0.05, capacity: 999, drift: 0, seed });
  playScript(sim, s);
  return sim;
};
for (const d of DESIGNS) {
  const knob = Math.round((d.knob[0] + d.knob[1]) / 2);
  const script = d.build(knob);
  const target = fieldOf(run(script).foam, false);
  const shaky: number[] = [];
  let spills = 0;
  for (let k = 1; k <= 5; k++) {
    const sim = run(jitter(script, k * 101), k);
    spills += sim.spills;
    shaky.push(overlap(fieldOf(sim.foam, false), target));
  }
  const blob = overlap(fieldOf(run([{ kind: "pour", from: [0, 0], to: [0, 0], dur: pourTime(script) }]).foam, false), target);
  const sloppy = overlap(fieldOf(run(jitter(script, 999, 3)).foam, false), target);
  const fmt = (v: number) => `${v.toFixed(2)}(${matchPct(v)}%)`;
  console.log(d.id.padEnd(12), "shaky", shaky.map(fmt).join(" "), "spills", spills, "| sloppy", fmt(sloppy), "| blob", fmt(blob));
}
