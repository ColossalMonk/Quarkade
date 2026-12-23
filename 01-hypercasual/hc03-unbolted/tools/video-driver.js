// In-page driver for forge/tools/record-video.ts: plays Unbolted with the solver at a human pace.
// node forge/tools/record-video.ts 01-hypercasual/hc03-unbolted 5394 01-hypercasual/hc03-unbolted/tools/video-driver.js 18 "fresh=1&level=36&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|open|collect)/i;
const { solve } = await import("/src/logic/solver.ts");

// Title screen -> Play / Continue (the dev server can be slow to compile on a cold start).
for (let i = 0; i < 300 && !window.__unb; i++) await sleep(100);
const U = window.__unb;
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
let plan = [], planBoard = null;
function replan() {
  const r = solve(U.board, { maxNodes: 60000 });
  plan = r.solved ? r.moves.slice() : [];
  planBoard = U.board;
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
  if (U.busy) { await sleep(100); continue; }
  if (U.board !== planBoard || !plan.length) {
    replan();
    await sleep(150);
    if (!plan.length) { await sleep(300); continue; }
  }
  const next = plan.shift();
  const t = performance.now();
  await U.tap(next);
  if (U.board.boltOn[next]) plan = []; // refused: plan from the board as it is
  await sleep(Math.max(150, 950 - (performance.now() - t)));
}
