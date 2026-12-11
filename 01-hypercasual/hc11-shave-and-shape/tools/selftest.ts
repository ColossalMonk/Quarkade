// Shave & Shape self-test: node tools/selftest.ts
// The carving rules on small bars (shaving, nicks, cracks and the bounce, dropped chunks, pumice,
// charms, the mirror blade, Rough Cut, snapshots, the match score), every shape at a typical size,
// the tutorial, generated levels (fair, deterministic, specials at their intro levels), the Daily,
// and shelf progress.

import { Grid, OUTER_TOL, PUMICE } from "../src/logic/grid.ts";
import type { LevelDef } from "../src/logic/level.ts";
import { INTRO } from "../src/logic/level.ts";
import { TUTORIAL, frontColumns, generateDaily, generateLevel, sideDef, tutorialLevel, validate } from "../src/logic/generator.ts";
import { ALL_SHAPES, SHELF_SHAPES } from "../src/logic/shapes.ts";
import { ShelfProgress, nextShelf } from "../src/game/shelf.ts";
import { starsFor } from "../src/data/economy.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = ""): void {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`);
  if (!ok) failed++;
}

function bar(extra: Partial<LevelDef> = {}): LevelDef {
  return { n: 0, tag: "custom", shape: "circle", holes: false, rot: 0, flip: false, bar: { w: 100, h: 100 }, depth: 30, fill: 0.7, blade: 5, band: 3, soap: "milk", pumice: [], charms: [], mirror: false, d: 0, ...extra };
}

// ---------------------------------------------------------------- carving rules
{
  const g = new Grid(bar());
  const c = g.pad + 50;
  check("starts at 0% match", g.match === 0);
  check("the circle is in the middle", g.target[c * g.w + c] === 1 && g.target[(g.pad + 2) * g.w + g.pad + 2] === 0);
  // A stroke along the top edge, well clear of the circle.
  const r = g.stamp(g.pad - 4, g.pad + 96, g.pad + 104, g.pad + 96, false);
  check("shaving the edge removes soap", r.removed > 300 && !r.crack && r.nick === 0, `${r.removed}`);
  check("match goes up", g.match > 0.05 && g.match < 0.5, g.match.toFixed(3));
  // Into the band only: a point whose blade reaches 2 cells into the circle (band 3).
  const top = g.pad + 50 + 35; // circle radius 35 cells (fill 0.7 of 100)
  const r2 = g.stamp(c, top + g.blade - 2, c, top + g.blade - 2, false);
  check("touching inside the band nicks, no crack", r2.nick > 0 && !r2.crack, `nick ${r2.nick}`);
  // Deep: straight into the middle.
  const r3 = g.stamp(c, top + 2, c, c, false);
  check("cutting deep cracks", r3.crack && !!r3.chipAt);
  const lost = g.lost;
  const r4 = g.stamp(c - 10, c, c - 10, top - 20, true);
  check("a guarded stroke leaves the shape alone", g.lost === lost && r4.nick === 0 && !r4.crack);
  const snap = g.snapshot();
  const before = g.leftover;
  g.stamp(g.pad, g.pad, g.pad + 30, g.pad, false);
  g.restore(snap);
  check("snapshot and restore", g.leftover === before && g.lost === lost);
}
{
  // A channel across the corner drops the corner as one chunk.
  const g = new Grid(bar({ fill: 0.6 }));
  const left = g.leftover;
  let chunks = 0;
  let cells = 0;
  for (let k = 0; k <= 20; k++) {
    const t = k / 20;
    const res = g.stamp(g.pad - 4 + 44 * t, g.pad + 40 - 44 * t, g.pad - 4 + 44 * (t + 0.05), g.pad + 40 - 44 * (t + 0.05), false);
    chunks += res.chunks.length;
    cells += res.chunks.reduce((a, ch) => a + ch.cells.length, 0);
  }
  check("a corner cut off drops as a chunk", chunks >= 1 && cells > 100, `${chunks} chunk(s), ${cells} cells`);
  check("dropped soap counts as removed", g.leftover < left - cells * 0.9);
}
{
  // Rough Cut and the finish.
  const g = new Grid(bar({ fill: 0.6 }));
  g.roughCut(g.blade * 2);
  check("Rough Cut leaves only a rim", g.match > 0.6 && g.match < 1 && g.lost === 0, g.match.toFixed(3));
  g.roughCut(OUTER_TOL);
  check("all extra soap gone is 100%", Math.abs(g.match - 1) < 1e-9 && g.leftover === 0);
}
{
  // Pumice can't be cut; charms get chipped by the blade and freed by a chunk.
  const g = new Grid(bar({ fill: 0.5, pumice: [[12, 12, 4]], charms: [{ x: 88, y: 88, r: 4, kind: 0 }] }));
  const pk = (g.pad + 12) * g.w + g.pad + 12;
  check("pumice is placed", g.cells[pk] === PUMICE);
  // Graze the pebble's edge (a stamp right on it would free it: the soap round it goes).
  const res = g.stamp(g.pad + 19, g.pad + 12, g.pad + 19, g.pad + 12, false);
  check("the blade skips pumice", g.cells[pk] === PUMICE && res.pumice);
  const res2 = g.stamp(g.pad + 81, g.pad + 88, g.pad + 81, g.pad + 88, false);
  check("touching a charm chips it", res2.charm && g.charms[0].chipped);
  const chunks = g.roughCut(g.blade * 2);
  check("Rough Cut frees the charm", g.charms[0].freed && chunks.some((c) => c.charms.includes(0)));
}
{
  // The mirror blade cuts both sides.
  const g = new Grid(bar({ shape: "heart", mirror: true }));
  const y = g.pad + 3;
  g.stamp(g.pad + 2, y, g.pad + 2, y, false);
  const left = g.cells[y * g.w + g.pad + 2], right = g.cells[y * g.w + Math.floor(2 * g.axis! - g.pad - 2)];
  check("the mirror blade cuts both sides", left === 0 && right === 0);
}
check("stars by match", starsFor(0.96, false, false) === 3 && starsFor(0.9, false, false) === 2 && starsFor(0.75, false, false) === 1 && starsFor(0.6, false, false) === 0 && starsFor(0.99, true, false) === 2 && starsFor(0.99, false, true) === 1);

// ---------------------------------------------------------------- every shape
{
  const bad: string[] = [];
  for (const s of ALL_SHAPES) {
    for (const holes of s.holes ? [false, true] : [false]) {
      for (const [blade, band] of [[6.5, 4.5], [5, 3], [4.5, 2]]) {
        const v = validate(bar({ shape: s.id, holes, bar: { w: 132, h: 156 }, fill: 0.76, blade, band }));
        if (!v.ok) bad.push(`${s.id}${holes ? "+holes" : ""}@${band}`);
      }
    }
  }
  check(`all ${ALL_SHAPES.length} shapes are carvable (with and without holes)`, bad.length === 0, bad.join(", "));
  check("six shelves of eight", SHELF_SHAPES.length === 6 && SHELF_SHAPES.every((s) => s.length === 8));
  const ids = ALL_SHAPES.map((s) => s.id);
  check("shape ids are unique", new Set(ids).size === ids.length);
}

// ---------------------------------------------------------------- levels
{
  const bad: number[] = [];
  for (let n = 1; n <= TUTORIAL.length; n++) if (!validate(tutorialLevel(n)!).ok) bad.push(n);
  check("tutorial levels 1-20 are fair", bad.length === 0, bad.join(","));
  const garden = SHELF_SHAPES[0].map((s) => s.id);
  check("the tutorial carves the whole Garden shelf", garden.every((id) => TUTORIAL.some((t) => t.shape === id)));
}
{
  const bad: number[] = [];
  let slow = 0;
  for (let n = 21; n <= 400; n += 13) {
    const t0 = performance.now();
    const g = generateLevel(n);
    slow = Math.max(slow, performance.now() - t0);
    if (!validate(g.def).ok) bad.push(n);
  }
  check("generated levels are fair", bad.length === 0, bad.join(","));
  check("generation stays quick", slow < 1500, `${Math.round(slow)} ms worst`);
  const a = JSON.stringify(generateLevel(137).def), b = JSON.stringify(generateLevel(137).def);
  check("levels are deterministic", a === b);
  const missed: string[] = [];
  for (const shelf of SHELF_SHAPES) for (const s of shelf) for (const n of [23, 88]) if (generateLevel(n, { shape: s.id, candidates: 2 }).def.shape !== s.id) missed.push(`${s.id}@${n}`);
  check("every shelf soap can be asked for", missed.length === 0, missed.join(", "));
  check("holes intro", generateLevel(INTRO.holes + 20).def.n > 0 && validate(tutorialLevel(INTRO.holes)!).def.holes);
  const ch = generateLevel(INTRO.charms).def;
  check("charms intro has a charm", ch.charms.length === 1 && ch.pumice.length === 0 && !ch.mirror, ch.shape);
  const pu = generateLevel(INTRO.pumice).def;
  check("pumice intro has pebbles", pu.pumice.length >= 1 && pu.charms.length === 0, `${pu.pumice.length}`);
  const mi = generateLevel(INTRO.mirror).def;
  check("mirror intro uses the mirror blade", mi.mirror, mi.shape);
  const tu = generateLevel(INTRO.turn).def;
  check("turn intro turns the bar", !!tu.turn && tu.depth > 60, tu.turn?.shape);
  if (tu.turn) {
    const front = new Grid(tu);
    const side = sideDef(tu, front);
    const cols = frontColumns(front, true);
    const v = validate(side, cols);
    check("the side of a turned bar is fair", v.ok, `${tu.turn.shape} T ${v.m?.T}`);
    const sg = new Grid(side, cols);
    let outside = 0;
    for (let k = 0; k < sg.cells.length; k++) if (sg.cells[k] && !cols[k % sg.w]) outside++;
    check("the side only has soap where the front does", outside === 0 && sg.T > 900);
  }
  check("tags: breather, showpiece, grand", generateLevel(35).def.tag === "breather" && generateLevel(70).def.tag === "showpiece" && generateLevel(200).def.tag === "grand");
  const d1 = JSON.stringify(generateDaily("2026-12-11").def), d2 = JSON.stringify(generateDaily("2026-12-11").def), d3 = JSON.stringify(generateDaily("2026-12-12").def);
  check("the Daily is the same all day and new the next", d1 === d2 && d1 !== d3);
}

// ---------------------------------------------------------------- shelves
{
  const sp = new ShelfProgress(0);
  check("the first soap to carve is the leaf", sp.next === "leaf");
  check("adding a soap fills it once", sp.add("leaf", 2) && !sp.add("leaf", 3) && sp.filled.leaf === 3);
  check("other shelves' soaps don't count", !sp.add("crab", 3));
  for (const s of SHELF_SHAPES[0]) sp.add(s.id, 1);
  check("eight soaps finish the shelf", sp.complete && sp.next === null);
  check("the next shelf needs its stars", nextShelf(["garden"], 24, 0).shelf === 0 && nextShelf(["garden"], 24, 0).encore && nextShelf(["garden"], 25, 0).shelf === 1);
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
if (failed) process.exit(1);
