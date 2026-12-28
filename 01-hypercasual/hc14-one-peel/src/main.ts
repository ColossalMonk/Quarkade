// One Peel: game controller. Peel model + kitchen view + forge UI shell + coach + platform (ads, saves).
// While the pointer is down the fruit spins and the knife cuts; dragging up/down moves the knife
// (relative to where you pressed, scaled to the fruit's height on screen). Strain snaps the peel;
// reaching the bottom finishes the fruit and scores its one-piece coverage.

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
import type { LevelDef } from "./logic/generator.ts";
import { INTRO, rulesOf, tagOf } from "./logic/generator.ts";
import { PeelSim } from "./logic/peel.ts";
import type { PeelEvent } from "./logic/peel.ts";
import { STALLS, STALL_STARS, fruitById } from "./logic/fruits.ts";
import { getDaily, getLevel } from "./game/levels.ts";
import type { Order } from "./game/levels.ts";
import { MarketProgress, nextStall, stallOpen } from "./game/market.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, stallRewards } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { PeelView } from "./view/peel.ts";
import { drawFruit, drawMarket, drawSculpture } from "./view/draw.ts";
import { Sfx, KITCHEN_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["guide"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, KITCHEN_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let market!: MarketProgress;
let view!: PeelView;
let def!: LevelDef;
let sim: PeelSim | null = null;
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;
let paused = false;

interface LevelState {
  capped: boolean;
  glued: boolean;
  glueAds: number;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  won: boolean;
  over: boolean;
  spinLeft: number;
  sharpLeft: number;
  guide: boolean;
  patched: boolean;
  coinsExtra: number;
  warnAt: number;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

interface Hold {
  id: number;
  y0: number;
  s0: number;
  y: number;
}
let hold: Hold | null = null;
let lastTick = 0;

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

function currentStars(): number {
  if (!sim) return 0;
  const s = starsFor(sim.coverage, lvl.capped);
  return lvl.easier ? Math.min(1, s) : s;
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
  const finishing = playMode === "levels" && def.stall === market.stall && market.filled[def.fruit] === undefined && market.count === 7;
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
              : t(`fruit_${def.fruit}`);
  if (def.tag === "breather") tag.classList.add("breather");
  if (finishing) tag.classList.add("finishing");
  fitLabel(tag, 9);
  $("coin-count").textContent = String(d().coins);
  renderMeters();
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🍎 ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  $("btn-pause").querySelector(".ic")!.textContent = paused ? "▶" : "⏸";
  renderPowerups();
}

function renderMeters(): void {
  if (!sim) return;
  const c = sim.coverage;
  $("cover-fill").style.width = `${Math.min(100, c * 100)}%`;
  $("cover-num").textContent = `${Math.floor(c * 100)}%`;
  const k = Math.min(1, sim.strain / sim.rules.cap);
  $("strain-fill").style.width = `${k * 100}%`;
  $("strain").classList.toggle("hot", k > 0.75);
  const stars = lvl.touched ? currentStars() : 0;
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  const parts: string[] = [];
  if (lvl.spinLeft > 0) parts.push(`🐢 ${Math.ceil(lvl.spinLeft)}`);
  if (lvl.sharpLeft > 0) parts.push(`🔪 ${Math.ceil(lvl.sharpLeft)}`);
  const fx = parts.join("  ");
  if ($("effects").textContent !== fx) $("effects").textContent = fx;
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-pause", "pause"], ["btn-restart", "restart"], ["mini-display-btn", "market"], ["side-display-btn", "market"]]) {
    document.getElementById(elId)?.setAttribute("aria-label", t(key));
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as PowerUpId;
    b.setAttribute("aria-label", t(`pu_${id}`));
    const unlocked = isUnlocked(id);
    const badge = b.querySelector("b")!;
    b.classList.toggle("locked", !unlocked);
    b.classList.toggle("active", (id === "guide" && lvl.guide) || (id === "spin" && lvl.spinLeft > 0) || (id === "sharp" && lvl.sharpLeft > 0) || (id === "patch" && lvl.patched));
    badge.className = "";
    if (!unlocked) badge.textContent = "🔒";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function marketHtml(full: boolean): string {
  const st = STALLS[market.stall];
  const pct = Math.round((100 * market.count) / 8);
  const nx = market.next;
  if (!full) return `<span class="ic">${nx !== null ? st.fruits[nx].icon : st.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${market.count}/8</span>`;
  return `<div class="display-full"><div class="head"><span>${st.icon}</span><span>${t(`stall_${st.id}`)}${market.encore ? ` · ${t("encore")}` : ""}</span></div><div class="row"><span class="ic">${nx !== null ? st.fruits[nx].icon : "✨"}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${market.count}/8</span></div></div>`;
}

function redrawMarket(): void {
  $("mini-display-btn").innerHTML = marketHtml(false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = marketHtml(true);
    const nx = market.next;
    $("side-sub").textContent = `${t("stallProgress", { done: market.count, total: 8 })}${nx !== null ? ` · ${t("stallNext", { fruit: t(`fruit_${STALLS[market.stall].fruits[nx].id}`) })}` : ""}`;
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
  return { capped: false, glued: false, glueAds: 0, easier, freeHint, touched: false, won: false, over: false, spinLeft: 0, sharpLeft: 0, guide: false, patched: false, coinsExtra: 0, warnAt: 0 };
}

function newFruit(): void {
  sim = new PeelSim(rulesOf(def, lvl?.easier ?? false));
  view.build(def, sim);
  hold = null;
}

function setupLevel(level: LevelDef): void {
  def = level;
  paused = false;
  hold = null;
  applyCosmetics();
}

/** Which fruit at a normal level n: the stall's next fruit still to collect. */
function wantedOrder(n: number): Order {
  if (n <= 20) return { stall: 0, fruit: 0 };
  const nx = market.next;
  const rng = new Rng(seedOf(n, "order", market.stall));
  if (tagOf(n) !== "normal" || nx === null) return { stall: market.stall, fruit: rng.int(0, 7) };
  return { stall: market.stall, fruit: nx };
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const level = opts.override ? { ...opts.override, n } : await getLevel(n, wantedOrder(n), wantedOrder(n + 1));
  setupLevel(level);
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  newFruit();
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
  if (EN[`tip_${n}`] && firstTry) coach.tip(t(`tip_${n}`), { point: n === 1 ? () => (busy || lvl.touched ? null : view.bladeToClient(0.12)) : undefined });
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) {
    d().inv.guide++;
    save.touch();
    coach.tip(t("freeHint"));
  }
  renderHud();
  redrawMarket();
  if (started && (def.tag === "big" || def.tag === "grand") && !lvl.easier && firstTry && n > 20) await offerBoost();
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [10]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🍎", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🧭</div><h2>${t("boostTitle")}</h2>`;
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

function playable(): boolean {
  return !!sim && !busy && !inModal && !lvl.won && !lvl.over && !paused;
}

// ---------------------------------------------------------------- peeling

function onPointerDown(e: PointerEvent): void {
  unlockAudio();
  if (!playable() || hold || !sim) return;
  try {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  } catch {
    // Synthetic or already-gone pointers can't be captured; the hold still works.
  }
  hold = { id: e.pointerId, y0: e.clientY, s0: sim.blade, y: e.clientY };
  if (!lvl.touched) {
    lvl.touched = true;
    platform.gameplayStart();
    coach.stopPointing();
  }
}

function onPointerMove(e: PointerEvent): void {
  if (hold && e.pointerId === hold.id) hold.y = e.clientY;
}

function endHold(): void {
  hold = null;
}

/** Where the knife should be: the press point plus the drag, scaled to the fruit's height on screen. */
function target(): number | null {
  if (!hold || !sim) return null;
  return Math.max(0, Math.min(1, hold.s0 + (hold.y - hold.y0) / view.sidePixels()));
}

function onEvents(ev: PeelEvent[]): void {
  for (const e of ev) {
    if (e === "creak") {
      sfx.creak();
      haptic("light");
      const now = performance.now();
      if (now - lvl.warnAt > 3000) {
        lvl.warnAt = now;
        toast(t("strainWarn"), 1100);
      }
    } else if (e === "snap") {
      endHold();
      lvl.over = true;
      view.snap();
      sfx.snap();
      haptic("heavy");
      void onSnapped();
    } else if (e === "finish") {
      endHold();
      void finish();
    }
  }
}

function update(dt: number): void {
  if (!sim || !lvl || inModal || paused || lvl.won || lvl.over || busy) return;
  dt = Math.min(dt, 0.05);
  if (hold) {
    if (lvl.spinLeft > 0) lvl.spinLeft = Math.max(0, lvl.spinLeft - dt);
    if (lvl.sharpLeft > 0) lvl.sharpLeft = Math.max(0, lvl.sharpLeft - dt);
  }
  const before = sim.blade;
  const ev = sim.update(dt, { target: target(), spinScale: lvl.spinLeft > 0 ? 0.5 : 1, strainScale: lvl.sharpLeft > 0 ? 0.5 : 1 });
  if (hold) {
    const speed = Math.abs(sim.blade - before) / Math.max(1e-4, dt) / Math.max(1e-4, sim.idealSpeed(sim.blade));
    sfx.peel(0.3 + Math.min(0.7, speed * 0.2));
    const now = performance.now();
    if (now - lastTick > 120) {
      lastTick = now;
      haptic("tick");
    }
  }
  onEvents(ev);
  renderMeters();
}

async function onSnapped(): Promise<void> {
  await new Promise((r) => setTimeout(r, 700));
  let action = "retry" as "ad" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💥</div><h2>${t("snapped")}</h2>`;
    box.append(para(t("snappedBody")));
    if (platform.rewardedAvailable && lvl.glueAds < ECONOMY.glueAdsPerLevel)
      box.append(
        button(`🎬 ${t("glue")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.glueAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad" && sim) {
    sim.glue();
    lvl.glued = true;
    lvl.capped = true;
    lvl.over = false;
    view.build(def, sim);
    sfx.power();
    renderHud();
  } else await onRestart();
}

// ---------------------------------------------------------------- pause / restart

function showPause(): Promise<void> {
  paused = true;
  endHold();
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
  hold = null;
  if (playMode === "daily") return void (await startDaily());
  platform.levelFail();
  const r = (restarts.get(def.n) ?? 0) + 1;
  restarts.set(def.n, r);
  const override = devDef && def.tag === "custom" ? devDef : def;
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
  if (!sim || busy || inModal || lvl.won || lvl.over) return;
  if (!isUnlocked(id)) {
    toast(playMode === "daily" && !DAILY_POWER_UPS.includes(id) ? t("dailyOnlySome") : t("locked_at", { n: puInfo(id).unlockLevel }));
    return;
  }
  if ((id === "guide" && lvl.guide) || (id === "spin" && lvl.spinLeft > 0) || (id === "sharp" && lvl.sharpLeft > 0) || (id === "patch" && lvl.patched)) return;
  if (d().inv[id] <= 0 && !(await acquire(id))) return;
  if (id === "guide") {
    lvl.guide = true;
    view.setGuide(true);
  } else if (id === "spin") lvl.spinLeft = ECONOMY.spinSeconds;
  else if (id === "sharp") lvl.sharpLeft = ECONOMY.sharpSeconds;
  else if (id === "patch") lvl.patched = true;
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
  sfx.power();
  renderHud();
}

// ---------------------------------------------------------------- finishing

function recordSkill(cov: number): void {
  d().skill.push(cov < 0.9 ? 1 : 0);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 0.5;
}

async function finish(): Promise<void> {
  if (!sim || lvl.won || lvl.over) return;
  if (lvl.patched) sim.patch();
  const cov = sim.coverage;
  const stars = currentStars();
  sfx.finish();
  haptic("success");
  await view.finish();
  if (stars === 0) {
    lvl.over = true;
    sfx.fail();
    await ui.openModal((box, close) => {
      box.innerHTML = `<div class="big-icon">🤔</div><h2>${t("notEnough")}</h2>`;
      box.append(para(t("notEnoughBody", { n: Math.floor(cov * 100) })), button(`⟲ ${t("tryAgain")}`, "plain", close));
    });
    await onRestart();
    return;
  }
  lvl.won = true;
  coach.clear();
  if (playMode === "daily") await winDaily(cov, stars);
  else await winLevel(cov, stars);
}

async function winLevel(cov: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const n = def.n;
  const perfect = !lvl.easier && stars === 3 && !lvl.capped;
  const firstTry = (restarts.get(n) ?? 0) === 0;
  const coins = levelCoins(n, stars, firstTry, def.tag) + lvl.coinsExtra;
  const prev = d().stars[n] ?? 0;
  if (stars > prev) {
    d().stars[n] = stars;
    d().totalStars += stars - prev;
  }
  d().coins += coins;
  d().level = Math.max(d().level, n + 1);
  d().levelsSinceAd++;
  platform.levelComplete();
  const fr = fruitById(def.fruit);
  const inStall = def.stall === market.stall;
  const spot = { s: stars, c: Math.round(cov * 1000) / 1000 };
  const fresh = inStall && stars >= 2 && market.add(fr.id, spot);
  const better = !fresh && stars >= 2 && (d().fruits[fr.id]?.c ?? 0) < spot.c;
  if (stars >= 2) d().fruits[fr.id] = { s: Math.max(d().fruits[fr.id]?.s ?? 0, stars), c: Math.max(d().fruits[fr.id]?.c ?? 0, spot.c) };
  d().market = market.serialize();
  const stallDone = fresh && market.complete;
  let reward: PowerUpId | null = null;
  if (stallDone) {
    const st = STALLS[market.stall];
    if (market.encore) d().encores++;
    else if (!d().stallsDone.includes(st.id)) d().stallsDone.push(st.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "guide";
    d().inv[reward]++;
  }
  if (fresh) d().coins += ECONOMY.fruitCoins;
  recordSkill(cov);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || fresh) platform.happyTime();
  if (stallDone) sfx.stall();
  else sfx.win();
  if (fresh) setTimeout(() => sfx.collect(), 500);
  haptic(stallDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${stallDone ? t("stallComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const c = document.createElement("canvas");
    c.className = "served";
    box.append(c, para(t("coverResult", { n: Math.floor(cov * 100) })));
    requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(150 * dpr);
      const g = c.getContext("2d")!;
      drawSculpture(g, fr, c.width * 0.42, c.height * 0.5, c.width * 0.8, cov);
      drawFruit(g, fr, c.width * 0.8, c.height * 0.7, c.width * 0.26, { peeled: 1 });
    });
    if (fresh) box.append(para(`${STALLS[market.stall].icon} ${t("addedToMarket", { fruit: t(`fruit_${fr.id}`) })}`));
    else if (better) box.append(para(t("marketBetter", { fruit: t(`fruit_${fr.id}`) })));
    if (stallDone && reward) box.append(para(`${STALLS[market.stall].icon} ${t(`stall_${STALLS[market.stall].id}`)} · +1 ${t(`pu_${reward}`)}`));
    const cw = document.createElement("div");
    cw.className = "coins-won";
    const total = coins + (fresh ? ECONOMY.fruitCoins : 0);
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: stallDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (stallDone) {
    if (!market.encore) await showStallDone(market.stall);
    const next = nextStall(d().stallsDone, d().totalStars, d().encores);
    const before = market.stall;
    market = new MarketProgress(next.stall, {}, next.encore);
    d().market = market.serialize();
    if (!next.encore && market.stall !== before) setTimeout(() => toast(t("stallOpened", { name: t(`stall_${STALLS[market.stall].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showStallDone(i: number): Promise<void> {
  const st = STALLS[i];
  const rewards = stallRewards(st.id);
  for (const r of rewards) if (!d().cosmetics.owned.includes(r.id)) d().cosmetics.owned.push(r.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${st.icon}</div><h2>${t("stallComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "market-canvas";
    box.append(c);
    requestAnimationFrame(() => drawMarket(c, i, market.filled));
    for (const r of rewards) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${r.swatch}"></span><b>${t("rewardKnife", { name: t(r.id) })}</b>`;
      box.append(sw);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the market

function showMarket(i = market.stall): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("market")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        STALLS.forEach((st, k) => {
          const open = stallOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? st.icon : `🔒 ${STALL_STARS[k]}★`;
          b.title = t(`stall_${st.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const filled = Object.fromEntries(STALLS[i].fruits.filter((f) => d().fruits[f.id]).map((f) => [f.id, d().fruits[f.id]]));
        const current = i === market.stall;
        const c = document.createElement("canvas");
        c.className = "market-canvas";
        box.append(tabs, para(`${t(`stall_${STALLS[i].id}`)}${current && market.encore ? ` · ${t("encore")}` : ""} · ${t("stallProgress", { done: Object.keys(filled).length, total: 8 })}`), c);
        requestAnimationFrame(() => drawMarket(c, i, filled, { highlight: current ? market.next ?? undefined : undefined }));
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
  const st = STALLS[def ? def.stall : market.stall];
  const light = cosmetic(c.light).light ?? cosmetic(DEFAULT_EQUIPPED.light).light!;
  view.applyStyle({ board: cosmetic(c.board).board ?? st.board, knife: cosmetic(c.knife).knife ?? ["#d8dee4", "#8a5a2a"], light });
  view.symbols = d().settings.colorblind;
  document.body.style.background = `linear-gradient(${light.bg[0]}, ${light.bg[1]})`;
  document.body.dataset.dark = c.light === "light_night" ? "1" : "0";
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
    { id: "knife", label: t("shopKnife") },
    { id: "board", label: t("shopBoard") },
    { id: "light", label: t("shopLight") },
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
    albumLabel: (id) => t(`stall_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, gridEl) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg,#b8e86a,#e8573a)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "peel_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "peel_remove_ads":
      d().noAds = true;
      break;
    case "peel_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "peel_coins_small":
      d().coins += 1000;
      break;
    case "peel_coins_medium":
      d().coins += 3000;
      break;
    case "peel_coins_large":
      d().coins += 8000;
      break;
    case "peel_powerup_bundle":
      inv.guide += 5;
      inv.spin += 3;
      inv.sharp += 2;
      inv.patch += 2;
      break;
    case "peel_cosmetics_all":
      for (const c of COSMETICS) if (!d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Peel

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupLevel(level);
  lvl = freshLevelState(false, false);
  newFruit();
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  const cols = ["#d7263d", "#f7931e", "#7cc242", "#f2c14e", "#e8307a", "#5a2a5a"];
  return cols[new Rng(seedOf(day, "calendar")).int(0, cols.length - 1)];
}

function drawMini(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = hex;
  g.beginPath();
  g.arc(x + s / 2, y + s * 0.55, s * 0.36, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#6a4a2a";
  g.lineWidth = Math.max(1, s * 0.06);
  g.beginPath();
  g.moveTo(x + s / 2, y + s * 0.2);
  g.lineTo(x + s * 0.56, y + s * 0.08);
  g.stroke();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🍎",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => `One Peel ${t("daily")} ${day}\n${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)} ${r.par}% 🍎\n🔥 ${currentStreak(d().daily, day)}`,
    colourOfDay: dailyColour,
    patch: drawMini,
    watchAd: () => watchAd("double"),
    onRetryUsed: () => save.touch(),
  });
  if (next === "play") await startDaily();
  else if (next === "back") await startLevel(d().level);
}

async function winDaily(cov: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const day = utcDayKey();
  const pct = Math.floor(cov * 100);
  if (recordDailyWin(d().daily, day, { moves: 100 - pct, par: pct, stars })) {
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
      redrawMarket();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🧺 ${t("market")}`, "plain", () => (close(), void showMarket())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        market = new MarketProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${marketHtml(true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🍎 ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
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
  canvas.addEventListener("pointerup", endHold);
  canvas.addEventListener("pointercancel", endHold);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-pause").addEventListener("click", () => !inModal && sim && !lvl.won && void showPause());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showMarket());
  $("side-display-btn").addEventListener("click", () => !inModal && void showMarket());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !sim) return;
    const k = e.key.toLowerCase();
    if (k === " ") return void showPause();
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "one-peel", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = { ...(JSON.parse(atob(q.get("def")!)) as LevelDef), tag: "custom" };
    (window as unknown as Record<string, unknown>).__peel = {
      get sim() { return sim; },
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get market() { return market; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      /** Dev: hold at knife position s for one frame of dt (null releases). */
      press: (s: number | null, dt = 1 / 60) => {
        if (!sim) return;
        if (s === null) return endHold();
        if (!hold) hold = { id: -1, y0: 0, s0: s, y: 0 };
        hold.s0 = s;
        hold.y0 = hold.y = 0;
        lvl.touched = true;
        update(dt);
      },
      update,
      finish,
      power: (id: PowerUpId) => onPowerUp(id),
      showMarket,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[one-peel] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  market = new MarketProgress(d().market.stall, d().market.filled, d().market.encore);
  view = new PeelView($<HTMLCanvasElement>("board"));
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 10));
    redrawMarket();
    fitLabel($("lvl-label"));
    fitLabel($("lvl-tag"), 9);
  };
  window.addEventListener("resize", resize);
  bindInput();
  const loop = new Loop((dt) => {
    update(dt);
    view.render(dt, !!hold);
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
    if (document.hidden && sim && lvl && !lvl.won && !lvl.over && !inModal && lvl.touched) void showPause();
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
  setTimeout(markLoaded, 1500);
  started = true;
  void INTRO;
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading One Peel.<br>${String(err)}</p>`;
});
