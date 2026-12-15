---
name: new-presentation
description: Scaffold a new presentation (a deck in a decks project) in its own folder from the project's template. Use when the user asks to "create a presentation", "start a new deck", or "new slides for X". Produces a ready-to-edit index.html that links the vendored runtime in shared/.
---

# Scaffolding a new presentation

## When this applies

Trigger when the user wants a new deck: *"create a presentation for Acme"*,
*"new slide deck about X"*, *"start a pitch for …"*. Do **not** trigger for
edits to an existing deck (use `add-slide` or a direct edit instead).

The project is a **decks** project: a `decks.json` at its root and the
runtime vendored in `shared/`. No `shared/scripts.js` yet? Run
`npm i -D @umage.ai/decks` and `npx decks init` first. The guide is `shared/docs/DECKS.md`;
the project's own facts (people, roles, contact) are in its `CLAUDE.md` or
`AGENTS.md`.

## What to do

1. **Pick a folder name.** Kebab-case, short, recognisable (`acme-pitch`,
   `q3-all-hands`, `talks/2026-workshop`). Ask if the intent is ambiguous;
   otherwise propose one and proceed.

2. **Scaffold it**: `npx decks new <folder> --title "…"` (add `--light` for
   a paper deck). It copies the project's template (`decks.json`
   "template", else `shared/template.html`), fixes `../shared/` for the
   folder's depth, and refuses to overwrite an existing deck.

3. **Pick the deck's surface.** The template ships `data-theme="dark"`.
   Paper (`"light"`) suits a workshop or a handout — anything printed, read
   on a laptop, or in a bright room; dark suits a pitch or a keynote in a
   room you control. Ask only if there is a signal to act on. Do not set it
   per slide at scaffold time. `T` cycles light / dark / default while
   presenting, so the choice is not final.

   **And its theme (brand).** The project's default (`shared/theme.css`)
   needs nothing. Another theme from `shared/themes/` is `data-brand="<name>"`
   on `<html>` and `<link rel="stylesheet" href="../shared/themes/<name>/theme.css">`
   right after the `styles.css` link — or Settings (**,** → Theme) in the
   studio, which writes both.

   **And its format.** A talk is a presentation: leave `<html>` without
   `data-format`. A *handout, one-pager or leave-behind* is a paged document
   — `data-format="a4"` (or `a4-landscape`, `letter`, `a3`), usually with
   `data-theme="light"`; a *LinkedIn carousel* is `data-format="carousel"`
   (`square`, `story` for the other social shapes). See *Formats* in
   `shared/docs/DECKS.md`. For a paged document, replace the template's
   cover and outro sections and seed instead:
   - paper: `page-article`, and build the other pages (a cover, a contact
     page) new; https://github.com/umage-ai/decks/tree/main/examples/report is a whole A4 report to learn
     from (linked contents, folio, figures, recommendations);
   - social: `card-point`, and build the hook and closing cards new.

4. **Storyline before slides.** For anything that argues (a pitch, a
   recommendation, a review), write the titles first: one sentence per
   slide that reads as the whole story when you read only the titles.
   `shared/docs/slides/INSPIRATION.md` (*Storyline first*) has the method.
   A ghost deck of those titles, marked `data-draft`, is a fine first
   version to show the user.

5. **Seed it** between the `SLIDES:START` / `SLIDES:END` markers. The
   template starts with a cover and ends with an outro; keep them there
   (a convention, not a rule). The partials are a handful of examples
   (`shared/docs/slides/README.md`); read each one's comment before
   pasting. A sensible default: `catchphrase`, `two-column`, `offerings`,
   `stat-row`, and the project's `outro` if it has one (a project partial
   of the same name, from a folder in `decks.json` "partials", beats the
   tool's). Any other slide the talk needs (an agenda, the team, a
   roadmap) you build new: `shared/docs/slides/INSPIRATION.md` has the
   ideas, the markup goes in the deck and its CSS in `shared/project.css`
   (`shared/local.css` in a decks repo, `"mode": "decks"`, whose design
   comes from another repo; its facts are in `brand/BRAND.md`).
   An agenda links to its sections with `href="#id"` (never `#/id`: only
   the bare form survives into the PDF); depth the room may not need goes
   in vertical sub-slides or backups. `shared/docs/slides/TECHNIQUES.md`
   has the markup for these and every other mechanic, and
   https://github.com/umage-ai/decks/tree/main/examples/corporate shows them working together (as
   inspiration, not a layout to copy).
   Mark every text you leave as example copy `data-draft`, and the
   `<section>` `data-draft="<partial>"` — the way + Slide does — so it
   cannot be presented by accident.

6. **Write for the audience.** Swap the cover's title, eyebrows and
   headlines for the topic. People, roles, figures and contact details come
   from the project's own record — `brand/BRAND.md` if it exists (the
   brand's voice, its people, its numbers, what it lacks), and its
   `CLAUDE.md` / `AGENTS.md` — never invented. Use the project's own
   partials (`decks.json` "partials") before building the same slide again.

   **Leave the project richer.** A slide built new that the next deck will
   want (a team grid, a case slide, a portfolio wall): offer to save it to
   the project's partials folder with a comment on what it is for and how
   it grows. Something new learned about the brand (a figure, a person, a
   better logo file): offer to add it to `brand/BRAND.md`.

7. **Look at it, then hand over.** `npx decks shoot <folder> --theme both`
   and read the PNGs (content past 720px is cut off silently). Then tell
   the user:
   - the path to the new `index.html`;
   - `npx decks studio <folder> --open` — live reload, and Redline in the
     deck: **E** text, **C** comment, **K** sketch, **+** add a slide, **A** the agent,
     **,** settings;
   - that presenting is simply opening the `index.html`.

## Guardrails

- **Never modify `shared/` except `shared/project.css`** (and
  `shared/project.js`, for a slide that needs behaviour). The rest is the
  tool's, and `decks update` replaces it; those two are the project's. A layout worth reusing belongs in the project's own
  partials folder; ask before adding one.
- **Cover first, outro last.** A convention, not a rule; **+ Slide** keeps
  the outro last.
- **Relative paths only.** Assets load with `../shared/...` from a deck
  folder. Never absolute paths or `file://` URLs.
