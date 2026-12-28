// Untwine: game controller. Rules + board view + forge UI shell + coach + platform (ads, saves).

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
import { addMoves, applyMove, canMoveHook, cloneBoard, cutString, freeHoles, hookStrings, isLocked, isOutOfMoves, isWon, moveHook, moveOf, movePt, newBoard, settle, stringsLeft, swapHooks, tangles } from "./logic/rules.ts";
import { INTRO } from "./logic/generator.ts";
import { getDaily, getLevel, hintInWorker } from "./game/levels.ts";
import { PlaceProgress, nextPlace, placeOpen } from "./game/festival.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, placeReward } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { PLACES, PLACE_STARS } from "./data/places.ts";
import { COLORS } from "./data/colors.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { BoardView } from "./view/board.ts";
import { drawPlace, drawTownMap } from "./view/draw.ts";
import { Sfx, FESTIVAL_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["spark"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, FESTIVAL_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let place!: PlaceProgress;
let view!: BoardView;
let def!: LevelDef;
let board!: Board;
/** Boards before each move, with the moves added so far (so undo keeps bought moves). */
let history: Array<{ board: Board; added: number }> = [];
/** The moves made (for the Spark, which follows the level's plan while the player is on it). */
let moveLog: Move[] = [];
let mode: "play" | "scissors" | "swap" = "play";
/** Tap-to-move or the Swap's first pick. */
let selected = -1;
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
  outAds: number;
  won: boolean;
  /** Moves added by power-ups, boosts and ads. */
  added: number;
  /** Most strings lit by one move. */
  bestCascade: number;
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

function currentStars(): number {
  return lvl.easier ? 1 : starsFor(board.undos, lvl.capped);
}

/** Crossing sparks for the board as it stands. */
function showTangles(): void {
  view.showSparks(tangles(board, true).points);
}

// ---------------------------------------------------------------- HUD

/** Shrink a one-line label until it fits (long words like "Уровень 45" on narrow phones). */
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
          : def.tag === "grand"
            ? t("tag_grand")
            : def.tag === "breather"
              ? t("tag_breather")
              : "";
  if (def.tag === "breather") tag.classList.add("breather");
  if (lvl.finishing) tag.classList.add("finishing");
  $("coin-count").textContent = String(d().coins);
  const mv = $("moves-left");
  mv.textContent = t("movesLeft", { n: board.moves });
  mv.classList.toggle("low", board.moves <= 2 && !isWon(board));
  $("strings-left").textContent = t("stringsLeft", { n: stringsLeft(board) });
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `✨ ${t("dailyShort")}`;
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-undo", "undo"], ["btn-restart", "restart"], ["mini-display-btn", "town"], ["side-display-btn", "town"]]) {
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

function placeHtml(pp: PlaceProgress, full: boolean): string {
  const pl = PLACES[pp.place];
  const pct = Math.round(100 * pp.progress);
  if (!full) return `<span class="ic">${pl.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${pp.lit}/8</span>`;
  const next = pl.decorations[Math.min(pp.lit, pl.decorations.length - 1)];
  return `<div class="display-full"><div class="head"><span>${pl.icon}</span><span>${t(`place_${pl.id}`)}</span></div><div class="row"><span class="ic">${next.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${pp.lit}/8</span></div></div>`;
}

function redrawPlace(): void {
  $("mini-display-btn").innerHTML = placeHtml(place, false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = placeHtml(place, true);
    $("side-sub").textContent = `${place.encore ? `${t("encore")} · ` : ""}${t("placeProgress", { done: place.lit, total: 8 })}`;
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
  return { capped: false, easier, freeHint, touched: false, finishing: false, outAds: 0, won: false, added: 0, bestCascade: 0 };
}

function setupBoard(level: LevelDef): void {
  def = level;
  board = newBoard(def);
  history = [];
  moveLog = [];
  mode = "play";
  selected = -1;
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  setupBoard(opts.override ? { ...opts.override, n } : await getLevel(n));
  platform.levelStart();
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  lvl.finishing = !place.complete && new PlaceProgress(place.place, place.lit, place.filled).add(def.strings.length).length > 0 && place.lit >= PLACES[place.place].decorations.length - 1;
  if (lvl.easier) {
    addMoves(board, ECONOMY.extraMoves);
    lvl.added += ECONOMY.extraMoves;
  }
  view.build(board);
  showTangles();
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
  if (n === 1 && firstTry) showFirstMove();
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) coach.tip(t("freeHint"));
  renderHud();
  redrawPlace();
  if (started && (def.tag === "tricky" || def.tag === "grand") && !lvl.easier && firstTry) await offerBoost();
}

/** Level 1: the plan's first move glows (hook to hole) and the hand points at the hook. */
function showFirstMove(): void {
  if (playMode !== "levels" || def.n !== 1 || isWon(board)) return;
  const m = def.sol[moveLog.length];
  if (m === undefined || moveLog.some((x, i) => x !== def.sol[i])) return;
  view.showHint(moveHook(m), movePt(m), 600);
  coach.pointAt(() => (busy || def.n !== 1 ? null : view.hookClient(moveHook(m))));
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n ? null : fn());
  const hookWhere = (ok: (k: number) => boolean) => live(() => {
    const k = def.hooks.findIndex((_, i) => ok(i) && canMoveHookOrShown(i));
    return k < 0 ? null : view.hookClient(k);
  });
  const hs = hookStrings(def);
  if (n === 2) return live(() => view.stringClient(0));
  if (n === INTRO.garlands) return hookWhere((k) => def.strings.some((s, i) => !board.lit[i] && s.k.length === 3 && s.k[1] === k));
  if (n === INTRO.nails) return hookWhere((k) => !!def.hooks[k].nail);
  if (n === INTRO.posts) {
    const pt = def.posts?.[0];
    return pt === undefined ? undefined : live(() => view.ptClient(pt));
  }
  if (n === INTRO.shared) return hookWhere((k) => hs[k].length > 1);
  if (n === INTRO.locks) return hookWhere((k) => def.hooks[k].lock !== undefined);
  return undefined;
}

/** A hook still on the board (for pointing at it). */
function canMoveHookOrShown(k: number): boolean {
  return hookStrings(def)[k].some((s) => !board.lit[s]);
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [8, 15, 40]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "💡", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">➕</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    addMoves(board, ECONOMY.extraMoves);
    lvl.added += ECONOMY.extraMoves;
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

// ---------------------------------------------------------------- moves

/** Why a hook can't move (for the toast). */
function whyNot(k: number): string {
  if (def.hooks[k].nail) return t("nailedHook");
  if (isLocked(board, k)) return t("lockedHook");
  return "";
}

async function doMove(m: Move): Promise<void> {
  if (!freeHoles(board).includes(movePt(m)) || !canMoveHook(board, moveHook(m))) {
    view.cancelDrag(moveHook(m));
    sfx.bonk();
    return;
  }
  const before = cloneBoard(board);
  const events: GameEvent[] = [];
  if (!applyMove(board, m, events)) {
    view.cancelDrag(moveHook(m));
    return;
  }
  history.push({ board: before, added: lvl.added });
  moveLog.push(m);
  coach.stopPointing();
  await animate(events);
}

async function animate(events: GameEvent[]): Promise<void> {
  busy = true;
  const lit = events.filter((e) => e.t === "light").length;
  lvl.bestCascade = Math.max(lvl.bestCascade, lit);
  await view.play(events, board, onEvent);
  busy = false;
  if (lit >= 3) {
    toast(t("cascade", { n: lit }), 1400);
    platform.happyTime();
  }
  afterChange();
}

function onEvent(ev: GameEvent): void {
  if (ev.t === "move" || ev.t === "swap") {
    sfx.drop();
    haptic("light");
  } else if (ev.t === "light" || ev.t === "cut") {
    sfx.light(ev.t === "light" ? ev.round : 0);
    setTimeout(() => sfx.whoosh(), 380);
    haptic(ev.t === "light" && ev.round > 0 ? "medium" : "light");
  }
}

function afterChange(): void {
  renderHud();
  showTangles();
  if (isWon(board) && !lvl.won) {
    lvl.won = true;
    view.celebrate();
    setTimeout(() => void (playMode === "daily" ? winDaily() : winLevel()), 600);
    return;
  }
  if (isOutOfMoves(board)) void onOutOfMoves();
  else if (def.n === 1 && playMode === "levels") showFirstMove();
}

async function onOutOfMoves(): Promise<void> {
  sfx.out();
  haptic("heavy");
  let action = "retry" as "ad" | "undo" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💡</div><h2>${t("outOfMoves")}</h2>`;
    box.append(para(t("outOfMovesBody")));
    if (platform.rewardedAvailable && lvl.outAds < ECONOMY.outAdsPerLevel)
      box.append(
        button(`🎬 ${t("moreMoves")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.outAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    if (history.length) box.append(button(`↶ ${t("undoLast")}`, "green", () => ((action = "undo"), close())));
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad") {
    addMoves(board, ECONOMY.outAdMoves);
    lvl.added += ECONOMY.outAdMoves;
    lvl.capped = true;
    sfx.power();
    renderHud();
  } else if (action === "undo") await onUndo();
  else await onRestart();
}

// ---------------------------------------------------------------- undo / restart / spark

async function onUndo(): Promise<void> {
  if (busy || inModal) return;
  if (!history.length) return void sfx.bonk();
  const undos = board.undos + 1;
  const h = history.pop()!;
  moveLog.pop();
  board = h.board;
  board.undos = undos;
  // Moves bought since then stay.
  board.moves += lvl.added - h.added;
  mode = "play";
  selected = -1;
  view.sync(board);
  showTangles();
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

async function showSpark(): Promise<boolean> {
  busy = true;
  let m = -1;
  try {
    m = await hintInWorker(board, moveLog);
  } finally {
    busy = false;
  }
  if (m < 0) {
    toast(t("noHint"), 3600);
    return false;
  }
  view.showHint(moveHook(m), movePt(m));
  coach.pointAt(() => view.hookClient(moveHook(m)));
  setTimeout(() => coach.stopPointing(), 3500);
  return true;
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
    selected = -1;
    view.select(-1);
    renderHud();
    return;
  }
  const free = id === "spark" && lvl.freeHint;
  if (!free && d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "spark") {
    if (await showSpark()) {
      if (free) lvl.freeHint = false;
      else consume(id);
    }
  } else if (id === "moves") {
    addMoves(board, ECONOMY.extraMoves);
    lvl.added += ECONOMY.extraMoves;
    consume(id);
    sfx.power();
  } else if (id === "scissors") {
    mode = "scissors";
    toast(t("scissorsPrompt"), 3500);
  } else if (id === "swap") {
    mode = "swap";
    selected = -1;
    toast(t("swapPrompt"), 3500);
  }
  renderHud();
}

async function onScissors(s: number): Promise<void> {
  mode = "play";
  const before = cloneBoard(board);
  const events: GameEvent[] = [];
  if (!cutString(board, s, events)) return renderHud();
  history.push({ board: before, added: lvl.added });
  moveLog.push(-1);
  consume("scissors");
  sfx.snip();
  await animate(events);
}

async function onSwapPick(k: number): Promise<void> {
  if (!canMoveHook(board, k)) {
    sfx.bonk();
    const why = whyNot(k);
    if (why) toast(why, 2600);
    return;
  }
  if (selected < 0 || selected === k) {
    selected = k;
    view.select(k);
    sfx.pick();
    toast(t("swapSecond"), 2000);
    return;
  }
  const a = selected;
  selected = -1;
  view.select(-1);
  mode = "play";
  const before = cloneBoard(board);
  const events: GameEvent[] = [];
  if (!swapHooks(board, a, k, events)) return renderHud();
  history.push({ board: before, added: lvl.added });
  moveLog.push(-1);
  consume("swap");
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
  const coins = levelCoins(n, stars, firstTry, def.tag, lvl.bestCascade - 1);
  const prev = d().stars[n] ?? 0;
  if (stars > prev) {
    d().stars[n] = stars;
    d().totalStars += stars - prev;
  }
  d().coins += coins;
  d().level = Math.max(d().level, n + 1);
  d().levelsSinceAd++;
  platform.levelComplete();
  const pl = PLACES[place.place];
  const newDecorations = place.add(def.strings.length);
  d().place = place.serialize();
  const placeDone = place.complete;
  let reward: PowerUpId | null = null;
  if (placeDone) {
    if (place.encore) d().encores++;
    else if (!d().placesDone.includes(pl.id)) d().placesDone.push(pl.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "spark";
    d().inv[reward]++;
  }
  recordSkill(board.undos);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || placeDone) platform.happyTime();
  if (placeDone) sfx.place();
  else if (newDecorations.length) sfx.decoration();
  else sfx.win();
  haptic(placeDone ? "celebrate" : "success");
  let doubled = false;
  const snap = new PlaceProgress(place.place, place.lit, place.filled, place.encore);
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${placeDone ? t("placeComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const strip = document.createElement("canvas");
    strip.className = "town-strip";
    box.append(strip);
    requestAnimationFrame(() => drawPlace(strip, snap.place, snap.complete ? 8 : snap.lit, snap.filled / snap.need));
    for (const di of newDecorations) box.append(para(`${pl.decorations[di].icon} ${t("newDecoration", { name: pl.decorations[di].name })}`));
    if (placeDone) box.append(para(`${pl.icon} ${t(`place_${pl.id}`)} · +1 ${t(`pu_${reward}`)}`));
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: placeDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (placeDone) {
    if (!place.encore) await showPlaceDone(place.place);
    const next = nextPlace(d().placesDone, d().totalStars, d().encores);
    const before = place.place;
    place = new PlaceProgress(next.place, 0, 0, next.encore);
    d().place = place.serialize();
    if (!next.encore && place.place !== before) setTimeout(() => toast(t("placeOpened", { name: t(`place_${PLACES[place.place].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showPlaceDone(i: number): Promise<void> {
  const pl = PLACES[i];
  const theme = placeReward(pl.id);
  if (theme && !d().cosmetics.owned.includes(theme.id)) d().cosmetics.owned.push(theme.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${pl.icon}</div><h2>${t("placeComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "chart";
    box.append(c);
    requestAnimationFrame(() => drawTownMap(c, Math.min(PLACES.length - 1, i + 1), 0, PLACES.map((x) => t(`place_${x.id}`))));
    if (theme) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${theme.swatch}"></span><b>${t("rewardTheme", { name: t(theme.id) })}</b>`;
      box.append(sw, button(t("equip"), "green", () => (equip(theme.id), close())));
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the festival town

function showTown(i = place.place): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("townMap")}</h2>`;
        const map = document.createElement("canvas");
        map.className = "chart";
        box.append(map);
        const reached = place.encore ? PLACES.length - 1 : place.place;
        requestAnimationFrame(() => drawTownMap(map, reached, place.encore ? 0 : place.progress, PLACES.map((x) => t(`place_${x.id}`))));
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        PLACES.forEach((pl, k) => {
          const open = placeOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? pl.icon : `🔒 ${PLACE_STARS[k]}★`;
          b.title = t(`place_${pl.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const done = d().placesDone.includes(PLACES[i].id);
        const lit = i === place.place && !place.encore ? place.lit : done ? 8 : 0;
        const strip = document.createElement("canvas");
        strip.className = "town-strip";
        box.append(tabs, para(`${t(`place_${PLACES[i].id}`)} · ${t("placeProgress", { done: lit, total: 8 })}`), strip);
        requestAnimationFrame(() => drawPlace(strip, i, lit, i === place.place ? place.filled / place.need : 0));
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
  view.applyStyle(th);
  view.symbols = d().settings.colorblind;
  view.bulb = cosmetic(c.bulb).bulb ?? 0;
  view.trail = cosmetic(c.trail).trail ?? "fireflies";
  document.body.style.background = `linear-gradient(${th.top}, ${th.bottom})`;
  document.body.dataset.dark = "1";
  if (board) {
    view.build(board);
    showTangles();
  }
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
    { id: "bulb", label: t("shopBulb") },
    { id: "trail", label: t("shopTrail") },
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
    albumLabel: (id) => t(`place_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, grid) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:radial-gradient(circle,#fff4c8,#ffc53d 45%,#1d2340 70%)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "untwine_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "untwine_remove_ads":
      d().noAds = true;
      break;
    case "untwine_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "untwine_coins_small":
      d().coins += 1000;
      break;
    case "untwine_coins_medium":
      d().coins += 3000;
      break;
    case "untwine_coins_large":
      d().coins += 8000;
      break;
    case "untwine_powerup_bundle":
      inv.spark += 5;
      inv.moves += 3;
      inv.scissors += 2;
      inv.swap += 2;
      break;
    case "untwine_cosmetics_all":
      for (const c of COSMETICS) if (!c.album && !d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Glow

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupBoard(level);
  lvl = freshLevelState(false, false);
  view.build(board);
  showTangles();
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  return COLORS[new Rng(seedOf(day, "calendar")).int(0, COLORS.length - 1)].hex;
}

function drawBulbIcon(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = "#1d2340";
  g.beginPath();
  g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.25);
  g.fill();
  g.fillStyle = hex;
  g.beginPath();
  g.ellipse(x + s / 2, y + s * 0.55, s * 0.2, s * 0.26, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#555";
  g.fillRect(x + s * 0.42, y + s * 0.16, s * 0.16, s * 0.14);
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "✨",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => dailyShareText("Untwine", "✨", day, r, currentStreak(d().daily, day)),
    colourOfDay: dailyColour,
    patch: drawBulbIcon,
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
  if (recordDailyWin(d().daily, day, { moves: board.undos, par: def.strings.length, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.swap++;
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
      redrawPlace();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🏮 ${t("townMap")}`, "plain", () => (close(), void showTown())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        place = new PlaceProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${placeHtml(place, true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`✨ ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
    el.append(button(`❓ ${t("howToPlay")}`, "plain", () => (leave(), void showHelp())));
    $("modal-root").append(el);
    inModal = true;
  });
}

// ---------------------------------------------------------------- input wiring

/** While dragging: preview the drop (target hole, crossings, strings that would light). */
function previewDrop(k: number, pt: number): void {
  view.setHover(pt);
  if (pt < 0) {
    view.setHot([]);
    showTangles();
    return;
  }
  const b = cloneBoard(board);
  b.at[k] = pt;
  view.showSparks(tangles(b, true).points);
  const rounds = settle(b);
  view.setHot(rounds.flat());
}

function bindInput(): void {
  const canvas = $<HTMLCanvasElement>("board");
  let drag: { k: number; x: number; y: number; moved: boolean; touch: boolean; target: number } | null = null;
  const free = () => freeHoles(board);
  canvas.addEventListener("pointerdown", (e) => {
    unlockAudio();
    if (busy || inModal || lvl.won) return;
    markTouched();
    if (mode === "scissors") {
      const s = view.pickString(e.clientX, e.clientY);
      if (s >= 0) void onScissors(s);
      return;
    }
    const k = view.pickHook(e.clientX, e.clientY);
    if (mode === "swap") {
      if (k >= 0) void onSwapPick(k);
      return;
    }
    if (k < 0) {
      // Tap-to-move: a hook was selected, and this tap is on an empty hole.
      if (selected >= 0) {
        const pt = view.holeAtClient(e.clientX, e.clientY);
        const hk = selected;
        selected = -1;
        view.select(-1);
        if (pt >= 0 && free().includes(pt)) void doMove(moveOf(hk, pt));
        else showTangles();
      }
      return;
    }
    if (!canMoveHook(board, k)) {
      sfx.bonk();
      haptic("error");
      const why = whyNot(k);
      if (why) toast(why, 2600);
      return;
    }
    if (selected >= 0 && selected !== k) {
      selected = -1;
      view.select(-1);
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-ended pointers can't be captured; dragging still works without it.
    }
    drag = { k, x: e.clientX, y: e.clientY, moved: false, touch: e.pointerType === "touch", target: -1 };
    sfx.pick();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.moved = true;
    if (selected >= 0) {
      selected = -1;
      view.select(-1);
    }
    const w = view.dragTo(drag.k, e.clientX, e.clientY, drag.touch);
    const pt = view.holeNear(w, 0.55);
    const target = pt >= 0 && free().includes(pt) ? pt : -1;
    if (target !== drag.target) {
      drag.target = target;
      previewDrop(drag.k, target);
    }
  });
  const end = (e: PointerEvent) => {
    if (!drag) return;
    const dr = drag;
    drag = null;
    try {
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Nothing to release.
    }
    if (!dr.moved) {
      // A tap: select the hook for tap-to-move.
      selected = selected === dr.k ? -1 : dr.k;
      view.select(selected);
      return;
    }
    view.setHot([]);
    if (dr.target >= 0) void doMove(moveOf(dr.k, dr.target));
    else {
      view.cancelDrag(dr.k);
      showTangles();
    }
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-undo").addEventListener("click", () => void onUndo());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showTown());
  $("side-display-btn").addEventListener("click", () => !inModal && void showTown());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === "z") return void onUndo();
    if (k === "escape") {
      mode = "play";
      selected = -1;
      view.select(-1);
      return renderHud();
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "untwine", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = JSON.parse(atob(q.get("def")!)) as LevelDef;
    (window as unknown as Record<string, unknown>).__untwine = {
      get board() { return board; },
      get def() { return def; },
      get view() { return view; },
      get place() { return place; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      move: (m: Move) => doMove(m),
      /** Dev: play the level's own plan from the start. */
      solve: async () => {
        for (const m of def.sol.slice(moveLog.length)) {
          if (isWon(board)) break;
          await doMove(m);
        }
      },
      power: (id: PowerUpId) => onPowerUp(id),
      cut: (s: number) => onScissors(s),
      undo: () => onUndo(),
      showTown,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[untwine] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  place = new PlaceProgress(d().place.place, d().place.lit, d().place.filled, d().place.encore);
  view = new BoardView($<HTMLCanvasElement>("board"));
  applyCosmetics();
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 8));
    redrawPlace();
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Untwine.<br>${String(err)}</p>`;
});
