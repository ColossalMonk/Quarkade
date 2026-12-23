// Probe a hand-written script under a few tunings: node tools/probe.ts out.png  (SCRIPTS env = JSON list of scripts)
import { PourSim, playScript } from "../src/logic/pour.ts";
import type { Script } from "../src/logic/pour.ts";
import { GRID, TUNE } from "../src/logic/foam.ts";
import { Image, drawCup } from "./png.ts";

const out = process.argv[2] ?? "probe.png";
const R = Number(process.env.R ?? 50);
const scripts: Script[] = JSON.parse(process.env.SCRIPTS ?? "[]");
const base = { ...TUNE };
const variants: Array<Partial<typeof TUNE>> = JSON.parse(process.env.VARIANTS ?? "[{}]");
const scale = 1.5, cell = GRID * scale;
const img = new Image(scripts.length * cell, variants.length * cell);
variants.forEach((v, row) => {
  Object.assign(TUNE, base, v);
  scripts.forEach((s, col) => {
    const sim = new PourSim({ r: R, rim: 0, capacity: 999, drift: 0, seed: 7 });
    playScript(sim, s);
    const f = new Float32Array(GRID * GRID), par = new Float32Array(GRID * GRID);
    sim.foam.raster(f, undefined, 0, Number(process.env.PASSES ?? 1), par);
    drawCup(img, f, R, col * cell, row * cell, scale, undefined, par);
  });
});
img.save(out);
