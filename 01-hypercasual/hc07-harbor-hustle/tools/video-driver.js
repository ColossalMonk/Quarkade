// In-page driver for forge/tools/record-video.ts: casts off ferries in a solver-checked order at a human pace (never a jam).
// node forge/tools/record-video.ts 01-hypercasual/hc07-harbor-hustle 5402 01-hypercasual/hc07-harbor-hustle/tools/video-driver.js 18 "fresh=1&level=40&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-card.show")].find((e) => visible(e) && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks)/i;
const { nextMove } = await import("/src/logic/solver.ts");
const { isWon } = await import("/src/logic/rules.ts");

// Title screen -> Play / Continue.
for (let i = 0; i < 100 && !(window.__harbor && btn(/play|continue/i)); i++) await sleep(100);
const H = window.__harbor;
btn(/play|continue/i)?.click();
await sleep(1200);
// Clear unlock cards and tips before recording.
for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}
window.__videoRec = true;
const t0 = performance.now();
let curDef = null, step = 0;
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
  if (H.busy) { await sleep(80); continue; }
  if (H.def !== curDef) { curDef = H.def; step = 0; }
  if (isWon(H.board)) { await sleep(200); continue; }
  // The level's own plan, checked by the solver from the current board.
  const m = nextMove(H.board, curDef.sol.slice(step));
  if (m < 0) { await sleep(200); continue; }
  step++;
  const t = performance.now();
  await H.cast(m);
  await sleep(Math.max(250, 950 - (performance.now() - t)));
}
