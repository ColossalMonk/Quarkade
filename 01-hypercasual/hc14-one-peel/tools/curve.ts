// Generate levels and print fruit, band, cap, D vs target, bot coverage and time.
// node tools/curve.ts [from=1] [to=400] [step=17]
import { generateLevel, targetD, tutorialLevel } from "../src/logic/generator.ts";

const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 400), step = Number(process.argv[4] ?? 17);
let fails = 0, total = 0, count = 0;
for (let n = from; n <= to; n += step) {
  const t0 = performance.now();
  const tut = tutorialLevel(n);
  const r = tut ? { def: tut, tries: 0, bot: 1 } : generateLevel(n, { stall: Math.floor(n / 10) % 6, fruit: n % 8 });
  const ms = performance.now() - t0;
  total += ms;
  count++;
  if (r.tries > 4) fails++;
  const d = r.def;
  console.log(`${String(n).padStart(4)} ${d.tag.padEnd(8)} ${d.fruit.padEnd(12)} band ${d.band.toFixed(3)} spin ${d.spin.toFixed(2)} cap ${d.cap.toFixed(2)} blem ${d.blemishes.length} slip ${d.slip.toFixed(3)} wob ${d.wobble.toFixed(2)}  D ${d.D.toFixed(1).padStart(4)} / ${targetD(n).toFixed(1).padStart(4)}  tries ${r.tries} bot ${(r.bot * 100).toFixed(1)}%  ${ms.toFixed(0)} ms`);
}
console.log(`avg ${(total / count).toFixed(0)} ms, ${fails} fell back`);
