// Marble Junction self-test: node tools/selftest.ts
// The simulation on tiny runs (switches, flip-flops, turntables, paint gates, lifts, cups, Hold,
// Magnet, Catch Net), and the generator (fair levels whose tap plans sort every marble, intro levels
// bring their twist, the Daily, determinism).

import type { LevelDef } from "../src/logic/sim.ts";
import { CLEAR, hold, isDone, magnet, newRun, requeue, step, tap } from "../src/logic/sim.ts";
import { INTRO, generateDaily, generateLevel, replay } from "../src/logic/generator.ts";

let failed = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
}

/** Hopper -> switch -> two cups (red left, blue right). */
function tiny(extra: Partial<LevelDef> = {}): LevelDef {
  return {
    n: 0,
    nodes: [
      { k: "hopper", x: 0, y: 1 },
      { k: "switch", x: 0, y: 0, s: 0 },
      { k: "cup", x: -1, y: -1, c: 0 },
      { k: "cup", x: 1, y: -1, c: 1 },
    ],
    edges: [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
      { a: 1, b: 3 },
    ],
    marbles: [{ c: 0, t: 0.1, h: 0 }],
    speed: 2,
    window: 1,
    plan: [],
    d: 0,
    tag: "custom",
    ...extra,
  };
}

function runFor(def: LevelDef, seconds: number, taps: Array<[number, number]> = []) {
  const r = newRun(def);
  let i = 0;
  for (let s = 0; s < seconds * 60 && !isDone(r); s++) {
    while (i < taps.length && taps[i][0] <= r.t) tap(r, taps[i++][1]);
    step(r);
  }
  return r;
}

// ---------------------------------------------------------------- simulation
{
  const r = runFor(tiny(), 5);
  check("a marble follows the switch into the right cup", isDone(r) && r.right === 1 && r.wrong === 0);
  const w = runFor(tiny({ marbles: [{ c: 1, t: 0.1, h: 0 }] }), 5);
  check("the wrong way lands it in a wrong cup", w.wrong === 1);
  const f = runFor(tiny({ marbles: [{ c: 1, t: 0.1, h: 0 }] }), 5, [[0.05, 1]]);
  check("tapping the switch sends it the other way", f.right === 1);
}
{
  // Flip-flop: after each marble it turns by itself.
  const def = tiny({ marbles: [{ c: 0, t: 0.1, h: 0 }, { c: 1, t: 2, h: 0 }] });
  def.nodes[1].auto = 1;
  const r = runFor(def, 8);
  check("a flip-flop turns after each marble (red then blue both right)", r.right === 2);
}
{
  // Turntable: three ways, each tap turns to the next.
  const def: LevelDef = tiny({ marbles: [{ c: 2, t: 0.5, h: 0 }] });
  def.nodes.push({ k: "cup", x: 2, y: -1, c: 2 });
  def.edges.push({ a: 1, b: 4 });
  const r = runFor(def, 6, [[0.1, 1], [0.3, 1]]);
  check("a turntable needs two taps to reach its third way", r.right === 1);
}
{
  // Paint gate: a clear marble takes the paint's colour.
  const def = tiny({ marbles: [{ c: CLEAR, t: 0.1, h: 0 }] });
  def.edges[1].paint = 0;
  const r = runFor(def, 5);
  check("a clear marble painted red lands right in the red cup", r.right === 1 && r.marbles[0].c === 0);
  const def2 = tiny({ marbles: [{ c: CLEAR, t: 0.1, h: 0 }] });
  check("a clear marble with no paint is wrong in any cup", runFor(def2, 5).wrong === 1);
}
{
  // Hold, Magnet and Catch Net.
  const r = newRun(tiny({ marbles: [{ c: 0, t: 0.1, h: 0 }] }));
  hold(r, 1);
  for (let s = 0; s < 50; s++) step(r);
  check("Hold stops the hopper dropping", r.marbles[0].edge === -1);
  const m = newRun(tiny({ marbles: [{ c: 1, t: 0, h: 0 }] }));
  step(m);
  step(m);
  check("Magnet puts a rolling marble straight into its cup", magnet(m, 0) && m.right === 1);
  const n = runFor(tiny({ marbles: [{ c: 1, t: 0.1, h: 0 }] }), 5);
  requeue(n, 0);
  check("Catch Net sends a wrong marble back to the hopper", n.marbles[0].edge === -1 && n.wrong === 0);
}

// ---------------------------------------------------------------- generator
{
  let ok = 0;
  const ns = [4, 9, 16, 22, 33, 48, 70, 95, 130, 160, 210, 290, 350, 420, 700];
  let fair = true;
  for (const n of ns) {
    const g = generateLevel(n, { candidates: 2 });
    if (replay(g.def).ok) ok++;
    if (g.metrics.tightest + 1e-6 < g.def.window) fair = false;
  }
  check(`${ns.length} generated levels: the tap plan sorts every marble`, ok === ns.length);
  check("every needed flip has at least the level's reaction window", fair);
}
{
  const has: Record<string, (d: LevelDef) => boolean> = {
    flipflops: (d) => d.nodes.some((x) => x.auto),
    hoppers: (d) => d.nodes.filter((x) => x.k === "hopper").length === 2,
    paint: (d) => d.edges.some((e) => e.paint !== undefined) && d.marbles.some((m) => m.c === CLEAR),
    turntables: (d) => d.nodes.some((x, i) => x.k === "switch" && d.edges.filter((e) => e.a === i).length === 3),
    lifts: (d) => d.edges.some((e) => e.lift),
  };
  for (const [k, n] of Object.entries(INTRO)) check(`level ${n} introduces ${k}`, has[k](generateLevel(n, { candidates: 2 }).def));
}
check("the daily run plays out", replay(generateDaily("2026-12-10", { candidates: 2 }).def).ok);
check("generation is deterministic", JSON.stringify(generateLevel(57, { candidates: 2 }).def) === JSON.stringify(generateLevel(57, { candidates: 2 }).def));

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
