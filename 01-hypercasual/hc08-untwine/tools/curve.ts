// Prints the difficulty curve: node tools/curve.ts <from> <to> <step>
// Board size, strings, holes, empty holes, par, moves, traps, whether a greedy player fails, D and twists.

import { generateLevel, targetD } from "../src/logic/generator.ts";

const [from, to, step] = process.argv.slice(2).map(Number);
for (let n = from || 1; n <= (to || 300); n += step || 10) {
  const t0 = performance.now();
  const g = generateLevel(n, { candidates: 4 });
  const d = g.def;
  const m = g.metrics;
  const twists = [
    d.strings.some((s) => s.k.length === 3) ? "garland" : "",
    d.hooks.some((h) => h.nail) ? "nail" : "",
    d.posts?.length ? "post" : "",
    d.hooks.some((_, k) => d.strings.filter((s) => s.k.includes(k)).length > 1) ? "shared" : "",
    d.hooks.some((h) => h.lock !== undefined) ? "lock" : "",
  ].filter(Boolean);
  console.log(
    `${String(n).padStart(4)} ${d.tag.padEnd(9)} ${d.w}x${d.h} strings ${String(m.strings).padStart(2)} holes ${String(m.holes).padStart(2)} empty ${m.empty} par ${String(m.par).padStart(2)} moves ${String(d.moves).padStart(2)} traps ${String(Math.round(m.traps * 100)).padStart(3)}% greedy ${m.greedyFails ? "fails" : "ok   "} D ${d.d.toFixed(1).padStart(5)} (target ${targetD(n).toFixed(1)}) ${twists.join(",")} ${Math.round(performance.now() - t0)}ms`,
  );
}
