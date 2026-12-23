// Dev-only level editor (/editor.html on the dev server): edit a level spec (design, knob, cup, milk,
// variation, slack, rim, drift, or a hand-written pour script), build its card, check it with shaky
// replays (and rate it), replay the card's pour, pour into it yourself, play it in the game (?def=...),
// and save the spec to levels-edit/.

import type { CupId, LevelDef, MilkId } from "../logic/level.ts";
import { CUPS } from "../logic/level.ts";
import type { DesignId } from "../logic/designs.ts";
import { DESIGNS } from "../logic/designs.ts";
import type { Script } from "../logic/pour.ts";
import { PourSim, strokeAt } from "../logic/pour.ts";
import { DT } from "../logic/foam.ts";
import { CHECK_MATCH, CHECK_WORST, buildLevel, check, fair, generateLevel, targetD, tutorialLevel } from "../logic/generator.ts";
import { scoreCup } from "../logic/score.ts";
import { LatteView } from "../view/latte.ts";
import { drawLatte } from "../view/draw.ts";
import { CAFES } from "../logic/cafes.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";

interface Spec {
  n: number;
  design: DesignId;
  knob: number;
  cup: CupId;
  milk: MilkId;
  scale: number;
  dx: number;
  dy: number;
  angle: number;
  slack: number;
  rim: number;
  drift: number;
  cafe: number;
  regular: number;
  script?: Script;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const canvas = $<HTMLCanvasElement>("board");
const view = new LatteView(canvas);
view.setSafeArea(40, 20);
let def: LevelDef | null = null;
let sim: PourSim | null = null;
let aim: { x: number; y: number } | null = null;
let replay: { t: number } | null = null;

function applyLook(): void {
  const c = def ? CAFES[def.cafe] : CAFES[0];
  view.applyStyle({
    counter: [c.counter[0], c.counter[1], c.surface],
    cup: cosmetic(DEFAULT_EQUIPPED.cup).cup!,
    jug: cosmetic(DEFAULT_EQUIPPED.jug).jug!,
    light: cosmetic(DEFAULT_EQUIPPED.light).light!,
  });
}

function fit(): void {
  view.resize(canvas.clientWidth, canvas.clientHeight);
}

function read(): Spec | null {
  try {
    const s = JSON.parse(json.value) as Partial<Spec>;
    return { n: 60, design: "heart", knob: 1, cup: "cup", milk: "plain", scale: 1, dx: 0, dy: 0, angle: 0, slack: 0.6, rim: 0.06, drift: 0, cafe: 0, regular: 0, ...s } as Spec;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function specOf(d: LevelDef): Spec {
  return { n: d.n, design: d.design, knob: d.knob, cup: d.cup, milk: d.milk, scale: 1, dx: 0, dy: 0, angle: 0, slack: Math.round((d.capacity / Math.max(0.1, d.script.reduce((a, k) => a + (k.kind === "pour" ? k.dur : 0), 0)) - 1) * 100) / 100, rim: d.rim, drift: d.drift, cafe: d.cafe, regular: d.regular, script: d.script };
}

function newCup(): void {
  if (!def) return;
  sim = new PourSim({ r: def.r, rim: def.rim, capacity: def.capacity, drift: def.drift, seed: 11 });
  view.build(def, sim);
  replay = null;
  fit();
}

function drawCard(): void {
  const c = $<HTMLCanvasElement>("card");
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);
  if (def) drawLatte(g, def, c.width / 2, c.height / 2, c.width * 0.42);
}

function status(): void {
  if (!def || !sim) return;
  const m = scoreCup(sim.foam, def.target, { spills: sim.spills });
  $("status").textContent = `${def.design} k${def.knob} · ${def.cup} · ${def.milk} · cap ${def.capacity}s · D ${def.D} (target ${targetD(def.n).toFixed(1)}) · fill ${Math.round(sim.fill * 100)}% · spills ${sim.spills} · match ${m}%`;
}

function show(d: LevelDef, note = ""): void {
  def = d;
  applyLook();
  newCup();
  drawCard();
  status();
  out.textContent = note;
}

function build(): void {
  const s = read();
  if (!s) return;
  try {
    const d = buildLevel(s.n, "custom", { design: s.design, knob: s.knob, cup: s.cup, milk: s.milk }, { scale: s.scale, dx: s.dx, dy: s.dy, angle: s.angle, slack: s.slack, rim: s.rim, drift: s.drift }, s.cafe, s.regular, 1234, s.script);
    show(d, `Built: ${d.design}, ${d.script.length} strokes, capacity ${d.capacity}s, D ${d.D}.`);
  } catch (err) {
    out.textContent = `Can't build: ${String(err)}`;
  }
}

function loadLevel(n: number): void {
  const d = tutorialLevel(n) ?? generateLevel(n, { cafe: Math.floor(n / 10) % 6, regular: n % 8 }).def;
  json.value = JSON.stringify(specOf(d), null, 1);
  show(d, `Level ${n}${tutorialLevel(n) ? " (tutorial)" : ""}.`);
}

// ---------------------------------------------------------------- input

canvas.addEventListener("pointerdown", (e) => {
  if (!sim) return;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // fine
  }
  aim = view.clientToCup(e.clientX, e.clientY);
});
canvas.addEventListener("pointermove", (e) => {
  if (aim) aim = view.clientToCup(e.clientX, e.clientY);
});
const up = () => {
  aim = null;
  status();
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);

$("build").addEventListener("click", build);
$("load").addEventListener("click", () => loadLevel(Number($<HTMLInputElement>("n").value) || 1));
$("design").addEventListener("change", () => {
  const s = read();
  if (!s) return;
  const id = $<HTMLSelectElement>("design").value as DesignId;
  const info = DESIGNS.find((d) => d.id === id)!;
  delete s.script;
  s.design = id;
  s.knob = Math.round((info.knob[0] + info.knob[1]) / 2);
  if (info.wide) s.cup = "bowl";
  json.value = JSON.stringify(s, null, 1);
  build();
});
$("check").addEventListener("click", () => {
  if (!def) return;
  const t0 = performance.now();
  const res = check(def.script, def, def.target, 77, 4);
  out.textContent = `Shaky replays ×4: mean ${res.mean}%, worst ${res.worst}% (fair: mean ≥ ${CHECK_MATCH}, worst ≥ ${CHECK_WORST}), spills ${res.spills} → ${fair(res) ? "FAIR" : "TOO HARD (simplify, add slack or narrow the rim)"}\nD ${def.D} vs target ${targetD(def.n).toFixed(1)} at level ${def.n} · ${(performance.now() - t0).toFixed(0)} ms`;
});
$("replay").addEventListener("click", () => {
  newCup();
  replay = { t: 0 };
});
$("clear").addEventListener("click", () => {
  newCup();
  status();
});
$("play").addEventListener("click", () => {
  if (!def) return;
  window.open(`/?def=${btoa(JSON.stringify(def))}`, "_blank");
});
$("save").addEventListener("click", async () => {
  const s = read();
  if (!s) return;
  const name = `levels-edit/${s.design}-${Date.now()}.json`;
  const res = await fetch(`/__save?path=${name}`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(s, null, 1) }) });
  out.textContent = res.ok ? `Saved ${name}` : `Save failed: ${await res.text()}`;
});

for (const d of DESIGNS) {
  const o = document.createElement("option");
  o.value = d.id;
  o.textContent = `${d.icon} ${d.id}`;
  $("design").append(o);
}
void CUPS;

// ---------------------------------------------------------------- frame

let last = performance.now();
let statusAt = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (sim && def) {
    if (replay) {
      // Play the card's script in real time (each stroke a press, like the game's checks).
      replay.t += dt;
      let t = replay.t, input: { x: number; y: number } | null = null, etch = false, jug = 0;
      for (const k of def.script) {
        if (t <= k.dur) {
          if (k.kind !== "lift") {
            const [x, y] = strokeAt(k, t);
            input = { x: x * def.r, y: y * def.r };
            etch = k.kind === "etch";
            jug = k.jug ?? 0;
          }
          break;
        }
        t -= k.dur;
      }
      if (replay.t > def.script.reduce((a, k) => a + k.dur, 0) + 0.3) replay = null;
      sim.update(dt, { aim: input, etch, jug, flow: 1 });
      view.setJug(input, !!input && !etch, 0, etch, jug);
    } else {
      sim.update(dt, { aim, etch: false, jug: 0, flow: 1 });
      view.setJug(aim, !!aim, sim.wobble, false, 0);
    }
    view.stir(2);
    if (now - statusAt > 300) {
      statusAt = now;
      status();
    }
  }
  view.render(dt);
  requestAnimationFrame(frame);
}
window.addEventListener("resize", fit);
loadLevel(60);
void DT;
requestAnimationFrame(frame);
