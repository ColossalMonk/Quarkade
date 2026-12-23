// Render every design (middle knob) into one PNG to eyeball the milk model.
// node tools/render.ts [out.png] [r=50]

import { DESIGNS } from "../src/logic/designs.ts";
import { PourSim, playScript } from "../src/logic/pour.ts";
import { GRID } from "../src/logic/foam.ts";
import { Image, drawCup } from "./png.ts";

const out = process.argv[2] ?? "designs.png";
const R = Number(process.argv[3] ?? 50);
const cols = 5, scale = 2, cell = GRID * scale;
const rows = Math.ceil(DESIGNS.length / cols);
const img = new Image(cols * cell, rows * cell);
DESIGNS.forEach((d, i) => {
  const knob = Math.round((d.knob[0] + d.knob[1]) / 2);
  const sim = new PourSim({ r: R, rim: 0, capacity: 999, drift: 0, seed: 7 });
  const t0 = performance.now();
  playScript(sim, d.build(knob));
  const f = new Float32Array(GRID * GRID), tint = new Float32Array(GRID * GRID), par = new Float32Array(GRID * GRID);
  sim.foam.raster(f, tint, 0, Number(process.env.PASSES ?? 1), par);
  drawCup(img, f, R, (i % cols) * cell, Math.floor(i / cols) * cell, scale, tint, par);
  console.log(d.id, knob, `${sim.foam.n} particles`, `${(performance.now() - t0).toFixed(0)} ms`, `spills ${sim.spills}`);
});
img.save(out);
console.log("saved", out);
