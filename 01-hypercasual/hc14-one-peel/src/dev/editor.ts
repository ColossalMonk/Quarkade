// Dev-only level editor (/editor.html on the dev server): edit a level spec (fruit, band, spin,
// wobble, waxy slip, bruises, cap base and slack), build it (bruises placed, cap set from the bot),
// check it with four wobbly bot peels and rate it, replay the bot live, peel it yourself (hold and
// drag up/down), play it in the game (?def=...), and save the spec to levels-edit/.

import { ALL_FRUITS, STALLS } from "../logic/fruits.ts";
import type { LevelDef, Variation } from "../logic/generator.ts";
import { botPeel, buildLevel, generateLevel, rulesOf, targetD, tutorialLevel } from "../logic/generator.ts";
import { DT, PeelSim, STAR_AT } from "../logic/peel.ts";
import { PeelView } from "../view/peel.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";

interface Spec extends Variation {
  n: number;
  fruit: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const canvas = $<HTMLCanvasElement>("board");
const view = new PeelView(canvas);
view.setSafeArea(40, 20);
let def: LevelDef | null = null;
let sim: PeelSim | null = null;
let hold: { y0: number; s0: number; y: number } | null = null;
let replay: { target: number; t: number } | null = null;

function fit(): void {
  view.resize(canvas.clientWidth, canvas.clientHeight);
}

function read(): Spec | null {
  try {
    return { n: 60, fruit: "redapple", band: 0.1, spin: 1, wobble: 0, slip: 0, blem: 0, capBase: 1, slack: 1.6, ...(JSON.parse(json.value) as Partial<Spec>) };
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function newFruit(): void {
  if (!def) return;
  sim = new PeelSim(rulesOf(def));
  view.build(def, sim);
  replay = null;
  fit();
}

function status(): void {
  if (!def || !sim) return;
  $("status").textContent = `${def.fruit} · band ${def.band.toFixed(3)} · spin ${def.spin.toFixed(2)} · cap ${def.cap.toFixed(2)} · D ${def.D} (target ${targetD(def.n).toFixed(1)}) · peeled ${(sim.coverage * 100).toFixed(1)}% · strain ${Math.round((sim.strain / def.cap) * 100)}%${sim.snapped ? " · SNAPPED" : sim.finished ? " · DONE" : ""}`;
}

function show(d: LevelDef, note = ""): void {
  def = d;
  const st = STALLS[d.stall] ?? STALLS[0];
  view.applyStyle({ board: st.board, knife: cosmetic(DEFAULT_EQUIPPED.knife).knife!, light: cosmetic(DEFAULT_EQUIPPED.light).light! });
  newFruit();
  status();
  out.textContent = note;
}

function build(): void {
  const s = read();
  if (!s) return;
  const stall = Math.max(0, STALLS.findIndex((x) => x.fruits.some((f) => f.id === s.fruit)));
  const r = buildLevel(s.n, "custom", s.fruit, stall, s, 4321);
  show(r.def, `Built ${s.fruit}: cap ${r.def.cap}, D ${r.def.D}; bot check ${r.ok ? "passes" : "FAILS"} (${(r.bot * 100).toFixed(1)}%).`);
}

function loadLevel(n: number): void {
  const d = tutorialLevel(n) ?? generateLevel(n, { stall: Math.floor(n / 10) % 6, fruit: n % 8 }).def;
  json.value = JSON.stringify({ n: d.n, fruit: d.fruit, band: d.band, spin: d.spin, wobble: d.wobble, slip: d.slip, blem: d.blemishes.length, capBase: d.cap, slack: 1 }, null, 1);
  show(d, `Level ${n}${tutorialLevel(n) ? " (tutorial)" : ""}. (Loading keeps its cap as capBase; Build re-rolls the bruises.)`);
}

canvas.addEventListener("pointerdown", (e) => {
  if (!sim) return;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // fine
  }
  hold = { y0: e.clientY, s0: sim.blade, y: e.clientY };
});
canvas.addEventListener("pointermove", (e) => hold && (hold.y = e.clientY));
canvas.addEventListener("pointerup", () => (hold = null));
canvas.addEventListener("pointercancel", () => (hold = null));
$("build").addEventListener("click", build);
$("load").addEventListener("click", () => loadLevel(Number($<HTMLInputElement>("n").value) || 1));
$("design").addEventListener("change", () => {
  const s = read();
  if (!s) return;
  s.fruit = $<HTMLSelectElement>("design").value;
  json.value = JSON.stringify(s, null, 1);
  build();
});
$("check").addEventListener("click", () => {
  if (!def) return;
  const runs = [1, 2, 3, 4].map((k) => botPeel(rulesOf(def!), 900 + k, 0.15));
  const cov = runs.map((r) => (r.snapped ? 0 : r.coverage));
  const fair = runs.every((r) => !r.snapped && r.coverage >= STAR_AT[2]);
  out.textContent = `Bot peels ×4 (wobble 15% of a band): ${cov.map((c) => (c * 100).toFixed(1) + "%").join(", ")}; peak strain ${Math.max(...runs.map((r) => r.peakStrain / def!.cap)).toFixed(2)} of the cap → ${fair ? "FAIR" : "TOO HARD (wider band, fewer bruises, more slack)"}\nD ${def.D} vs target ${targetD(def.n).toFixed(1)} at level ${def.n}`;
});
$("replay").addEventListener("click", () => {
  newFruit();
  if (sim) replay = { target: sim.blade, t: 0 };
});
$("clear").addEventListener("click", () => {
  newFruit();
  status();
});
$("play").addEventListener("click", () => def && window.open(`/?def=${btoa(JSON.stringify(def))}`, "_blank"));
$("save").addEventListener("click", async () => {
  const s = read();
  if (!s) return;
  const name = `levels-edit/${s.fruit}-${Date.now()}.json`;
  const res = await fetch(`/__save?path=${name}`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(s, null, 1) }) });
  out.textContent = res.ok ? `Saved ${name}` : `Save failed: ${await res.text()}`;
});
for (const f of ALL_FRUITS) {
  const o = document.createElement("option");
  o.value = f.id;
  o.textContent = `${f.icon} ${f.id}`;
  $("design").append(o);
}

let last = performance.now(), statusAt = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (sim) {
    let target: number | null = null;
    if (replay) {
      replay.target += sim.idealSpeed(replay.target) * dt * 0.97;
      target = Math.min(1, replay.target);
      if (sim.finished || sim.snapped) replay = null;
    } else if (hold) target = Math.max(0, Math.min(1, hold.s0 + (hold.y - hold.y0) / view.sidePixels()));
    sim.update(dt, { target, spinScale: 1, strainScale: 1 });
    if (now - statusAt > 250) {
      statusAt = now;
      status();
    }
  }
  view.render(dt, !!hold || !!replay);
  requestAnimationFrame(frame);
}
window.addEventListener("resize", fit);
void DT;
loadLevel(60);
requestAnimationFrame(frame);
