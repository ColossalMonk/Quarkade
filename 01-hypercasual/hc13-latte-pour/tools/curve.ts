// Generate levels and print design, cup, D vs the target curve, checks and time per level.
// node tools/curve.ts [from=21] [to=400] [step=17]
import { generateLevel, targetD, tutorialLevel } from "../src/logic/generator.ts";

const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 400), step = Number(process.argv[4] ?? 17);
let total = 0, count = 0, fails = 0;
for (let n = from; n <= to; n += step) {
  const t0 = performance.now();
  const tut = tutorialLevel(n);
  const res = tut ? { def: tut, tries: 0, worst: 100 } : generateLevel(n, { cafe: Math.floor(n / 10) % 6, regular: n % 8 });
  const ms = performance.now() - t0;
  total += ms;
  count++;
  const d = res.def;
  if (res.tries > 4) fails++;
  console.log(
    `${String(n).padStart(4)} ${d.tag.padEnd(8)} ${d.design.padEnd(11)} k${d.knob} ${d.cup.padEnd(7)} ${d.milk.padEnd(6)} rim ${d.rim.toFixed(2)} cap ${d.capacity}s drift ${d.drift.toFixed(2)}  D ${d.D.toFixed(1).padStart(4)} / ${targetD(n).toFixed(1).padStart(4)}  tries ${res.tries} worst ${res.worst}%  ${ms.toFixed(0)} ms`,
  );
}
console.log(`avg ${(total / count).toFixed(0)} ms, ${fails} levels fell back`);
