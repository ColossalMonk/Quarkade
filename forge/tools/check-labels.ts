// Checks that the level label in the HUD is never cut off ("Level ..."), in every language, at phone width.
// Also checks that no button in the top or bottom bar runs off the screen or overlaps its neighbour (hint button shown).
// Opens each game's dev server in headless Chrome, sets the label, lets the game's own resize code fit it, and
// measures the text to a fraction of a pixel.
//   node forge/tools/check-labels.ts [width=375] [hc08 hc09 ...]     (default: every game)
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../.."), base = join(root, "01-hypercasual");
const width = Number(process.argv[2] ?? 375), want = process.argv.slice(3);
const games = readdirSync(base).filter((g) => /^hc\d\d-/.test(g) && (!want.length || want.some((w) => g.startsWith(w))));
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T | null | undefined | false>, ms: number, what: string): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const v = await fn().catch(() => null);
    if (v) return v;
  }
  throw new Error("timeout: " + what);
}

const PROBE = `(async () => {
  const url = performance.getEntriesByType("resource").map((r) => r.name).find((n) => /core\\/i18n\\.ts/.test(n));
  const lab = document.getElementById("lvl-label");
  if (!url || !lab || !lab.textContent || !lab.getBoundingClientRect().width) return null;
  await document.fonts.ready;
  const I = await import(url), bad = [];
  let n = 0, smallest = 99;
  for (const L of ["en", "es", "pt", "fr", "de", "it", "ru", "tr", "id", "ja"]) for (const v of [8, 63, 88, 163, 200]) {
    I.setLanguage(L);
    lab.textContent = I.t("level", { n: v });
    window.dispatchEvent(new Event("resize"));
    const r = document.createRange();
    r.selectNodeContents(lab);
    n++;
    smallest = Math.min(smallest, parseFloat(getComputedStyle(lab).fontSize));
    if (r.getBoundingClientRect().width > lab.getBoundingClientRect().width + 0.02) bad.push(lab.textContent);
  }
  I.setLanguage("en");
  const hint = document.getElementById("btn-hint");
  if (hint) hint.hidden = false;
  const off = [], seen = {};
  for (const bar of ["hud-top", "hud-bottom"]) {
    const boxes = [...document.querySelectorAll("#" + bar + " button")].map((b) => [b.id || b.getAttribute("aria-label"), b.getBoundingClientRect()]).filter(([, b]) => b.width);
    seen[bar] = boxes.length;
    boxes.forEach(([name, b], i) => {
      if (b.left < 0 || b.right > innerWidth) off.push(name + " off screen " + Math.round(b.left) + "-" + Math.round(b.right));
      for (const [other, o] of boxes.slice(i + 1)) if (Math.min(b.right, o.right) - Math.max(b.left, o.left) > 0.5 && Math.min(b.bottom, o.bottom) - Math.max(b.top, o.top) > 0.5) off.push(name + " overlaps " + other);
    });
  }
  return { n, bad, smallest, off, seen: seen["hud-top"] + "+" + seen["hud-bottom"] };
})()`;

async function check(game: string, port: number, dbg: number): Promise<string> {
  const vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), join(base, game), "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore" });
  try {
    await until(async () => (await fetch(`http://localhost:${port}/`)).ok, 40000, "dev server");
    const target = await (await fetch(`http://127.0.0.1:${dbg}/json/new?about:blank`, { method: "PUT" })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const waiting = new Map<number, (v: any) => void>();
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      waiting.get(m.id)?.(m.result);
    };
    const send = (method: string, params: any = {}) => new Promise<any>((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
    await send("Emulation.setDeviceMetricsOverride", { width, height: 667, deviceScaleFactor: 2, mobile: false });
    await send("Page.navigate", { url: `http://localhost:${port}/?fresh=1&level=63` });
    const out = await until(async () => (await send("Runtime.evaluate", { expression: PROBE, awaitPromise: true, returnByValue: true })).result?.value, 60000, "the level label");
    ws.close();
    if (out.bad.length || out.off.length) bad++;
    return `${out.bad.length ? "CUT " : out.off.length ? "OFF " : "ok  "} ${game.padEnd(24)} ${out.n - out.bad.length}/${out.n} fit, smallest ${out.smallest}px, ${out.seen} buttons${out.off.length ? " (" + out.off.join(", ") + ")" : ""}${out.bad.length ? ": " + out.bad.join(", ") : ""}`;
  } catch (err) {
    bad++;
    return `FAIL ${game.padEnd(24)} ${String(err)}`;
  } finally {
    vite.kill();
  }
}

let bad = 0;
const profile = mkdtempSync(join(tmpdir(), "qk-labels-")), dbg = 9871;
const chrome = spawn(CHROME, [`--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, "--headless=new", "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
try {
  await until(async () => (await fetch(`http://127.0.0.1:${dbg}/json/version`)).ok, 20000, "Chrome");
  const queue = games.map((g, i) => ({ g, port: 5700 + i }));
  await Promise.all([0, 1, 2].map(async () => {
    for (let q = queue.shift(); q; q = queue.shift()) console.log(await check(q.g, q.port, dbg));
  }));
} finally {
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch { /* Chrome may still hold files; the temp folder is harmless */ }
}
process.exit(bad ? 1 : 0);
