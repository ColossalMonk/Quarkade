// Try tuning variations side by side: rows = settings, columns = chosen designs.
// node tools/tune.ts out.png
import { DESIGNS } from "../src/logic/designs.ts";
import type { DesignId } from "../src/logic/designs.ts";
import { PourSim, playScript } from "../src/logic/pour.ts";
import { GRID, TUNE } from "../src/logic/foam.ts";
import { Image, drawCup } from "./png.ts";

const out = process.argv[2] ?? "tune.png";
const R = 50;
const ids = (process.env.IDS ?? "heart,tulip,rosetta,slowrosetta,hearthearts").split(",") as DesignId[];
const base = { ...TUNE };
const variants: Array<Partial<typeof TUNE>> = JSON.parse(process.env.VARIANTS ?? "[{}]");
const scale = 1.5, cell = GRID * scale;
const img = new Image(ids.length * cell, variants.length * cell);
variants.forEach((v, row) => {
  Object.assign(TUNE, base, v);
  ids.forEach((id, col) => {
    const d = DESIGNS.find((x) => x.id === id)!;
    const knob = Number(process.env.KNOB ?? 0) || Math.round((d.knob[0] + d.knob[1]) / 2);
    const sim = new PourSim({ r: R, rim: 0, capacity: 999, drift: 0, seed: 7 });
    playScript(sim, d.build(knob));
    const f = new Float32Array(GRID * GRID), par = new Float32Array(GRID * GRID);
    sim.foam.raster(f, undefined, 0, Number(process.env.PASSES ?? 1), par);
    drawCup(img, f, R, col * cell, row * cell, scale, undefined, par);
  });
  console.log(row, JSON.stringify(v));
});
img.save(out);
