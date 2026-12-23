// In-page driver for forge/tools/record-video.ts: plays Aisle Nine with each level's stored solution at a human pace.
// node forge/tools/record-video.ts 01-hypercasual/hc05-aisle-nine 5398 01-hypercasual/hc05-aisle-nine/tools/video-driver.js 18 "fresh=1&level=42&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-card.show")].find((e) => visible(e) && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks)/i;

// Title screen -> Play / Continue.
for (let i = 0; i < 100 && !(window.__aisle && btn(/play|continue/i)); i++) await sleep(100);
const A = window.__aisle;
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
  if (A.busy) { await sleep(80); continue; }
  if (A.def !== curDef) { curDef = A.def; step = 0; }
  const m = curDef.sol[step];
  if (!m) { await sleep(300); continue; }
  step++;
  if (m[0] === 0) {
    // Pick the good up (it lifts and the shelves that take it glow), then drop it on its shelf.
    A.tap(m[1], m[2]);
    await sleep(380);
    A.tap(m[3]);
    await sleep(620);
  } else {
    await A.move(m);
    await sleep(700);
  }
}
