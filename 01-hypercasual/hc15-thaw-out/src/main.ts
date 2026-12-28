// Thaw Out: game controller. Ice rules + ice view + forge UI shell + coach + platform (ads, saves).
// Press a joint to see where its cracks will run, slide to compare, let go to strike. Pieces cut off
// from the block fall; free the item before its hearts run out. Undo takes back a strike and its heart.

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
import { iceOf, tagOf } from "./logic/generator.ts";
import type { Ice, IceState } from "./logic/ice.ts";
import { HALL_STARS, READY, itemById } from "./logic/halls.ts";
import { getDaily, getHint, getLevel } from "./game/levels.ts";
import type { Order } from "./game/levels.ts";
import { HallProgress, hallOpen, nextHall } from "./game/museum.ts";
import { defaultSave, SAVE_VERSION } from "./game/save.ts";
import type { SaveData } from "./game/save.ts";
import { ECONOMY, POWER_UPS, levelCoins, starsFor } from "./data/economy.ts";
import type { PowerUpId } from "./data/economy.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic, hallRewards } from "./data/cosmetics.ts";
import type { CosmeticSlot } from "./data/cosmetics.ts";
import { EN } from "./data/strings.ts";
import { LANGUAGES, registerTranslations } from "./data/i18n/index.ts";
import { IceView } from "./view/ice.ts";
import { animateHall, paintItem } from "./view/museum.ts";
import { Sfx, SNOW_SONG } from "./view/sfx.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAILY_POWER_UPS: PowerUpId[] = ["xray"];
/** App build only (purchases, reminder); null on the web. */
let appExtras: typeof import("./game/app-extras.ts") | null = null;

// ---------------------------------------------------------------- state

const platform = new Platform();
const sfx = new Sfx();
const music = new Music(sfx.synth, SNOW_SONG);
let inModal = false;
const ui = new Ui({ modalRoot: $("modal-root"), toast: $("toast"), fxLayer: $("fx-layer") });
ui.onModalChange = (open) => (inModal = open);
const coach = new Coach(ui, { root: $("app"), blocked: () => inModal });
let save!: SaveSlot<SaveData>;
let museum!: HallProgress;
let view!: IceView;
let def!: LevelDef;
let ice: Ice | null = null;
let busy = false;
let started = false;
let playMode: "levels" | "daily" = "levels";
let devDef: LevelDef | null = null;

interface LevelState {
  capped: boolean;
  hearts: number;
  maxHearts: number;
  repairAds: number;
  repaired: number;
  undone: number;
  easier: boolean;
  freeHint: boolean;
  touched: boolean;
  won: boolean;
  over: boolean;
  xray: boolean;
  pad: boolean;
  hammer: boolean;
  lamp: boolean;
  /** Before each strike: what undo goes back to. */
  history: Array<{ state: IceState; hearts: number; pad: boolean; hammer: boolean; lamp: boolean }>;
}
let lvl!: LevelState;
const restarts = new Map<number, number>();

interface Hold {
  id: number;
  joint: number;
  touch: boolean;
}
let hold: Hold | null = null;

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

function strikes(): number {
  return ice?.state.strikes ?? 0;
}

function currentStars(): number {
  const s = starsFor(strikes(), def.par, lvl.maxHearts - lvl.hearts + lvl.repaired, lvl.capped);
  return lvl.easier ? 1 : s;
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
  const finishing = playMode === "levels" && def.hall === museum.hall && museum.filled[def.items[0].id] === undefined && museum.count === 7;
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
              : t(def.items.length > 1 ? `hall_${READY[def.hall].id}` : `item_${def.items[0].id}`);
  if (def.tag === "breather") tag.classList.add("breather");
  if (finishing) tag.classList.add("finishing");
  fitTag();
  $("coin-count").textContent = String(d().coins);
  renderStatus();
  $("btn-daily").classList.toggle("done", !!d().daily.results[utcDayKey()]);
  $("side-daily").textContent = `🧊 ${t("dailyShort")}`;
  $("side-shop").textContent = `🛍 ${t("shop")}`;
  renderPowerups();
}

function renderStatus(): void {
  if (!ice) return;
  $("hearts").innerHTML = Array.from({ length: lvl.maxHearts }, (_, i) => `<i class="${i < lvl.hearts ? "" : "off"}">❤️</i>`).join("");
  $("strikes").textContent = t("strikes", { n: strikes(), par: def.par });
  const stars = currentStars();
  [...$("live-stars").children].forEach((el, i) => el.classList.toggle("off", i >= stars));
  const on = [lvl.pad && "pad", lvl.hammer && "hammer", lvl.lamp && "lamp"].filter(Boolean) as PowerUpId[];
  $("effects").textContent = lvl.lamp ? `🔥 ${t("lampPick")}` : on.map((id) => `${puInfo(id).icon} ${t(`pu_${id}`)}`).join("  ");
  $<HTMLButtonElement>("btn-undo").disabled = !lvl.history.length;
}

/** Is this power-up already waiting to be used? */
function puActive(id: PowerUpId): boolean {
  return lvl[id];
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
  for (const [elId, key] of [["btn-menu", "settings"], ["btn-daily", "daily"], ["btn-undo", "undo"], ["btn-restart", "restart"], ["mini-display-btn", "museum"], ["side-display-btn", "museum"]]) {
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

function museumHtml(full: boolean): string {
  const h = READY[museum.hall];
  const pct = Math.round((100 * museum.count) / 8);
  const bar = `<span class="bar"><i style="width:${pct}%"></i></span>`;
  if (!full) return `<span class="ic">${h.icon}</span>${bar}<span class="num">${museum.count}/8</span>`;
  return `<div class="display-full"><div class="head"><span>${h.icon}</span><span>${t(`hall_${h.id}`)}${museum.encore ? ` · ${t("encore")}` : ""}</span></div><div class="row"><span class="ic">🧊</span>${bar}<span class="n">${museum.count}/8</span></div></div>`;
}

function redrawMuseum(): void {
  $("mini-display-btn").innerHTML = museumHtml(false);
  if (document.body.classList.contains("wide")) {
    $("side-display-btn").innerHTML = museumHtml(true);
    const nx = museum.next;
    $("side-sub").textContent = `${t("hallProgress", { done: museum.count, total: 8 })}${nx !== null ? ` · ${t("hallNext", { item: t(`item_${museum.items[nx].id}`) })}` : ""}`;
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
  const hearts = ECONOMY.hearts + (easier ? 1 : 0);
  return { capped: false, hearts, maxHearts: hearts, repairAds: 0, repaired: 0, undone: 0, easier, freeHint, touched: false, won: false, over: false, xray: false, pad: false, hammer: false, lamp: false, history: [] };
}

/** Put a level on the bench. The easier version shatters with more ice left. */
function setupLevel(level: LevelDef, state: LevelState): void {
  def = state.easier ? { ...level, rest: level.rest + ECONOMY.easierRest } : level;
  lvl = state;
  hold = null;
  ice = iceOf(def);
  applyCosmetics();
  view.build(def, ice);
}

/** Which item at a normal level n: the hall's next one still to free. */
function wantedOrder(n: number): Order {
  const nx = museum.next;
  const rng = new Rng(seedOf(n, "order", museum.hall));
  if ((n > 20 && tagOf(n) !== "normal") || nx === null) return { hall: museum.hall, item: rng.int(0, 7) };
  return { hall: museum.hall, item: nx };
}

async function startLevel(n: number, opts: { easier?: boolean; override?: LevelDef } = {}): Promise<void> {
  busy = true;
  rollDay();
  playMode = "levels";
  const level = opts.override ? { ...opts.override, n } : await getLevel(n, wantedOrder(n), wantedOrder(n + 1));
  setupLevel(level, freshLevelState(!!opts.easier, (restarts.get(n) ?? 0) >= (isStruggling() ? 1 : 2)));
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
  if (EN[`tip_${n}`] && firstTry) coach.tip(t(`tip_${n}`), { point: n === 1 ? () => (busy || lvl.touched ? null : view.jointToClient(def.plan[0])) : undefined });
  if (lvl.freeHint && (restarts.get(n) ?? 0) === (isStruggling() ? 1 : 2)) {
    d().inv.xray++;
    save.touch();
    coach.tip(t("freeHint"));
  }
  renderHud();
  redrawMuseum();
  if (started && (def.tag === "big" || def.tag === "grand") && !lvl.easier && firstTry && n > 20) await offerBoost();
}

function showHelp(): Promise<void> {
  const level = Math.max(d().level, playMode === "levels" ? def.n : 1);
  const tips = tipsUpTo(EN, level, 10, [10]);
  return showHowToPlay(ui, [
    { title: t("htpBasics"), items: tips.basics.map((text) => ({ icon: "🧊", text })) },
    { title: t("htpPowerUps"), items: POWER_UPS.filter((p) => level >= p.unlockLevel || d().gifted[p.id]).map((p) => ({ icon: p.icon, title: t(`pu_${p.id}`), text: t(`pu_${p.id}_desc`) })) },
    { title: t("htpTwists"), items: tips.twists.map((text) => ({ icon: "✨", text })) },
  ]);
}

async function offerBoost(): Promise<void> {
  if (!canWatchAd("boost")) return;
  let boost = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">🩻</div><h2>${t("boostTitle")}</h2>`;
    box.append(para(t("boostBody")));
    box.append(button(`🎬 ${t("boostYes")}`, "ad", async () => (await watchAd("boost")) && ((boost = true), close())));
    box.append(button(t("boostNo"), "plain", close));
  });
  if (boost) {
    startXray();
    sfx.power();
    renderHud();
  }
}

function playable(): boolean {
  return !!ice && !busy && !inModal && !lvl.won && !lvl.over && !view.busy;
}

// ---------------------------------------------------------------- striking

function force(): number {
  return ice!.rules.force + (lvl.hammer ? ECONOMY.hammerForce : 0);
}

function aim(joint: number, at?: { x: number; y: number }): void {
  if (joint < 0) return view.setPreview(-1, null);
  view.setPreview(joint, ice!.strike(joint, ice!.state, force()).r, at);
}

function onPointerDown(e: PointerEvent): void {
  unlockAudio();
  if (!playable() || hold || !ice) return;
  if (!lvl.touched) {
    lvl.touched = true;
    platform.gameplayStart();
    coach.stopPointing();
  }
  if (lvl.lamp) return meltAt(e.clientX, e.clientY);
  try {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  } catch {
    // Synthetic or already-gone pointers can't be captured; the hold still works.
  }
  const joint = view.pick(e.clientX, e.clientY);
  if (joint < 0) return;
  hold = { id: e.pointerId, joint, touch: e.pointerType !== "mouse" };
  haptic("tick");
  aim(joint, hold.touch ? { x: e.clientX, y: e.clientY } : undefined);
}

function onPointerMove(e: PointerEvent): void {
  if (!hold || e.pointerId !== hold.id) return;
  const joint = view.pick(e.clientX, e.clientY);
  if (joint === hold.joint) return;
  hold.joint = joint;
  if (joint >= 0) haptic("tick");
  aim(joint, hold.touch ? { x: e.clientX, y: e.clientY } : undefined);
}

function onPointerUp(e: PointerEvent): void {
  if (!hold || e.pointerId !== hold.id) return;
  const joint = hold.joint;
  cancelHold();
  if (joint >= 0 && playable()) void strike(joint);
}

function cancelHold(): void {
  hold = null;
  view.setPreview(-1, null);
}

function remember(): void {
  lvl.history.push({ state: ice!.clone(), hearts: lvl.hearts, pad: lvl.pad, hammer: lvl.hammer, lamp: lvl.lamp });
}

async function strike(joint: number): Promise<void> {
  if (!ice || !ice.canStrike(joint)) return;
  const level = lvl;
  remember();
  const { s, r } = ice.strike(joint, ice.state, force());
  ice.state = s;
  lvl.hammer = false;
  const steps = Math.max(1, ...r.cracks.map((c) => c.step + 1));
  sfx.strike(steps);
  haptic("light");
  if (r.bursts.length) setTimeout(() => sfx.bubble(), 120);
  await view.strike(joint, r, s);
  // The level was restarted while the cracks ran.
  if (lvl !== level) return;
  if (r.chunks.length) {
    sfx.calve(r.chunks.reduce((a, c) => a + c.length, 0));
    haptic("heavy");
  }
  if (r.hits.length) {
    if (lvl.pad) {
      lvl.pad = false;
      toast(t("padSaved"));
    } else {
      lvl.hearts--;
      sfx.hit();
      haptic("heavy");
      const el = $("hearts");
      el.classList.remove("shake");
      void el.offsetWidth;
      el.classList.add("shake");
      toast(t("hitWarn"), 1300);
    }
  } else if (r.healed.length) toast(t("healed"), 1300);
  afterMove(r.freed);
}

function afterMove(freed: boolean): void {
  renderHud();
  if (freed) void finish();
  else if (lvl.hearts <= 0) {
    lvl.over = true;
    void onLost();
  } else if (lvl.xray) void showHint();
}

function onUndo(): void {
  if (!playable() || !lvl.history.length || !ice) return;
  const h = lvl.history.pop()!;
  const wasStrike = h.state.strikes < ice.state.strikes;
  ice.state = h.state;
  lvl.hearts = h.hearts;
  lvl.pad = h.pad;
  lvl.hammer = h.hammer;
  lvl.lamp = h.lamp;
  view.setLamp(h.lamp);
  if (wasStrike && ++lvl.undone === ECONOMY.undoCap) {
    lvl.capped = true;
    toast(t("undoCapped"));
  }
  view.reset();
  sfx.undo();
  renderHud();
  if (lvl.xray) void showHint();
}

/** Warm Lamp: melt the outer cell under the finger. */
function meltAt(x: number, y: number): void {
  const c = view.pickCell(x, y);
  if (c < 0 || !ice!.isOuter(c)) return void toast(t("lampPick"));
  remember();
  const { s, r } = ice!.melt(c);
  ice!.state = s;
  lvl.lamp = false;
  lvl.capped = true;
  view.setLamp(false);
  view.drop([[c], ...r.chunks], s);
  sfx.power();
  if (r.chunks.length) sfx.calve(r.chunks.length);
  afterMove(r.freed);
}

function startXray(): void {
  lvl.xray = true;
  view.setXray(true);
  void showHint();
}

async function showHint(): Promise<void> {
  const at = ice!.state;
  view.setHint(-1);
  const j = await getHint(def, at);
  if (ice?.state === at && lvl.xray && !lvl.won && !lvl.over) view.setHint(j);
}

async function onLost(): Promise<void> {
  sfx.fail();
  await new Promise((r) => setTimeout(r, 600));
  let repaired = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">💔</div><h2>${t("lost")}</h2>`;
    box.append(para(t("lostBody")));
    if (platform.rewardedAvailable && lvl.repairAds < ECONOMY.repairAdsPerLevel)
      box.append(
        button(`🎬 ${t("repair")}`, "ad", async () => {
          sfx.synth.setHostSuspended(true);
          const ok = await platform.rewarded();
          sfx.synth.setHostSuspended(false);
          if (ok) {
            lvl.repairAds++;
            repaired = true;
            close();
          } else toast(t("adUnavailable"));
        }),
      );
    box.append(button(`⟲ ${t("tryAgain")}`, "plain", close));
  });
  if (!repaired) return onRestart();
  lvl.hearts = 1;
  lvl.repaired++;
  lvl.over = false;
  // The hit that cost the last heart stays: undo starts again from here.
  lvl.history = [];
  sfx.power();
  renderHud();
  if (lvl.xray) void showHint();
}

// ---------------------------------------------------------------- restart

async function onRestart(): Promise<void> {
  if (busy) return;
  platform.gameplayStop();
  cancelHold();
  if (playMode === "daily") return void (await startDaily());
  platform.levelFail();
  const r = (restarts.get(def.n) ?? 0) + 1;
  restarts.set(def.n, r);
  const override = devDef && def.tag === "custom" ? devDef : lvl.easier ? { ...def, rest: def.rest - ECONOMY.easierRest } : def;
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
  if (id === "lamp" && lvl.lamp) {
    // Tapped again: put the lamp away and give it back.
    lvl.lamp = false;
    view.setLamp(false);
    d().inv.lamp++;
    save.touch();
    return renderHud();
  }
  if (puActive(id)) return;
  if (d().inv[id] <= 0 && !(await acquire(id))) return;
  if (id === "xray") startXray();
  else {
    lvl[id] = true;
    if (id === "lamp") view.setLamp(true);
  }
  d().inv[id] = Math.max(0, d().inv[id] - 1);
  // The lamp caps the stars when it melts something, since it can be put away unused.
  if (puInfo(id).capsStars && id !== "lamp") lvl.capped = true;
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
  if (!ice || lvl.won) return;
  lvl.won = true;
  busy = true;
  coach.clear();
  cancelHold();
  const stars = currentStars();
  sfx.free(def.items.some((i) => itemById(i.id).animal));
  haptic("success");
  await view.finish();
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
  // Every item in the block counts; the hall can take more than one.
  const added: string[] = [];
  if (stars >= 2)
    for (const { id } of def.items) {
      if (def.hall === museum.hall && museum.add(id, stars)) added.push(id);
      d().items[id] = Math.max(d().items[id] ?? 0, stars);
    }
  const fresh = added.length > 0;
  d().museum = museum.serialize();
  const hallDone = fresh && museum.complete;
  let reward: PowerUpId | null = null;
  if (hallDone) {
    const h = READY[museum.hall];
    if (museum.encore) d().encores++;
    else if (!d().hallsDone.includes(h.id)) d().hallsDone.push(h.id);
    const unlocked = POWER_UPS.filter((p) => n >= p.unlockLevel).map((p) => p.id);
    reward = unlocked.length ? unlocked[Math.floor(Math.random() * unlocked.length)] : "xray";
    d().inv[reward]++;
  }
  d().coins += added.length * ECONOMY.itemCoins;
  recordSkill(stars);
  save.touch();
  await save.flush();
  restarts.delete(n);
  if ((stars === 3 && firstTry) || fresh) platform.happyTime();
  if (hallDone) sfx.hall();
  else sfx.win();
  if (fresh) setTimeout(() => sfx.collect(), 500);
  haptic(hallDone ? "celebrate" : "success");
  let doubled = false;
  await ui.openModal((box, close) => {
    box.innerHTML = `<h2>${hallDone ? t("hallComplete") : perfect ? t("perfectLevel") : t("levelComplete")}</h2>`;
    box.append(starsRow(stars));
    const row = document.createElement("div");
    row.className = "freed-row";
    for (const it of def.items) {
      const c = document.createElement("canvas");
      c.className = "freed";
      row.append(c);
      requestAnimationFrame(() => paintItem(c, it.id, true));
    }
    box.append(row, para(t("strikeResult", { n: strikes(), par: def.par })));
    for (const id of added) box.append(para(`${READY[museum.hall].icon} ${t("addedToMuseum", { item: t(`item_${id}`) })}`));
    if (hallDone && reward) box.append(para(`${READY[museum.hall].icon} ${t(`hall_${READY[museum.hall].id}`)} · +1 ${t(`pu_${reward}`)}`));
    const cw = document.createElement("div");
    cw.className = "coins-won";
    const total = coins + added.length * ECONOMY.itemCoins;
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
  if (interstitialDue(ECONOMY.interstitial, n, d().levelsSinceAd, { noAds: d().noAds, justRewarded: doubled, celebration: hallDone })) {
    sfx.synth.setHostSuspended(true);
    const shown = await platform.interstitial(ECONOMY.interstitial.minGapSec);
    sfx.synth.setHostSuspended(false);
    if (shown) d().levelsSinceAd = 0;
  }
  if (hallDone) {
    if (!museum.encore) await showHallDone(museum.hall);
    const next = nextHall(d().hallsDone, d().totalStars, d().encores);
    const before = museum.hall;
    museum = new HallProgress(next.hall, {}, next.encore);
    d().museum = museum.serialize();
    if (!next.encore && museum.hall !== before) setTimeout(() => toast(t("hallOpened", { name: t(`hall_${READY[museum.hall].id}`) }), 4000), 600);
  }
  save.touch();
  busy = false;
  await startLevel(n + 1);
}

function hallCanvas(i: number, have: Record<string, number>, next?: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.className = "hall-canvas";
  animateHall(c, i, have, next);
  return c;
}

function showHallDone(i: number): Promise<void> {
  const h = READY[i];
  const rewards = hallRewards(h.id);
  for (const r of rewards) if (!d().cosmetics.owned.includes(r.id)) d().cosmetics.owned.push(r.id);
  save.touch();
  platform.happyTime();
  return ui.openModal((box, close) => {
    box.innerHTML = `<div class="big-icon">${h.icon}</div><h2>${t("hallComplete")}</h2>`;
    box.append(hallCanvas(i, museum.filled));
    for (const r of rewards) {
      const sw = document.createElement("div");
      sw.className = "skin-reward";
      sw.innerHTML = `<span class="swatch" style="background:${r.swatch}"></span><b>${t("rewardPick", { name: t(r.id) })}</b>`;
      box.append(sw);
    }
    box.append(button(`${t("next")} ▸`, "", close));
  });
}

// ---------------------------------------------------------------- the museum

function showMuseum(i = museum.hall): Promise<void> {
  return ui.openModal(
    (box, close) => {
      const draw = () => {
        box.innerHTML = `<h2>${t("museum")}</h2>`;
        const tabs = document.createElement("div");
        tabs.className = "region-tabs";
        READY.forEach((h, k) => {
          const open = hallOpen(k, d().totalStars);
          const b = document.createElement("button");
          b.textContent = open ? h.icon : `🔒 ${HALL_STARS[k]}★`;
          b.title = t(`hall_${h.id}`);
          b.disabled = !open;
          b.classList.toggle("on", k === i);
          b.addEventListener("click", () => {
            i = k;
            draw();
          });
          tabs.append(b);
        });
        const have = Object.fromEntries(READY[i].items.filter((f) => d().items[f.id]).map((f) => [f.id, d().items[f.id]]));
        const current = i === museum.hall, nx = museum.next;
        box.append(
          tabs,
          para(`${t(`hall_${READY[i].id}`)}${current && museum.encore ? ` · ${t("encore")}` : ""} · ${t("hallProgress", { done: Object.keys(have).length, total: 8 })}`),
          hallCanvas(i, have, current && nx !== null ? museum.items[nx].id : undefined),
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
  const c = d().cosmetics;
  const bench = cosmetic(c.bench);
  view.applyStyle({ ice: cosmetic(c.ice).colours, bench: bench.colours, pick: cosmetic(c.pick).colours });
  view.bolder = d().settings.colorblind;
  document.body.style.background = `linear-gradient(${bench.colours[0]}, ${bench.colours[1]})`;
  document.body.dataset.dark = bench.dark ? "1" : "0";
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
    { id: "pick", label: t("shopPick") },
    { id: "ice", label: t("shopIce") },
    { id: "bench", label: t("shopBench") },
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
    albumLabel: (id) => t(`hall_${id}`),
    extraTab: ex
      ? {
          id: "store",
          label: t("storeTab"),
          render: (box, gridEl) => {
            for (const p of ex.PRODUCTS) {
              const info = ex.productInfo(p.id);
              const card = document.createElement("div");
              card.className = "shop-card";
              card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg,#d9f4ff,#3b6fd4)"></span><span class="name">${t(p.id)}</span>`;
              const owned = (p.id === "thaw_remove_ads" && d().noAds) || (!p.consumable && info?.owned);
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
    case "thaw_remove_ads":
      d().noAds = true;
      break;
    case "thaw_starter_pack":
      d().coins += 2000;
      for (const k of Object.keys(inv) as PowerUpId[]) inv[k] += 3;
      break;
    case "thaw_coins_small":
      d().coins += 1000;
      break;
    case "thaw_coins_medium":
      d().coins += 3000;
      break;
    case "thaw_coins_large":
      d().coins += 8000;
      break;
    case "thaw_powerup_bundle":
      inv.xray += 5;
      inv.pad += 3;
      inv.hammer += 2;
      inv.lamp += 2;
      break;
    case "thaw_cosmetics_all":
      for (const c of COSMETICS) if (!d().cosmetics.owned.includes(c.id)) d().cosmetics.owned.push(c.id);
      break;
  }
  save.touch();
  sfx.coin();
  if (busy || !started) return;
  renderHud();
}

// ---------------------------------------------------------------- Daily Dig

async function startDaily(): Promise<void> {
  busy = true;
  rollDay();
  toast(t("loadingDaily"), 1500);
  const level = await getDaily(utcDayKey());
  playMode = "daily";
  setupLevel(level, freshLevelState(false, false));
  coach.clear();
  busy = false;
  renderHud();
}

function dailyColour(day: string): string {
  const cols = ["#3f9fe0", "#2fbf93", "#ee6fa4", "#8a5fe8", "#ff9a2a", "#e8384f"];
  return cols[new Rng(seedOf(day, "calendar")).int(0, cols.length - 1)];
}

function drawMini(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string): void {
  g.fillStyle = hex;
  g.beginPath();
  g.roundRect(x + s * 0.16, y + s * 0.16, s * 0.68, s * 0.68, s * 0.16);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = Math.max(1, s * 0.06);
  g.beginPath();
  g.moveTo(x + s * 0.3, y + s * 0.3);
  g.lineTo(x + s * 0.5, y + s * 0.5);
  g.lineTo(x + s * 0.44, y + s * 0.72);
  g.stroke();
}

async function showDailyCard(justWon = false): Promise<void> {
  const next = await forgeDailyCard(ui, {
    icon: "🧊",
    state: d().daily,
    level: d().level,
    unlockAfter: ECONOMY.dailyLevel,
    inDaily: playMode === "daily",
    justWon,
    rewardedAvailable: platform.rewardedAvailable,
    shareText: (day, r) => `Thaw Out ${t("daily")} ${day}\n${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)} ${r.moves}/${r.par} ⛏\n🔥 ${currentStreak(d().daily, day)}`,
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
  if (recordDailyWin(d().daily, day, { moves: strikes(), par: def.par, stars })) {
    const coins = 40 + 10 * stars;
    d().coins += coins;
    setTimeout(() => toast(`+${coins} 🪙`), 300);
    if (d().daily.streak % ECONOMY.streakBonusEvery === 0) {
      d().inv.xray++;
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
      redrawMuseum();
      showSettings();
    },
    onChange: () => save.touch(),
    extra: (close) => [
      button(`🛍 ${t("shop")}`, "green", () => (close(), showShop())),
      button(`🏛 ${t("museum")}`, "plain", () => (close(), void showMuseum())),
      button(`❓ ${t("howToPlay")}`, "plain", () => (close(), void showHelp())),
      button(t("resetProgress"), "plain", async () => {
        if (!confirm(t("resetConfirm"))) return;
        await save.reset();
        museum = new HallProgress(0);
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
    el.innerHTML = `<h1>${t("title")}</h1><div class="tag">${t("tagline")}</div>${museumHtml(true)}`;
    const leave = () => {
      unlockAudio();
      el.remove();
      inModal = ui.modalOpen;
      resolve();
    };
    el.append(button(n > 1 ? t("continueLevel", { n }) : t("play"), "", leave));
    el.append(button(`🧊 ${t("daily")}${d().daily.results[utcDayKey()] ? " ✓" : ""}`, "plain", () => (leave(), void showDailyCard())));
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
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", cancelHold);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  $("btn-undo").addEventListener("click", onUndo);
  $("btn-restart").addEventListener("click", () => !inModal && !lvl.won && !view.busy && void onRestart());
  $("btn-menu").addEventListener("click", showSettings);
  $("btn-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("coins").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-shop").addEventListener("click", () => !busy && !inModal && showShop());
  $("side-daily").addEventListener("click", () => !busy && !inModal && void showDailyCard());
  $("mini-display-btn").addEventListener("click", () => !inModal && void showMuseum());
  $("side-display-btn").addEventListener("click", () => !inModal && void showMuseum());
  window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key) && !(e.target instanceof HTMLSelectElement)) e.preventDefault();
    unlockAudio();
    if (inModal || e.repeat || !ice) return;
    const k = e.key.toLowerCase();
    if (k === "z") return onUndo();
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
  save = new SaveSlot<SaveData>(platform.storage, { key: "thaw-out", version: SAVE_VERSION, defaults: defaultSave });
  await save.load();
  platform.loadingProgress(0.4);
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.get("fresh")) await save.reset();
    if (q.get("level")) d().level = Number(q.get("level"));
    if (q.get("coins")) d().coins = Number(q.get("coins"));
    if (q.get("def")) devDef = { ...(JSON.parse(atob(q.get("def")!)) as LevelDef), tag: "custom" };
    (window as unknown as Record<string, unknown>).__thaw = {
      get ice() { return ice; },
      get def() { return def; },
      get view() { return view; },
      get lvl() { return lvl; },
      get museum() { return museum; },
      get busy() { return busy; },
      save,
      platform,
      startLevel,
      strike,
      undo: onUndo,
      power: (id: PowerUpId) => onPowerUp(id),
      showMuseum,
      drain: () => view.drain(),
    };
  }
  if (d().settings.lang) setLanguage(d().settings.lang);
  if (import.meta.env.VITE_PLATFORM === "app") {
    appExtras = await import("./game/app-extras.ts");
    await appExtras.initStore(grantProduct).catch((err) => console.warn("[thaw-out] store unavailable", err));
  }
  sfx.synth.setMuted(!d().settings.sound);
  setHapticsEnabled(d().settings.haptics);
  music.setEnabled(d().settings.music);
  museum = new HallProgress(Math.min(READY.length - 1, d().museum.hall), d().museum.filled, d().museum.encore);
  view = new IceView($<HTMLCanvasElement>("board"));
  const resize = () => {
    const wide = window.innerWidth >= 760 && window.innerWidth / window.innerHeight > 1.15;
    document.body.classList.toggle("wide", wide);
    const canvas = $<HTMLCanvasElement>("board");
    view.resize(canvas.clientWidth, canvas.clientHeight);
    const cr = canvas.getBoundingClientRect();
    view.setSafeArea(Math.max(0, $("hud-sub").getBoundingClientRect().bottom - cr.top + 6), Math.max(0, cr.bottom - $("hud-bottom").getBoundingClientRect().top + 10));
    redrawMuseum();
    fitLabel($("lvl-label"));
    fitTag();
  };
  window.addEventListener("resize", resize);
  bindInput();
  const loop = new Loop((dt) => {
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
  $("loading").innerHTML = `<p style="padding:20px;text-align:center">Something went wrong loading Thaw Out.<br>${String(err)}</p>`;
});
