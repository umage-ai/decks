# The deck review tools — for whoever changes them

This page is for **changing the review tools and the studio**, not for
using them. Using them — the keys, Redline's notes, the settings sheet — is
in `shared/docs/DECKS.md` under *Reviewing a deck*. Written for an agent: facts first,
and every trap listed here cost real time once.

Two modes of work, kept apart on purpose:

| You are… | Run | Read |
|---|---|---|
| **editing a presentation** (copy, slides, notes) | `node bin/decks.js studio <deck> --open` | `shared/docs/DECKS.md`, `shared/docs/slides/` |
| **changing the tools / studio** | `node bin/decks.js studio --dev` | this page, then `npm test --` |

The `editor-dev` skill (`.claude/skills/editor-dev/`) is the second row as a
checklist.

## The pieces

| File | What it is |
|---|---|
| `shared/scripts.js` | The deck runtime. Holds the **review hook** (`initReviewHook`): captures `window.umageReview.srcEls` (every element under `.slides` as parsed) and binds E / C / K / D / A / comma through `Reveal.addKeyBinding`, handing each to Redline through `window.redlineExtensions` (nothing happens without the overlay). Live reload (`/_live`). `umageSchedule()`, which the settings sheet's running order reuses. Zoom and kiosk hold still while `html.umage-reviewing` is set. |
| `shared/redline.ext.js` | The Redline overlay extension (API v2), the entry point: slide button (G) and fold / draft flag buttons, per-slide note keys (`setPageKey`), the deck laid out beside the notes panel or the sheet, deck switcher (D), preview (F), the **+ Slide** and **Settings** buttons, the panel's **Deck** section (studio jobs, the old REVIEW.md count), `apply()` (read the deck, transform, write through `/_studio/fs`, leave the after-reload intent), and `--dev` error forwarding. Plain ES module, no build. |
| `shared/redline/source.js` | The deck's source: tokenizer, `align()` (elements as parsed ↔ start tags), `hiddenSlides()`, `draftMark()`, speaker-notes text ↔ markup, and `makeEdits()` — every markup transform Settings and + Slide make (`htmlAttr`, `slideAttr`, `brand`, `timer`, `moveSlide`, `insertSlide`, …). Text in, text out; throws on surprise. |
| `shared/redline/settings.js` | The settings sheet (comma): rows, the running order, rehearsal, present-online choices. |
| `shared/redline/add.js` | + Slide (+): the library modal, where the slide goes, draft marks, the standing Redline note. |
| `tools/studio.js` | Local server: static files, `/_live` SSE, `/_studio/hello`, `/_studio/decks`, `/_studio/fs/{stat,ls,read,write,mkdir,rm}`, `/_studio/run` (pdf, pdf-notes, package, package-zip, shots, present; `test` in `--dev`), `/_studio/log` (`--dev`); Redline's `/__redline/*` and its injection. |
| `bin/decks.js` | The CLI: `init` / `update` (the vendored runtime and its manifest, the skills, Redline's init, the agent section), `new`, and the tool commands. |
| `tools/lib/project.js` | The project every tool works on: `DECKS_ROOT`, the nearest `decks.json`, the nearest `shared/scripts.js`, the tool's own repo; and what `decks.json` says. |
| `tools/lib/redline.js` | The link to Redline: `REDLINE_DIR` (a built checkout) else the `@umage.ai/redline` dependency, its middleware (`root` = the project, `launcher: false`, the extension), decides which pages get the overlay (`wantsOverlay`), and the `onSourceWrite` hook that clears `data-draft` marks after a direct edit. |
| `test/test.js` | The tests. A scratch project made by `decks init` + the studio with Redline + headless Chrome. |
| `tools/lib/chrome.js`, `tools/lib/static.js` | CDP plumbing and a throwaway static server, shared with the export tools. |

**Never in a deck's handover.** `package-deck.js` copies only the shared
files a deck names; neither `redline.ext.js` nor `shared/redline/` is one.
Redline itself is only ever added by the studio.

## Redline — the overlay, and how our tools ride on it

Under the studio, a deck gets [Redline](https://github.com/umage-ai/redline)
(comment / text / sketch, built as a product for any web app) with our deck
tools as its extension. It replaced the deck system's own in-deck editor step by
step and then entirely: comment, text and sketch first, then (Oct 2026) +
Slide and Settings, and `shared/editor.js` was removed. There is **no
fallback**: a deck opened from disk, through another server, or a studio
without a Redline checkout has no review tools (the studio says so in its
first lines). Using it: `shared/docs/DECKS.md`, *Reviewing a deck with Redline*.

**How it is wired.**

- **A dependency, or a checkout**: the studio `import()`s Redline's
  `dist/server.js` and calls `redlineMiddleware` — from `REDLINE_DIR` when
  set (a built checkout, for working on Redline itself), else from the
  `@umage.ai/redline` dependency. It must be new enough to export
  `decodeEntities`; otherwise the studio says why.
- **Middleware order** in `handle()`: Host check → `/__redline/*` to
  `redline.api` → `/_live`, `/_studio/*` → static files, through
  `redline.inject` only when `wantsOverlay()` says so: a GET for an `.html`,
  not `?print-pdf` / `?present`, not headless Chrome (our tools screenshot
  and print through a running studio) unless the URL has `?redline` (the
  tests), and only for the page kinds below.
- **Page kinds** (`pageKind()` in `tools/lib/redline.js`, from the file's
  text): `deck` (loads `shared/scripts.js`), `report` (links a
  `*report*.css`), `page` (any other document with `<html>` and `<body>`),
  `fragment` (neither: partials) and `off` (`<meta name="decks-redline"
  content="off">`, which wins over everything). `deck`, `report` and `page`
  get the overlay; a report or page only outside generated folders
  (`screenshots/`, `.shots/`, `package/`, `.redline/`, `.decks/`,
  `node_modules/`). `/_studio/decks` and the front page carry the kind, and
  the switcher tags what is not a deck.
- **A deck opens Redline itself** (the hook in `scripts.js`, no launcher).
  **A report or page cannot**, so `servePage()` serves it with `PAGE_BOOT`
  before its last `</body>` — in the response, never the file — which sets
  `window.redlineConfig.launcher = true` (Redline's per-page override of the
  studio's `launcher: false`) and binds E / C / K to Redline's text /
  comment / sketch. Its key handler reads `composedPath()[0]`, because a
  key typed in Redline's own textarea reaches `window` retargeted to
  `<redline-root>` and would otherwise switch modes mid-comment. It also
  carries live reload (`/_live`), which a deck gets from `scripts.js`: a
  save of the page or a stylesheet it links reloads it.
- **The extension is loaded on every page** — Redline's `extensions` are
  one list for the whole server, not per page. `redline.ext.js` returns at
  once without `window.Reveal`, so on a report Redline is alone; anything
  added to the extension must keep that early return ahead of it, and its
  modules must stay free of top-level work that assumes a deck.
- **Keys** stay in `scripts.js`'s hook: E / C / K set Redline's mode; D, A
  and comma open it and set `window.umageRedlinePending`, which the
  extension picks up (`umageRedlineDeck.pending()`), also when it boots
  later. While Redline is open its own key handler goes first (C, T, S, K,
  N, Esc and the extension's G, D, F, A, comma).
- **Our UI lives in Redline's shadow root** (`.rl`): modals (`.umx-modal`)
  and the settings sheet (`.umx-sheet`), styled with Redline's variables
  (`--bg`, `--fg`, `--ink`, `--line`…), shielded from the deck's CSS and
  keys. While the sheet is open the layer carries `.umx-sheet-on`, which
  sets `--panel-w` so Redline's bar and toasts centre left of it, and the
  deck is laid out beside it — as for Redline's own notes panel, which the
  sheet closes.
- **Writes** (Settings, + Slide) are `apply(fn, what, after)`: read the
  deck through `/_studio/fs/read`, run the `makeEdits` transform, write it
  back. The studio's live reload then reloads the page (a 2.5s timer
  reloads if it does not). `after` — the slide to land on, whether the sheet
  reopens, the toast — waits in `sessionStorage['umage-redline-after']`,
  keyed by the page's path; Redline reopens itself from its own session
  state.
- **Notes** are Redline's default markdown store in `.redline/` (gitignored),
  grouped per slide: the studio passes `pageKey: 'path'` (one file per deck
  if the extension is missing) and the extension's `setPageKey` adds the
  slide — its `id`, else `slide-<n>` in people's numbering — so a slide with
  an id keeps its notes when it moves; one keyed by number stays with the
  number. + Slide posts its standing note through `POST /__redline/notes`
  (header `x-redline: 1`) **before** writing the deck, keyed to where the
  slide will be, and deletes it if the write fails. `apply-review` also
  still reads any old `REVIEW.md`.
- **Direct edits** are Redline's own `directEdit: true` (the static-HTML
  writer finds `index.html` from the URL, keeps the deck's entity spelling,
  picks among same-text elements by position). Our only addition is the
  `onSourceWrite` hook clearing `data-draft` marks — a second write right
  behind Redline's, which the studio's 100ms live-reload debounce folds into
  one reload.

**What Redline does not cover** (wanted there, not forked here):

- Editing a text that also appears on another slide: Redline's `nthOf`
  counts same-text elements by `innerText`, which is empty for Reveal's
  hidden slides, so it never sends `nth` and the writer refuses. Wanted in
  Redline: compare `textContent` in `nthOf` (`src/client/index.ts`).
- Moving a note to another page key. Notes keyed `#slide-N` therefore do not
  shift when a slide is added, skipped or made a backup before them (the
  classic editor shifted its REVIEW.md anchors). Give a slide an `id` to pin
  its notes; wanted in Redline: `page` in `NotePatch`.

## The invariants — break one and writes land in the wrong place

1. **Alignment is one to one.** `srcEls[i]` is the i-th start tag inside
   `div.slides` in the file. Settings and + Slide find a slide's bytes
   through `align(src)`. `test/test.js` checks it on every deck in
   the repo (`miss === 0 && wrong === 0`). Capture happens in `scripts.js`
   **before** any runtime clones or rewrites a node; move that capture later
   and clones become "source".
2. **Hidden slides are not in the DOM.** Reveal deletes
   `data-visibility="hidden"` sections before `scripts.js` runs, so `align()`
   steps over them in the source. Any new code that walks sections in the file
   must do the same (`hiddenSlides`).
3. **Never write from the DOM.** Every write reads the file, transforms the
   text, writes it back — so an agent's edit in the meantime is kept, and a
   transform that cannot find what it expects throws instead of guessing.
4. **A deck that only presents never loads the tools.** No review markup in
   decks; `scripts.js` holds only the hook. The extension is loaded by
   Redline, which only the studio adds.

## Adding things

- **A deck-level or per-slide knob.** Add the source transform to
  `makeEdits` in `shared/redline/source.js` (file text in, new text out,
  throws on surprise), a row to `render()` in `shared/redline/settings.js`
  (`row(name, markup, info, control)` — the `info` hides behind the (i);
  spans with `umx-warn` / `umx-keep` stay visible), and a case in the
  sheet's click/change handler that calls `apply(fn, what, { sheet:
  'settings' })`. Then the line in the Settings list in `shared/docs/DECKS.md`. If the
  knob is read by `scripts.js`, the runtime change comes first. **A row
  reads the markup's value, never the live config** (`UMAGE_DECK_*`).
- **A studio job.** Add it to `TASKS` in `studio.js` (`extra` may be a
  function of the request body — validate anything you pass on), a label in
  `JOB_LABEL` in `redline.ext.js`, and a button that calls `job.run(task,
  extra)`.
- **Anything at all:** a test group in `test/test.js`, and a line in
  *Lessons* below if it bit you.

## The dev loop

```bash
node bin/decks.js studio --dev            # in the background; read its output
npm test -- --quick     # ~100s: every flow, on a scratch repo
npm test --             # + alignment sweep over every deck
npm test -- --only add,skip --keep   # one group, keep the scratch repo
npm test -- --pdf       # + the PDF export button
node bin/decks.js check                   # the repo's static checks still pass
```

`--dev` on the studio:

- logs every write, `rm`, run, live-reload event and Redline note with a
  timestamp;
- forwards the page's uncaught errors, rejected promises and every red toast
  to the terminal as `[browser error] …` — an agent running the studio in
  the background has no devtools, and this is how it sees the page fail;
- adds an *Editor development* row to the settings sheet that runs the
  quick suite.

Saving `redline.ext.js` or anything in `shared/redline/` does not reload an
open deck (Redline imports them, no `script[src]` names them): reload it.

**Tests run on a scratch repo** (`shared/`, `tools/`, two decks built from
`shared/template.html` — one two folders down, so path rewriting is real),
with a fresh studio and Redline (`REDLINE_DIR` set to the checkout
`findRedline()` finds) on a random port. Nothing in the working tree is
written. Every group starts from a pristine fixture, no `.redline/` and
fresh storage. What a test asserts is what a person would see: bytes in the
file, notes Redline holds (`GET /__redline/notes`), the slide the deck
lands on.

Writing a group: `open(c, h, key)` lands on slide `h` (with `?redline`, so
headless Chrome gets the overlay) and presses `key`; `sr(c, js)` evaluates
inside Redline's shadow root (`r`); `sheetUp(c)` waits for the sheet;
`press(c, set, val)` / `setInput(c, set, val)` drive it; `reloading(c,
action)` runs something that writes the deck and waits for the **new**
page; `check(cond, what, detail)` never throws.

## Decisions, and why

Made while building it (Sep–Oct 2026). Reopen one only with the reason in hand.

- **Edits are mostly made by an AI; the review tools are how a person steers it.**
  Hence C (notes for an agent) is as central as E, notes are plain
  Markdown both sides read and write, and anything that inserts content an
  agent must replace is marked (`data-draft`) rather than trusted.
- **The review tools ride on the deck, added by the studio** — not a
  separate app, and not in the file. A deck that is only presented never
  loads them; no deck carries review markup; never in a package.
- **Studio only, no fallback** (Oct 2026). The classic editor also worked
  opened from disk, through a File System Access grant on the repo root.
  With Redline doing comment, text and sketch, keeping a second editor
  alive for that case meant two of everything; the studio is one command
  and needs no permission prompt, so the disk path went with the editor.
- **The studio is local-only, and there is no hosting.** It binds 127.0.0.1,
  checks Host, Origin and Sec-Fetch-Site, never serves `.git/`. The old
  password-gated hosting server (`hosting/`) was removed in Oct 2026: it was
  never actually deployed, decks are presented from their own `index.html`,
  and clients get the PDF or the package.
- **The switcher's hide list is a checked-in JSON array**
  (`switcher-ignore.json`), so hiding a page is shared with the team.
- **The settings sheet is ours, not Redline's, and doubles as the reference** for
  every knob a deck or slide has. Explanations sit behind an (i): written out
  in full they were too much to scan. Warnings and live values stay visible.
- **"Presentation timer", not "workshop timer"**: `data-presentation-start`
  on `<body>`; the legacy `data-workshop-start` is still read. Blocks are
  planned in minutes (`data-duration`); a fixed `data-end` re-anchors the
  clock.
- **Skipping is Reveal's `data-visibility="hidden"`**, not deletion; notes
  wait with the slide; the cover and outro cannot be skipped.
- **Draft copy is a note, not a failure** in `check.js` — failing would block
  every commit of work in progress and teach people to bypass the hook.
- **Speaker notes are Reveal's own** (`<aside class="notes">`, S for the
  speaker view). The printable speaker's copy is `export-pdf.js --notes`,
  restyled as paper whatever the deck's surface.
- **Rehearsal times live in the browser's localStorage** (last five per
  deck): a convenience for the presenter, not a record anyone else needs.
- **Screenshots live beside the slides** in a gitignored `screenshots/` with
  a gallery page, numbered as people number slides.
- **Sketches are notes, and their drawing is a file** (Oct 2026). A sketch
  is a whole-slide note with `"sketch":"review/<id>.svg"` in its anchor and
  an `![sketch](…)` line the serializer writes from that key (the parser
  drops the line, so a rewrite never doubles it). SVG, not PNG: it is a few
  hundred bytes, diffs, opens anywhere, and stays sharp — and it is drawn in
  Reveal's slide coordinates, so the same file lines up in the editor, in a
  Markdown preview and composited by `shoot.js`. The agent gets a PNG of
  slide + drawing from `shoot.js` rather than parsing coordinates, because
  "a box here" only means something on top of the slide. Editing a sketch
  is not supported: delete and redraw is quicker than a vector editor.
- **A sketch is deliberately small.** One ink (pink, dark halo) so it reads
  on both surfaces and is never mistaken for content; four tools (box,
  arrow, pen, label); a click with no drag is not a shape; one slide at a
  time — leaving the slide with an unsaved drawing discards it, with a
  toast, rather than carrying it somewhere it no longer lines up. An empty
  instruction is allowed and saved as *See the sketch.*
- **The theme is a settings row** (`EDITS.brand`): it writes `data-brand` on
  the html element and the theme `<link>` after `styles.css`, and removes
  both for umage.ai (the default needs no markup). The list is read from
  `shared/themes/` (`loadThemes`), so a new theme folder shows up without
  touching the editor.
- **The format is a settings row** (`data-format` on `<html>`, a `<select>`
  filled from `UMAGE_FORMATS` in scripts.js). In a paged document's page
  view the DOM is exactly as parsed — every section stays a child of
  `.slides` — so alignment, notes and skip work unchanged; three things
  know about it: `slidesBox()` returns the current PAGE (the column is the
  whole document), the fold flag reads `scrollHeight` (pages are fixed
  height and clip), and **+** lists only the partials that fit the canvas
  (`page-*` paper, `card-*` social, the rest decks).
- **K for sketch** takes the key from Reveal's vim-style "up" (registered
  bindings win over Reveal's defaults). Nothing here navigates by K.
- **Redline replaced the editor piece by piece, not in one go** (Oct 2026).
  Comment, text and sketch moved first because Redline does them for every
  app and gets better there; deck-only tools moved as an extension
  (`shared/redline.ext.js`); + Slide and the settings sheet followed into
  `shared/redline/`, and `shared/editor.js` was deleted. Linked from a checkout rather than an npm version, so a fix in
  Redline reaches decks on the next build there; pin it later with a
  published version once the extension API settles.
- **Two modes, kept apart**: working on decks (through the studio and
  Redline, `shared/docs/DECKS.md`) and working on the tools (`--dev`, this page, the
  tests). Tests never touch the real repo; they build a scratch copy.

## Lessons

Newest first. Lead with the symptom. The older ones about the classic
editor (REVIEW.md anchors, `ownWrite`, the folder grant) are kept for the
reasoning; that code is gone.

- **Reports got no review tools in the studio.** The overlay went only on
  pages that load `shared/scripts.js`, so a print report (plain HTML on its
  own stylesheet) had no comment, sketch or text edit, though reports are
  reviewed as much as decks. Now every full page gets Redline alone, with a
  launcher and E / C / K (`PAGE_BOOT`); fragments, generated folders and
  `<meta name="decks-redline" content="off">` do not. Test: `reports`.

- **With the settings sheet open, Redline's bar ran underneath it.** The
  bar centres itself in the room left of Redline's own panel through
  `--panel-w`; our sheet is not that panel. `.umx-sheet-on` on the layer
  sets `--panel-w` on `.bar` and `.toast` while the sheet is open. Any
  other right-hand surface we add needs the same.

- **Redline offered no *Apply to file* for any text with a dash in it.**
  Decks spell punctuation as named entities (`&mdash;` ~900 times) and
  Redline then decoded only six. Fixed in Redline (full entity table, the
  file's spelling kept); the studio refuses an older build. Test: `redline`.
- **The draft mark stayed after a Redline edit in some decks.** Mixed line
  endings: Redline counts lines by LF, the cleanup split on CRLF. Split on
  LF only, keep the CR on the line. Test: `redline` (fixture is mixed).
- **A 403 for `/__redline/client.js` in the console on every load.** The
  live-reload reconcile HEADs every same-origin `script[src]`. Fixed in
  Redline (HEAD on GET routes).
- **Every screenshot from `shoot.js` would have carried the overlay** — the
  tools use a running studio. Injection is off for headless Chrome
  (`?redline` overrides, for the tests), `?print-pdf` and `?present`.

- **A new test group passed but never ran.** `groups()` returns an object
  literal, and a second key with the same name silently replaces the first —
  `present` already existed (Reveal's speaker features), so the new one was
  dropped without a word. Grep `async <name>(c)` before naming a group.
- **Launch did nothing from an open deck.** A studio started before a job
  existed answers 400 to it, and only a restart picks up `studio.js`
  (saving it does not reload the server). `/_studio/hello` now lists its
  `tasks`, and the sheet tells you to restart instead of failing.

- **The presenting window kept its title bar whatever Windows was told.**
  Chromium draws an app window's title bar itself, inside the client area:
  stripping `WS_CAPTION` changes nothing, a window region hides the bar but
  window capture still returns a dark 30px band, and a full-screen window
  refuses `SetWindowPos`. Full screen is the only frameless capture. To see
  what a meeting app sees, capture the window from a second Chrome started
  with `--auto-select-desktop-capture-source="<window title>"` and
  `getDisplayMedia` (evaluated with `userGesture: true` over CDP) —
  `PrintWindow` returns grey for a GPU-drawn window.

- **The settings sheet showed "Slide number: On" for every deck.** The
  runtime now configures a `slideNumber` function for the speaker view, so
  `Reveal.getConfig()` no longer says what the markup says. The sheet reads
  `UMAGE_DECK_SLIDE_NUMBER` (captured before the runtime changes it) — the
  same rule as `UMAGE_DECK_THEME` / `_BRAND` / `_FORMAT`: **a setting row
  reads the markup's value, never the live config**, because the runtime
  is allowed to change the live one.
- **Making a slide a backup is a move, not an attribute.** Reveal only
  counts `uncounted` slides right at the end, so *Backup* moves the section
  behind the last slide (`EDITS.moveSlide`, whole lines) and remaps the
  notes: the slide's own to its new `h`, the ones after its old place up by
  one. *Shown* is the reverse, to just before the outro. Test: `backup`.

- **In a paged document, clicking a page below the current one did
  nothing.** Reveal marks every non-current slide `inert`; the page view
  shows them all. `umagePages()` in scripts.js strips it on every
  `slidechanged` — any new view that shows more than one slide must too.

- **A test clicked a note's buttons and nothing happened.** The panel hides
  done notes by default (`.ued-hide-done`), so ticking a note removes its
  card — the next click on that card finds no element. Untick "hide done"
  (and dispatch `change`) before acting on a done note in a test.

- **After A, the deck landed back on the slide you added from.** On Windows
  one save fires *two* change events. `ownWrite` used to be "one event per
  save", so the duplicate reloaded the page through `beforeReload` (no target
  slide) — racing the editor's own reload, which carried the slide. Before
  that it was a 4-second window, which swallowed an agent's edit made right
  after ours. Now `ownWrite` compares the file on disk with the text we wrote
  (exact), and a freshly reloaded page treats the file *as it loaded it* as
  its own (`asLoaded`), because the late duplicate also arrives there.
- **A test passed or failed depending on the group before it.** CDP
  `Page.navigate` to the same URL with a different hash does **not** load a
  new document — the previous group's editor was still open, so pressing E
  toggled it *off*. Navigate through another page first (the test's `open`
  does). Likewise, the old page is also `Reveal.isReady()`: wait for a marker
  to vanish before trusting "ready" after a reload.
- **`withChrome('about:blank', …)` fails with "Page target not found".** Start
  on a real http URL.
- **Bash heredocs on Windows drop backslashes** in patch scripts (`\\/`
  arrived as `\/`, `\d` as `d`). Write patch scripts with the file-writing
  tool and raw strings, never through a heredoc, when they carry regexes.
- **Removing the timer left a blank line in some decks.** Those decks are
  CRLF. Every source transform detects the file's EOL and matches `\r?\n`.
- **The speaker's copy said "Slide 1" on every notes page.** The print layout
  re-parents sections into `.pdf-page`s, after which their index is gone;
  `scripts.js` stamps `data-umage-no` *before* that.
- **"Show again" did not bring a skipped slide's notes back.** `skipped: true`
  could not say *which* hidden slide; it now holds the slide's heading, with a
  single-hidden-slide fallback.
- **Speaker notes did nothing in older decks.** They predate the notes plugin;
  the sheet's *speaker view* button adds the script tag and `RevealNotes`.
- **The preview showed a finished slide.** Every runtime animates on Reveal's
  `slidechanged` on `.reveal`; dispatching it again replays the slide.
- **Draft texts sat unnoticed on a slide.** Library copy is written to look
  plausible. Hence `data-draft` on every text the A panel brings, the outline,
  the toolbar count, the `check.js` note and the standing REVIEW.md note.
- **Slide numbers disagreed between tools.** Everything people see numbers
  slides 1-based with `7.2` for a vertical child — the editor, REVIEW.md, the
  speaker's copy, and (since Oct 2026) `shoot.js --slides` and its file names.
  Reveal's indices are 0-based; convert at the edge, never in the middle.
