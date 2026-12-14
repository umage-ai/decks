# Techniques — what the runtime and Reveal can do

**Hand-written, not generated. Edit this file directly.**

You are building a theme, a template or a deck. This page is the toolbox:
every mechanic a deck here can use, with the exact markup and the trap
that comes with it. It is checked against `shared/scripts.js`,
`shared/styles.css`, `tools/export-pdf.js` and the vendored reveal.js
(`shared/vendor/reveal/VERSION`, 6.0.2). If it is not on this page, assume
the runtime does not do it, and look at the code before promising it.

What to *build* with these is [INSPIRATION.md](INSPIRATION.md). How content
is timed onto a slide is [ANIMATION.md](ANIMATION.md). The traps that cost
time are [LESSONS.md](LESSONS.md). Worked examples that use most of this
page are on GitHub, not in the package: [examples/corporate](https://github.com/umage-ai/decks/tree/main/examples/corporate)
and [examples/report](https://github.com/umage-ai/decks/tree/main/examples/report).

**Three facts frame everything below.**

- **A deck is a Reveal deck.** Anything Reveal does with plain markup
  works, unless this page says the house styles override it.
- **Three states, not one.** Every slide is seen *live* (one at a time,
  animated), in the *overview grid* (Esc) and in *print* (the PDF). The
  last two are `html.show-all`: every slide at once, finished, nothing
  moving. Design the finished state first; the animation is how you get
  there.
- **Markup carries it.** Settings (**,**) in the studio reads and writes
  the same attributes listed here. Do not invent other ones.

---

## The mark (logo)

### The corner mark: CSS, no markup

Every slide except the cover and the outro carries the theme's mark in its
top-right corner. It is drawn by `.reveal .slides::after`, on the 1280×720
canvas, not by the slide, so it does not move with the slide transition.
In print each page draws its own.

| To | Do |
|---|---|
| Size it | `--mark-size` (px, the large mark's height) × `--mark-corner` (the corner's scale) in the theme |
| Turn it off everywhere | `--mark-corner: 0` in the theme |
| Turn it off on one slide | `data-mark="off"` on the `<section>` |
| Move it to another corner | out-specify it in `shared/project.css` (below) |

It is also hidden on `.slide-cover`, `.slide-outro`, in the overview grid,
and on paged formats (the folio carries the mark there).

The corner is fixed at `top: 32px; right: 40px`; there is no knob for the
position. To put it bottom-left for a brand, override **both** the live
and the print rule; the rules that hide it stay in force:

```css
/* shared/project.css: imported before styles.css's own rules, so out-specify */
html .reveal .slides::after,
html.print-export .reveal .pdf-page::after {
  top: auto; right: auto; bottom: 28px; left: 40px;
  background-position: left center;
}
```

**Gotcha.** Your layout has to leave the corner free. A title that runs
full width collides with a top-right mark; a footer line collides with a
bottom-left one. Decide the corner and the title width together.

### The large mark: `.cover-mark`

An empty `<div class="cover-mark" role="img" aria-label="Logo">` draws the
theme's `--mark` at `--mark-size` px high. The cover and the outro use it.
It is a background picture of the theme's flat file per surface, so a
theme or surface switch needs no edit, and it prints. Use the same class
anywhere you want the mark in the markup, positioned by a class of your
own.

### The mark moving between positions (auto-animate)

The mark can travel: large and centred on the cover, gliding to the
top-left on the agenda, back again when you step backwards. This is
Reveal's **auto-animate**. It needs the mark *in the markup* on both
slides, because a pseudo-element cannot be matched.

```html
<section class="slide-cover" data-auto-animate>
  <div class="cover-mark" data-id="mark" role="img" aria-label="Logo"></div>
  <h1>Market entry options</h1>
</section>
<section id="agenda" data-auto-animate data-mark="off">
  <div class="cover-mark mark-tl" data-id="mark" role="img" aria-label="Logo"></div>
  <h2>Agenda</h2> …
</section>
```

- **Both sections carry `data-auto-animate`**; the elements that should
  travel carry the same `data-id`. Reveal measures both and animates
  position, size, `opacity`, colours, padding, font size, letter spacing,
  borders and radius between them. Elements with no partner fade in.
- **It runs both ways**, and on any jump between two auto-animate slides,
  not only neighbours: an agenda link from slide 2 to slide 9 animates if
  both carry the attribute. `data-auto-animate-id="x"` on sections groups
  them (only the same id animates); `data-auto-animate-restart` on a
  section breaks the chain into it.
- **Per slide or element**: `data-auto-animate-duration` (seconds,
  default 1), `data-auto-animate-easing` (default `ease`),
  `data-auto-animate-delay` (seconds, on an element),
  `data-auto-animate-unmatched="false"` (no fade for the rest).
- **`data-mark="off"`** on the slides that carry their own mark, so the
  corner one does not appear beside it.

**The house transition steps aside.** Every other slide change gets the
house fade-and-rise; between two `data-auto-animate` slides `styles.css`
turns it off (Reveal marks those changes with `disable-slide-transitions`),
so the slides swap at once and only the matched elements move.

**Gotcha.** Never put `.auto-reveal` (or a `.fragment`) on a travelling
element or any of its ancestors. The reveal starts it at opacity 0 and the
glide happens unseen. Let auto-animate own it.

**Gotcha 3.** Reveal also matches *text*: a heading with the same words on
both slides glides too, and so do images with the same `src`. That is
often what you want (a title that moves up as a layout opens). When it is
not, change the text or break the chain.

**In print and in the grid** each slide shows its own mark where its own
markup puts it. Nothing animates there.

---

## Links

### Internal links: `href="#id"`

```html
<a href="#market">Market</a>      <!-- …and on the target: -->
<section id="market"> … </section>
```

- **Live**: Reveal catches every click on `a[href^="#"]` and goes to the
  slide holding that id. The id can be on a `<section>`, on a vertical
  child, or on any element inside a slide (Reveal goes to the slide that
  contains it). It also accepts a `data-id`.
- **In the PDF**: Chrome turns the link into a named destination. A click
  in the PDF reader jumps to that page. Verified: `#target` became
  `/Dest /target` in the exported file.
- **Never `href="#/id"`.** It navigates live and **is dropped from the
  PDF** (no link at all; verified). Numeric hashes (`#/3`, `#/3/1`) also
  work live only, and point at a position, which moves when slides move.

**Gotcha.** `decks check` refuses `#/` in the shared partials but does not
check a deck's own links, and it does not check that an `#id` has a
target. Rename a section's id with Settings (**,** → anchor), which
carries agenda links along. When you rename by hand, grep for the old
`#id`.

### What internal links are for

- **Agenda → section.** Each agenda item links to the `id` on the first
  slide of its section. The agenda becomes navigation live and a clickable
  contents page in the PDF.
- **Back to the agenda** (or to a tracker): a small link on a section
  divider, `href="#agenda"`.
- **Contents in a report** (paged formats): the contents page links each
  entry to its page's id. The page numbers on that contents page are
  typed by you; the links survive into the PDF either way.
- **Cross-references**: "see appendix A3" as `href="#a3"`, to a vertical
  child or a backup slide. A backup behind the outro is reachable this way
  and by **G**, and is not in the counted talk.
- **Exhibit to source**: a footnote that links to the appendix slide with
  the method.

### External links

`<a href="https://example.com/">` works live and stays clickable in the
PDF (a URI action; verified). Write the URL out somewhere visible too if
the PDF may be printed on paper.

**Gotcha.** Reveal's theme sets `.reveal a` at (0,1,1); a single-class
colour rule loses to it and links turn browser-blue. Style links as
`.reveal .my-link`.

---

## Vertical sub-slides (stacks)

```html
<section>                                <!-- the stack: no content of its own -->
  <section id="appendix"> … </section>   <!-- 7   -->
  <section> … </section>                 <!-- 7.2 -->
  <section> … </section>                 <!-- 7.3 -->
</section>
```

- **Navigation.** Space, N, PageDown and most clickers go *through*
  everything: fragments, then down the stack, then right. The left and
  right arrows jump from stack to stack and **skip the children**. Up and
  down move within a stack. So a stack is how you keep depth one press
  away without forcing it on the room: the presenter goes down when
  asked, or steps over it with →.
- **Numbering.** The first child is `7`, the next `7.2`, `7.3`. The
  speaker view, the review notes, the speaker's copy and `decks shoot
  --slides 7.2` all use this.
- **Overview grid.** A stack is a column under its first slide.
- **Print.** Every child is its own page, in order, after the slides
  before the stack. Fragments inside print finished.
- **Links.** An id on a child is a link target like any other.
- **Per-slide attributes go on the children**, not the wrapper:
  `data-theme`, `data-mark`, `data-duration`, `data-end`,
  `data-auto-reveal-*`. The runtime reads the current *child*. The
  running order ignores a `data-duration` on the wrapper entirely.

**Gotcha: the timer inside a stack.** The countdown chip walks back
through the current slide's previous siblings to find its block. Inside a
stack that walk stops at the first child: if no child carries
`data-duration` or `data-end`, the chip is hidden on every child, even
though the block that started before the stack is still running. Put
`data-duration` on the stack's first child when the timer matters.

**Gotcha: a backup stack.** Backups (below) are marked per section, and
Reveal counts per section. A stack behind the outro needs
`data-visibility="uncounted"` on the wrapper (which `decks check` and the
speaker view read) **and** on every child (which Reveal's count reads).

**Use a stack for**: an appendix chapter, deep-dives under one summary
slide, a worked example in steps, "three options, one slide each" under
the comparison. Do not use stacks in a paged document; a page is a page.

---

## Animation

The rules for *when* and *in what order* are [ANIMATION.md](ANIMATION.md).
The mechanics:

### Auto-reveal: content that arrives after the slide

```html
<section data-auto-reveal-start="200" data-auto-reveal-step="180">
  <div class="eyebrow">Findings</div>
  <h2>Three markets clear the bar</h2>
  <div class="card auto-reveal"> … </div>
  <div class="card auto-reveal"> … </div>
  <div class="card auto-reveal" data-auto-reveal-delay="900"> … </div>
</section>
```

- `.auto-reveal` starts invisible and 14px low; the runtime adds
  `.visible` on the **active slide only**, every time the slide becomes
  active (walking back replays it).
- Timing: `data-auto-reveal-delay` (ms) on the element wins; otherwise
  `data-auto-reveal-start` + index × `data-auto-reveal-step` from the
  section. **Without either, the defaults are 800 and 800**, which is too
  slow for anything but three items: set them.
- `.auto-reveal--still` fades without moving (for elements whose
  `transform` already positions them).
- A dimmed element lands at its own level with `--ar-opacity: 0.6`.
- No auto-reveal on the eyebrow and the title, ever. See ANIMATION.md.

### Numbers that count up

`<span data-count-to="40">40</span>` counts from 0 (or `data-count-from`)
as its reveal fires; `data-count-suffix="%"` appends while counting; the
last frame restores the text you wrote, formatting and all.

**Gotcha.** The counter counts only on an `.auto-reveal` element or inside
one; without a reveal around it, it simply shows its final text. And only
the digits go in the element; counting overwrites its children.

### Fragments: steps the presenter clicks through

Reveal's fragments, unchanged:

```html
<li class="fragment">First</li>
<li class="fragment fade-up" data-fragment-index="2">Second</li>
<li class="fragment highlight-current-blue" data-fragment-index="1">Lit while current</li>
```

- Effects (reveal.css): a plain `fragment` fades in; or `fade-out`,
  `fade-up`, `fade-down`, `fade-left`, `fade-right`, `fade-in-then-out`,
  `fade-in-then-semi-out`, `semi-fade-out`, `current-visible`, `grow`,
  `shrink`, `zoom-in`, `strike`, `highlight-red|green|blue`,
  `highlight-current-red|green|blue`. `fade-up` is restyled by
  `styles.css` (24px, 0.6s).
- `data-fragment-index` sets the order (equal numbers step together);
  without it, document order. Nest two fragments to fade in and then out.
- A **fragment waits for a click**; an **auto-reveal runs by itself**. Use
  fragments when the presenter controls the pace (a sequence diagram, a
  build the room should not read ahead of); auto-reveal for the slide's
  own arrival.
- The `highlight-*` colours are Reveal's literal red, green and blue, not
  tokens. For a brand highlight, write your own class in `project.css`
  that keys on `.fragment.visible` / `.fragment.current-fragment` and names
  `var(--brand)`.

**Gotchas.** Never put `.fragment` and `.auto-reveal` on the same element:
both own `opacity` and `transform`. A clicker's "next" steps every
fragment before it leaves the slide, so ten fragments are ten clicks.
Kiosk mode (below) steps them on its timer too.

**Finished state.** In the grid, in print and in a paged document's page
view every fragment is shown. Print does not give each fragment its own
page (`pdfSeparateFragments` is off), so the PDF has the finished build.

### Slide transitions: one house transition

Every slide change is the same 0.7s fade with a short rise, from
`styles.css`, and it is `!important`. **`data-transition` on a section and
`transition:` in `Reveal.initialize` do not change it** (verified:
`data-transition="slide"` still fades and rises). Treat the transition as
part of the system, not as a per-slide choice. The one exception that
matters is auto-animate, above.

### What never animates

The eyebrow and the title; the mark (corner or large) except where
auto-animate carries it between slides; anything another runtime already
moves; anything in a paged document's page view or in print.
`html.show-all` pins every reveal and fragment finished. A rule you write
in `project.css` that changes an `.auto-reveal` with more than one class
needs `html:not(.show-all)` in front, or it beats the pin and the element
stays invisible in the grid and in the PDF.

---

## Speaker notes and the speaker view

```html
<section>
  <h2>Margins recover by year three</h2> …
  <aside class="notes">Pause on the 2027 bar. If asked about FX, go to A4.</aside>
</section>
```

- **S** while presenting opens the speaker window: the note, the current
  and next slide, a clock. It needs `notes.js` loaded and `RevealNotes` in
  `plugins` (the template has both; Settings adds them to older decks).
- The runtime adds the slide number to the speaker window only (`9 / 38`,
  `7.2`, `41 · backup`), never to the room, unless the deck turns on
  Reveal's `slideNumber` itself.
- **Pacing.** With a running order (below), each block's minutes are
  shared out over its slides as `data-timing` at load, so the speaker
  view says whether you are ahead or behind. A slide's own `data-timing`
  (seconds) wins.
- **The speaker's copy**: `decks pdf <deck> --notes` prints every slide
  followed by a page of its notes, always on paper, headed with the
  slide's number and title.

Write notes as what you will *say*, not a copy of the slide: the number to
stress, the question to expect, where the backup is.

---

## Backup slides and skipped slides

- **Backup**: `data-visibility="uncounted"` on a section **behind the
  outro**. Out of the count, the progress bar and the pacing; in the
  overview, the PDF, and reachable with **G** and with `#id` links. The
  forward press on the outro still signs off; one more steps into the
  backups. `decks check` fails a counted slide after a backup. Settings →
  *Backup* moves a slide there.
- **Skip**: `data-visibility="hidden"`. Reveal deletes the slide before
  anything runs; it is not in the talk, the grid or the PDF. Use it to drop
  a slide from one telling without deleting it.

---

## Per-slide surface

`data-theme="dark"` (or `"light"`) on a `<section>` puts that one slide on
the other surface: background, ink, every token. On an element inside a
slide, `data-theme="dark"` makes a dark island (a terminal, a device). In
print each page carries its own slide's surface. `T` while presenting
overrides every slide until pressed back to *deck default*.
`data-print-theme="light"` on `<html>` prints a dark deck on paper.

**Gotcha.** In a stack, put it on the child. In a paged document's page
view all pages show at once, so the page against the grain must paint its
own surface; the root stays on the document's default.

---

## Running order, timer, pacing

- `<body data-presentation-start="09:00">`: when the talk starts.
- `data-duration="20"` (minutes) on the section where a block starts;
  blocks follow one another from the start time. `data-end="12:30"` fixes
  a block's end to the clock (lunch) and re-anchors what follows.
- **The timer**: Settings → *Timer* writes a `<div id="schedule-timer">`
  into the deck. It shows the whole minutes left in the current block, top
  left, turns red with the minutes over when time is up, and has −5 / +5 /
  Reset / Now on hover. Hidden on the cover and the outro, and in print.
- The settings sheet shows the running order and has a rehearsal
  recorder.

---

## Kiosk

`<html data-kiosk="12">` runs the deck by itself, 12 seconds a slide,
looping (`data-autoslide="ms"` on a section overrides). Arrow presses move
it without stopping it; backups are skipped; Redline open holds it still.
`?kiosk` or `?kiosk=8` previews it without saving. It also steps
fragments and goes down stacks on the timer.

---

## Zoom

Alt+click (Ctrl+click on Linux) magnifies a slide 2× around the pointer;
Alt+click, Esc or the next slide comes back out. Every deck has it, no
markup. Off in print, in the speaker window, in a paged page view and
while Redline is open. Useful for a dense exhibit: build the chart at a
size that reads from the back, and let zoom handle the one question about
the small print.

---

## Title position: `center` in `Reveal.initialize`

The template sets `center: true`: Reveal centres each slide's content
vertically, so a short slide's title sits lower than a full one's. That
suits statement decks. A consultancy deck wants the title in **the same
place on every slide**: set `center: false` and every slide starts at the
top padding.

**Print follows it.** The print pass centres each slide on its page only
when the deck centres it live; with `center: false` a printed slide starts
at the top, like the presented one. Each slide keeps its own padding on
paper too, so a frame set with `padding` on the section (or 0 for a
full-bleed slide) needs no print rule of its own.

The shared cover and outro were drawn for `center: true`. A top-anchored
deck gives them their own vertical layout (a flex column over that
height) in `project.css` or in its own cover and outro partials.

**Bleed a colour block that touches the slide's edge.** The slide is a
1280×720 canvas scaled into the window, and a window of another shape
shows the page colour around it. A panel that runs to the slide's edge
then stops short of the window's, with a strip of paper beyond it. Let
its colour run past the edge, on screen only (`html.show-all` is the
overview grid and print, where the slide must stay exactly its page):

```css
html:not(.show-all) .reveal .cover-panel {
  box-shadow: 0 0 0 100vmax var(--elevated);       /* the panel's own colour */
  clip-path: inset(-100vmax -100vmax -100vmax 0);  /* right, top, bottom; never left */
}
```

Draw an edge line on the panel as a `::before` (extended by `top/bottom:
-100vmax` in the same rule) rather than a border, which cannot follow the
bleed. `examples/corporate` does this on its cover.

---

## Formats: pages and cards

`data-format` on `<html>` makes the same file a fixed-page document. Each
`<section>` is one page; text never flows to the next one.

| `data-format` | Canvas | Prints as |
|---|---|---|
| *(none)* | 1280×720 | 1280×720 px |
| `a4` / `a4-landscape` | 1280×1810 / 1280×905 | 210×297 mm / 297×210 mm |
| `a3`, `letter` (+ `-landscape`) | see DECKS.md | real paper sizes |
| `carousel` / `square` / `story` | 640×800 / 640×640 / 540×960 | 1080 px wide |

- **Page view** (default): every page stacked, scrolling, finished state,
  no animation, no fragments, no zoom, no slide backgrounds. **Z** cycles
  fit page / page width / actual size. `?view=slides` shows one page at a
  time with animations; `?format=a4` previews any deck as another format.
- **The folio** (paper only): mark, running title and `n / m` appended to
  every page at load. `data-folio="Report title"` on `<html>` sets the
  running title; `data-folio="off"` on a section leaves it off (cover,
  back page). Those pages still count, so the first page after the cover
  is page 2.
- **Links** work exactly as in a deck: a contents page of `#id` links is
  navigation on screen and named destinations in the PDF.
- **Not on paged formats**: the corner mark, the overview grid, and the
  cover-first / outro-last convention. Do not use vertical stacks there
  either: a page is a page.
- A deck layout pasted on a page works; drop its animation attributes.
- Social cards have no folio; a carousel card writes its own counter.

A report that *flows* from page to page is not a paged deck: write it as
HTML with an `@page` rule and print it with `decks report <file>`.

---

## Print and the PDF

`decks pdf <deck>` loads `?print-pdf` in Chrome and prints.

- Every slide or page is printed in its **finished** state: reveals
  landed, fragments shown, counters at their final text, one page per
  slide (vertical children included, backups included, skipped slides not).
- Each page carries its own surface and its own corner mark.
- `#id` links become named destinations; external links stay clickable;
  `#/id` links vanish.
- Images are downsampled to 3× their shown size, photographs as JPEG;
  `--full-res` skips that. Fonts from Google are swapped for static
  builds so they embed once.
- A paged format prints at its real paper size.
- `--notes` gives the speaker's copy.

**Gotchas.** A rule that works live and vanishes on paper usually has a
`.slides > section` in it (print inserts `.pdf-page` between them).
`filter: blur()` prints as bands. Grid, flex and SVG inside an absolutely
positioned box can be dropped by Chrome's printer. Look at the PDF; the
HTML does not show print bugs.

---

## Slide backgrounds

Reveal's `data-background-image="photo.jpg"` (with
`data-background-size`, `-position`, `-opacity`), `data-background-video`
and `data-background-color` are available in a deck. Check them in the
PDF before relying on them there. They are not tokens: a colour named
there does not flip with the surface, and a paged format's page view does
not show them at all. For a coloured slide, prefer a class in
`project.css` that names a token; keep `data-background-image` for a
full-bleed photograph, and look at both surfaces.

---

## Where your CSS and slides go

- **`shared/project.css`**: the project's own stylesheet. `decks init`
  writes it once and `decks update` never touches it. `styles.css`
  imports it right after the theme, so it comes *before* the shared
  rules: out-specify (`.reveal .my-thing`) rather than repeat. Every
  colour through a token, so it works on both surfaces and in every theme.
- **Project partials**: a folder listed in `decks.json` `"partials"`.
  **+** in the studio offers them; one with a tool partial's name replaces
  it (the project's own cover and outro). A brand's layout decisions (its
  title style, its tracker, where its mark sits) live here and in
  `project.css`, not in the theme, which carries identity only.
- **A project template**: `decks.json` `"template"` names the file
  `decks new` copies, with the brand's `Reveal.initialize` settings
  (`center: false`, say) and its opening and closing slides.

## URL switches

| URL | Does |
|---|---|
| `?print-pdf` | the print layout (what `decks pdf` prints) |
| `?print-pdf&showNotes=separate-page` | the speaker's copy |
| `?present` | presenting: no review keys, no live reload |
| `?brand=<theme>` | preview another theme |
| `?format=a4` | preview another format |
| `?view=slides` | a paged document one page at a time |
| `?kiosk=8` | preview kiosk mode |
| `?noreload` | no live reload |
