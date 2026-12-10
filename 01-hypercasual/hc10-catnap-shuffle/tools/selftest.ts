// Rules and solver checks: node tools/selftest.ts
// Hand-made rooms check sliding, blocking, the sleep limit, cushions, kittens, two mice, the vacuum,
// the Basket and the Cheese Lure. Then generated levels: every plan the fast solver finds replays
// through the real rules without waking a cat, and its length matches the stored par.

import type { LevelDef } from "../src/logic/rules.ts";
import { cloneBoard, isWon, lift, lure, newBoard, safeMoves, slide, slideRange } from "../src/logic/rules.ts";
import { solve } from "../src/logic/solver.ts";
import { generateLevel } from "../src/logic/generator.ts";

let failed = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) {
    failed++;
    console.log(`FAIL ${name}`);
  } else console.log(`ok   ${name}`);
};

const room = (p: Partial<LevelDef>): LevelDef => ({ n: 1, w: 6, h: 6, furniture: [], cats: [], mice: [], par: 0, sol: [], d: 0, tag: "custom", ...p });

// One cat across the mouse's row; sliding it down clears the way.
{
  const def = room({ cats: [{ x: 3, y: 1, axis: 1, len: 3, b: 0 }], mice: [{ cell: 2 * 6 + 1, dir: 1 }] });
  const b = newBoard(def);
  check("range: column cat can slide 1 up and 2 down", JSON.stringify(slideRange(b, 0)) === "[1,2]");
  check("cannot slide past the wall", !slide(cloneBoard(b), 0, 3));
  const b2 = cloneBoard(b);
  slide(b2, 0, 1);
  check("still covering the line: not won", !isWon(b2));
  slide(b2, 0, 1);
  check("line clear: mouse runs out", isWon(b2));
  check("plan from the solver is 1 slide", solve(b, 1000).plan?.length === 1);
}
// The sleep limit: the third slide wakes a cat; a kitten wakes on its second.
{
  const def = room({ cats: [{ x: 0, y: 0, axis: 0, len: 3, b: 0 }, { x: 0, y: 5, axis: 0, len: 2, kit: 1, b: 1 }], mice: [{ cell: 3 * 6 + 0, dir: 0 }] });
  const b = newBoard(def);
  slide(b, 0, 1);
  slide(b, 0, 1);
  check("two slides keep a cat asleep", b.woke < 0);
  check("no safe slide left for it", !safeMoves(b).some(([c]) => c === 0));
  slide(b, 0, 1);
  check("third slide wakes it", b.woke === 0);
  const k = newBoard(def);
  slide(k, 1, 1);
  slide(k, 1, 1);
  check("kitten wakes on its second slide", k.woke === 1);
}
// Cushions refill the meter.
{
  const def = room({ cats: [{ x: 0, y: 0, axis: 0, len: 2, b: 0 }], mice: [{ cell: 5 * 6 + 0, dir: 1 }], cushions: [3] });
  const b = newBoard(def);
  slide(b, 0, 1);
  slide(b, 0, 1);
  check("stopping on a cushion: deep asleep again", b.stir[0] === 0);
}
// Two mice: both must get out.
{
  const def = room({
    cats: [{ x: 2, y: 0, axis: 1, len: 2, b: 0 }, { x: 4, y: 3, axis: 1, len: 2, b: 1 }],
    mice: [{ cell: 0 * 6 + 0, dir: 1 }, { cell: 4 * 6 + 0, dir: 1 }],
  });
  const b = newBoard(def);
  slide(b, 0, 2);
  check("one mouse out, not won", b.out[0] && !b.out[1] && !isWon(b));
  slide(b, 1, -2);
  check("both out: won", isWon(b));
}
// The vacuum steps after each slide and turns at the ends.
{
  const def = room({ cats: [{ x: 0, y: 4, axis: 0, len: 2, b: 0 }], mice: [{ cell: 0, dir: 2 }], vacuum: { track: [3 * 6 + 3, 3 * 6 + 4, 3 * 6 + 5], at: 1, step: 1 } });
  const b = newBoard(def);
  slide(b, 0, 1);
  check("vacuum stepped to the end", b.vac === 2);
  slide(b, 0, 1);
  check("vacuum turned back", b.vac === 1 && b.vacStep === -1);
}
// Basket and Cheese Lure.
{
  const def = room({ cats: [{ x: 3, y: 0, axis: 1, len: 6, b: 0 }], mice: [{ cell: 2 * 6 + 0, dir: 1 }] });
  const b = newBoard(def);
  lift(b, 0);
  check("basket lifts the only blocker: won", isWon(b));
  const def2 = room({ cats: [{ x: 3, y: 1, axis: 1, len: 3, b: 0 }], mice: [{ cell: 2 * 6 + 0, dir: 1 }] });
  const l = newBoard(def2);
  lure(l);
  check("cheese lure: the mouse goes round", isWon(l));
}
// Generated levels: the stored plan replays, and the solver's plan agrees with par.
for (const n of [21, 34, 47, 66, 95, 130]) {
  const g = generateLevel(n, { candidates: 1 });
  const b = newBoard(g.def);
  const ok = g.def.sol.every(([c, dist]) => slide(b, c, dist)) && isWon(b) && b.woke < 0;
  const r = solve(newBoard(g.def), 300000);
  check(`level ${n}: plan replays (par ${g.def.par}) and solver agrees (${r.plan?.length})`, ok && r.plan?.length === g.def.par);
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
if (failed) process.exit(1);
