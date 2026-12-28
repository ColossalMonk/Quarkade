// Catnap Shuffle: game controller. Rules + room view + forge UI shell + coach + platform (ads, saves).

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
import type { Board, GameEvent, LevelDef } from "./logic/rules.ts";
import { calm, cloneBoard, isWon, lift, lullaby, lure, newBoard, settle, slide, slideRange, slidesLeft } from "./logic/rules.ts";
import { INTRO } from "./logic/generator.ts";
import { getDaily, getLevel, hintInWorker } from "./game/levels.ts";
import { AlbumProgress, breedsForRoom, nextPage, pageOpen } from "./game/album.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, pageReward } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { BREEDS, PAGES, PAGE_STARS } from "./data/breeds.ts";
import type { Breed } from "./data/breeds.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { RoomView } from "./view/room.ts";
import { drawAlbumPage, drawCatPortrait } from "./view/draw.ts";
import { Sfx, LULLABY_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["hint"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, LULLABY_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let album!: AlbumProgress;
let view!: RoomView;
let def!: LevelDef;
let board!: Board;
/** Boards before each slide (undo puts the cats and their sleep meters back; moves still count). */
let history: Board[] = [];
let mode: "play" | "lullaby" | "basket" = "play";
/** Keyboard: the cat the arrow keys slide. */
let selected = -1;
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;

interface LevelState {
  capped: boolean;
  easier: boolean;
  /** Played on after an ad calmed a waking cat (★ only). */
  calmed: boolean;
  calmAds: number;
  freeHint: boolean;
  freeLullaby: boolean;
  touched: boolean;
  finishing: boolean;
  won: boolean;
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
  if (lvl.easier || lvl.calmed) return 1;
  return starsFor(board.moves, def.par, lvl.capped);
}

/** The breed each cat shows: breeds met so far (and the one joining now), mixed per level. */
function roomBreeds(level: LevelDef): Breed[] {
  const pool = breedsForRoom(d().pagesDone, album);
  const rng = new Rng(seedOf(String(level.n), level.tag));
  const offset = rng.int(0, pool.length - 1);
  return level.cats.map((cat) => BREEDS[pool[(cat.b * 5 + offset) % pool.length]]);
}

// ---------------------------------------------------------------- HUD

/** Shrink a one-line label until it fits (long words on narrow phones). */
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
          : def.tag === "big"
            ? t("tag_big")
            : def.tag === "breather"
              ? t("tag_breather")
              : "";
  if (def.tag === "breather") tag.classList.add("breather");
  if (lvl.finishing) tag.classList.add("finishing");
  $("coin-count").textContent = String(d().coins);
  $("moves-left").textContent = t("moves", { n: board.moves });
  $("par-label").textContent = t("par", { n: def.par });
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🌙 ${t("dailyShort")}`;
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-undo", "undo"], ["btn-restart", "restart"], ["mini-display-btn", "album"], ["side-display-btn", "album"]]) {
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
    const free = (id === "hint" && lvl.freeHint) || (id === "lullaby" && lvl.freeLullaby);
    if (!unlocked) badge.textContent = "🔒";
    else if (free) badge.textContent = "✓";
    else if (d().inv[id] > 0) badge.textContent = String(d().inv[id]);
    else {
      badge.textContent = "+";
      badge.className = "plus";
    }
  }
}

function albumHtml(ap: AlbumProgress, full: boolean): string {
  const pg = PAGES[ap.page];
  const pct = Math.round(100 * ap.progress);
  if (!full) return `<span class="ic">${pg.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${ap.met}/8</span>`;
  const next = pg.breeds[Math.min(ap.met, 7)];
  return `<div class="display-full"><div class="head"><span>${pg.icon}</span><span>${t(`page_${pg.id}`)}</span></div><div class="row"><span class="ic">🐾</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${ap.met}/8</span></div><div class="row"><span class="n">${ap.complete ? "✓" : `${t(`breed_${next.id}`)} · ${ap.seen}/${ap.need}`}</span></div></div>`;
}

function redrawAlbum(): void {
  $("mini-display-btn").innerHTML = albumHtml(album, false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = albumHtml(album, true);
    $("side-sub").textContent = `${album.encore ? `${t("encore")} · ` : ""}${t("pageProgress", { done: album.met, total: 8 })}`;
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
  return { capped: false, easier, calmed: false, calmAds: 0, freeHint, freeLullaby: false, touched: false, finishing: false, won: false };
}

function setupBoard(level: LevelDef): void {
  def = level;
  board = newBoard(def);
  settle(board);
  history = [];
  mode = "play";
  selected = -1;
  view.setBreeds(roomBreeds(def));
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  // Levels past the packs are built in a worker; say so if it takes a moment.
  const slow = setTimeout(() => toast(t("loadingLevel"), 2500), 400);
  try {
    setupBoard(opts.override ? { ...opts.override, n } : await getLevel(n));
  } finally {
    clearTimeout(slow);
  }
  platform.levelStart();
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2));
  if (lvl.easier) board.bonus = 1;
  // "Last breed!": tiptoeing past this room's cats would finish the album page.
  const probe = new AlbumProgress(album.page, album.met, album.seen, album.encore);
  probe.add(def.cats.length);
  lvl.finishing = !album.complete && probe.complete;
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
  if (n <= 2 && firstTry) showFirstMove();
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) coach.tip(t("freeHint"));
  renderHud();
  redrawAlbum();
  if (started && (def.tag === "tricky" || def.tag === "big") && !lvl.easier && firstTry && n >= puInfo("lullaby").unlockLevel) await offerBoost();
}

/** Levels 1-2: the plan's next slide glows and the hand points at the cat. */
function showFirstMove(): void {
  if (playMode !== "levels" || def.n > 2 || isWon(board) || history.length >= def.sol.length) return;
  // Only while the player is following the plan.
  const replay = newBoard(def);
  for (let i = 0; i < history.length; i++) slide(replay, def.sol[i][0], def.sol[i][1]);
  if (replay.x.some((x, c) => x !== board.x[c] || replay.y[c] !== board.y[c])) return;
  const [c, dist] = def.sol[history.length];
  view.showHint(c, dist, 600);
  coach.pointAt(() => (busy || def.n > 2 ? null : view.catClient(c)));
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n ? null : fn());
  const catWhere = (ok: (c: number) => boolean) =>
    live(() => {
      const c = def.cats.findIndex((_, i) => ok(i) && !board.gone[i]);
      return c < 0 ? null : view.catClient(c);
    });
  if (n === 3 || n === 45) return live(() => view.mouseClient(n === 45 ? 1 : 0));
  if (n === 4 || n === 17) return catWhere(() => true);
  if (n === INTRO.kittens) return catWhere((c) => !!def.cats[c].kit);
  if (n === INTRO.cushions) {
    const cell = def.cushions?.[0];
    return cell === undefined ? undefined : live(() => view.cellClient(cell));
  }
  if (n === INTRO.big) return catWhere((c) => !!def.cats[c].wide);
  if (n === INTRO.vacuum && def.vacuum) {
    const v = def.vacuum;
    return live(() => view.cellClient(v.track[board.vac]));
  }
  return undefined;
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [8, 15, 40]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🐾", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🎵</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    lvl.freeLullaby = true;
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

// ---------------------------------------------------------------- slides

async function doSlide(c: number, dist: number): Promise<void> {
  const before = cloneBoard(board);
  const events: GameEvent[] = [];
  if (!slide(board, c, dist, events)) {
    view.cancelDrag(c);
    sfx.bonk();
    return;
  }
  history.push(before);
  markTouched();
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
  if (ev.t === "slide") {
    sfx.slide(Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]));
    haptic("light");
  } else if (ev.t === "stir") {
    if (ev.left === 0) {
      setTimeout(() => sfx.murmur(), 120);
      haptic("medium");
    } else setTimeout(() => sfx.purr(), 120);
  } else if (ev.t === "cushion") sfx.cushion();
  else if (ev.t === "wake") {
    sfx.wake();
    haptic("heavy");
  } else if (ev.t === "vacuum") sfx.vacuum();
  else if (ev.t === "run") {
    sfx.scurry();
    setTimeout(() => sfx.pop(), 120 + ev.path.length * 130);
  }
}

function afterChange(): void {
  renderHud();
  if (isWon(board) && !lvl.won) {
    lvl.won = true;
    view.celebrate();
    setTimeout(() => void (playMode === "daily" ? winDaily() : winLevel()), 700);
    return;
  }
  if (board.woke >= 0) void onWake();
  else if (def.n <= 2 && playMode === "levels") showFirstMove();
}

async function onWake(): Promise<void> {
  platform.gameplayStop();
  let action = "retry" as "ad" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🙀</div><h2>${t("catWoke")}</h2>`;
    box.append(para(t("catWokeBody")));
    if (platform.rewardedAvailable && lvl.calmAds < ECONOMY.calmAdsPerLevel)
      box.append(
        button(`🎬 ${t("calmCat")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.calmAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad") {
    calm(board);
    lvl.calmed = true;
    view.sync(board);
    sfx.lullaby();
    platform.gameplayStart();
    afterChange();
  } else await onRestart();
}

// ---------------------------------------------------------------- undo / restart / hint

async function onUndo(): Promise<void> {
  if (busy || inModal || lvl.won) return;
  if (!history.length) return void sfx.bonk();
  const moves = board.moves;
  const undos = board.undos + 1;
  board = history.pop()!;
  // Every slide made still counts for stars.
  board.moves = moves;
  board.undos = undos;
  mode = "play";
  view.select(selected);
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

async function showWhiskerHint(): Promise<boolean> {
  busy = true;
  let m: [number, number] | null = null;
  try {
    m = board.lure ? null : await hintInWorker(board);
  } finally {
    busy = false;
  }
  if (!m) {
    toast(t("noHint"), 3600);
    return false;
  }
  const [c, dist] = m;
  view.showHint(c, dist);
  coach.pointAt(() => view.catClient(c));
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
    renderHud();
    return;
  }
  const free = (id === "hint" && lvl.freeHint) || (id === "lullaby" && lvl.freeLullaby);
  if (!free && d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "hint") {
    if (await showWhiskerHint()) {
      if (free) lvl.freeHint = false;
      else consume(id);
    }
  } else if (id === "lullaby") {
    mode = "lullaby";
    toast(t("lullabyPrompt"), 3500);
  } else if (id === "basket") {
    mode = "basket";
    toast(t("basketPrompt"), 3500);
  } else if (id === "lure") {
    const events: GameEvent[] = [];
    const probe = cloneBoard(board);
    lure(probe);
    if (!isWon(probe)) {
      toast(t("noLurePath"), 3000);
      return renderHud();
    }
    lure(board, events);
    for (const h of history) h.lure = true;
    consume(id);
    sfx.power();
    await animate(events);
  }
  renderHud();
}

async function onCatPower(c: number): Promise<void> {
  if (mode === "lullaby") {
    mode = "play";
    lullaby(board, c);
    if (lvl.freeLullaby) lvl.freeLullaby = false;
    else consume("lullaby");
    view.showInfo(c);
    sfx.lullaby();
    renderHud();
  } else if (mode === "basket") {
    mode = "play";
    const events: GameEvent[] = [];
    if (!lift(board, c, events)) return renderHud();
    // The cat stays out even if earlier slides are undone.
    for (const h of history) h.gone[c] = true;
    consume("basket");
    sfx.power();
    await animate(events);
  }
}

function consume(id: PowerUpId): void {
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
}

// ---------------------------------------------------------------- win

function recordSkill(over: number): void {
  d().skill.push(over);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 6;
}

async function winLevel(): Promise<void> {
  busy = true;
  coach.clear();
  platform.gameplayStop();
  const n = def.n;
  const stars = currentStars();
  const perfect = stars === 3 && board.moves <= def.par;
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
  const pg = PAGES[album.page];
  const sightings = def.cats.length;
  const newBreeds = album.encore ? [] : album.add(sightings);
  if (album.encore) album.add(sightings);
  d().album = album.serialize();
  const pageDone = album.complete;
  let reward: PowerUpId | null = null;
  if (pageDone) {
    if (album.encore) d().encores++;
    else if (!d().pagesDone.includes(pg.id)) d().pagesDone.push(pg.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "hint";
    d().inv[reward]++;
  }
  recordSkill(Math.max(0, board.moves - def.par));
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || pageDone || perfect) platform.happyTime();
  if (pageDone) sfx.page();
  else if (newBreeds.length) sfx.breed();
  else sfx.win();
  haptic(pageDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${pageDone ? t("pageComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    box.append(para(`${t("moves", { n: board.moves })} · ${t("par", { n: def.par })}`));
    for (const slot of newBreeds) {
      const br = pg.breeds[slot];
      const row = document.createElement("div");
      row.className = "new-breed";
      const cv = document.createElement("canvas");
      cv.width = cv.height = 112;
      row.append(cv);
      const label = document.createElement("b");
      label.textContent = t("newBreed", { name: t(`breed_${br.id}`) });
      row.append(label);
      box.append(row);
      requestAnimationFrame(() => drawCatPortrait(cv.getContext("2d")!, 0, 0, 112, br, true));
    }
    if (!newBreeds.length) box.append(para(`🐾 ${t("sightings", { n: sightings })} · ${t(`page_${pg.id}`)} ${album.met}/8`));
    if (pageDone) box.append(para(`${pg.icon} ${t(`page_${pg.id}`)} · +1 ${t(`pu_${reward}`)}`));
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: pageDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (pageDone) {
    if (!album.encore) await showPageDone(album.page);
    const next = nextPage(d().pagesDone, d().totalStars, d().encores);
    const before = album.page;
    album = new AlbumProgress(next.page, 0, 0, next.encore);
    d().album = album.serialize();
    if (!next.encore && album.page !== before) setTimeout(() => toast(t("pageOpened", { name: t(`page_${PAGES[album.page].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showPageDone(i: number): Promise<void> {
  const pg = PAGES[i];
  const theme = pageReward(pg.id);
  if (theme && !d().cosmetics.owned.includes(theme.id)) d().cosmetics.owned.push(theme.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${pg.icon}</div><h2>${t("pageComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "album-page";
    box.append(para(t(`page_${pg.id}`)), c);
    requestAnimationFrame(() => drawAlbumPage(c, pg.breeds, 8, 0, pg.breeds.map((b) => t(`breed_${b.id}`))));
    if (theme) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${theme.swatch}"></span><b>${t("rewardTheme", { name: t(theme.id) })}</b>`;
      box.append(sw, button(t("equip"), "green", () => (equip(theme.id), close())));
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the album

function showAlbum(i = album.page): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("album")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        PAGES.forEach((pg, k) => {
          const open = pageOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? pg.icon : `🔒 ${PAGE_STARS[k]}★`;
          b.title = t(`page_${pg.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const done = d().pagesDone.includes(PAGES[i].id);
        const cur = i === album.page && !album.encore;
        const met = cur ? album.met : done ? 8 : 0;
        const canvas = document.createElement("canvas");
        canvas.className = "album-page";
        box.append(tabs, para(`${t(`page_${PAGES[i].id}`)} · ${t("pageProgress", { done: met, total: 8 })}`), canvas);
        requestAnimationFrame(() => drawAlbumPage(canvas, PAGES[i].breeds, met, cur ? album.seen / album.need : 0, PAGES[i].breeds.map((b) => t(`breed_${b.id}`))));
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
  view.numbers = d().settings.colorblind;
  view.hat = cosmetic(c.hat).hat ?? 0;
  view.zzz = cosmetic(c.zzz).zzz ?? 0;
  document.body.style.background = `linear-gradient(${th.top}, ${th.bottom})`;
  document.body.dataset.dark = c.theme === "theme_legends" || c.theme === "theme_moonlit" ? "1" : "";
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
    { id: "hat", label: t("shopHat") },
    { id: "zzz", label: t("shopZzz") },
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
    albumLabel: (id) => t(`page_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, grid) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:radial-gradient(circle,#fff4e0,#f0954a 50%,#d8645a 75%)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "catnap_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "catnap_remove_ads":
      d().noAds = true;
      break;
    case "catnap_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "catnap_coins_small":
      d().coins += 1000;
      break;
    case "catnap_coins_medium":
      d().coins += 3000;
      break;
    case "catnap_coins_large":
      d().coins += 8000;
      break;
    case "catnap_powerup_bundle":
      inv.hint += 5;
      inv.lullaby += 3;
      inv.basket += 2;
      inv.lure += 2;
      break;
    case "catnap_cosmetics_all":
      for (const c of COSMETICS) if (!c.album && !d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Nap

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

function dailyBreed(day: string): Breed {
  return BREEDS[new Rng(seedOf(day, "calendar")).int(0, 39)];
}

function drawCalendarCat(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  const br = BREEDS.find((b) => b.coat === hex) ?? BREEDS[0];
  g.fillStyle = "#fff8ee";
  g.beginPath();
  g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.25);
  g.fill();
  drawCatPortrait(g, x + 1, y + 1, s - 2, br, true);
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🌙",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => dailyShareText("Catnap Shuffle", "🐱", day, r, currentStreak(d().daily, day)),
    colourOfDay: (day) => dailyBreed(day).coat,
    patch: drawCalendarCat,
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
  if (recordDailyWin(d().daily, day, { moves: board.moves, par: def.par, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.lullaby++;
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
      redrawAlbum();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`📖 ${t("album")}`, "plain", () => (close(), void showAlbum())),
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${albumHtml(album, true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🌙 ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
    el.append(button(`❓ ${t("howToPlay")}`, "plain", () => (leave(), void showHelp())));
    $("modal-root").append(el);
    inModal = true;
  });
}

// ---------------------------------------------------------------- input wiring

function bindInput(): void {
  const canvas = $<HTMLCanvasElement>("board");
  let drag: { c: number; x: number; y: number; moved: boolean; back: number; fwd: number; off: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => {
    unlockAudio();
    if (busy || inModal || lvl.won || board.woke >= 0) return;
    const c = view.pickCat(e.clientX, e.clientY);
    if (c < 0) {
      if (mode !== "play") {
        mode = "play";
        renderHud();
      }
      return;
    }
    if (mode !== "play") return void onCatPower(c);
    const [back, fwd] = slideRange(board, c);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-ended pointers can't be captured; dragging still works without it.
    }
    drag = { c, x: e.clientX, y: e.clientY, moved: false, back, fwd, off: 0 };
    view.select(c);
    sfx.pick();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.moved = true;
    const raw = view.dragTiles(drag.c, drag.x, drag.y, e.clientX, e.clientY);
    const off = Math.max(-drag.back, Math.min(drag.fwd, raw));
    if (Math.round(off) !== Math.round(drag.off)) haptic("tick");
    drag.off = off;
    view.setDragOffset(drag.c, off);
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
    selected = dr.c;
    if (!dr.moved) {
      // A tap: show how sleepy the cat is.
      view.showInfo(dr.c);
      const left = slidesLeft(board, dr.c);
      toast(left === 0 ? t("noSlidesLeft") : left === 1 ? t("oneSlideLeft") : t("slidesLeft", { n: left }), 1600);
      return;
    }
    view.select(-1);
    const dist = Math.round(dr.off);
    if (dist === 0) view.cancelDrag(dr.c);
    else void doSlide(dr.c, dist);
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
  $("mini-display-btn").addEventListener("click", () => !inModal && void showAlbum());
  $("side-display-btn").addEventListener("click", () => !inModal && void showAlbum());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Tab"].includes(e.key) && !(e.target instanceof HTMLSelectElement) && !inModal) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || busy || lvl.won) return;
    const k = e.key.toLowerCase();
    if (k === "z") return void onUndo();
    if (k === "escape") {
      mode = "play";
      selected = -1;
      view.select(-1);
      return renderHud();
    }
    if (e.key === "Tab") {
      const n = def.cats.length;
      for (let i = 1; i <= n; i++) {
        const c = (selected + (e.shiftKey ? -i : i) + n * 2) % n;
        if (!board.gone[c]) {
          selected = c;
          break;
        }
      }
      view.select(selected);
      view.showInfo(selected);
      return;
    }
    const arrow = ["arrowup", "arrowright", "arrowdown", "arrowleft"].indexOf(k);
    if (arrow >= 0 && selected >= 0 && board.woke < 0) {
      const cat = def.cats[selected];
      const along = cat.axis === 0 ? (arrow === 1 ? 1 : arrow === 3 ? -1 : 0) : arrow === 2 ? 1 : arrow === 0 ? -1 : 0;
      if (along) {
        const c = selected;
        void doSlide(c, along).then(() => view.select(selected));
      }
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "catnap-shuffle", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = JSON.parse(atob(q.get("def")!)) as LevelDef;
    (window as unknown as Record<string, unknown>).__catnap = {
      get board() { return board; },
      get def() { return def; },
      get view() { return view; },
      get album() { return album; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      slide: (c: number, dist: number) => doSlide(c, dist),
      /** Dev: solve from here with the sleep-aware solver. */
      solve: async () => {
        const { solve } = await import("./logic/solver.ts");
        const plan = solve(board, 300000).plan ?? [];
        for (const [c, dist] of plan) {
          if (isWon(board)) break;
          await doSlide(c, dist);
        }
      },
      power: (id: PowerUpId) => onPowerUp(id),
      tapCat: (c: number) => onCatPower(c),
      undo: () => onUndo(),
      showAlbum,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[catnap-shuffle] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  album = new AlbumProgress(d().album.page, d().album.met, d().album.seen, d().album.encore);
  view = new RoomView($<HTMLCanvasElement>("board"));
  applyCosmetics();
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 8));
    redrawAlbum();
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Catnap Shuffle.<br>${String(err)}</p>`;
});
