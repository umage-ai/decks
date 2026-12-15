# decks — the guide

How a deck is built, checked and handed over with `@umage.ai/decks`. Written
for whoever works on the decks — a person, or an agent. This file lives in
`shared/docs/` and is updated with the runtime (`decks update`); put your
project's own rules in its `CLAUDE.md` / `AGENTS.md`, not here.

## The project

```
your-project/
├── decks.json                # project settings (all optional)
├── shared/                   # the runtime — owned by the tool, refreshed by `decks update`
│   ├── styles.css            # what a deck links: imports theme, engine, project, local CSS
│   ├── engine.css            # every visual rule of the engine
│   ├── scripts.js            # reveals, formats, live reload, …
│   ├── theme.css             # YOURS: which theme is the default
│   ├── project.css           # YOURS: the CSS for slides you build
│   ├── project.js            # YOURS: their runtime, if they need one (see "Your own runtime")
│   ├── local.css, local.js   # YOURS, in a decks repo: additions to a design from another repo
│   ├── themes/default/       # the theme you start with; add your own beside it
│   ├── slides/*.html         # example slides — paste, or + in the studio
│   ├── docs/                 # this guide, the per-partial docs, INSPIRATION.md, TECHNIQUES.md
│   ├── vendor/reveal/        # reveal.js, one version for every deck
│   └── template.html         # what `decks new` starts from
├── .claude/skills/           # new-theme, new-presentation, add-slide, apply-review
└── talks/my-deck/
    ├── index.html            # the deck
    └── screenshots/          # gitignored: decks shoot output + gallery
```

**`shared/` is the tool's.** `shared/.decks-manifest.json` lists the files it
owns; `decks update` replaces those and nothing else — not `theme.css`,
not `project.css` or `project.js`, not a theme or asset folder you added — and reports any
file you edited instead of overwriting it (`--force` overwrites). So: your
themes go in `shared/themes/<name>/`, the CSS for slides you build in
`shared/project.css`, your images in the deck's folder or a folder of your
own, your partials in a folder listed in `decks.json`.

**`decks.json`** — every key optional:

```json
{
  "partials": ["brand/slides"],        // more slide partials, beside shared/slides
  "template": "brand/template.html",   // what `decks new` copies (default shared/template.html)
  "checks":   "tools/checks.js",       // your own checks, run by `decks check`
  "private":  ["acme"],                // names that must never reach shared/slides
  "presenter": "Presented by Example Co · hello@example.com",  // the package README's sign-off
  "publish":  "rsync -a {package}/ host:/var/www/{name}/",  // what `decks publish` runs (see Publishing)
  "ignore":   ["shared/"],             // hidden from the studio's front page and switcher
  "agent":    "codex",                 // the agent toolbar's CLI; false = off (default: claude)
  "mode":     "decks",                 // hybrid (default) | design | decks: see below
  "design":   "https://…/brand.git",   // a decks repo's design (a git URL, { git, ref }, or a list)
  "extend":   false                    // a decks repo may not change its design
}
```

`agent` also takes Redline's full agent options (`command`, `args`,
`commands`, `sessions`, `instructions`…, see `@umage.ai/redline-agent`).
Unless you give `instructions`, sessions started from a deck are told to
read this guide, work the notes with `apply-review`, leave `shared/` alone,
run `decks check --visual`, and not commit.

### Commands

```bash
decks init                 # vendor the runtime, write decks.json, install the skills
decks update [--force]     # bring shared/ up to the installed version, and the design
decks design [contribute]  # a decks repo: its design, its changes to it; send them back
decks new <folder>         # a deck from the project's template
decks studio [deck]        # live reload, Redline review, + Slide, Settings
decks pdf <deck> [--notes] # the hand-over PDF / the speaker's copy
decks package <deck>       # one offline folder for the room, plus its PDF (--zip: and a .zip to upload)
decks shoot <deck>         # screenshots, both surfaces
decks present <deck>       # a clean window for Teams / Zoom / Meet
decks check [--visual]     # everything that fails silently
decks library              # every partial as a browsable deck
decks report <file>        # a print report (HTML) to an A4 PDF; reviewed in the studio like a deck
```

Chrome or Edge must be installed for `pdf`, `package`, `shoot`, `present`
and `check --visual` (set `CHROME=<path>` if it is not found).

### The design from another repo: design, decks and hybrid

A project is one of three kinds, `decks.json` `"mode"`:

| mode | holds | its design |
|---|---|---|
| `hybrid` (the default) | the design and the decks | its own |
| `design` | the design only: themes, partials, template, `project.css`, `brand/BRAND.md`; decks only as showcases | its own |
| `decks` | the decks, and its additions to the design | from git repos named in `"design"` |

So a company keeps one design repo, and each person, team or client
engagement keeps its decks in a repo of its own:

```bash
decks init brand --mode design                                       # the design
decks init talks --mode decks --design https://github.com/acme/brand.git   # a decks repo using it
```

```json
{ "mode": "decks", "design": { "git": "https://github.com/acme/brand.git", "ref": "main" } }
```

- **`design`** is any git URL (GitHub, GitLab, Azure DevOps, your own
  server; https or ssh), with your own git access. `ref` is how the repo
  follows it: a **branch** (the default: the design's default branch)
  takes the latest on every `decks update`; a **tag** (`v3`) stays put
  until you change it: calmer for a client project whose decks must not
  change look halfway through.
- **`decks update`** fetches the design into `.decks/design/` (gitignored)
  and copies its files in, at the paths they have in the design, beside
  the runtime. A deck still opens from disk and packs offline, and shows
  the design it was committed with until the next update.
  `shared/.design-manifest.json` records which files are the design's and
  the commit they came from.
- **More than one design:** `"design"` takes a list. The first gives
  everything; the others give themes and partials only (a client's brand
  beside yours). The same file from two designs is an error.
- **`brand/BRAND.md`** comes with the design: the people, contact details and
  which theme is for what. Read it; slides never invent those.

**Extending the design from a decks repo.** Making a deck works as in a
hybrid repo: what the design does not cover, the repo adds, and it works
at once for everyone who pulls:

- a new slide's CSS goes in **`shared/local.css`** (styles.css imports it
  after `project.css`, which is the design's here), and its runtime in
  **`shared/local.js`** (loaded after the design's `project.js`);
- a new partial goes in one of the design's partial folders, a new theme
  in `shared/themes/<name>/`; an edit to a design file is allowed too.

`decks design` lists these changes; **`decks design contribute`** sends
them back: a branch in the design repo with the files (and `local.css`'s
rules added to its `project.css`, `local.js`'s code to its `project.js`), checked with the design's own checks,
pushed, and a pull request opened on GitHub (other hosts: it prints the
branch). The design's owners decide what goes in. Once it is merged, the
next `decks update` takes the design's copies and `local.css` / `local.js` start over.
Without push access to the design it warns and saves a patch in `.decks/`
for someone who has. `decks check` lists what has not gone back yet.

`"extend": false` locks a decks repo to its design: any change to it then
fails `decks check`.

**Working on the design and the decks at once:** point the design at your
own clone instead of the copy decks keeps, with `DECKS_DESIGN=../brand`
(the first design) or a gitignored `decks.local.json`:
`{ "design": { "https://github.com/acme/brand.git": "../brand" } }`.
`decks update` and the studio then take the design from that folder as
it is, and the studio follows it live: save a theme there, and the decks
here reload.

### reveal.js is vendored, not loaded from a CDN

Every deck loads reveal.js from `shared/vendor/reveal/` — `reveal.css`,
`black.css`, `reveal.js` and `notes.js`, linked with the same `../` depth as
`styles.css` — never from a CDN (plus `zoom.js`, which `scripts.js` loads
itself; see *Zoom*). The version is in
`shared/vendor/reveal/VERSION`, and **every deck runs that one version**.

It changes with the tool: `decks update` brings a new version into
`shared/`, the same as any change to `styles.css`.

**Why.** When the version is written into each deck's CDN URLs, bumping it
means editing every deck, and nobody does. Vendored, a bump is one diff in
`shared/`, and the same verification as any other runtime change —
`decks check --visual` and a PDF of a deck you know. It also means a deck
opened from disk works offline and a package needs no network. **Not
loaded from npm** either: a deck opened from disk, or handed over as a
folder, has no `node_modules` to resolve from.

**The trade**, the same one `styles.css` already makes: an update moves
every deck at once, old ones included. The safety net is the sweep, not
pinning.

The vendored `black.css` is **trimmed**: reveal's own face, Source Sans Pro,
is dropped (in 6.x it is 575 KB of inlined base64 in a 585 KB file, and no
deck uses it — `styles.css` sets every face), and so are the
`sourceMappingURL` comments. `decks check` (`reveal`) fails a deck that
loads reveal from a CDN, a vendored path at the wrong depth, or a
`black.css` that carries fonts again.

Every deck lives in its own kebab-case folder (`acme-pitch/`,
`internal-q3-review/`, `talks/2026-workshop/`). Open its `index.html`
directly, or run `decks studio`.

## Design system

The shared layout lives in `shared/engine.css`, which `shared/styles.css` —
the one stylesheet a deck links — imports; both are the tool's. All
*identity* decisions — colours, type, wordmark — live in the deck's **theme**,
`shared/themes/<name>/theme.css` (see *Themes* below). The project's own
layouts live in **`shared/project.css`**: `decks init` writes it once,
`decks update` never touches it, and `styles.css` imports it right after the
engine's rules, so every deck has it and it wins a tie with them. A colour change goes in the theme; a slide the
examples do not cover gets its classes in `project.css` (and its behaviour,
if any, in `project.js`: see *Your own runtime*). Never inline styles
in a deck's `index.html`, and never edit `styles.css` or `engine.css` in a project: to
change a shared component, override it from `project.css`.

### Tokens (declared by the theme)

Every colour resolves through a token the theme declares twice: once for dark
(bare `:root`) and once for paper (`[data-theme="light"]`). The values below
are the default theme's (`themes/default/theme.css`). Nothing in
`styles.css` names a colour except a few documented exceptions, which is
what makes a deck flippable end to end — and re-brandable.

| Variable | Dark | Paper | Purpose |
|----------|------|-------|---------|
| `--ink` | `#f5f7fb` | `#0f1320` | Primary text |
| `--canvas` | `#0b0d12` | `#f8f9fb` | Slide background |
| `--elevated` | `#151923` | `#ffffff` | Cards — **raised** off the canvas |
| `--surface` | `#10131a` | `#eef0f4` | Panels — **recessed** into it |
| `--brand` | `#7c8cff` | `#4f5bd5` | Accent — headings and large marks only |
| `--brand-text` | `#a9b3ff` | `#3a45b5` | The same accent, retuned for text at 11–13px |
| `--on-brand` | `#0b0d12` | `#ffffff` | Type sitting *on* a `--brand` fill |
| `--body` | `#d5d9e2` | `#353b4a` | Body copy |
| `--muted` / `--subtle` | `#aab1bf` / `#8b93a4` | `#4f5667` / `#687083` | Eyebrows, labels, captions |

Note that `--elevated` and `--surface` **swap sides in lightness** between the
themes: on dark, raised means brighter; on paper, raised means nearer white
and recessed means nearer the page. They are named by role, never by value.

The greys were once raised sharply after an audience could not read
them on a projector, then eased back — near-white on pure black glares and
makes small type bloom. **Hierarchy is carried by size, weight and tracking,
not by fading text toward the background.** If something should recede, make it
smaller or lighter first. `styles.css` has the full reasoning and the contrast
ratios at `:root`.

**Hairlines, fills and brand tints go through two ladders**, not through
literal `rgba()`. `--f02` … `--f50` are neutral structure (borders, dividers,
faint fills) and `--b08` … `--b55` are brand tints (glows, gradient washes,
marked edges). Each rung is mixed from a channel the theme swaps — the rung
names carry their original dark alpha, so `--f12` is what `rgba(255,255,255,
0.12)` used to be and renders identically. **On paper the whole set is retuned
by one number**: `--fga` (the default theme uses 1.4). If paper hairlines
read wrong, move `--fga` and nothing else. Do not add a rung without checking
that an existing one will not do, and do not go back to naming `rgba()` in a
rule — an ad-hoc alpha has nowhere to go when the surface flips.

**Type**: the runtime ships **IBM Plex Mono**, self-hosted as static files
in `shared/fonts/`, for code and mono labels; the theme supplies the text
face (the default sets IBM Plex Sans, weights 300–700, self-hosted in
`themes/default/fonts/`; headings are 600 with tight tracking). Always name
`var(--font-sans)` / `var(--font-mono)`, never a font list. Anything outside
`.reveal` — the theme toast was the case — inherits none of this and must
name the token itself.

**Motion**: every transition uses `cubic-bezier(0.42, 0, 0.9, 0.6)` with a
0.15s delay, so the slide has settled before content fades in.

### The overview grid, and `.show-all`

<kbd>Escape</kbd> opens Reveal's overview — the grid of thumbnails you reach
for when someone asks to go back to "the one with the timings". It used to open
as a page of **empty outlined rectangles**, and the cause is worth knowing
because the same trap is waiting for the next animation anyone adds.

Two things conspired. Every fade-in here is keyed to the *active* slide:
`.auto-reveal` starts at `opacity: 0` and the runtime adds `.visible` to the
current slide's items only, clearing every other slide's as it goes; Reveal
hides fragments it has not stepped to. And more decisively, the custom slide
transitions hide every `.past` and `.future` slide with `opacity: 0 !important;
visibility: hidden !important; transform: translateY(…) !important`. All of
that is right while presenting and wrong the moment more than one slide is on
screen.

**`html.show-all` is the state that means "every slide, in its finished
state".** Print sets it permanently; the overview sets it while the grid is
open. Every finished-state rule in `styles.css` keys on it rather than on
`print-export`, so **a new time-keyed animation needs one override, not one per
situation** — and `print-export` keeps only what is genuinely about paper (the
page box, the per-page corner mark, the per-page surface).

Three things to know if you touch this:

- **The transition rules are guarded with `html:not(.show-all)`, not
  overridden.** Reveal positions each thumbnail with an *inline* transform, and
  an `!important` stylesheet rule beats an inline style — so
  `transform: translateY(30px) !important` collapsed all 32 slides onto one
  spot 3410px off the left edge, leaving Reveal's per-slide background divs
  laid out correctly and empty. It read exactly like a content bug and was a
  positioning one. No override can fix it, because any value we win with is the
  wrong value: the right one is whatever Reveal just computed. The rules have
  to *not apply*.
- **Viewport-pinned chrome is hidden in the grid** — the corner mark, the
  schedule timer, the theme toast. The point of the grid is to find a slide,
  so anything covering a thumbnail is working against it.
- **Any `.auto-reveal` override with more than one class must carry the
  `html:not(.show-all)` guard**, or it beats the generic pin and that content
  stays invisible in both the grid and the PDF. That includes a row fade you
  write in `shared/project.css`.

`decks check --visual` opens the grid and asserts that no slide is
hidden, that every fade-in is painted, and that there are as many distinct
slide positions as there are slides.

### Light and dark

A deck picks its surface once, in its own markup:

```html
<html lang="en" data-theme="dark">     <!-- or "light" -->
```

Three inputs decide what any given slide renders as, highest first:

1. **The session override** — what <kbd>T</kbd> last set. It cycles
   light → dark → deck default, shows a small toast, and lives in
   `sessionStorage` so a live-reload mid-talk does not lose the surface you
   are actually presenting on. It is a hard pin: while set, per-slide marks
   are ignored, because someone pressing <kbd>T</kbd> in a bright room wants
   the whole deck to follow rather than flicker back on the four slides that
   carry an exception. It is registered through `Reveal.addKeyBinding`, so it
   also appears in the <kbd>?</kbd> help overlay.
2. **The slide's own `data-theme`**, on the `<section>` — for the one slide
   that deliberately goes against the grain (a dark diagram in a paper deck).
   This works with no JavaScript at all, which is why it lives in the markup.
3. **The deck default**, read from `<html>` once at load. In print,
   `data-print-theme` on `<html>` replaces it when set — a dark talk handed
   over as a paper PDF (`<html data-theme="dark" data-print-theme="light">`).
   Slides with their own `data-theme` keep it on paper too.

The runtime writes the answer to `<html>`, not to the section: the tokens
would resolve either way, but the slide background, the viewport behind it and
the paper grain all live *outside* the section, so stamping the root is the
only way the surface changes rather than just the type on it.

**A few things deliberately do not theme**, and are the only places in
`styles.css` still allowed to name a colour:

- **Masks.** White in a `mask-image` means "visible", not white; same for
  a gradient's `#000`.
- **Device chrome** (`--device`, `--device-screen`). A phone or a terminal
  is dark in real life and does not turn into paper. Put
  `data-theme="dark"` on the element that depicts it: that makes it a dark
  island (`:root, [data-theme="light"] [data-theme="dark"]` in the theme),
  so the whole dark palette, plain inherited `color` included, applies
  inside it on a paper slide — in every theme, on the deck's surface, a
  slide's and the one T pins. **This is the supported way for a project's
  own mock too**: write `data-theme="dark"` into the partial's markup and
  style the mock with tokens in `project.css`. Do not add its class to a
  theme's dark block: the `themes` check holds every theme to the same
  two-selector island list (a theme that lists more would be dark in some
  places only in that brand), and the attribute already does the job with
  no selector at all.
- **Status colours** (`--ok`, `--warn`, `--bad`, `--info`). Green stays green;
  only its lightness is retuned, because the neons are for black and glare on
  paper.

**Paper can carry a grain** — a theme's `--texture` on the viewport rather
than the slide, so it does not restart at every slide edge. The default
theme has none; a texture over a dark canvas is only noise.

**Print handles both.** The mark cannot inherit `currentColor`
through an external `background-image`, so `--mark` names a flat-filled
file per surface (`themes/default/mark-white.svg` / `mark-ink.svg`). And because Reveal lays
every slide out at once in print, `scripts.js` stamps each `.pdf-page` with its
own slide's answer — so a deck that changes surface mid-way prints that way
instead of taking whatever `<html>` last held.

### Themes: one layout, several identities

A deck has **two independent choices**: its *surface* (light or dark, above)
and its *theme* — the brand it wears. A project has a **default** theme
(`shared/theme.css` picks it; `init` starts you on `themes/default`), and any
number of others, each one more folder under `shared/themes/`: your company,
a product, a client you co-present with. Every theme gets the whole shared
layer — partials, fold budgets, review tools, PDF, packaging, the checks —
and only the identity moves.

```html
<html lang="en" data-theme="light" data-brand="acme">
  …
  <link rel="stylesheet" href="../shared/styles.css">
  <link rel="stylesheet" href="../shared/themes/acme/theme.css">
```

**Pick it in the studio**: Settings (**,**) → *Theme* writes both lines (and
removes both for the default). `?brand=<name>` on the URL previews a theme
without saving — `/slide-library/?brand=acme` shows every partial in it,
which is how a new theme or a new partial gets checked against the other.

**How it is put together.**

- `shared/theme.css` belongs to the project (`decks update` never touches
  it). It `@import`s the default theme and declares its name as
  `--default-theme`; `styles.css` imports `theme.css` first thing, so the
  default is **always** loaded: a deck with no `data-brand`, or a missing
  brand file, is a deck in the default.
- A brand theme is linked **after** `styles.css`, uses **the same three
  blocks with the same selectors** (`:root` for knobs; `:root, <dark islands>`
  for dark; `[data-theme="light"]` for paper) and wins by coming later. Read
  the header of `themes/default/theme.css` before writing one — the selector
  shape is load-bearing. The dark selector list is fixed; something that
  stays dark on paper (a phone mock) takes `data-theme="dark"` on its
  element instead (see *Light and dark*).
- **A theme supplies**: the full palette on both surfaces; `--font-sans`,
  `--font-mono` and `--font-label` (the face uppercase labels are set in —
  the sans, or a mono for a technical voice); and the knobs `styles.css`
  reads in place of literals: `--w-strong` / `--w-heavy` (the 600s and 700s),
  `--h-tracking` / `--h2-tracking`, `--h-scale` (h1–h3 sizes — a wider face
  needs smaller headings; the default is 0.82), `--body-lh`, `--radius-k`
  (scales every corner that is not a circle or pill), `--label-k` (scales
  label tracking), and the wordmark's `--mark` (flat file per surface),
  `--mark-ratio`, `--mark-size` and `--mark-corner`.
- **The wordmark** is a picture, the theme's `--mark` file (the same file
  print uses). See *The mark* below.
- **Fonts.** A theme self-hosts static woff2 in `themes/<name>/fonts/` — it
  works offline in a package and embeds in a PDF as one real font. A face
  from Google Fonts works too, through the deck's `<link>`; `decks package`
  vendors it, and `decks pdf` swaps in a static build where it knows one.
- **The canvas does not theme.** Every theme is 1280×720, so every fold budget
  in this guide holds.

**Adding a theme**: copy `themes/default/`, rename, replace the palette on
both surfaces and the knobs, outline the wordmark to paths in two
flat-filled SVGs, then `decks check` — the `themes`
check fails an incomplete palette, unreadable text, a missing file, a literal
colour outside the palette blocks, and any deck whose `data-brand` and
`<link>` disagree. Then look at `/slide-library/?brand=<name>` on both
surfaces. Component overrides in a theme are a last resort: scope them under
`[data-brand="<name>"]`, and first ask whether the difference should be a knob
in `styles.css` so the next brand gets it too.

### Formats: slides, printed pages, social cards

A deck's third choice, beside surface and theme, is its **format**:
`data-format` on `<html>`. **No attribute means a presentation** — 1280×720,
one slide at a time. For a deck, nothing in the format code runs at all:
every rule is keyed on `html.paged`, which only a paged format sets, and
the runtime returns before doing anything.

A **paged** format turns the same file into a fixed-page document, for
handouts, one-pagers, leave-behinds and LinkedIn carousels — the
Publisher model, **not** a word processor: each `<section>` is one page,
laid out by hand; text never flows from one page to the next. A page that
is too full is cut at its bottom margin exactly like a slide past its fold.
(A flowing report — text that runs from page to page — is a different
kind of document; `decks report` prints one you have written as HTML.)

| `data-format` | Canvas | Prints as | Family |
|---|---|---|---|
| *(none)* | 1280×720 | 1280×720 px | presentation |
| `a4` / `a4-landscape` | 1280×1810 / 1280×905 | 210×297 mm / 297×210 mm | paper |
| `a3` / `a3-landscape` | same as A4 | 297×420 mm / 420×297 mm | paper |
| `letter` / `letter-landscape` | 1280×1656 / 1280×989 | 8.5×11 in | paper |
| `carousel` | 640×800 | 1080×1350 px | social |
| `square` | 640×640 | 1080×1080 px | social |
| `story` | 540×960 | 1080×1920 px | social |

The table is `UMAGE_FORMATS` at the top of `shared/scripts.js` — the one
place; the tools and the studio read it from there.

**Why the widths.** Paper keeps the **1280 width**, so the type scale and
every component in the library render on a page exactly as on a slide — A4
just has 1810px of height where a slide has 720 (the deck's 21px body text
lands at ~10pt). The PDF is then printed at the real paper size by zooming
the body onto an `@page` in mm (`export-pdf.js`). Social cards are read on a
phone at ~390px, so they are drawn on a canvas **half as wide** (640): the
same type is then twice as large against the card. That is also why deck
partials do not fit there and `card-point` exists.

**Three views** (a class on `<html>`):

- **pages** — the default. Every page stacked on a desk, like Word or
  Publisher; scroll through them; **Z** cycles *fit page / page width /
  actual size*; a bar at the bottom shows format, page *n of m* and zoom.
  Finished state (`html.show-all`), no animation. The current page is the
  one under a line 40% down the window, so Redline, its notes and **G**
  follow the scroll. Built on Reveal with `disableLayout`, not on Reveal's
  own scroll view — that one re-parents every section (every
  `.slides > section` rule stops matching) and maps scroll to slide index
  proportionally. The viewport scrolls, not `.reveal`: Reveal resets
  `.reveal`'s scrollTop to 0 once a second.
- **slides** — `?view=slides` (or `data-view="slides"`): Reveal's normal
  one-at-a-time view at the format's size, animations included. What
  `check.js --visual` and `shoot.js` measure, and how a story is presented
  on a phone.
- **print** — `?print-pdf`, as for a deck.

**The folio** — wordmark, optional running title (`data-folio="…"` on
`<html>`) and *n / m* — is appended to every paper page at load
(`.page-folio`), so no deck carries one and the numbers cannot go stale.
`data-folio="off"` on a section leaves it off (covers, back pages); those
pages still count.

**Partials**: `page-article` is the paper example (a heading, a standfirst
and running text in columns) and `card-point` the social one (a number, a
statement, two lines of why). Build the other pages (a cover, stacked
blocks, a back page) and cards (a hook, a call to action) the same way,
with their CSS in `shared/project.css`; `INSPIRATION.md` has ideas, and
[examples/report](https://github.com/umage-ai/decks/tree/main/examples/report) on GitHub is a whole A4 report to learn from. A deck
layout pasted onto a paper page works, but drop its animation attributes.
Browse them at `/slide-library/pages/` and `/slide-library/social/`; the
studio's **+** offers only what fits the format. `?format=a4` on any URL
previews a deck in another format without saving, like `?brand=`.

**What does not apply on a paged document**: the corner mark (the folio
carries it), the overview grid, per-slide surface switching on `<html>` (a
page against the grain paints its own surface), and the cover-first,
outro-last convention — a paged document starts on whatever page it likes. Every `@media (max-width: 768px)`
rule is prefixed `:where(html:not(.paged))` so a page never reflows on a
phone; prefix any new one the same way.

### The mark, the cover and the outro

The theme's mark (`--mark`: `mark-white.svg` on dark, `mark-ink.svg` on
paper) appears in two sizes, both drawn by CSS:

- **Large** on the cover and the closing slide: `.cover-mark` inside a
  `.slide-cover` or `.slide-outro`, `--mark-size` px high. The element is
  empty; the theme draws it, so a theme switch needs no edit.
- **Small** in the top-right corner of every other slide,
  `--mark-size × --mark-corner` high. No markup: `.reveal .slides::after`
  draws it on the 1280×720 canvas, and in print each page draws its own.
  It is hidden on `.slide-cover`, `.slide-outro`, any slide with
  `data-mark="off"`, in the overview grid and on paged formats (the folio
  carries the mark there). `--mark-corner: 0` in a theme hides it
  everywhere.

The mark can also live in the markup, wherever a layout wants it, and
travel between slides with Reveal's auto-animate (the cover's large mark
gliding into the corner, say). How, and the one trap that hides the glide,
is in `docs/slides/TECHNIQUES.md` (*The mark*).

**Cover first and outro last are conventions, not rules.** The template
starts with a cover and ends with an outro, and nothing in the runtime
depends on either. **+ Slide** and skipping still keep the outro last, and
backups go behind it. The mark does not animate; a slide arrives with it.

### Slide content sizing

Reveal.js renders every slide at a **fixed 1280×720** (set in each deck's
`Reveal.initialize({ width: 1280, height: 720 })`). Content that exceeds
the slide height is **silently cut off below the fold** — no scrollbar,
no warning, no build error. The only way to notice overflow is to look
at the rendered slide. This is the single most common authoring bug.

**Vertical budgets at the default styles**:

| Element | Cost per item | Notes |
|---|---|---|
| Eyebrow (`.eyebrow`) | ~30px | Single line. |
| `<h2>` | **~130px** including margin | One line. **Two lines costs ~238px** — measured, not estimated. |
| `<p class="subhead">` | ~30px per line | Wraps at ~600px max-width. Account for 2–3 lines. |
| `.agenda-list` margin-top | 40px | Before the first item. |
| `.agenda-list li` | ~70px if description wraps | At 24px font + 1rem padding. 1-line items cost ~56px. |
| `.offerings-grid` (one row of cards) | ~220px | Number tag + h3 + 3-line description. |
| `.slide-catchphrase` h1 | ~80px per line | Two-line headlines very common. |
| `.slide-catchphrase` `.sub` | ~37px per line | Wraps at 600px. Keep under ~12 words. |

**Hard rules of thumb**:

- `.slide-catchphrase`: keep `sub` under ~12 words / 1 short paragraph.
  Two paragraphs separated by `<br><br>` will overflow.
- `.agenda-list`: max **5 items** if descriptions wrap to 2 lines; max
  **7 items** if every item is a tight one-liner.
- `.offerings-grid`: **3 cards** across; one row only.
- For any `<h2>` + `.subhead` + grid/list combo, reserve ~140px for the
  header block before the grid/list begins.
- **A layout you build has no budget yet.** Measure it with
  `decks check --visual` and write the ceiling into its comment when it
  becomes a partial: rows per column, cards per row, lines per body.
- **A two-line `<h2>` is the most expensive mistake on a slide.** One line
  is ~130px; two is ~238px, so the wrap costs more than a whole row of
  cards. Three of the partials added in Sep 2026 overran the fold for this
  reason alone and were fixed by shortening the heading, not the content.
  An h2 stays on one line up to roughly **22 characters** at 1280px — count
  them, or check the render.
- When in doubt, **split across two slides rather than cram**. Splitting
  is cheap; cutting copy mid-thought is expensive.

**Preview discipline**:

1. After any non-trivial slide edit, look at the rendered slide —
   either in the browser at the dev URL, or with
   `decks shoot <deck> --slides N --theme both`.
2. Confirm in the **non-overview** view at 100% zoom that everything
   above the slide's bottom edge is visible.
3. `curl` and HTML grepping do **not** catch this — overflow is a
   visual bug only. `decks check --visual` catches it
   mechanically by measuring every slide's `offsetHeight` against
   720, on both themes, and is the cheap way to be sure.

If the content genuinely needs more room than 720px provides, the
correct move is to split the slide, not to shrink the font or
override the height in the Reveal init.

## Checking your work

```bash
decks check              # the static checks, about a second
decks check --visual     # also sweeps every slide of every deck, BOTH
                         #   surfaces, for content past the 720px fold
decks shoot <deck> --theme both     # look at it yourself
```

**Put `decks check` in a pre-commit hook** if the project has one: it is
fast and fails only on real problems. The `--visual` sweep is *not* for a
hook: it drives Chrome and takes long enough that it would get bypassed —
which is worse than not having it. Run it before a handover.

**Almost everything that goes wrong in a deck goes wrong quietly.** A slide
that overruns 720px is cut off with no scrollbar and no error. An agenda link
written `#/id` navigates fine live and dies in the PDF. A brand theme that
forgets a colour falls back to the default's and looks almost right. None of
it breaks a build, because there is no build — so `decks check` is the build.

It covers: inline styles, `#/id` links and hardcoded SVG paint in the
partials · names the project lists as `private` in `decks.json` reaching
`shared/` · the theme contract (complete palette on both surfaces, readable
text, files present, deck `data-brand` and `<link>` in step) · the
template's `data-theme` and comment balance · reveal loaded from the
vendored copy at the right depth · formats, backups and speaker notes ·
draft copy left on a slide · the slide library's freshness, once you have
built one · the project's own checks (`decks.json` "checks": a module
exporting `({ root, read, exists, fail, note, tokensIn, deckFolders }) =>
…`) · and, with `--visual`, the fold on both surfaces plus whether the
overview grid actually draws anything.

**Some findings are notes, not failures** — draft copy left on a slide, a
caption grey under AA. A check that failed on work in progress or on a
decision would block every commit through a hook, or teach everyone to
bypass it. Read the notes, act on the ones you mean to.

**When you find a new silent failure, add a check** (your project's own, or
upstream) rather than a comment telling the next person to be careful.

`decks shoot` is the other half. The overflow rule below says to look at the
rendered slide; that is the command for it.

**Every screenshot of a slide goes in `<deck>/screenshots/`** — `decks shoot`,
the studio's *Screenshots* buttons, and any shot you take another way
(Playwright MCP included: give it a filename under that folder rather than
leaving it in `.playwright-mcp/`). The folder is gitignored, sits beside the
slides, and `decks shoot` keeps an `index.html` in it that shows every shot, both
surfaces side by side, each linked to its slide — open it in the studio or
from disk. Files are `09-dark.png`, `09-light.png`: **slides numbered as the
review notes and the speaker's copy number them** (1-based, `7.2` for a
vertical child), so `Slide 9` in a note is `--slides 9`. A whole-deck run in
a theme replaces that theme's old shots, so nothing stale survives.

```bash
decks shoot <deck> --slides 9,12 --theme both   # the slides you touched
decks shoot <deck> --theme both                 # all of it
```

## Writing a new deck

1. `decks new <deck-name>` (or the `new-presentation` skill) — the
   project's template (`decks.json` "template", else `shared/template.html`)
   copied to `<deck-name>/index.html`, paths fixed for its depth.
2. Run `decks studio <deck-name> --open`. Save the file and the
   page reloads on the same slide (stylesheets swap in place). See *Working
   on a deck* below: this is how every deck is worked on, not only new ones.
3. Add slides between the `<!-- SLIDES:START -->` and
   `<!-- SLIDES:END -->` markers. The partials in `shared/slides/` are a
   handful of examples — paste one, or press **+** in the studio — and
   everything else is built for the talk:
   `shared/docs/slides/INSPIRATION.md` describes the kinds of slide worth
   building (and how to write the storyline first),
   `shared/docs/slides/TECHNIQUES.md` the mechanics (links, builds,
   sub-slides, notes), and the worked examples on GitHub
   (https://github.com/umage-ai/decks/tree/main/examples) show them working together.
   The markup goes in the deck and its CSS in `shared/project.css`. By convention the cover stays first and the outro
   last. `decks library` and `/slide-library/` show every partial. Read the
   comment at the top of a partial before pasting it; it carries the
   sizing limits and print traps.
4. Edit copy inline. People, portraits and logos are real ones kept in the
   deck's folder — or, for people every deck uses, in your own partials
   (`decks.json` "partials").
5. If the deck has sections, keep the agenda's `href="#id"` in step with the
   `id` on each section divider. Those links work live **and** become real
   internal links in the exported PDF. Use `#id`, never `#/id` — both navigate
   live, but only the bare form survives printing. See
   `shared/slides/README.md`.

### Working on a deck — through the studio and Redline

**The default way to change a presentation is with the studio running and
the deck open in it**, so the person sees every change land and answers in
the deck rather than in chat. When asked to work on a deck:

1. **Make sure the studio is up.** `curl -s localhost:8000/_studio/hello`
   answering `{"studio":1…,"redline":true}` means it is (check the port it
   printed if 8000 was taken). If not, start `decks studio <deck>
   --open` in the background and give the person the URL. Do not start a
   second one.
2. **Pick up what is waiting.** Open notes for the deck in `.redline/`
   (`.redline/INDEX.md` lists them by page; a deck's pages are its path plus
   the slide, `/talks/my-deck#slide-8` or `/talks/my-deck#agenda`) are the
   brief: work them with the `apply-review` skill before or along with what
   was asked.
3. **Edit the file**; live reload shows it on the person's screen on the same
   slide. Keep to the review tools' conventions, so the deck and the tools
   stay in step:
   - **Notes on a slide with an `id` follow it; notes keyed by number stay
     with the number.** Insert, delete or reorder slides and the notes keyed
     `#slide-N` after that point now sit on a different slide — say so when
     you hand back (or give the slide an `id` first).
   - **Library copy you have not rewritten stays marked `data-draft`** (on the
     text and on the `<section>`), so the bar and `decks check` flag it.
   - **Drop a slide from a talk by skipping it** — `data-visibility="hidden"`
     on the section — not by deleting it, unless asked to delete.
   - Speaker notes are `<aside class="notes">`; block lengths are
     `data-duration` (minutes) on the section; the planned start is
     `data-presentation-start` on `<body>`. The settings sheet reads and writes
     exactly these, so do not invent alternatives.
4. **Look at it**: `decks shoot <deck> --slides N --theme both` for the
   slides you touched (into `screenshots/`), and read the PNGs.
5. **Hand back with the review in mind**: say what changed and which slides,
   and that anything else can be pinned with **C** in the open deck — then
   *"apply the review notes"*.

Small copy fixes a person can make themselves are quickest with **E** in the
deck (Redline's text mode, *Apply to file*); say so when that is what they
are asking for.

**Changing the tool itself** happens in its own repository
(github.com/umage-ai/decks), not in a project's vendored `shared/`: an edit
there is reported and kept by `decks update`, but it is yours to carry.

### Reviewing a deck with Redline (through the studio)

[Redline](https://github.com/umage-ai/redline) is the review overlay: pin
comments, sketches and text changes on any web UI, saved as markdown an
agent can work through. The studio puts it on every deck it serves, with
the deck tools as its extension (`shared/redline.ext.js`,
`shared/redline/`), and the deck keys open it. Redline's bar carries only
**▶** and **Deck** of ours (and a flag while the slide has one); **Deck**
opens a toolbar with the rest, the way the Agent button opens the agent's.
The keys work from either toolbar.

| Key | In Redline |
|---|---|
| **E** (or T) | text: click a text, rewrite it, *Apply to file* writes it into `index.html` |
| **C** | comment: click anything (Alt+click its container, Shift+click the whole slide) |
| **K** (or S) | sketch over the slide: boxes, arrows, pen, labels; Enter saves |
| **+** | **+ Slide**: a layout from the library, after this slide (see below) |
| **,** | **Settings**: everything a deck and this slide can be told (see below) |
| **N** | the notes panel, with a **Deck** section: PDF, speaker's copy, package, zip (the package plus `package.zip` to upload), screenshots, present online |
| **P** | **▶ present**: the presenting window, as Settings → *Present online* last set it (full screen here when the studio cannot open one) |
| **G** | the slide button: click it to jump to a slide. On Redline's bar, only while they apply, `↧ 46px` (past the fold) and `2 drafts` (click: rewrite them) |
| **D** | switch deck (search, open-note counts, *hide*) |
| **F** | preview: full screen, the slide replayed; Esc comes back |
| **Alt+Shift+R** | open or close Redline; Esc steps back out |
| **A** | the **agent toolbar** (below); **Alt+Shift+A** opens it from anywhere |

- **The agent toolbar** (`@umage.ai/redline-agent`, on when installed):
  Claude Code — or the CLI `decks.json` `"agent"` names — runs on the
  studio, in the project root, and the person drives it from the deck:
  *Apply notes* hands it the open notes on every slide of the project
  (⚙ › Notes narrows it to the slide on screen; *Apply all notes in
  this deck*, under More prompts beside it, keeps to this deck), its questions and
  permission prompts show as a card on the toolbar, *CLI* opens its
  terminal, and its status glows on the launcher. This machine only. The
  studio's start lines say whether it is on, and why not.

- **Notes go to `.redline/`** at the repo root (gitignored), one markdown
  file per slide, each note with a screenshot. A slide is keyed by its `id`
  when it has one (`/talks/my-deck#agenda`: its notes follow it wherever it
  moves), else by its number as people count (`/talks/my-deck#slide-8`, which
  is position: give a slide an `id` — settings → anchor — to pin its notes).
  The notes panel lists this slide's notes and the deck lays itself out
  beside it. *Copy prompt for your agent* in
  the panel, or *"apply the review notes"*: the `apply-review` skill works
  them, following Redline's own `redline` skill for the format.
- **Text edits go straight into the deck** when the text is static in
  `index.html` and unique there; otherwise Redline says why and saves a note
  instead (e.g. the same text twice on slides other than this one). Entities
  stay spelled as the deck spells them (`&mdash;`), and
  rewriting library copy clears its `data-draft` mark (and the section's,
  with the last one). The deck then reloads on the same slide, Redline open.
- **Sketches** are Redline notes with the drawing on a screenshot of the
  slide (`.redline/assets/`); `apply-review` looks at it before acting.
- **+ Slide (+).** Pick a partial from `shared/slides/` (searchable by name
  and by the first paragraph of its comment; only the layouts that fit the
  deck's format) and it goes in after the current slide — before the outro,
  if that is where you are, since the outro has to stay last; after a
  backup, as a backup. Its `../shared/` paths are rewritten for the deck's
  depth. **Every text it brings is marked `data-draft`, and so is the
  `<section>` (`data-draft="<partial>"`)**: the partials' example copy is
  written to look plausible, which is exactly what makes it easy to present
  by accident. The bar counts draft texts; rewriting one with E clears its
  mark (and the section's, with the last one); `decks check` lists any deck
  still carrying marks; and the slide arrives with a Redline note — your
  optional "what should this slide say" plus a standing request for the
  real copy — which the `apply-review` skill acts on.
- **Settings (,).** One sheet beside the deck for everything a deck and its
  current slide can be told, each row naming the markup it lives in: the
  **theme** (brand), the **format** (presentation, A4 and the other paper
  sizes, social cards), screen and print surface, title, language, a
  print-preview button (`?print-pdf` in a new tab), *Generate PDF* and
  **Screenshots** (this slide or the whole deck, both surfaces, into
  `screenshots/`), skipped slides (*Show again*), **Present online**
  (browser, size, window or full screen, start slide — kept in this
  browser's localStorage, never in the deck — and **▶ Launch**,
  which runs `decks present`; see *Presenting and handing over*), the
  presentation timer (on/off, planned start, and the **running order** it
  will count), a **rehearsal** recorder, Reveal's arrows / progress bar /
  slide number, **kiosk** (`data-kiosk`, below); and for the slide: **skip**
  it or make it a **backup**, its surface, its **block length**
  (`data-duration`, minutes) or fixed `data-end`, anchor `id` (renaming
  carries agenda links along), reveal rhythm, and its **speaker notes** —
  with a button that turns the speaker view on in decks that predate it. A
  change is written into `index.html` and the deck reloads on the same
  slide, sheet open. Below that, read-only reference: the per-element
  attributes (`.auto-reveal`, `data-count-to`, …), the presenting keys, and what the design system fixes.
  **When a new deck-level or per-element knob lands in `scripts.js`, add it
  to that sheet** (`shared/redline/settings.js`) — it is the one place a
  person looks.
- **How a setting finds its place in the file.** `scripts.js` captures every
  element under `.slides` *as parsed*, before any runtime clones or swaps
  anything. Lined up against the start tags inside `.slides` in
  `index.html`, that list pairs one to one. Every write reads the file,
  changes it, and writes it back, so an agent's edit in the meantime is kept.
- **Redline is a dependency of the tool** (`@umage.ai/redline`); nothing to
  install separately. To work on Redline itself, point `REDLINE_DIR` at a
  built checkout. Opened from disk, or behind any other server, a deck has
  no review tools — only the studio adds them.
- **Never in a PDF, a screenshot or a talk**: the studio does not add
  Redline to `?print-pdf`, `?present`, headless Chrome (`decks shoot`,
  `decks pdf`, `decks check --visual`, `decks report`), the front page or
  galleries, and `decks package` copies none of it.
- **Agents** can also reach the notes as MCP tools:
  `npx @umage.ai/redline mcp` (`list_notes`, `get_note`, `update_note`),
  through the running studio.

#### Reviewing a report, or any other page

Reports are reviewed as much as decks, so the studio puts Redline on
**every full HTML page of the project** it serves — a print report
(`decks report` prints it), a one-off page, a template — not only on decks.
There it is Redline alone: no **Deck** toolbar, + Slide, Settings,
switcher, preview or fold flag, which only mean something on a deck.

- **Opening it**: Redline's launcher button, bottom right (a deck has none:
  its keys open it), or the deck's keys — **E** text, **C** comment,
  **K** sketch — or **Alt+Shift+R**. Once it is open, Redline's own keys
  apply (C, T, S/K, N, Esc).
- **Comments and sketches** go to `.redline/` like a deck's, one file per
  page, keyed by the page's path (`/print-templates/status/2026-12.html`);
  *Apply notes* and the `apply-review` skill work them on that file.
- **Text edits** go straight into the page's own HTML file when the text is
  static there and unique (entities kept as the file spells them), and the
  page reloads with the change; otherwise Redline says why and keeps a note.
- **The lists label it**: the studio's front page and the deck switcher (D)
  tag a page `report` (it links a stylesheet named `*report*.css`) or
  `page`; a fragment (`fragment · no review`) and an opted-out page
  (`review off`) are listed but get no overlay.
- **Not on**: fragments without `<html>` and `<body>` (slide partials,
  components), anything under `screenshots/`, `.shots/`, `package/`,
  `.redline/`, `.decks/` or `node_modules/`, and the same print, present
  and headless cases as a deck.
- **Opting a page out**: `<meta name="decks-redline" content="off">` in its
  `<head>` — for a page with keys of its own, or one nobody should annotate.
  It works on a deck too.

What the studio adds to a report is in the response only (Redline's script
tag and a few lines that open it); the file on disk is never touched except
by an edit you apply.

**Skipping** is Reveal's own `data-visibility="hidden"`: Reveal deletes such
a slide before `scripts.js` runs, so the alignment steps over it in the
source too — and the cover and outro cannot be skipped.

**Backup slides** — the answers you keep for questions — are Reveal's
`data-visibility="uncounted"`, and they live **behind the outro**: out of the
slide count, the progress bar and the speaker view's pacing, but in the
overview, the PDF and reach of **G**. The forward press on the outro still
signs off; one more steps into the backups. Reveal only counts right when
they come last, so the settings sheet's *Backup* moves the slide there (and
*Shown* moves it back in front of the outro); a slide added after a backup
is a backup too; and `decks check` (`backups`) fails a deck with a counted
slide after one.

**Speaker notes** are `<aside class="notes">` inside a section, shown only in
Reveal's speaker view: press **S** while presenting and a second window opens
with the note, the current and next slide, and a clock. Put the deck on the
projector (F for full screen) and keep that window on the laptop. It needs the
notes plugin (`shared/vendor/reveal/notes.js`), which the template loads;
most decks made before it do not, and the settings sheet adds it (the script
tag beside reveal.js and `RevealNotes` in `plugins`).

The speaker view also gets two things no deck has to ask for
(`initSpeakerView` in `scripts.js`): **the slide number**, in the review
numbering over the length of the talk (`9 / 38`, `7.2`, `41 · backup`) and
never shown to the room; and **the pacing clock** — Reveal's speaker view
says how far ahead or behind you are when slides carry `data-timing`, so on
load every block's `data-duration` minutes are shared out evenly over its
slides as `data-timing` seconds. Nothing is written to the file; a slide's own
`data-timing`, or a deck's own `defaultTiming` / `totalTime`, wins.

**Zoom.** **Alt+click** (Ctrl+click on Linux) magnifies a slide 2x around the
pointer — for the dense diagram somebody at the back asks about; Alt+click
again, **Esc** or the next slide comes back out. It is reveal's zoom plugin,
which `scripts.js` loads for every deck (no deck names it, and
`decks package` copies it regardless). Off while Redline is open, where
Alt+click means *this element's container*, and on a paged document's page
view.

**Kiosk.** `data-kiosk="12"` on `<html>` runs the deck by itself for a stand
or a reception screen: Reveal's `autoSlide` every 12 seconds (a slide's own
`data-autoslide="ms"` overrides), looping. A visitor's arrow press moves it
without stopping it, backups are left out of the loop, and Redline being
open holds it still (its
**Preview** runs it). `?kiosk` or `?kiosk=8` on the URL previews it unsaved.

**Rehearsal** times a run-through from slide 1 with Redline out of the way
(Stop is a chip bottom right) and shows every slide's time and every block
against the running order. Runs live in this browser's localStorage, the last
five per deck — a convenience for the presenter, not a record.

### Serving locally: the studio

```bash
decks studio                         # → http://localhost:8000/ — every deck
decks studio talks/my-deck --open     # straight into one deck
```

It serves the project (the front page lists every deck, minus `decks.json`
"ignore" and `switcher-ignore.json`, which the switcher's *hide* writes) and
adds what a plain static server cannot:

- **live reload** — decks listen on `/_live` (`shared/scripts.js`); save
  `index.html` and the page reloads on its slide,
  save a stylesheet and it swaps in place;
- **Redline** (see *Reviewing a deck with Redline*): its overlay on every
  deck, report and page, its API on `/__redline/*`, notes in `.redline/`;
- **file access for the deck tools** (`/_studio/fs`, `/_studio/decks`) —
  Settings, + Slide and the switcher;
- **the Node tools, as buttons** (`/_studio/run`) — PDF, speaker's copy,
  package, screenshots and the presenting window.

`--dev` logs every write, run, reload event and Redline note, and prints
the page's errors in the terminal as `[browser error] …` — useful when an
agent runs the studio in the background and has no devtools.

Local only: it binds 127.0.0.1, answers only to a localhost Host header, and
refuses writes and runs from any other origin. It never serves `.git/`. `--port N` (or `PORT`) picks the port, default 8000 or the
next free one; the Chrome tools use it when it is up and serve the project
themselves when it is not.

`npx serve -l 8000` and opening the file from disk still work for viewing
and presenting — without live reload and without review tools.

### Exporting a deck to PDF (handover)

**Quick guide** — the whole flow, start to finish:

```bash
# 1–2. Export — one command (needs Chrome or Edge; set CHROME=<path> if probing fails)
decks pdf <deck-folder> [out.pdf]
decks pdf talks/quarterly-review
# → writes <deck-folder>/<deck-folder>.pdf and prints the page count

# The speaker's copy: every slide, then a page of its speaker notes
decks pdf talks/quarterly-review --notes
# → <deck-folder>/<deck-folder>-notes.pdf
```

**No server to start first.** If something already serves the project on
`PORT` (default 8000) the exporter uses it; otherwise it serves the project
itself for the length of the run. In the studio, the settings sheet's
*Generate PDF* row (**,**) and the notes panel's *Deck* section run it for
the open deck.

**The speaker's copy (`--notes`)** prints with Reveal's
`showNotes=separate-page`: each slide that has an `<aside class="notes">` is
followed by a page of its notes. Reveal's own version is 18px Helvetica in
the deck's colours — white on black for a dark deck — so `styles.css`
restyles it (`.speaker-notes-pdf`): always paper, the theme's type at 22px, headed
with the slide's number and title (`scripts.js` numbers the slides before
the print layout re-parents them, the same 7 / 7.2 numbering as the review
notes). For a quick one without Node, the settings sheet's *Speaker's copy* opens the
same layout in a tab to Ctrl+P.

3. **Verify visually — this step is not optional.** Print-mode bugs
   (dropped content, clipped bottoms, broken centring) are invisible
   in the HTML and in layout screenshots; only rendered PDF pages
   show them. If `pdftoppm`/ImageMagick aren't available, rasterize
   with a throwaway npm setup:

   ```bash
   npm i pdf-to-img     # in a scratch folder
   # then a 10-line ESM script: for await (const page of pdf(file))
   # → write page N as PNG, and look at the PNGs
   ```

   Check at minimum: the cover, one divider (heading + corner mark),
   the densest content slides (grids, SVG charts, code), and the
   outro. Compare anything suspicious
   against the live deck at the same slide.

4. The PDF is a build artifact: regenerate rather than edit, and only
   commit one when the handover needs it next to the deck.

### Packaging a deck for the room (and for the client)

```bash
decks package <deck-folder>
decks package talks/quarterly-review
# → <deck>/package/  ~8–13 MB, gitignored
```

One folder holding the deck, its assets, the shared layer, reveal.js,
the fonts, the hand-out PDF and a README for whoever receives it.
`--no-pdf` skips the PDF (and the server); `--out <dir>` writes
elsewhere.

`--zip` also writes `<deck>/package.zip` (gitignored, like the folder):
the folder's contents with `index.html` at the zip's root, which is what
a host that takes an uploaded site expects. It is rebuilt with the
folder; packaging without `--zip` removes an old one.

**A PowerPoint fallback**, for a venue that cannot be trusted to run a
browser, is built from the PDF's own pages rather than rebuilt as
native slides — one full-bleed 1920×1080 picture per slide, every
speaker note attached, at the exact 13.333×7.5in 16:9 ratio. It looks
identical to the deck and cannot break; the trade is that nothing on it
is editable text, which is the right trade for a safety net. Build it
with the `pptx` skill from a 2× rasterisation of the PDF, leave it at
`<deck>/<deck>.pptx`, and the packager folds it in — it does not
generate one, but it copies one it finds, so regenerating the package
never silently drops it.

**Why it exists**: a deck may load a face from Google Fonts (reveal.js
and the default theme's fonts are vendored in `shared/`). That is right for authoring and wrong for a
conference — the room's wifi is somebody else's problem, and a deck
that needs a network to render is a deck that can fail on stage.
Nothing in a package resolves a hostname.

Two things it has to do that a copy would not:

- **It follows CSS rather than copying it.** Google's font CSS names
  its files by absolute URL, and reveal's `black.css`, when it still
  came off the CDN, opened with `@import url(./fonts/source-sans-pro/…)`,
  which 404s the moment the file sits anywhere else. The
  deck still renders — in a substitute face — which is the kind of
  failure nobody sees until it is projected. Every `url()` inside a
  vendored stylesheet is fetched too, recursively, and rewritten.
- **It stamps `data-package` on `<html>`.** There is no watch server
  behind a handover folder, so `shared/scripts.js` would otherwise
  retry a live-reload stream that can only 404, once a second, for the
  length of the talk.

It copies only the shared assets the deck's markup actually names, and
only the themes it wears. A project's shared folders tend to hold every
team photo and every client's reference logos, and a package that
shipped all of them would be handing over other people's material.
The README in the package ends with `decks.json` "presenter" (e.g.
`"Presented by Example Co · hello@example.com"`) when you set one.

### Publishing

`decks publish <deck>` packages the deck (as above), then hands the folder
to whatever tool `decks.json` names. decks knows no host:

```json
{ "publish": "rsync -a {package}/ deploy@example.com:/var/www/{name}/" }
{ "publish": { "command": "netlify deploy --dir {package} --prod", "pdf": false } }
{ "publish": { "command": "share publish {package} --state {deck}/share.json --title {title} --category Deck --publish", "pdf": true } }
```

Placeholders: `{package}` (absolute path of the package folder), `{deck}`
(the deck folder), `{name}` (its name), `{title}` (the deck's `<title>`),
`{pdf}` (the PDF's path, empty without one), `{zip}` (the path of
`<deck>/package.zip`: naming it makes the zip). Each is filled into **one
argument**, whatever it holds; the command is split into words (single and
double quotes group them) and run **without a shell**, so a title cannot
become a command. It runs in the project folder, where `decks.json` is, so
`node tools/deploy.js {package}` finds `tools/`. Its output streams through and decks exits with its exit
code. `"pdf": true` adds the PDF to the package (the string form has none);
an argument that is only `{pdf}` is left out when there is no PDF.

```bash
decks publish talks/quarterly-review --dry-run   # print the arguments, run nothing
decks publish talks/quarterly-review -- --draft  # extra arguments, appended
decks publish talks/quarterly-review --skip-package   # reuse the package as it is
decks publish talks/quarterly-review --no-pdf
```

A host that takes an upload rather than a folder gets the zip:

```json
{ "publish": "curl -fsS -F file=@{zip} https://deploy.example.com/api/sites/{name}" }
```

**The package is rebuilt every time**, so nothing a publisher writes may
live inside it. Keep state files (an id, a site name) in the deck folder,
as in `{deck}/share.json` above.
On Windows npm-installed tools (`.cmd` shims such as `npx` or `netlify`) run as they are.

**The test is the one the tool prints**: open the package's
`index.html` with the network off. Belt and braces, from the deck's
own origin:
`performance.getEntriesByType('resource').filter(e => !e.name.startsWith(location.origin))`
should be empty.

**How the PDF works**: the exporter drives installed Chrome over the
DevTools protocol, loads the deck with `?print-pdf`, waits for
Reveal's async print layout to finish, and prints at the slide's
native 1280×720. Plain `chrome --headless --print-to-pdf` does
**not** work — it prints before that layout exists and yields a
single blank page. The exporter also forces a desktop-sized window:
headless Chrome defaults to ~800px, which silently flips the print
layout into the deck's mobile breakpoint.

`?print-pdf` also flips the shared runtime into print mode
(`html.print-export` rules in `styles.css` + guards in `scripts.js`):
every `.auto-reveal` lands visible, curve/SVG choreography renders
its end state, every page but the cover and outro draws its own corner
mark (the theme's flat `--mark` file — CSS masks don't survive printing), slides are re-centred by measured height and
capped at one PDF page each. When adding new JS-driven animation to
the shared layer, give it a print-mode story in both files.

Two Chromium print traps worth knowing before debugging "missing
content": grid/flex/SVG inside absolutely-positioned slides is
silently dropped by `printToPDF` (styles.css flips print slides to
`position: relative` for this), and Reveal's print stylesheet zeroes
slide margin/padding with `!important`, which beats plain inline
styles — runtime overrides must use `setProperty(..., 'important')`.

Two more, found while the themes went in:

- **`printToPDF` rasterizes `filter: blur()` as concentric bands**, not
  as a smooth falloff. It always has; on black at 6% brand nobody
  caught it, and on paper it is plainly visible. Think twice before
  printing anything that relies on a large blur.
- **The print layout inserts a `.pdf-page` between `.slides` and every
  section**, so any `.slides > section` selector silently stops
  matching. That is occasionally useful (a live-only frame can opt out
  of print that way), but if a rule works live and vanishes on paper,
  check for a `>` first.

**File size is images and fonts, never the logo.** The exporter makes two
passes in the print layout, before printing — the deck's HTML and files are
never touched — which took a 38-slide workshop deck from 9.5 MB to 2.7 MB and an
image-free deck from 430 KB to 162 KB, with pages that diff to under 0.5% of
pixels (anti-aliasing) against a full-resolution export:

- **Images** are redrawn at no more than 3× the largest size they are shown
  at (pixel-sharp full-screen on 4K), and photographs go in as JPEG 0.92,
  which Chrome passes through untouched. Chrome otherwise embeds every image
  at source resolution and re-encodes all but `.jpg` losslessly — a 32 KB
  portrait `.webp` became 371 KB. Screenshots, diagrams and anything with
  transparency stay lossless; "photographic" is decided by comparing the PNG
  and JPEG encodes, not guessed.
- **Text** in a face Google serves as a variable font gets a static build
  where the exporter knows one (Fontsource, via jsdelivr): the PDF backend
  can only emit a variable font as Type 3 outlines, one font per page — 37
  of them for 38 pages. Static faces embed as one ordinary subset, shared,
  and stay selectable text. Self-hosted static woff2 (the default theme's
  IBM Plex Sans) needs nothing.

`--full-res` skips both. The printed mark is a vector `background-image`
and costs a few KB for the whole deck; rasterising it would make it bigger
and softer.

`pdfSeparateFragments` is turned **off** in the print block: Reveal
defaults it on, which gives every fragment its own page — the stepped
sequence diagram alone became eleven near-identical pages. A handover
PDF wants the finished diagram, which is the same thing
`html.print-export` already does for `.auto-reveal`.

## The slide-partial library

Every file in `shared/slides/` is a single `<section>` that can be pasted
straight into a deck — or added with **+** in the studio. There are ten:
`cover`, `outro`, `catchphrase`, `section-divider`, `two-column`,
`offerings`, `stat-row`, `quote`, and `page-article` and `card-point` for
the paged formats. They are **examples, not a catalogue**: each shows how a
slide is built here (an eyebrow and a headline that are there on arrival, a
payload that builds, tokens instead of colours, a budget that fits
1280×720). Most slides a talk needs are built new for it, from the closest
example, with their CSS in `shared/project.css`. `decks library` builds
`slide-library/`: a deck holding every partial, one per slide, behind a
linked index. Open `/slide-library/` in the studio to browse.

Do not paste a partial without reading the comment at the top of its file
first. It carries the wrap budgets and print-mode traps that are invisible
until they bite.

### `shared/docs/slides/` — read this before adding a slide

```bash
shared/docs/slides/README.md      # the entry point: the examples, the five rules
shared/docs/slides/<partial>.md   # one per partial: use when / do not use when /
                                  #   use instead / hard limits / guidance / example
shared/docs/slides/INSPIRATION.md # kinds of slide worth building, and what makes each work
shared/docs/slides/TECHNIQUES.md  # what the runtime and Reveal can do: markup and traps
shared/docs/slides/LESSONS.md     # the traps that have actually cost time
shared/docs/slides/ANIMATION.md   # how content is sequenced onto a slide
```

**These are written for an agent, not for a person.** Constraints are stated
as facts rather than advice, every "use instead" is a link, and the entry
page opens with the five rules that override everything else. The intended
path is: `README.md` → an example that fits, or `INSPIRATION.md` and the
closest example's shape → the partial's own comment → write markup.

**The partial is the source of truth, and the docs are generated from it**
(in the tool's repository): everything a doc says about *how* a layout works
is the comment at the top of `shared/slides/<name>.html`, and the example is
that file's markup.

### Your own partials

A project's own layouts — its people with real portraits, its contact
slide, a slide it built once and uses in every deck — go in a folder of its
own, listed in `decks.json`, with their CSS in `shared/project.css`:

```json
{ "partials": ["brand/slides"] }
```

+ Slide offers them beside the tool's; one with the same name as a tool
partial replaces it (that is how a project gets *its* outro and *its*
cover); and `decks library` shows the rest under *This project* — except
`page-*` (a paper page) and `card-*` (a social card), which join the page
and card libraries (`slide-library/pages/`, `/social/`) in their own
format, as the tool's do. A partial's in-deck links that name a deck's
section ids (an agenda's `href="#introduction"`) have no target in the
library: `decks library` and `decks check` note it, and do not fail. Write them
like the tool's: a comment at the top that says what the layout is for and
where it breaks, paths written for a deck one folder down (`../shared/…`,
`../brand/…`) — + Slide rewrites them for deeper decks.

### Your own runtime: project.js

`project.css` styles slides the engine does not have; **`shared/project.js`**
gives them behaviour: a live background on the title slide, a lightbox, a
timer, a marquee. It is the project's like `project.css` — `decks init`
writes it (a comment, nothing else), `decks update` never touches it,
`decks package` ships it, and in a design repo it is part of the design
that `decks update` copies into each decks repo. A decks repo adds its own
in **`shared/local.js`**, loaded after it, which `decks design contribute`
sends back like `local.css`.

No deck names it: `scripts.js` loads `project.js`, then `local.js`, in every
deck — old ones included — after its own runtimes, so the review tools have
already read the slides as written (whatever the script clones or inserts is
never taken for source). A missing file is not an error. Everything goes
through `window.decks`:

| | |
|---|---|
| `decks.ready(fn)` | `fn(Reveal)` once the deck is laid out: Reveal ready, and in print once its PDF layout exists. Registered late, it runs at once. Return a Promise for async work: `decks pdf`, `shoot` and `check --visual` wait for it (up to 10s). |
| `decks.slide(fn)` | `fn(slide, previous)` for the slide on screen: at ready, then on every slide change. Never in print. |
| `decks.overview(fn)` | `fn(open)` when the overview grid (Esc) opens or closes. |
| `decks.print` | `?print-pdf`: every slide at once, in its finished state (`html.print-export`). |
| `decks.showAll()` | `html.show-all` now: print, the overview grid, a paged document's page view. |
| `decks.present`, `decks.receiver` | presenting (`?present`); a speaker-view preview frame. |
| `decks.paged`, `decks.format`, `decks.base` | a paged format and its name (`a4`, `carousel`, `deck`); the URL of `shared/`. |
| `decks.settled` | true once both files ran and every ready Promise resolved: what the tools wait for. |

```js
// shared/project.js — a ticking clock on every .live-clock, frozen on paper
decks.ready(function () {
  var clocks = document.querySelectorAll('.reveal .live-clock');
  var draw = function () { clocks.forEach(function (c) { c.textContent = new Date().toLocaleTimeString(); }); };
  draw();
  if (decks.print) return;            // print shows the finished state: no motion
  setInterval(function () { if (!decks.showAll()) draw(); }, 1000);
});
```

The rules: **print and the grid show every slide finished** — when
`decks.print` or `decks.showAll()` is true, draw the end state and start
nothing that moves (in print, each section is inside a `.pdf-page`: select
`.reveal section`, not `.slides > section`). **Hook in by class**, never by
slide number. **Nothing may need the network** (a package opens offline).
**Hold still while reviewing** (`html.umage-reviewing`), and **skip heavy
work in `decks.receiver`** frames. Its CSS goes in `project.css`, which
since 0.3 comes after the engine's rules (see *Two cascade traps*).

### The library is a ratchet — leave it better than you found it

**Building a layout in a deck is only half the job.** Whatever you learn while
getting a slide right belongs back in a shared place, or the next deck
relearns it:

1. **Compose from existing primitives first.** Eyebrow, grid and card classes
   all compose. Some "new" slides are an example with different copy.
2. **Built something that will come back? Promote it** into your project's
   partials folder, its styles staying in `shared/project.css`. The tool's
   own partials stay few on purpose: a new kind of slide belongs upstream
   in `INSPIRATION.md` before it becomes a partial there.
   **Generalise it** either way: invented example content, never a client's
   wording, numbers or system names. List the names that must never appear
   as `"private"` in `decks.json` and `decks check` enforces it.
3. **Learned something painful about an existing partial?** Write it into
   that partial's comment (yours), or report it upstream (the tool's) — one
   line at the top of the file is worth more than the fix, because the fix
   only helps this deck.
4. **Fix the cause, not the symptom in the deck.** A deck-local override does
   not travel.

### Two cascade traps worth knowing before you write CSS

Reveal's theme ships `.reveal p` and `.reveal a` at specificity **(0,1,1)**,
which beats any bare single-class rule at **(0,1,0)**:

- `margin: … auto` on a `<p>` silently loses its horizontal centring. The text
  still centres *inside* its box, so it looks almost right; the offset is
  exactly half the leftover space.
- `color` on an `<a>` is silently overridden and links render browser-blue.

Scope past it (`.reveal .my-class`).

**Your CSS comes after the engine's.** `styles.css` imports, in order,
`theme.css`, `engine.css` (every rule of the engine), `project.css` and
`local.css`, so a project rule that ties an engine rule on specificity wins
(`.team-card h3` over the engine's `.reveal h3`). Before 0.3 the engine's
rules sat in `styles.css` itself, below its imports, and every tie went to
the engine — a template that links `project.css` a second time after
`styles.css` was the workaround, and can drop that line now. `decks check`
fails a `styles.css` whose imports are out of that order.

## Presenting and handing over

There is no hosted copy: a deck is presented from its own `index.html`,
opened in the browser — or, for a room that cannot be trusted with a
network, from its package (`decks package`, above). What goes to a client is
the PDF, or the package.

**Online (Teams, Zoom, Meet)**: **▶** on Redline's bar (or **P**), set up
once in Settings (**,**) → *Present online*, or
`decks present <deck> [--window | --fullscreen] [--size 1920x1080] [--edge]`.
It opens the deck from disk with `?present` (no review keys, no live
reload). By default (Mode → **Frameless**) that is the frameless viewer: a
borderless window exactly the deck's size, dragged by its top edge, **Q**
closes it. Without the viewer (`decks viewer install`), or with Mode →
**Window**, it is a Chromium app window on its own profile, never throttled
when covered, sized so the content is exactly 1280×720 at scale 1 on
Windows, with a 30px title bar the meeting shares too (`--window`). Share the window and
turn on Teams' **Optimize**. `docs/presenting-online.md` in the tool's repository is the guide —
meeting-app settings, by-hand commands for Edge and macOS, a checklist and
troubleshooting.

`shared/` is copied into every package, so nothing confidential goes there.

## Rules for agents working on decks

- **Work on decks through the studio and Redline** — see *Working on a
  deck*. Studio up, deck open, open notes read (`.redline/`), the review
  conventions kept, screenshots in `<deck>/screenshots/`.
- **Never edit the tool's files in `shared/`.** `decks update` replaces
  them. Your CSS goes in `shared/project.css`, your identity in your theme;
  a general fix to the tool goes upstream.
- **No inline styles in a deck.** Compose from the classes; if something
  does not fit, give it a class in `shared/project.css`, and make it a
  partial if it will come back (see the ratchet above).
- **Build the slide the talk needs.** The partials are examples;
  `shared/docs/slides/INSPIRATION.md` describes the rest, and
  `TECHNIQUES.md` beside it the mechanics. The worked examples
  (https://github.com/umage-ai/decks/tree/main/examples, not installed) are inspiration: their logo position, slide order, agenda and title
  style are one choice each, not the house style.
- **Check both surfaces.** A deck can be either, and a slide can go against
  its deck: name a token, never an `rgba()`; give an SVG geometry and let the
  class supply `currentColor`; and look at both before calling it done —
  `T` flips the deck in place, `decks shoot --theme both` shoots both.
- **Real people, real facts.** Names, roles, portraits and contact details
  come from the project's own instructions (its `CLAUDE.md` or `AGENTS.md`)
  — never invented, never copied from an older deck.
