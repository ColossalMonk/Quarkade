// In-page driver for forge/tools/record-video.ts: plays Density with the solver at a human pace.
// node forge/tools/record-video.ts 01-hypercasual/hc02-density 5392 01-hypercasual/hc02-density/tools/video-driver.js 18 "fresh=1&level=38&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks)/i;
const { solve } = await import("/src/logic/solver.ts");

// Title screen -> Play / Continue (the dev server can be slow to compile on a cold start).
for (let i = 0; i < 300 && !window.__dens; i++) await sleep(100);
const D = window.__dens;
for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1500);
// Clear unlock cards and tips before recording.
for (let quiet = 0, i = 0; quiet < 12 && i < 120; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}
// Solve once per level and replay the plan (re-solving every move blocks the page and starves the capture).
let plan = [], planBoard = null, planMoves = -1;
function replan() {
  const b = D.board;
  const r = solve(
    { stacks: b.stacks, caps: b.caps, classes: b.classes, L: b.L, corks: b.corks.map((c) => c + b.sealedCount), pipette: b.pipette },
    { weight: 1.5, maxNodes: 60000 },
  );
  plan = r.solved ? r.moves.slice() : [];
  planBoard = b;
  planMoves = D.moves;
}
replan();
window.__videoRec = true;
const t0 = performance.now();
await sleep(500);
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(1800);
    btn(OK)?.click();
    await sleep(1200);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (D.board !== planBoard || D.moves !== planMoves || !plan.length) { replan(); await sleep(150); }
  const m = plan.shift();
  if (!m || m.kind !== "pour") { plan = []; await sleep(300); continue; }
  await D.tap(m.from);
  await sleep(300);
  await D.tap(m.to); // resolves when the pour animation ends
  planMoves = D.moves;
  await sleep(200);
}
