// Prints the difficulty curve: node tools/curve.ts <from> <to> <step>
// Room size, cats, kittens, big cats, furniture, mice, par, cats slid twice, traps, D and twists.

import { generateLevel, targetD } from "../src/logic/generator.ts";

const [from, to, step] = process.argv.slice(2).map(Number);
for (let n = from || 21; n <= (to || 300); n += step || 10) {
  const t0 = performance.now();
  const g = generateLevel(n, { candidates: 3 });
  const d = g.def;
  const m = g.metrics;
  const twists = [d.cats.some((c) => c.kit) ? "kittens" : "", d.cushions?.length ? "cushions" : "", d.mice.length > 1 ? "2 mice" : "", d.cats.some((c) => c.wide) ? "big" : "", d.vacuum ? "vacuum" : ""].filter(Boolean);
  console.log(
    `${String(n).padStart(4)} ${d.tag.padEnd(9)} ${d.w}x${d.h} cats ${String(m.cats).padStart(2)} furn ${m.furniture} par ${String(m.par).padStart(2)} twice ${m.twice} traps ${String(Math.round(m.traps * 100)).padStart(3)}% D ${d.d.toFixed(1).padStart(5)} (target ${targetD(n).toFixed(1)}) ${twists.join(",")} ${Math.round(performance.now() - t0)}ms`,
  );
}
