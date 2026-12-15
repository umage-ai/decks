# Changelog

## 0.3.2 — 2026-12-15

- **Redline on reports, and on any other page of the project.** The studio
  used to put its review overlay only on pages that load
  `shared/scripts.js`, so a print report (`decks report`) or any other
  plain HTML page had no comments, sketches or text edits. Every full HTML
  page (with `<html>` and `<body>`) now gets Redline — alone, without the
  deck tools (+ Slide, Settings, switcher, preview, fold flags stay on
  decks). It opens from Redline's launcher button or with the deck's keys:
  **E** text, **C** comment, **K** sketch. Notes go to `.redline/` keyed by
  the page's path; text edits are written into that page's own file. Not
  on fragments (slide partials), generated folders (`screenshots/`,
  `package/`, …), `?print-pdf`, `?present` or headless Chrome, and a page
  can opt out with `<meta name="decks-redline" content="off">`. The
  studio's front page and the deck switcher label each page `report` or
  `page`. Decks are served exactly as before.

## 0.3.1 — 2026-12-15

- Tests: the offline handover test now waits for `window.decks.settled` before
  it checks that `shared/project.js` / `local.js` ran, as `decks pdf`, `shoot`
  and `check` already do. Those scripts load after Reveal is ready, and the
  test read the page as soon as Reveal was ready, so on a slow machine
  (Linux CI, the first and coldest deck) it raced them and failed. That is
  why 0.3.0 was never published. The runtime is unchanged.
- Tests: the same test no longer counts requests to the blank page Chrome is
  attached through (its `/favicon.ico`, a 404 that lands late on Linux) as
  files the deck failed to load.

## 0.3.0 — 2026-12-15

- **The project's CSS comes after the engine's.** `shared/styles.css` is now
  only imports, in this order: `theme.css`, **`engine.css`** (every rule the
  engine has, moved out of `styles.css` unchanged), `project.css`,
  `local.css`. A project rule that ties an engine rule on specificity now
  wins (`.team-card h3` over `.reveal h3`); before, every tie went to the
  engine, because an `@import` has to come before the file's own rules.
  Decks keep their one `<link>` to `styles.css`, so old decks get the new
  order with no change to their markup, and a deck whose project CSS is
  empty renders exactly as before. A template that links `project.css` a
  second time after `styles.css` (the workaround) can drop that line.
  `decks check` (themes) fails a `styles.css` whose imports are out of
  order. The studio now reloads when `engine.css`, `project.css` or
  `local.css` is saved (they arrive by `@import`, which a stylesheet swap
  does not refetch).
- **`shared/project.js`: the project's own runtime**, the way `project.css`
  is its own CSS — and **`shared/local.js`**, a decks repo's additions, like
  `local.css`. Project-owned (`decks init` writes them, `decks update` writes
  only a missing one), loaded by `scripts.js` in every deck after its own
  runtimes, shipped by `decks package`, part of the design a decks repo
  takes with `decks update`, and `local.js` goes back with
  `decks design contribute` into the design's `project.js`. The API is
  `window.decks`: `ready(fn)` (Reveal ready; in print, after the PDF
  layout; may return a Promise), `slide(fn)`, `overview(fn)`, `print`,
  `showAll()`, `present`, `receiver`, `paged`, `format`, `base`, `settled`.
  `decks pdf`, `shoot` and `check --visual` wait for `decks.settled`.
  DECKS.md, "Your own runtime: project.js".
- `decks library`: a project's own `page-*` and `card-*` partials join the
  page and card libraries in their own format, instead of overflowing a
  16:9 slide. A partial's link to a section id the library does not have (an
  agenda's `#introduction`) is a note from `decks library` and `decks check`,
  not a failure.
- Themes: a device mock that must stay dark on paper takes
  `data-theme="dark"` on its element — a dark island in every theme, no
  selector needed. Documented (DECKS.md, the default theme's header, the
  new-theme skill), and the `themes` check's message for a changed island
  list says so.
- `decks package --zip`: also `<deck>/package.zip`, the package with
  `index.html` at the zip's root, ready to upload. Made with Node's own
  zlib, no dependency.
- `decks publish`: `{zip}` in the command hands it that zip, and makes it.
- `package.zip` is gitignored: `decks init` adds it, and `decks update` adds it
  where `package/` is already ignored. The studio does not reload on it.
- The studio: **Zip** beside Package, in the notes panel's Deck section and
  in Settings, makes the package and `package.zip`.
- Tests: a deck from each mode (hybrid, design, decks) is published, its zip
  unpacked somewhere else and opened from disk with the network off: every
  file loads, the theme and the project's own CSS apply.

## 0.2.0 — 2026-12-15

- **The design in one repo, the decks in others.** `decks.json` `"mode"`:
  `hybrid` (the default: as before), `design` (themes, partials, template,
  `brand/BRAND.md`) or `decks` (presentations, with the design from one or
  more git repos in `"design"`, on a branch or pinned to a tag).
  `decks init --mode …`, `decks update` copies the design in beside the
  runtime, `decks design` shows it, and `decks design contribute` sends a
  decks repo's additions back as a branch and pull request (a patch
  without push access). `DECKS_DESIGN` / `decks.local.json` point at a
  local clone, which the studio follows live. `"extend": false` locks a
  repo to its design.
- `shared/local.css`, imported after `project.css`: a decks repo's
  additions to its design. Empty, and unused, elsewhere.
- `decks publish <deck>`: packages the deck, then runs the command in `decks.json`
  "publish" (placeholders `{package}` `{deck}` `{name}` `{title}` `{pdf}`, each one
  argument, no shell). decks knows no host. `--dry-run`, `--skip-package`,
  `--no-pdf`, and extra arguments after `--`. Commands run through `cross-spawn`, so
  npm-installed tools (`.cmd` shims) work on Windows with every argument still escaped.
  The command runs in the project folder, where `decks.json` is.
- `decks package` ships `shared/project.css` (it never did, so a packaged
  deck lost its project slides' CSS) and `shared/local.css`.

## 0.1.1 — 2026-12-14

- Released from GitHub Actions through npm Trusted Publishing, with
  provenance: a `v<version>` tag on main runs the checks and tests, then
  publishes (`.github/workflows/publish.yml`).
- The lockfile names the published viewer packages, so `npm ci` works on a
  clone.
- The test suite runs on Linux (zoom there is Ctrl+click).

## 0.1.0 — 2026-12-14

The deck system umage.ai has used for its client presentations since 2025,
extracted into a tool anyone can install.

- `decks init` / `decks update`: the runtime vendored into `shared/`, with a
  manifest so an update replaces exactly the tool's files and keeps yours.
- `decks new`, `studio`, `pdf`, `package`, `shoot`, `present`, `check`,
  `library`, `report`.
- The studio carries Redline (`@umage.ai/redline`) with the deck tools as its
  extension: + Slide, Settings, deck switcher, preview, fold and draft flags — on a
  **Deck** toolbar of their own (the way the Agent does it), so Redline's bar
  carries only ▶ and Deck. ▶ (P) launches the presenting window.
- Redline 0.11 and its agent toolbar (`@umage.ai/redline-agent` 0.2.3): Alt+Shift+A
  in a deck runs Claude Code (or `decks.json` `"agent"`: another CLI, or
  `false`) on the studio, told how decks work; *Apply notes* for every open
  note (⚙ › Notes: the slide on screen only), *Apply all notes in this deck*
  (More prompts) for this deck's.
  A opens the Agent; + Slide moved to **+** to leave it free.
- ▶ presents frameless by default (the viewer; a browser window without it).
- From the presentations it came out of: wide-right two-col; the studio
  serves byte ranges so a video can seek; the fold sweep measures a dimmed
  rung against its own opacity.
- Ten example partials instead of a 64-slide catalogue: `cover`, `outro`,
  `catchphrase`, `section-divider`, `two-column`, `offerings`, `stat-row`,
  `quote`, `page-article` and `card-point` show how a slide is built here;
  `shared/docs/slides/INSPIRATION.md` describes the rest as ideas to build
  per talk, with their CSS in the project-owned `shared/project.css`. The
  theme's mark sits large on the cover and outro and small in the corner of
  every other slide (`--mark-size`, `--mark-corner`); the logo title card,
  the floating logo, the wordmark pen and the particle sky are gone.
- A neutral default theme (IBM Plex Sans and Plex Mono, slate, one accent);
  themes are folders.
- `decks.json`: extra partial folders, a project template, project checks,
  private names, the package README's sign-off.
- Agent skills: `new-theme` (asks for your website, brand guidelines, old
  presentations, logo and fonts; takes stock in `brand/BRAND.md`, assesses
  the logo — vector, raster, worth tracing or not — and what content
  exists, proposes a brief with the slides this brand needs, then builds a
  theme, a project template and a sample deck), `new-presentation`, `add-slide`, `apply-review`; the guide in
  `shared/docs/DECKS.md` and per-partial docs in `shared/docs/slides/`.
- Frameless presenting (`decks present --frameless`, Settings → Mode): a
  borderless native window exactly the chosen size, from Neutralinojs 6.11 as
  per-platform optional dependencies (`@umage.ai/decks-viewer-<os>-<cpu>`),
  `decks viewer install` as a cache fallback; without it, a Chrome or Edge
  app window, and without those the default browser.
- `TECHNIQUES.md` (the mechanics: the mark moving between slides, links that
  survive into the PDF, sub-slides, builds) and an `INSPIRATION.md` on how
  consultancies build decks and reports. Two worked examples, a corporate
  deck in its own theme and an A4 report, in the repository's `examples/`
  (not in the package; the guides link to them on GitHub).
- `decks check` fails an `href="#id"` with no element of that id, and notes
  `#/…` links that die in the PDF. `decks shoot` shoots backup slides
  (`data-visibility="uncounted"`) too.
- Print keeps each slide's on-screen padding instead of one house padding
  for all (the shared cover printed 48px left of where it shows).
- A built fragment leaves with its slide instead of lingering 200ms over
  the next one.
- **T** pins the surface for every slide, including one with a `data-theme`
  of its own (on Paper it kept its white ink); the deck default gives it back.
- `decks init` gitignores `node_modules/` as well.
