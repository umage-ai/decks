# Examples

Worked examples, for inspiration when you make a theme, a template or a
deck. **They are not templates.** Each one shows a complete, finished
document in one particular style, so you can see the mechanics working
together: the mark moving between slides, an agenda that links into its
sections and keeps working in the PDF, sub-slides, builds, counters, a
contents page, a folio. Take the mechanics freely.

The look is a different matter. Every choice in these examples is open
for your brand and your talk: where the logo sits, the slide order,
whether there is an agenda and how it is laid out, whether titles are
sentences, the tracker, the colours, the type. Decide each one again.
Never paste an example's client, names or numbers into a real deck; they
are invented.

| Folder | What it is |
|---|---|
| `corporate/` | A classic consultancy deck in its own theme (in `corporate/theme/`): action titles with source lines, an agenda and tracker that link, the mark moving by auto-animate, charts, a 2×2, a Gantt, an appendix as vertical sub-slides, speaker notes, a backup slide. |
| `report/` | An A4 paged consultancy report (`data-format="a4"`): cover, a linked contents page that survives into the PDF, executive summary, findings with a chart and a table, recommendations, appendix, back page. |

**They live in this repository, not in the npm package**, so a project
never carries them; agents are pointed here from the guides. To open
them, clone the repository and run `node bin/decks.js studio`, then
`/examples/corporate/` or `/examples/report/`. Press **Esc**
for the overview, **S** for the speaker view, and print one with
`node bin/decks.js pdf examples/report report.pdf` to see what survives
on paper.

Each example keeps its layout CSS in its own folder, beside its
`index.html`, so it does not touch your project. In a project, that CSS
belongs in `shared/project.css` (and recurring slides in your partials
folder). The comment at the top of each `index.html` lists which
mechanics it shows on which slide.

Read with them:

- `shared/docs/slides/TECHNIQUES.md` — every mechanic, its markup and its
  trap.
- `shared/docs/slides/INSPIRATION.md` — how consultancies build decks and
  reports, slide type by slide type.
- `shared/docs/DECKS.md` — the guide.
