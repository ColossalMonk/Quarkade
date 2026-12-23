// In-page driver for forge/tools/record-video.ts: carves each bar with real pointer drags, a wide
// pass round the outline (the outside falls away in chunks), then a close one, then taps Done.
// node forge/tools/record-video.ts 01-hypercasual/hc11-shave-and-shape 5410 01-hypercasual/hc11-shave-and-shape/tools/video-driver.js 18 "fresh=1&level=14&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|close)/i;
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
// Synthetic pointers can't be captured; the game works without capture.
HTMLElement.prototype.setPointerCapture = () => {};
for (let i = 0; i < 200 && !window.__shave; i++) await sleep(100);
const S = window.__shave;
const canvas = document.getElementById("board");
const ev = (type, p) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: "mouse", isPrimary: true, clientX: p.x, clientY: p.y, buttons: type === "pointerup" ? 0 : 1, bubbles: true }));

for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1200);
const clear = async () => {
  for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
    const b = modalOpen() ? btn(OK) : null;
    const tip = tipEl();
    if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
    await sleep(150);
  }
};
await clear();

/** A ring round the shape where it is `d` cells outside the outline (grid cells). */
function ring(g, d) {
  let cx = 0, cy = 0, n = 0;
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.target[j * g.w + i]) (cx += i + 0.5), (cy += j + 0.5), n++;
  cx /= n;
  cy /= n;
  const pts = [];
  for (let a = 0; a <= 96; a++) {
    const ang = (a / 96) * Math.PI * 2 - Math.PI / 2;
    let r = 0;
    while (r < 400 && g.signedDist(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r) < d) r += 0.5;
    pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
  }
  return pts;
}

/** Drag through grid points over `ms` milliseconds, one move a frame. */
async function drag(pts, ms) {
  const to = (p) => S.view.gridToClient(p[0], p[1]);
  ev("pointerdown", to(pts[0]));
  const t0 = performance.now();
  for (;;) {
    await frame();
    const u = Math.min(1, (performance.now() - t0) / ms);
    const f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
    const p = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
    ev("pointermove", to(p));
    if (u >= 1) break;
  }
  ev("pointerup", to(pts[pts.length - 1]));
}

window.__videoRec = true;
const t0 = performance.now();
await sleep(400);
let carved = null;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(btn(/^next/i) ? 1800 : 300);
    btn(OK)?.click();
    await sleep(900);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (S.busy || !S.grid) { await sleep(80); continue; }
  if (carved !== S.def) {
    carved = S.def;
    const g = S.grid;
    await drag(ring(g, g.blade + 7), 2200);
    await sleep(450);
    await drag(ring(g, g.blade + 0.9), 2800);
    await sleep(700);
    document.getElementById("btn-done")?.click();
    await sleep(600);
    continue;
  }
  await sleep(150);
}
