# Slide examples

A handful of partials, each a single `<section>` you can paste between the
`<!-- SLIDES:START -->` / `<!-- SLIDES:END -->` markers of a deck's
`index.html` (**+** in the studio does it for you). They are **examples, not a
catalogue**. Each one shows how a slide is put together here and carries,
in its leading comment, what we learned getting it right. Copy one when it
fits. When it doesn't, build the slide the talk needs:
`shared/docs/slides/INSPIRATION.md` describes many more kinds of slide and
what makes each work.

| File | What it shows |
|------|---------|
| `cover.html` | The opening: the theme's mark, the title, who is presenting. |
| `outro.html` | The close: a last line, contact details, the mark again. |
| `catchphrase.html` | One statement, large, with a fading sub-line. |
| `section-divider.html` | A chapter break, with an id an agenda can link to. |
| `two-column.html` | The argument on the left, what supports it on the right. |
| `offerings.html` | Three numbered peers side by side. |
| `stat-row.html` | Three numbers that count up, and nothing else. |
| `quote.html` | One sentence, someone else's, attributed. |
| `page-article.html` | A4 handouts (`data-format="a4"`): heading, standfirst, columns. |
| `card-point.html` | Social carousels (`data-format="carousel"`): one point per card. |

## Building a slide that is not here

1. **Start from the closest example.** Keep its eyebrow and `<h2>`, its
   `.auto-reveal` build and its spacing, so the new slide sits in the deck
   like the others.
2. **Write the markup in the deck.** Write its CSS in `shared/project.css`,
   the project's own stylesheet (`decks update` never touches it). Use
   tokens, never colours: `var(--brand)`, `var(--body)`, `var(--f08)`.
   Never edit `shared/styles.css`; it belongs to the tool.
3. **Check both surfaces** (<kbd>T</kbd>) and the fold
   (`npx decks check --visual`). A slide is 1280×720, and anything past
   that is cut off without warning.
4. **Make it a partial if it will come back.** Save the section, with a
   comment saying what it is for and where it breaks, in a folder listed in
   `decks.json` `"partials"`. **+** offers it from then on, and a project
   partial with the same name as one of these replaces it. That is how a
   project gets its own `outro` with real contact details.

## Browse them

`decks library` builds `slide-library/` at the project root: a deck that holds
**every partial, one per slide** (these and your project's own), with a
linked contents page. Open `/slide-library/` in the studio to flip through
them. It is generated, so never edit it by hand: `decks library` rebuilds it
and `decks check` fails when it is stale.

## The cover, the closing slide and the mark

The theme's mark (its `mark-white.svg` / `mark-ink.svg`) appears large on the
cover and the closing slide (`.cover-mark`) and small in the top-right corner
of every other slide. The small one is drawn by CSS, so no deck needs markup
for it. `data-mark="off"` on a section hides it there. Cover first and outro
last are conventions, not rules, though + Slide and *Backup* keep the outro
last.

## Linking an agenda to its sections

Give the section an agenda item points at an `id`, and link the item with
`href="#that-id"` (`section-divider.html` ships with one). The agenda then
navigates the deck live, and as real internal links in the exported PDF. Use
`#id`, never `#/id`: both work live, but only the bare form survives
printing. A link with no matching `id` fails silently.
