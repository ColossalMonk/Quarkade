// Dev-only level editor (/editor.html on the dev server): edit a run as JSON, see it drawn by the
// real run view, make it fair and rate it (the generator's own check writes the tap plan), watch the
// plan play in real time, play it in the game (?def=...), and save it to levels-edit/.

import type { LevelDef, Run, SimEvent } from "../logic/sim.ts";
import { CLEAR, STEP, isDone, newRun, outs, rolling, step, tap } from "../logic/sim.ts";
import { fitLevel, generateLevel } from "../logic/generator.ts";
import { RunView } from "../view/run.ts";
import { getLevel } from "../game/levels.ts";
import { COLORS } from "../data/colors.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const view = new RunView($<HTMLCanvasElement>("board"));
view.setSafeArea(40, 20);
let run: Run | null = null;
let playing = false;
let planAt = 0;

function fit(): void {
  const c = $<HTMLCanvasElement>("board");
  view.resize(c.clientWidth, c.clientHeight);
}

function pretty(def: LevelDef): string {
  const { nodes, edges, marbles, plan, ...rest } = def;
  const head = Object.entries(rest).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`);
  const list = (name: string, items: unknown[]) => `  "${name}": [\n${items.map((x) => `    ${JSON.stringify(x)}`).join(",\n")}\n  ]`;
  return `{\n${head.join(",\n")},\n${list("nodes", nodes)},\n${list("edges", edges)},\n${list("marbles", marbles)},\n  "plan": ${JSON.stringify(plan)}\n}`;
}

function read(): LevelDef | null {
  try {
    const def = JSON.parse(json.value) as LevelDef;
    def.plan ??= [];
    def.n ??= 0;
    def.tag ??= "custom";
    def.d ??= 0;
    def.window ??= 1.5;
    return def;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function status(): void {
  if (!run) return;
  $("status").textContent = `t ${run.t.toFixed(1)}s · right ${run.right} · wrong ${run.wrong} · rolling ${rolling(run)}${isDone(run) ? " · DONE" : ""}`;
}

function show(def: LevelDef): void {
  try {
    run = newRun(def);
    playing = false;
    planAt = 0;
    view.build(run);
    fit();
    status();
  } catch (err) {
    out.textContent = `Can't draw: ${String(err)}`;
  }
}

function load(def: LevelDef, note = ""): void {
  json.value = pretty(def);
  show(def);
  out.textContent = note;
}

function validate(def: LevelDef): string[] {
  const errs: string[] = [];
  const N = def.nodes.length;
  def.edges.forEach((e, i) => {
    if (!(e.a >= 0 && e.a < N && e.b >= 0 && e.b < N)) errs.push(`edge ${i}: node out of range`);
    if (e.paint !== undefined && !(e.paint >= 0 && e.paint < 8)) errs.push(`edge ${i}: paint ${e.paint} is not a colour`);
  });
  if (errs.length) return errs;
  const outsOf = outs(def);
  def.nodes.forEach((nd, i) => {
    const n = outsOf[i].length;
    if (nd.k === "cup") {
      if (n) errs.push(`node ${i}: a cup has no way out`);
      if (!(nd.c !== undefined && nd.c >= 0 && nd.c < 8)) errs.push(`node ${i}: a cup needs a colour 0-7`);
    } else if (nd.k === "switch") {
      if (n < 2 || n > 3) errs.push(`node ${i}: a switch needs 2 or 3 ways out (has ${n})`);
      if (nd.s !== undefined && !(nd.s >= 0 && nd.s < n)) errs.push(`node ${i}: starting way ${nd.s} doesn't exist`);
    } else if (n !== 1) errs.push(`node ${i}: a ${nd.k} needs exactly one way out (has ${n})`);
  });
  def.marbles.forEach((m, i) => {
    if (!(m.c >= 0 && m.c <= CLEAR)) errs.push(`marble ${i}: colour ${m.c} is not a colour`);
    if (def.nodes[m.h]?.k !== "hopper") errs.push(`marble ${i}: node ${m.h} is not a hopper`);
  });
  if (!(def.speed > 0.3 && def.speed < 6)) errs.push("speed should be between 0.3 and 6");
  return errs;
}

let timer: ReturnType<typeof setTimeout> | null = null;
json.addEventListener("input", () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const def = read();
    if (def && !validate(def).length) show(def);
  }, 300);
});

$("load").addEventListener("click", async () => {
  const n = Number($<HTMLInputElement>("n").value);
  const def = await getLevel(n);
  load(def, `Level ${n}: ${def.tag}, ${def.nodes.filter((x) => x.k === "switch").length} switches, ${def.nodes.filter((x) => x.k === "cup").length} cups, ${def.marbles.length} marbles, speed ${def.speed}, window ${def.window}s, D ${def.d}`);
});

$("gen").addEventListener("click", () => {
  const n = Number($<HTMLInputElement>("n").value);
  const g = generateLevel(n);
  const m = g.metrics;
  load(g.def, `Generated level ${n}: ${m.cups} cups, ${m.marbles} marbles every ${m.interval}s, speed ${m.speed}, window ${g.def.window}s (tightest ${m.tightest}s), up to ${m.onTrack} rolling, ${g.def.plan.length} taps, D ${g.def.d}`);
});

$("step").addEventListener("click", () => {
  const def = read();
  if (!def) return;
  show(def);
  playing = true;
});

$("reset").addEventListener("click", () => {
  const def = read();
  if (def) show(def);
});

$("check").addEventListener("click", () => {
  const def = read();
  if (!def) return;
  const errs = validate(def);
  if (errs.length) return void (out.textContent = "Problems:\n" + errs.join("\n"));
  const before = def.marbles.map((m) => m.t);
  const res = fitLevel(def);
  if (!res) return void (out.textContent = "Can't be made fair: some marble has no way to a cup of its colour (clear marbles need a paint gate on the way).");
  const moved = def.marbles.filter((m, i) => m.t !== before[i]).length;
  json.value = pretty(def);
  show(def);
  const colours = [...new Set(def.marbles.map((m) => m.c))].map((c) => COLORS[c].id);
  out.textContent = [
    `${def.nodes.filter((x) => x.k === "switch").length} switches · ${def.nodes.filter((x) => x.k === "cup").length} cups · ${def.marbles.length} marbles (${colours.join(", ")}) · speed ${def.speed}`,
    `fair at a ${def.window}s window ✓ (tightest gap ${res.tightest.toFixed(2)}s)${moved ? ` · ${moved} drop(s) pushed back to make it fair` : ""}`,
    `tap plan: ${def.plan.length} taps, replayed with the simulation: every marble right ✓`,
    `up to ${res.onTrack} marbles rolling at once · the run lasts ${Math.round(def.marbles[def.marbles.length - 1].t)}s`,
  ].join("\n");
});

$("play").addEventListener("click", () => {
  const def = read();
  if (!def) return;
  const errs = validate(def);
  if (errs.length) return void (out.textContent = "Problems:\n" + errs.join("\n"));
  window.open(`/?def=${encodeURIComponent(btoa(JSON.stringify(def)))}`, "_blank");
});

$("save").addEventListener("click", async () => {
  const name = prompt("File name (without .json)", "run") ?? "";
  if (!/^[\w-]+$/.test(name)) return;
  const def = read();
  if (!def) return;
  const res = await fetch(`/__save?path=levels-edit/${name}.json`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 1) }) });
  out.textContent = await res.text();
});

window.addEventListener("resize", fit);
let last = performance.now();
let acc = 0;
const loop = (now: number) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (run && playing && !isDone(run)) {
    acc += dt;
    const ev: SimEvent[] = [];
    while (acc >= STEP) {
      acc -= STEP;
      while (planAt < run.def.plan.length && run.def.plan[planAt][0] <= run.t) tap(run, run.def.plan[planAt++][1], ev);
      step(run, ev);
    }
    for (const e of ev) view.onEvent(run, e);
    status();
  }
  view.render(dt, run);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
void getLevel(45).then((d) => load(d, "Level 45 loaded. Edit the JSON, or load another level."));
