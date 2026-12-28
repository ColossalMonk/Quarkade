# Quarkade — instructions for Claude

Claude Code reads this file automatically. It is the starting point for any session, on any account
or machine: everything needed to carry on lives in this repo, not in one account's memory.

## First, every session
1. Read **`STATUS.md`**: where the work stands, what's next, the conventions the user has settled,
   and what's waiting on the user.
2. For the game being worked on, read its `DESIGN.md` (what was decided) and `BUILD.md` (what was
   built, how to run and check it, and where the build differs from the design).
3. If something here disagrees with what you find in the code, trust the code and fix the doc.

## Rules (the user's, keep them)
- **Never put the user's email, name or other personal details** in any file or any request to an
  outside service. Privacy pages use `[bracket]` placeholders only.
- **Commit and push only when the user asks.** Work on `main`; the remote is
  `github.com/ColossalMonk/Quarkade`.
- **Update `STATUS.md` before every commit**, in the same commit: the game's row, "Now / next", and
  anything new waiting on the user. A commit without an up-to-date STATUS.md is incomplete. (A commit
  can't hold its own hash: write "latest" in the game's commit column, and the next commit fills in the hash.)
- End commit messages with the attribution line the session's instructions give (so far:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
- Games are built **in ID order** (hc01 → hc50), one at a time, through the per-game flow in
  `STATUS.md`. Ask the design questions up front with the question tool; don't guess the user's taste.
- Don't push "grow the winners instead of building new games": the user decides the plan.

## How to run things
Commands run from the `Quarkade/` folder. In this environment `npm run` scripts hang, so call the
tools with `node` directly (Node 23.6+ runs TypeScript files as-is).

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/<game> --port <port>
```

```bash
node node_modules/typescript/bin/tsc --noEmit -p 01-hypercasual/<game>
```

```bash
node 01-hypercasual/<game>/tools/selftest.ts
```

```bash
node forge/tools/build-all.ts 01-hypercasual/<game>
```

```bash
node forge/tools/build-all.ts 01-hypercasual/<game> app
```

```bash
cd 01-hypercasual/<game> && node ../../node_modules/@capacitor/cli/bin/capacitor sync android
```

Gameplay videos (part of every v1.0; needs Chrome and ffmpeg; use a port that isn't the preview's, e.g. +200):

```bash
node forge/tools/record-video.ts 01-hypercasual/<game> <port+200> 01-hypercasual/<game>/tools/video-driver.js 18 "fresh=1&level=N&coins=400"
```

If the PC is busy and few frames get captured (the tool prints the fps), put `STEP=1` in front of the command:
it records frame by frame on a clock of its own, so the video is a smooth 30 fps whatever else is running.
The driver plays the game through its dev hooks with real pointer events; patch
`HTMLElement.prototype.setPointerCapture` in the driver (synthetic pointers can't be captured), click
buttons by id, and time real-time play by the game's own clock (headless frames hitch). Check the result
with a contact sheet: `ffmpeg -i press/video-portrait.mp4 -vf "fps=1/2.3,scale=270:-1,tile=4x2" -frames:v 1 sheet.png`.

Level label never cut off in all 10 languages, and no top or bottom bar button off screen (part of every v1.0; run it at 320, 360 and 375):

```bash
node forge/tools/check-labels.ts 360 hc16
```

- The preview servers are listed in `.claude/launch.json` (one entry per game, its port in
  `STATUS.md`). Start a session in this `Quarkade/` folder so the preview tool finds them.
- New game: add it to `package.json` → `workspaces`, run `npm install` here, and add a launch entry.

## Environment quirks (learned the hard way)
- **Shell heredocs** containing apostrophes break; write files with the Write tool. Never run
  `cat > file` without a heredoc: it waits on stdin forever.
- **Hidden preview pane:** with the browser pane hidden, `requestAnimationFrame` stops, so
  animations, per-frame game loops and canvas drawings that wait for a frame don't run, and
  screenshots can come back as zoomed crops. Each game exposes dev hooks on `window.__<game>`
  (see its BUILD.md) with a `drain()` that finishes animations. To look at the game, render the
  canvas yourself (`view.render(...)`, then `toDataURL`) and POST it to
  `/__save?path=press/qa-<name>.png` (the `qa-*` files are git-ignored), then open the PNG.
- **Long jobs** (level packs, bots) belong in the background or on worker threads; the machine has
  12 threads (see hc10's `build-packs.ts parallel`). A GPU doesn't help branchy solvers.
- **Translations** are done by a background agent with a fixed brief (see `STATUS.md`); check them
  with a key/placeholder/order script before trusting them.
