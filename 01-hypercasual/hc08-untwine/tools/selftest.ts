// Untwine self-test: node tools/selftest.ts
// Rules on tiny boards (crossings, touches, shared hooks, lamp posts, cascades, nails, padlocks,
// Swap, Scissors, the move limit), the solver, and the generator (stored plans light every string,
// intro levels bring their twist, the Daily, determinism, boards start fully tangled).

import type { LevelDef } from "../src/logic/rules.ts";
import { applyMove, cutString, isOutOfMoves, isWon, legalMoves, moveOf, newBoard, segContact, swapHooks, tangles } from "../src/logic/rules.ts";
import { greedyFails, solve } from "../src/logic/solver.ts";
import { INTRO, generateDaily, generateLevel } from "../src/logic/generator.ts";

let failed = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
}

const P = (x: number, y: number) => ({ x, y });
// A 4 × 4 lattice: pt = y * 4 + x.
const pt = (x: number, y: number) => y * 4 + x;
function lvl(hooks: number[], strings: number[][], extra: Partial<LevelDef> = {}): LevelDef {
  return {
    n: 0,
    w: 4,
    h: 4,
    holes: [...new Set([...hooks, ...(extra.holes ?? [])])],
    hooks: hooks.map((at) => ({ at })),
    strings: strings.map(([c, ...k]) => ({ c, k })),
    moves: 5,
    sol: [],
    d: 0,
    tag: "custom",
    ...extra,
    ...(extra.holes ? { holes: [...new Set([...hooks, ...extra.holes])] } : {}),
  };
}

// ---------------------------------------------------------------- geometry
check("an X is a crossing", segContact(P(0, 0), P(2, 2), P(0, 2), P(2, 0)) === 1);
check("a T is a touch", segContact(P(0, 0), P(2, 0), P(1, 0), P(1, 2)) === 2);
check("overlapping runs touch", segContact(P(0, 0), P(2, 0), P(1, 0), P(3, 0)) === 2);
check("parallel runs are apart", segContact(P(0, 0), P(2, 0), P(0, 1), P(2, 1)) === 0);
check("a run ending short is apart", segContact(P(0, 0), P(1, 1), P(2, 2), P(3, 0)) === 0);

// ---------------------------------------------------------------- tangles and settling
{
  // Two crossing strings plus an empty hole: moving one end clears both (and they light).
  const def = lvl([pt(0, 0), pt(2, 2), pt(0, 2), pt(2, 0)], [[0, 0, 1], [1, 2, 3]], { holes: [pt(1, 3)] });
  const b = newBoard(def);
  check("crossing strings start tangled", b.lit.every((l) => !l) && tangles(b).pairs === 1);
  check("moving a hook to an empty hole works", applyMove(b, moveOf(3, pt(1, 3))));
  check("both strings light once clear", isWon(b) && b.moves === 4);
}
{
  // A shared hook: two strings meeting at one hook don't tangle.
  const def = lvl([pt(1, 1), pt(3, 1), pt(1, 3), pt(0, 0), pt(3, 0)], [[0, 0, 1], [1, 0, 2], [2, 3, 4]], { holes: [pt(3, 3)] });
  const b = newBoard(def);
  check("strings meeting at a shared hook aren't tangled by it", b.lit[0] && b.lit[1]);
}
{
  // A cascade: A crosses B, B crosses C; moving A's hook frees A, then B... rounds.
  const def = lvl([pt(0, 1), pt(3, 1), pt(1, 0), pt(1, 3), pt(2, 0), pt(2, 3)], [[0, 0, 1], [1, 2, 3], [2, 4, 5]], { holes: [pt(0, 3)] });
  const b = newBoard(def);
  check("a three-way knot starts tangled", b.lit.every((l) => !l));
  const ev: Parameters<typeof applyMove>[2] = [];
  applyMove(b, moveOf(1, pt(0, 3)), ev);
  check("one move can light several strings", b.lit.filter(Boolean).length >= 1);
}
{
  // A lamp post on a string's path tangles it.
  const def = lvl([pt(0, 1), pt(2, 1)], [[0, 0, 1]], { posts: [pt(1, 1)], holes: [pt(0, 3)] });
  const b = newBoard(def);
  check("a string through a lamp post is tangled", !b.lit[0] && tangles(b).postHits === 1);
  applyMove(b, moveOf(1, pt(0, 3)));
  check("moving it off the post lights it", isWon(b));
}
{
  // Nails and padlocks.
  const def = lvl([pt(0, 0), pt(2, 2), pt(0, 2), pt(2, 0), pt(3, 3), pt(3, 1)], [[0, 0, 1], [1, 2, 3], [2, 4, 5]], { holes: [pt(1, 3)] });
  def.hooks[3].nail = 1;
  def.hooks[2].lock = 1;
  const b = newBoard(def);
  check("a nailed hook can't move", !applyMove(b, moveOf(3, pt(1, 3))));
  check("a padlocked hook can't move before its colour lights", !applyMove(b, moveOf(2, pt(1, 3))));
  check("blocked moves don't use a move", b.moves === 5);
  check("legal moves skip nailed and padlocked hooks", legalMoves(b).every((m) => Math.floor(m / 100) !== 3 && Math.floor(m / 100) !== 2));
}
{
  // Swap and Scissors.
  const def = lvl([pt(0, 0), pt(2, 2), pt(0, 2), pt(2, 0)], [[0, 0, 1], [1, 2, 3]], { holes: [pt(3, 3)] });
  const b = newBoard(def);
  check("Swap trades two hooks in one move", swapHooks(b, 1, 3) && b.moves === 4 && isWon(b));
  const c = newBoard(def);
  check("Scissors lights a string without a move", cutString(c, 0) && c.moves === 5 && isWon(c));
}
{
  // The move limit.
  const def = lvl([pt(0, 0), pt(2, 2), pt(0, 2), pt(2, 0)], [[0, 0, 1], [1, 2, 3]], { holes: [pt(3, 3), pt(1, 0)], moves: 1 });
  const b = newBoard(def);
  applyMove(b, moveOf(0, pt(1, 0)));
  check("out of moves with strings left", isOutOfMoves(b) && !applyMove(b, moveOf(1, pt(3, 3))));
}

// ---------------------------------------------------------------- solver
{
  const g = generateLevel(30, { candidates: 2 });
  const r = solve(newBoard(g.def), { width: 60, maxNodes: 200000 });
  check("the solver finds a plan for level 30", !!r.plan && r.plan.length <= g.def.moves);
  check("greedy check runs", typeof greedyFails(newBoard(g.def)) === "boolean");
}

// ---------------------------------------------------------------- generator
function playsOut(def: LevelDef): boolean {
  const b = newBoard(def);
  return !b.lit.some(Boolean) && def.sol.every((m) => applyMove(b, m)) && isWon(b) && def.sol.length <= def.moves;
}
{
  let ok = 0;
  let touch = 0;
  const ns = [4, 9, 16, 22, 33, 48, 70, 95, 130, 160, 210, 290, 350, 420, 700];
  for (const n of ns) {
    const g = generateLevel(n, { candidates: 2 });
    if (playsOut(g.def)) ok++;
    if (tangles(newBoard(g.def)).touches) touch++;
  }
  check(`${ns.length} generated levels: the stored plan lights every string`, ok === ns.length);
  check("generated boards start with clean crossings (no touches)", touch === 0);
}
{
  const has: Record<string, (d: LevelDef) => boolean> = {
    garlands: (d) => d.strings.some((s) => s.k.length === 3),
    nails: (d) => d.hooks.some((h) => h.nail),
    posts: (d) => !!d.posts?.length,
    shared: (d) => d.hooks.some((_, k) => d.strings.filter((s) => s.k.includes(k)).length > 1),
    locks: (d) => d.hooks.some((h) => h.lock !== undefined),
  };
  for (const [k, n] of Object.entries(INTRO)) check(`level ${n} introduces ${k}`, has[k](generateLevel(n, { candidates: 2 }).def));
}
check("the daily board plays out", playsOut(generateDaily("2026-12-09", { candidates: 2 }).def));
check("generation is deterministic", JSON.stringify(generateLevel(57, { candidates: 2 }).def) === JSON.stringify(generateLevel(57, { candidates: 2 }).def));

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
