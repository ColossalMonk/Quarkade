// Dev-only level editor (/editor.html on the dev server): edit a level as JSON or pick its object and
// pattern, click to place gum, stickers and sparkles, drag to try washing it with any nozzle, run the
// washing bot on both sides (it sets the tank from the curve's slack and rates the level), preview the
// back of a two-sided level, play it in the game (?def=...), and save it to levels-edit/.

import type { LevelDef, NozzleId, SideDef } from "../logic/level.ts";
import { WashGrid } from "../logic/wash.ts";
import { generateLevel, rate, slackAt, tutorialLevel } from "../logic/generator.ts";
import { botWash } from "../logic/bot.ts";
import { ALL_OBJECTS } from "../logic/objects.ts";
import { WashView } from "../view/wash.ts";
import { FAMILIES, PALETTES } from "../data/patterns.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const canvas = $<HTMLCanvasElement>("board");
const view = new WashView(canvas);
view.setSafeArea(40, 20);
view.applyYard(cosmetic(DEFAULT_EQUIPPED.yard).yard!);
let grid: WashGrid | null = null;
let current: LevelDef | null = null;
let showingBack = false;
let tool: "spray" | "gum" | "sticker" | "sparkle" | "erase" = "spray";
let drag: { x: number; y: number } | null = null;

function fit(): void {
  view.resize(canvas.clientWidth, canvas.clientHeight);
}

function read(): LevelDef | null {
  try {
    const def = JSON.parse(json.value) as LevelDef;
    def.n ??= 0;
    def.tag ??= "custom";
    def.gum ??= [];
    def.stickers ??= [];
    def.sparkles ??= [];
    def.drips ??= false;
    def.nozzles ??= ["fan", "jet", "soap"];
    def.d ??= 0;
    return def;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function side(def: LevelDef): SideDef {
  return showingBack && def.back ? def.back : def;
}

function status(): void {
  if (!grid || !current) return;
  $("status").textContent = `${current.object}${showingBack ? " (back)" : ""} · ${side(current).layers.map((l) => l.type).join(" + ")} · tank ${current.tank} · clean ${(grid.cleanShare * 100).toFixed(0)}%${grid.chipped ? " · CHIPPED" : ""}`;
}

function show(def: LevelDef): void {
  try {
    current = def;
    const sd = side(def);
    grid = new WashGrid(def, sd);
    view.build(grid, def, sd);
    fit();
    status();
  } catch (err) {
    out.textContent = `Can't draw: ${String(err)}`;
  }
}

function load(def: LevelDef, note = ""): void {
  json.value = JSON.stringify(def, null, 2);
  ($("object") as HTMLSelectElement).value = def.object;
  ($("family") as HTMLSelectElement).value = side(def).pattern.family;
  ($("palette") as HTMLSelectElement).value = String(side(def).pattern.palette);
  show(def);
  out.textContent = note;
}

/** Run the bot on both sides, size the tank from the curve and rate the level. */
function check(): void {
  const def = read();
  if (!def) return;
  const t0 = performance.now();
  const a = botWash(def);
  const b = def.back ? botWash(def, def.back) : null;
  const water = a.water + (b?.water ?? 0);
  const slack = slackAt(Math.max(1, def.n), def.tag);
  def.tank = Math.round(Math.max(4, water) * slack * 10) / 10;
  def.d = Math.round(rate(def, slack) * 10) / 10;
  const lines = [
    `bot: front clean ${(a.clean * 100).toFixed(0)}% in ${a.seconds.toFixed(0)} s${a.chipped ? " (CHIPPED a sticker)" : ""}`,
    b ? `bot: back clean ${(b.clean * 100).toFixed(0)}% in ${b.seconds.toFixed(0)} s${b.chipped ? " (CHIPPED)" : ""}` : "",
    `water ${water.toFixed(1)} × slack ${slack.toFixed(2)} → tank ${def.tank} · D ${def.d}`,
    Math.min(a.clean, b?.clean ?? 1) < 0.98 ? "NOT FINISHABLE: the bot couldn't reach 98% (grime no nozzle here can shift?)" : "finishable ✓",
    `(${Math.round(performance.now() - t0)} ms)`,
  ].filter(Boolean);
  load(def, lines.join("\n"));
}

canvas.addEventListener("pointerdown", (e) => {
  const def = read();
  if (!grid || !def) return;
  const p = view.clientToGrid(e.clientX, e.clientY);
  const sd = side(def);
  const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2;
  if (tool === "spray") {
    canvas.setPointerCapture(e.pointerId);
    drag = p;
    return;
  }
  if (tool === "gum") sd.gum.push([x, y, 5]);
  else if (tool === "sticker") sd.stickers.push({ x, y, s: 8, kind: sd.stickers.length % 5 });
  else if (tool === "sparkle") sd.sparkles.push([x, y]);
  else {
    const near = (px: number, py: number, r: number) => Math.hypot(px - x, py - y) <= r + 3;
    sd.gum = sd.gum.filter(([gx, gy, gr]) => !near(gx, gy, gr));
    sd.stickers = sd.stickers.filter((s) => !near(s.x, s.y, s.s));
    sd.sparkles = sd.sparkles.filter(([sx, sy]) => !near(sx, sy, 2));
  }
  load(def, `${tool} at ${x}, ${y}`);
});
canvas.addEventListener("pointermove", (e) => {
  if (!grid) return;
  const p = view.clientToGrid(e.clientX, e.clientY);
  const id = ($("nozzle") as HTMLSelectElement).value as NozzleId;
  view.setAim(p, !!drag, id, false);
  if (drag) {
    grid.spray(drag.x, drag.y, p.x, p.y, id, 1 / 30, false);
    drag = p;
    status();
  }
});
const stop = () => (drag = null);
canvas.addEventListener("pointerup", stop);
canvas.addEventListener("pointercancel", stop);
canvas.addEventListener("pointerleave", () => view.setAim(null, false, "fan", false));

document.querySelectorAll<HTMLButtonElement>("button.tool").forEach((b) =>
  b.addEventListener("click", () => {
    tool = b.dataset.tool as typeof tool;
    document.querySelectorAll("button.tool").forEach((x) => x.classList.toggle("on", x === b));
  }),
);

const objSel = $<HTMLSelectElement>("object");
for (const o of ALL_OBJECTS) objSel.add(new Option(`${o.icon} ${o.name} (${o.id})`, o.id));
objSel.addEventListener("change", () => {
  const def = read();
  if (def) load({ ...def, object: objSel.value });
});
const famSel = $<HTMLSelectElement>("family");
for (const f of FAMILIES) famSel.add(new Option(f.id, f.id));
const palSel = $<HTMLSelectElement>("palette");
PALETTES.forEach((_, i) => palSel.add(new Option(`palette ${i}`, String(i))));
const repattern = () => {
  const def = read();
  if (!def) return;
  side(def).pattern = { ...side(def).pattern, family: famSel.value, palette: Number(palSel.value) };
  load(def);
};
famSel.addEventListener("change", repattern);
palSel.addEventListener("change", repattern);

$("load").addEventListener("click", () => {
  const n = Number(($("n") as HTMLInputElement).value) || 1;
  showingBack = false;
  load(tutorialLevel(n) ?? generateLevel(n).def, `level ${n}`);
});
$("gen").addEventListener("click", () => {
  const n = Number(($("n") as HTMLInputElement).value) || 1;
  const t0 = performance.now();
  showingBack = false;
  const g = generateLevel(n);
  load(g.def, `generated level ${n} in ${Math.round(performance.now() - t0)} ms · tank ${g.def.tank} · D ${g.def.d}`);
});
$("check").addEventListener("click", check);
$("side").addEventListener("click", () => {
  const def = read();
  if (!def?.back) return void (out.textContent = "This level has one side (add a back block).");
  showingBack = !showingBack;
  $("side").textContent = showingBack ? "Show front" : "Show back";
  load(def, showingBack ? "back side" : "front side");
});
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
  const name = prompt("File name (in levels-edit/)", `${def.object}-${Date.now() % 100000}`);
  if (!name) return;
  const r = await fetch(`/__save?path=levels-edit/${name.replace(/[^\w-]/g, "")}.json`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 2) }) });
  out.textContent = r.ok ? `saved levels-edit/${name}.json` : `save failed (${r.status})`;
});

window.addEventListener("resize", fit);
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  grid?.update(dt);
  view.render(dt);
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
load(generateLevel(60).def, "level 60");
