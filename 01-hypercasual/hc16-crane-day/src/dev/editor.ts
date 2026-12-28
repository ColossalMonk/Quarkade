// Dev-only level editor (/editor.html on the dev server): edit a level's JSON or its queue, solve and
// rate it, replay the plan, drop loads yourself, play it in the game (?def=...), save it to levels-edit/.

import { LOADS } from "../logic/loads.ts";
import { READY } from "../logic/districts.ts";
import { botPlay, cost, difficulty, generateLevel, parseLoad, targetD } from "../logic/generator.ts";
import type { LevelDef } from "../logic/generator.ts";
import { DROP_H, REACH, Tower } from "../logic/tower.ts";
import { CraneView } from "../view/crane.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out"), json = $<HTMLTextAreaElement>("json"), canvas = $<HTMLCanvasElement>("board");
const view = new CraneView(canvas);
let def!: LevelDef;
let tower!: Tower;
let next = 0;
let phase = 0;
let replaying = false;

function restart(): void {
  tower = new Tower(def.pad, def.rock);
  next = 0;
  phase = 0;
  view.scene = { tower, loads: new Map(), hang: null, x: 0, queue: [], wind: 0, laser: null, balance: 0, district: def.district, building: def.building, slow: false, ropes: false };
  view.reset();
}

function show(d: LevelDef, note = ""): void {
  def = d;
  replaying = false;
  json.value = JSON.stringify(d, null, 1);
  $("queue").replaceChildren(
    ...d.loads.map((id, i) => {
      const b = document.createElement("button");
      b.className = "load";
      b.textContent = id;
      const change = (list: string[]) => show(edited({ loads: list, wind: list.map((_, k) => d.wind[k] ?? 0) }), "Changed: press Solve + rate.");
      b.onclick = () => change(d.loads.map((x, k) => (k !== i ? x : x[0] === "-" ? x.slice(1) : `-${x}`)));
      b.oncontextmenu = (e) => {
        e.preventDefault();
        if (d.loads.length > 1) change(d.loads.filter((_, k) => k !== i));
      };
      return b;
    }),
  );
  restart();
  out.textContent = note;
}

const edited = (more: Partial<LevelDef>): LevelDef => ({ ...def, ...more, tag: "custom", plan: [], D: 0, odd: 0 });

function read(): LevelDef | null {
  try {
    const d = { ...def, ...(JSON.parse(json.value) as Partial<LevelDef>), tag: "custom" } as LevelDef;
    const odd = d.loads.find((id) => !LOADS.some((l) => l.id === id.replace(/^-/, "")));
    if (odd) throw new Error(`no load called "${odd}"`);
    if (d.wind.length !== d.loads.length) d.wind = d.loads.map((_, k) => d.wind[k] ?? 0);
    return d;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

/** Play it exactly, from the middle and with shaky hands; the plan and D go into the JSON. */
function rate(d: LevelDef): void {
  const t0 = performance.now(), exact = botPlay(d, 0, d.seed);
  if (exact.toppled || exact.plan.length < d.loads.length) return show({ ...d, plan: [], D: 0 }, `Exact play fails after ${exact.plan.length} loads (${exact.toppled ? "topples" : "out of hats"}): ease it off.`);
  const next = { ...d, plan: exact.plan };
  const mid = botPlay(next, 0, d.seed, "middle"), rough = botPlay(next, 100, d.seed + 3), shaky = [1, 2].map((k) => botPlay(next, 45, d.seed + k));
  difficulty(next, mid, rough, shaky);
  const say = (r: typeof mid) => (cost(r) === 4 ? "topples" : `${r.hats} hats lost`);
  show(next, `Plan: ${exact.plan.join(", ")}\nExact: ${say(exact)}\nAlways the middle: ${say(mid)}\n45 ms off: ${shaky.map(say).join(", ")}\n100 ms off: ${say(rough)}\nD ${next.D} vs target ${targetD(d.n)} at level ${d.n}; ${Math.round(performance.now() - t0)} ms`);
}

function drop(x: number, vy = 0): void {
  if (tower.busy || next >= def.loads.length || tower.toppled) return;
  const load = parseLoad(def.loads[next]);
  view.scene.loads.set(next, load);
  tower.drop(next, load, x, tower.top() + (vy ? 0.3 : DROP_H), vy, vy ? x : null);
  next++;
}

canvas.addEventListener("pointerdown", () => !replaying && drop(view.scene.x));
$("load").addEventListener("click", () => {
  const n = Number($<HTMLInputElement>("n").value) || 1;
  show(generateLevel(n, { district: n % READY.length, building: n % 8 }), `Level ${n}.`);
});
$("build").addEventListener("click", () => {
  const d = read();
  if (d) show(d, "Built. Press Solve + rate.");
});
$("solve").addEventListener("click", () => {
  const d = read();
  if (d) rate(d);
});
$("replay").addEventListener("click", () => {
  if (!def.plan.length) return void (out.textContent = "Press Solve + rate first.");
  restart();
  replaying = true;
});
$("play").addEventListener("click", () => {
  if (!def.plan.length) return void (out.textContent = "Press Solve + rate first.");
  window.open(`/?def=${encodeURIComponent(btoa(JSON.stringify(def)))}`, "_blank");
});
$("save").addEventListener("click", async () => {
  const name = `levels-edit/${def.building}-${Date.now()}.json`;
  const res = await fetch(`/__save?path=${name}`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 1) }) });
  out.textContent = res.ok ? `Saved ${name}` : `Save failed: ${await res.text()}`;
});
const add = $<HTMLSelectElement>("add");
add.append(new Option("choose a load", ""));
for (const l of LOADS) add.append(new Option(l.id, l.id));
add.addEventListener("change", () => {
  if (!add.value) return;
  // New loads go in before the topper.
  const at = Math.max(0, def.loads.length - 1);
  show(edited({ loads: [...def.loads.slice(0, at), add.value, ...def.loads.slice(at)], wind: [...def.wind.slice(0, at), 0, ...def.wind.slice(at)] }), "Changed: press Solve + rate.");
  add.value = "";
});

const fit = () => {
  view.resize(canvas.clientWidth, canvas.clientHeight);
  view.setSafeArea(20, 40);
};
window.addEventListener("resize", fit);
fit();
let last = performance.now(), owed = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (owed += dt; owed >= 1 / 60; owed -= 1 / 60) {
    tower.step(tower.active >= 0 ? (def.wind[next - 1] ?? 0) : 0);
    phase += (2 * Math.PI) / def.period / 60;
  }
  if (replaying && !tower.busy) {
    if (next < def.loads.length) drop(def.plan[next], -7);
    else (replaying = false), (out.textContent = "Replayed.");
  }
  const s = view.scene;
  s.x = REACH * Math.sin(phase);
  s.hang = next < def.loads.length && !tower.busy && !replaying ? parseLoad(def.loads[next]) : null;
  s.queue = def.loads.slice(next + 1, next + 3).map(parseLoad);
  s.wind = def.wind[next] ?? 0;
  s.balance = tower.balance();
  view.render(dt);
  $("status").textContent = `load ${next}/${def.loads.length} · hats ${tower.hats} · balance ${tower.balance().toFixed(2)}${tower.toppled ? " · toppled" : ""} · D ${def.D} (target ${targetD(def.n)})`;
  requestAnimationFrame(frame);
}
show(generateLevel(60, { district: 2, building: 0 }), "Level 60.");
requestAnimationFrame(frame);
