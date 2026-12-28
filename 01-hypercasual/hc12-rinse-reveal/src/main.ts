// Rinse Reveal: game controller. Wash grid + 2D view + forge UI shell + coach + platform (ads, saves).
// While the pointer is down, each frame sprays along the path from the last aim point to the new one
// and drains the tank; grime washes off, sparkles and stickers react, and the level finishes itself
// at 98% clean.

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
import type { LevelDef, NozzleId, SideDef } from "./logic/level.ts";
import { INTRO, NOZZLES, nozzle } from "./logic/level.ts";
import { AUTO_FINISH, WashGrid } from "./logic/wash.ts";
import { tagOf } from "./logic/generator.ts";
import { SETS, objectById } from "./logic/objects.ts";
import { getDaily, getLevel } from "./game/levels.ts";
import { GalleryProgress, SET_STARS, nextSet, setOpen } from "./game/gallery.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, setRewards } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { FAMILIES, PALETTES } from "./data/patterns.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { WashView } from "./view/wash.ts";
import { drawGallery, drawObject } from "./view/draw.ts";
import { Sfx, YARD_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["turbo"];
/** Touch: the nozzle aims this far above the finger (px). */
const TOUCH_OFFSET = 64;
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, YARD_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let gallery!: GalleryProgress;
let view!: WashView;
let def!: LevelDef;
let grid: WashGrid | null = null;
/** The pattern family shown on each side (owned ones swapped in). */
let families: string[] = [];
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;
let paused = false;

interface LevelState {
  water: number;
  tank: number;
  chipped: boolean;
  capped: boolean;
  /** Played on after the refill ad (★ only). */
  refilled: boolean;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  won: boolean;
  over: boolean;
  refillAds: number;
  turboLeft: number;
  /** 0 front, 1 back (two sides). */
  side: number;
  /** Cells washed clean in the current stroke (the combo). */
  comboCells: number;
  combo: number;
  coinsExtra: number;
  lowWarned: boolean;
  tooHardAt: number;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

interface Stroke {
  id: number;
  touch: boolean;
  aim: { x: number; y: number };
  last: { x: number; y: number };
}
let stroke: Stroke | null = null;
let nozzleId: NozzleId = "fan";
let hover: { x: number; y: number } | null = null;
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

function waterShare(): number {
  return lvl.tank > 0 ? Math.max(0, lvl.water / lvl.tank) : 1;
}

function currentStars(): number {
  const s = starsFor(waterShare(), lvl.chipped, lvl.capped, lvl.refilled);
  return lvl.easier ? 1 : s;
}

function side(): SideDef {
  return lvl.side === 1 && def.back ? def.back : def;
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
  const finishing = playMode === "levels" && gallery.has(def.object) && gallery.filled[def.object] === undefined && gallery.count === gallery.objects.length - 1;
  tag.textContent =
    playMode === "daily"
      ? utcDayKey()
      : def.back
        ? t(lvl.side ? "sideBack" : "sideFront")
        : finishing
          ? t("tag_finishing")
          : def.tag === "big"
            ? t("tag_big")
            : def.tag === "grand"
              ? t("tag_grand")
              : def.tag === "breather"
                ? t("tag_breather")
                : t(`obj_${def.object}`);
  if (def.tag === "breather") tag.classList.add("breather");
  if (finishing) tag.classList.add("finishing");
  fitLabel(tag, 9);
  $("coin-count").textContent = String(d().coins);
  renderMeters();
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🫧 ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  $("btn-pause").querySelector(".ic")!.textContent = paused ? "▶" : "⏸";
  renderNozzles();
  renderPowerups();
}

function renderMeters(): void {
  const c = grid ? grid.cleanShare : 0;
  $("clean-fill").style.width = `${Math.min(100, c * 100)}%`;
  $("clean-num").textContent = `${Math.floor(c * 100)}%`;
  const w = waterShare();
  const wf = $("water-fill");
  wf.style.width = `${w * 100}%`;
  wf.classList.toggle("low", lvl.tank > 0 && w < ECONOMY.starAt[1]);
  $("water").style.visibility = lvl.tank > 0 ? "visible" : "hidden";
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  const parts: string[] = [];
  if (lvl.turboLeft > 0) parts.push(`🌀 ${Math.ceil(lvl.turboLeft)}`);
  if (lvl.combo > 1) parts.push(`×${lvl.combo}`);
  const fx = parts.join("  ");
  if ($("effects").textContent !== fx) $("effects").textContent = fx;
}

function renderNozzles(): void {
  const wrap = $("nozzles");
  const list = def.nozzles;
  if (list.length < 2) {
    wrap.innerHTML = "";
    return;
  }
  if (wrap.childElementCount !== list.length) {
    wrap.innerHTML = "";
    list.forEach((id, i) => {
      const b = document.createElement("button");
      b.dataset.id = id;
      b.title = `${i + 1}`;
      b.addEventListener("click", () => selectNozzle(id));
      wrap.append(b);
    });
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as NozzleId;
    b.textContent = `${id === "fan" ? "🌬" : id === "jet" ? "🎯" : "🫧"} ${t(`nozzle_${id}`)}`;
    b.classList.toggle("on", id === nozzleId);
    b.setAttribute("aria-label", t(`nozzle_${id}_desc`));
  }
}

function selectNozzle(id: NozzleId): void {
  if (!def.nozzles.includes(id) || nozzleId === id) return;
  nozzleId = id;
  sfx.switchNozzle();
  haptic("light");
  renderNozzles();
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-pause", "pause"], ["btn-restart", "restart"], ["mini-display-btn", "gallery"], ["side-display-btn", "gallery"]]) {
    document.getElementById(elId)?.setAttribute("aria-label", t(key));
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as PowerUpId;
    b.setAttribute("aria-label", t(`pu_${id}`));
    const unlocked = isUnlocked(id);
    const badge = b.querySelector("b")!;
    b.classList.toggle("locked", !unlocked);
    b.classList.toggle("active", id === "turbo" && lvl.turboLeft > 0);
    badge.className = "";
    if (!unlocked) badge.textContent = "🔒";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function galleryHtml(full: boolean): string {
  const st = SETS[gallery.set];
  const pct = Math.round((100 * gallery.count) / gallery.objects.length);
  const nextId = gallery.next;
  const next = nextId ? objectById(nextId) : null;
  if (!full) return `<span class="ic">${next?.icon ?? st.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${gallery.count}/${gallery.objects.length}</span>`;
  return `<div class="display-full"><div class="head"><span>${st.icon}</span><span>${t(`set_${st.id}`)}${gallery.encore ? ` · ${t("encore")}` : ""}</span></div><div class="row"><span class="ic">${next?.icon ?? "✨"}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${gallery.count}/${gallery.objects.length}</span></div></div>`;
}

function redrawGallery(): void {
  $("mini-display-btn").innerHTML = galleryHtml(false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = galleryHtml(true);
    const next = gallery.next;
    $("side-sub").textContent = `${t("setProgress", { done: gallery.count, total: gallery.objects.length })}${next ? ` · ${t("setNext", { obj: t(`obj_${next}`) })}` : ""}`;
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
  const tank = def.tank * (easier ? 1.3 : 1);
  return { water: tank, tank, chipped: false, capped: false, refilled: false, easier, freeHint, touched: false, won: false, over: false, refillAds: 0, turboLeft: 0, side: 0, comboCells: 0, combo: 1, coinsExtra: 0, lowWarned: false, tooHardAt: 0 };
}

/** Which pattern family a side shows: the tutorial's own, a newly won one, or one the player owns. */
function pickFamily(level: LevelDef, sd: SideDef, k: number): string {
  if (playMode === "daily" || level.n <= 20 || level.tag === "custom") return sd.pattern.family;
  const fresh = d().newPatterns?.shift();
  if (fresh) {
    save.touch();
    setTimeout(() => toast(t("newPattern", { name: t(`pattern_${fresh}`) }), 3500), 400);
    return fresh;
  }
  const owned = FAMILIES.filter((f) => d().cosmetics.owned.includes(`pattern_${f.id}`));
  return owned[new Rng(seedOf(level.n, "pattern", k, owned.length)).int(0, owned.length - 1)]?.id ?? "stripes";
}

function setupLevel(level: LevelDef, easier: boolean): void {
  def = level;
  families = [pickFamily(def, def, 0)];
  if (def.back) families.push(pickFamily(def, def.back, 1));
  grid = new WashGrid(def, def);
  view.build(grid, def, def, families[0]);
  stroke = null;
  paused = false;
  if (!def.nozzles.includes(nozzleId)) nozzleId = "fan";
  void easier;
}

/** The gallery object a normal level n should wash (undefined: let the generator choose). */
function wantedObject(n: number, skip?: string): string | undefined {
  if (n <= 20 || tagOf(n) !== "normal" || (Object.values(INTRO) as number[]).includes(n)) return undefined;
  return gallery.objects.find((o) => gallery.filled[o.id] === undefined && o.id !== skip)?.id;
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const object = wantedObject(n);
  const level = opts.override ? { ...opts.override, n } : await getLevel(n, object, wantedObject(n + 1, object));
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
  for (const z of NOZZLES) if (n === z.unlock && z.unlock > 1) coach.unlock(z.id === "jet" ? "🎯" : "🫧", t(`nozzle_${z.id}`), t(`nozzle_${z.id}_desc`), 0, null);
  const firstTry = (restarts.get(n) ?? 0) === 0;
  if (EN[`tip_${n}`] && firstTry) coach.tip(t(`tip_${n}`), { point: introPoint(n) });
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) {
    d().inv.bucket++;
    save.touch();
    coach.tip(t("freeHint"));
  }
  renderHud();
  redrawGallery();
  if (started && (def.tag === "big" || def.tag === "grand") && !lvl.easier && firstTry && n > 20) await offerBoost();
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const g = grid;
  if (!g) return undefined;
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n || lvl.touched ? null : fn());
  if (n === 1) return live(() => view.gridToClient(g.w / 2, g.h * 0.55));
  if (n === 3 && g.sparkles[0]) return live(() => view.gridToClient(g.sparkles[0].x, g.sparkles[0].y));
  if (n === INTRO.gum && def.gum[0]) return live(() => view.gridToClient(def.gum[0][0], def.gum[0][1]));
  if (n === INTRO.stickers && def.stickers[0]) return live(() => view.gridToClient(def.stickers[0].x, def.stickers[0].y));
  return undefined;
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [7, 10]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🫧", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: [...NOZZLES.filter((z) => level >= z.unlock).map((z) => t(`nozzle_${z.id}_desc`)), ...tips.twists].map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🌀</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    d().inv.turbo++;
    save.touch();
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

// ---------------------------------------------------------------- washing

function aimPoint(e: PointerEvent, touch: boolean): { x: number; y: number } {
  return view.clientToGrid(e.clientX, e.clientY - (touch ? TOUCH_OFFSET : 0));
}

function onPointerDown(e: PointerEvent): void {
  unlockAudio();
  if (!playable() || stroke) return;
  const touch = e.pointerType !== "mouse";
  const p = aimPoint(e, touch);
  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  stroke = { id: e.pointerId, touch, aim: p, last: p };
  lvl.comboCells = 0;
  lvl.combo = 1;
  markTouched();
}

function onPointerMove(e: PointerEvent): void {
  if (!grid) return;
  if (stroke && e.pointerId === stroke.id) {
    stroke.aim = aimPoint(e, stroke.touch);
    return;
  }
  if (e.pointerType === "mouse") hover = playable() ? aimPoint(e, false) : null;
}

function endStroke(): void {
  if (!stroke) return;
  const touch = stroke.touch;
  stroke = null;
  lvl.comboCells = 0;
  if (lvl.combo > 1) lvl.combo = 1;
  if (touch) hover = null;
  renderMeters();
}

/** One frame of spraying (and the tank draining) while the pointer is down. */
function washFrame(dt: number): void {
  const g = grid!;
  const s = stroke!;
  if (lvl.tank > 0 && lvl.water <= 0) return;
  const turbo = lvl.turboLeft > 0;
  const res = g.spray(s.last.x, s.last.y, s.aim.x, s.aim.y, nozzleId, dt, turbo);
  s.last = { ...s.aim };
  if (lvl.tank > 0) lvl.water = Math.max(0, lvl.water - nozzle(nozzleId).use * dt);
  if (nozzleId === "soap") sfx.foam();
  else sfx.hiss(res.removed * 30, nozzleId === "jet" || turbo);
  if (res.removed > 0) {
    if (res.at && Math.random() < 0.5) view.splash(res.at, res.removed * 20);
    const now = performance.now();
    if (now - lastTick > 80) {
      lastTick = now;
      haptic("tick");
    }
  }
  if (res.newlyClean > 0) {
    lvl.comboCells += res.newlyClean;
    const combo = 1 + ECONOMY.comboAt.filter((c) => lvl.comboCells >= c).length;
    if (combo > lvl.combo) {
      lvl.combo = combo;
      lvl.coinsExtra += combo - 1;
      toast(t("combo", { n: combo }), 900);
    }
    if (res.newlyClean > 25 && Math.random() < 0.3) sfx.squeak();
  }
  for (const si of res.sparkles) {
    view.sparkleFound(si);
    sfx.sparkle();
    haptic("light");
    d().sparkles++;
    lvl.coinsExtra += ECONOMY.sparkleCoins;
    const at = view.sparkleClient(si);
    if (at) ui.floatText(`+${ECONOMY.sparkleCoins} 🪙`, at.x, at.y);
  }
  if (res.chipped && !lvl.chipped) {
    lvl.chipped = true;
    sfx.chip();
    haptic("medium");
    toast(t("stickerChipped"), 1800);
  }
  if (res.tooHard && res.removed === 0) {
    const now = performance.now();
    if (now - lvl.tooHardAt > 4000 && def.nozzles.length > 1) {
      lvl.tooHardAt = now;
      toast(t("tooHard"), 1500);
    }
  }
  if (lvl.tank > 0 && !lvl.lowWarned && waterShare() < ECONOMY.starAt[1]) {
    lvl.lowWarned = true;
    sfx.gurgle();
    toast(t("lowWater"), 1500);
  }
}

function update(dt: number): void {
  if (!grid || !lvl || inModal || paused || lvl.won || lvl.over || busy) {
    view.setAim(null, false, nozzleId, false);
    return;
  }
  dt = Math.min(dt, 0.05);
  if (lvl.turboLeft > 0) lvl.turboLeft = Math.max(0, lvl.turboLeft - dt);
  if (stroke) washFrame(dt);
  grid.update(dt);
  const aim = stroke ? stroke.aim : hover;
  view.setAim(aim, !!stroke && (lvl.tank === 0 || lvl.water > 0), nozzleId, lvl.turboLeft > 0);
  view.pulse = grid.cleanShare >= 0.9;
  renderMeters();
  if (grid.cleanShare >= AUTO_FINISH) void finish();
  else if (lvl.tank > 0 && lvl.water <= 0 && !lvl.over) {
    lvl.over = true;
    endStroke();
    void onDry();
  }
}

async function onDry(): Promise<void> {
  sfx.dry();
  haptic("heavy");
  const el = $("water");
  el.classList.remove("empty");
  void el.offsetWidth;
  el.classList.add("empty");
  await new Promise((r) => setTimeout(r, 400));
  let action = "retry" as "ad" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💧</div><h2>${t("tankEmpty")}</h2>`;
    box.append(para(t("tankEmptyBody")));
    if (platform.rewardedAvailable && lvl.refillAds < ECONOMY.refillAdsPerLevel)
      box.append(
        button(`🎬 ${t("refill")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.refillAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad") {
    lvl.water = lvl.tank * ECONOMY.refillShare;
    lvl.refilled = true;
    lvl.over = false;
    lvl.lowWarned = false;
    sfx.power();
    renderHud();
  } else await onRestart();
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
  const override = devDef && def.tag === "custom" ? devDef : undefined;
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
  if (!grid || busy || inModal || lvl.won || lvl.over) return;
  if (!isUnlocked(id)) {
    toast(playMode === "daily" && !DAILY_POWER_UPS.includes(id) ? t("dailyOnlySome") : t("locked_at", { n: puInfo(id).unlockLevel }));
    return;
  }
  if (id === "turbo" && lvl.turboLeft > 0) return;
  if (d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "turbo") lvl.turboLeft = ECONOMY.turboSeconds;
  else if (id === "bucket") lvl.water = Math.min(lvl.tank * 1.4, lvl.water + lvl.tank * ECONOMY.bucketShare);
  else if (id === "squeegee") {
    // The grimiest band across the object, about a Fan's width tall.
    const g = grid;
    const half = nozzle("fan").radius;
    let best = 0, bestY = g.h / 2;
    for (let y = half; y < g.h - half; y += 2) {
      let dirt = 0;
      for (let j = Math.floor(y - half); j <= y + half; j++) for (let i = 0; i < g.w; i++) if (g.isDirty(j * g.w + i)) dirt++;
      if (dirt > best) (best = dirt, (bestY = y));
    }
    g.squeegee(bestY, half);
  } else if (id === "rain") grid.shower();
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
  sfx.power();
  renderHud();
}

// ---------------------------------------------------------------- win

function recordSkill(share: number): void {
  d().skill.push(share < ECONOMY.starAt[1] ? 1 : 0);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 0.5;
}

/** 98% clean: the last specks rinse away and the pattern pops (or the object flips to its back). */
async function finish(): Promise<void> {
  if (!grid || lvl.won || lvl.over) return;
  lvl.won = true;
  endStroke();
  coach.clear();
  grid.finishAll();
  sfx.reveal();
  haptic("success");
  await view.reveal();
  if (def.back && lvl.side === 0) {
    lvl.side = 1;
    sfx.flip();
    await view.flip(() => {
      grid = new WashGrid(def, def.back);
      view.build(grid, def, def.back, families[1]);
    });
    lvl.won = false;
    toast(t("flipNow"), 2000);
    renderHud();
    return;
  }
  const share = waterShare();
  const stars = currentStars();
  await new Promise((r) => setTimeout(r, 250));
  if (playMode === "daily") await winDaily(share, stars);
  else await winLevel(share, stars);
}

async function winLevel(share: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const n = def.n;
  const perfect = !lvl.easier && stars === 3 && !lvl.chipped && !lvl.capped && !lvl.refilled;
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
  const st = SETS[gallery.set];
  const inSet = gallery.has(def.object);
  const fresh = inSet && gallery.add(def.object, { s: stars, f: families[0], p: def.pattern.palette });
  d().gallery = gallery.serialize();
  const setDone = fresh && gallery.complete;
  let reward: PowerUpId | null = null;
  if (setDone) {
    if (gallery.encore) d().encores++;
    else if (!d().setsDone.includes(st.id)) d().setsDone.push(st.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "turbo";
    d().inv[reward]++;
  }
  recordSkill(share);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || setDone) platform.happyTime();
  if (setDone) sfx.set();
  else sfx.win();
  haptic(setDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${setDone ? t("setComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const c = document.createElement("canvas");
    c.className = "washed";
    box.append(c);
    requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(140 * dpr);
      drawObject(c.getContext("2d")!, def.object, c.width * 0.06, c.width * 0.06, c.width * 0.88, families[0], def.pattern.palette, { gold: gallery.encore && inSet });
    });
    if (lvl.tank > 0) box.append(para(t("waterLeft", { n: Math.round(share * 100) })));
    if (fresh) box.append(para(`${st.icon} ${t("addedToGallery", { name: t(`set_${st.id}`), obj: t(`obj_${def.object}`) })}`));
    if (setDone && reward) box.append(para(`${st.icon} ${t(`set_${st.id}`)} · +1 ${t(`pu_${reward}`)}`));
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: setDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (setDone) {
    if (!gallery.encore) await showSetDone(gallery.set);
    const next = nextSet(d().setsDone, d().totalStars, d().encores);
    const before = gallery.set;
    gallery = new GalleryProgress(next.set, {}, next.encore);
    d().gallery = gallery.serialize();
    if (!next.encore && gallery.set !== before) setTimeout(() => toast(t("setOpened", { name: t(`set_${SETS[gallery.set].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showSetDone(i: number): Promise<void> {
  const st = SETS[i];
  const rewards = setRewards(st.id);
  for (const r of rewards)
    if (!d().cosmetics.owned.includes(r.id)) {
      d().cosmetics.owned.push(r.id);
      (d().newPatterns ??= []).push(r.id.replace("pattern_", ""));
    }
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${st.icon}</div><h2>${t("setComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "gallery-canvas";
    box.append(c);
    requestAnimationFrame(() => drawGallery(c, i, gallery.filled));
    for (const r of rewards) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${r.swatch}"></span><b>${t("rewardPattern", { name: t(r.id) })}</b>`;
      box.append(sw);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the gallery

function showGallery(i = gallery.set): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("gallery")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        SETS.forEach((st, k) => {
          const open = setOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? st.icon : `🔒 ${SET_STARS[k]}★`;
          b.title = t(`set_${st.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const done = d().setsDone.includes(SETS[i].id);
        const current = i === gallery.set;
        const filled = current ? gallery.filled : done ? Object.fromEntries(SETS[i].objects.map((o, k) => [o.id, { s: 3, f: FAMILIES[k % FAMILIES.length].id, p: k % PALETTES.length }])) : {};
        const c = document.createElement("canvas");
        c.className = "gallery-canvas";
        const count = current ? gallery.count : done ? 8 : 0;
        box.append(tabs, para(`${t(`set_${SETS[i].id}`)}${current && gallery.encore ? ` · ${t("encore")}` : ""} · ${t("setProgress", { done: count, total: 8 })}`), c);
        requestAnimationFrame(() => drawGallery(c, i, filled, { gold: current && gallery.encore, highlight: current ? gallery.next ?? undefined : undefined }));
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
  const yard = cosmetic(c.yard).yard ?? cosmetic(DEFAULT_EQUIPPED.yard).yard!;
  view.applyYard(yard);
  view.applyNozzleSkin(cosmetic(c.nozzle).nozzle ?? ["#e0b04a", "#7a5a1a"]);
  view.applyWater(cosmetic(c.water).water ?? { color: "#d8f0ff", rainbow: 0, bubbles: false });
  view.symbols = d().settings.colorblind;
  document.body.style.background = `linear-gradient(${yard.skyTop}, ${yard.skyBottom})`;
  document.body.dataset.dark = c.yard === "yard_night" ? "1" : "0";
}

function equip(id: string): void {
  if (!d().cosmetics.owned.includes(id)) return;
  const slot = cosmetic(id).slot;
  if (slot !== "pattern") d().cosmetics[slot] = id;
  save.touch();
  applyCosmetics();
}

function showShop(): void {
  if (d().level <= ECONOMY.shopLevel) return void toast(t("shopLocked", { n: ECONOMY.shopLevel }));
  const ex = appExtras;
  const tabs: Array<{ id: CosmeticSlot; label: string }> = [
    { id: "pattern", label: t("shopPattern") },
    { id: "nozzle", label: t("shopNozzle") },
    { id: "water", label: t("shopWater") },
    { id: "yard", label: t("shopYard") },
  ];
  void forgeShowShop(ui, {
    tabs,
    // Pattern families can be won from sets or bought (so they show a price, not only the set).
    items: COSMETICS.map((c) => ({ id: c.id, tab: c.slot, price: c.price, album: c.slot === "pattern" ? undefined : c.album, swatch: c.swatch })),
    coins: () => d().coins,
    isOwned: (id) => d().cosmetics.owned.includes(id),
    inUse: (id) => (cosmetic(id).slot === "pattern" ? d().cosmetics.owned.includes(id) : d().cosmetics[cosmetic(id).slot as Exclude<CosmeticSlot, "pattern">] === id),
    equip,
    buy: (item) => {
      d().coins -= item.price;
      d().cosmetics.owned.push(item.id);
      if (cosmetic(item.id).slot === "pattern") (d().newPatterns ??= []).push(item.id.replace("pattern_", ""));
      sfx.coin();
      renderHud();
    },
    albumLabel: (id) => t(`set_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, gridEl) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg,#bfe6ff,#ffd166)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "rinse_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "rinse_remove_ads":
      d().noAds = true;
      break;
    case "rinse_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "rinse_coins_small":
      d().coins += 1000;
      break;
    case "rinse_coins_medium":
      d().coins += 3000;
      break;
    case "rinse_coins_large":
      d().coins += 8000;
      break;
    case "rinse_powerup_bundle":
      inv.turbo += 5;
      inv.bucket += 3;
      inv.squeegee += 2;
      inv.rain += 2;
      break;
    case "rinse_cosmetics_all":
      for (const c of COSMETICS) if (!d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Wash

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
  return PALETTES[new Rng(seedOf(day, "calendar")).int(0, PALETTES.length - 1)][1];
}

function drawDrop(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = "#eaf6ff";
  g.beginPath();
  g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.25);
  g.fill();
  g.fillStyle = hex;
  g.beginPath();
  g.moveTo(x + s * 0.5, y + s * 0.18);
  g.quadraticCurveTo(x + s * 0.78, y + s * 0.55, x + s * 0.5, y + s * 0.8);
  g.quadraticCurveTo(x + s * 0.22, y + s * 0.55, x + s * 0.5, y + s * 0.18);
  g.fill();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🫧",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => `Rinse Reveal ${t("daily")} ${day}\n${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)} ${r.par}% 💧 🫧\n🔥 ${currentStreak(d().daily, day)}`,
    colourOfDay: dailyColour,
    patch: drawDrop,
    watchAd: () => watchAd("double"),
    onRetryUsed: () => save.touch(),
  });
  if (next === "play") await startDaily();
  else if (next === "back") await startLevel(d().level);
}

async function winDaily(share: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const day = utcDayKey();
  const pct = Math.round(share * 100);
  // Lower "moves" is better in forge's daily record: store the water used, show the water left.
  if (recordDailyWin(d().daily, day, { moves: 100 - pct, par: pct, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.bucket++;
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
      redrawGallery();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🖼 ${t("gallery")}`, "plain", () => (close(), void showGallery())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        gallery = new GalleryProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${galleryHtml(true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🫧 ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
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
    if (e.pointerType === "mouse" && !stroke) hover = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-pause").addEventListener("click", () => !inModal && grid && !lvl.won && void showPause());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showGallery());
  $("side-display-btn").addEventListener("click", () => !inModal && void showGallery());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !grid) return;
    const k = e.key.toLowerCase();
    if (k === " ") return void showPause();
    if (/^[1-3]$/.test(k)) {
      const id = def.nozzles[Number(k) - 1];
      if (id) selectNozzle(id);
      return;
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "rinse-reveal", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = { ...(JSON.parse(atob(q.get("def")!)) as LevelDef), tag: "custom" };
    (window as unknown as Record<string, unknown>).__rinse = {
      get grid() { return grid; },
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get gallery() { return gallery; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      selectNozzle,
      /** Dev: spray along grid points for `seconds` each (as a held drag). */
      spray: (pts: Array<[number, number]>, seconds = 0.05) => {
        if (!playable()) return;
        stroke = { id: -1, touch: false, aim: { x: pts[0][0], y: pts[0][1] }, last: { x: pts[0][0], y: pts[0][1] } };
        for (const [x, y] of pts) {
          if (!stroke) break;
          stroke.aim = { x, y };
          washFrame(seconds);
          grid!.update(seconds);
        }
        endStroke();
        renderMeters();
      },
      /** Dev: wash everything (the finish runs on the next frame). */
      clean: () => grid?.finishAll(),
      update,
      finish,
      power: (id: PowerUpId) => onPowerUp(id),
      showGallery,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[rinse-reveal] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  gallery = new GalleryProgress(d().gallery.set, d().gallery.filled, d().gallery.encore);
  view = new WashView($<HTMLCanvasElement>("board"));
  applyCosmetics();
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 8), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 62));
    redrawGallery();
    fitLabel($("lvl-label"));
    fitLabel($("lvl-tag"), 9);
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Rinse Reveal.<br>${String(err)}</p>`;
});
