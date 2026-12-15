// D against the target curve: node tools/dcheck.ts — mean and spread per band of levels.
import { generateLevel, targetD } from "../src/logic/generator.ts";

for (const [a, b] of [[21, 60], [61, 120], [121, 200], [201, 300], [301, 400]]) {
  const ds: number[] = [];
  for (let n = a; n <= b; n += Math.ceil((b - a) / 8)) if (generateLevel(n).def.tag === "normal") ds.push(generateLevel(n).def.d - targetD(n));
  const mean = ds.reduce((x, y) => x + y, 0) / ds.length;
  console.log(`${a}-${b}: D - target mean ${mean.toFixed(1)} (min ${Math.min(...ds).toFixed(1)}, max ${Math.max(...ds).toFixed(1)}, ${ds.length} levels)`);
}
