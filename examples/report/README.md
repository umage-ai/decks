# Example: a printed assessment report (A4)

A ten-page consultancy report on the paged format: `data-format="a4"`, one
`<section>` per A4 page. The client (Fabrikam Freight), the consultancy
(Example Advisory) and every figure are invented.

**This is inspiration, not a template.** Take the ideas that suit your report
and design the rest for your own content: the page order, the cover, the
contents style, the type sizes and every component here are open.

| Page | What it shows |
|---|---|
| 1 Cover | Mark and status tag at the top, title and subtitle, a meta row (client, author, date, version) on the bottom margin. No folio. |
| 2 Contents | Real anchors to page ids, with page numbers. Clickable in the PDF. |
| 3 Executive summary | The answer first, four findings with one figure each, the recommendation in a call-out. |
| 4 Context and approach | Scope, method, sources and limits in two columns; a five-stop timeline. |
| 5 Finding: chart | An HTML bar chart with its reading beside it, an inline-SVG column chart under it; figure numbers, captions, source lines. |
| 6 Finding: table | A rule-light table, right-aligned tabular figures, one highlighted row, a total row, numbered footnotes. |
| 7 Recommendations | Numbered; each with rationale, owner, timing, and effort / impact meters that carry a word as well as a fill. |
| 8 Roadmap | A quarter grid with bars placed by `--from` / `--to`, the next 30 days as a checklist, the decisions needed. |
| 9 Appendix | Glossary and method in small type (16px, about 7.5pt: the practical floor). |
| 10 Back page | About line, contact block (example.com only, roles not people), confidentiality line. No folio. |

## Design decisions

- **Answer first.** The executive summary states the conclusion in one
  sentence before any evidence; someone who reads only page 3 has the report.
- **One accent, used for meaning.** The theme's brand colour marks the thing
  to look at (the one bar, the highlighted row, the recommendation call-out)
  and section numbers. Everything else is ink and the neutral `--f` ladder.
- **Rule-light.** Hairlines (`--f12`) separate; one heavier rule under a
  table head and over its total; no boxes around tables, no shadows.
- **A consistent page head.** Section number and label, heading, standfirst,
  one rule. The heading is a claim ("One case type carries the load"), not a
  topic ("Case types").
- **Type for paper, not for a room.** The canvas is 1280px across 210mm, so
  21px body is about 10pt. Headings come down to 54px; labels are 13–15px
  tracked capitals; nothing smaller than 15px.
- **Default theme, light surface.** IBM Plex Sans, no `data-brand`. Every
  colour is a token, so T (dark) and another brand both work; `check
  --visual` sweeps both surfaces.

## Mechanics

- **Paged format.** `data-format="a4"` on `<html>`: each section is a
  1280×1810 page padded by `--page-mt` / `--page-mx` / `--page-mb`, so the
  text area is 1040×1500. Text never flows to the next page; what does not
  fit is cut at the bottom margin. Too much for a page is a second section.
- **Folio.** `data-folio="…"` on `<html>` is the running title; the runtime
  appends wordmark, title and *n / m* to every page. `data-folio="off"` on
  the cover and back page.
- **Contents links that survive into the PDF.** Each section has an `id`,
  and the contents entries are `<a href="#summary">` — hash and id, never
  `#/summary`, which works live and is dead in the PDF. Chrome writes each
  as a named destination.
- **Flex pages without absolute positioning.** The cover and back page use
  the runtime's `page-cover` / `page-contact` classes (a flex column in every
  view, print included) and push their foot blocks down with
  `margin-top: auto`. Pinning with `position: absolute; bottom` inside a
  section is one of the print traps in `shared/docs/slides/LESSONS.md`.
- **Charts that theme.** The bar chart is HTML (`width: calc(var(--v) / 14
  * 100%)`); the SVG gives shapes `fill="currentColor"` / `stroke` and its
  CSS sets `color` from tokens. No `filter: blur()` (Chrome prints it as
  bands), no images.
- **The Reveal cascade.** Reveal styles `p`, `a`, `ul`, `ol`, `dl`, `dd`
  and table cells at (0,1,1), which beats a bare class; every rule in
  `report.css` goes through `.reveal` and is scoped under
  `html[data-example="report"]`.

## Files

- `index.html` — the report. Its leading comment repeats the mechanics.
- `report.css` — all of its styles, linked after `../../styles.css`.

## View and export

```bash
node bin/decks.js studio --open          # then open /examples/report/
node bin/decks.js pdf examples/report [out.pdf]
node bin/decks.js check --visual --deck examples/report
```

In a project the same commands are `decks pdf <folder>` and `decks check
--visual`. The exporter prints at real A4 (210×297mm). The contents page's
numbers are typed by hand: when you add or move a page, update them (the
folio's numbers are generated and cannot go stale).
