// Dev-only level editor (/editor.html on the dev server): edit a board as JSON, see it drawn by the
// real board view, step through the stored plan, check and rate it with the rules and the solver,
// play it in the game (?def=...), and save it to levels-edit/ through the dev server.

import type { Board, GameEvent, LevelDef } from "../logic/rules.ts";
import { applyMove, isOutOfMoves, isWon, isLegal, legalMoves, moveHook, movePt, newBoard, tangles } from "../logic/rules.ts";
import { greedyFails, solve, trapRate } from "../logic/solver.ts";
import { generateLevel } from "../logic/generator.ts";
import { BoardView } from "../view/board.ts";
import { getLevel } from "../game/levels.ts";
import { COLORS } from "../data/colors.ts";
import { PLACES } from "../data/places.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const view = new BoardView($<HTMLCanvasElement>("board"));
view.applyStyle(PLACES[0]);
view.setSafeArea(40, 20);
let board: Board | null = null;
let stepAt = 0;
let busy = false;

function fit(): void {
  const c = $<HTMLCanvasElement>("board");
  view.resize(c.clientWidth, c.clientHeight);
}

function pretty(def: LevelDef): string {
  const { hooks, strings, ...rest } = def;
  const head = Object.entries(rest)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`);
  return `{\n${head.join(",\n")},\n  "hooks": [\n${hooks.map((h) => `    ${JSON.stringify(h)}`).join(",\n")}\n  ],\n  "strings": [\n${strings.map((s) => `    ${JSON.stringify(s)}`).join(",\n")}\n  ]\n}`;
}

function read(): LevelDef | null {
  try {
    const def = JSON.parse(json.value) as LevelDef;
    def.sol ??= [];
    def.n ??= 0;
    def.tag ??= "custom";
    def.d ??= 0;
    def.moves ??= def.sol.length + 2;
    return def;
  } catch (err) {
    out.textContent = `JSON error: ${String(err)}`;
    return null;
  }
}

function status(): void {
  if (!board) return;
  $("status").textContent = `step ${stepAt}/${board.def.sol.length} · moves ${board.moves} · ${board.lit.filter((l) => !l).length} strings${isWon(board) ? " · ALL LIT" : isOutOfMoves(board) ? " · OUT OF MOVES" : ""}`;
}

function show(def: LevelDef): void {
  try {
    board = newBoard(def);
    stepAt = 0;
    view.build(board);
    view.showSparks(tangles(board, true).points);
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
  const N = def.w * def.h;
  if (!(def.w >= 2 && def.w <= 10 && def.h >= 2 && def.h <= 9)) errs.push("w must be 2–10 and h 2–9 (points are below 100)");
  const holes = new Set(def.holes);
  for (const p of def.holes) if (p < 0 || p >= N) errs.push(`hole ${p} is off the board`);
  for (const p of def.posts ?? []) {
    if (p < 0 || p >= N) errs.push(`lamp post ${p} is off the board`);
    if (holes.has(p)) errs.push(`lamp post ${p} is on a hole`);
  }
  const used = new Map<number, number>();
  def.hooks.forEach((h, k) => {
    if (!holes.has(h.at)) errs.push(`hook ${k}: point ${h.at} has no hole`);
    if (used.has(h.at)) errs.push(`hook ${k}: point ${h.at} is also hook ${used.get(h.at)}`);
    used.set(h.at, k);
    if (h.lock !== undefined && !(h.lock >= 0 && h.lock < COLORS.length)) errs.push(`hook ${k}: padlock colour ${h.lock} is not a colour`);
    if (!def.strings.some((s) => s.k.includes(k))) errs.push(`hook ${k} holds no string`);
  });
  def.strings.forEach((s, i) => {
    if (!(s.c >= 0 && s.c < COLORS.length)) errs.push(`string ${i}: colour ${s.c} is not a colour`);
    if (s.k.length < 2 || s.k.length > 3) errs.push(`string ${i}: needs 2 hooks (or 3 for a garland)`);
    for (const k of s.k) if (!(k >= 0 && k < def.hooks.length)) errs.push(`string ${i}: hook ${k} doesn't exist`);
    if (new Set(s.k).size !== s.k.length) errs.push(`string ${i}: uses a hook twice`);
  });
  def.hooks.forEach((_, k) => {
    if (def.strings.filter((s) => s.k.includes(k)).length > 2) errs.push(`hook ${k}: a hook holds at most two strings`);
  });
  if (def.moves < 1) errs.push("moves must be at least 1");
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
  load(def, `Level ${n}: ${def.tag}, ${def.w}×${def.h}, ${def.strings.length} strings, ${def.holes.length} holes, ${def.moves} moves, D ${def.d}`);
});

$("gen").addEventListener("click", () => {
  const n = Number($<HTMLInputElement>("n").value);
  const g = generateLevel(n);
  const m = g.metrics;
  load(g.def, `Generated level ${n}: ${m.strings} strings, ${m.holes} holes (${m.empty} empty), par ${m.par}, ${g.def.moves} moves, traps ${(m.traps * 100).toFixed(0)}%, D ${g.def.d}`);
});

$("step").addEventListener("click", async () => {
  if (!board || busy || stepAt >= board.def.sol.length) return;
  const m = board.def.sol[stepAt];
  stepAt++;
  if (!isLegal(board, m)) {
    out.textContent = `Stored step ${stepAt}: hook ${moveHook(m)} can't move to point ${movePt(m)} here.`;
    status();
    return;
  }
  const events: GameEvent[] = [];
  applyMove(board, m, events);
  busy = true;
  await view.play(events, board);
  busy = false;
  view.showSparks(tangles(board, true).points);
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
  const start = newBoard(def);
  const b = newBoard(def);
  let planOk = def.sol.length > 0;
  for (const m of def.sol) {
    if (!applyMove(b, m)) {
      planOk = false;
      break;
    }
  }
  planOk &&= isWon(b);
  const t0 = performance.now();
  const res = solve(newBoard(def), { width: 60, maxNodes: 200000 });
  const traps = trapRate(newBoard(def));
  const greedy = greedyFails(newBoard(def));
  const ms = Math.round(performance.now() - t0);
  const tg = tangles(start);
  const twists = [
    def.strings.some((s) => s.k.length === 3) ? "garlands" : "",
    def.hooks.some((h) => h.nail) ? "nails" : "",
    def.posts?.length ? "lamp posts" : "",
    def.hooks.some((_, k) => def.strings.filter((s) => s.k.includes(k)).length > 1) ? "shared hooks" : "",
    def.hooks.some((h) => h.lock !== undefined) ? "padlocks" : "",
  ].filter(Boolean);
  out.textContent = [
    `${def.w}×${def.h} · ${def.strings.length} strings · ${def.hooks.length} hooks · ${def.holes.length} holes (${def.holes.length - def.hooks.length} empty) · ${def.moves} moves`,
    start.lit.some(Boolean) ? `note: ${start.lit.filter(Boolean).length} string(s) are clear at the start and light at once` : "every string starts tangled ✓",
    tg.touches ? `note: ${tg.touches} touching or overlapping contact(s) (harder to read than clean crossings)` : "clean crossings only ✓",
    `stored plan: ${planOk ? `lights every string in ${def.sol.length} moves ✓` : def.sol.length ? "does NOT work within the limit" : "none"}`,
    `solver: ${res.plan ? `found a plan in ${res.plan.length} moves` : "no plan found within the moves"} (${res.nodes} nodes, ${ms} ms)`,
    `first moves: ${legalMoves(start).length} · traps ${(traps * 100).toFixed(0)}% · greedy player ${greedy ? "runs out" : "finishes"}`,
    `twists: ${twists.join(", ") || "none"}`,
    res.plan && !planOk ? `\nTip: the solver's plan is ${JSON.stringify(res.plan)}. Paste it into "sol".` : "",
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
  const name = prompt("File name (without .json)", "board") ?? "";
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
