# Inspiration: how a deck and a report are put together

**Hand-written, not generated. Edit this file directly.**

This page is about craft: how a strategy consultancy builds a deck that
argues, and a report that holds up on a desk. It is ideas, not layouts.
The partials in `shared/slides/` and the two worked examples on GitHub
(not installed with the package) show one way to do each thing. **None of it is the
house style.** Where the mark sits, how a title looks, whether there is
an agenda and what it looks like, what order the slides come in, whether
the deck has a tracker: every one of these is decided again for each
theme and each talk.

- [examples/corporate](https://github.com/umage-ai/decks/tree/main/examples/corporate) — a classic consultancy deck, in
  its own theme (`theme/` inside it).
- [examples/report](https://github.com/umage-ai/decks/tree/main/examples/report) — an A4 paged consultancy report.
- [TECHNIQUES.md](TECHNIQUES.md) — what the runtime and Reveal can do:
  the mark moving between positions, links that survive into the PDF,
  vertical sub-slides, fragments, notes, formats.

Read their source on GitHub — `index.html`, the CSS beside it, the
README's table of what each slide shows — or clone the repository and
open `/examples/corporate/` in its studio. Take the mechanics freely; take the look only on purpose.

---

## Storyline first

A consultancy deck is written before it is designed. The slides are the
last step.

- **Answer first.** Start from the governing thought: the one sentence
  the audience should leave with. Under it, three or four supporting
  arguments; under each, the evidence. This is the pyramid principle. The
  deck walks down the pyramid; the executive summary *is* the pyramid on
  one slide.
- **Open with SCQA.** Situation (what everyone agrees on), complication
  (what changed), question (what that forces us to decide), answer. Two
  or three slides, or one paragraph on the executive summary. It earns
  the right to recommend.
- **Ghost deck.** Before any chart exists, write the deck as titles only,
  one per blank slide, with a rough sketch of the exhibit underneath and
  "data needed" where the evidence is not in yet. Review the ghost deck
  with whoever owns the answer. It is cheap to change; a finished deck is
  not. Here a ghost deck is a real deck: sections with an `h2` and a
  placeholder, marked `data-draft`.
- **Action titles.** Every content slide's title is a full sentence that
  states the *so what*, not a topic. "Margins recover by year three,
  driven by mix" beats "Margin development". Two lines at most.
- **Horizontal logic.** Read only the titles, in order: they should tell
  the whole story as a coherent memo. If one does not follow from the one
  before, the deck has a hole, whatever the charts show.
- **Vertical logic.** Everything on a slide supports its title, and
  nothing on it argues something else. If a chart needs a paragraph to
  explain why it is there, it belongs on another slide.
- **One message per slide.** Two messages make two slides. Splitting is
  cheap here; a cut-off slide is not.
- **Write for the reader who was not in the room.** A consultancy deck is
  read later, forwarded, printed. The titles and the source lines have to
  carry it without the presenter.

**On titles here.** The default `<h2>` is a headline: large, one line,
about 22 characters at 1280px. An action title is a sentence of ten to
fifteen words. A deck built on action titles needs its own title style
(smaller, left-aligned, two lines allowed, a fixed top position) in
`shared/project.css`, and usually `center: false` in `Reveal.initialize`
so the title sits in the same place on every slide. See *Title position*
in TECHNIQUES.md, including its print gotcha.

---

## The slide types consultancies actually use

Each entry: what it is for, what makes it work, and how it usually fails.
Build the markup in the deck and its CSS in `shared/project.css`, from
tokens. Chart geometry (a bar's height, a dot's position) may be inline
`width` / `height` / `left` / `top`, because it is data; everything else
is a class. SVG takes `currentColor` from a class, never a literal fill.

### Framing

- **Executive summary.** The whole argument on one slide: the answer,
  then three to five supporting points, each a full sentence, each with
  its key number. It is the slide that gets forwarded. *Works when* each
  point matches a section of the deck, in the same order, and links to it.
  *Fails when* it is a list of topics ("Market overview, Competitors, …")
  rather than findings.
- **Situation and complication.** What is true, and what changed. Often a
  two-column slide: the stable world on the left, the shift on the right,
  with one number each. *Fails when* the complication is something the
  client already knows and does not care about.
- **The question, as asked.** The brief in the client's words, before you
  answer it. The room recognises its own question and starts listening.
- **Agenda.** Four to six sections. Each item links to the first slide of
  its section (`href="#id"`), so it is navigation live and a clickable
  contents page in the PDF. *Open per theme*: a numbered list, a row of
  tiles, a left rail; shown once, or again at each section with the
  current one highlighted; or no agenda at all, with a tracker doing the
  job. More than seven items is a table of contents.

### Structuring the problem

- **Issue tree.** The question broken into mutually exclusive,
  collectively exhaustive branches, two or three levels deep, read left to
  right. *Works when* the branches are hypotheses ("Price is the main
  lever") rather than nouns, and the one you will prove is marked. *Fails
  when* the branches overlap, or there are twelve of them.
- **Driver tree.** A number decomposed into its arithmetic: revenue =
  volume × price, volume = customers × frequency. Show the values on the
  boxes and colour the driver that moved. Read it as an equation, not a
  diagram.
- **Hypothesis grid.** Each hypothesis, the analysis that tests it, and
  its status (*confirmed*, *rejected*, *open*). Useful at a midpoint
  review; a Harvey ball or a tag carries the status.

### Showing evidence

- **Bar or column chart with a highlight.** One series, sorted, with the
  bar the title is about in the accent colour and everything else neutral.
  Value labels on the bars, no gridlines, no legend for one series. *Fails
  when* every bar is coloured, or the highlighted bar is not the one the
  title names.
- **Waterfall.** How you get from one total to another: start bar, the
  ups and downs that explain the change, end bar. Floating bars, a thin
  connector between them, increases and decreases distinguished by tone
  rather than red and green alone, totals in a darker neutral. Label every
  bar. *Fails when* there are more than about eight steps (group the small
  ones as "Other") or the steps do not add up.
- **Stacked bars and Marimekko.** Composition, and composition across
  segments of different size: in a Marimekko the column *width* is the
  segment's share and the stack is the mix inside it. Label the segments
  inside the blocks, not in a legend. *Fails when* the reader has to
  compare middle segments of a stack; if that is the point, use bars.
- **Line chart, expected against actual.** Two lines where the gap is the
  message. Label the lines at their ends instead of a legend. A fragment
  can draw the second line after the first.
- **Data table.** Rule-light: a header rule, hairlines, figures
  right-aligned in tabular numerals, the one or two rows the title is
  about highlighted. Seven rows on a slide; the full table goes to the
  appendix.
- **Big numbers.** Three or four figures and their labels, nothing else
  (the `stat-row` example). Each figure needs its unit and its period.
- **Case example.** One engagement in three blocks: the starting point,
  what was done, the result with a number. Name the client only with
  permission; otherwise sector and size.

Every exhibit carries a **source line** at the bottom: where the data is
from, the year, the sample, and footnotes for anything adjusted.

### Comparing and choosing

- **2×2 matrix.** Two axes that matter to the decision (value against
  effort, attractiveness against ability to win), the candidates plotted
  as labelled dots, the quadrant you recommend in the accent. Five to eight
  dots. *Fails when* the axes are vague ("importance") or every dot sits in
  the top right.
- **Harvey-ball comparison.** Options down the side, criteria across the
  top, a quarter-filled circle per cell (empty, ¼, ½, ¾, full) and a
  verdict column at the end. Reads at a glance and survives black-and-white
  printing. Draw the balls as SVG with `currentColor`, and give the legend
  once, small. *Fails when* the criteria are chosen so that your option
  wins every row.
- **Options evaluation.** Three options side by side, each with what it
  is, what it costs, what it risks, and a one-word verdict tag
  (*recommended*, *later*, *no*). The recommendation is lifted, not just
  coloured.
- **Business case.** Investment, benefits by year, payback, NPV or
  simple return, and the two assumptions that move it most. A small
  sensitivity (best, base, worst) is worth more than a precise single
  number.

### Planning and organising

- **Process chevrons.** Four to six phases as chevrons across the slide,
  each with two or three activities underneath and the deliverable at the
  bottom. Mark the phase you are in.
- **Gantt or roadmap.** Workstreams as rows, time across, bars for the
  activities and diamonds for milestones and decision gates. A "today"
  line. Quarters, not days, on a steering-committee slide. *Fails when* it
  is the project plan pasted in; the slide shows the critical path and
  the gates.
- **Org chart and RACI.** Who decides, who does, who is consulted. A RACI
  is a table of activities against roles with R, A, C, I in the cells and
  exactly one A per row. *Fails when* it has more than about eight roles.
- **Risk matrix.** Likelihood against impact, the risks as numbered dots,
  a short table beside it: risk, mitigation, owner. Three to six real
  risks. A risk slide with nothing uncomfortable on it is noticed.
- **Next steps.** Each step with an owner and a date, in a table. A
  meeting that ends here ends in commitments; one that ends on the
  contact slide ends in a goodbye.

### Closing and backing up

- **Recommendation.** The answer again, now earned: what to do, in what
  order, what it is worth. The executive summary's first line, expanded.
- **Appendix.** Methodology, full tables, sensitivities, the detail behind
  each exhibit. A section of its own after the close, or vertical
  sub-slides under the slide each one supports, so the presenter can go
  down when asked and step over it otherwise (TECHNIQUES.md, *Vertical
  sub-slides*). Number appendix slides so a footnote can point at one, and
  link the footnote.
- **Backup slides.** The answers you prepared for the questions you
  expect. Behind the outro, out of the count, one link or **G** away
  (`data-visibility="uncounted"`).

### Beyond the consultancy canon

Some slides earn their place in any talk:

- **Statement.** One sentence, large (the `catchphrase` example). It turns
  a corner.
- **Who we are.** Three people, each with a role and one line on what they
  will do in this engagement. Real portraits or none.
- **Screenshot beside an argument**, **terminal replay**, **code with two
  lines lit**: show the thing itself, cut to what matters.
- **Morphing cards.** One row of cards across three slides, dimming all
  but the one under discussion, with auto-animate carrying them.
- **Exercise with a timer.** The task, the groups, a countdown started by
  a click.
- **Timed running order.** For a day you are hosting: times in a gutter,
  then what happens. Only when the times will hold.
- **Sequence diagram, stepped.** Messages between a few actors, one arrow
  per fragment, the current arrow lit. Walks a room through a protocol.
- **Foundation and ladder.** Several initiatives standing on one shared
  base drawn wider than they are; or stacked layers from *what exists* to
  *what this work installs* to *what comes later*, the current step lit.
- **Before and after.** The same screen or process twice, aspect-matched,
  with the change called out on the second.
- **Commercials.** Two or three ways to buy the same work, the
  recommended one lifted: price, what is included, what is not.
- **Data and governance.** What leaves the building and what does not:
  where data lives, who sees it, what is logged.

---

## The conventions that make it look professional

None of these is a fixed design. Each is a decision a theme makes once
and then keeps on every slide.

- **Consistent title position.** The title starts at the same point on
  every content slide, so the eye knows where to look and a flip through
  the PDF does not jump. Decide it with the mark's position: they share
  the top of the slide.
- **Tracker or breadcrumb.** A small label at the top that shows which
  section the slide belongs to (or the whole section list, the current one
  lit). It replaces repeated agenda slides in a long deck. It is markup on
  each slide (or a project partial), not a runtime feature.
- **Source and footnote line.** Small, muted, at the bottom left of every
  exhibit: source, year, notes. Same position on every slide.
- **Page numbers.** A presentation here has none on screen by default;
  the speaker view and the speaker's copy are numbered. A deck meant to be
  read on paper adds them (Reveal's `slideNumber`, or a footer of its own).
  Paper formats get them from the folio automatically.
- **Stickers.** A small boxed tag at the top right: *Preliminary*, *Draft
  for discussion*, *Illustrative*, *Confidential*. It protects the
  numbers. Keep it clear of the corner mark.
- **Call-out boxes.** One per slide at most: the implication, in a box
  beside or under the exhibit, in the accent. If every slide has one, the
  titles are not doing their job.
- **One highlight colour.** Everything is neutral except the thing the
  title is about. A second accent is a second message.
- **White space.** Margins that hold on every slide, and a grid the
  exhibits snap to. A full slide reads as nervous.
- **Numbers.** Same units, same decimals, same currency notation
  everywhere. Units in the title or the axis label, not on every bar.
- **Direct labels.** Label lines and segments where they are; a legend
  makes the reader look twice.

---

## How to build one

1. **Write the ghost deck**: titles and sketches, in order, before any
   styling.
2. **Find the closest example** (a partial, or a slide in
   the examples on GitHub) and copy its shape: header that is there on
   arrival, payload that builds, tokens instead of colours.
3. **Write the markup in the deck and the CSS in `shared/project.css`**,
   the project's own stylesheet, which `decks update` never touches. Name
   tokens (`var(--brand)`, `var(--body)`, `var(--f08)`, …), never literal
   colours; scale corners with `calc(… * var(--radius-k))`.
4. **Look at both surfaces** (<kbd>T</kbd>) and run `npx decks check
   --visual`. Content past 720px is cut off without warning.
5. **Look at the PDF** (`npx decks pdf <deck>`): the finished state, the
   links, the page each slide lands on.
6. **If it will come back, make it a partial**: the `<section>` with a
   comment that says what it is for and where it breaks, in the project's
   partials folder (`decks.json` `"partials"`). **+** in the studio offers
   it from then on.

---

## Reports and handouts (A4)

`data-format="a4"` turns a deck file into fixed pages: each `<section>` is
one page, laid out by hand, and nothing flows onto the next. That is how a
consultancy report is built in PowerPoint too: page by page, each with its
own message. A handout is read at a desk, so a page can say far more than
a slide, but it still never overruns its page.

**Structure that works.** Cover; contents; executive summary; one chapter
per finding (an opening page, then figure and reading pages);
recommendations; appendix; back page. Under twenty pages for a leave-behind;
a full report can run longer if the contents page carries the reader.

- **Cover.** Title as the finding or the question, client and date, the
  mark. `data-folio="off"` so it carries no footer; it still counts as
  page 1.
- **Contents with links.** Every entry links to its chapter's first page
  (`href="#id"`); on screen it navigates, in the PDF it is clickable. The
  page numbers beside the entries are typed, so check them against the
  PDF after the last change.
- **Executive summary page.** The pyramid in prose: the answer in a
  standfirst, then four to six numbered findings of two or three sentences
  each, each pointing to its chapter. If the reader stops here, they have
  the report.
- **Figure and reading.** One exhibit per page or half-page, with a
  numbered caption that states the finding (an action title for the
  figure), the source line under it, and the paragraph that reads it
  beside or below. Figures are referenced from the text by number.
- **Tables.** Rule-light, tabular numerals, the totals row set apart, the
  rows that matter highlighted. A table that does not fit the page splits
  into two tables with their own captions, never a continuation.
- **Recommendations.** Each one an action, with an owner, a timing and the
  finding it follows from. A table works: recommendation, why, owner,
  when.
- **Appendix.** Method, sample, definitions, the full data. Letter- or
  number-coded (A1, A2) so the text can link to it.
- **Back page.** Contact details, the legal line, the mark.
  `data-folio="off"`.

**Conventions.** The folio (mark, running title, `n / m`) is added to
every page by the runtime; set the running title with `data-folio` on
`<html>`. Same margins on every page. Captions and source lines in one
style. Paper is usually the surface (`data-theme="light"`). A report that
must *flow* (a long text with no layout per page) is a different
document: plain HTML printed with `decks report`.

The `page-article` partial is the one shared example page.
[examples/report](https://github.com/umage-ai/decks/tree/main/examples/report) is a whole report: read it for the mechanics,
then design the brand's own.

## Social cards

`data-format="carousel"` (or `square`, `story`): cards drawn at 640px
wide, read on a phone. One idea per card. A hook card that stops the
scroll, point cards (`card-point`), a card over a screenshot, an end card
that says what to do next. People swipe; they do not read paragraphs. Mark
invented content as illustrative.
