# Presenting a deck online — Teams, Zoom, Meet

How to share a deck in an online meeting so it runs smoothly:
animations at full frame rate, crisp type, and no lag. Hand-written; the
tool behind it is `tools/present.js`.

## The short version

1. **Open the deck in a presenting window.** Open the deck through the
   studio (`node bin/decks.js studio`), press **,** (settings), scroll to
   *Present online*, pick browser, size, window or full screen and where to
   start, and click **▶ Launch**. Those choices are kept in your
   browser, not in the deck; from then on **▶** on Redline's bar (or **P**)
   launches with them. Or from a terminal:
   `npx decks present <deck>`. If the sheet says the studio predates
   Launch, restart the studio.
   Mode starts on **Frameless**, a window with no frame at all (below);
   **Window** is the Chromium app window, with its title bar.
2. **Share that window** in the meeting, not your whole screen.
3. **Teams: turn on Optimize.** Hover over the top centre of the screen to
   bring up the presenter toolbar and click **Optimize** (the video-screen
   icon). This makes Teams send 30 fps instead of its default for "slides".
   Zoom: tick **Optimize for video clip** in the share dialog.
4. Present with the arrow keys or a clicker. **S** opens the speaker view
   in a second window, which you do not share.

## Why a deck lags in a meeting, and what fixes each cause

| Cause | What you see | Fix |
|---|---|---|
| The meeting app assumes a static document and sends few frames | Transitions stutter, reveals jump | Teams **Optimize** / Zoom **Optimize for video clip** |
| A big capture: a 4K screen, or a 1280 window drawn at 150% scaling | Everything is a bit late, your fans spin | A 1280×720 window at scale 1: `present.js` does this |
| The browser stops painting a window it thinks is covered | The share **freezes** when Teams' window is on top | `present.js` turns off Chrome's occlusion and background throttling |
| Your everyday browser: 40 tabs, extensions, a sync profile | Random hitches | `present.js` uses its own clean profile with no extensions |
| A save in the repo during the talk | The slide reloads in front of everyone | `?present` turns live reload and the editor off |
| Battery saver or power mode | Low frame rate on a laptop | Plug in, and use a *Balanced* or *Best performance* power mode |

## What `present.js` actually does

```bash
npx decks present <deck>                    # no frame at all, exactly 1280×720 (the viewer)
npx decks present <deck> --window           # a 1280×720 Chrome app window, with its title bar
npx decks present <deck> --window --edge    # Edge instead
npx decks present <deck> --size 1920x1080   # bigger, sharper on large screens
npx decks present <deck> --fullscreen       # no title bar, but fills the monitor
npx decks present <deck> --slide 7          # start on slide 7 (review numbering)
npx decks present <deck> --dry              # print the command, open nothing
```

It always prints the full command line, so you can copy it into a desktop
shortcut. On Windows with Chrome it looks like this:

```text
"C:\Program Files\Google\Chrome\Application\chrome.exe"
  --app=file:///C:/…/presentations/intro/index.html?present
  --user-data-dir=%TEMP%\umage-present-chrome
  --no-first-run --no-default-browser-check --disable-extensions
  --disable-features=Translate,CalculateNativeWinOcclusion
  --disable-backgrounding-occluded-windows
  --disable-renderer-backgrounding
  --disable-background-timer-throttling
  --force-device-scale-factor=1
  --window-size=1294,757 --window-position=80,60
```

What each part is for:

- **`--app=`** opens an app window: no tabs, no address bar, no bookmarks.
- **`file:///…?present`** loads the deck straight from disk. No server is
  needed, so stopping the studio mid-talk changes nothing. `?present` makes
  `shared/scripts.js` treat the page as a live talk: **E / C / K / A / D /
  comma** stay plain slide keys (the editor never loads), and live reload is
  off.
- **`--user-data-dir`** gives it its own profile, separate from your normal
  browser. This also means it starts as its own browser process, so the
  flags below take effect even while your everyday Chrome is open.
- **The `disable-…` switches** keep the window painting at full rate when it
  is covered or out of focus. That is the usual situation once Teams is on
  top, and without them the share freezes.
- **`--force-device-scale-factor=1`** (Windows only) draws the deck at
  exactly the pixels you asked for. On a laptop at 150% scaling a 1280-wide
  window would otherwise be 1920 real pixels, and the meeting app would
  encode more than twice the pixels for nothing. On macOS the Retina scale
  is kept, because forcing 1 there blurs the type.
- **`--window-size=1294,757`** is the **outer** size. Windows 11 adds 7px
  of invisible resize border on each side and below, plus a 30px title bar,
  so the deck itself gets exactly 1280×720 and the meeting app captures
  1280×750 (measured in Chrome and Edge, Oct 2026). On macOS only a 28pt
  title bar is added.

## Frameless: the window with nothing around the deck

A Chrome or Edge app window always draws its own 30px title bar, and the
meeting shares it along with the deck. `--frameless` (Settings → Mode →
**Frameless**, the default) opens the deck in **the viewer** instead: a borderless native
window exactly 1280×720 (or the size you chose), around the system's own web
engine — WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux.

- **Moving it**: drag the top edge of the window (an invisible 24px strip).
  **Q** closes it; so does Alt+F4 on Windows.
- **Where it comes from**: [Neutralinojs](https://neutralino.js.org) (MIT),
  about 3 MB per platform, as an optional dependency of `@umage.ai/decks`
  (`@umage.ai/decks-viewer-<os>-<cpu>`): npm installs the one for your
  machine. `npx decks viewer` says which one it found; `npx decks viewer
  install` downloads it into a cache when npm did not.
- **When it is missing** (npm skipped it, an unsupported platform), Frameless
  says so and falls back: a Chrome app window, or Edge when there is no
  Chrome, with its title bar — and with neither, the default browser as a
  plain tab (full screen it with F11). The same fallback applies to the
  windowed mode.
- **What it serves**: the project folder, over its own local server, with
  `?present` — so, like the Chrome window, no editor and no live reload, and
  stopping the studio changes nothing.
- **Pixels**: the size is real pixels, like Chrome pinned to scale 1 — on a
  150% laptop the window is 1280 physical pixels wide and the deck is scaled
  to fit it.
- **Covered by Teams**: on Windows the same no-throttling switches go to
  WebView2. Check it in a real call before relying on it on macOS or Linux.

**720p or 1080p?** 720p is the default and the smoothest: it is the deck's
own canvas, drawn one to one, and most people watch you in a tile that is
smaller than that anyway. Choose 1080p when people will watch on a big
screen in a meeting room, or when the deck has small print (dense tables,
code). The encoder then has 2.25× the pixels to send.

**If a presenting window is already open**, launching again opens a new
window in the same browser process, and that process keeps the flags it
started with. Close every presenting window before changing browser, size
or full screen.

### By hand, on any machine

When the repo isn't on the machine you present from, open the deck's
`index.html` (or its package, see `tools/package-deck.js`) with the same
flags. Add `?present` at the end of the URL.

**Windows, Chrome**

```bat
"C:\Program Files\Google\Chrome\Application\chrome.exe" --app="file:///C:/path/to/deck/index.html?present" --user-data-dir="%TEMP%\umage-present-chrome" --no-first-run --disable-extensions --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --force-device-scale-factor=1 --window-size=1294,757
```

**Windows, Edge.** The same flags; only the program changes:
`"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"`.

**macOS, Chrome.** `open -na` starts a separate instance, so it gets its own
flags:

```bash
open -na "Google Chrome" --args --app="file:///Users/you/path/to/deck/index.html?present" \
  --user-data-dir="$TMPDIR/umage-present-chrome" --no-first-run --disable-extensions \
  --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --window-size=1280,748
```

**macOS, Edge.** The same, with `open -na "Microsoft Edge"`.

**Linux.** `google-chrome` (or `microsoft-edge`) with the macOS flags.

## The title bar

An app window keeps a title bar with the page title and minimise, maximise
and close buttons, and sharing the window shares the bar too. What was
tried (Oct 2026, Windows 11, Chrome and Edge):

| Approach | Result |
|---|---|
| Remove the Windows caption style from the window (the AutoHotkey `WinSet Style` trick) | **No effect.** Chromium draws its own title bar inside the window. |
| Clip the window to its content with a window region | Title and buttons disappear, but the capture **keeps a dark 30px band** where the bar was. |
| Full screen, then shrink the window | Chrome refuses to resize while full screen. |
| **Full screen** (`--fullscreen`, or **F11** in the window) | **Clean.** No frame at all, and it shares as a window like any other. |

So:

- **You have a second screen:** use *Full screen*. The deck fills the
  second screen with no frame. Share that window (or that screen), and keep
  Teams, your notes and the speaker view (**S**) on the laptop. If it opens
  on the wrong screen, press **F11** to leave full screen, drag the window
  across, and press **F11** again.
- **One screen:** keep the window. The bar is a thin, dark, honest strip,
  and most viewers will not notice it. Full screen on a single screen
  works, but it covers Teams for as long as you present.
- **Full screen shares at the monitor's resolution.** On a 4K monitor that
  is a big capture, so set that monitor to 1920×1080 for the talk if
  frames drop.
- **Esc does not leave full screen.** It opens Reveal's slide overview, as
  it always does. Use F11.

## Per meeting app

### Microsoft Teams (desktop)

- **Share → Window → the deck's window.** Do not share *Screen*: it is
  bigger, and it shows every notification that pops up.
- **Optimize**: hover over the top centre of the screen → presenter toolbar
  → **Optimize**. It switches Teams to a high-frame-rate mode, up to
  30 fps. It sometimes resets when you stop and start sharing, so check it
  every time you share.
- **Include sound** is off unless the deck plays audio.
- **Presenter modes** (*Standout*, *Side-by-side*) put your camera over or
  beside the deck. Standout cuts into a corner of the slide, so check that
  the corner is empty on the slides that matter.
- **Minimising the shared window stops the share** in Teams. Put other
  windows on top of it instead; the presenting window keeps painting.

### Zoom

- **Share → the deck's window**, and tick **Optimize for video clip** at
  the bottom of the dialog. Without it Zoom sends a low frame rate.
- **Advanced → Portion of Screen** shares a frame you drag over the
  screen. Fit it to the deck and the title bar is gone too, but keep the
  window still for the whole talk.

### Google Meet, or Teams in the browser

- Presenting from **the same Chrome** as the meeting lets you share **a
  tab**: open the deck as a normal tab (with `?present`) and pick it under
  *Present → A tab*. A tab has no frame at all, so this is the cleanest
  capture there is, with no title bar. The trade-off is that the deck then
  runs in the same browser process as the meeting, so the clean profile and
  the anti-throttling flags do not apply. Do a test run with a colleague.

## Before the call

- [ ] Plugged in, battery saver off, and Windows *Do not disturb* on.
- [ ] Heavy apps closed: builds, video exports, Docker, a hundred Chrome
      tabs.
- [ ] The deck opened once with the network on, so its fonts are cached.
      If the venue's network is doubtful, present from the package instead
      (`npx decks package <deck>`), which needs no network at all.
- [ ] Presenting window open: settings → *Present online* → **Launch
      presentation** (*Full screen* mode on a second screen).
- [ ] **S** for the speaker view, placed on your own screen.
- [ ] A test share with a colleague: Optimize on, the animations smooth on
      their end, the slide text readable in their tile.
- [ ] Your camera framed, if you use Standout.

## When something goes wrong

| Symptom | Likely cause | Do this |
|---|---|---|
| The share is frozen; it moves when you click the deck | The window was throttled, or a presenting window was already open with other flags | Close every presenting window and launch again from *Present online* |
| Choppy animation, still images fine | Optimize is off | Teams toolbar → **Optimize**; Zoom → *Optimize for video clip* |
| Slides blurry for viewers | Optimize trades resolution for frame rate, or the window is small | Use **1080p**, or turn Optimize off for a slide-only stretch |
| The window is far bigger than 1280×720 | A presenting window was already open (the old flags win), or you are on macOS (Retina) | Close it and launch again; on a Mac that is expected |
| **E** or **C** does nothing | That's on purpose: `?present` turns the editor off | Edit in the studio, not in the presenting window |
| Text in the wrong typeface | Fonts did not load (offline) | Present from the package |
| The share is black | The app cannot capture hardware-accelerated windows on this machine | Share the screen instead, or update the graphics driver |
