// In-page driver for forge/tools/record-video.ts: plays Catnap Shuffle along each level's stored no-wake plan at a human pace.
// node forge/tools/record-video.ts 01-hypercasual/hc10-catnap-shuffle 5408 01-hypercasual/hc10-catnap-shuffle/tools/video-driver.js 18 "fresh=1&level=45&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks)/i;
for (let i = 0; i < 200 && !window.__catnap; i++) await sleep(100);
const C = window.__catnap;

// Title screen -> Play / Continue.
for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1200);
// Clear unlock cards, boost offers and tips before recording.
for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}
window.__videoRec = true;
const t0 = performance.now();
await sleep(500);
let cur = null;
let step = 0;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    // Let the win screen show; close anything else (a boost offer) at once.
    await sleep(btn(/^next/i) ? 1800 : 300);
    btn(OK)?.click();
    await sleep(1000);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (C.busy) { await sleep(80); continue; }
  if (C.def !== cur) { cur = C.def; step = 0; }
  const m = cur.sol[step];
  if (!m) { await sleep(200); continue; }
  step++;
  await C.slide(m[0], m[1]);
  await sleep(650);
}
