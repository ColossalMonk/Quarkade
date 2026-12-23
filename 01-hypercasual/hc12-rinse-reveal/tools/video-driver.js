// In-page driver for forge/tools/record-video.ts: washes each object with real pointer drags, row by
// row from the top, until the hidden pattern pops; then the next level.
// node forge/tools/record-video.ts 01-hypercasual/hc12-rinse-reveal 5412 01-hypercasual/hc12-rinse-reveal/tools/video-driver.js 18 "fresh=1&level=3&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|close)/i;
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
HTMLElement.prototype.setPointerCapture = () => {};
for (let i = 0; i < 200 && !window.__rinse; i++) await sleep(100);
const W = window.__rinse;
const canvas = document.getElementById("board");
const ev = (type, p) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: "mouse", isPrimary: true, clientX: p.x, clientY: p.y, buttons: type === "pointerup" ? 0 : 1, bubbles: true }));

for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1200);
for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}

/** Back-and-forth rows over the object's box (grid cells), top first. */
function rows(g) {
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
  for (let k = 0; k < g.inside.length; k++)
    if (g.inside[k]) {
      const i = k % g.w, j = Math.floor(k / g.w);
      x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
    }
  const pts = [];
  let flip = false;
  for (let y = y1 - 5; y > y0; y -= 11) {
    pts.push(flip ? [x1 + 2, y] : [x0 - 2, y], flip ? [x0 - 2, y] : [x1 + 2, y]);
    flip = !flip;
  }
  return { pts, len: (x1 - x0) * pts.length / 2 };
}

window.__videoRec = true;
const t0 = performance.now();
await sleep(400);
let washing = null;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(btn(/^next/i) ? 1800 : 300);
    btn(OK)?.click();
    await sleep(900);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (W.busy || !W.grid || W.lvl.won) { await sleep(80); continue; }
  if (washing === W.def) { await sleep(100); continue; }
  washing = W.def;
  const { pts } = rows(W.grid);
  const to = (p) => W.view.gridToClient(p[0], p[1]);
  // Speed: cells per second along each row.
  const speed = 95;
  ev("pointerdown", to(pts[0]));
  for (let s = 0; s + 1 < pts.length && W.def === washing && !W.lvl.won && !W.lvl.over; s++) {
    const a = pts[s], b = pts[s + 1];
    const ms = (Math.hypot(b[0] - a[0], b[1] - a[1]) / speed) * 1000;
    const st = performance.now();
    for (;;) {
      await frame();
      const u = Math.min(1, (performance.now() - st) / Math.max(1, ms));
      ev("pointermove", to([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]));
      if (u >= 1 || W.lvl.won) break;
    }
  }
  ev("pointerup", to(pts[pts.length - 1]));
  await sleep(300);
  // Whatever specks are left rinse off (the reveal plays).
  if (!W.lvl.won) W.clean();
}
