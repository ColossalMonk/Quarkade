// Level spread: loads, specials, how the bots fared, difficulty and making time.
// node tools/curve.ts [from=1] [to=200] [step=13]
import { botPlay, generateLevel, targetD } from "../src/logic/generator.ts";

const [from, to, step] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 200), Number(process.argv[4] ?? 13)];
for (let n = from; n <= to; n += step) {
  const a = performance.now(), d = generateLevel(n, { district: Math.floor(n / 8) % 6, building: n % 8 }), ms = performance.now() - a;
  const r = (b: ReturnType<typeof botPlay>) => (b.toppled ? "T" : String(b.hats));
  const many = (ms2: number) => [1, 2, 3, 4].map((s) => r(botPlay(d, ms2, s * 77))).join("");
  console.log(`${String(n).padStart(3)} ${d.tag.padEnd(8)} D ${d.D}/${targetD(n)} loads ${d.loads.length} pad ${d.pad.toFixed(2)} T ${d.period.toFixed(1)} mid ${r(botPlay(d, 0, 1, "middle"))} 45ms ${many(45)} 70ms ${many(70)} 100ms ${many(100)} | ${d.wind[0] ? "wind " : ""}${d.rock ? "barge " : ""}${d.loads.join(" ")} | plan ${d.plan.join(" ")} | ${ms.toFixed(0)} ms`);
}
