# hc13 Latte Pour — build notes

> **v1.0** (2026-12-17): 10 languages, level editor, press art, Android app (`com.quarkade.lattepour`), store kit.

## Run and check

All commands from `Quarkade/` (see the root `CLAUDE.md`; `npm run` hangs here, call node directly).

| What | Command |
|---|---|
| Dev server (preview entry `latte-pour`) | `node node_modules/vite/bin/vite.js 01-hypercasual/hc13-latte-pour --port 5214` |
| Type-check | `node node_modules/typescript/bin/tsc --noEmit -p 01-hypercasual/hc13-latte-pour` |
| Self-test (118 checks, ~10 s) | `node 01-hypercasual/hc13-latte-pour/tools/selftest.ts` |
| All designs in one PNG | `node 01-hypercasual/hc13-latte-pour/tools/render.ts out.png` |
| Tuning variations side by side | `VARIANTS='[{},{"dragSigma":0.12}]' IDS=heart,rosetta node …/tools/tune.ts out.png` |
| A hand-written script under tunings | `SCRIPTS='[[…strokes…]]' node …/tools/probe.ts out.png` |
| Score calibration (shaky / sloppy / blob per design) | `node …/tools/calibrate.ts` |
| Pull-through and bloom-size forgiveness | `node …/tools/speeds.ts` |
| Level spread: design, cup, D vs target, checks, ms | `node …/tools/curve.ts [from] [to] [step]` |
| Same pour at 60 / 57 / jittery / 30 fps vs its card | `node …/tools/framecheck.ts [level]` |
| Gameplay videos (`press/video-*.mp4`) | `node forge/tools/record-video.ts 01-hypercasual/hc13-latte-pour 5414 01-hypercasual/hc13-latte-pour/tools/video-driver.js 18 "fresh=1&level=9&coins=400"` |
| Café pacing vs star gates (3 kinds of player) | `node …/tools/simulate.ts [levels]` |
| Translations check | `node forge/tools/check-i18n.mjs 01-hypercasual/hc13-latte-pour` |
| Level editor | `/editor.html` on the dev server |
| Press art (12 PNGs into `press/`) | `/?press=1` on the dev server; copy `press/icon-1024-notext.png` to `resources/icon.png` |
| Builds (8 platforms, + app) | `node forge/tools/build-all.ts 01-hypercasual/hc13-latte-pour [app]` |
| Android sync | `cd 01-hypercasual/hc13-latte-pour && node ../../node_modules/@capacitor/cli/bin/capacitor sync android` |

Builds: 0.75 MB initial, zip 0.27 MB (app 0.77 MB).

**Dev switches** (dev server only): `?fresh=1` wipes the save, `?level=N`, `?coins=N`, `?def=<base64 LevelDef>`.
**Test hooks** `window.__latte`: `sim`, `def`, `view`, `lvl`, `album`, `startLevel(n)`, `pourCard()` (pours the
card's own script), `press(x, y, dt)` / `press(null)` (one frame of the finger at cup cells), `update(dt)`,
`serve()`, `switchJug()`, `power(id)`, `showAlbum()`, `drain()`.
With the preview pane hidden, the game loop doesn't tick: drive it with `press` / `update`, and look at the cup
by `view.render()` + `toDataURL` posted to `/__save?path=press/qa-<name>.png` as JSON `{ base64 }`.
Note: after editing logic files, reload the page fully; a hot-reloaded copy of the model can linger in the
main bundle and score differently from the worker's cards.

## How it's built

- **`logic/foam.ts`, the milk model.** The surface is ~16–30k marker particles (crema and foam, 2 per cell). Pouring is
  a 2D source (`A/2π · r/(r²+a²)`) that adds foam and pushes everything out, so blooms grow as discs, and the crema
  between two blooms is squeezed into the brown line between tulip stacks. A *straight, fast* jug drags the surface
  (pull-throughs pinch hearts); wiggles don't drag (gated by the jug's straightness over the last ¼ s, see `pour.ts`),
  and drag speed is capped (`dragMax`) so a quicker flick doesn't stretch the design further. The toothpick
  grabs the foam firmly (`etchGrip`). What a spot shows = share of foam among particles; small crema islands
  inside foam are filled (foam covers specks), lines that reach open crema stay. All knobs in `TUNE`.
- **Layer lines** (display only): each new press, and each full back-and-forth of a wiggle, starts a new foam
  layer; where odd and even layers meet a thin crema line is drawn. This is what makes rosettas and tulips read.
- **`logic/pour.ts`.** One cup: the jug follows the aim with 35 ms lag; fill (pouring seconds / capacity); spills
  inside the rim band or above `SPILL_SPEED` (11 R/s, off during Slow Pour); the drifting cup turns the
  surface (`theta`). Pour scripts (`Stroke[]`: pour / etch / lift, with wiggles and ease-in), `transform`,
  `jitter` (a person's version), `playScript`.
- **`logic/designs.ts`.** 13 designs with a knob (stacks, leaves, petals): blob, heart, tulip, rosetta, slow rosetta,
  inverted heart, stacked hearts, winged tulip, tulip rosetta, etched flower, feather, swan, twin hearts.
- **`logic/score.ts`.** 64² fields; soft Dice on sharpened foam (40%) + outlines/edges (60%), best over ±2 cell
  shifts and 0.9/1/1.1 sizes; coloured milk compared per channel. Raw → match % with `MAP` (0.55 → 0%, 0.91 →
  100%), −3 per spill. Stars at 60 / 75 / 90.
- **`logic/generator.ts`.** The regular's usual (adapted to what's unlocked), varied by level (size, offset, tilt
  from 30, tighter slack and wider rim later, drift from 61), poured into the model for the card, then two
  shaky replays must reach 90% with no spill; otherwise it simplifies (less tilt and offset, smaller knob, more
  room). ~0.2–1 s per level in the worker; no packs. Cards ship as 128² pictures (`card`, base64).
  Tutorial 1–20 is a hand table. Intro levels show the special plainly (no knob variation).
- **View** (`view/latte.ts`, `materials.ts`): counter shader (wood / marble / terrazzo / tiles + window light, rain),
  cup and saucer shader, coffee shader reading a 128² RGBA texture (R foam, G coloured share, B layer line,
  A the card for the Ghost Guide outline). Jug sprite + stream + splash, toothpick, steam, spill drops and drip
  stains, ghost path dots with a timed marker. `view/draw.ts`: card lattes (cached per card hash), faces, album.
- **Meta:** `logic/cafes.ts` (6 cafés × 8 menu drinks × 8 regulars with drawn looks and traits; star gates
  0/25/40/55/70/85), `game/album.ts` (serve a regular ★★+ → album; 8 finish a café → its cup; Encore after six).
- **Controller** `main.ts`: hold to pour (touch aims 60 px above the finger), Serve (opens at 70% of the card's own
  pour or half the cup), auto-serve when full, Etch button on etching levels, jug switch (J), Spoon taps,
  fresh-cup ad (once per level, ★ only, best pour kept), easier version after 3 restarts, live match.

## Differences from DESIGN.md

- **Slow Pour** halves the milk flow and switches off speed spills (instead of slowing time, which made the jug
  effectively faster).
- **Etching** starts from an *Etch* button (or when the cup's full), not only when full: otherwise the bloom had
  to be twice the card's size.
- **Rich Foam** = stiffer foam (less smear) + a more forgiving match (wider shifts).
- **Rosettas** come from layer lines on scalloped leaves, not true crema folds (the particle model can't fold
  crema cleanly at this resolution). They read as rosettas; worth a polish pass.
- **Album** shows regulars with a design icon for their usual (no latte thumbnails on a menu board yet).

## v1.0 changes

- **Level editor** (`editor.html`, `src/dev/editor.ts`): edit a level spec (design, knob, cup, milk, size, offset,
  tilt, slack, rim, drift, or a hand-written `script`), build its card, check it with four shaky replays (fair =
  mean ≥ 90%, worst ≥ 80%, no spills) and rate D, replay the card's pour live, pour into it by hand, play it in
  the game (`?def=`), save the spec to `levels-edit/`.
- **Press art** (`src/dev/press.ts`): a cup from above with the design nearly done and the jug finishing the
  pull-through, plus the regular's order card; hero = a tulip at the Corner Café, screenshots of a golden tulip
  at the Paris Bistro and matcha stacked hearts in Tokyo; icon = a heart close-up in the orange Corner cup.
- **Generator check** is now three shaky replays: mean ≥ 90% and none below 80% (two replays let a 78% case through).
- **Pull-throughs** are steady sweeps (no ease-in): the slow start left a drip of foam behind every heart.
- **Swan** rebuilt (stacked wing blooms + diagonal pull, a neck line, a head bloom; no etching); slow rosetta
  wiggle tightened (2.3 Hz, 0.28 R) so shaky hands can match it.
- **Jug** redrawn as a pitcher tipped toward a short lip, with a wider stream.
- **Café star gates** 0 / 30 / 60 / 90 / 115 / 140 (`tools/simulate.ts`): ~10 levels per café; weaker players do
  an Encore round before the last café.
- **Android:** `android/` generated and synced (portrait, AdMob test App ID, notifications, billing). Not compiled here.

## After v1.0 (2026-12-23, found while recording the videos)

- **Cards are captured after the foam settles** (`SETTLE` = 1 s in `playScript`): dragged foam drifts on after a
  pull-through, and cards used to be the frozen in-between state, so a player serving a second later scored
  far lower (a perfect pour of the card's own script fell from 64% to 41%). Drift time `tau` cut to 0.2 s.
- **Frame-rate independence:** the finger reports once a frame; the fixed steps in between now follow the line
  between reports (by time), so 30 fps pours like 60 fps. `tools/framecheck.ts`: hearts and tulips 96–100% at
  every rate; rosettas still 70–98% (wiggles are chaotic), a tuning item.
- Slow pull-throughs (0.7 s+) now score low; brisk ones (0.25–0.35 s) 82–98%.

## Open items (need the user or a real device)

- Real-device feel: pull-through speed, spill speed, the 60 px touch offset, haptics, frame rate on a low-end phone.
- Native-speaker checks of the translations (see below), the trademark search, portal IDs, AdMob IDs.
- Rosettas vary with frame timing (70–98% for the same pour); worth a tuning pass.
- Rosettas and the swan are stylised by the particle model; a polish pass could make rosetta leaves crisper.
- Twin hearts in bowls sometimes fall back to ~85% for shaky hands (still ★★ for them, ★★★ for a clean pour).

## Translations

Nine languages in `src/data/i18n/` (es, pt, fr, de, it, ru, tr, id, ja), 189 keys each in EN order; checked with
`forge/tools/check-i18n.mjs` (ALL CLEAN), and German and Russian checked on a 375 px phone screen (title, HUD,
jug button, etch button, tips, win screen, settings, shop, album, Daily card, ruined cup: nothing overflows).
Shared UI wording reuses hc12. Choices and things for a native speaker to check:
- **Daily Pour** is "latte of the day" (IT "Tazza del giorno", since "latte" means milk in Italian).
- **Golden milk** is "turmeric" (Cúrcuma, Curcuma, Kurkuma, Куркума, Zerdeçal, Kunyit); JA keeps ゴールデン.
- **Drink + milk order** (`drinkWithMilk`): FR/IT "{drink} {milk}" reads like a product name ("Cœur Matcha");
  RU uses "Сердце · Куркума" to dodge case endings.
- **Ghost Guide:** DE "Geisterbild", RU "Призрачный контур" (long on the boost button), ID "Panduan Bayangan".
- **TR:** the jug is "pitcher" (alt. "süt potu"); "Nordik Kavurmahane"; Rosetta kept as a loanword.
- **ID:** Heart = "Hati" (baristas may say "Love"/"Heart"); "Pembukaan Akbar" for Grand Opening.
- **IT:** "Rallenty" (Slow Pour) is colloquial; "Caffè completato!" may read oddly.
- **FR wordplay:** trait_4 "Croque les autres clients" (croquer = sketch and bite).
- **Long labels:** tag_finishing in ID/TR/DE, DE "Große Eröffnung", TR "Servis et", IT/ID boost button.
- **JA:** serve 提供, done できた, simple bloom まんまる; trait lines are subject-less fragments.
- **ES/PT regulars:** "Clientes" / "Fregueses".

