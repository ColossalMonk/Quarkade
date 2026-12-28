// In-page driver for forge/tools/record-video.ts: taps the canvas with real pointer events when the
// swinging load passes over its sweet spot, waits for it to settle, then the next level.
// node forge/tools/record-video.ts 01-hypercasual/hc16-crane-day 5420 01-hypercasual/hc16-crane-day/tools/video-driver.js 18 "fresh=1&level=5&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|close)/i;
HTMLElement.prototype.setPointerCapture = () => {};
for (let i = 0; i < 200 && !window.__crane; i++) await sleep(100);
const C = window.__crane;
const canvas = document.getElementById("board");
const tap = () => {
  const r = canvas.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.6;
  for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: "mouse", isPrimary: true, button: 0, clientX: x, clientY: y, buttons: type === "pointerup" ? 0 : 1, bubbles: true }));
};

for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1200);
for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
  const b = modalOpen() ? btn(OK) : null, tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}
await C.startLevel(C.def.n);
await sleep(300);

window.__videoRec = true;
const t0 = performance.now();
let lastX = null;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(btn(/^next/i) ? 1300 : 300);
    btn(OK)?.click();
    await sleep(500);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(150); continue; }
  const L = C.lvl;
  if (!L.hang || L.wait > 0 || L.sweet === null || L.over || L.won) { lastX = null; await sleep(16); continue; }
  // Tap on the frame that crosses the sweet spot (or comes close enough for a Perfect).
  const at = L.sweet - (C.landing() - L.x), before = lastX;
  lastX = L.x;
  if (Math.abs(L.x - at) < C.def.window * 0.55 || (before !== null && (before - at) * (L.x - at) < 0)) { tap(); lastX = null; }
  await sleep(8);
}
