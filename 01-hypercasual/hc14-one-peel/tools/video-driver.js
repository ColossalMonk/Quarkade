// In-page driver for forge/tools/record-video.ts: peels each fruit with a real pointer hold, dragging
// down at a steady pace (a band a turn, timed by the game's own clock), then the next fruit.
// node forge/tools/record-video.ts 01-hypercasual/hc14-one-peel 5416 01-hypercasual/hc14-one-peel/tools/video-driver.js 18 "fresh=1&level=9&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|close)/i;
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
HTMLElement.prototype.setPointerCapture = () => {};
for (let i = 0; i < 200 && !window.__peel; i++) await sleep(100);
const P = window.__peel;
const canvas = document.getElementById("board");
const ev = (type, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: "touch", isPrimary: true, clientX: canvas.clientWidth * 0.5, clientY: y, buttons: type === "pointerup" ? 0 : 1, bubbles: true }));

for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1200);
for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}

window.__videoRec = true;
const t0 = performance.now();
await sleep(400);
let peeled = null;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(btn(/^next/i) ? 1800 : 300);
    btn(OK)?.click();
    await sleep(900);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (P.busy || !P.sim || P.lvl.won || P.lvl.over || peeled === P.def) { await sleep(100); continue; }
  peeled = P.def;
  const sim = P.sim;
  const px = P.view.sidePixels();
  const y0 = canvas.clientHeight * 0.55;
  let target = sim.blade, last = sim.time;
  ev("pointerdown", y0);
  while (!sim.finished && !sim.snapped && P.def === peeled) {
    await frame();
    const dt = sim.time - last;
    last = sim.time;
    target += sim.idealSpeed(target) * dt * 0.97;
    ev("pointermove", y0 + (target - sim.rules.band / 2) * px);
  }
  ev("pointerup", y0);
  await sleep(300);
}
