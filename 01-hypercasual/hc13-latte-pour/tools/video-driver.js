// In-page driver for forge/tools/record-video.ts: pours each order card's own script with real
// pointer drags at real speed (presses, lifts, wiggles, pull-throughs), taps Serve, then the next.
// node forge/tools/record-video.ts 01-hypercasual/hc13-latte-pour 5414 01-hypercasual/hc13-latte-pour/tools/video-driver.js 18 "fresh=1&level=9&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.classList.contains("show") && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|close)/i;
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
HTMLElement.prototype.setPointerCapture = () => {};
for (let i = 0; i < 200 && !window.__latte; i++) await sleep(100);
const L = window.__latte;
const { strokeAt } = await import("/src/logic/pour.ts");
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

window.__videoRec = true;
const t0 = performance.now();
await sleep(500);
let poured = null;
while (performance.now() - t0 < seconds * 1000) {
  if (modalOpen()) {
    await sleep(btn(/^next/i) ? 2000 : 300);
    btn(OK)?.click();
    await sleep(1000);
    continue;
  }
  const tip = tipEl();
  if (tip) { tip.click(); await sleep(250); continue; }
  if (L.busy || !L.sim || L.lvl.won || poured === L.def) { await sleep(100); continue; }
  poured = L.def;
  const def = L.def;
  const to = (x, y) => L.view.cupToClient(x * def.r, y * def.r);
  await sleep(500);
  for (const k of def.script) {
    if (L.def !== def || L.lvl.won || L.lvl.over) break;
    if (k.kind === "lift") { const lt = L.sim.time; while (L.sim.time - lt < k.dur + 0.06) await frame(); continue; }
    // Etching: move to the toothpick first (the Etch button), like a player would.
    if (k.kind === "etch" && L.lvl.phase === "pour") { document.getElementById("btn-serve")?.click(); await sleep(400); }
    if (k.jug && !L.lvl.jug) { document.getElementById("btn-jug")?.click(); await sleep(250); }
    if (!k.jug && L.lvl.jug) { document.getElementById("btn-jug")?.click(); await sleep(250); }
    const p0 = to(...strokeAt(k, 0));
    ev("pointerdown", p0);
    // Time strokes by the game's own clock (it skips time on slow frames), like a player watching.
    const st = L.sim.time;
    for (;;) {
      await frame();
      const t = Math.min(k.dur, L.sim.time - st);
      ev("pointermove", to(...strokeAt(k, t)));
      if (t >= k.dur) break;
    }
    ev("pointerup", to(...strokeAt(k, k.dur)));
    await sleep(40);
  }
  await sleep(700);
  if (!L.lvl.won && !L.lvl.over) document.getElementById("btn-serve")?.click();
}
