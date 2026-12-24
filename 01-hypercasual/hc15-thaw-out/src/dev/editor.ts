// Dev-only level editor (/editor.html on the dev server): edit a level's JSON or click specials onto
// the block, solve and rate it, replay the plan, strike it yourself, play it in the game (?def=...),
// and save it to levels-edit/.

import { ITEMS, READY } from "../logic/halls.ts";
import { difficulty, generateLevel, iceOf, targetD } from "../logic/generator.ts";
import type { LevelDef } from "../logic/generator.ts";
import { greedy, solve } from "../logic/ice.ts";
import type { Ice, IceState } from "../logic/ice.ts";
import { IceView } from "../view/ice.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const canvas = $<HTMLCanvasElement>("board");
const view = new IceView(canvas);
let def!: LevelDef;
let ice!: Ice;
let undo: IceState[] = [];
let hold = -1;
let hits = 0;

function status(): void {
  $("status").textContent = `strikes ${ice.state.strikes} · hits ${hits} · ice left ${Math.round(ice.leftShare() * 100)}% · par ${def.par} · D ${def.D} (target ${targetD(def.n).toFixed(1)})`;
}

function show(d: LevelDef, note = ""): void {
  def = d;
  ice = iceOf(d);
  undo = [];
  hits = 0;
  json.value = JSON.stringify(d, null, 1);
  view.build(d, ice);
  status();
  out.textContent = note;
}

function read(): LevelDef | null {
  try {
    return { ...def, ...(JSON.parse(json.value) as Partial<LevelDef>), tag: "custom" };
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

/** Solve from the start and rate; the plan and par go into the JSON. */
function rate(d: LevelDef): void {
  const fresh = iceOf(d), t0 = performance.now();
  const plan = solve(fresh, fresh.state, 24, 14);
  const g = greedy(fresh);
  const next = { ...d, plan: plan ?? [], par: plan?.length ?? 0, greedy: g ?? 0 };
  next.D = plan ? difficulty(next) : 0;
  show(next, plan ? `Plan: ${plan.join(", ")} (par ${plan.length})\nCareless play: ${g ?? "gets stuck"}\nD ${next.D} vs target ${targetD(d.n).toFixed(1)} at level ${d.n}; ${Math.round(performance.now() - t0)} ms` : "No plan without a hit in 14 strikes: ease it off.");
}

async function strike(j: number): Promise<void> {
  if (view.busy || !ice.canStrike(j)) return;
  undo.push(ice.clone());
  const { s, r } = ice.strike(j);
  ice.state = s;
  await view.strike(j, r, s);
  if (r.hits.length) hits++;
  if (r.freed) await view.finish();
  status();
}

/** Turn a special on or off, then rebuild with the plan cleared. */
function toggle(key: "bubbles" | "frosted" | "tough", i: number): void {
  if (i < 0) return;
  const list = def[key];
  show({ ...def, tag: "custom", plan: [], par: 0, [key]: list.includes(i) ? list.filter((x) => x !== i) : [...list, i] }, "Changed: press Solve + rate.");
}

function nearestLine(x: number, y: number): number {
  let best = -1, bd = 0.15;
  ice.g.lines.forEach((l, i) => {
    if (!ice.open(i)) return;
    const a = ice.g.joints[l.a], b = ice.g.joints[l.b];
    const d = Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y);
    if (d < bd) (bd = d), (best = i);
  });
  return best;
}

const aim = (e: PointerEvent) => {
  hold = view.pick(e.clientX, e.clientY);
  view.setPreview(hold, hold >= 0 ? ice.strike(hold).r : null);
};
canvas.addEventListener("pointerdown", (e) => {
  if (view.busy) return;
  if (e.altKey) return toggle("bubbles", view.pick(e.clientX, e.clientY));
  if (e.ctrlKey) return toggle("frosted", view.pickCell(e.clientX, e.clientY));
  if (e.shiftKey) return toggle("tough", nearestLine(...view.toBlock(e.clientX, e.clientY)));
  aim(e);
});
canvas.addEventListener("pointermove", (e) => e.buttons && hold >= 0 && aim(e));
canvas.addEventListener("pointerup", () => {
  const j = hold;
  hold = -1;
  view.setPreview(-1, null);
  if (j >= 0) void strike(j);
});
$("load").addEventListener("click", () => {
  const n = Number($<HTMLInputElement>("n").value) || 1;
  show(generateLevel(n, { hall: n % READY.length, item: n % 8 }), `Level ${n}.`);
});
$("build").addEventListener("click", () => {
  const d = read();
  if (d) show(d, "Built. Press Solve + rate.");
});
$("reseed").addEventListener("click", () => {
  const d = read();
  if (d) rate({ ...d, seed: Math.floor(Math.random() * 2 ** 31), frosted: [], tough: [], bubbles: [] });
});
$("solve").addEventListener("click", () => {
  const d = read();
  if (d) rate(d);
});
$("replay").addEventListener("click", async () => {
  show(def, "Replaying…");
  for (const j of def.plan) {
    await strike(j);
    await new Promise((r) => setTimeout(r, 500));
  }
  out.textContent = "Replayed.";
});
$("undo").addEventListener("click", () => {
  const s = undo.pop();
  if (!s) return;
  ice.state = s;
  view.reset();
  status();
});
$("play").addEventListener("click", () => {
  if (!def.plan.length) return void (out.textContent = "Press Solve + rate first: the game needs a plan and par.");
  window.open(`/?def=${btoa(JSON.stringify(def))}`, "_blank");
});
$("save").addEventListener("click", async () => {
  const name = `levels-edit/${def.items[0].id}-${Date.now()}.json`;
  const res = await fetch(`/__save?path=${name}`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 1) }) });
  out.textContent = res.ok ? `Saved ${name}` : `Save failed: ${await res.text()}`;
});
for (const it of ITEMS) $("item").append(new Option(it.id, it.id));
$("item").addEventListener("change", () => {
  const d = read();
  if (d) show({ ...d, items: [{ ...d.items[0], id: $<HTMLSelectElement>("item").value }, ...d.items.slice(1)] });
});

const fit = () => {
  view.resize(canvas.clientWidth, canvas.clientHeight);
  view.setSafeArea(40, 20);
};
window.addEventListener("resize", fit);
fit();
let last = performance.now();
function frame(now: number): void {
  view.render(Math.min(0.05, (now - last) / 1000));
  last = now;
  requestAnimationFrame(frame);
}
show(generateLevel(60, { hall: 0, item: 2 }), "Level 60.");
requestAnimationFrame(frame);
