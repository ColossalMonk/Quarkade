// Rules, solver and generator checks: node tools/selftest.ts
import type { LevelDef } from "../src/logic/rules.ts";
import { addBerth, applyMove, castGroup, crane, freeBerths, isJammed, isWon, legalMoves, megaphone, newBoard } from "../src/logic/rules.ts";
import { solve, trapRate } from "../src/logic/solver.ts";
import { INTRO, generateDaily, generateLevel } from "../src/logic/generator.ts";

let fails = 0;
function ok(cond: boolean, name: string): void {
  console.log(`${cond ? "ok  " : "FAIL"} ${name}`);
  if (!cond) fails++;
}

const lvl = (over: Partial<LevelDef>): LevelDef => ({ n: 1, piers: [], berths: 3, colors: 3, queue: [], sol: [], d: 0, tag: "custom", ...over });
const pax = (...cs: number[]) => cs.map((c) => ({ c }));

// 1. Casting off from the open end, boarding, sailing away, winning.
{
  const def = lvl({ piers: [{ f: [{ c: 0, size: 3 }, { c: 1, size: 3 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  const b = newBoard(def);
  ok(legalMoves(b).length === 1, "only the pier's open end can cast off");
  applyMove(b, 0);
  ok(b.qpos === 3 && b.departed === 1 && freeBerths(b) === 3, "the front passengers board their colour, and a full ferry sails away");
  applyMove(b, 0);
  ok(isWon(b), "everyone aboard and every ferry gone wins");
}

// 2. The front passenger blocks the queue; a jam.
{
  const def = lvl({ berths: 1, piers: [{ f: [{ c: 1, size: 3 }] }, { f: [{ c: 0, size: 3 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  const b = newBoard(def);
  applyMove(b, 0); // red(1) docks, but the front wants 0
  ok(b.qpos === 0 && freeBerths(b) === 0, "a ferry of the wrong colour waits in its berth");
  ok(isJammed(b), "every berth taken and the front can't board: jammed");
  addBerth(b);
  ok(!isJammed(b) && legalMoves(b).length === 1, "an extra berth lets play go on");
  applyMove(b, 2);
  ok(isWon(b), "and the harbour clears");
}

// 3. Families, double piers, chains, tug pairs.
{
  const def = lvl({ piers: [{ f: [{ c: 0, size: 3 }] }], queue: [{ c: 0 }, { c: 0, fam: 1 }] });
  const b = newBoard(def);
  applyMove(b, 0);
  ok(isWon(b), "a family of two takes two seats together");
  const def2 = lvl({ piers: [{ f: [{ c: 0, size: 3 }, { c: 1, size: 3 }], both: 1 }], queue: pax(1, 1, 1, 0, 0, 0) });
  const b2 = newBoard(def2);
  ok(legalMoves(b2).includes(1), "a double pier casts off from its back end too");
  applyMove(b2, 1);
  ok(b2.qpos === 3, "the back ferry left first");
  const def3 = lvl({ piers: [{ f: [{ c: 1, size: 3, chain: 0 }] }, { f: [{ c: 0, size: 3 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  const b3 = newBoard(def3);
  ok(castGroup(b3, 0, 0).length === 0, "a chained ferry can't leave yet");
  applyMove(b3, 2);
  ok(castGroup(b3, 0, 0).length === 1, "a ferry of the padlock's colour sailing away frees it");
  const def4 = lvl({ berths: 2, piers: [{ f: [{ c: 0, size: 3, tug: 0 }, { c: 1, size: 3, tug: 0 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  const b4 = newBoard(def4);
  applyMove(b4, 0);
  ok(isWon(b4), "a tug pair leaves together");
  const def5 = lvl({ berths: 1, piers: [{ f: [{ c: 0, size: 3, tug: 0 }, { c: 1, size: 3, tug: 0 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  ok(legalMoves(newBoard(def5)).length === 0, "a tug pair needs two free berths");
}

// 4. Crane and Megaphone.
{
  const def = lvl({ berths: 2, piers: [{ f: [{ c: 1, size: 3 }, { c: 0, size: 3 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  const b = newBoard(def);
  crane(b, 1);
  ok(b.qpos === 3, "the Crane lifts a buried ferry straight to a berth");
  const def2 = lvl({ berths: 2, piers: [{ f: [{ c: 0, size: 3 }] }, { f: [{ c: 1, size: 3 }] }], queue: pax(1, 0, 0, 0, 1, 1) });
  const b2 = newBoard(def2);
  applyMove(b2, 0);
  ok(b2.qpos === 0, "the front passenger (blue) doesn't match the docked red ferry");
  const moved = megaphone(b2);
  ok(moved === 3 && b2.qpos === 3, "the Megaphone brings three matching passengers forward and they board");
}

// 5. Solver.
{
  const def = lvl({ berths: 1, piers: [{ f: [{ c: 1, size: 3 }] }, { f: [{ c: 0, size: 3 }] }], queue: pax(0, 0, 0, 1, 1, 1) });
  const r = solve(newBoard(def));
  ok(!!r.plan && r.plan[0] === 2, "the solver casts off the ferry the queue needs first");
  ok(trapRate(newBoard(def)) === 0.5, "one of the two first moves is a trap");
}

// 6. Generated levels: the stored plan wins; intro levels bring their twist.
{
  const has: Record<string, (d: LevelDef) => boolean> = {
    mystery: (d) => d.piers.some((p) => p.f.some((f) => f.mys)),
    chains: (d) => d.piers.some((p) => p.f.some((f) => f.chain !== undefined)),
    tugs: (d) => d.piers.some((p) => p.f.some((f) => f.tug !== undefined)),
    double: (d) => d.piers.some((p) => p.both),
    families: (d) => d.queue.some((x) => x.fam),
  };
  for (const [k, n] of Object.entries(INTRO)) ok(has[k](generateLevel(n).def), `level ${n} introduces ${k}`);
  let bad = 0;
  const levels = [1, 4, 9, 16, 21, 33, 47, 66, 91, 120, 150, 222, 333, 444, 777];
  for (const n of levels) {
    const { def } = generateLevel(n);
    const b = newBoard(def);
    if (!def.sol.every((m) => applyMove(b, m)) || !isWon(b)) bad++;
  }
  ok(bad === 0, `${levels.length} generated levels: the stored plan clears the harbour`);
  const day = generateDaily("2026-11-23").def;
  const db = newBoard(day);
  ok(day.sol.every((m) => applyMove(db, m)) && isWon(db), "the daily harbour plays out");
  ok(JSON.stringify(generateLevel(57).def) === JSON.stringify(generateLevel(57).def), "generation is deterministic");
}

console.log(fails ? `\n${fails} check(s) FAILED` : "\nall checks passed");
process.exit(fails ? 1 : 0);
