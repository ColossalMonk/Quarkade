// Turn the bar levels: node tools/turn-check.ts — front and side sizes for a few levels.
import { frontColumns, generateLevel, measure, sideDef } from "../src/logic/generator.ts";

for (const n of [91, 97, 113, 150, 200, 250, 300, 350]) {
  const t0 = performance.now();
  const d = generateLevel(n).def;
  if (!d.turn) {
    console.log(n, d.tag, "no turn");
    continue;
  }
  const front = measure(d).grid;
  const side = sideDef(d, front);
  const g = measure(side, frontColumns(front, true));
  console.log(n, d.tag, d.shape, "front", d.bar.w, "x", d.bar.h, "depth", d.depth, "side", d.turn.shape, "T", g.m.T, "unreach", g.m.unreachable, "blade", d.turn.blade, "band", d.turn.band, "D", d.d, Math.round(performance.now() - t0) + "ms");
}
