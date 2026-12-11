// Prints levels along the difficulty curve: node tools/curve.ts <from> <to> <step>
// Shape, bar, fill, blade, safe band, specials, perimeter, complexity, extra soap, D (target) and time.
// With "tutorial" as the first argument, checks levels 1-20 instead.

import { TUTORIAL, generateLevel, measure, targetD, tutorialLevel, validate } from "../src/logic/generator.ts";
import type { LevelDef } from "../src/logic/level.ts";

function line(d: LevelDef, ms: number, note = ""): string {
  const { m } = measure(d);
  const sp = [d.holes ? "holes" : "", d.charms.length ? `charm×${d.charms.length}` : "", d.pumice.length ? `pumice×${d.pumice.length}` : "", d.mirror ? "mirror" : ""].filter(Boolean).join(",");
  return `${String(d.n).padStart(4)} ${d.tag.padEnd(9)} ${d.shape.padEnd(16)} bar ${d.bar.w}x${d.bar.h} fill ${d.fill.toFixed(2)} blade ${d.blade} band ${d.band} T ${m.T} per ${m.perimeter} cx ${m.complexity.toFixed(2)} extra ${(m.extra / m.T).toFixed(2)} unreach ${m.unreachable} D ${d.d.toFixed(1).padStart(5)} (target ${targetD(d.n).toFixed(1)}) ${sp} ${ms}ms ${note}`;
}

if (process.argv[2] === "tutorial") {
  for (let n = 1; n <= TUTORIAL.length; n++) {
    const t0 = performance.now();
    const d = tutorialLevel(n)!;
    const v = validate(d);
    console.log(line(v.def, Math.round(performance.now() - t0), v.ok ? "" : "FAILS CHECK"));
  }
} else {
  const [from, to, step] = process.argv.slice(2).map(Number);
  for (let n = from || 21; n <= (to || 400); n += step || 20) {
    const t0 = performance.now();
    const g = generateLevel(n);
    console.log(line(g.def, Math.round(performance.now() - t0)));
  }
}
