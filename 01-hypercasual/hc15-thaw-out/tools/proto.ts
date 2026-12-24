// Prototype check (DESIGN.md "go / no-go"): for block sizes and forces, how many strikes blocks take,
// how big the falling chunks are, and how greedy and random play compare.
// node tools/proto.ts [samples]
import { Ice, buildGrain, greedy, solve } from "../src/logic/ice.ts";
import type { Pt } from "../src/logic/ice.ts";
import { Rng } from "../../../forge/src/core/rng.ts";

const N = Number(process.argv[2] ?? 12);
export const outline: Pt[] = [[-0.86, -1], [0.86, -1], [1, -0.86], [1, 0.86], [0.86, 1], [-0.86, 1], [-1, 0.86], [-1, -0.86]];
for (const cells of (process.argv[3] ?? "20,30,42,56").split(",").map(Number))
  for (const force of [2, 3, 4]) {
    const t0 = performance.now();
    let solved = 0, par = 0, gr = 0, gn = 0, stuck = 0, chunk = 0, chunks = 0, rnd = 0, rhits = 0;
    for (let k = 0; k < N; k++) {
      const rng = new Rng(k * 77 + cells);
      const pts: Pt[] = Array.from({ length: cells }, () => [(rng.next() * 2 - 1) * 0.95, (rng.next() * 2 - 1) * 0.95]);
      const g = buildGrain(pts, outline);
      const item = g.cells.map((c) => (Math.hypot(c.c[0], c.c[1]) < 0.42 ? 0 : -1));
      const ice = new Ice(g, { item, force, tough: [], bubbles: [], heal: 0, rest: 0.2 });
      const plan = solve(ice);
      if (!plan) continue;
      solved++;
      par += plan.length;
      let s = ice.state;
      for (const j of plan) {
        const x = ice.strike(j, s);
        s = x.s;
        for (const c of x.r.chunks) (chunk += c.length), chunks++;
      }
      const q = greedy(ice);
      if (q) (gr += q), gn++;
      else stuck++;
      let r = ice.state, n = 0;
      for (; n < 60; n++) {
        const js = ice.strikable(r);
        if (!js.length) break;
        const x = ice.strike(js[rng.int(0, js.length - 1)], r);
        r = x.s;
        rhits += x.r.hits.length ? 1 : 0;
        if (x.r.freed) break;
      }
      rnd += n + 1;
    }
    const f = (a: number, b: number) => (b ? (a / b).toFixed(1) : "-");
    console.log(`cells ${cells} force ${force}: solved ${solved}/${N}  par ${f(par, solved)}  greedy ${f(gr, gn)} (stuck ${stuck})  random ${f(rnd, solved)} strikes, ${f(rhits, solved)} hits  chunk ${f(chunk, chunks)} cells  ${((performance.now() - t0) / N).toFixed(0)} ms`);
  }
