// Prints the generated harbours across a range: node tools/curve.ts <from> <to> <step>
import { generateLevel, targetD } from "../src/logic/generator.ts";

const [from, to, step] = process.argv.slice(2).map(Number);
for (let n = from || 1; n <= (to || 200); n += step || 10) {
  const t0 = performance.now();
  const { def, metrics: m } = generateLevel(n);
  const ms = Math.round(performance.now() - t0);
  const fs = def.piers.flatMap((p) => p.f);
  const tw = [fs.some((f) => f.mys) && `mys${fs.filter((f) => f.mys).length}`, fs.some((f) => f.chain !== undefined) && "chain", fs.some((f) => f.tug !== undefined) && "tug", def.piers.some((p) => p.both) && "double", def.queue.some((x) => x.fam) && `fam${def.queue.filter((x) => x.fam).length}`].filter(Boolean).join(",");
  console.log(`${String(n).padStart(4)} ${def.tag.padEnd(9)} piers ${def.piers.length} ferries ${String(m.ferries).padStart(2)} col ${m.colors} berths ${m.berths} depth ${m.depth} pax ${String(def.queue.length).padStart(3)} mix ${m.mixing.toFixed(2)} traps ${m.traps.toFixed(2)} greedy ${m.greedyJams ? "jams" : "ok  "} D ${def.d.toFixed(1).padStart(5)} (target ${targetD(n).toFixed(1)}) ${ms}ms ${tw}`);
}
