// Latte Pour: game controller. Milk model + café view + forge UI shell + coach + platform (ads, saves).
// While the pointer is down the jug pours where it aims (a little above the finger on touch); the
// cup fills, spills count, and the pour is scored against the order card when served (or full).
// Etching levels switch to the toothpick once the cup is full.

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
import { INTRO, MILKS } from "./logic/level.ts";
import { PourSim, playScript, pourTime } from "./logic/pour.ts";
import type { PourEvent } from "./logic/pour.ts";
import { scoreCup } from "./logic/score.ts";
import { cardOf, tagOf } from "./logic/generator.ts";
import { CAFES, CAFE_STARS, regular } from "./logic/cafes.ts";
import { design } from "./logic/designs.ts";
import { getDaily, getLevel } from "./game/levels.ts";
import type { Order } from "./game/levels.ts";
import { AlbumProgress, cafeOpen, nextCafe } from "./game/album.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cafeRewards, cosmetic } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { LatteView } from "./view/latte.ts";
import { drawAlbum, drawFace, drawLatte } from "./view/draw.ts";
import { Sfx, CAFE_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["ghost"];
/** Touch: the jug aims this far above the finger (px). */
const TOUCH_OFFSET = 60;
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, CAFE_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let album!: AlbumProgress;
let view!: LatteView;
let def!: LevelDef;
let sim: PourSim | null = null;
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;
let paused = false;

interface LevelState {
  phase: "pour" | "etch";
  capped: boolean;
  /** Poured again after the fresh-cup ad (★ only, the best pour counts). */
  fresh: boolean;
  bestMatch: number;
  freshAds: number;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  won: boolean;
  over: boolean;
  slowLeft: number;
  ghost: boolean;
  rich: boolean;
  spoonArmed: boolean;
  /** 0 plain milk, 1 the coloured jug. */
  jug: number;
  match: number;
  matchAt: number;
  coinsExtra: number;
  rimWarnAt: number;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

interface Stroke {
  id: number;
  touch: boolean;
  aim: { x: number; y: number };
}
let stroke: Stroke | null = null;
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

function drinkName(lv: Pick<LevelDef, "design" | "milk">): string {
  const dn = t(`design_${lv.design}`);
  return lv.milk === "plain" ? dn : t("drinkWithMilk", { milk: t(`milk_${lv.milk}`), drink: dn });
}

function currentStars(match = lvl.match): number {
  const s = starsFor(Math.max(match, lvl.fresh ? lvl.bestMatch : 0), lvl.capped, lvl.fresh);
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
  const finishing = playMode === "levels" && def.cafe === album.cafe && album.filled[regular(def.cafe, def.regular).id] === undefined && album.count === 7;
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
              : t(`cafe_${CAFES[def.cafe].id}`);
  if (def.tag === "breather") tag.classList.add("breather");
  if (finishing) tag.classList.add("finishing");
  fitLabel(tag, 9);
  $("coin-count").textContent = String(d().coins);
  renderMeters();
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `☕ ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  $("btn-pause").querySelector(".ic")!.textContent = paused ? "▶" : "⏸";
  renderActions();
  renderPowerups();
}

function renderOrder(): void {
  const lc = $<HTMLCanvasElement>("order-latte");
  const g = lc.getContext("2d")!;
  g.clearRect(0, 0, lc.width, lc.height);
  drawLatte(g, def, lc.width / 2, lc.height / 2, lc.width * 0.42, cosmetic(d().cosmetics.cup).cup?.[0]);
  const fc = $<HTMLCanvasElement>("order-face");
  const fg = fc.getContext("2d")!;
  fg.clearRect(0, 0, fc.width, fc.height);
  const reg = regular(def.cafe, def.regular);
  drawFace(fg, reg.look, fc.width / 2, fc.height / 2, fc.width / 2 - 1);
  $("order-name").textContent = reg.name;
  $("order-drink").textContent = drinkName(def);
}

function renderMeters(): void {
  if (!sim) return;
  const f = Math.min(1, sim.fill);
  const ff = $("fill-fill");
  ff.style.width = `${f * 100}%`;
  ff.classList.toggle("high", f > 0.85);
  [...$("spills").children].forEach((el, i) => el.classList.toggle("off", i < sim!.spills));
  $("match-num").textContent = lvl.touched ? `${Math.round(Math.max(lvl.match, lvl.fresh ? lvl.bestMatch : 0))}%` : "";
  const stars = lvl.touched ? currentStars() : 0;
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  const parts: string[] = [];
  if (lvl.slowLeft > 0) parts.push(`🐢 ${Math.ceil(lvl.slowLeft)}`);
  if (lvl.phase === "etch") parts.push("🪵");
  if (lvl.spoonArmed) parts.push("🥄");
  const fx = parts.join("  ");
  if ($("effects").textContent !== fx) $("effects").textContent = fx;
  const serve = $<HTMLButtonElement>("btn-serve");
  serve.disabled = !(lvl.phase === "etch" || sim.fill >= serveAt()) || lvl.won || lvl.over;
}

/** Serving opens once most of the card's own pour is in (or half the cup, whichever is less). */
function serveAt(): number {
  return Math.min(ECONOMY.serveAt, (0.7 * pourTime(def.script)) / Math.max(0.1, sim?.rules.capacity ?? def.capacity));
}

function renderActions(): void {
  const serve = $<HTMLButtonElement>("btn-serve");
  serve.textContent = lvl.phase === "etch" ? `✓ ${t("done")}` : def.etch ? `🪵 ${t("etchNow")}` : `☕ ${t("serve")}`;
  const jb = $<HTMLButtonElement>("btn-jug");
  jb.hidden = def.milk === "plain" || lvl.phase === "etch";
  jb.textContent = lvl.jug ? `🥛 ${t("jugPlain")}` : `🎨 ${t(`milk_${def.milk}`)}`;
  jb.style.background = lvl.jug ? "" : MILKS[def.milk].colour;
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-pause", "pause"], ["btn-restart", "restart"], ["mini-display-btn", "album"], ["side-display-btn", "album"]]) {
    document.getElementById(elId)?.setAttribute("aria-label", t(key));
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as PowerUpId;
    b.setAttribute("aria-label", t(`pu_${id}`));
    const unlocked = isUnlocked(id);
    const badge = b.querySelector("b")!;
    b.classList.toggle("locked", !unlocked);
    b.classList.toggle("active", (id === "ghost" && lvl.ghost) || (id === "slow" && lvl.slowLeft > 0) || (id === "spoon" && lvl.spoonArmed) || (id === "rich" && lvl.rich));
    badge.className = "";
    if (!unlocked) badge.textContent = "🔒";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function albumHtml(full: boolean): string {
  const cafe = CAFES[album.cafe];
  const pct = Math.round((100 * album.count) / 8);
  if (!full) return `<span class="ic">${cafe.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${album.count}/8</span>`;
  const nx = album.next;
  return `<div class="display-full"><div class="head"><span>${cafe.icon}</span><span>${t(`cafe_${cafe.id}`)}${album.encore ? ` · ${t("encore")}` : ""}</span></div><div class="row"><span class="ic">${nx !== null ? design(CAFES[album.cafe].menu[nx].design).icon : "✨"}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${album.count}/8</span></div></div>`;
}

function redrawAlbum(): void {
  $("mini-display-btn").innerHTML = albumHtml(false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = albumHtml(true);
    const nx = album.next;
    $("side-sub").textContent = `${t("cafeProgress", { done: album.count, total: 8 })}${nx !== null ? ` · ${t("cafeNext", { name: regular(album.cafe, nx).name })}` : ""}`;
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
  return { phase: "pour", capped: false, fresh: false, bestMatch: 0, freshAds: 0, easier, freeHint, touched: false, won: false, over: false, slowLeft: 0, ghost: false, rich: false, spoonArmed: false, jug: 0, match: 0, matchAt: 0, coinsExtra: 0, rimWarnAt: 0 };
}

/** A new, empty cup for the level (a restart or the fresh-cup ad). */
function newCup(): void {
  const easier = lvl?.easier ?? false;
  sim = new PourSim({ r: def.r, rim: def.rim * (easier ? 0.6 : 1), capacity: def.capacity * (easier ? 1.4 : 1), drift: def.drift, seed: def.seed + Math.floor(Math.random() * 1000) });
  view.build(def, sim);
  stroke = null;
}

function setupLevel(level: LevelDef): void {
  def = level;
  paused = false;
  stroke = null;
  hover = null;
  applyCosmetics();
  renderOrder();
}

/** Who orders at a normal level n: the café's next regular still to win over. */
function wantedOrder(n: number): Order {
  if (n <= 20) return { cafe: 0, regular: 0 };
  const nx = album.next;
  const rng = new Rng(seedOf(n, "order", album.cafe));
  if (tagOf(n) !== "normal" || nx === null) return { cafe: album.cafe, regular: rng.int(0, 7) };
  return { cafe: album.cafe, regular: nx };
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const order = wantedOrder(n);
  const level = opts.override ? { ...opts.override, n } : await getLevel(n, order, wantedOrder(n + 1));
  setupLevel(level);
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  newCup();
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
  if (EN[`tip_${n}`] && firstTry) coach.tip(t(`tip_${n}`), { point: introPoint(n) });
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) {
    d().inv.ghost++;
    save.touch();
    coach.tip(t("freeHint"));
  }
  renderHud();
  redrawAlbum();
  if (started && (def.tag === "big" || def.tag === "grand") && !lvl.easier && firstTry && n > 20) await offerBoost();
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n || lvl.touched ? null : fn());
  if (n === 1 || n === 3 || n === 9 || n === 16) {
    const first = def.script.find((k) => k.kind !== "lift");
    if (!first) return undefined;
    return live(() => view.cupToClient(first.from[0] * def.r, first.from[1] * def.r));
  }
  if (n === INTRO.colours) return live(() => {
    const r = $("btn-jug").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  return undefined;
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [9, 10, 16]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "☕", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">👻</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    lvl.ghost = true;
    view.setGhost(true);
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
  return !!sim && !busy && !inModal && !lvl.won && !lvl.over && !paused;
}

// ---------------------------------------------------------------- pouring

function aimPoint(e: PointerEvent, touch: boolean): { x: number; y: number } {
  return view.clientToCup(e.clientX, e.clientY - (touch ? TOUCH_OFFSET : 0));
}

function onPointerDown(e: PointerEvent): void {
  unlockAudio();
  if (!playable() || stroke) return;
  const touch = e.pointerType !== "mouse";
  if (lvl.spoonArmed) {
    // The Spoon: scoop where tapped (no offset: the spoon goes where the finger is).
    const p = view.clientToCup(e.clientX, e.clientY);
    const th = -sim!.theta;
    const cx = p.x * Math.cos(th) - p.y * Math.sin(th), cy = p.x * Math.sin(th) + p.y * Math.cos(th);
    const n = sim!.foam.scoop(cx, cy, def.r * ECONOMY.spoonRadius);
    lvl.spoonArmed = false;
    d().inv.spoon = Math.max(0, d().inv.spoon - 1);
    lvl.capped = true;
    save.touch();
    if (n > 0) sfx.bloom();
    haptic("light");
    view.stir(10);
    lvl.matchAt = 0;
    renderHud();
    return;
  }
  const p = aimPoint(e, touch);
  try {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  } catch {
    // Synthetic or already-gone pointers can't be captured; the stroke still works.
  }
  stroke = { id: e.pointerId, touch, aim: p };
  markTouched();
}

function onPointerMove(e: PointerEvent): void {
  if (!sim) return;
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
  if (touch) hover = null;
  renderMeters();
}

function onEvents(ev: PourEvent[]): void {
  for (const e of ev) {
    if (e === "bloom") sfx.bloom();
    else if (e === "spill") {
      const s = sim!;
      view.spill({ x: s.jug.x, y: s.jug.y });
      sfx.spill();
      haptic("medium");
      const el = $("spills");
      el.classList.remove("shake");
      void el.offsetWidth;
      el.classList.add("shake");
      toast(s.nearRim ? t("rimWarn") : t("tooFast"), 1300);
      if (s.spills >= ECONOMY.maxSpills && !lvl.over) {
        lvl.over = true;
        endStroke();
        void onRuined();
      }
    } else if (e === "full") {
      sfx.full();
      if (def.etch && lvl.phase === "pour") startEtch();
      else if (!lvl.over) {
        endStroke();
        toast(t("cupFull"), 1200);
        void serve();
      }
    }
  }
}

function update(dt: number): void {
  if (!sim || !lvl || inModal || paused || lvl.won || lvl.over || busy) {
    view.setJug(null, false, 0, false, 0);
    return;
  }
  dt = Math.min(dt, 0.05);
  if (lvl.slowLeft > 0) lvl.slowLeft = Math.max(0, lvl.slowLeft - dt);
  const etch = lvl.phase === "etch";
  const aim = stroke ? stroke.aim : null;
  const ev = sim.update(dt, { aim, etch, jug: lvl.jug, flow: lvl.slowLeft > 0 ? 0.5 : 1 });
  if (stroke) {
    view.stir(20);
    if (etch) sfx.etch();
    else if (!sim.full) {
      sfx.pour(0.6 + Math.min(0.4, sim.wobble));
      const now = performance.now();
      if (now - lastTick > 110) {
        lastTick = now;
        haptic("tick");
      }
    }
  }
  onEvents(ev);
  if (lvl.over || lvl.won) return;
  const at = stroke ? { x: sim.jug.x, y: sim.jug.y } : hover;
  view.setJug(at, !!stroke && !etch && !sim.full, stroke ? sim.wobble : 0, etch, lvl.jug);
  view.rimGlow = stroke && sim.nearRim ? 1 : 0;
  // The live match, a couple of times a second while the surface moves.
  const now = performance.now();
  if (lvl.touched && now - lvl.matchAt > 450) {
    lvl.matchAt = now;
    lvl.match = scoreCup(sim.foam, def.target, { loose: lvl.rich, spills: sim.spills });
  }
  renderMeters();
}

async function onRuined(): Promise<void> {
  sfx.ruined();
  haptic("heavy");
  await new Promise((r) => setTimeout(r, 400));
  let action = "retry" as "ad" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💦</div><h2>${t("ruined")}</h2>`;
    box.append(para(t("ruinedBody")));
    if (platform.rewardedAvailable && lvl.freshAds < ECONOMY.freshCupAdsPerLevel) box.append(button(`🎬 ${t("freshCup")}`, "ad", () => void freshCupAd(() => ((action = "ad"), close()))));
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad") startFreshCup();
  else await onRestart();
}

async function freshCupAd(done: () => void): Promise<void> {
  sfx.synth.setHostSuspended(true);
  const ok = await platform.rewarded();
  sfx.synth.setHostSuspended(false);
  if (ok) {
    lvl.freshAds++;
    done();
  } else toast(t("adUnavailable"));
}

/** The fresh-cup ad: a new cup, the best pour so far still counts (★ only). */
function startFreshCup(): void {
  lvl.bestMatch = Math.max(lvl.bestMatch, lvl.match);
  lvl.fresh = true;
  lvl.over = false;
  lvl.phase = "pour";
  lvl.match = 0;
  newCup();
  if (lvl.ghost) view.setGhost(true);
  if (lvl.rich) sim!.foam.stiff = true;
  sfx.power();
  renderHud();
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
  if ((id === "ghost" && lvl.ghost) || (id === "slow" && lvl.slowLeft > 0) || (id === "rich" && lvl.rich) || (id === "spoon" && lvl.spoonArmed)) return;
  if (d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "spoon") {
    // Used on the next tap.
    lvl.spoonArmed = true;
    toast(t("spoonTap"), 1500);
    renderHud();
    return;
  }
  if (id === "ghost") {
    lvl.ghost = true;
    view.setGhost(true);
  } else if (id === "slow") lvl.slowLeft = ECONOMY.slowSeconds;
  else if (id === "rich") {
    lvl.rich = true;
    sim.foam.stiff = true;
    lvl.matchAt = 0;
  }
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
  sfx.power();
  renderHud();
}

function switchJug(): void {
  if (!sim || def.milk === "plain" || lvl.phase === "etch" || lvl.won || lvl.over) return;
  lvl.jug = lvl.jug ? 0 : 1;
  sfx.switchJug();
  haptic("light");
  renderActions();
}

/** Etching levels: the pour's done, the toothpick comes out. */
function startEtch(): void {
  if (!sim || lvl.phase === "etch" || lvl.won || lvl.over) return;
  lvl.phase = "etch";
  endStroke();
  sfx.switchJug();
  toast(t("nowEtch"), 2500);
  renderHud();
}

// ---------------------------------------------------------------- serving

function recordSkill(match: number): void {
  d().skill.push(match < ECONOMY.starAt[1] ? 1 : 0);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 0.5;
}

/** Serve the cup (the button, or the cup's full): score it against the card. */
async function serve(): Promise<void> {
  if (!sim || lvl.won || lvl.over || busy) return;
  endStroke();
  const raw = scoreCup(sim.foam, def.target, { loose: lvl.rich, spills: sim.spills });
  const match = Math.max(raw, lvl.fresh ? lvl.bestMatch : 0);
  lvl.match = raw;
  const stars = currentStars(raw);
  if (stars === 0) {
    lvl.over = true;
    lvl.bestMatch = Math.max(lvl.bestMatch, raw);
    sfx.ruined();
    let action = "retry" as "ad" | "retry";
    await ui.openModal((box, close) => {
      box.innerHTML = `<div class="big-icon">🤔</div><h2>${t("notQuite")}</h2>`;
      box.append(comparePair(), para(t("notQuiteBody", { n: match, need: ECONOMY.starAt[0] })));
      if (platform.rewardedAvailable && lvl.freshAds < ECONOMY.freshCupAdsPerLevel) box.append(button(`🎬 ${t("freshCup")}`, "ad", () => void freshCupAd(() => ((action = "ad"), close()))));
      box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
    });
    if (action === "ad") startFreshCup();
    else await onRestart();
    return;
  }
  lvl.won = true;
  coach.clear();
  sfx.clink();
  haptic("success");
  await view.serve();
  await new Promise((r) => setTimeout(r, 200));
  if (playMode === "daily") await winDaily(match, stars);
  else await winLevel(match, stars);
}

/** The card and the player's cup side by side. */
function comparePair(): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "pair";
  const mine = sim ? { card: cardOf(sim.foam), r: def.r, milk: def.milk, cardRot: sim.theta } : def;
  for (const [src, label] of [[def, "📋"], [mine, "☕"]] as const) {
    const fig = document.createElement("figure");
    const c = document.createElement("canvas");
    fig.append(c, document.createTextNode(label));
    wrap.append(fig);
    requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(118 * dpr);
      drawLatte(c.getContext("2d")!, src, c.width / 2, c.height / 2, c.width * 0.42, cosmetic(d().cosmetics.cup).cup?.[0]);
    });
  }
  return wrap;
}

async function winLevel(match: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const n = def.n;
  const perfect = !lvl.easier && stars === 3 && !lvl.capped && !lvl.fresh && sim!.spills === 0;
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
  const reg = regular(def.cafe, def.regular);
  const inCafe = def.cafe === album.cafe;
  const fresh = inCafe && stars >= 2 && album.add(reg.id, { s: stars });
  if (stars >= 2) d().regulars[reg.id] = Math.max(d().regulars[reg.id] ?? 0, stars);
  d().album = album.serialize();
  const cafeDone = fresh && album.complete;
  let reward: PowerUpId | null = null;
  if (cafeDone) {
    const cafe = CAFES[album.cafe];
    if (album.encore) d().encores++;
    else if (!d().cafesDone.includes(cafe.id)) d().cafesDone.push(cafe.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "ghost";
    d().inv[reward]++;
  }
  if (fresh) d().coins += ECONOMY.regularCoins;
  recordSkill(match);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || fresh) platform.happyTime();
  if (cafeDone) sfx.cafe();
  else sfx.win();
  if (fresh) setTimeout(() => sfx.regular(), 500);
  haptic(cafeDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${cafeDone ? t("cafeComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars), comparePair(), para(t("matchResult", { n: match })));
    const rc = document.createElement("div");
    rc.className = "regular-card";
    const fc = document.createElement("canvas");
    rc.append(fc);
    const txt = document.createElement("div");
    txt.innerHTML = `<b>${fresh ? t("addedToAlbum", { name: reg.name }) : t("albumServed", { name: reg.name })}</b><small>${t(`trait_${reg.trait}`)}</small>`;
    rc.append(txt);
    box.append(rc);
    requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      fc.width = fc.height = Math.round(56 * dpr);
      drawFace(fc.getContext("2d")!, reg.look, fc.width / 2, fc.height / 2, fc.width / 2 - 1);
    });
    if (cafeDone && reward) box.append(para(`${CAFES[album.cafe].icon} ${t(`cafe_${CAFES[album.cafe].id}`)} · +1 ${t(`pu_${reward}`)}`));
    const cw = document.createElement("div");
    cw.className = "coins-won";
    const total = coins + (fresh ? ECONOMY.regularCoins : 0);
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: cafeDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (cafeDone) {
    if (!album.encore) await showCafeDone(album.cafe);
    const next = nextCafe(d().cafesDone, d().totalStars, d().encores);
    const before = album.cafe;
    album = new AlbumProgress(next.cafe, {}, next.encore);
    d().album = album.serialize();
    if (!next.encore && album.cafe !== before) setTimeout(() => toast(t("cafeOpened", { name: t(`cafe_${CAFES[album.cafe].id}`) }), 4000), 600);
  } else if (album.cafe < CAFES.length - 1 && !album.encore) {
    // A newly opened café waits until this one's done; nothing to do.
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showCafeDone(i: number): Promise<void> {
  const cafe = CAFES[i];
  const rewards = cafeRewards(cafe.id);
  for (const r of rewards) if (!d().cosmetics.owned.includes(r.id)) d().cosmetics.owned.push(r.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${cafe.icon}</div><h2>${t("cafeComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "album-canvas";
    box.append(c);
    requestAnimationFrame(() => drawAlbum(c, i, album.filled));
    for (const r of rewards) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${r.swatch}"></span><b>${t("rewardCup", { name: t(r.id) })}</b>`;
      box.append(sw);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the album

function showAlbum(i = album.cafe): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("album")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        CAFES.forEach((cafe, k) => {
          const open = cafeOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? cafe.icon : `🔒 ${CAFE_STARS[k]}★`;
          b.title = t(`cafe_${cafe.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const filled = Object.fromEntries(CAFES[i].regulars.filter((r) => d().regulars[r.id]).map((r) => [r.id, { s: d().regulars[r.id] }]));
        const current = i === album.cafe;
        const count = Object.keys(filled).length;
        const c = document.createElement("canvas");
        c.className = "album-canvas";
        box.append(tabs, para(`${t(`cafe_${CAFES[i].id}`)}${current && album.encore ? ` · ${t("encore")}` : ""} · ${t("cafeProgress", { done: count, total: 8 })}`), c);
        requestAnimationFrame(() => drawAlbum(c, i, filled, { highlight: current ? album.next ?? undefined : undefined }));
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
  const cafe = CAFES[def ? def.cafe : album.cafe];
  const counter = cosmetic(c.counter).counter ?? [cafe.counter[0], cafe.counter[1], cafe.surface];
  const light = cosmetic(c.light).light ?? cosmetic(DEFAULT_EQUIPPED.light).light!;
  view.applyStyle({
    counter,
    cup: cosmetic(c.cup).cup ?? cosmetic(DEFAULT_EQUIPPED.cup).cup!,
    jug: cosmetic(c.jug).jug ?? ["#c9d0d6", "#ffffff"],
    light,
  });
  view.symbols = d().settings.colorblind;
  document.body.style.background = `linear-gradient(${light.bg[0]}, ${light.bg[1]})`;
  document.body.dataset.dark = c.light === "light_night" ? "1" : "0";
}

function equip(id: string): void {
  if (!d().cosmetics.owned.includes(id)) return;
  const slot = cosmetic(id).slot;
  d().cosmetics[slot] = id;
  save.touch();
  applyCosmetics();
  renderOrder();
}

function showShop(): void {
  if (d().level <= ECONOMY.shopLevel) return void toast(t("shopLocked", { n: ECONOMY.shopLevel }));
  const ex = appExtras;
  const tabs: Array<{ id: CosmeticSlot; label: string }> = [
    { id: "cup", label: t("shopCup") },
    { id: "jug", label: t("shopJug") },
    { id: "counter", label: t("shopCounter") },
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
    albumLabel: (id) => t(`cafe_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, gridEl) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg,#f7e3c8,#c98a4b)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "latte_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "latte_remove_ads":
      d().noAds = true;
      break;
    case "latte_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "latte_coins_small":
      d().coins += 1000;
      break;
    case "latte_coins_medium":
      d().coins += 3000;
      break;
    case "latte_coins_large":
      d().coins += 8000;
      break;
    case "latte_powerup_bundle":
      inv.ghost += 5;
      inv.slow += 3;
      inv.spoon += 2;
      inv.rich += 2;
      break;
    case "latte_cosmetics_all":
      for (const c of COSMETICS) if (!d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Pour

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupLevel(level);
  lvl = freshLevelState(false, false);
  newCup();
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  const cols = ["#c98a4b", "#a8cf6a", "#b493e0", "#f5c451", "#e8735a", "#2a9d8f"];
  return cols[new Rng(seedOf(day, "calendar")).int(0, cols.length - 1)];
}

function drawMini(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = "#fff8ee";
  g.beginPath();
  g.arc(x + s / 2, y + s / 2, s * 0.46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = hex;
  g.beginPath();
  g.arc(x + s / 2, y + s / 2, s * 0.34, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fffaf0";
  g.beginPath();
  g.moveTo(x + s * 0.5, y + s * 0.68);
  g.bezierCurveTo(x + s * 0.2, y + s * 0.48, x + s * 0.34, y + s * 0.26, x + s * 0.5, y + s * 0.4);
  g.bezierCurveTo(x + s * 0.66, y + s * 0.26, x + s * 0.8, y + s * 0.48, x + s * 0.5, y + s * 0.68);
  g.fill();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "☕",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => `Latte Pour ${t("daily")} ${day}\n${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)} ${r.par}% ☕\n🔥 ${currentStreak(d().daily, day)}`,
    colourOfDay: dailyColour,
    patch: drawMini,
    watchAd: () => watchAd("double"),
    onRetryUsed: () => save.touch(),
  });
  if (next === "play") await startDaily();
  else if (next === "back") await startLevel(d().level);
}

async function winDaily(match: number, stars: number): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const day = utcDayKey();
  // Lower "moves" is better in forge's daily record: store 100 - match, show the match.
  if (recordDailyWin(d().daily, day, { moves: 100 - match, par: match, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.ghost++;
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
      renderOrder();
      redrawAlbum();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`👥 ${t("album")}`, "plain", () => (close(), void showAlbum())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        album = new AlbumProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${albumHtml(true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`☕ ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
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
  $("btn-pause").addEventListener("click", () => !inModal && sim && !lvl.won && void showPause());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showAlbum());
  $("side-display-btn").addEventListener("click", () => !inModal && void showAlbum());
  $("btn-serve").addEventListener("click", () => {
    if (inModal) return;
    if (def.etch && lvl.phase === "pour") startEtch();
    else void serve();
  });
  $("btn-jug").addEventListener("click", () => !inModal && switchJug());
  $("order").addEventListener("click", () => !inModal && void showAlbum());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !sim) return;
    const k = e.key.toLowerCase();
    if (k === " ") return void showPause();
    if (k === "enter") return void (def.etch && lvl.phase === "pour" ? startEtch() : serve());
    if (k === "j") return switchJug();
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "latte-pour", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = { ...(JSON.parse(atob(q.get("def")!)) as LevelDef), tag: "custom" };
    (window as unknown as Record<string, unknown>).__latte = {
      get sim() { return sim; },
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get album() { return album; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      /** Dev: pour the card's own script into the cup (instantly). */
      pourCard: () => {
        if (!sim) return;
        markTouched();
        playScript(sim, def.script);
        view.stir(5);
        lvl.matchAt = 0;
      },
      /** Dev: aim/press for one frame of `dt` at cup cells (x, y), or release with null. */
      press: (x: number | null, y = 0, dt = 1 / 60) => {
        if (x === null) return endStroke();
        stroke = { id: -1, touch: false, aim: { x, y } };
        markTouched();
        update(dt);
      },
      update,
      serve,
      switchJug,
      power: (id: PowerUpId) => onPowerUp(id),
      showAlbum,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[latte-pour] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  album = new AlbumProgress(d().album.cafe, d().album.filled, d().album.encore);
  view = new LatteView($<HTMLCanvasElement>("board"));
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("actions").getBoundingClientRect().top + 8));
    redrawAlbum();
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Latte Pour.<br>${String(err)}</p>`;
});
