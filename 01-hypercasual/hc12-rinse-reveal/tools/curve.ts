// Levels along the curve, washed by the bot: node tools/curve.ts <from> <to> <step>
// ("tutorial" checks levels 1-20). Object, grime, specials, the tank, the bot's water and clean share.

import { TUTORIAL, generateLevel, targetD, tutorialLevel } from "../src/logic/generator.ts";
import type { LevelDef } from "../src/logic/level.ts";
import { botWash } from "../src/logic/bot.ts";

function line(d: LevelDef, ms: number): string {
  const t0 = performance.now();
  const b = botWash(d);
  const bb = d.back ? botWash(d, d.back) : null;
  const water = b.water + (bb?.water ?? 0);
  const sp = [d.gum.length ? `gum×${d.gum.length}` : "", d.stickers.length ? `stickers×${d.stickers.length}` : "", d.drips ? "drips" : "", d.back ? "2 sides" : ""].filter(Boolean).join(",");
  const left = d.tank ? (1 - water / d.tank) * 100 : 100;
  return `${String(d.n).padStart(4)} ${d.tag.padEnd(8)} ${d.object.padEnd(12)} ${d.layers.map((l) => `${l.type}${Math.round(l.cover * 100)}`).join("+").padEnd(18)} tank ${d.tank.toFixed(1).padStart(5)} bot ${water.toFixed(1).padStart(5)} (${left.toFixed(0).padStart(3)}% left, clean ${(Math.min(b.clean, bb?.clean ?? 1) * 100).toFixed(0)}%${b.chipped ? ", CHIPPED" : ""}) ${b.seconds.toFixed(0)}s D ${d.d.toFixed(1).padStart(4)} (target ${targetD(d.n).toFixed(1)}) ${sp} gen ${ms}ms bot ${Math.round(performance.now() - t0)}ms`;
}

if (process.argv[2] === "tutorial") {
  for (let n = 1; n <= TUTORIAL.length; n++) {
    const t0 = performance.now();
    const d = tutorialLevel(n)!;
    console.log(line(d, Math.round(performance.now() - t0)));
  }
} else {
  const [from, to, step] = process.argv.slice(2).map(Number);
  for (let n = from || 21; n <= (to || 400); n += step || 20) {
    const t0 = performance.now();
    const g = generateLevel(n);
    console.log(line(g.def, Math.round(performance.now() - t0)));
  }
}
