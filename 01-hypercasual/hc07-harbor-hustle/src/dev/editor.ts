// Dev-only level editor (/editor.html on the dev server): edit a harbour as JSON, see it drawn by the
// real harbour view, step through the stored cast-off plan, check and rate it with the rules and the
// solver, play it in the game (?def=...), and save it to levels-edit/ through the dev server.

import type { Board, GameEvent, LevelDef } from "../logic/rules.ts";
import { applyMove, castGroup, isJammed, isWon, legalMoves, newBoard } from "../logic/rules.ts";
import { greedyJams, solve, trapRate } from "../logic/solver.ts";
import { generateLevel } from "../logic/generator.ts";
import { HarborView } from "../view/harbor.ts";
import { getLevel } from "../game/levels.ts";
import { COLORS } from "../data/colors.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const view = new HarborView($<HTMLCanvasElement>("board"));
view.setSafeArea(40, 20);
let board: Board | null = null;
let stepAt = 0;
let busy = false;

function fit(): void {
  const c = $<HTMLCanvasElement>("board");
  view.resize(c.clientWidth, c.clientHeight);
}

function pretty(def: LevelDef): string {
  const { piers, queue, ...rest } = def;
  const head = Object.entries(rest).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`);
  const p = piers.map((pr) => `    ${JSON.stringify(pr)}`).join(",\n");
  return `{\n${head.join(",\n")},\n  "piers": [\n${p}\n  ],\n  "queue": ${JSON.stringify(queue)}\n}`;
}

function read(): LevelDef | null {
  try {
    const def = JSON.parse(json.value) as LevelDef;
    def.sol ??= [];
    def.n ??= 0;
    def.tag ??= "custom";
    def.d ??= 0;
    return def;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function status(): void {
  if (!board) return;
  const ferries = board.piers.reduce((a, p) => a + p.length, 0) + board.berth.filter(Boolean).length;
  $("status").textContent = `step ${stepAt}/${board.def.sol.length} · ${ferries} ferries · ${board.queue.length - board.qpos} passengers${isWon(board) ? " · CLEAR" : isJammed(board) ? " · JAMMED" : ""}`;
}

function show(def: LevelDef): void {
  try {
    board = newBoard(def);
    stepAt = 0;
    view.build(board);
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
  if (!Array.isArray(def.piers) || !def.piers.length) errs.push("no piers");
  if (!(def.berths >= 1 && def.berths <= 6)) errs.push("berths should be 1–6");
  if (!(def.colors >= 1 && def.colors <= COLORS.length)) errs.push(`colors should be 1–${COLORS.length}`);
  const seats = new Array(COLORS.length).fill(0);
  const wanted = new Array(COLORS.length).fill(0);
  const tugs = new Map<number, number[]>();
  let id = 0;
  def.piers.forEach((pr, p) => {
    if (!pr.f?.length) errs.push(`pier ${p}: no ferries`);
    pr.f.forEach((f, k) => {
      if (!(f.c >= 0 && f.c < def.colors)) errs.push(`pier ${p} ferry ${k}: colour ${f.c} is outside 0–${def.colors - 1}`);
      if (f.size !== 3 && f.size !== 6) errs.push(`pier ${p} ferry ${k}: size must be 3 or 6`);
      if (f.chain !== undefined && !(f.chain >= 0 && f.chain < def.colors)) errs.push(`pier ${p} ferry ${k}: padlock colour ${f.chain} is outside the level's colours`);
      if (f.tug !== undefined) tugs.set(f.tug, [...(tugs.get(f.tug) ?? []), p * 1000 + k]);
      seats[f.c] += f.size;
      id++;
    });
  });
  for (const [t, at] of tugs) {
    if (at.length !== 2) errs.push(`tug ${t}: needs exactly two ferries (has ${at.length})`);
    else if (Math.floor(at[0] / 1000) !== Math.floor(at[1] / 1000) || Math.abs(at[0] - at[1]) !== 1) errs.push(`tug ${t}: the two ferries must be neighbours on one pier`);
  }
  for (const x of def.queue ?? []) {
    if (!(x.c >= 0 && x.c < def.colors)) errs.push(`passenger colour ${x.c} is outside 0–${def.colors - 1}`);
    else wanted[x.c] += x.fam ? 2 : 1;
  }
  for (let c = 0; c < def.colors; c++) {
    if (seats[c] !== wanted[c]) errs.push(`${COLORS[c].id}: ${seats[c]} seats but ${wanted[c]} passengers`);
  }
  if (id === 0) errs.push("no ferries");
  return errs;
}

let timer: ReturnType<typeof setTimeout> | null = null;
json.addEventListener("input", () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const def = read();
    if (def) show(def);
  }, 300);
});

$("load").addEventListener("click", async () => {
  const n = Number($<HTMLInputElement>("n").value);
  const def = await getLevel(n);
  const ferries = def.piers.reduce((a, p) => a + p.f.length, 0);
  load(def, `Level ${n}: ${def.tag}, ${def.piers.length} piers, ${ferries} ferries, ${def.berths} berths, ${def.queue.length} passengers, D ${def.d}`);
});

$("gen").addEventListener("click", () => {
  const n = Number($<HTMLInputElement>("n").value);
  const g = generateLevel(n);
  const m = g.metrics;
  load(g.def, `Generated level ${n}: ${m.ferries} ferries, ${m.colors} colours, ${m.berths} berths, depth ${m.depth}, traps ${(m.traps * 100).toFixed(0)}%, greedy ${m.greedyJams ? "jams" : "clears"}, D ${g.def.d}`);
});

$("step").addEventListener("click", async () => {
  if (!board || busy || stepAt >= board.def.sol.length) return;
  const m = board.def.sol[stepAt];
  stepAt++;
  if (!castGroup(board, Math.floor(m / 2), m % 2).length) {
    out.textContent = `Stored step ${stepAt}: pier ${Math.floor(m / 2)}${m % 2 ? " (back end)" : ""} can't cast off here.`;
    status();
    return;
  }
  const events: GameEvent[] = [];
  applyMove(board, m, events);
  busy = true;
  await view.play(events, board);
  busy = false;
  status();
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
  const b = newBoard(def);
  let planOk = def.sol.length > 0;
  for (const m of def.sol) {
    if (!castGroup(b, Math.floor(m / 2), m % 2).length) {
      planOk = false;
      break;
    }
    applyMove(b, m);
  }
  planOk &&= isWon(b);
  const t0 = performance.now();
  const res = solve(newBoard(def), { maxNodes: 80000 });
  const traps = trapRate(newBoard(def));
  const greedy = greedyJams(newBoard(def));
  const ms = Math.round(performance.now() - t0);
  const ferries = def.piers.flatMap((p) => p.f);
  const twists = [
    ferries.some((f) => f.mys) ? "mystery" : "",
    ferries.some((f) => f.chain !== undefined) ? "chains" : "",
    ferries.some((f) => f.tug !== undefined) ? "tug pairs" : "",
    def.piers.some((p) => p.both) ? "double piers" : "",
    def.queue.some((x) => x.fam) ? "families" : "",
  ].filter(Boolean);
  out.textContent = [
    `${def.piers.length} piers · ${ferries.length} ferries (${ferries.filter((f) => f.size === 6).length} big) · ${def.colors} colours · ${def.berths} berths · ${def.queue.length} passengers`,
    `stored plan: ${planOk ? "clears the harbour ✓" : def.sol.length ? "does NOT work" : "none"}`,
    `solver: ${res.plan ? `found a plan (${res.plan.length} casts)` : res.exhausted ? "gave up (too big)" : "no plan — this harbour always jams"} (${res.nodes} nodes, ${ms} ms)`,
    `first moves: ${legalMoves(newBoard(def)).length} · traps ${(traps * 100).toFixed(0)}% · greedy player ${greedy ? "jams" : "clears it"}`,
    `twists: ${twists.join(", ") || "none"}`,
    res.plan && !planOk ? `\nTip: the solver's plan is ${JSON.stringify(res.plan)} — paste it into "sol".` : "",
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
  const name = prompt("File name (without .json)", "harbour") ?? "";
  if (!/^[\w-]+$/.test(name)) return;
  const def = read();
  if (!def) return;
  const res = await fetch(`/__save?path=levels-edit/${name}.json`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 1) }) });
  out.textContent = await res.text();
});

window.addEventListener("resize", fit);
const loop = () => {
  view.render(1 / 60);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
void getLevel(45).then((d) => load(d, "Level 45 loaded. Edit the JSON, or load another level."));
