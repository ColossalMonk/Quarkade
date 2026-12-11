// Dev-only level editor (/editor.html on the dev server): edit a level as JSON or pick its shape and
// soap, place pumice and charms by clicking, try carving it with a drag, make it fair and rate it
// (the generator's own checks), preview the side of a turned bar, play it in the game (?def=...),
// and save it to levels-edit/.

import type { LevelDef } from "../logic/level.ts";
import { Grid } from "../logic/grid.ts";
import { frontColumns, generateLevel, rate, sideDef, tutorialLevel, validate } from "../logic/generator.ts";
import { ALL_SHAPES, SIDE_SHAPES } from "../logic/shapes.ts";
import { CELL, SoapView } from "../view/soap.ts";
import { SOAPS, soapType } from "../data/soaps.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const canvas = $<HTMLCanvasElement>("board");
const view = new SoapView(canvas);
view.setSafeArea(40, 20);
view.applyBench(cosmetic(DEFAULT_EQUIPPED.bench).bench!);
let grid: Grid | null = null;
let current: LevelDef | null = null;
let tool: "carve" | "pumice" | "charm" | "erase" = "carve";
let drag: { x: number; y: number } | null = null;
let cracks = 0;

function fit(): void {
  view.resize(canvas.clientWidth, canvas.clientHeight);
}

function read(): LevelDef | null {
  try {
    const def = JSON.parse(json.value) as LevelDef;
    def.n ??= 0;
    def.tag ??= "custom";
    def.holes ??= false;
    def.rot ??= 0;
    def.flip ??= false;
    def.depth ??= 34;
    def.pumice ??= [];
    def.charms ??= [];
    def.mirror ??= false;
    def.d ??= 0;
    def.soap ??= "milk";
    return def;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function status(): void {
  if (!grid || !current) return;
  $("status").textContent = `${current.shape} · bar ${current.bar.w}×${current.bar.h} · blade ${current.blade} · band ${current.band} · match ${(grid.match * 100).toFixed(1)}% · cracks ${cracks}${current.turn ? ` · turns to ${current.turn.shape}` : ""}`;
}

function show(def: LevelDef): void {
  try {
    current = def;
    grid = new Grid(def);
    cracks = 0;
    view.applySoap(soapType(def.soap));
    view.build(grid, def);
    fit();
    status();
  } catch (err) {
    out.textContent = `Can't draw: ${String(err)}`;
  }
}

function load(def: LevelDef, note = ""): void {
  json.value = JSON.stringify(def, null, 2);
  ($("shape") as HTMLSelectElement).value = def.shape;
  ($("soap") as HTMLSelectElement).value = def.soap;
  show(def);
  out.textContent = note;
}

function check(): void {
  const def = read();
  if (!def) return;
  const v = validate(def);
  const lines: string[] = [];
  if (!v.ok || !v.m) {
    out.textContent = "Not fair even after adjusting: the shape is too small or too thin for this bar.";
    return;
  }
  const fixed = v.def;
  if (fixed.blade !== def.blade) lines.push(`blade ${def.blade} → ${fixed.blade} (the blade didn't fit the extra soap)`);
  if (fixed.band !== def.band) lines.push(`band ${def.band} → ${fixed.band} (a neck thinner than three bands)`);
  if (fixed.fill !== def.fill) lines.push(`fill ${def.fill.toFixed(2)} → ${fixed.fill.toFixed(2)}`);
  const m = v.m;
  lines.push(`shape area ${m.T} cells · outline ${m.perimeter} · complexity ${m.complexity.toFixed(2)} · extra soap ${(m.extra / m.T).toFixed(2)}× · unreachable ${((m.unreachable / m.T) * 100).toFixed(1)}%`);
  if (fixed.turn) {
    const front = new Grid(fixed);
    const sv = validate(sideDef(fixed, front), frontColumns(front, true));
    if (!sv.ok) lines.push("SIDE: not fair; pick another side shape or a deeper bar");
    else {
      fixed.turn = { ...fixed.turn, fill: sv.def.fill, blade: sv.def.blade, band: sv.def.band };
      lines.push(`side ${fixed.turn.shape}: area ${sv.m!.T} · blade ${sv.def.blade} · band ${sv.def.band}`);
    }
  }
  fixed.d = Math.round((rate(fixed, m) + (fixed.turn ? 2 : 0)) * 10) / 10;
  lines.unshift(`fair ✓ · D ${fixed.d}`);
  load(fixed, lines.join("\n"));
}

/** Preview the side of a turned bar, as if the front had been carved perfectly. */
function showSide(): void {
  const def = read();
  if (!def?.turn) return void (out.textContent = "This level doesn't turn (add a turn block).");
  const front = new Grid(def);
  front.roughCut(-1);
  const top = new Int32Array(front.w).fill(-1);
  let bottom = Infinity;
  for (let k = 0; k < front.cells.length; k++)
    if (front.cells[k]) {
      const i = k % front.w, j = Math.floor(k / front.w);
      top[i] = Math.max(top[i], j);
      bottom = Math.min(bottom, j);
    }
  const heights = new Float32Array(front.w);
  for (let i = 0; i < front.w; i++) if (top[i] >= 0) heights[i] = (top[i] - bottom + 1) * CELL;
  for (let i = 1; i < front.w; i++) if (!heights[i] && heights[i - 1]) heights[i] = heights[i - 1];
  for (let i = front.w - 2; i >= 0; i--) if (!heights[i]) heights[i] = heights[i + 1];
  const side = sideDef(def, front);
  current = side;
  grid = new Grid(side, frontColumns(front));
  cracks = 0;
  view.applySoap(soapType(def.soap));
  view.build(grid, side, { heights, turnOff: bottom - front.pad, size: [def.bar.w, def.bar.h, def.depth] });
  fit();
  status();
  out.textContent = `Side preview: ${def.turn.shape}. Reset preview goes back to the front.`;
}

function cellAt(e: PointerEvent): { x: number; y: number } | null {
  return view.clientToGrid(e.clientX, e.clientY);
}

canvas.addEventListener("pointerdown", (e) => {
  const p = cellAt(e);
  const def = read();
  if (!p || !grid || !def) return;
  const bx = Math.round((p.x - grid.pad) * 2) / 2, by = Math.round((p.y - grid.pad) * 2) / 2;
  if (tool === "carve") {
    canvas.setPointerCapture(e.pointerId);
    drag = p;
    carve(p);
    return;
  }
  if (tool === "pumice") def.pumice.push([bx, by, 4]);
  else if (tool === "charm") def.charms.push({ x: bx, y: by, r: 4, kind: def.charms.length % 6 });
  else {
    const near = (x: number, y: number, r: number) => Math.hypot(x - bx, y - by) <= r + 2;
    def.pumice = def.pumice.filter(([x, y, r]) => !near(x, y, r));
    def.charms = def.charms.filter((c) => !near(c.x, c.y, c.r));
  }
  load(def, `${tool} at ${bx}, ${by}`);
});
canvas.addEventListener("pointermove", (e) => {
  const p = cellAt(e);
  if (!p || !grid) return;
  if (drag) carve(p);
  else view.showBlade(p.x, p.y, grid.bladeState(p.x, p.y));
});
const stop = () => (drag = null);
canvas.addEventListener("pointerup", stop);
canvas.addEventListener("pointercancel", stop);

let bounced = false;
function carve(p: { x: number; y: number }): void {
  if (!grid || !drag) return;
  if (p === drag) bounced = false;
  const res = grid.stamp(drag.x, drag.y, p.x, p.y, bounced);
  if (res.crack) {
    cracks++;
    bounced = true;
    if (res.chipAt) view.crack(res.chipAt);
  }
  if (res.chunks.length) view.dropChunks(res.chunks);
  drag = p;
  view.showBlade(p.x, p.y, grid.bladeState(p.x, p.y));
  status();
}

document.querySelectorAll<HTMLButtonElement>("button.tool").forEach((b) =>
  b.addEventListener("click", () => {
    tool = b.dataset.tool as typeof tool;
    document.querySelectorAll("button.tool").forEach((x) => x.classList.toggle("on", x === b));
  }),
);

const shapeSel = $<HTMLSelectElement>("shape");
for (const s of [...ALL_SHAPES, ...SIDE_SHAPES]) shapeSel.add(new Option(`${s.icon} ${s.name} (${s.id})`, s.id));
shapeSel.addEventListener("change", () => {
  const def = read();
  if (def) load({ ...def, shape: shapeSel.value });
});
const soapSel = $<HTMLSelectElement>("soap");
for (const s of SOAPS) soapSel.add(new Option(s.id, s.id));
soapSel.addEventListener("change", () => {
  const def = read();
  if (def) load({ ...def, soap: soapSel.value });
});

$("load").addEventListener("click", () => {
  const n = Number(($("n") as HTMLInputElement).value) || 1;
  load(tutorialLevel(n) ?? generateLevel(n).def, `level ${n}`);
});
$("gen").addEventListener("click", () => {
  const n = Number(($("n") as HTMLInputElement).value) || 1;
  const t0 = performance.now();
  const g = generateLevel(n);
  load(g.def, `generated level ${n} in ${Math.round(performance.now() - t0)} ms · D ${g.def.d}`);
});
$("check").addEventListener("click", check);
$("side").addEventListener("click", showSide);
$("reset").addEventListener("click", () => {
  const def = read();
  if (def) show(def);
});
$("play").addEventListener("click", () => {
  const def = read();
  if (def) window.open(`/?def=${btoa(JSON.stringify(def))}`, "_blank");
});
$("save").addEventListener("click", async () => {
  const def = read();
  if (!def) return;
  const name = prompt("File name (in levels-edit/)", `${def.shape}-${Date.now() % 100000}`);
  if (!name) return;
  const r = await fetch(`/__save?path=levels-edit/${name.replace(/[^\w-]/g, "")}.json`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 2) }) });
  out.textContent = r.ok ? `saved levels-edit/${name}.json` : `save failed (${r.status})`;
});

window.addEventListener("resize", fit);
let last = performance.now();
function frame(now: number): void {
  view.render(Math.min(0.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
load(generateLevel(60).def, "level 60");
