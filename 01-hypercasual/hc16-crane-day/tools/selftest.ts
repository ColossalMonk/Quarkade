// Crane Day self-test: physics, tower rules, specials, the generator, the skyline and economy.
// node tools/selftest.ts   (runs its level checks on worker threads)
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { INTRO, botPlay, generateDaily, generateLevel, parseLoad, tagOf } from "../src/logic/generator.ts";
import { LOADS, loadById } from "../src/logic/loads.ts";
import { BALLOON_DROPS, Tower, sizeOf, sweetSpot, windShift } from "../src/logic/tower.ts";
import { DISTRICTS, READY } from "../src/logic/districts.ts";
import { DistrictProgress, nextDistrict } from "../src/game/skyline.ts";
import { POWER_UPS, levelCoins, starsFor } from "../src/data/economy.ts";
import { COSMETICS, districtRewards } from "../src/data/cosmetics.ts";
import { RESIDENTS } from "../src/view/residents.ts";
import { hasLoadArt } from "../src/view/loads.ts";
import { EN } from "../src/data/strings.ts";

let pass = 0, fail = 0;
const bad: string[] = [];
function ok(cond: boolean, msg: string): void {
  if (cond) pass++;
  else {
    fail++;
    bad.push(msg);
  }
}

const run = (t: Tower, secs = 6) => {
  for (let i = 0; i < secs * 60 && t.busy; i++) t.step();
};
const put = (t: Tower, k: number, id: string, x: number, sweet: number | null = null) => {
  t.drop(k, parseLoad(id), x, t.top() + 1, 0, sweet);
  run(t);
};

function checkLevels(list: number[]): void {
  for (const n of list) {
    const o = { district: n % READY.length, building: n % 8 };
    const d = generateLevel(n, o);
    ok(JSON.stringify(generateLevel(n, o)) === JSON.stringify(d), `level ${n}: the same every time`);
    const a = botPlay(d, 0, 1), b = botPlay(d, 0, 1);
    ok(JSON.stringify(a) === JSON.stringify(b), `level ${n}: the same drops give the same tower`);
    ok(a.hats === 0 && !a.toppled && a.plan.length === d.loads.length, `level ${n}: exact play loses nothing (${a.hats}, ${a.toppled})`);
    ok(d.plan.length === d.loads.length && d.wind.length === d.loads.length, `level ${n}: plan and wind for every load`);
    ok(!!loadById(d.loads[d.loads.length - 1]).topper && d.loads.slice(0, -1).every((l) => !parseLoad(l).shape.id.match(/^(roof|dome|lamproom)$/)), `level ${n}: one topper, last`);
    if (n > 20 && tagOf(n) !== "breather") ok(d.odd > 0, `level ${n}: always dropping in the middle costs hats`);
    if (n === INTRO.wind) ok(d.wind.every((w) => w !== 0), "12 has wind");
    if (n === INTRO.slip) ok(d.loads.some((l) => (parseLoad(l).shape.mu ?? 1) < 0.2), "25 has a slippery load");
    if (n === INTRO.live) ok(d.loads.some((l) => parseLoad(l).shape.live), "45 has a live load");
    if (n === INTRO.barge) ok(d.rock > 0, "61 floats");
    if (n === INTRO.balloon) ok(d.loads.some((l) => !!parseLoad(l).shape.balloon), "91 has balloons");
  }
}

function checkRules(): void {
  // Still towers, topples, hats.
  const t = new Tower(2.6);
  ["tank", "bed", "crate", "sofa", "crate"].forEach((id, k) => put(t, k, id, 0));
  ok(t.hats === 3 && t.top() > 3.8, `a plain tower stands (${t.top().toFixed(2)})`);
  const before = t.pieces.map((p) => t.where(p)!.x);
  for (let i = 0; i < 600; i++) t.step();
  ok(t.pieces.every((p, i) => Math.abs(t.where(p)!.x - before[i]) < 0.03), "and doesn't creep in 10 seconds");
  const m = new Tower(1.5);
  put(m, 0, "crate", 0);
  put(m, 1, "crate", 1.7);
  ok(m.hats === 2 && !m.toppled, `a miss costs one hat (${m.hats})`);
  // A heavy piano right on the end of a plank.
  const p = new Tower(1.5);
  ["crate", "plank", "crate", "crate"].forEach((id, k) => put(p, k, id, k === 1 ? 0 : k ? -1.1 : 0));
  put(p, 5, "tank", -1.4);
  ok(p.toppled || p.hats < 2, "overloading one end brings the tower down");
  // Balance shows the heavy side.
  const b = new Tower(2.4);
  put(b, 0, "crate", 0);
  put(b, 1, "plank", 0);
  put(b, 2, "crabpot", 0.45);
  ok(b.balance() > 0.05, `the bubble moves to the heavy side (${b.balance().toFixed(2)})`);
  // Counterbalance: the piano's sweet spot is away from its heavy end.
  const s = new Tower(2.4);
  put(s, 0, "crate", 0);
  ok(sweetSpot(s, 1, parseLoad("piano")).x < -0.2 && sweetSpot(s, 1, parseLoad("-piano")).x > 0.2, "sweet spots mirror with the load");
  // Perfects lock, three in a row lock the tower.
  const q = new Tower(2.4);
  ["tank", "bed", "crate", "crate"].forEach((id, k) => put(q, k, id, 0.05, 0));
  ok(q.perfects === 4 && new Set(q.pieces.map((x) => x.body)).size <= 2, `perfects lock together (${q.perfects}, ${new Set(q.pieces.map((x) => x.body)).size} bodies)`);
  // Clones are independent (Rewind).
  const c = q.clone(), x = q.where(q.pieces[0])!.x;
  put(c, 9, "tank", 1.4);
  ok(q.pieces.length === 4 && q.where(q.pieces[0])!.x === x, "a saved tower isn't touched by what comes after");
  // Glue and Guy Ropes.
  const g = new Tower(2.4);
  put(g, 0, "tank", 0);
  g.glue = true;
  put(g, 1, "crate", 0.6);
  ok(!g.glue && g.pieces[0].body === g.pieces[1].body, "glue sticks the next load");
  const r = new Tower(2.4);
  ["tank", "bed", "crate"].forEach((id, k) => put(r, k, id, 0.1 * k));
  r.tie();
  ok(new Set(r.pieces.map((y) => y.body)).size === 1, "Guy Ropes tie everything");
  // Balloons lift, then pop.
  const a = new Tower(2.4);
  put(a, 0, "crate", 0);
  put(a, 1, "balloon", 0);
  ok(a.pieces[1].air === BALLOON_DROPS && a.world.get(a.pieces[1].body)!.lift > 0, "balloons lift where they land");
  let popped = false;
  for (let k = 2; k < 2 + BALLOON_DROPS; k++) {
    put(a, k, "crate", 0);
    popped = popped || a.events.some((e) => e.type === "pop");
  }
  ok(popped && a.pieces[1].air === 0 && Math.abs(a.world.get(a.pieces[1].body)!.lift) < 1e-6, "and pop after three more drops");
  ok(windShift(2) > 0.1 && Math.abs(windShift(2) + windShift(-2)) < 1e-9, `wind carries a load (${windShift(2).toFixed(2)})`);

  // Loads and their art.
  ok(LOADS.every((l) => hasLoadArt(l.id)), "every load is drawn");
  ok(LOADS.every((l) => sizeOf(l).h <= 1.6 && sizeOf(l).w <= 3), "loads fit the crane");
  // Skyline and economy.
  ok(DISTRICTS.length === 6 && READY.every((d) => d.items.length === 8), "six districts, eight buildings in each open one");
  const all = READY.flatMap((d) => d.items);
  ok(new Set(all.map((i) => i.id)).size === all.length && all.every((i) => RESIDENTS[i.id]), "every building has a resident");
  ok(new Set(all.map((i) => RESIDENTS[i.id].id)).size === all.length, "and no two share one");
  const k = new DistrictProgress(0);
  ok(k.next === 0 && k.add("boatshed", 2) && !k.add("boatshed", 3) && k.filled.boatshed === 3, "building keeps the best stars");
  for (const f of READY[0].items) k.add(f.id, 2);
  ok(k.complete && k.next === null, "eight buildings finish a district");
  ok(nextDistrict(["harbour"], 25, 0).district === 1 && nextDistrict(["harbour"], 10, 0).encore, "star gates and Encore");
  ok(starsFor(0, 4, 8, false) === 3 && starsFor(0, 3, 8, false) === 2 && starsFor(1, 8, 8, false) === 2 && starsFor(2, 8, 8, false) === 1 && starsFor(0, 8, 8, true) === 2, "stars");
  ok(levelCoins(10, 3, true, "big") > levelCoins(11, 3, true, "normal"), "Tricky towers pay double");
  ok(DISTRICTS.every((d) => districtRewards(d.id).length === 1), "every district gives a crane");
  ok(JSON.stringify(generateDaily("2026-12-28")) === JSON.stringify(generateDaily("2026-12-28")) && generateDaily("2026-12-28").seed !== generateDaily("2026-12-29").seed, "the Daily Lift is shared, and new each day");
  const missing = [...COSMETICS.map((c2) => c2.id), ...DISTRICTS.map((d) => `d_${d.id}`), ...all.flatMap((i) => [`b_${i.id}`, `res_${RESIDENTS[i.id].id}`]), ...POWER_UPS.flatMap((x2) => [`pu_${x2.id}`, `pu_${x2.id}_desc`]), ...Object.values(INTRO).map((n) => `tip_${n}`)].filter((key) => !EN[key]);
  ok(missing.length === 0, `strings (${missing.join(", ")})`);
}

if (isMainThread) {
  const levels = [...Array.from({ length: 20 }, (_, i) => i + 1), 21, 25, 33, 45, 50, 61, 77, 91, 120, 150, 222, 333];
  const file = fileURLToPath(import.meta.url), N = 6;
  const jobs: number[][] = Array.from({ length: N }, () => []);
  levels.forEach((n, i) => jobs[i % N].push(n));
  checkRules();
  await Promise.all(
    jobs.map(
      (list) =>
        new Promise<void>((resolve, reject) => {
          const w = new Worker(file, { workerData: list });
          w.on("message", (r: { pass: number; fail: number; bad: string[] }) => {
            pass += r.pass;
            fail += r.fail;
            bad.push(...r.bad);
            resolve();
          });
          w.on("error", reject);
        }),
    ),
  );
  for (const b of bad) console.log("FAIL:", b);
  console.log(`${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
} else {
  checkLevels(workerData as number[]);
  parentPort!.postMessage({ pass, fail, bad });
}
