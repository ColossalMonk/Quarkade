// In-page driver for forge/tools/record-video.ts: plays Marble Junction in real time with each level's tap plan (autoplay).
// node forge/tools/record-video.ts 01-hypercasual/hc09-marble-junction 5406 01-hypercasual/hc09-marble-junction/tools/video-driver.js 18 "fresh=1&level=42&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks)/i;
for (let i = 0; i < 200 && !window.__marble; i++) await sleep(100);
const M = window.__marble;

// Title screen -> Play / Continue.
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
// Clear unlock cards and tips, then restart the level so the run starts from the top with the plan on.
await clear();
const n = M.def.n;
const old = M.lvl;
void M.startLevel(n);
while (M.lvl === old) await sleep(0);
M.autoplay();
await clear();
window.__videoRec = true;
const t0 = performance.now();
while (performance.now() - t0 < seconds * 1000) {
  // Every new level: turn the tap plan on as soon as it exists.
  if (M.lvl && !M.lvl.auto && !M.lvl.won && !M.lvl.over) M.autoplay();
  if (modalOpen()) {
    // Let the win screen show; close anything else (a boost offer) at once.
    await sleep(btn(/^next/i) ? 1800 : 300);
    btn(OK)?.click();
    await sleep(300);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  await sleep(10);
}
