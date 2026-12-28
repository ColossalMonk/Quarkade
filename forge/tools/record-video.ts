// Records a short gameplay video for portals (CrazyGames wants 15–20 s, 16:9 and 2:3, MP4, no sound).
//
//   node forge/tools/record-video.ts <game-dir> <port> <driver.js> [seconds] [query]
//
// Starts the game's Vite dev server, opens it in Chrome (headless) at 1920x1080 and 1080x1620,
// runs the driver script in the page (it plays the game through the dev hooks), captures the
// page with the DevTools screencast and encodes 30 fps H.264 MP4s into <game>/press/video-*.mp4.
//
// The driver is a JS file whose body runs as an async function in the page with `sleep(ms)` and
// `seconds` in scope; it should keep playing until `seconds` have passed.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const [gameArg, portArg, driverArg, secArg, queryArg] = process.argv.slice(2);
if (!gameArg || !portArg || !driverArg) {
  console.error("usage: record-video.ts <game-dir> <port> <driver.js> [seconds] [query]");
  process.exit(1);
}
const root = resolve(import.meta.dirname, "../..");
const game = resolve(root, gameArg);
const port = Number(portArg);
const seconds = Number(secArg ?? 18);
const query = queryArg ?? "fresh=1";
const driver = readFileSync(resolve(driverArg), "utf8");
const only = process.env.ONLY; // "landscape" or "portrait"
// STEP=1 records frame by frame: the page's clocks only move when the recorder says so (1/30 s per picture),
// so the video is smooth however busy the PC is. Timers, animation frames and CSS animations all follow.
const step = !!process.env.STEP;
const FPS = 30;
const STEP_CLOCKS = `(() => {
  let now = 1000, id = 1; const d0 = Date.now(), real = window.setTimeout.bind(window);
  let timers = [], frames = [];
  performance.now = () => now; Date.now = () => Math.round(d0 + now);
  window.requestAnimationFrame = (f) => (frames.push({ id: ++id, f }), id);
  window.cancelAnimationFrame = (n) => { frames = frames.filter((x) => x.id !== n); };
  const add = (f, ms, every, a) => (timers.push({ id: ++id, f, at: now + Math.max(1, Number(ms) || 0), every, a }), id);
  window.setTimeout = (f, ms, ...a) => add(f, ms, 0, a);
  window.setInterval = (f, ms, ...a) => add(f, ms, Math.max(1, Number(ms) || 0), a);
  window.clearTimeout = window.clearInterval = (n) => { timers = timers.filter((x) => x.id !== n); };
  const settle = async () => { for (let i = 0; i < 12; i++) await null; };
  const go = (f, ...a) => { try { typeof f === "function" && f(...a); } catch (e) { console.error(e); } };
  window.__vstep = async (ms) => {
    for (let half = 0; half < 2; half++) {
      const end = now + ms / 2;
      for (;;) {
        const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!t) break;
        now = Math.max(now, t.at);
        if (t.every) t.at += t.every; else timers = timers.filter((x) => x !== t);
        go(t.f, ...t.a);
        await settle();
      }
      now = end;
      const run = frames; frames = [];
      for (const x of run) go(x.f, now);
      await settle();
    }
    for (const a of document.getAnimations()) {
      if (a.playState === "finished") continue;
      a.pause();
      const end = a.effect ? a.effect.getComputedTiming().endTime : 0, at = Number(a.currentTime || 0) + ms;
      if (at >= end) a.finish(); else a.currentTime = at;
    }
    await new Promise((r) => real(r, 0));
    return [window.__videoRec, window.__videoDone];
  };
})()`;

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sizes = [
  { name: "landscape", w: 1920, h: 1080 },
  { name: "portrait", w: 1080, h: 1620 },
].filter((s) => !only || s.name === only);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitHttp(url: string, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await sleep(300);
  }
  throw new Error("timeout waiting for " + url);
}

class Cdp {
  ws!: WebSocket;
  id = 0;
  pending = new Map<number, { res: (v: any) => void; rej: (e: any) => void }>();
  handlers: ((m: any) => void)[] = [];
  async open(url: string) {
    this.ws = new WebSocket(url);
    await new Promise<void>((res, rej) => {
      this.ws.onopen = () => res();
      this.ws.onerror = (e) => rej(e);
    });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id)!;
        this.pending.delete(m.id);
        if (m.error) p.rej(new Error(JSON.stringify(m.error)));
        else p.res(m.result);
      } else for (const h of this.handlers) h(m);
    };
  }
  send(method: string, params: any = {}, sessionId?: string): Promise<any> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
}

async function recordOne(size: { name: string; w: number; h: number }, dbgPort: number): Promise<void> {
  const ver = await (await fetch(`http://127.0.0.1:${dbgPort}/json/version`)).json();
  const cdp = new Cdp();
  await cdp.open(ver.webSocketDebuggerUrl);
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m: string, p: any = {}) => cdp.send(m, p, sessionId);
  await s("Page.enable");
  await s("Runtime.enable");
  const dsf = Number(process.env.DSF ?? 2);
  await s("Emulation.setDeviceMetricsOverride", { width: Math.round(size.w / dsf), height: Math.round(size.h / dsf), deviceScaleFactor: dsf, mobile: false });
  cdp.handlers.push((m) => {
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error")
      console.log("  [page error]", m.params.args.map((a: any) => a.value ?? a.description).join(" "));
    if (m.method === "Runtime.exceptionThrown") console.log("  [page exception]", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  });
  if (step) await s("Page.addScriptToEvaluateOnNewDocument", { source: STEP_CLOCKS });
  await s("Page.navigate", { url: `http://localhost:${port}/?${query}` });
  await sleep(4000);

  const dir = join(tmpdir(), `qk-video-${process.pid}-${size.name}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames: { t: number; file: string }[] = [];
  let recording = false;
  cdp.handlers.push((m) => {
    if (m.method !== "Page.screencastFrame" || m.sessionId !== sessionId) return;
    void s("Page.screencastFrameAck", { sessionId: m.params.sessionId });
    if (!recording) return;
    const file = join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(m.params.data, "base64"));
    frames.push({ t: m.params.metadata.timestamp, file });
  });

  // Setup phase of the driver (optional): window.__videoSetup is awaited before recording.
  const body = `(async () => { const sleep = (ms) => new Promise(r => setTimeout(r, ms)); const seconds = ${seconds};
    const __phase = { setup: true }; window.__videoPhase = __phase;
    ${driver}
  })()`;
  if (!step) await s("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: size.w, maxHeight: size.h, everyNthFrame: 1 });
  // The driver signals the start of the recorded part by setting window.__videoRec = true.
  await s("Runtime.evaluate", { expression: "window.__videoRec = false; window.__videoDone = false;" });
  const run = s("Runtime.evaluate", {
    expression: body + ".then(() => { window.__videoDone = true; }, (e) => { window.__videoDone = true; console.error('driver failed', e && e.stack || e); })",
    awaitPromise: false,
  });
  await run;
  const t0 = Date.now();
  while (Date.now() - t0 < (seconds + 60) * 1000 * (step ? 6 : 1)) {
    const expression = step ? `window.__vstep(${1000 / FPS})` : "[window.__videoRec, window.__videoDone]";
    const r = await s("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: step });
    const [rec, done] = r.result.value;
    if (rec && !recording) recording = true;
    if (done) break;
    if (step) {
      if (rec) {
        const shot = await s("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true });
        const file = join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
        writeFileSync(file, Buffer.from(shot.data, "base64"));
        frames.push({ t: frames.length / FPS, file });
      } else await sleep(8); // Loading and the level worker run on real time.
      continue;
    }
    await sleep(100);
  }
  if (!step) await s("Page.stopScreencast");
  await cdp.send("Target.closeTarget", { targetId });
  cdp.ws.close();
  if (frames.length < 10) throw new Error(`${size.name}: only ${frames.length} frames captured`);

  // Frames arrive only when the page changes; hold each one until the next.
  const lines = ["ffconcat version 1.0"];
  for (let i = 0; i < frames.length; i++) {
    const dur = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.5;
    lines.push(`file '${frames[i].file.replace(/\\/g, "/")}'`, `duration ${Math.max(0.001, dur).toFixed(4)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file.replace(/\\/g, "/")}'`);
  const list = join(dir, "list.ffconcat");
  writeFileSync(list, lines.join("\n"));
  const span = frames[frames.length - 1].t - frames[0].t;
  const out = join(game, "press", `video-${size.name}.mp4`);
  const ff = spawnSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list,
      "-vf", `scale=${size.w}:${size.h}:flags=lanczos,fps=30,format=yuv420p`,
      "-t", "20", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", out],
    { stdio: "inherit" },
  );
  if (ff.status !== 0) throw new Error("ffmpeg failed");
  console.log(`  ${size.name}: ${frames.length} frames over ${span.toFixed(1)} s (${(frames.length / span).toFixed(1)} fps captured) -> ${out}`);
  rmSync(dir, { recursive: true, force: true });
}

let vite: ChildProcess | null = null;
let chrome: ChildProcess | null = null;
const profile = join(tmpdir(), `qk-video-chrome-${process.pid}`);
try {
  vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), game, "--port", String(port), "--strictPort"], {
    cwd: root,
    stdio: "ignore",
  });
  await waitHttp(`http://localhost:${port}/`, 30000);
  const dbgPort = 9300 + (port % 600);
  chrome = spawn(CHROME, [
    `--remote-debugging-port=${dbgPort}`,
    `--user-data-dir=${profile}`,
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    "--mute-audio",
    "--autoplay-policy=no-user-gesture-required",
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
    "--use-angle=d3d11",
    "--window-size=1920,1620",
    "about:blank",
  ], { stdio: "ignore" });
  await waitHttp(`http://127.0.0.1:${dbgPort}/json/version`, 20000);
  if (!existsSync(join(game, "press"))) mkdirSync(join(game, "press"));
  for (const size of sizes) {
    console.log(`recording ${size.name} ${size.w}x${size.h} ...`);
    await recordOne(size, dbgPort);
  }
} finally {
  chrome?.kill();
  vite?.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Chrome may still hold files; the temp folder is harmless */ }
}
process.exit(0);
