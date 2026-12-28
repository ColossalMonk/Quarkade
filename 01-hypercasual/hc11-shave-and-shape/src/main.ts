// Shave & Shape: game controller. Carving grid + soap view + forge UI shell + coach + platform
// (ads, saves). A drag shaves the bar: every pointer sample stamps the blade along the segment from
// the last one; chips crack the bar, loose pieces drop, and the match % sets the stars.

import "./style.css";
import { Platform } from "../../../forge/src/platform/platform.ts";
import { SaveSlot } from "../../../forge/src/core/save.ts";
import { Loop } from "../../../forge/src/core/loop.ts";
import { haptic, setHapticsEnabled } from "../../../forge/src/core/haptics.ts";
import { registerStrings, detectLanguage, setLanguage, t } from "../../../forge/src/core/i18n.ts";
import { Rng, seedOf, utcDayKey } from "../../../forge/src/core/rng.ts";
import { Music } from "../../../forge/src/core/music.ts";
import { Ui, starsRow, para } from "../../../forge/src/ui/ui.ts";
import { Coach, showHowToPlay, tipsUpTo } from "../../../forge/src/ui/coach.ts";
import { AdBudget, interstitialDue } from "../../../forge/src/ui/ads.ts";
import { buyCard } from "../../../forge/src/ui/buy-card.ts";
import { showDailyCard as forgeDailyCard, recordDailyWin, currentStreak } from "../../../forge/src/ui/daily.ts";
import { showShop as forgeShowShop } from "../../../forge/src/ui/shop.ts";
import { showSettings as forgeShowSettings } from "../../../forge/src/ui/settings.ts";
import type { LevelDef } from "./logic/level.ts";
import { INTRO } from "./logic/level.ts";
import { Grid } from "./logic/grid.ts";
import type { Chunk, Snapshot } from "./logic/grid.ts";
import { sideDef, tagOf } from "./logic/generator.ts";
import { resolveShape } from "./logic/shapes.ts";
import { getDaily, getLevel } from "./game/levels.ts";
import { ShelfProgress, nextShelf, shelfOpen } from "./game/shelf.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, shelfRewards } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { SHELVES, SHELF_STARS } from "./data/shelves.ts";
import { CHARMS, SOAPS, soapType } from "./data/soaps.ts";
import type { SoapType } from "./data/soaps.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { CELL, SoapView } from "./view/soap.ts";
import { drawShelf, drawWrapped } from "./view/draw.ts";
import { Sfx, SPA_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["guide"];
/** Touch: the cut point sits this far above the finger (px). */
const TOUCH_OFFSET = 64;
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, SPA_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let shelf!: ShelfProgress;
let view!: SoapView;
let def!: LevelDef;
let grid: Grid | null = null;
let soap!: SoapType;
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;
let paused = false;

interface LevelState {
  cracks: number;
  capped: boolean;
  /** Played on after a mend ad (★ only). */
  mended: boolean;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  won: boolean;
  over: boolean;
  mendAds: number;
  steadyLeft: number;
  guide: boolean;
  /** Before the last stroke (the Sponge). */
  lastSnap: { grid: Snapshot; cracks: number; marks: Uint8Array | null } | null;
  /** Before the stroke that cracked last (the mend). */
  crackSnap: { grid: Snapshot; cracks: number; marks: Uint8Array | null } | null;
  doneShown: boolean;
  /** Turn the bar: 0 carving the front, 1 the side. */
  phase: number;
  /** The front's match (Turn the bar). */
  match1: number;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

interface Stroke {
  id: number;
  touch: boolean;
  last: { x: number; y: number } | null;
  bounced: boolean;
  removed: number;
  snap: { grid: Snapshot; cracks: number; marks: Uint8Array | null };
}
let stroke: Stroke | null = null;
let lastTick = 0;
let lastNick = 0;
let lastClink = 0;

const ads = new AdBudget({
  perLevel: ECONOMY.rewardedPerLevel,
  perDay: ECONOMY.rewardedPerDay,
  item: (id) => {
    const pu = POWER_UPS.find((p) => p.id === id);
    return pu ? { perLevel: pu.adsPerLevel, perDay: pu.adsPerDay } : undefined;
  },
});

// ---------------------------------------------------------------- helpers

const d = () => save.data;
const toast = (m: string, ms?: number) => ui.toast(m, ms);
const button = (label: string, cls: string, fn: () => void, disabled = false) => ui.button(label, cls, fn, disabled);

function rollDay(): void {
  const key = utcDayKey();
  if (d().day.key !== key) {
    d().day = { key, rewarded: 0, byItem: {} };
    save.touch();
  }
}

function puInfo(id: PowerUpId) {
  return POWER_UPS.find((p) => p.id === id)!;
}

function isUnlocked(id: PowerUpId): boolean {
  if (playMode === "daily") return DAILY_POWER_UPS.includes(id) && (d().level >= puInfo(id).unlockLevel || d().gifted[id]);
  return def.n >= puInfo(id).unlockLevel || d().gifted[id];
}

function unlockAudio(): void {
  sfx.synth.unlock();
  if (d().settings.music) music.start();
}

/** The level's match: on a turned bar, the front's and the side's averaged. */
function match(): number {
  if (!grid) return 0;
  return lvl?.phase === 1 ? (lvl.match1 + grid.match) / 2 : grid.match;
}

function currentStars(): number {
  const s = starsFor(match(), lvl.capped, lvl.mended);
  return lvl.easier ? Math.min(1, s) : s;
}

function wrapColours(): [string, string, string] {
  return cosmetic(d().cosmetics.wrap).wrap ?? ["#c9a274", "#b88f5f", "#e8403a"];
}

/** The soap type a shelf soap shows on the shelf (a steady colour per soap). */
function shelfSoapOf(id: string): SoapType {
  return SOAPS[seedOf(id, "shelf-soap") % SOAPS.length];
}

// ---------------------------------------------------------------- HUD

function fitLabel(el: HTMLElement, min = 10): void {
  el.style.fontSize = "";
  let size = parseFloat(getComputedStyle(el).fontSize) || 20;
  // scrollWidth rounds to whole pixels; half a pixel too much is enough for an ellipsis.
  const text = document.createRange();
  text.selectNodeContents(el);
  const tooWide = () => el.scrollWidth > el.clientWidth || text.getBoundingClientRect().width > el.getBoundingClientRect().width + 0.01;
  while (tooWide() && size > min) {
    size -= 1;
    el.style.fontSize = `${size}px`;
  }
}

function renderHud(): void {
  $("lvl-label").textContent = playMode === "daily" ? t("dailyShort") : t("level", { n: def.n });
  fitLabel($("lvl-label"));
  const tag = $("lvl-tag");
  tag.className = "";
  const finishing = playMode === "levels" && shelf.has(def.shape) && shelf.filled[def.shape] === undefined && shelf.count === shelf.soaps.length - 1;
  tag.textContent =
    playMode === "daily"
      ? utcDayKey()
      : def.turn
        ? `${t(lvl.phase ? "phaseSide" : "phaseFront")} ${lvl.phase + 1}/2`
      : finishing
        ? t("tag_finishing")
        : def.tag === "showpiece"
          ? t("tag_showpiece")
          : def.tag === "grand"
            ? t("tag_grand")
            : def.tag === "breather"
              ? t("tag_breather")
              : t(`shape_${def.shape}`) !== `shape_${def.shape}`
                ? t(`shape_${def.shape}`)
                : "";
  if (def.tag === "breather") tag.classList.add("breather");
  if (finishing) tag.classList.add("finishing");
  $("coin-count").textContent = String(d().coins);
  renderMatch();
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🧼 ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  $("btn-pause").querySelector(".ic")!.textContent = paused ? "▶" : "⏸";
  $("btn-done").textContent = `✓ ${t("done")}`;
  renderPowerups();
}

/** The live parts: match bar, cracks, stars, the Done button and timers. */
function renderMatch(): void {
  const m = match();
  const pct = Math.floor(m * 1000) / 10;
  const fill = $("match-fill");
  fill.style.width = `${Math.max(0, Math.min(100, m * 100))}%`;
  fill.classList.toggle("pass", m >= ECONOMY.starAt[0]);
  $("match-num").textContent = `${pct.toFixed(pct >= 99.95 ? 0 : 1)}%`;
  const left = ECONOMY.cracks - lvl.cracks;
  $("cracks").textContent = "🧼".repeat(Math.max(0, left)) + "💥".repeat(Math.min(ECONOMY.cracks, lvl.cracks));
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  const parts: string[] = [];
  if (lvl.steadyLeft > 0) parts.push(`🖐 ${Math.ceil(lvl.steadyLeft)}`);
  if (lvl.guide) parts.push("📐");
  const fx = parts.join(" ");
  if ($("effects").textContent !== fx) $("effects").textContent = fx;
  const showDone = m >= ECONOMY.starAt[0] && !lvl.won && !lvl.over;
  $("btn-done").hidden = !showDone;
  if (showDone && !lvl.doneShown) {
    lvl.doneShown = true;
    if (def.n === 6 && playMode === "levels") coach.tip(t("tip_6"), { point: () => doneClient() });
  }
}

function doneClient(): { x: number; y: number } | null {
  const b = $("btn-done");
  if (b.hidden) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function renderPowerups(): void {
  const wrap = $("powerups");
  if (!wrap.childElementCount) {
    for (const pu of POWER_UPS) {
      const b = document.createElement("button");
      b.className = "pu";
      b.dataset.id = pu.id;
      b.innerHTML = `<span class="ic">${pu.icon}</span><b></b>`;
      b.addEventListener("click", () => void onPowerUp(pu.id));
      wrap.append(b);
    }
  }
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-pause", "pause"], ["btn-restart", "restart"], ["mini-display-btn", "shelves"], ["side-display-btn", "shelves"]]) {
    document.getElementById(elId)?.setAttribute("aria-label", t(key));
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as PowerUpId;
    b.setAttribute("aria-label", t(`pu_${id}`));
    const unlocked = isUnlocked(id);
    const badge = b.querySelector("b")!;
    b.classList.toggle("locked", !unlocked);
    b.classList.toggle("active", (id === "guide" && lvl.guide) || (id === "steady" && lvl.steadyLeft > 0));
    badge.className = "";
    if (!unlocked) badge.textContent = "🔒";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function shelfHtml(full: boolean): string {
  const sh = SHELVES[shelf.shelf];
  const pct = Math.round((100 * shelf.count) / shelf.soaps.length);
  const nextId = shelf.next;
  const next = nextId ? resolveShape(nextId) : null;
  if (!full) return `<span class="ic">${next?.icon ?? sh.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${shelf.count}/${shelf.soaps.length}</span>`;
  return `<div class="display-full"><div class="head"><span>${sh.icon}</span><span>${t(`shelf_${sh.id}`)}${shelf.encore ? ` · ${t("encore")}` : ""}</span></div><div class="row"><span class="ic">${next?.icon ?? "✨"}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${shelf.count}/${shelf.soaps.length}</span></div></div>`;
}

function redrawShelf(): void {
  $("mini-display-btn").innerHTML = shelfHtml(false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = shelfHtml(true);
    const next = shelf.next;
    $("side-sub").textContent = `${t("shelfProgress", { done: shelf.count, total: shelf.soaps.length })}${next ? ` · ${t("shelfNext", { soap: t(`shape_${next}`) })}` : ""}`;
    $("side-stars").textContent = t("totalStars", { n: d().totalStars });
  }
}

// ---------------------------------------------------------------- ads + buying

function canWatchAd(item: string): boolean {
  return ads.can(item, d().day, platform.rewardedAvailable);
}

async function watchAd(item: string): Promise<boolean> {
  sfx.synth.setHostSuspended(true);
  const ok = await platform.rewarded();
  sfx.synth.setHostSuspended(false);
  if (ok) {
    ads.record(item, d().day);
    save.touch();
  } else toast(t("adUnavailable"));
  return ok;
}

async function acquire(item: PowerUpId): Promise<boolean> {
  const adOk = canWatchAd(item);
  const granted = await buyCard(ui, {
    icon: puInfo(item).icon,
    title: t("buyTitle", { name: t(`pu_${item}`) }),
    desc: t(`pu_${item}_desc`),
    price: puInfo(item).price,
    coins: () => d().coins,
    spend: (n) => (d().coins -= n),
    canWatchAd: adOk,
    limitReached: !adOk && platform.rewardedAvailable && ads.levelCapReached,
    watchAd: () => watchAd(item),
    grant: () => {
      d().inv[item] += 1;
      save.touch();
    },
    onCoinSound: () => sfx.coin(),
  });
  renderHud();
  return granted;
}

// ---------------------------------------------------------------- level flow

function freshLevelState(easier: boolean, freeHint: boolean): LevelState {
  ads.newLevel();
  return { cracks: 0, capped: false, mended: false, easier, freeHint, touched: false, won: false, over: false, mendAds: 0, steadyLeft: 0, guide: false, lastSnap: null, crackSnap: null, doneShown: false, phase: 0, match1: 0 };
}

/** Which soap type this level uses: the tutorial's own, a newly won one, or one the player owns. */
function pickSoap(level: LevelDef): SoapType {
  if (playMode === "daily" || level.n <= 20 || level.tag === "custom") return soapType(level.soap);
  const fresh = d().newSoaps?.shift();
  if (fresh) {
    save.touch();
    setTimeout(() => toast(t("newSoap", { name: t(`scent_${fresh}`) }), 3500), 400);
    return soapType(fresh);
  }
  const owned = SOAPS.filter((s) => d().cosmetics.owned.includes(`scent_${s.id}`));
  return owned[new Rng(seedOf(level.n, "soap", owned.length)).int(0, owned.length - 1)] ?? SOAPS[0];
}

function setupLevel(level: LevelDef, easier: boolean): void {
  def = level;
  if (easier) def = { ...def, band: def.band + 2, fill: Math.min(0.88, def.fill + 0.08) };
  grid = new Grid(def);
  soap = pickSoap(def);
  view.applySoap(soap);
  view.build(grid, def);
  stroke = null;
  paused = false;
}

/** The shelf soap a normal level n should carve (null: let the generator choose). */
function wantedShape(n: number, skip?: string): string | undefined {
  // Intro levels pick a shape that suits their special (the mirror blade needs a symmetric one).
  if (n <= 20 || tagOf(n) !== "normal" || (Object.values(INTRO) as number[]).includes(n)) return undefined;
  return shelf.soaps.find((s) => shelf.filled[s.id] === undefined && s.id !== skip)?.id;
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const shape = wantedShape(n);
  const level = opts.override ? { ...opts.override, n } : await getLevel(n, shape, wantedShape(n + 1, shape));
  setupLevel(level, !!opts.easier);
  platform.levelStart();
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  busy = false;
  coach.clear();
  for (const pu of POWER_UPS) {
    if (n >= pu.unlockLevel && !d().gifted[pu.id]) {
      d().gifted[pu.id] = true;
      d().inv[pu.id] += ECONOMY.freeOnUnlock;
      save.touch();
      coach.unlock(pu.icon, t(`pu_${pu.id}`), t(`pu_${pu.id}_desc`), ECONOMY.freeOnUnlock, $("powerups").querySelector<HTMLElement>(`[data-id="${pu.id}"]`));
    }
  }
  const firstTry = (restarts.get(n) ?? 0) === 0;
  if (EN[`tip_${n}`] && firstTry && n !== 6) coach.tip(t(`tip_${n}`), { point: introPoint(n) });
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) coach.tip(t("freeHint"));
  renderHud();
  redrawShelf();
  if (started && (def.tag === "showpiece" || def.tag === "grand") && !lvl.easier && firstTry && n > 20) await offerBoost();
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const g = grid;
  if (!g) return undefined;
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n || lvl.touched ? null : fn());
  const at = (x: number, y: number) => live(() => view.gridToClient(x, y));
  if (n === 1) return at(g.w / 2, g.pad + def.bar.h - 6);
  if (n === 4) return at(g.pad + 10, g.pad + def.bar.h / 2);
  if (n === INTRO.charms && g.charms[0]) return at(g.charms[0].x, g.charms[0].y);
  if (n === INTRO.pumice && def.pumice[0]) return at(g.pad + def.pumice[0][0], g.pad + def.pumice[0][1]);
  if (n === INTRO.mirror && g.axis !== null) return at(g.axis, g.pad + def.bar.h * 0.85);
  return undefined;
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [6, 9, 10]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🧼", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">📐</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    lvl.guide = true;
    view.setGuide(true);
    sfx.power();
    renderHud();
  }
}

function markTouched(): void {
  if (!lvl.touched) {
    lvl.touched = true;
    platform.gameplayStart();
    coach.stopPointing();
  }
}

function playable(): boolean {
  return !!grid && !busy && !inModal && !lvl.won && !lvl.over && !paused;
}

// ---------------------------------------------------------------- carving

function snap(): { grid: Snapshot; cracks: number; marks: Uint8Array | null } {
  return { grid: grid!.snapshot(), cracks: lvl.cracks, marks: view.marksSnapshot() };
}

function cutPoint(e: PointerEvent, touch: boolean): { x: number; y: number } | null {
  return view.clientToGrid(e.clientX, e.clientY - (touch ? TOUCH_OFFSET : 0));
}

function bladeState(p: { x: number; y: number }): "free" | "band" | "deep" | "guard" {
  if (lvl.steadyLeft > 0 || stroke?.bounced) return "guard";
  return grid!.bladeState(p.x, p.y);
}

/** Carve from the stroke's last point to p, in steps no longer than the blade. */
function carveTo(p: { x: number; y: number }): void {
  const g = grid!;
  const s = stroke!;
  const from = s.last ?? p;
  const dist = Math.hypot(p.x - from.x, p.y - from.y);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, g.blade * 0.8)));
  let px = from.x, py = from.y;
  let removed = 0;
  let chunks: Chunk[] = [];
  for (let k = 1; k <= steps; k++) {
    const nx = from.x + ((p.x - from.x) * k) / steps, ny = from.y + ((p.y - from.y) * k) / steps;
    const res = g.stamp(px, py, nx, ny, s.bounced || lvl.steadyLeft > 0);
    removed += res.removed;
    if (res.chunks.length) chunks = chunks.concat(res.chunks);
    const now = performance.now();
    if (res.nick && now - lastNick > 120) {
      lastNick = now;
      sfx.nick();
    }
    if (res.pumice && now - lastClink > 150) {
      lastClink = now;
      sfx.clink();
    }
    if (res.crack && res.chipAt) {
      s.bounced = true;
      onCrack(res.chipAt);
      if (lvl.over) break;
    }
    px = nx;
    py = ny;
  }
  s.last = p;
  s.removed += removed;
  if (removed > 0) {
    markTouched();
    sfx.shave(removed);
    const now = performance.now();
    if (now - lastTick > 70) {
      lastTick = now;
      haptic("tick");
    }
    const dx = p.x - from.x, dy = p.y - from.y;
    const dl = Math.hypot(dx, dy) || 1;
    if (Math.random() < Math.min(0.9, removed / 25)) view.spawnCurls(p.x, p.y, removed > 60 ? 2 : 1, dx / dl, dy / dl);
  }
  if (chunks.length) onChunks(chunks);
  view.showBlade(p.x, p.y, bladeState(p));
  renderMatch();
  if (!lvl.won && !lvl.over && g.leftover === 0) void finish();
}

function onChunks(chunks: Chunk[]): void {
  view.dropChunks(chunks);
  const size = chunks.reduce((a, c) => a + c.cells.length, 0);
  if (size > 20) {
    sfx.thunk(size);
    haptic("medium");
  }
  for (const ch of chunks)
    for (const ci of ch.charms) {
      const charm = grid!.charms[ci];
      if (charm.chipped) toast(t("charmChipped"));
      else {
        d().coins += ECONOMY.charmCoins;
        d().charms[charm.kind] = (d().charms[charm.kind] ?? 0) + 1;
        save.touch();
        sfx.sparkle();
        toast(`${CHARMS[charm.kind].icon} ${t("charmFree", { n: ECONOMY.charmCoins })}`);
        const at = view.charmClient(ci);
        if (at) ui.floatText(`+${ECONOMY.charmCoins} 🪙`, at.x, at.y);
        renderHud();
      }
    }
}

function onCrack(at: { x: number; y: number }): void {
  lvl.crackSnap = stroke ? stroke.snap : snap();
  lvl.cracks++;
  view.crack(at);
  sfx.crack();
  haptic("heavy");
  const el = $("cracks");
  el.classList.remove("warn");
  void el.offsetWidth;
  el.classList.add("warn");
  const left = ECONOMY.cracks - lvl.cracks;
  if (left <= 0) {
    lvl.over = true;
    stroke = null;
    view.hideBlade();
    renderMatch();
    void onBroken();
    return;
  }
  toast(left === 1 ? t("crackLast") : t("crackLeft", { n: left }), 1500);
  renderMatch();
}

async function onBroken(): Promise<void> {
  sfx.breakBar();
  haptic("heavy");
  await new Promise((r) => setTimeout(r, 450));
  let action = "retry" as "ad" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💔</div><h2>${t("barBroke")}</h2>`;
    box.append(para(t("barBrokeBody")));
    if (platform.rewardedAvailable && lvl.mendAds < ECONOMY.mendAdsPerLevel && lvl.crackSnap)
      box.append(
        button(`🎬 ${t("mendBar")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.mendAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad" && lvl.crackSnap) {
    grid!.restore(lvl.crackSnap.grid);
    view.restoreMarks(lvl.crackSnap.marks);
    lvl.cracks = lvl.crackSnap.cracks;
    lvl.mended = true;
    lvl.over = false;
    lvl.lastSnap = null;
    sfx.power();
    renderHud();
  } else await onRestart();
}

function onPointerDown(e: PointerEvent): void {
  unlockAudio();
  if (!playable() || stroke) return;
  const touch = e.pointerType !== "mouse";
  const p = cutPoint(e, touch);
  if (!p) return;
  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  stroke = { id: e.pointerId, touch, last: null, bounced: false, removed: 0, snap: snap() };
  carveTo(p);
}

function onPointerMove(e: PointerEvent): void {
  if (!grid) return;
  if (stroke && e.pointerId === stroke.id) {
    if (!playable()) return endStroke();
    const evs = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) {
      const p = cutPoint(ev, stroke.touch);
      if (p) carveTo(p);
      if (!stroke) break;
    }
    return;
  }
  if (e.pointerType === "mouse" && playable()) {
    const p = cutPoint(e, false);
    if (p) view.showBlade(p.x, p.y, bladeState(p));
  }
}

function endStroke(): void {
  if (!stroke) return;
  if (stroke.removed > 0) lvl.lastSnap = stroke.snap;
  const touch = stroke.touch;
  stroke = null;
  if (touch) view.hideBlade();
}

// ---------------------------------------------------------------- pause / restart

function showPause(): Promise<void> {
  paused = true;
  endStroke();
  renderHud();
  return ui
    .openModal((box, close) => {
      box.innerHTML = `<div class="big-icon">⏸</div><h2>${t("paused")}</h2>`;
      box.append(
        button(`▶ ${t("resume")}`, "green", () => {
          paused = false;
          close();
        }),
        button(`⟲ ${t("restart")}`, "plain", () => {
          paused = false;
          close();
          void onRestart();
        }),
        button(`❓ ${t("howToPlay")}`, "plain", () => {
          close();
          void showHelp();
        }),
      );
    })
    .then(() => {
      paused = false;
      renderHud();
    });
}

async function onRestart(): Promise<void> {
  if (busy) return;
  platform.gameplayStop();
  paused = false;
  stroke = null;
  if (playMode === "daily") return void (await startDaily());
  platform.levelFail();
  const r = (restarts.get(def.n) ?? 0) + 1;
  restarts.set(def.n, r);
  if (r >= 3) {
    let easier = false;
    await ui.openModal((box, close) => {
      box.innerHTML = `<h2>${t("restart")}</h2>`;
      box.append(button(t("easierVersion"), "green", () => ((easier = true), close())), button(t("restart"), "plain", close));
    });
    await startLevel(def.n, { easier, override: devDef && def.tag === "custom" ? devDef : undefined });
  } else await startLevel(def.n, { easier: lvl.easier, override: devDef && def.tag === "custom" ? devDef : undefined });
}

// ---------------------------------------------------------------- power-ups

async function onPowerUp(id: PowerUpId): Promise<void> {
  if (!grid || busy || inModal || lvl.won || lvl.over) return;
  if (!isUnlocked(id)) {
    toast(playMode === "daily" && !DAILY_POWER_UPS.includes(id) ? t("dailyOnlySome") : t("locked_at", { n: puInfo(id).unlockLevel }));
    return;
  }
  if ((id === "guide" && lvl.guide) || (id === "steady" && lvl.steadyLeft > 0)) return;
  if (id === "sponge" && !lvl.lastSnap) return void toast(t("nothingToUndo"));
  const free = id === "guide" && lvl.freeHint;
  if (!free && d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "guide") {
    lvl.guide = true;
    view.setGuide(true);
    if (free) lvl.freeHint = false;
    else consume(id);
  } else if (id === "steady") {
    lvl.steadyLeft = ECONOMY.steadySeconds;
    consume(id);
  } else if (id === "rough") {
    const chunks = grid.roughCut(grid.blade * 2);
    consume(id);
    if (chunks.length) onChunks(chunks);
    if (grid.leftover === 0) void finish();
  } else if (id === "sponge" && lvl.lastSnap) {
    grid.restore(lvl.lastSnap.grid);
    view.restoreMarks(lvl.lastSnap.marks);
    lvl.cracks = lvl.lastSnap.cracks;
    lvl.lastSnap = null;
    consume(id);
  }
  sfx.power();
  renderHud();
}

function consume(id: PowerUpId): void {
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
}

// ---------------------------------------------------------------- win

function recordSkill(cracks: number): void {
  d().skill.push(cracks);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 1.2;
}

/** The carved front's height in each grid column, measured up from its lowest soap. */
function frontProfile(g: Grid): { heights: Float32Array; columns: Uint8Array; turnOff: number } {
  const top = new Int32Array(g.w).fill(-1);
  let bottom = Infinity;
  for (let k = 0; k < g.cells.length; k++)
    if (g.cells[k]) {
      const i = k % g.w, j = Math.floor(k / g.w);
      top[i] = Math.max(top[i], j);
      bottom = Math.min(bottom, j);
    }
  const columns = new Uint8Array(g.w);
  const heights = new Float32Array(g.w);
  for (let i = 0; i < g.w; i++) if (top[i] >= 0) (columns[i] = 1, (heights[i] = (top[i] - bottom + 1) * CELL));
  // Empty columns take their neighbour's height, so the walls at the ends stand full height.
  for (let i = 1; i < g.w; i++) if (!columns[i] && columns[i - 1]) heights[i] = heights[i - 1];
  for (let i = g.w - 2; i >= 0; i--) if (!columns[i] && !heights[i]) heights[i] = heights[i + 1];
  return { heights, columns, turnOff: (Number.isFinite(bottom) ? bottom : g.pad) - g.pad };
}

/** Turn the bar: score and polish the front, tip the bar over, then carve the side. */
async function turnBar(): Promise<void> {
  const g = grid!;
  lvl.won = true; // no carving while it turns
  endStroke();
  view.hideBlade();
  $("btn-done").hidden = true;
  coach.clear();
  lvl.match1 = g.match;
  const scraps = g.roughCut(-1);
  if (scraps.length) view.dropChunks(scraps);
  sfx.polish();
  await view.polish();
  const { heights, columns, turnOff } = frontProfile(g);
  const side = sideDef(def, g);
  sfx.thunk(4000);
  await view.turnOver();
  haptic("medium");
  grid = new Grid(side, columns);
  view.build(grid, side, { heights, turnOff, size: [def.bar.w, def.bar.h, def.depth] });
  lvl.phase = 1;
  lvl.won = false;
  lvl.lastSnap = null;
  lvl.crackSnap = null;
  lvl.doneShown = false;
  toast(t("turnNow"), 2500);
  renderHud();
}

/** Done (or nothing left to shave): score, polish, then the win flow. */
async function finish(): Promise<void> {
  if (!grid || lvl.won || lvl.over) return;
  if (def.turn && lvl.phase === 0) return turnBar();
  lvl.won = true;
  endStroke();
  view.hideBlade();
  $("btn-done").hidden = true;
  coach.clear();
  const m = match();
  const stars = currentStars();
  // The last scraps fall away, then a shine sweeps over the soap.
  const scraps = grid.roughCut(-1);
  if (scraps.length) view.dropChunks(scraps);
  sfx.polish();
  await view.polish();
  sfx.wrap();
  void view.celebrate();
  await new Promise((r) => setTimeout(r, 350));
  if (playMode === "daily") await winDaily(m, stars);
  else await winLevel(m, stars);
}

async function winLevel(m: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const n = def.n;
  const perfect = !lvl.easier && lvl.cracks === 0 && !lvl.capped && !lvl.mended && stars === 3;
  const firstTry = (restarts.get(n) ?? 0) === 0;
  const coins = levelCoins(n, stars, firstTry, def.tag);
  const prev = d().stars[n] ?? 0;
  if (stars > prev) {
    d().stars[n] = stars;
    d().totalStars += stars - prev;
  }
  d().coins += coins;
  d().level = Math.max(d().level, n + 1);
  d().levelsSinceAd++;
  platform.levelComplete();
  const sh = SHELVES[shelf.shelf];
  const onShelf = shelf.has(def.shape);
  const fresh = onShelf && shelf.add(def.shape, stars);
  d().shelf = shelf.serialize();
  const shelfDone = fresh && shelf.complete;
  let reward: PowerUpId | null = null;
  if (shelfDone) {
    if (shelf.encore) d().encores++;
    else if (!d().shelvesDone.includes(sh.id)) d().shelvesDone.push(sh.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "guide";
    d().inv[reward]++;
  }
  recordSkill(lvl.cracks);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || shelfDone) platform.happyTime();
  if (shelfDone) sfx.shelf();
  else sfx.win();
  if (fresh) setTimeout(() => sfx.bell(), 500);
  haptic(shelfDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${shelfDone ? t("shelfComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const c = document.createElement("canvas");
    c.className = "wrapped";
    box.append(c);
    requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(140 * dpr);
      drawWrapped(c.getContext("2d")!, def.shape, c.width * 0.08, c.width * 0.08, c.width * 0.84, soap, wrapColours(), shelf.encore && onShelf);
    });
    box.append(para(t("matchResult", { n: (Math.floor(m * 1000) / 10).toFixed(1) })));
    if (fresh) box.append(para(`${sh.icon} ${t("addedToShelf", { name: t(`shelf_${sh.id}`), soap: t(`shape_${def.shape}`) })}`));
    if (shelfDone && reward) box.append(para(`${sh.icon} ${t(`shelf_${sh.id}`)} · +1 ${t(`pu_${reward}`)}`));
    const cw = document.createElement("div");
    cw.className = "coins-won";
    cw.textContent = `+${coins} 🪙`;
    box.append(cw);
    if (platform.rewardedAvailable) {
      const dbl = button(`🎬 ${t("doubleCoins")}`, "ad", async () => {
        dbl.disabled = true;
        if (await watchAd("double")) {
          d().coins += coins;
          doubled = true;
          cw.textContent = `+${coins * 2} 🪙`;
          sfx.coin();
          save.touch();
        } else dbl.disabled = false;
      });
      box.append(dbl);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: shelfDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (shelfDone) {
    if (!shelf.encore) await showShelfDone(shelf.shelf);
    const next = nextShelf(d().shelvesDone, d().totalStars, d().encores);
    const before = shelf.shelf;
    shelf = new ShelfProgress(next.shelf, {}, next.encore);
    d().shelf = shelf.serialize();
    if (!next.encore && shelf.shelf !== before) setTimeout(() => toast(t("shelfOpened", { name: t(`shelf_${SHELVES[shelf.shelf].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showShelfDone(i: number): Promise<void> {
  const sh = SHELVES[i];
  const rewards = shelfRewards(sh.id);
  for (const r of rewards)
    if (!d().cosmetics.owned.includes(r.id)) {
      d().cosmetics.owned.push(r.id);
      (d().newSoaps ??= []).push(r.id.replace("scent_", ""));
    }
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${sh.icon}</div><h2>${t("shelfComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "shelf-canvas";
    box.append(c);
    requestAnimationFrame(() => drawShelf(c, i, shelf.filled, shelfSoapOf, wrapColours()));
    for (const r of rewards) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${r.swatch}"></span><b>${t("rewardSoap", { name: t(r.id) })}</b>`;
      box.append(sw);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the shelves

function showShelves(i = shelf.shelf): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("shelves")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        SHELVES.forEach((sh, k) => {
          const open = shelfOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? sh.icon : `🔒 ${SHELF_STARS[k]}★`;
          b.title = t(`shelf_${sh.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const done = d().shelvesDone.includes(SHELVES[i].id);
        const current = i === shelf.shelf;
        const filled = current ? shelf.filled : done ? Object.fromEntries(SHELVES[i].soaps.map((s) => [s.id, 3])) : {};
        const c = document.createElement("canvas");
        c.className = "shelf-canvas";
        const count = current ? shelf.count : done ? 8 : 0;
        box.append(tabs, para(`${t(`shelf_${SHELVES[i].id}`)}${current && shelf.encore ? ` · ${t("encore")}` : ""} · ${t("shelfProgress", { done: count, total: 8 })}`), c);
        requestAnimationFrame(() => drawShelf(c, i, filled, shelfSoapOf, wrapColours(), { gold: current && shelf.encore, highlight: current ? shelf.next ?? undefined : undefined }));
        box.append(para(t("totalStars", { n: d().totalStars })), button(t("close"), "plain", close));
      };
      draw();
    },
    { dismissable: true },
  );
}

// ---------------------------------------------------------------- cosmetics & shop

function applyCosmetics(): void {
  const c = d().cosmetics;
  const bench = cosmetic(c.bench).bench ?? cosmetic(DEFAULT_EQUIPPED.bench).bench!;
  view.applyBench(bench);
  view.setBladeLook(cosmetic(c.blade).blade ?? 0);
  view.symbols = d().settings.colorblind;
  document.body.style.background = `linear-gradient(${bench.wallTop}, ${bench.wallBottom})`;
}

function equip(id: string): void {
  if (!d().cosmetics.owned.includes(id)) return;
  const slot = cosmetic(id).slot;
  if (slot !== "soap") d().cosmetics[slot] = id;
  save.touch();
  applyCosmetics();
}

function showShop(): void {
  if (d().level <= ECONOMY.shopLevel) return void toast(t("shopLocked", { n: ECONOMY.shopLevel }));
  const ex = appExtras;
  const tabs: Array<{ id: CosmeticSlot; label: string }> = [
    { id: "soap", label: t("shopSoap") },
    { id: "bench", label: t("shopBench") },
    { id: "blade", label: t("shopBlade") },
    { id: "wrap", label: t("shopWrap") },
  ];
  void forgeShowShop(ui, {
    tabs,
    // Soap types can be won from shelves or bought (so they show a price, not only the shelf).
    items: COSMETICS.map((c) => ({ id: c.id, tab: c.slot, price: c.price, album: c.slot === "soap" ? undefined : c.album, swatch: c.swatch })),
    coins: () => d().coins,
    isOwned: (id) => d().cosmetics.owned.includes(id),
    inUse: (id) => (cosmetic(id).slot === "soap" ? d().cosmetics.owned.includes(id) : d().cosmetics[cosmetic(id).slot as Exclude<CosmeticSlot, "soap">] === id),
    equip,
    buy: (item) => {
      d().coins -= item.price;
      d().cosmetics.owned.push(item.id);
      if (cosmetic(item.id).slot === "soap") (d().newSoaps ??= []).push(item.id.replace("scent_", ""));
      sfx.coin();
      renderHud();
    },
    albumLabel: (id) => t(`shelf_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, gridEl) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg,#ffd1dc,#cdb8ee)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "shaveshape_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
              card.append(owned ? button(t("owned"), "plain small", () => {}, true) : button(info?.price || "…", "small", () => void ex.buy(p.id), !info));
              gridEl.append(card);
            }
            box.append(gridEl, button(t("restorePurchases"), "plain", () => void ex.restore()));
          },
        }
      : undefined,
  });
}

/** App only: what each in-app purchase gives. */
function grantProduct(id: string): void {
  const inv = d().inv;
  switch (id) {
    case "shaveshape_remove_ads":
      d().noAds = true;
      break;
    case "shaveshape_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "shaveshape_coins_small":
      d().coins += 1000;
      break;
    case "shaveshape_coins_medium":
      d().coins += 3000;
      break;
    case "shaveshape_coins_large":
      d().coins += 8000;
      break;
    case "shaveshape_powerup_bundle":
      inv.guide += 5;
      inv.steady += 3;
      inv.rough += 2;
      inv.sponge += 2;
      break;
    case "shaveshape_cosmetics_all":
      for (const c of COSMETICS) if (!d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Bar

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupLevel(level, false);
  lvl = freshLevelState(false, false);
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  return SOAPS[new Rng(seedOf(day, "calendar")).int(0, SOAPS.length - 1)].colors[0];
}

function drawSoapIcon(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = "#fff1f4";
  g.beginPath();
  g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.25);
  g.fill();
  g.fillStyle = hex;
  g.beginPath();
  g.roundRect(x + s * 0.2, y + s * 0.28, s * 0.6, s * 0.44, s * 0.14);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.7)";
  g.beginPath();
  g.ellipse(x + s * 0.4, y + s * 0.4, s * 0.12, s * 0.05, -0.3, 0, Math.PI * 2);
  g.fill();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🧼",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => `Shave & Shape ${t("daily")} ${day}\n${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)} ${r.par}% 🧼\n🔥 ${currentStreak(d().daily, day)}`,
    colourOfDay: dailyColour,
    patch: drawSoapIcon,
    watchAd: () => watchAd("double"),
    onRetryUsed: () => save.touch(),
  });
  if (next === "play") await startDaily();
  else if (next === "back") await startLevel(d().level);
}

async function winDaily(m: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const day = utcDayKey();
  const pct = Math.floor(m * 1000) / 10;
  // Lower "moves" is better in forge's daily record: store the miss, show the match.
  if (recordDailyWin(d().daily, day, { moves: Math.round((100 - pct) * 10) / 10, par: pct, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.guide++;
      setTimeout(() => toast(t("dailyBonus"), 4000), 2200);
    }
  }
  save.touch();
  await save.flush();
  sfx.win();
  haptic("success");
  if (stars === 3) platform.happyTime();
  busy = false;
  renderHud();
  await showDailyCard(true);
}

// ---------------------------------------------------------------- menus

function showSettings(): void {
  const ex = appExtras;
  void forgeShowSettings(ui, {
    rows: [
      { label: t("sound"), get: () => d().settings.sound, set: (v) => ((d().settings.sound = v), sfx.synth.setMuted(!v)) },
      { label: t("haptics"), get: () => d().settings.haptics, set: (v) => ((d().settings.haptics = v), setHapticsEnabled(v)) },
      { label: t("music"), get: () => d().settings.music, set: (v) => ((d().settings.music = v), music.setEnabled(v)) },
      { label: t("colorblind"), get: () => d().settings.colorblind, set: (v) => ((d().settings.colorblind = v), applyCosmetics()) },
      ...(ex ? [{ label: t("reminder"), get: () => d().reminder, set: (v: boolean) => ((d().reminder = v), void ex.setDailyReminder(v, t("reminderTitle"), t("reminderBody"))) }] : []),
    ],
    languages: LANGUAGES,
    onLanguage: (code) => {
      d().settings.lang = code;
      setLanguage(code);
      save.touch();
      renderHud();
      redrawShelf();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🧼 ${t("shelves")}`, "plain", () => (close(), void showShelves())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        shelf = new ShelfProgress(0);
        close();
        await startLevel(1);
      }),
    ],
  });
}

function showTitle(): Promise<void> {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "title-screen";
    const n = d().level;
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${shelfHtml(true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🧼 ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
    el.append(button(`❓ ${t("howToPlay")}`, "plain", () => (leave(), void showHelp())));
    $("modal-root").append(el);
    inModal = true;
  });
}

// ---------------------------------------------------------------- input wiring

function bindInput(): void {
  const canvas = $<HTMLCanvasElement>("board");
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !stroke) view.hideBlade();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-pause").addEventListener("click", () => !inModal && grid && !lvl.won && void showPause());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-done").addEventListener("click", () => !inModal && void finish());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showShelves());
  $("side-display-btn").addEventListener("click", () => !inModal && void showShelves());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !grid) return;
    const k = e.key.toLowerCase();
    if (k === " ") return void showPause();
    if (k === "enter" && !$("btn-done").hidden) return void finish();
    const pu = POWER_UPS.find((p) => p.key === k);
    if (pu) return void onPowerUp(pu.id);
  });
}

// ---------------------------------------------------------------- frame

function update(dt: number): void {
  if (!grid || !lvl || inModal || paused || lvl.won || lvl.over) return;
  if (lvl.steadyLeft > 0) {
    const before = Math.ceil(lvl.steadyLeft);
    lvl.steadyLeft = Math.max(0, lvl.steadyLeft - dt);
    if (Math.ceil(lvl.steadyLeft) !== before) {
      renderMatch();
      if (lvl.steadyLeft === 0) renderPowerups();
    }
  }
}

// ---------------------------------------------------------------- boot

async function boot(): Promise<void> {
  registerStrings("en", EN);
  registerTranslations();
  platform.loadingProgress(0.1);
  await platform.init();
  setLanguage(detectLanguage(platform.language(), !platform.hostControlsVisibility));
  save = new SaveSlot<SaveData>(platform.storage, { key: "shave-and-shape", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = { ...(JSON.parse(atob(q.get("def")!)) as LevelDef), tag: "custom" };
    (window as unknown as Record<string, unknown>).__shave = {
      get grid() { return grid; },
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get shelf() { return shelf; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      /** Dev: drag through grid points, as a touch-free stroke. */
      stroke: (pts: Array<[number, number]>) => {
        if (!playable()) return;
        stroke = { id: -1, touch: false, last: null, bounced: false, removed: 0, snap: snap() };
        for (const [x, y] of pts) {
          if (!stroke) break;
          carveTo({ x, y });
        }
        endStroke();
      },
      /** Dev: shave everything but a ring `keep` cells wide round the shape. */
      carve: (keep = 0) => {
        if (!grid) return;
        const chunks = grid.roughCut(keep);
        if (chunks.length) onChunks(chunks);
        renderMatch();
      },
      finish,
      power: (id: PowerUpId) => onPowerUp(id),
      showShelves,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[shave-and-shape] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  shelf = new ShelfProgress(d().shelf.shelf, d().shelf.filled, d().shelf.encore);
  view = new SoapView($<HTMLCanvasElement>("board"));
  applyCosmetics();
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 10), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 14));
    redrawShelf();
    fitLabel($("lvl-label"));
  };
  window.addEventListener("resize", resize);
  bindInput();
  const loop = new Loop((dt) => {
    update(dt);
    view.render(dt);
  });
  platform.on("pause", () => {
    loop.setPaused(true);
    sfx.synth.setHostSuspended(true);
    void save.flush();
  });
  platform.on("resume", () => {
    loop.setPaused(false);
    sfx.synth.setHostSuspended(false);
  });
  platform.on("hostAudio", ({ enabled }) => sfx.synth.setMuted(!enabled || !d().settings.sound));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && grid && lvl && !lvl.won && !lvl.over && !inModal && lvl.touched) void showPause();
  });
  await startLevel(devDef ? Math.max(21, d().level) : d().level, { override: devDef ?? undefined });
  resize();
  platform.loadingProgress(1);
  loop.start();
  let loaded = false;
  const markLoaded = () => {
    if (loaded) return;
    loaded = true;
    platform.firstFrame();
    platform.loadingDone();
    $("loading").classList.add("done");
  };
  requestAnimationFrame(markLoaded);
  setTimeout(markLoaded, 1500); // a hidden tab never runs requestAnimationFrame
  started = true;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("press")) {
    const { runPress } = await import("./dev/press.ts");
    const saved = await runPress();
    toast(`press: saved ${saved.length} images`, 8000);
    return;
  }
  await showTitle();
}

void boot().catch((err) => {
  console.error(err);
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Shave &amp; Shape.<br>${String(err)}</p>`;
});
