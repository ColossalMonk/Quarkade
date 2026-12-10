// Prints the difficulty curve: node tools/curve.ts <from> <to> <step>
// Switches, cups, marbles, interval, speed, the reaction window and the tightest gap, marbles on the
// run at once, D and twists.

import { generateLevel, targetD } from "../src/logic/generator.ts";
import { CLEAR } from "../src/logic/sim.ts";

const [from, to, step] = process.argv.slice(2).map(Number);
for (let n = from || 1; n <= (to || 300); n += step || 10) {
  const t0 = performance.now();
  const g = generateLevel(n);
  const d = g.def;
  const m = g.metrics;
  const twists = [
    d.nodes.some((x) => x.auto) ? "flipflop" : "",
    d.nodes.filter((x) => x.k === "hopper").length === 2 ? "2hoppers" : "",
    d.marbles.some((x) => x.c === CLEAR) ? "paint" : "",
    d.nodes.some((x, i) => x.k === "switch" && d.edges.filter((e) => e.a === i).length === 3) ? "turntable" : "",
    d.edges.some((e) => e.lift) ? "lift" : "",
  ].filter(Boolean);
  const sw = d.nodes.filter((x) => x.k === "switch").length;
  console.log(
    `${String(n).padStart(4)} ${d.tag.padEnd(9)} switches ${sw} cups ${m.cups} marbles ${String(m.marbles).padStart(2)} every ${m.interval.toFixed(2)}s speed ${m.speed.toFixed(2)} window ${d.window.toFixed(2)} tightest ${m.tightest.toFixed(2)} onTrack ${m.onTrack} taps ${String(d.plan.length).padStart(2)} lasts ${Math.round(d.marbles[d.marbles.length - 1].t)}s D ${d.d.toFixed(1).padStart(5)} (target ${targetD(n).toFixed(1)}) ${twists.join(",")} ${Math.round(performance.now() - t0)}ms`,
  );
}
