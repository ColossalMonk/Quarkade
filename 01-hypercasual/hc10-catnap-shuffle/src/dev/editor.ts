// Dev-only level editor (/editor.html on the dev server): edit a room as JSON or paint furniture and
// cushions by clicking, see it drawn by the real room view, solve and rate it (the sleep-aware solver
// writes par and the solution), watch the solution play, play it in the game (?def=...), and save it
// to levels-edit/.

import type { Board, LevelDef } from "../logic/rules.ts";
import { catCells, isWon, newBoard, settle, slide } from "../logic/rules.ts";
import { solve, trapRate, twiceMoved } from "../logic/solver.ts";
import { difficultyScore, generateLevel, type Metrics } from "../logic/generator.ts";
import { RoomView } from "../view/room.ts";
import { getLevel } from "../game/levels.ts";
import { BREEDS } from "../data/breeds.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const out = $("out");
const json = $<HTMLTextAreaElement>("json");
const canvas = $<HTMLCanvasElement>("board");
const view = new RoomView(canvas);
view.setSafeArea(40, 20);
view.applyStyle(cosmetic(DEFAULT_EQUIPPED.theme).theme!);
let board: Board | null = null;
let playing = false;
let tool: "furniture" | "cushion" | "erase" = "furniture";

function fit(): void {
  view.resize(canvas.clientWidth, canvas.clientHeight);
}

function pretty(def: LevelDef): string {
  const { cats, mice, sol, ...rest } = def;
  const head = Object.entries(rest).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`);
  const list = (name: string, items: unknown[]) => `  "${name}": [\n${items.map((x) => `    ${JSON.stringify(x)}`).join(",\n")}\n  ]`;
  return `{\n${head.join(",\n")},\n${list("cats", cats)},\n${list("mice", mice)},\n  "sol": ${JSON.stringify(sol)}\n}`;
}

function read(): LevelDef | null {
  try {
    const def = JSON.parse(json.value) as LevelDef;
    def.furniture ??= [];
    def.mice ??= [];
    def.sol ??= [];
    def.par ??= def.sol.length;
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
  const left = board.out.filter((o) => !o).length;
  $("status").textContent = `${board.def.w}×${board.def.h} · ${board.def.cats.length} cats · slides ${board.moves} · par ${board.def.par}${left ? ` · ${left} mouse${left > 1 ? "s" : ""} waiting` : " · ALL HOME"}${board.woke >= 0 ? ` · cat ${board.woke} WOKE` : ""}`;
}

function show(def: LevelDef): void {
  try {
    board = newBoard(def);
    settle(board);
    playing = false;
    view.setBreeds(def.cats.map((c) => BREEDS[((c.b % BREEDS.length) + BREEDS.length) % BREEDS.length]));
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
  const { w, h } = def;
  if (!(w >= 3 && w <= 9 && h >= 3 && h <= 10)) return ["w should be 3-9 and h 3-10"];
  const N = w * h;
  const taken = new Map<number, string>();
  const claim = (cell: number, what: string) => {
    if (!(cell >= 0 && cell < N)) return void errs.push(`${what}: tile ${cell} is outside the room`);
    const had = taken.get(cell);
    if (had) errs.push(`${what} overlaps ${had} on tile ${cell}`);
    else taken.set(cell, what);
  };
  def.furniture.forEach((f) => claim(f, "furniture"));
  def.mice.forEach((m, i) => {
    claim(m.cell, `mouse ${i}`);
    if (!(m.dir >= 0 && m.dir <= 3)) errs.push(`mouse ${i}: dir should be 0-3`);
  });
  def.cats.forEach((cat, c) => {
    if (!(cat.len >= 1 && cat.len <= 4)) errs.push(`cat ${c}: len should be 1-4`);
    if (cat.axis !== 0 && cat.axis !== 1) errs.push(`cat ${c}: axis should be 0 or 1`);
    const wide = cat.wide ? 2 : 1;
    const [cw, ch] = cat.axis === 0 ? [cat.len, wide] : [wide, cat.len];
    if (cat.x < 0 || cat.y < 0 || cat.x + cw > w || cat.y + ch > h) return void errs.push(`cat ${c}: sticks out of the room`);
    for (const cell of catCells(def, c, cat.x, cat.y)) claim(cell, `cat ${c}`);
  });
  for (const cell of def.cushions ?? []) if (!(cell >= 0 && cell < N)) errs.push(`cushion: tile ${cell} is outside the room`);
  const v = def.vacuum;
  if (v) {
    if (v.track.length < 2) errs.push("vacuum: the track needs at least 2 tiles");
    if (!(v.at >= 0 && v.at < v.track.length)) errs.push("vacuum: at is not on the track");
    for (const cell of v.track) if (def.furniture.includes(cell)) errs.push(`vacuum: track runs into furniture on tile ${cell}`);
  }
  if (!def.mice.length) errs.push("a room needs at least one mouse");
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

for (const btn of document.querySelectorAll<HTMLButtonElement>("button.tool")) {
  btn.addEventListener("click", () => {
    tool = btn.dataset.tool as typeof tool;
    for (const b of document.querySelectorAll("button.tool")) b.classList.toggle("on", b === btn);
  });
}

// Paint: click a tile to toggle furniture or a cushion (or erase both).
canvas.addEventListener("pointerdown", (e) => {
  const def = read();
  if (!def) return;
  const p = view.clientToWorld(e.clientX, e.clientY);
  const x = Math.floor(p.x);
  const y = Math.floor(-p.y);
  if (x < 0 || y < 0 || x >= def.w || y >= def.h) return;
  const cell = y * def.w + x;
  const toggle = (list: number[]) => (list.includes(cell) ? list.filter((c) => c !== cell) : [...list, cell].sort((a, b) => a - b));
  if (tool === "furniture") {
    const occupied = def.cats.some((_, c) => catCells(def, c, def.cats[c].x, def.cats[c].y).includes(cell)) || def.mice.some((m) => m.cell === cell);
    if (occupied && !def.furniture.includes(cell)) return void (out.textContent = `Tile ${cell} has a cat or mouse on it.`);
    def.furniture = toggle(def.furniture);
  } else if (tool === "cushion") def.cushions = toggle(def.cushions ?? []);
  else {
    def.furniture = def.furniture.filter((c) => c !== cell);
    def.cushions = (def.cushions ?? []).filter((c) => c !== cell);
  }
  if (def.cushions && !def.cushions.length) delete def.cushions;
  json.value = pretty(def);
  show(def);
  out.textContent = `Tile ${cell} (x ${x}, y ${y}). Run Check again: par and the solution may have changed.`;
});

$("load").addEventListener("click", async () => {
  const n = Number($<HTMLInputElement>("n").value);
  const def = await getLevel(n);
  load(def, `Level ${n}: ${def.tag}, ${def.w}×${def.h}, ${def.cats.length} cats (${def.cats.filter((c) => c.kit).length} kittens, ${def.cats.filter((c) => c.wide).length} big), ${def.mice.length} mice, par ${def.par}, D ${def.d}`);
});

$("gen").addEventListener("click", () => {
  const n = Number($<HTMLInputElement>("n").value);
  out.textContent = `Generating level ${n}…`;
  setTimeout(() => {
    const t0 = performance.now();
    const g = generateLevel(n, { candidates: 1 });
    const m = g.metrics;
    load(g.def, `Generated level ${n} in ${((performance.now() - t0) / 1000).toFixed(1)}s: ${m.cats} cats, ${m.tiles} tiles, par ${m.par}, ${m.twice} cats moved twice, traps ${(m.traps * 100).toFixed(0)}%, D ${g.def.d}`);
  }, 20);
});

$("step").addEventListener("click", async () => {
  const def = read();
  if (!def) return;
  show(def);
  if (!def.sol.length) return void (out.textContent = "No solution yet: run Check first.");
  playing = true;
  for (const [c, dist] of def.sol) {
    if (!playing || !board || isWon(board)) break;
    const ev: Parameters<typeof slide>[3] = [];
    if (!slide(board, c, dist, ev)) {
      out.textContent = `The solution breaks at cat ${c} sliding ${dist}: run Check again.`;
      break;
    }
    await view.play(ev, board);
    status();
    await new Promise((r) => setTimeout(r, 250));
  }
  playing = false;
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
  out.textContent = "Solving…";
  setTimeout(() => {
    const t0 = performance.now();
    const r = solve(newBoard(def), 600000);
    if (!r.plan) {
      out.textContent = r.capped
        ? `Too big to settle: the solver stopped after ${r.nodes} positions without a way through.`
        : "No way through without waking a cat. Try fewer cats on the mouse's line, or add a cushion.";
      return;
    }
    def.sol = r.plan;
    def.par = r.plan.length;
    const replay = newBoard(def);
    settle(replay);
    for (const [c, d] of def.sol) slide(replay, c, d);
    const ok = isWon(replay) && replay.woke < 0;
    const metrics: Metrics = {
      cats: def.cats.length,
      tiles: def.w * def.h,
      par: def.par,
      twice: twiceMoved(def.sol),
      traps: trapRate(newBoard(def)),
      furniture: def.furniture.length,
      specials: 0.3 * def.cats.filter((c) => c.kit).length + (def.cushions?.length ? 0.8 : 0) + (def.mice.length > 1 ? 1 : 0) + (def.cats.some((c) => c.wide) ? 0.8 : 0) + (def.vacuum ? 1.2 : 0),
    };
    def.d = Math.round(difficultyScore(metrics) * 100) / 100;
    json.value = pretty(def);
    show(def);
    out.textContent = [
      `par ${def.par} slides (searched ${r.nodes} positions in ${((performance.now() - t0) / 1000).toFixed(1)}s)${r.capped ? " · search capped: par may be a little long" : ""}`,
      `solution replayed with the real rules: ${ok ? "every mouse home, no cat woken ✓" : "FAILED ✗"}`,
      `${metrics.twice} cats slide twice · ${(metrics.traps * 100).toFixed(0)}% of first slides are traps · D ${def.d}`,
      `stars: 3 at ≤ ${def.par + 2} slides, 2 at ≤ ${def.par + 6}`,
    ].join("\n");
  }, 20);
});

$("play").addEventListener("click", () => {
  const def = read();
  if (!def) return;
  const errs = validate(def);
  if (errs.length) return void (out.textContent = "Problems:\n" + errs.join("\n"));
  window.open(`/?def=${encodeURIComponent(btoa(JSON.stringify(def)))}`, "_blank");
});

$("save").addEventListener("click", async () => {
  const name = prompt("File name (without .json)", "room") ?? "";
  if (!/^[\w-]+$/.test(name)) return;
  const def = read();
  if (!def) return;
  const res = await fetch(`/__save?path=levels-edit/${name}.json`, { method: "POST", body: JSON.stringify({ text: JSON.stringify(def, null, 1) }) });
  out.textContent = await res.text();
});

window.addEventListener("resize", fit);
let last = performance.now();
const loop = (now: number) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  view.render(dt);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
void getLevel(60).then((d) => load(d, "Level 60 loaded. Edit the JSON, paint the room, or load another level."));
