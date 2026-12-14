# Example: a classic corporate deck

A steering-committee deck in the grammar of a management consultancy, built
on its own theme (`theme/`) and its own layout CSS
(`corporate.css`). The client (Fabrikam Freight), the firm (Northwind
Partners), the people and every number are invented.

**It is inspiration, not a template.** Read it for the moves: how a theme
and a deck's CSS split the work, how the mechanics below are wired. Then
build the deck your talk needs. The logo position, the slide order, the
agenda, the sentence titles and the serif are all choices you can make
differently.

Open it in this repository's studio: `node bin/decks.js studio`, then
`/examples/corporate/`. Press **T** for the dark surface.

## What it shows

| # | Slide | Built from |
|---|---|---|
| 1 | Title: client, engagement, date, "Confidential — draft for discussion" | text left, the mark on a navy panel right (a dark island) |
| 2 | Agenda | numbered rows, each a real `#id` link |
| 3 | Executive summary | the answer first, then three reasons (SCQA / pyramid) |
| 4 | Bar chart, one highlighted bar, key takeaway call-out | inline SVG |
| 5 | Waterfall (cost bridge), "Preliminary" sticker, KPI column | inline SVG |
| 6 | Option comparison with Harvey balls | a table; the balls are `<symbol>`s used by reference |
| 7 | 2×2 prioritisation matrix | inline SVG plus a keyed list |
| 8 | Process chevrons | CSS `clip-path` |
| 9 | Roadmap (Gantt) and savings ramp | a CSS grid; bars placed with `.gs-N` / `.gw-N` / `.gr-N` classes |
| 10 | Next steps: decisions asked for, actions with owner and date | a table |
| 11 | Closing | the runtime's `.slide-outro`, re-dressed |
| A1–A3 | Appendix | one vertical stack, behind the closing slide |
| B1 | A backup for the question someone always asks | a standalone backup |

## Design decisions, and why

- **Paper is the primary surface** (`data-theme="light"`). Corporate decks
  are read as much as presented: printed, forwarded, annotated. The dark
  palette is complete anyway, because **T** flips any deck.
- **One accent, used for the point of the slide**: the highlighted bar, the
  savings in the bridge, the recommended rows, the quick wins, the step
  that matters. Everything else is navy and greys. An accent on everything
  marks nothing.
- **Action titles.** Every content slide's title is the takeaway as a full
  sentence, so the titles read in order are the argument. They are set in
  a serif (Source Serif 4, this example's own face) to separate the claim
  from the evidence in the theme's sans (Source Sans 3). Two lines at most.
- **Source, footnote and page number on every page**, in a footer pinned to
  the slide's bottom edge. A number with no source invites the question.
- **A tracker, not dividers.** Section starts are content slides; the
  tracker (top left) shows where the room is, and links to each section.
- **Tight corners** (`--radius-k: 0.4`) and no shadows: boxes, not cards.
- **The theme's corner mark stays on.** The layout leaves the top right to
  it. Only slide 2 turns it off, because it draws the mark itself there.

## The mechanics, and where

| Mechanic | Slide | How |
|---|---|---|
| Auto-animate: the mark glides from the title panel to the corner | 1 → 2 | `data-auto-animate` on both sections, `data-id="cx-mark"` on both mark elements. Slide 2's mark sits exactly where the runtime's corner mark sits (top 32px, right 40px), which takes over from slide 3, so nothing jumps. |
| `data-mark="off"` | 2 | the slide draws its own mark, so the runtime's is off |
| A dark island | 1 | `data-theme="dark"` on the panel: the dark palette (and the white mark) inside a paper slide |
| Agenda links | 2, tracker on 3–B1 | `href="#summary"`, never `#/summary`: only the bare form survives into the PDF |
| `.auto-reveal` staged builds | 2–10 | explicit `data-auto-reveal-delay`, 200ms lead-in; titles never animate |
| `data-count-to` | 3, 5 | on a `<span>` holding only the digits, inside an `.auto-reveal` |
| Fragments (click to build) | 4, 7, A1 | the gap to the median; the "start here" outline; the four data sources |
| `.auto-reveal--still` | 9 | the milestone diamonds are rotated; the rise would undo the rotation |
| "Preliminary" sticker | 5 | a rotated label in `--warn` |
| Speaker notes | 1, 3, 4, 5, 10 | `<aside class="notes">`; **S** opens the speaker view |
| Page numbers that cannot go stale | every page | a CSS counter over the slides; backups say `data-page="A1"` instead. Reveal parks far-away slides as `display: none`, which a counter skips, so the deck sets `viewDistance: 99`. |
| A frame that survives print | every page | the section is `min-height: 720px !important` (reveal.css zeroes it under `center: true`), its footer pinned to the bottom edge, and its top margin is the tracker's padding. Print keeps each slide's on-screen padding, so nothing print-specific is needed |
| Backups | A1–A3, B1 | `data-visibility="uncounted"` behind the closing slide; the appendix is one vertical stack, and the parent's attribute covers its children |

## Files

```
examples/corporate/        index.html, corporate.css, fonts/ (Source Serif 4, OFL), this README
examples/corporate/theme/  theme.css, mark-ink.svg, mark-white.svg, fonts/ (Source Sans 3, OFL)
```

In a project, `corporate.css` would be `shared/project.css`, and the deck
would sit one folder down with `../shared/` paths.
