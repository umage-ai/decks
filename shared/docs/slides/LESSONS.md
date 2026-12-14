# Lessons — the traps that have actually cost us time

**Hand-written, not generated. This, `ANIMATION.md` and `INSPIRATION.md` are
the only files in `docs/slides/` you may edit directly, and you are expected
to.** Everything else here is produced by
`node tools/build-slide-docs.js` from the partials themselves.

Read this before writing CSS or adding a layout, including a slide built
new for one talk with its CSS in `shared/project.css`. Every entry below is
something that shipped broken, wasted an afternoon, or reached a client — not
a list of good practices someone imagined. Many name components that have
since left the shared library; the trap is the same in anything you build.

**When you lose time to something new, add an entry.** Newest first inside
each section, one paragraph, and say what the symptom looked like — the
symptom is what the next agent will search for, not the cause. If a check
could have caught it, add the check to `tools/check.js` too; that is the
standing rule in `shared/docs/DECKS.md`, and the colour audit is the worked example.

---

## The fold

Every slide is **1280×720**. Content past the bottom is cut off with **no
scrollbar, no warning and no error** — there is no build, so nothing can fail.
This is the single most common authoring bug in the repo, and it is invisible
in the HTML, invisible to `curl`, and invisible in a diff.

- **A screenshot is missing its last few `.auto-reveal` items, and the slide
  looks like it has lost content.** It has not: `shoot.js` waits **3.6s**
  after changing slide, and a slide with no `data-auto-reveal-start` /
  `-step` runs on the runtime defaults of **800ms lead-in, 800ms step** — so
  a seven-item slide does not finish until 5.6s and the shot catches it at
  item four. Two tells: it is reproducible (a timing race would not be), and
  `check.js --visual` passes, because the overview grid forces `show-all`.
  The real defect is the slide, not the shot: `ANIMATION.md` sets 200ms
  lead-in and a step by item count, total under ~1.5s, and the defaults are
  four times that. Twenty slides of a 57-slide deck were over 2s and two were
  over 5s before anyone noticed, because each one looks fine if you sit and
  wait. Set the pair on the `<section>` whenever a slide has four or more
  bare `.auto-reveal` items.

- **An `.eyebrow` wraps to two lines in the narrow column of
  `.two-col--wide-right`, pushing everything under it down.** That column is
  roughly a third of 1280, and the eyebrow's uppercase letter-spacing makes
  it wider than its character count suggests: it holds about **25
  characters**, not the ~40 a full-width eyebrow does. `[CLIP] · Product ·
  twenty-five seconds` wrapped; `[CLIP] · Product · 25 seconds` did not.
  Spell a duration in digits in that column and in words elsewhere.

- **A `.slide-catchphrase` overruns by ~157px and its `.sub` is nowhere on
  the rendered slide, and shortening the `<h1>` does not change the number by
  a single pixel.** The h1 there renders at roughly 110px, far larger than
  the "~80px per line" in DECKS.md's budget table, so a line only holds
  **about 14–16 characters**. A `<br>` does not stop a segment wrapping: write
  two segments of 18 characters each and you get *four* rendered lines, not
  two, which is the 157px. The budget is **three rendered lines in total**,
  and the reliable way to hit it is to keep every `<br>`-separated segment
  under ~14 characters rather than counting the whole headline. Measuring
  before and after an edit is what identifies this — an overflow that does
  not move when you shorten the text is a *wrapping* problem, not a length
  one, and the fix is a shorter segment, not shorter copy. Six question
  slides in one workshop deck hit it at once (Oct 2026); the
  screenshot shows it instantly and the HTML never will.
- **Which slide the sweep means.** `check.js --visual` numbers slides
  differently from `shoot.js`, so chasing "slide 19" in the source wastes a
  round. Copy the deck, inject `id="z<n>"` on every `^    <section` with awk,
  and re-run `--visual --deck <copy>`: the failure then reads
  `slide 19 (#z20)` and names it exactly. Delete the copy afterwards.

- **A "bottom-pinned" badge floats mid-slide, or sits on the last line of
  text.** `position: absolute; bottom: …` inside a `<section>` is measured
  from the bottom of the *section*, and with `center: true` a section is only
  as tall as its content: a demo cue landed just under a short slide's
  text, and a citation overlapped a catchphrase's sub. Do not pin to the
  slide edge from inside a centred section; put the element in the flow
  under the content instead, and look at a short slide and a full one.
- **`node tools/check.js --visual` is the only reliable detection.** It
  measures every slide's `offsetHeight` against 720 on both themes. Run it
  before any handover. Looking at the deck is not enough: an overflow of 15px
  looks like a bubble ending or a mask fading, not like a fault.
- **A two-line `<h2>` is the most expensive mistake available.** One line is
  ~130px including margin; two is **~238px** — a wrap costs more than an
  entire row of cards. An h2 stays on one line up to roughly **22 characters**
  at 1280px. Three partials added in Sep 2026 overran the fold for this reason
  alone and were fixed by shortening the heading, not the content. The sizing
  table in `shared/docs/DECKS.md` understated this as "~70px, two lines ~120px" for
  months, which is precisely why the mistake kept being made.
- **A masked or faded edge hides overflow.** A social feed ran **104px** past
  the fold in a shipped client deck, and nobody caught it because the window
  is masked top and bottom — the missing posts looked like the intended fade.
  Any component with a gradient mask needs measuring, not looking at.
- **Padding sits outside a capped height on a content-box element.** Capping
  a media placeholder at `height: 170px` left a 236px box, because its 2rem
  padding is added on top. It read as the cap being ignored. Cut the padding
  with the height.
- **Split the slide rather than shrink the font.** Splitting is cheap. Never
  override the height in `Reveal.initialize`.

## The cascade

Reveal's theme ships `.reveal p`, `.reveal a`, `.reveal ul` and table cell
rules at specificity **(0,1,1)** or higher, which beats any bare single-class
rule of ours at **(0,1,0)**. This has now bitten six separate components, so
assume it rather than discovering it — and `tools/check.js` fails on the
detectable half:

- **`margin: … auto` on a `<p>` silently loses its horizontal centring.** The
  text still centres *inside* its box, so it looks almost right — the offset
  is exactly half the leftover space. A footer line shipped this way in
  several decks and got patched per-deck instead of once. Scope such a rule
  `.reveal .my-class`, and do not "simplify" it later.
- **`color` on an `<a>` renders browser-blue.** Scope past it
  (`.reveal .my-class a`).
- **`list-style: none` on a `<ul>` does nothing.** A plan list rendered
  Reveal's disc marker *and* our tick on every line, with the whole list
  indented out of its card's text column. Another list had hit the identical
  trap earlier. Scope it through `.reveal`.
- **A rule that loses can look like a rule that works.**
  A table's `td { text-align: center }` was dead for as long as nobody looked —
  Reveal's table rule won, so the stylesheet claimed centred and rendered
  left. Left was the better answer anyway, so it is now written explicitly.
  A dead rule is worse than no rule: it misleads the next person.
- **Table cells are the worst of it, and it shows.** `.reveal table th,
  .reveal table td` is (0,1,2) and sets `padding`, `text-align` and
  `border-bottom: 1px solid` with **no colour**. A `.my-table th` at (0,1,1)
  therefore lost its padding and got a `currentColor` rule — 0.9 alpha where
  0.08 was intended, eleven times too bright, which is what "the row strokes
  look a bit off" turned out to be. `.reveal table` also forces
  `border-collapse: collapse`, which beat a process table's `separate` at
  (0,1,0) — so the carefully-reasoned comment above that rule described
  behaviour the deck never had, in a shipped client deck. **Scope the whole
  block through `.reveal` whenever you style a table.**
- **`border-collapse` decides whether a row can fade.** Under `collapse` the
  cell borders stop belonging to the cells — the table paints them as one
  border grid — so fading a `<tr>` fades its text and leaves its rules
  behind. A decision table arrived as six naked lines with nothing between
  them and assembled around them. `separate` with `border-spacing: 0` looks
  identical when only bottom borders are set, and lets a row arrive whole.
- **`tools/check.js` now catches the precise half of this** (`.foo th`) and
  reports the rest as a note. The note lists ~19 rules that reach a `<p>`,
  `<ul>` or `<pre>` through one class and have therefore **never applied** —
  `.eyebrow`'s own `margin-bottom` among them, which is why every deck is
  spaced to Reveal's 20px. They are real but latent: the layouts were drawn
  around the values Reveal actually gives them, so scoping them is a
  deliberate pass with a fold sweep after it, not a drive-by fix.

In a project, a fix goes in `shared/project.css`, scoped through `.reveal`,
so every deck gets it; in this repo, in the block at the top of `styles.css`.
**A deck-local override does not travel.**

## Both themes

A deck can be black or paper, and a single slide can go against its deck. So
everything in `shared/`, `shared/project.css` included, has to work on both.

- **Name a token, never an `rgba()`.** Hairlines and brand tints go through
  the two ladders (`--f02`…`--f50`, `--b08`…`--b55`). An ad-hoc alpha has
  nowhere to go when the surface flips.
- **The colour audit only sees colours.** A row of career logos carried a
  literal `filter: invert(1)` — correct for dark-ink logo files on black,
  and it would have turned every client logo white-on-cream the first time
  someone pressed <kbd>T</kbd>. It is a filter, not a colour, so
  `tools/check.js` could not see it. Inverting a logo goes through the
  `--logo-invert` token.
  **If your fix is not a colour, the audit will not catch your mistake.**
- **Give an SVG geometry only and let its class supply `currentColor`.** A
  hardcoded `#1a1a1a` is invisible on black; a hardcoded `#fff` is invisible
  on paper.
- **Press <kbd>T</kbd> and look at both before calling it done.** The
  `--visual` sweep covers the fold on both themes but cannot tell you that
  something is unreadable.
- A few things deliberately do not theme: masks, device chrome and status
  colours. A depicted dark device takes `data-theme="dark"` on its element.
  See *Light and dark* in `shared/docs/DECKS.md`.

## Brand themes

`shared/themes/<name>/theme.css` — the project's default always (`shared/theme.css`,
imported by `styles.css`), plus at most one brand linked after it. See
*Themes* in `shared/docs/DECKS.md`.

**Decided when the themes landed (Oct 2026)** — reopen only with the reason:

- **One layout, many identities; never a fork.** A product identity that
  started as a self-contained 880px deck missed the review tools, the PDF,
  packaging and every check. A new identity is a `themes/<name>/` folder;
  the canvas stays 1280×720.
- **The default theme is the floor, not a choice.** `shared/theme.css`
  imports it and `styles.css` imports that, so a deck with no
  `data-brand`, a typo, or a missing brand file is still a whole deck in
  the default.
- **The mark is a picture, drawn by CSS.** Large on the cover and the outro
  (`.cover-mark`, `--mark-size`), small in the corner of every other slide
  (`--mark-corner`). No script animates it, so it looks the same live, in
  the overview and in the PDF, and a theme switch needs no edit. (Nov 2026:
  a handwritten write-on, a runtime that glided the logo from centre to
  corner, and an animated sky were retired; each needed its own print story,
  and the write-on only worked for one mark. A deck that wants the glide
  builds it with Reveal's auto-animate, which needs no print story — every
  slide prints in its end state; see TECHNIQUES.md and
  examples/corporate on GitHub.) No branded templates: a branded deck
  is `template.html` plus the two lines.
- **No single-file inlined handover.** Considered and declined: the package
  (`package-deck.js`, offline folder) and the PDF already cover the room and
  the client.
- **The theme is an editor setting** (**,** → *Theme*) because the person
  steering the deck should not need to edit markup for it; `?brand=` previews
  without saving, and `scripts.js` injects the stylesheet if the `<link>` is
  missing, so a half-edited deck still renders in its brand.

- **A label turned from mono to sans after a mechanical sweep.** The Oct
  2026 sweep put `font-family: var(--font-label)` on every uppercase label,
  and the language tag on a code block, deliberately mono, became sans in
  the house theme. A sweep converts the exceptions along with the rule.
  Probe computed styles of the odd ones out in a browser and pixel-diff
  before and after (see *The tooling itself*); a label that must stay mono
  names `--font-mono` outright.
- **Headings overflowed in a brand that passed in the house theme.** Its face
  set wider than the face the fold budgets were measured in,
  so a brand's h2s wrapped to two lines (the ~238px mistake) and its pull
  quote ran past the fold. `--h-scale` (about 0.8–0.85 for a wide sans) multiplies the
  h1–h3 and quote sizes; the fold budgets in `shared/docs/DECKS.md` assume 1. Run `check.js --visual --brand <name>` for a new theme — a
  palette can be perfect and the type still not fit.

- **A theme's wordmark 404s, but only in one browser family.** A relative
  `url()` inside a plain custom property is resolved against the stylesheet
  that *uses* the variable in Chrome (`styles.css`, two folders up from the
  theme), and against the one that *declares* it in Firefox. Measured in
  Oct 2026 when the themes landed. `--mark` is therefore registered with
  `@property … syntax: "<url> | none"` in `styles.css`, which makes every
  browser resolve it against the declaring theme. **Any new URL-valued
  token needs the same registration**, or it will work in whichever browser
  you happened to test.
- **A missing token in a brand does not break — it falls back to the default.**
  The default theme is always underneath, so a brand that forgets `--subtle`
  on paper renders the default's grey on its own colour, and looks almost right.
  `check.js` (`themes`) fails an incomplete palette on either surface; trust
  it over your eye.
- **Hardcoding a weight, a radius or label tracking pins one theme's look.**
  `font-weight: 600`, `border-radius: 0.6rem` and `letter-spacing: 0.2em` on an
  uppercase label all read fine in the house style and refuse to move for
  another brand. Name `var(--w-strong)`, `calc(… * var(--radius-k))`,
  `font-family: var(--font-label)` and `calc(… * var(--label-k))` instead —
  the Oct 2026 sweep converted 300+ of them and the next component should not
  add new ones.

## Paged formats (A4, carousel, …)

- **An A4 PDF came out with every page shrunk into the top-left, or split
  across two sheets.** `Page.printToPDF`'s own `scale` is ignored once
  Reveal's print layout has injected its `@page` (in canvas px), and Chrome
  then shrinks-to-fit on its own. Zooming `.slides` did nothing either:
  Reveal's print sheet pins it at `zoom: 1 !important`, and `body` is fixed
  at the canvas width with `.reveal` clipping. What works (`export-pdf.js`):
  restate `@page` in inches after Reveal's, and `zoom` the **body** onto it.
- **The page view would not scroll — it jumped back to the top within a
  second.** Reveal resets `.reveal`'s `scrollTop` to 0 on an interval
  outside its own scroll view. The viewport (`body.reveal-viewport`)
  scrolls instead; `.reveal` grows to the column's height.
- **Clicks on every page but the current one did nothing.** Reveal marks
  non-current slides `inert`. `umagePages()` strips it on every
  `slidechanged`; the editor works by click, so this is not optional.
- **A page cover's meta row stacked vertically with a 40px indent.** reveal's
  `.reveal dl` / `.reveal dd` (0,1,1) beat a bare single-class rule. The
  usual cascade trap, on an element nobody had used in a slide yet: scope
  through `.reveal`.
- **A deck partial's doc started describing a 640px card.** The social
  layouts were first named `social-*`, which a 16:9 social-feed slide
  already matched. Family is decided by prefix in the editor's **+** list
  and the docs, so the prefixes must be unique: `page-*` and `card-*`.
- **A page that is too full looks fine in the page view.** Each page is
  fixed at the format height there and clips, so `offsetHeight` never
  exceeds it. `check.js --visual` and `shoot.js` measure in `?view=slides`,
  and the editor's fold flag reads `scrollHeight` in the page view.

## Print mode

`?print-pdf` flips the runtime into print mode. Every JS-driven animation
needs a print story in both `styles.css` and `scripts.js`.

- **A page against the grain printed as its own ink on the document's
  surface**: paper type, faded to near-invisible, on black. It looked right
  live. Reveal 6's print layout copies the viewport's background *inline* onto
  every `.pdf-page`, and inline beats the per-page `var(--canvas)` rule, so
  `data-theme` on a `<section>` changed the tokens and not the surface.
  `stampPrintThemes` in `scripts.js` now removes that copy. Found on the first
  carousel to mix surfaces (Oct 2026); no deck had a per-slide surface yet.
- **`printToPDF` rasterises `filter: blur()` as concentric bands**, not a
  smooth falloff. A large glow behind the title had to be hidden in print
  on both themes for this. Think twice before printing anything relying on
  a large blur.
- **The print layout inserts a `.pdf-page` between `.slides` and every
  section**, so any `.slides > section` selector silently stops matching. If
  a rule works live and vanishes on paper, check for a `>` first.
- **Grid/flex/SVG inside absolutely-positioned slides is silently dropped**,
  which is why print slides flip to `position: relative`.
- **Reveal's print stylesheet zeroes slide margin/padding with `!important`**,
  which beats plain inline styles — runtime overrides must use
  `setProperty(..., 'important')`. `scripts.js` reads every slide's padding
  as the live deck has it, before Reveal's print layout runs, and writes it
  back inline; a slide's own padding (a cover set in from the edge, a
  full-bleed layout at 0) prints as it shows. Until Nov 2026 print put the
  house `2rem 3rem` on every slide, which moved the shared cover 48px left
  on paper and made decks with their own frame write print overrides.
- **`href="#/id"` navigates fine live and dies in the PDF.** Use `#id`.
- `pdfSeparateFragments` is off deliberately: on, the stepped sequence became
  eleven near-identical pages.

## The overview grid

<kbd>Escape</kbd> opens the thumbnail grid, and `html.show-all` is the state
meaning "every slide, in its finished state". Key every finished-state rule on
that rather than on `print-export`.

- **The transition rules are guarded with `html:not(.show-all)`, not
  overridden.** Reveal positions each thumbnail with an *inline* transform,
  and an `!important` stylesheet rule beats an inline style — so
  `transform: translateY(30px) !important` collapsed all 32 slides onto one
  spot 3410px off the left edge. It read exactly like a content bug and was a
  positioning one. No override can fix it: any value we win with is the wrong
  value, because the right one is whatever Reveal just computed.
- **Any `.auto-reveal` override with more than one class must carry the
  `html:not(.show-all)` guard**, or that content stays invisible in both the
  grid and the PDF.
- **Reveal lazy-loads: slides outside the view distance get an inline
  `display: none`.** A 70-slide deck has ~10 positioned thumbnails and the
  rest are 0×0 at x=0. They are neither stacked nor hidden — they are out of
  layout, and they render as soon as you scroll to them. The grid check
  asserted one distinct position *per slide in the deck*, which lazy loading
  makes impossible, so it failed on every deck over ~10 slides while blaming
  the wrong cause. It now measures only laid-out slides. A `display: none`
  element still reports `visibility: visible` and `opacity: 1`, so it slips
  past a hidden-test — filter first, then measure.

## The tooling itself

- **A `<video>` set to its last frame showed frame one instead** (Oct 2026,
  a screenshot that opened into a full-slide clip). Three causes, all
  silent. The studio answered
  every request `200` with the whole file and no `Accept-Ranges`, and
  Chrome cannot seek a video it cannot fetch by byte range: `currentTime =
  17` quietly seeked to 0. `tools/studio.js` now serves `206` ranges; any
  other static server you test a clip behind needs the same. Inside a
  `<section>`, the full-slide layer counted toward the section's height, so
  Reveal stopped centring the slide (it sat at the top). And Reveal's own
  media handling pauses and rewinds videos in a section it shows or hides.
  Moving the layer into `.slides` at startup fixed both of those; a video
  layer you build needs the same.

- **The settings sheet's Arrows / Progress bar / Slide number toggles wrote
  the markup and changed nothing on screen** (until Oct 2026). `styles.css`
  had hidden all three with `display: none !important` since the first
  commit, which beats the inline display Reveal sets from `controls` /
  `progress` / `slideNumber`. The rule was not load-bearing: every deck that
  loads `shared/` sets all three to `false` (the one deck suspected of relying on
  it does not load Reveal at all). It is gone; the three are
  dressed in tokens instead, and `test-editor.js` (`present`) checks each
  toggle is visible on screen, not just written. A rule that overrides a
  deck's own config makes every knob for it a lie — grep the decks before
  assuming one is load-bearing.
- **A backup slide in the middle of a deck numbers and paces everything
  after it wrong.** Reveal's `data-visibility="uncounted"` is only counted
  right at the end; in the middle, the slides after it show a number one
  short and the speaker view paces them early, and nothing complains.
  Backups go behind the outro — the editor moves them there and `check.js`
  (`backups`) fails a deck where they are not.

- **reveal.js sat five releases behind because its version was in every
  deck.** Each deck named `cdn.jsdelivr.net/npm/reveal.js@5.1.0/…`, so a bump
  was a 19-file edit nobody made. It is vendored now (`shared/vendor/reveal/`,
  `tools/vendor-reveal.js`; see `shared/docs/DECKS.md`) and the flat file names mean a
  bump touches no deck. **The 5.1.0 → 6.0.2 move (Oct 2026)** for the record:
  the only path that broke was the notes plugin (`plugin/notes/notes.js` →
  `dist/plugin/notes.js`, now just `notes.js` here); every API the runtime
  and editor call still exists; skipped slides are still deleted at start-up,
  after `scripts.js` has captured the source; the element rules the cascade
  check copies are unchanged. What did change is that 6.x's `black.css`
  inlines Source Sans Pro as 575 KB of base64, which every deck would have
  downloaded for a face it never shows — the vendor script drops it. How it
  was checked: pixel diff of the slide library and two
  real decks against 5.1.0 (animation timing only), `check.js --visual`,
  the full editor suite, and a PDF with speaker notes.

- **`check.js` failed at HEAD on any Windows clone** for as long as nobody
  ran it there. `core.autocrlf=true` makes the working tree CRLF, so an
  exception anchored on `#fff;\n` never matched and the colour audit failed on
  a clean checkout. `read()` now normalises newlines. **A pre-commit hook that
  refuses every commit is worse than no hook: it teaches `--no-verify`.**
- **A check that cries wolf gets ignored, which costs more than not having
  it.** Two examples above (the grid, and the non-Reveal deck reporting "deck
  never became ready" every run). If a check fires on a healthy deck, fix the
  check with the same urgency as a real bug.
- **A check that cannot fail is worse than none, because it reads as
  covered.** The grid check's first version asked for "at least two distinct
  positions", which the bug it existed for passed. Plant a fault and confirm
  your check fires before trusting it.
- **Verifying a refactor of `styles.css`: diff pixels, and diff against
  `main`.** The themes refactor (300+ literals to knobs) was proven by
  screenshots of the slide library and a real deck before and after, diffed
  per pixel — only animation timing differed. For the `--visual` sweep, run
  it in a `git worktree` of `main` too: at Oct 2026 `main` already fails some
  slides in three older client decks (old overflows), and a refactor
  is clean when it fails exactly the same set, not when it passes.
- **`checkTemplate` failed on a comment.** It finds the template's `<html`
  tag by text, so a comment *mentioning* `<html>` was read as the tag. Name
  it in words in comments (`the html element`). Likewise `tokensIn` counted
  tokens in comments until it stripped them — a check that reads CSS or HTML
  as text has to skip comments.
- **Watch out for silent truncation when scripting these tools.** A greedy
  `grep -o "](.*\.md)"` reported 100 dead links that did not exist; the docs
  were fine and the one-liner was wrong. Verify the verifier.

## Content and confidentiality

- **`shared/` travels.** It is copied into every deck's handover package and
  vendored into every repo a deck is authored in. Never leave a client's
  name, numbers, systems, photographs, prices or contacts in a partial.
  Invent the example content — orders, stock, a fictional process.
- **Generalise what you promote.** A slide built for one client becomes a
  partial only with its specifics taken out. Problem statements, pricing
  and data-governance slides are the most likely to carry them; say so in
  the partial's comment.
- **People's roles come from the project's own facts** (its `CLAUDE.md` or
  `AGENTS.md`), not from older decks — a vague title someone used before the
  real one was settled keeps turning up in copies.
