// Marble Junction: game controller. Real-time simulation + run view + forge UI shell + coach +
// platform (ads, saves). The simulation steps at a fixed 60 Hz while the level is running; it
// stops under any modal, on pause, and when the host pauses or hides the game.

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
import type { LevelDef, Run, SimEvent } from "./logic/sim.ts";
import { STEP, hold, isDone, magnet, marblesLeft, newRun, outs, requeue, step, switches, tap } from "./logic/sim.ts";
import { INTRO } from "./logic/generator.ts";
import { getDaily, getLevel } from "./game/levels.ts";
import { MachineProgress, machineOpen, nextMachine } from "./game/machine.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, machineReward } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { MACHINES, MACHINE_STARS } from "./data/machines.ts";
import { COLORS } from "./data/colors.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { RunView } from "./view/run.ts";
import { drawMachineMap, runMachine } from "./view/draw.ts";
import { Sfx, PLAYROOM_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["slowmo"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, PLAYROOM_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let machine!: MachineProgress;
let view!: RunView;
let def!: LevelDef;
let run: Run | null = null;
let mode: "play" | "magnet" = "play";
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;
/** Paused by the player (the pause button). */
let paused = false;
/** Fixed-step accumulator (seconds of simulation owed). */
let acc = 0;

interface LevelState {
  hearts: number;
  lost: number;
  capped: boolean;
  /** Played on with an ad heart (★ only). */
  continued: boolean;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  finishing: boolean;
  heartAds: number;
  won: boolean;
  over: boolean;
  /** The first levels wait for the first tap. */
  waiting: boolean;
  slowLeft: number;
  netLeft: number;
  /** Dev: play the level's tap plan. */
  auto: boolean;
  planAt: number;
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
  return lvl.easier ? 1 : starsFor(lvl.lost, lvl.capped, lvl.continued);
}

/** The simulation advances only while the level is live and nothing is in the way. */
function running(): boolean {
  return !!run && !!lvl && !lvl.won && !lvl.over && !lvl.waiting && !paused && !inModal && !busy;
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
  $("hearts").textContent = "❤️".repeat(Math.max(0, lvl.hearts)) + "🤍".repeat(Math.max(0, ECONOMY.hearts - lvl.hearts));
  $("marbles-left").textContent = t("marblesLeft", { n: run ? marblesLeft(run) : 0 });
  renderEffects();
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🔮 ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  $("btn-pause").querySelector(".ic")!.textContent = paused ? "▶" : "⏸";
  renderPowerups();
}

/** Running power-up timers next to the marble count. */
function renderEffects(): void {
  const parts: string[] = [];
  if (lvl.slowLeft > 0) parts.push(`🐢 ${Math.ceil(lvl.slowLeft)}`);
  if (run && run.holdLeft > 0) parts.push(`✋ ${Math.ceil(run.holdLeft)}`);
  if (lvl.netLeft > 0) parts.push(`🪣 ${Math.ceil(lvl.netLeft)}`);
  const el = $("effects");
  const text = parts.join(" ");
  if (el.textContent !== text) el.textContent = text;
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-pause", "pause"], ["btn-restart", "restart"], ["mini-display-btn", "machine"], ["side-display-btn", "machine"]]) {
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

function machineHtml(mp: MachineProgress, full: boolean): string {
  const mc = MACHINES[mp.machine];
  const pct = Math.round(100 * mp.progress);
  if (!full) return `<span class="ic">${mc.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${mp.built}/8</span>`;
  const next = mc.pieces[Math.min(mp.built, mc.pieces.length - 1)];
  return `<div class="display-full"><div class="head"><span>${mc.icon}</span><span>${t(`machine_${mc.id}`)}</span></div><div class="row"><span class="ic">${next.icon}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${mp.built}/8</span></div></div>`;
}

function redrawMachine(): void {
  $("mini-display-btn").innerHTML = machineHtml(machine, false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = machineHtml(machine, true);
    $("side-sub").textContent = `${machine.encore ? `${t("encore")} · ` : ""}${t("machineProgress", { done: machine.built, total: 8 })}`;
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

function freshLevelState(easier: boolean, freeHint: boolean, waiting: boolean): LevelState {
  ads.newLevel();
  return { hearts: ECONOMY.hearts, lost: 0, capped: false, continued: false, easier, freeHint, touched: false, finishing: false, heartAds: 0, won: false, over: false, waiting, slowLeft: 0, netLeft: 0, auto: false, planAt: 0 };
}

function setupRun(level: LevelDef, easier: boolean): void {
  def = level;
  if (easier) def.speed = Math.round(def.speed * ECONOMY.easierSpeed * 100) / 100;
  run = newRun(def);
  mode = "play";
  paused = false;
  acc = 0;
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const level = opts.override ? { ...opts.override, n } : await getLevel(n);
  setupRun(level, !!opts.easier);
  platform.levelStart();
  lvl = freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2), n <= 3);
  lvl.finishing = !machine.complete && new MachineProgress(machine.machine, machine.built, machine.filled).add(def.marbles.length).length > 0 && machine.built >= MACHINES[machine.machine].pieces.length - 1;
  view.build(run!);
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
  if (lvl.waiting) coach.pointAt(() => (lvl.waiting && !inModal ? view.nodeClient(switches(def)[0]) : null));
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) coach.tip(t("freeHint"));
  renderHud();
  redrawMachine();
  if (started && (def.tag === "tricky" || def.tag === "grand") && !lvl.easier && firstTry) await offerBoost();
}

function introPoint(n: number): (() => { x: number; y: number } | null) | undefined {
  const live = (fn: () => { x: number; y: number } | null) => () => (busy || def.n !== n ? null : fn());
  const nodeWhere = (ok: (i: number) => boolean) => live(() => {
    const i = def.nodes.findIndex((_, k) => ok(k));
    return i < 0 ? null : view.nodeClient(i);
  });
  if (n === 5) return nodeWhere((i) => def.nodes[i].k === "hopper");
  if (n === INTRO.flipflops) return nodeWhere((i) => !!def.nodes[i].auto);
  if (n === INTRO.hoppers) return nodeWhere((i) => def.nodes[i].k === "hopper" && i > 0);
  if (n === INTRO.paint) {
    const e = def.edges.find((ed) => ed.paint !== undefined);
    return e ? nodeWhere((i) => i === e.b) : undefined;
  }
  if (n === INTRO.turntables) return nodeWhere((i) => def.nodes[i].k === "switch" && outs(def)[i].length === 3);
  if (n === INTRO.lifts) return nodeWhere((i) => def.nodes[i].k === "lift");
  return undefined;
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [8, 15, 40]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🔮", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🐢</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    d().inv.slowmo++;
    save.touch();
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

// ---------------------------------------------------------------- the real-time loop

function update(dt: number): void {
  if (!running()) return;
  const r = run!;
  const scale = lvl.slowLeft > 0 ? ECONOMY.slowmoFactor : 1;
  lvl.slowLeft = Math.max(0, lvl.slowLeft - dt);
  lvl.netLeft = Math.max(0, lvl.netLeft - dt);
  acc += Math.min(0.1, dt) * scale;
  const ev: SimEvent[] = [];
  while (acc >= STEP) {
    acc -= STEP;
    if (lvl.auto) while (lvl.planAt < def.plan.length && def.plan[lvl.planAt][0] <= r.t) tap(r, def.plan[lvl.planAt++][1], ev);
    step(r, ev);
  }
  if (ev.length) handle(ev);
  renderEffects();
}

function handle(events: SimEvent[]): void {
  const r = run!;
  let changed = false;
  for (const ev of events) {
    view.onEvent(r, ev);
    if (ev.t === "drop") sfx.drop();
    else if (ev.t === "pass") sfx.clack();
    else if (ev.t === "flip") {
      sfx.flip();
      if (!ev.auto) haptic("light");
    } else if (ev.t === "land") {
      changed = true;
      if (ev.ok) {
        sfx.plink(r.streak);
        haptic("light");
        if (r.streak > 0 && r.streak % 10 === 0) {
          toast(t("streak", { n: r.streak }), 1200);
          platform.happyTime();
        }
      } else if (lvl.netLeft > 0) {
        requeue(r, ev.m);
        sfx.pick();
      } else {
        lvl.hearts--;
        lvl.lost++;
        sfx.wrong();
        haptic("heavy");
      }
    }
  }
  if (changed) renderHud();
  if (lvl.hearts <= 0 && !lvl.over) {
    lvl.over = true;
    void onOutOfHearts();
    return;
  }
  if (isDone(r) && !lvl.won) {
    lvl.won = true;
    view.celebrate();
    setTimeout(() => void (playMode === "daily" ? winDaily() : winLevel()), 700);
  }
}

function onTap(clientX: number, clientY: number): void {
  unlockAudio();
  if (!run || busy || inModal || lvl.won || lvl.over) return;
  markTouched();
  if (mode === "magnet") {
    const m = view.pickMarble(run, clientX, clientY);
    if (m >= 0) onMagnet(m);
    return;
  }
  const node = view.pickSwitch(clientX, clientY);
  if (node < 0) return;
  if (paused) {
    paused = false;
    renderHud();
  }
  const ev: SimEvent[] = [];
  tap(run, node, ev);
  handle(ev);
  if (lvl.waiting) {
    lvl.waiting = false;
    coach.stopPointing();
  }
}

async function onOutOfHearts(): Promise<void> {
  sfx.out();
  haptic("heavy");
  let action = "retry" as "ad" | "retry";
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💔</div><h2>${t("outOfHearts")}</h2>`;
    box.append(para(t("outOfHeartsBody")));
    if (platform.rewardedAvailable && lvl.heartAds < ECONOMY.heartAdsPerLevel)
      box.append(
        button(`🎬 ${t("moreHeartSlow")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.heartAds++;
            action = "ad";
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", () => ((action = "retry"), close())));
  });
  if (action === "ad") {
    lvl.hearts = 1;
    lvl.continued = true;
    lvl.over = false;
    lvl.slowLeft = ECONOMY.slowmoSeconds;
    sfx.power();
    renderHud();
  } else await onRestart();
}

// ---------------------------------------------------------------- pause / restart

function showPause(): Promise<void> {
  paused = true;
  renderHud();
  return ui.openModal((box, close) => {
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
  }).then(() => renderHud());
}

async function onRestart(): Promise<void> {
  if (busy) return;
  platform.gameplayStop();
  paused = false;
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

// ---------------------------------------------------------------- power-ups

async function onPowerUp(id: PowerUpId): Promise<void> {
  if (!run || busy || inModal || lvl.won || lvl.over) return;
  if (!isUnlocked(id)) {
    toast(playMode === "daily" && !DAILY_POWER_UPS.includes(id) ? t("dailyOnlySome") : t("locked_at", { n: puInfo(id).unlockLevel }));
    return;
  }
  if (mode === id) {
    mode = "play";
    renderHud();
    return;
  }
  const free = id === "slowmo" && lvl.freeHint;
  if (!free && d().inv[id] <= 0 && !(await acquire(id))) return;
  markTouched();
  if (id === "slowmo") {
    lvl.slowLeft = ECONOMY.slowmoSeconds;
    if (free) lvl.freeHint = false;
    else consume(id);
    sfx.power();
  } else if (id === "hold") {
    hold(run, ECONOMY.holdSeconds);
    consume(id);
    sfx.power();
  } else if (id === "magnet") {
    mode = "magnet";
    toast(t("magnetPrompt"), 3000);
  } else if (id === "net") {
    lvl.netLeft = ECONOMY.netSeconds;
    consume(id);
    sfx.power();
  }
  renderHud();
}

function onMagnet(m: number): void {
  mode = "play";
  const ev: SimEvent[] = [];
  if (!run || !magnet(run, m, ev)) return renderHud();
  consume("magnet");
  sfx.power();
  handle(ev);
  renderHud();
}

function consume(id: PowerUpId): void {
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  if (puInfo(id).capsStars) lvl.capped = true;
  save.touch();
}

// ---------------------------------------------------------------- win

function recordSkill(lost: number): void {
  d().skill.push(lost);
  while (d().skill.length > 10) d().skill.shift();
}

function isStruggling(): boolean {
  const s = d().skill;
  return s.length >= 5 && s.reduce((a, b) => a + b, 0) / s.length > 1.2;
}

async function winLevel(): Promise<void> {
  busy = true;
  coach.clear();
  platform.gameplayStop();
  const n = def.n;
  const stars = currentStars();
  const perfect = !lvl.easier && lvl.lost === 0 && !lvl.capped && !lvl.continued;
  const firstTry = (restarts.get(n) ?? 0) === 0;
  const coins = levelCoins(n, stars, firstTry, def.tag, run!.bestStreak);
  const prev = d().stars[n] ?? 0;
  if (stars > prev) {
    d().stars[n] = stars;
    d().totalStars += stars - prev;
  }
  d().coins += coins;
  d().level = Math.max(d().level, n + 1);
  d().levelsSinceAd++;
  platform.levelComplete();
  const mc = MACHINES[machine.machine];
  const newPieces = machine.add(run!.right);
  d().machine = machine.serialize();
  const machineDone = machine.complete;
  let reward: PowerUpId | null = null;
  if (machineDone) {
    if (machine.encore) d().encores++;
    else if (!d().machinesDone.includes(mc.id)) d().machinesDone.push(mc.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "slowmo";
    d().inv[reward]++;
  }
  recordSkill(lvl.lost);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || machineDone) platform.happyTime();
  if (machineDone) sfx.machine();
  else if (newPieces.length) sfx.piece();
  else sfx.win();
  haptic(machineDone ? "celebrate" : "success");
  let doubled = false;
  const snap = new MachineProgress(machine.machine, machine.built, machine.filled, machine.encore);
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${machineDone ? t("machineComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const strip = document.createElement("canvas");
    strip.className = "town-strip";
    box.append(strip);
    requestAnimationFrame(() => runMachine(strip, snap.machine, snap.complete ? 8 : snap.built, snap.filled / snap.need));
    for (const pi of newPieces) box.append(para(`${mc.pieces[pi].icon} ${t("newPiece", { name: mc.pieces[pi].name })}`));
    if (machineDone) box.append(para(`${mc.icon} ${t(`machine_${mc.id}`)} · +1 ${t(`pu_${reward}`)}`));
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: machineDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (machineDone) {
    if (!machine.encore) await showMachineDone(machine.machine);
    const next = nextMachine(d().machinesDone, d().totalStars, d().encores);
    const before = machine.machine;
    machine = new MachineProgress(next.machine, 0, 0, next.encore);
    d().machine = machine.serialize();
    if (!next.encore && machine.machine !== before) setTimeout(() => toast(t("machineOpened", { name: t(`machine_${MACHINES[machine.machine].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function showMachineDone(i: number): Promise<void> {
  const mc = MACHINES[i];
  const theme = machineReward(mc.id);
  if (theme && !d().cosmetics.owned.includes(theme.id)) d().cosmetics.owned.push(theme.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${mc.icon}</div><h2>${t("machineComplete")}</h2>`;
    const c = document.createElement("canvas");
    c.className = "chart";
    box.append(c);
    requestAnimationFrame(() => drawMachineMap(c, Math.min(MACHINES.length - 1, i + 1), 0, MACHINES.map((x) => t(`machine_${x.id}`))));
    if (theme) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${theme.swatch}"></span><b>${t("rewardTheme", { name: t(theme.id) })}</b>`;
      box.append(sw, button(t("equip"), "green", () => (equip(theme.id), close())));
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the machines

function showMachines(i = machine.machine): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("machines")}</h2>`;
        const map = document.createElement("canvas");
        map.className = "chart";
        box.append(map);
        const reached = machine.encore ? MACHINES.length - 1 : machine.machine;
        requestAnimationFrame(() => drawMachineMap(map, reached, machine.encore ? 0 : machine.progress, MACHINES.map((x) => t(`machine_${x.id}`))));
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        MACHINES.forEach((mc, k) => {
          const open = machineOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? mc.icon : `🔒 ${MACHINE_STARS[k]}★`;
          b.title = t(`machine_${mc.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const done = d().machinesDone.includes(MACHINES[i].id);
        const built = i === machine.machine && !machine.encore ? machine.built : done ? 8 : 0;
        const strip = document.createElement("canvas");
        strip.className = "town-strip";
        box.append(tabs, para(`${t(`machine_${MACHINES[i].id}`)} · ${t("machineProgress", { done: built, total: 8 })}`), strip);
        requestAnimationFrame(() => runMachine(strip, i, built, i === machine.machine ? machine.filled / machine.need : 0));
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
  const mc = MACHINES[machine.machine];
  view.applyStyle({ ...th, wood: mc.wood, trim: cosmetic(c.trim).trim ?? "pine" });
  view.symbols = d().settings.colorblind;
  view.look = cosmetic(c.marble).marble ?? 0;
  document.body.style.background = `linear-gradient(${th.wallTop}, ${th.wallBottom})`;
  document.body.dataset.dark = c.theme === "theme_night" || c.theme === "theme_starship" ? "1" : "0";
  if (run) view.build(run);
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
    { id: "marble", label: t("shopMarble") },
    { id: "trim", label: t("shopTrim") },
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
    albumLabel: (id) => t(`machine_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, grid) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:radial-gradient(circle at 35% 35%,#fff 0 12%,#3a7fe0 40%,#1d3f80)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "marble_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "marble_remove_ads":
      d().noAds = true;
      break;
    case "marble_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "marble_coins_small":
      d().coins += 1000;
      break;
    case "marble_coins_medium":
      d().coins += 3000;
      break;
    case "marble_coins_large":
      d().coins += 8000;
      break;
    case "marble_powerup_bundle":
      inv.slowmo += 5;
      inv.hold += 3;
      inv.magnet += 2;
      inv.net += 2;
      break;
    case "marble_cosmetics_all":
      for (const c of COSMETICS) if (!c.album && !d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Run

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupRun(level, false);
  lvl = freshLevelState(false, false, false);
  view.build(run!);
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  return COLORS[new Rng(seedOf(day, "calendar")).int(0, 7)].hex;
}

function drawMarbleIcon(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = "#e9cfa4";
  g.beginPath();
  g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.25);
  g.fill();
  g.fillStyle = hex;
  g.beginPath();
  g.arc(x + s / 2, y + s / 2, s * 0.3, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.7)";
  g.beginPath();
  g.arc(x + s * 0.42, y + s * 0.4, s * 0.08, 0, Math.PI * 2);
  g.fill();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🔮",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => dailyShareText("Marble Junction", "🔮", day, r, currentStreak(d().daily, day)),
    colourOfDay: dailyColour,
    patch: drawMarbleIcon,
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
  if (recordDailyWin(d().daily, day, { moves: lvl.lost, par: def.marbles.length, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.net++;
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
      redrawMachine();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`⚙️ ${t("machines")}`, "plain", () => (close(), void showMachines())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        machine = new MachineProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${machineHtml(machine, true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🔮 ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
    el.append(button(`❓ ${t("howToPlay")}`, "plain", () => (leave(), void showHelp())));
    $("modal-root").append(el);
    inModal = true;
  });
}

// ---------------------------------------------------------------- input wiring

function bindInput(): void {
  const canvas = $<HTMLCanvasElement>("board");
  canvas.addEventListener("pointerdown", (e) => onTap(e.clientX, e.clientY));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-pause").addEventListener("click", () => !inModal && run && !lvl.won && void showPause());
  $("btn-restart").addEventListener("click", () => !inModal && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showMachines());
  $("side-display-btn").addEventListener("click", () => !inModal && void showMachines());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !run) return;
    const k = e.key.toLowerCase();
    if (k === " ") return void showPause();
    if (k === "escape") {
      mode = "play";
      return renderHud();
    }
    if (/^[1-9]$/.test(k)) {
      const node = switches(def)[Number(k) - 1];
      if (node !== undefined) {
        const p = view.nodeClient(node);
        if (p) onTap(p.x, p.y);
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "marble-junction", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = JSON.parse(atob(q.get("def")!)) as LevelDef;
    (window as unknown as Record<string, unknown>).__marble = {
      get run() { return run; },
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get machine() { return machine; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      tap: (node: number) => {
        const p = view.nodeClient(node);
        if (p) onTap(p.x, p.y);
      },
      /** Dev: play the level's tap plan from here on. */
      autoplay: () => {
        lvl.auto = true;
        lvl.waiting = false;
      },
      /** Dev: run the simulation for a while without drawing (as fast as possible). */
      ff: (seconds: number) => {
        for (let i = 0; i < seconds * 60; i++) update(STEP);
      },
      power: (id: PowerUpId) => onPowerUp(id),
      showMachines,
      drain: () => view.tweens.finishAll(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[marble-junction] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  machine = new MachineProgress(d().machine.machine, d().machine.built, d().machine.filled, d().machine.encore);
  view = new RunView($<HTMLCanvasElement>("board"));
  view.numbers = window.matchMedia("(pointer: fine)").matches;
  applyCosmetics();
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 8));
    redrawMachine();
    fitLabel($("lvl-label"));
  };
  window.addEventListener("resize", resize);
  bindInput();
  const loop = new Loop((dt) => {
    update(dt);
    view.render(dt, run);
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
    if (document.hidden && run && lvl && !lvl.won && !lvl.over && !inModal && lvl.touched) void showPause();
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Marble Junction.<br>${String(err)}</p>`;
});
