// Harbor Hustle: game controller. Rules + harbour view + forge UI shell + coach + platform (ads, saves).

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
import { showDailyCard as forgeDailyCard, recordDailyWin, currentStreak, dailyShareText } from "../../../forge/src/ui/daily.ts";
import { showShop as forgeShowShop } from "../../../forge/src/ui/shop.ts";
import { showSettings as forgeShowSettings } from "../../../forge/src/ui/settings.ts";
import type { Board, GameEvent, LevelDef, Move } from "./logic/rules.ts";
import { addBerth, applyMove, castGroup, cloneBoard, crane, endFerry, freeBerths, isChained, isJammed, isWon, megaphone, newBoard, paxLeft } from "./logic/rules.ts";
import { INTRO } from "./logic/generator.ts";
import { getDaily, getLevel, hintInWorker } from "./game/levels.ts";
import { TownProgress, nextIsland, routeOpen } from "./game/town.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, islandReward } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { ISLANDS, ROUTE_STARS } from "./data/islands.ts";
import { COLORS } from "./data/colors.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { HarborView } from "./view/harbor.ts";
import { drawChart, drawTown } from "./view/draw.ts";
import { Sfx, SEASIDE_SONG } from "./view/sfx.ts";

type ItemId = PowerUpId | "hint";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["compass"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, SEASIDE_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let town!: TownProgress;
let view!: HarborView;
let def!: LevelDef;
let board!: Board;
let history: Board[] = [];
let mode: "play" | "crane" = "play";
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;

interface LevelState {
  capped: boolean;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  finishing: boolean;
  jamAds: number;
  won: boolean;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

const ads = new AdBudget({
  perLevel: ECONOMY.rewardedPerLevel,
  perDay: ECONOMY.rewardedPerDay,
  item: (id) => {
    if (id === "hint") return { perLevel: ECONOMY.hint.adsPerLevel };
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
    d().day = { key, rewarded: 0, byItem: {}, freeHintUsed: false };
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
  return lvl.easier ? 1 : starsFor(board.undos, lvl.capped || board.extra > 0);
}

// ---------------------------------------------------------------- HUD

/** Shrink the level label until it fits: long ones ("Уровень 163") would end in an ellipsis on a phone. */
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
  tag.textContent =
    playMode === "daily"
      ? utcDayKey()
      : lvl.finishing
        ? t("tag_finishing")
        : def.tag === "tricky"
          ? t("tag_tricky")
          : def.tag === "regatta"
            ? t("tag_regatta")
            : def.tag === "breather"
              ? t("tag_breather")
              : "";
  if (def.tag === "breather") tag.classList.add("breather");
  if (lvl.finishing) tag.classList.add("finishing");
  $("coin-count").textContent = String(d().coins);
  $("pax-left").textContent = t("paxLeft", { n: paxLeft(board) });
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  $("btn-hint").hidden = playMode === "daily" || def.n < 10;
  const freeHints = (lvl.freeHint ? 1 : 0) + (d().day.freeHintUsed ? 0 : 1);
  $("hint-count").textContent = freeHints ? String(freeHints) : "";
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `⛴️ ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  renderPowerups();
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-undo", "undo"], ["btn-hint", "hint"], ["btn-restart", "restart"], ["mini-display-btn", "town"], ["side-display-btn", "town"]]) {
    document.getElementById(elId)?.setAttribute("aria-label", t(key));
  }
  for (const b of [...wrap.children] as HTMLButtonElement[]) {
    const id = b.dataset.id as PowerUpId;
    b.setAttribute("aria-label", t(`pu_${id}`));
    const unlocked = isUnlocked(id);
    const badge = b.querySelector("b")!;
    b.classList.toggle("locked", !unlocked);
    b.classList.toggle("active", mode === id);
    badge.className = "";
    if (!unlocked) badge.textContent = "🔒";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function townHtml(tp: TownProgress, full: boolean): string {
  const is = ISLANDS[tp.island];
  const pct = Math.round(100 * tp.progress);
  if (!full) return `<span class="ic">${is.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${tp.built}/8</span>`;
  const next = is.buildings[Math.min(tp.built, is.buildings.length - 1)];
  return `<div class="display-full"><div class="head"><span>${is.icon}</span><span>${t(`island_${is.id}`)}</span></div><div class="row"><span class="ic">${next.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${tp.built}/8</span></div></div>`;
}

function redrawTown(): void {
  $("mini-display-btn").innerHTML = townHtml(town, false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = townHtml(town, true);
    $("side-sub").textContent = `${town.encore ? `${t("encore")} · ` : ""}${t("townProgress", { done: town.built, total: 8 })}`;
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

async function acquire(item: ItemId): Promise<boolean> {
  const price = item === "hint" ? ECONOMY.hint.price : puInfo(item).price;
  const ic = item === "hint" ? "💡" : puInfo(item).icon;
  const adOk = canWatchAd(item);
  const granted = await buyCard(ui, {
    icon: ic,
    title: t("buyTitle", { name: t(`pu_${item}`) }),
    desc: t(`pu_${item}_desc`),
    price,
    coins: () => d().coins,
    spend: (n) => (d().coins -= n),
    canWatchAd: adOk,
    limitReached: !adOk && platform.rewardedAvailable && ads.levelCapReached,
    watchAd: () => watchAd(item),
    grant: () => {
      if (item !== "hint") d().inv[item] += 1;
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
  return { capped: false, easier, freeHint, touched: false, finishing: false, jamAds: 0, won: false };
}

function setupBoard(level: LevelDef): void {
  def = level;
  board = newBoard(def);
  history = [];
  mode = "play";
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  setupBoard(opts.override ? { ...opts.override, n } : await getLevel(n));
  platform.levelStart();
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  lvl.finishing = !town.complete && new TownProgress(town.island, town.built, town.filled).visit(def.queue.length).length > 0 && town.built >= ISLANDS[town.island].buildings.length - 1;
  if (lvl.easier) addBerth(board);
  view.build(board);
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
  if (n === 1 && firstTry) coach.pointAt(firstMovePoint);
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) coach.tip(t("freeHint"));
  renderHud();
  redrawTown();
  if (started && (def.tag === "tricky" || def.tag === "regatta") && !lvl.easier && firstTry) await offerBoost();
}

/** Level 1: the hand points at the pier to tap next (the level's own plan). */
function firstMovePoint(): { x: number; y: number } | null {
  if (busy || playMode !== "levels" || def.n !== 1 || isWon(board)) return null;
  const step = def.sol[history.length];
  return step === undefined ? null : view.pierClient(step);
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n ? null : fn());
  const ferryWhere = (ok: (id: number) => boolean) => live(() => {
    const id = board.ferries.findIndex((_, i) => ok(i) && board.piers.some((q) => q.includes(i)));
    return id < 0 ? null : view.ferryClient(id);
  });
  if (n === 2) return live(() => view.queueClient());
  if (n === 3 || n === 4) return live(() => view.berthClient(0));
  if (n === INTRO.mystery) return ferryWhere((i) => !!board.ferries[i].mys);
  if (n === INTRO.chains) return ferryWhere((i) => board.ferries[i].chain !== undefined);
  if (n === INTRO.tugs) return ferryWhere((i) => board.ferries[i].tug !== undefined);
  if (n === INTRO.double) {
    const p = def.piers.findIndex((pr) => pr.both);
    return p < 0 ? undefined : live(() => view.pierClient(p * 2 + 1));
  }
  if (n === INTRO.families) return live(() => view.queueClient());
  return undefined;
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [8, 15, 40]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "⛴️", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">⚓</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    addBerth(board);
    board.extra = 0; // a boost doesn't cap the stars
    view.addBerth(board);
    sfx.power();
    renderHud();
  }
}

function markTouched(): void {
  if (!lvl.touched) {
    lvl.touched = true;
    platform.gameplayStart();
  }
}

// ---------------------------------------------------------------- input

function onHarborTap(clientX: number, clientY: number): void {
  unlockAudio();
  if (busy || inModal || lvl.won) return;
  markTouched();
  if (mode === "crane") {
    const id = view.pickFerry(clientX, clientY);
    if (id >= 0) void onCrane(id);
    return;
  }
  const m = view.pick(clientX, clientY);
  if (m >= 0) void cast(m);
}

/** Why a pier end can't cast off now (for the toast). */
function whyNot(m: Move): string {
  const pier = Math.floor(m / 2);
  const id = endFerry(board, pier, m % 2);
  if (id < 0) return t("pierEmpty");
  if (isChained(board, id)) return t("chainedFerry");
  if (board.ferries[id].tug !== undefined && freeBerths(board) === 1) return t("needTwoBerths");
  if (!freeBerths(board)) return t("berthsFull");
  return "";
}

async function cast(m: Move): Promise<void> {
  if (!castGroup(board, Math.floor(m / 2), m % 2).length) {
    sfx.bonk();
    haptic("error");
    const why = whyNot(m);
    if (why) toast(why, 2600);
    return;
  }
  const before = cloneBoard(board);
  const events: GameEvent[] = [];
  applyMove(board, m, events);
  history.push(before);
  coach.stopPointing();
  await animate(events);
}

async function animate(events: GameEvent[]): Promise<void> {
  busy = true;
  await view.play(events, board, onEvent);
  busy = false;
  afterChange();
}

function onEvent(ev: GameEvent): void {
  if (ev.t === "cast" || ev.t === "lift") {
    sfx.castOff();
    haptic("light");
  } else if (ev.t === "board") {
    const dk = board.berth[ev.berth];
    sfx.board(dk ? dk.filled : 0);
  } else if (ev.t === "depart") {
    setTimeout(() => sfx.horn(), 250);
    haptic("medium");
  }
}

function afterChange(): void {
  renderHud();
  if (isWon(board) && !lvl.won) {
    lvl.won = true;
    view.celebrate();
    setTimeout(() => void (playMode === "daily" ? winDaily() : winLevel()), 500);
    return;
  }
  if (isJammed(board)) void onJammed();
  if (def.n === 1 && playMode === "levels") coach.pointAt(firstMovePoint);
}

async function onJammed(): Promise<void> {
  sfx.jam();
  haptic("heavy");
  let action = "retry" as "ad" | "undo" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">⚓</div><h2>${t("jammed")}</h2>`;
    box.append(para(t("jammedBody")));
    if (platform.rewardedAvailable && lvl.jamAds < ECONOMY.jamAdsPerLevel)
      box.append(
        button(`🎬 ${t("extraBerth")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.jamAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    if (history.length) box.append(button(`↶ ${t("undoLast")}`, "green", () => ((action = "undo"), close())));
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad") {
    const events: GameEvent[] = [];
    addBerth(board, events);
    view.addBerth(board);
    await animate(events);
  } else if (action === "undo") await onUndo();
  else await onRestart();
}

// ---------------------------------------------------------------- undo / restart / hint

async function onUndo(): Promise<void> {
  if (busy || inModal) return;
  if (!history.length) return void sfx.bonk();
  const undos = board.undos + 1;
  const extra = board.extra;
  board = history.pop()!;
  board.undos = undos;
  // Extra berths stay.
  while (board.berth.length < def.berths + extra) board.berth.push(null);
  board.extra = extra;
  view.sync(board);
  sfx.pick();
  renderHud();
}

async function onRestart(): Promise<void> {
  if (busy) return;
  platform.gameplayStop();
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
    await startLevel(def.n, { easier });
  } else await startLevel(def.n, { easier: lvl.easier });
}

async function showHint(): Promise<boolean> {
  busy = true;
  let m = -1;
  try {
    m = await hintInWorker(board, def.sol.slice(history.length));
  } finally {
    busy = false;
  }
  if (m < 0) {
    toast(t("noHint"), 3600);
    return false;
  }
  view.glowPier(m, 3);
  coach.pointAt(() => view.pierClient(m));
  setTimeout(() => coach.stopPointing(), 3500);
  return true;
}

async function onHint(): Promise<void> {
  if (busy || inModal || playMode === "daily") return;
  if (lvl.freeHint) lvl.freeHint = false;
  else if (!d().day.freeHintUsed) d().day.freeHintUsed = true;
  else if (!(await acquire("hint"))) return;
  save.touch();
  renderHud();
  await showHint();
}

// ---------------------------------------------------------------- power-ups

async function onPowerUp(id: PowerUpId): Promise<void> {
  if (busy || inModal || lvl.won) return;
  if (!isUnlocked(id)) {
    toast(playMode === "daily" && !DAILY_POWER_UPS.includes(id) ? t("dailyOnlySome") : t("locked_at", { n: puInfo(id).unlockLevel }));
    return;
  }
  if (mode === id) {
    mode = "play";
    renderHud();
    return;
  }
  if (id === "crane" && !freeBerths(board)) return void toast(t("berthsFull"));
  if (d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "compass") {
    if (await showHint()) consume(id);
  } else if (id === "berth") {
    history.push(cloneBoard(board));
    const events: GameEvent[] = [];
    addBerth(board, events);
    board.extra--; // a bought berth doesn't cap the stars
    consume(id);
    sfx.power();
    view.addBerth(board);
    await animate(events);
  } else if (id === "crane") {
    mode = "crane";
    toast(t("cranePrompt"), 3500);
  } else if (id === "megaphone") {
    const before = cloneBoard(board);
    const events: GameEvent[] = [];
    if (!megaphone(board, events)) {
      toast(t("megaphoneNo"), 3000);
      return renderHud();
    }
    history.push(before);
    consume(id);
    sfx.power();
    await animate(events);
  }
  renderHud();
}

async function onCrane(id: number): Promise<void> {
  mode = "play";
  const before = cloneBoard(board);
  const events: GameEvent[] = [];
  if (!crane(board, id, events)) return renderHud();
  history.push(before);
  consume("crane");
  sfx.power();
  await animate(events);
}

function consume(id: PowerUpId): void {
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
}

// ---------------------------------------------------------------- win

function recordSkill(undos: number): void {
  d().skill.push(undos);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 2;
}

async function winLevel(): Promise<void> {
  busy = true;
  coach.clear();
  platform.gameplayStop();
  const n = def.n;
  const stars = currentStars();
  const perfect = !lvl.easier && board.undos === 0 && !lvl.capped;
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
  const island = ISLANDS[town.island];
  const newBuildings = town.visit(def.queue.length);
  d().town = town.serialize();
  const islandDone = town.complete;
  let reward: PowerUpId | null = null;
  if (islandDone) {
    if (town.encore) d().encores++;
    else if (!d().islandsDone.includes(island.id)) d().islandsDone.push(island.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "compass";
    d().inv[reward]++;
  }
  recordSkill(board.undos);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || islandDone) platform.happyTime();
  if (islandDone) sfx.island();
  else if (newBuildings.length) sfx.building();
  else sfx.win();
  haptic(islandDone ? "celebrate" : "success");
  let doubled = false;
  const snap = new TownProgress(town.island, town.built, town.filled, town.encore);
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${islandDone ? t("islandComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const strip = document.createElement("canvas");
    strip.className = "town-strip";
    box.append(strip);
    requestAnimationFrame(() => drawTown(strip, snap.island, snap.complete ? 8 : snap.built, snap.filled / snap.need));
    for (const bi of newBuildings) box.append(para(`${island.buildings[bi].icon} ${t("newBuilding", { name: island.buildings[bi].name })}`));
    if (islandDone) box.append(para(`${island.icon} ${t(`island_${island.id}`)} · +1 ${t(`pu_${reward}`)}`));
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: islandDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (islandDone) {
    if (!town.encore) await showIslandDone(town.island);
    const next = nextIsland(d().islandsDone, d().totalStars, d().encores);
    const before = town.island;
    town = new TownProgress(next.island, 0, 0, next.encore);
    d().town = town.serialize();
    if (!next.encore && town.island !== before) setTimeout(() => toast(t("routeOpened", { name: t(`island_${ISLANDS[town.island].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showIslandDone(i: number): Promise<void> {
  const island = ISLANDS[i];
  const theme = islandReward(island.id);
  if (theme && !d().cosmetics.owned.includes(theme.id)) d().cosmetics.owned.push(theme.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${island.icon}</div><h2>${t("islandComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "chart";
    box.append(c);
    requestAnimationFrame(() => drawChart(c, Math.min(ISLANDS.length - 1, i + 1), 0, ISLANDS.map((x) => t(`island_${x.id}`))));
    if (theme) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${theme.swatch}"></span><b>${t("rewardTheme", { name: t(theme.id) })}</b>`;
      box.append(sw, button(t("equip"), "green", () => (equip(theme.id), close())));
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the sea chart and towns

function showChart(i = town.island): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("chart")}</h2>`;
        const map = document.createElement("canvas");
        map.className = "chart";
        box.append(map);
        const reached = town.encore ? ISLANDS.length - 1 : town.island;
        requestAnimationFrame(() => drawChart(map, reached, town.encore ? 0 : town.progress, ISLANDS.map((x) => t(`island_${x.id}`))));
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        ISLANDS.forEach((is, k) => {
          const open = routeOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? is.icon : `🔒 ${ROUTE_STARS[k]}★`;
          b.title = t(`island_${is.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const done = d().islandsDone.includes(ISLANDS[i].id);
        const built = i === town.island && !town.encore ? town.built : done ? 8 : 0;
        const strip = document.createElement("canvas");
        strip.className = "town-strip";
        box.append(tabs, para(`${t(`island_${ISLANDS[i].id}`)} · ${t("townProgress", { done: built, total: 8 })}`), strip);
        requestAnimationFrame(() => drawTown(strip, i, built, i === town.island ? town.filled / town.need : 0));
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
  const th = cosmetic(c.theme).theme ?? cosmetic(DEFAULT_EQUIPPED.theme).theme!;
  view.applyStyle({ deep: th.deep, shallow: th.shallow, stone: th.stone, grass: th.grass, wood: th.wood });
  view.symbols = d().settings.colorblind;
  view.paint = cosmetic(c.paint).paint ?? 0;
  view.wake = cosmetic(c.wake).wake ?? "💧";
  document.body.style.background = th.bg;
  document.body.dataset.dark = th.dark ? "1" : "0";
  if (board) view.build(board);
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
    { id: "theme", label: t("shopTheme") },
    { id: "paint", label: t("shopPaint") },
    { id: "wake", label: t("shopWake") },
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
    albumLabel: (id) => t(`island_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, grid) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:radial-gradient(circle,#ffd29a,#e0402e)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "harbor_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
              card.append(owned ? button(t("owned"), "plain small", () => {}, true) : button(info?.price || "…", "small", () => void ex.buy(p.id), !info));
              grid.append(card);
            }
            box.append(grid, button(t("restorePurchases"), "plain", () => void ex.restore()));
          },
        }
      : undefined,
  });
}

/** App only: what each in-app purchase gives. */
function grantProduct(id: string): void {
  const inv = d().inv;
  switch (id) {
    case "harbor_remove_ads":
      d().noAds = true;
      break;
    case "harbor_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "harbor_coins_small":
      d().coins += 1000;
      break;
    case "harbor_coins_medium":
      d().coins += 3000;
      break;
    case "harbor_coins_large":
      d().coins += 8000;
      break;
    case "harbor_powerup_bundle":
      inv.compass += 5;
      inv.berth += 3;
      inv.crane += 2;
      inv.megaphone += 2;
      break;
    case "harbor_cosmetics_all":
      for (const c of COSMETICS) if (!c.album && !d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Regatta

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupBoard(level);
  lvl = freshLevelState(false, false);
  view.build(board);
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  return COLORS[new Rng(seedOf(day, "calendar")).int(0, COLORS.length - 1)].hex;
}

function drawFerryIcon(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = "#4aa0c0";
  g.beginPath();
  g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.25);
  g.fill();
  g.fillStyle = hex;
  g.beginPath();
  g.roundRect(x + s * 0.3, y + s * 0.15, s * 0.4, s * 0.7, s * 0.18);
  g.fill();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "⛴️",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => dailyShareText("Harbor Hustle", "⛴️", day, r, currentStreak(d().daily, day)),
    colourOfDay: dailyColour,
    patch: drawFerryIcon,
    watchAd: () => watchAd("double"),
    onRetryUsed: () => save.touch(),
  });
  if (next === "play") await startDaily();
  else if (next === "back") await startLevel(d().level);
}

async function winDaily(): Promise<void> {
  busy = true;
  platform.gameplayStop();
  const day = utcDayKey();
  const stars = currentStars();
  if (recordDailyWin(d().daily, day, { moves: board.undos, par: board.ferries.length, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.megaphone++;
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
      redrawTown();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🗺️ ${t("chart")}`, "plain", () => (close(), void showChart())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        town = new TownProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${townHtml(town, true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`⛴️ ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
    el.append(button(`❓ ${t("howToPlay")}`, "plain", () => (leave(), void showHelp())));
    $("modal-root").append(el);
    inModal = true;
  });
}

// ---------------------------------------------------------------- input wiring

function bindInput(): void {
  const canvas = $<HTMLCanvasElement>("board");
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => {
    unlockAudio();
    down = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved < 16) onHarborTap(e.clientX, e.clientY);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-undo").addEventListener("click", () => void onUndo());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-hint").addEventListener("click", () => void onHint());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showChart());
  $("side-display-btn").addEventListener("click", () => !inModal && void showChart());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === "z") return void onUndo();
    if (k === "escape") {
      mode = "play";
      return renderHud();
    }
    if (/^[1-9]$/.test(k) && !busy && !lvl.won && Number(k) <= board.piers.length) return void cast((Number(k) - 1) * 2);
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "harbor-hustle", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = JSON.parse(atob(q.get("def")!)) as LevelDef;
    (window as unknown as Record<string, unknown>).__harbor = {
      get board() { return board; },
      get def() { return def; },
      get view() { return view; },
      get town() { return town; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      cast: (m: Move) => cast(m),
      /** Dev: play the level's own plan from the start. */
      solve: async () => {
        for (const m of def.sol.slice(history.length)) {
          if (isWon(board)) break;
          await cast(m);
        }
      },
      power: (id: PowerUpId) => onPowerUp(id),
      crane: (id: number) => onCrane(id),
      undo: () => onUndo(),
      showChart,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[harbor-hustle] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  town = new TownProgress(d().town.island, d().town.built, d().town.filled, d().town.encore);
  view = new HarborView($<HTMLCanvasElement>("board"));
  applyCosmetics();
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 8));
    redrawTown();
    fitLabel($("lvl-label"));
  };
  window.addEventListener("resize", resize);
  bindInput();
  const loop = new Loop((dt) => view.render(dt));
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Harbor Hustle.<br>${String(err)}</p>`;
});
