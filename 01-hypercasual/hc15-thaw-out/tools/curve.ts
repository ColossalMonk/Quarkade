// Level spread: par, careless strikes, specials, D vs target, time. node tools/curve.ts [from] [to] [step]
import { generateLevel, targetD } from "../src/logic/generator.ts";
const [a, b, st] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 300), Number(process.argv[4] ?? 23)];
for (let n = a; n <= b; n += st) {
  const t0 = performance.now();
  const d = generateLevel(n, { hall: n % 2, item: n % 8 });
  console.log(`${String(n).padStart(4)} ${d.tag.padEnd(8)} ${d.items.map((i) => i.id).join("+").padEnd(18)} cells ${d.cells} par ${d.par} greedy ${d.greedy || "stuck"} frost ${d.frosted.length} bub ${d.bubbles.length} tough ${d.tough.length} heal ${d.heal} D ${d.D}/${targetD(n).toFixed(1)} ${(performance.now() - t0).toFixed(0)} ms`);
}
