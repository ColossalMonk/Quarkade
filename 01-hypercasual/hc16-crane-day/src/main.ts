// Crane Day: game controller. Tower physics + building-site view + forge UI shell + coach + platform.
// The crane swings each load from side to side; a tap drops it straight down. Balance the tower, get
// the topper on and let it stand for two seconds. Three lost hats, or a topple, end the level.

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
import { parseLoad } from "./logic/generator.ts";
import type { LevelDef } from "./logic/generator.ts";
import { DT } from "./logic/physics.ts";
import { REACH, Tower, WIN_STILL, sweetSearch, windShift } from "./logic/tower.ts";
import type { Load } from "./logic/tower.ts";
import { DISTRICT_STARS, READY } from "./logic/districts.ts";
import { tagOf } from "./logic/generator.ts";
import { getDaily, getLevel } from "./game/levels.ts";
import type { Order } from "./game/levels.ts";
import { DistrictProgress, districtOpen, nextDistrict } from "./game/skyline.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, districtRewards } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { CraneView } from "./view/crane.ts";
import { animateSkyline, paintBuilding } from "./view/city.ts";
import { residentOf } from "./view/residents.ts";
import { Sfx, TOY_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["laser"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, TOY_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let skyline!: DistrictProgress;
let view!: CraneView;
let def!: LevelDef;
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;

interface Snap {
  tower: Tower;
  next: number;
  slow: number;
}
interface LevelState {
  capped: boolean;
  rewinds: number;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  won: boolean;
  over: boolean;
  laser: boolean;
  /** Loads left at half speed. */
  slow: number;
  tower: Tower;
  /** Loads still to come: index into def.loads; the topper repeats until it stays on. */
  next: number;
  /** Load now hanging, and its number (every drop has its own). */
  hang: Load | null;
  k: number;
  loads: Map<number, Load>;
  /** Number of the drop that carried the topper (-1 = not dropped, or it fell). */
  topper: number;
  standing: number;
  /** Swing position in turns. */
  phase: number;
  x: number;
  wait: number;
  sweet: number | null;
  search: ReturnType<typeof sweetSearch> | null;
  /** Before the last drop: what Rewind goes back to. */
  snap: Snap | null;
  overFor: number;
  sweepIn: number;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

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

function hatsLost(): number {
  return ECONOMY.hats - Math.max(0, lvl.tower.hats);
}

/** Stars still within reach: every load to come counted as perfect. */
function currentStars(): number {
  if (lvl.easier) return 1;
  const left = Math.max(0, def.loads.length - lvl.next + (lvl.hang ? 1 : 0));
  return starsFor(hatsLost(), Math.min(def.loads.length, lvl.tower.perfects + (lvl.won ? 0 : left)), def.loads.length, lvl.capped);
}

function curWind(): number {
  return def.wind[Math.min(lvl.next - 1, def.wind.length - 1)] ?? 0;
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

/** The line under the level number: shrink a little, then use two lines (long finds in some languages). */
function fitTag(): void {
  const tag = $("lvl-tag");
  tag.classList.remove("two");
  fitLabel(tag, 12);
  if (tag.scrollWidth <= tag.clientWidth) return;
  tag.classList.add("two");
  fitLabel(tag, 8);
}

function renderHud(): void {
  $("lvl-label").textContent = playMode === "daily" ? t("dailyShort") : t("level", { n: def.n });
  fitLabel($("lvl-label"));
  const tag = $("lvl-tag");
  tag.className = "";
  const finishing = playMode === "levels" && def.district === skyline.district && skyline.filled[def.building] === undefined && skyline.count === 7;
  tag.textContent =
    playMode === "daily"
      ? utcDayKey()
      : finishing
        ? t("tag_finishing")
        : def.tag === "big"
          ? t("tag_big")
          : def.tag === "grand"
            ? t("tag_grand")
            : def.tag === "breather"
              ? t("tag_breather")
              : t(`b_${def.building}`);
  if (def.tag === "breather") tag.classList.add("breather");
  if (finishing) tag.classList.add("finishing");
  fitTag();
  $("coin-count").textContent = String(d().coins);
  renderStatus();
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🏗️ ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  renderPowerups();
}

function renderStatus(): void {
  if (!lvl) return;
  const hats = Math.max(0, lvl.tower.hats);
  $("hats").innerHTML = Array.from({ length: ECONOMY.hats }, (_, i) => `<i class="${i < hats ? "" : "off"}">⛑️</i>`).join("");
  const up = Math.min(def.loads.length, lvl.next - (lvl.hang ? 1 : 0));
  $("loads").textContent = `📦 ${Math.max(0, up)}/${def.loads.length}`;
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  $("effects").textContent = [lvl.slow > 0 && `🐌 ×${lvl.slow}`, lvl.tower.glue && `🍯 ${t("pu_glue")}`].filter(Boolean).join("   ");
}

/** Is this power-up already waiting to be used? */
function puActive(id: PowerUpId): boolean {
  return id === "laser" ? lvl.laser : id === "slow" ? lvl.slow > 0 : id === "glue" ? lvl.tower.glue : view.scene.ropes;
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-restart", "restart"], ["mini-display-btn", "skyline"], ["side-display-btn", "skyline"]]) {
    document.getElementById(elId)?.setAttribute("aria-label", t(key));
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as PowerUpId;
    b.setAttribute("aria-label", t(`pu_${id}`));
    const unlocked = isUnlocked(id);
    const badge = b.querySelector("b")!;
    b.classList.toggle("locked", !unlocked);
    b.classList.toggle("active", puActive(id));
    badge.className = "";
    if (!unlocked) badge.textContent = "🔒";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function skylineHtml(full: boolean): string {
  const h = READY[skyline.district];
  const pct = Math.round((100 * skyline.count) / 8);
  const bar = `<span class="bar"><i style="width:${pct}%"></i></span>`;
  if (!full) return `<span class="ic">${h.icon}</span>${bar}<span class="num">${skyline.count}/8</span>`;
  return `<div class="display-full"><div class="head"><span>${h.icon}</span><span>${t(`d_${h.id}`)}${skyline.encore ? ` · ${t("encore")}` : ""}</span></div><div class="row"><span class="ic">🏗️</span>${bar}<span class="n">${skyline.count}/8</span></div></div>`;
}

function redrawSkyline(): void {
  $("mini-display-btn").innerHTML = skylineHtml(false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = skylineHtml(true);
    const nx = skyline.next;
    $("side-sub").textContent = `${t("districtProgress", { done: skyline.count, total: 8 })}${nx !== null ? ` · ${t("districtNext", { item: t(`b_${skyline.items[nx].id}`) })}` : ""}`;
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
  return {
    capped: false, rewinds: 0, easier, freeHint, touched: false, won: false, over: false, laser: false, slow: 0,
    tower: new Tower(def.pad, def.rock), next: 0, hang: null, k: -1, loads: new Map(), topper: -1, standing: 0,
    phase: 0.75, x: -REACH, wait: 0.2, sweet: null, search: null, snap: null, overFor: 0, sweepIn: 0,
  };
}

/** Put a level on the site. The easier version swings slower and forgives more. */
function setupLevel(level: LevelDef, easier: boolean, freeHint: boolean): void {
  def = easier ? { ...level, period: level.period * ECONOMY.easierPeriod, window: level.window * ECONOMY.easierWindow } : level;
  lvl = freshLevelState(easier, freeHint);
  applyCosmetics();
  view.scene = { tower: lvl.tower, loads: lvl.loads, hang: null, x: lvl.x, queue: [], wind: 0, laser: null, balance: 0, district: def.district, building: def.building, slow: false, ropes: false };
  view.reset();
  nextLoad();
}

/** Which building a normal level n puts up: the district's next one. */
function wantedOrder(n: number): Order {
  const nx = skyline.next;
  const rng = new Rng(seedOf(n, "order", skyline.district));
  if ((n > 20 && tagOf(n) !== "normal") || nx === null) return { district: skyline.district, building: rng.int(0, 7) };
  return { district: skyline.district, building: nx };
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const level = opts.override ? { ...opts.override, n } : await getLevel(n, wantedOrder(n), wantedOrder(n + 1));
  setupLevel(level, !!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  platform.levelStart();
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
  if (EN[`tip_${n}`] && firstTry) coach.tip(t(`tip_${n}`), { point: n === 1 ? () => (busy || lvl.touched ? null : view.dropPoint()) : undefined });
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) {
    d().inv.laser++;
    save.touch();
    coach.tip(t("freeHint"));
  }
  renderHud();
  redrawSkyline();
  if (started && (def.tag === "big" || def.tag === "grand") && !lvl.easier && firstTry && n > 20) await offerBoost();
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [10]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🏗️", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🎯</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    startLaser();
    sfx.power();
    renderHud();
  }
}

function playable(): boolean {
  return !!lvl && !busy && !inModal && !lvl.won && !lvl.over && !view.busy;
}

// ---------------------------------------------------------------- the crane

/** Hang the next load (or the topper again, if it fell off). */
function nextLoad(): void {
  const i = Math.min(lvl.next, def.loads.length - 1);
  lvl.hang = parseLoad(def.loads[i]);
  lvl.next = i + 1;
  lvl.k++;
  lvl.loads.set(lvl.k, lvl.hang);
  measure();
  view.scene.queue = def.loads.slice(lvl.next, lvl.next + 2).map(parseLoad);
}

/** Look for the sweet spot, a little each frame. */
function measure(): void {
  lvl.sweet = null;
  lvl.search = lvl.hang ? sweetSearch(lvl.tower, lvl.k, lvl.hang) : null;
}

function searchOn(all = false): void {
  const until = performance.now() + 4;
  while (lvl.search) {
    const r = lvl.search.next();
    if (r.done) {
      lvl.sweet = r.value.x;
      lvl.search = null;
    }
    if (!all && performance.now() > until) return;
  }
}

/** Where the load would land if it were dropped now. */
function landingX(x = lvl.x): number {
  const wind = curWind();
  return wind ? x + windShift(wind, view.hangY - lvl.tower.top()) : x;
}

function drop(): void {
  if (!playable() || !lvl.hang || lvl.wait > 0 || lvl.tower.busy) return;
  if (!lvl.touched) {
    lvl.touched = true;
    platform.gameplayStart();
    coach.stopPointing();
  }
  searchOn(true);
  const load = lvl.hang, sweet = lvl.sweet!, at = landingX();
  lvl.snap = { tower: lvl.tower.clone(), next: lvl.next, slow: lvl.slow };
  const perfect = Math.abs(at - sweet) <= def.window;
  lvl.tower.drop(lvl.k, load, lvl.x, view.hangY, 0, perfect ? sweet : null);
  if (!perfect) view.hintAt = { x: sweet, y: lvl.tower.top(), t: 0 };
  if (lvl.next >= def.loads.length) lvl.topper = lvl.k;
  if (lvl.slow > 0) lvl.slow--;
  lvl.hang = null;
  sfx.release();
  haptic("light");
  renderHud();
}

function onTowerEvents(): void {
  const T = lvl.tower;
  for (const e of T.events.splice(0)) {
    const p = T.pieces.find((q) => q.k === e.k), load = lvl.loads.get(e.k), at = p && T.where(p);
    if (e.type === "land" && load) {
      sfx.land(load.shape.mass, load.shape.id);
      haptic(load.shape.mass > 2 ? "heavy" : "light");
      view.jolt(load.shape.mass * 0.08);
      if (at) view.burst(at.x, at.y, 5, ["#ffffff"], 90);
    } else if (e.type === "perfect" && at) {
      sfx.perfect(T.chain);
      haptic("success");
      view.burst(at.x, at.y + 0.4, 16, ["#ffe45c", "#ffffff", "#7be37b"], 230);
      view.say(T.chain > 1 ? `${t("perfect")} ×${T.chain}` : t("perfect"), at.x, T.top() + 0.5, "#ffe45c");
    } else if (e.type === "chain") {
      sfx.chain();
      view.say(t("locked"), 0, T.top() + 1.3, "#8dffb0");
    } else if (e.type === "pop" && at) {
      sfx.pop();
      view.burst(at.x, at.y + 1.8, 14, ["#ff4d6a", "#ffd21f", "#35b6ff"], 220);
    } else if (e.type === "lost") lostLoad(e.k, at?.x ?? 0);
    else if (e.type === "topple") {
      if (def.n === 1 && playMode === "levels") T.toppled = false;
      else endLevel(true);
    } else if (e.type === "settled") settled(e.k);
  }
}

function lostLoad(k: number, x: number): void {
  const T = lvl.tower;
  sfx.thud();
  haptic("heavy");
  view.jolt(0.35);
  view.burst(x, 0, 12, ["#ffffff", "#ffe08a"], 170);
  if (k === lvl.topper) {
    lvl.topper = -1;
    lvl.standing = 0;
  }
  // The very first level can't be lost.
  if (def.n === 1 && playMode === "levels") T.hats = Math.max(1, T.hats);
  lvl.sweepIn = 1.1;
  const el = $("hats");
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
  renderHud();
  if (T.hats <= 0) endLevel(false);
}

/** The last drop has come to rest: bring the next load, or start the two-second wait. */
function settled(k: number): void {
  const T = lvl.tower;
  T.glue = false;
  if (Math.abs(T.balance()) > 0.6) sfx.creak();
  if (!lvl.over) {
    if (lvl.topper === k) lvl.standing = 0;
    else bringNext();
  }
  renderHud();
}

function bringNext(): void {
  lvl.wait = 0.25;
  nextLoad();
}

function endLevel(toppled: boolean): void {
  if (lvl.over || lvl.won) return;
  lvl.over = true;
  lvl.overFor = 0;
  lvl.hang = null;
  lvl.search = null;
  if (toppled) {
    sfx.topple();
    view.jolt(0.7);
    haptic("heavy");
    view.say(t("toppled"), 0, Math.max(1, lvl.tower.top()), "#ff8f8f");
  }
}

let acc = 0;
/** Advance the site by dt seconds. */
function tick(dt: number): void {
  if (!lvl || busy) return;
  const T = lvl.tower;
  if (!inModal && !lvl.won) {
    if (!lvl.over) {
      lvl.wait = Math.max(0, lvl.wait - dt);
      lvl.phase += (dt * (lvl.slow > 0 ? 0.5 : 1)) / def.period;
      lvl.x = REACH * Math.sin(lvl.phase * Math.PI * 2);
      searchOn();
    }
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      acc -= DT;
      // A quiet tower sleeps, unless something in it moves by itself.
      if (T.busy || T.rock || T.still < 0.6 || T.pieces.some((p) => p.live && !p.lost)) T.step(T.busy ? curWind() : 0);
      if (T.events.length) onTowerEvents();
      if (lvl.topper >= 0 && !T.busy && !lvl.over) lvl.standing += DT;
      if (lvl.sweepIn > 0 && (lvl.sweepIn -= DT) <= 0 && !T.busy) {
        T.sweep();
        // Something fell on its own: the sweet spot has moved, and the topper may be needed again.
        if (!lvl.over && !lvl.hang && lvl.topper < 0) bringNext();
        else if (lvl.hang) measure();
      }
    }
    if (lvl.standing >= WIN_STILL && !lvl.won) void finish();
    if (lvl.over && lvl.overFor >= 0 && (lvl.overFor += dt) > 1.5) {
      lvl.overFor = -1;
      void onLost();
    }
  }
  const s = view.scene;
  s.hang = lvl.hang;
  s.x = lvl.x;
  s.tower = T;
  s.wind = lvl.over || lvl.won ? 0 : curWind();
  s.balance = T.balance();
  s.slow = lvl.slow > 0;
  s.laser = lvl.laser && lvl.hang ? { at: landingX(), sweet: lvl.sweet, window: def.window } : null;
}

function startLaser(): void {
  lvl.laser = true;
}

async function onLost(): Promise<void> {
  const level = lvl;
  sfx.fail();
  let again = false;
  const toppled = lvl.tower.toppled;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${toppled ? "🙃" : "⛑️"}</div><h2>${t(toppled ? "toppled" : "lost")}</h2>`;
    box.append(para(t(toppled ? "toppledBody" : "lostBody")));
    if (platform.rewardedAvailable && lvl.snap && lvl.rewinds < ECONOMY.rewindAdsPerLevel)
      box.append(
        button(`🎬 ${t("rewind")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            again = true;
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", close));
  });
  if (lvl !== level) return;
  if (!again) return onRestart();
  rewind();
}

/** Back to just before the last drop, with at least one hat. */
function rewind(): void {
  const s = lvl.snap!;
  lvl.rewinds++;
  lvl.capped = true;
  lvl.tower = s.tower.clone();
  lvl.tower.hats = Math.max(1, lvl.tower.hats);
  lvl.tower.toppled = false;
  lvl.next = s.next - 1;
  lvl.slow = s.slow;
  lvl.k--;
  lvl.topper = -1;
  lvl.standing = 0;
  lvl.sweepIn = 0;
  lvl.over = false;
  lvl.wait = 0.4;
  nextLoad();
  sfx.rewind();
  renderHud();
}

// ---------------------------------------------------------------- restart

async function onRestart(): Promise<void> {
  if (busy) return;
  platform.gameplayStop();
  if (playMode === "daily") return void (await startDaily());
  platform.levelFail();
  const r = (restarts.get(def.n) ?? 0) + 1;
  restarts.set(def.n, r);
  const override = devDef && def.tag === "custom" ? devDef : lvl.easier ? { ...def, period: def.period / ECONOMY.easierPeriod, window: def.window / ECONOMY.easierWindow } : def;
  if (r >= 3) {
    let easier = false;
    await ui.openModal((box, close) => {
      box.innerHTML = `<h2>${t("restart")}</h2>`;
      box.append(button(t("easierVersion"), "green", () => ((easier = true), close())), button(t("restart"), "plain", close));
    });
    await startLevel(def.n, { easier, override });
  } else await startLevel(def.n, { easier: lvl.easier, override });
}

// ---------------------------------------------------------------- power-ups

async function onPowerUp(id: PowerUpId): Promise<void> {
  if (!playable()) return;
  if (!isUnlocked(id)) {
    toast(playMode === "daily" && !DAILY_POWER_UPS.includes(id) ? t("dailyOnlySome") : t("locked_at", { n: puInfo(id).unlockLevel }));
    return;
  }
  if (id === "ropes" && (lvl.tower.busy || lvl.tower.pieces.filter((p) => p.settled && !p.lost).length < 2)) return void toast(t("ropesLater"));
  if (id === "glue" && lvl.tower.busy) return;
  if (puActive(id)) return;
  if (d().inv[id] <= 0 && !(await acquire(id))) return;
  if (id === "laser") startLaser();
  else if (id === "slow") lvl.slow = ECONOMY.slowLoads;
  else if (id === "glue") lvl.tower.glue = true;
  else {
    lvl.tower.tie();
    view.scene.ropes = true;
    measure();
  }
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
  sfx.power();
  renderHud();
}

// ---------------------------------------------------------------- finishing

function recordSkill(stars: number): void {
  d().skill.push(stars < 2 ? 1 : 0);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 0.5;
}

async function finish(): Promise<void> {
  if (lvl.won) return;
  lvl.won = true;
  busy = true;
  coach.clear();
  const stars = currentStars();
  sfx.built();
  haptic("success");
  await view.finish(stars === 3);
  if (playMode === "daily") await winDaily(stars);
  else await winLevel(stars);
}

async function winLevel(stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const n = def.n;
  const perfect = !lvl.easier && stars === 3;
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
  // A tower with two stars or more joins the skyline.
  const id = def.building;
  const fresh = stars >= 2 && def.district === skyline.district && skyline.add(id, stars);
  if (stars >= 2) d().buildings[id] = Math.max(d().buildings[id] ?? 0, stars);
  d().skyline = skyline.serialize();
  const districtDone = fresh && skyline.complete;
  let reward: PowerUpId | null = null;
  if (districtDone) {
    const h = READY[skyline.district];
    if (skyline.encore) d().encores++;
    else if (!d().districtsDone.includes(h.id)) d().districtsDone.push(h.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "laser";
    d().inv[reward]++;
  }
  d().coins += (fresh ? ECONOMY.itemCoins : 0);
  recordSkill(stars);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || fresh) platform.happyTime();
  if (districtDone) sfx.district();
  else sfx.win();
  if (fresh) setTimeout(() => sfx.collect(), 500);
  haptic(districtDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${districtDone ? t("districtComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const c = document.createElement("canvas");
    c.className = "built";
    box.append(c);
    paintBuilding(c, id, stars === 3);
    box.append(para(t("dropResult", { n: lvl.tower.perfects, total: def.loads.length })));
    if (fresh) box.append(para(`${READY[skyline.district].icon} ${t("movedIn", { who: t(`res_${residentOf(id)}`), place: t(`b_${id}`) })}`));
    else if (stars < 2) box.append(para(t("needTwo")));
    if (districtDone && reward) box.append(para(`${READY[skyline.district].icon} ${t(`d_${READY[skyline.district].id}`)} · +1 ${t(`pu_${reward}`)}`));
    const cw = document.createElement("div");
    cw.className = "coins-won";
    const total = coins + (fresh ? ECONOMY.itemCoins : 0);
    cw.textContent = `+${total} 🪙`;
    box.append(cw);
    if (platform.rewardedAvailable) {
      const dbl = button(`🎬 ${t("doubleCoins")}`, "ad", async () => {
        dbl.disabled = true;
        if (await watchAd("double")) {
          d().coins += total;
          doubled = true;
          cw.textContent = `+${total * 2} 🪙`;
          sfx.coin();
          save.touch();
        } else dbl.disabled = false;
      });
      box.append(dbl);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: districtDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (districtDone) {
    if (!skyline.encore) await showDistrictDone(skyline.district);
    const next = nextDistrict(d().districtsDone, d().totalStars, d().encores);
    const before = skyline.district;
    skyline = new DistrictProgress(next.district, {}, next.encore);
    d().skyline = skyline.serialize();
    if (!next.encore && skyline.district !== before) setTimeout(() => toast(t("districtOpened", { name: t(`d_${READY[skyline.district].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function skyCanvas(i: number, have: Record<string, number>, next?: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.className = "sky-canvas";
  animateSkyline(c, i, have, next);
  return c;
}

function showDistrictDone(i: number): Promise<void> {
  const h = READY[i];
  const rewards = districtRewards(h.id);
  for (const r of rewards) if (!d().cosmetics.owned.includes(r.id)) d().cosmetics.owned.push(r.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${h.icon}</div><h2>${t("districtComplete")}</h2>`;
    box.append(skyCanvas(i, skyline.filled));
    for (const r of rewards) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${r.swatch}"></span><b>${t("rewardPick", { name: t(r.id) })}</b>`;
      box.append(sw);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the skyline

function showSkyline(i = skyline.district): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("skyline")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        READY.forEach((h, k) => {
          const open = districtOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? h.icon : `🔒 ${DISTRICT_STARS[k]}★`;
          b.title = t(`d_${h.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const have = Object.fromEntries(READY[i].items.filter((f) => d().buildings[f.id]).map((f) => [f.id, d().buildings[f.id]]));
        const current = i === skyline.district, nx = skyline.next;
        box.append(
          tabs,
          para(`${t(`d_${READY[i].id}`)}${current && skyline.encore ? ` · ${t("encore")}` : ""} · ${t("districtProgress", { done: Object.keys(have).length, total: 8 })}`),
          skyCanvas(i, have, current && nx !== null ? skyline.items[nx].id : undefined),
          para(t("totalStars", { n: d().totalStars })),
          button(t("close"), "plain", close),
        );
      };
      draw();
    },
    { dismissable: true },
  );
}

// ---------------------------------------------------------------- cosmetics & shop

function applyCosmetics(): void {
  const c = d().cosmetics, crane = cosmetic(c.crane);
  view.applyStyle({ crane: crane.colours, craneFace: crane.face, hook: cosmetic(c.hook).colours[0], sky: cosmetic(c.sky).skies ?? [] });
  view.bolder = d().settings.colorblind;
}

function equip(id: string): void {
  if (!d().cosmetics.owned.includes(id)) return;
  d().cosmetics[cosmetic(id).slot] = id;
  save.touch();
  applyCosmetics();
}

function showShop(): void {
  if (d().level <= ECONOMY.shopLevel) return void toast(t("shopLocked", { n: ECONOMY.shopLevel }));
  const ex = appExtras;
  const tabs: Array<{ id: CosmeticSlot; label: string }> = [
    { id: "crane", label: t("shopCrane") },
    { id: "hook", label: t("shopHook") },
    { id: "sky", label: t("shopSky") },
  ];
  void forgeShowShop(ui, {
    tabs,
    items: COSMETICS.map((c) => ({ id: c.id, tab: c.slot, price: c.price, album: c.album, swatch: c.swatch })),
    coins: () => d().coins,
    isOwned: (id) => d().cosmetics.owned.includes(id),
    inUse: (id) => d().cosmetics[cosmetic(id).slot] === id,
    equip,
    buy: (item) => {
      d().coins -= item.price;
      d().cosmetics.owned.push(item.id);
      sfx.coin();
      renderHud();
    },
    albumLabel: (id) => t(`d_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, gridEl) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg,#ffd21f,#ff7a1a)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "crane_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "crane_remove_ads":
      d().noAds = true;
      break;
    case "crane_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "crane_coins_small":
      d().coins += 1000;
      break;
    case "crane_coins_medium":
      d().coins += 3000;
      break;
    case "crane_coins_large":
      d().coins += 8000;
      break;
    case "crane_powerup_bundle":
      inv.laser += 5;
      inv.slow += 3;
      inv.glue += 2;
      inv.ropes += 2;
      break;
    case "crane_cosmetics_all":
      for (const c of COSMETICS) if (!d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Lift

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupLevel(level, false, false);
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  const cols = ["#3f9fe0", "#2fbf93", "#ee6fa4", "#8a5fe8", "#ff9a2a", "#e8384f"];
  return cols[new Rng(seedOf(day, "calendar")).int(0, cols.length - 1)];
}

/** Calendar patch: a tiny tower with a roof. */
function drawMini(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = hex;
  g.fillRect(x + s * 0.28, y + s * 0.62, s * 0.46, s * 0.2);
  g.fillRect(x + s * 0.22, y + s * 0.4, s * 0.44, s * 0.2);
  g.beginPath();
  g.moveTo(x + s * 0.24, y + s * 0.38);
  g.lineTo(x + s * 0.76, y + s * 0.38);
  g.lineTo(x + s * 0.5, y + s * 0.14);
  g.fill();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🏗️",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => `Crane Day ${t("daily")} ${day}\n${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)} ${r.moves}/${r.par} 🏗️\n🔥 ${currentStreak(d().daily, day)}`,
    colourOfDay: dailyColour,
    patch: drawMini,
    watchAd: () => watchAd("double"),
    onRetryUsed: () => save.touch(),
  });
  if (next === "play") await startDaily();
  else if (next === "back") await startLevel(d().level);
}

async function winDaily(stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const day = utcDayKey();
  if (recordDailyWin(d().daily, day, { moves: def.loads.length - lvl.tower.perfects, par: Math.floor(def.loads.length / 2), stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.laser++;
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
      redrawSkyline();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🏙️ ${t("skyline")}`, "plain", () => (close(), void showSkyline())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        skyline = new DistrictProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${skylineHtml(true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🏗️ ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
    el.append(button(`❓ ${t("howToPlay")}`, "plain", () => (leave(), void showHelp())));
    $("modal-root").append(el);
    inModal = true;
  });
}

// ---------------------------------------------------------------- input wiring

function bindInput(): void {
  const canvas = $<HTMLCanvasElement>("board");
  canvas.addEventListener("pointerdown", (e) => {
    unlockAudio();
    if (e.isPrimary && e.button === 0) drop();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-restart").addEventListener("click", () => !inModal && !lvl.won && !lvl.over && !view.busy && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showSkyline());
  $("side-display-btn").addEventListener("click", () => !inModal && void showSkyline());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !lvl) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "enter") {
      // Space also presses a focused button; here it always means "drop".
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      e.preventDefault();
      return drop();
    }
    const pu = POWER_UPS.find((p) => p.key === k);
    if (pu) return void onPowerUp(pu.id);
  });
}

// ---------------------------------------------------------------- boot

async function boot(): Promise<void> {
  registerStrings("en", EN);
  registerTranslations();
  platform.loadingProgress(0.1);
  await platform.init();
  setLanguage(detectLanguage(platform.language(), !platform.hostControlsVisibility));
  save = new SaveSlot<SaveData>(platform.storage, { key: "crane-day", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = { ...(JSON.parse(atob(q.get("def")!)) as LevelDef), tag: "custom" };
    (window as unknown as Record<string, unknown>).__crane = {
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get skyline() { return skyline; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      drop,
      tick,
      /** Drop the hanging load `miss` units from its sweet spot and run until it rests. */
      place: (miss = 0) => {
        for (let i = 0; i < 60 && (!lvl.hang || lvl.wait > 0) && !lvl.over && lvl.topper < 0; i++) tick(DT);
        if (!lvl.hang) return null;
        view.drain();
        searchOn(true);
        lvl.x = lvl.sweet! + miss - (landingX(0) - 0);
        drop();
        for (let i = 0; i < 400 && lvl.tower.busy; i++) tick(DT);
        return { hats: lvl.tower.hats, perfects: lvl.tower.perfects, over: lvl.over };
      },
      rewind,
      power: (id: PowerUpId) => onPowerUp(id),
      showSkyline,
      landing: () => landingX(),
      drain: () => view.drain(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[crane-day] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  skyline = new DistrictProgress(Math.min(READY.length - 1, d().skyline.district), d().skyline.filled, d().skyline.encore);
  view = new CraneView($<HTMLCanvasElement>("board"));
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 10));
    redrawSkyline();
    fitLabel($("lvl-label"));
    fitTag();
  };
  window.addEventListener("resize", resize);
  bindInput();
  const loop = new Loop((dt) => {
    tick(dt);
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
  setTimeout(markLoaded, 1500);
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Crane Day.<br>${String(err)}</p>`;
});
