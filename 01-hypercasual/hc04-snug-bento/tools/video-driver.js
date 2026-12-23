// In-page driver for forge/tools/record-video.ts: plays Snug Bento with real pointer drags at a human pace.
// node forge/tools/record-video.ts 01-hypercasual/hc04-snug-bento 5396 01-hypercasual/hc04-snug-bento/tools/video-driver.js 18 "fresh=1&level=32&coins=400"
const visible = (el) => !!el && el.offsetParent !== null;
const btn = (re) => [...document.querySelectorAll("button")].find((b) => visible(b) && re.test(b.innerText.trim()));
const modalOpen = () => [...document.querySelectorAll("#modal-root > *")].some(visible);
const tipEl = () => [...document.querySelectorAll(".coach-tip, .coach-card")].find((e) => visible(e) && e.innerText.trim().length > 0);
const OK = /^(got it|ok|next|continue|keep|claim|play|thanks|serve)/i;
const canvas = document.getElementById("board");
const ptr = (type, p) =>
  canvas.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, button: 0, buttons: type === "pointerup" ? 0 : 1 }));

// Title screen -> Play / Continue (the dev server can be slow to compile on a cold start).
for (let i = 0; i < 300 && !window.__snug; i++) await sleep(100);
const S = window.__snug;
for (let i = 0; i < 200 && !btn(/play|continue/i); i++) await sleep(100);
btn(/play|continue/i)?.click();
await sleep(1500);
// Clear unlock cards and tips before recording.
for (let quiet = 0, i = 0; quiet < 12 && i < 120; i++) {
  const b = modalOpen() ? btn(OK) : null;
  const tip = tipEl();
  if (b) { b.click(); quiet = 0; } else if (tip) { tip.click(); quiet = 0; } else quiet++;
  await sleep(150);
}

// One piece: turn / squish it in the tray to the solution's shape, then drag it into place.
async function playPiece(i) {
  const B = S.board, V = S.view, sol = S.def.sol[i];
  if (B.pieces[i].s && B.shape[i] !== sol.s) {
    const p = V.pieceClient(i);
    ptr("pointerdown", p);
    await sleep(90);
    ptr("pointerup", p);
    await sleep(320);
  }
  for (let k = 0; k < 4 && B.rot[i] !== sol.r; k++) {
    S.tapPiece(i);
    await sleep(260);
  }
  await sleep(120);
  const from = V.pieceClient(i);
  const c0 = V.pieces[i].cells[0] ?? [0, 0];
  const to = V.cellClient(sol.x + c0[0], sol.y + c0[1]);
  ptr("pointerdown", from);
  const steps = 16;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
    ptr("pointermove", { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
    await sleep(28);
  }
  await sleep(80);
  ptr("pointerup", to);
}

window.__videoRec = true;
const t0 = performance.now();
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
  if (S.busy) { await sleep(100); continue; }
  const B = S.board;
  // Next piece still in the tray, biggest first.
  const todo = B.pieces.map((p, i) => i).filter((i) => !B.at[i] && S.def.sol[i]);
  if (!todo.length) { await sleep(200); continue; }
  todo.sort((a, b) => B.pieces[b].c.length - B.pieces[a].c.length);
  await playPiece(todo[0]);
  await sleep(450);
}
