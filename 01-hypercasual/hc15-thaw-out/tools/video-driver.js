// In-page driver for forge/tools/record-video.ts: holds each joint of the level's own plan with a real
// pointer (so the preview shows), lets go to strike, waits for the ice to fall, then the next block.
// node forge/tools/record-video.ts 01-hypercasual/hc15-thaw-out 5418 01-hypercasual/hc15-thaw-out/tools/video-driver.js 18 "fresh=1&level=33&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|close)/i;
HTMLElement.prototype.setPointerCapture = () => {};
for (let i = 0; i < 200 && !window.__thaw; i++) await sleep(100);
const T = window.__thaw;
const canvas = document.getElementById("board");
const ev = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y, buttons: type === "pointerup" ? 0 : 1, bubbles: true }));

for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1200);
for (let quiet = 0, i = 0; quiet < 8 && i < 80; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}

// Lantern and compass are home already, so the clip opens on the penguin.
T.museum.add("lantern", 3);
T.museum.add("compass", 3);
await T.startLevel(T.def.n);
await sleep(600);

window.__videoRec = true;
const t0 = performance.now();
await sleep(500);
let def = null, k = 0;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(btn(/^next/i) ? 1300 : 300);
    btn(OK)?.click();
    await sleep(700);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (T.def !== def) { def = T.def; k = 0; }
  if (!def || T.view.busy || k >= def.plan.length) { await sleep(80); continue; }
  const { x, y } = T.view.jointToClient(def.plan[k]);
  ev("pointerdown", x, y);
  await sleep(550);
  ev("pointerup", x, y);
  k++;
  await sleep(350);
}
