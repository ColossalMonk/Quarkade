// In-page driver for forge/tools/record-video.ts: plays Knotwork with the solver at a human pace.
// node forge/tools/record-video.ts 01-hypercasual/hc01-knotwork 5290 01-hypercasual/hc01-knotwork/tools/video-driver.js 18 "fresh=1&level=33&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks)/i;
const { solve } = await import("/src/logic/solver.ts");
const K = window.__knot;

// Title screen -> Play / Continue.
for (let i = 0; i < 50 && !btn(/play|continue/i); i++) await sleep(100);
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
await sleep(600);
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(1800);
    btn(OK)?.click();
    await sleep(1200);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  const r = solve(K.board, { weight: 1.5, maxNodes: 60000 });
  const m = r.moves.find((x) => x.kind === "move");
  if (!r.solved || !m) { await sleep(300); continue; }
  await K.tap(m.from);
  await sleep(380);
  await K.tap(m.to);
  await sleep(620);
}
