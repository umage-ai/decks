---
name: apply-review
description: Work through the review notes left on a deck with Redline (the studio's overlay) — comments, sketches, text changes and new-slide requests in .redline/ — apply each open note to the deck's index.html, tick it, and reply. Use when the user says "apply the review notes", "do the notes on <deck>", "apply the Redline notes", or pastes Redline's "Copy prompt" text in a decks project.
---

# Applying review notes on a deck

People review a deck in the studio (`npx decks studio`) with Redline: **E**
text, **C** comment, **K** sketch, **+** add a slide. The notes land in
`.redline/` at the project root: `INDEX.md`, one markdown file per page in
`pages/`, screenshots and sketches in `assets/`. This skill is the other
half of the review: act on them.

**Read Redline's own skill first** for the note format, ticking and replies:
`.agents/skills/redline/SKILL.md` or `.claude/skills/redline/SKILL.md`
(`npx @umage.ai/redline init` installs it). Below is what is particular to
decks. The design rules are in `shared/docs/DECKS.md`; the project's own
facts (people, roles, contact) in its `CLAUDE.md` or `AGENTS.md`.

## Deck particulars

- **The page is the deck's path plus the slide**: `/talks/my-deck#agenda` is
  the slide with `id="agenda"`; `/talks/my-deck#slide-8` is slide **8** in
  the numbering people and `decks shoot` use (`#slide-7.2` a vertical one).
  One file per slide in `.redline/pages/`. The note's `url` opens that slide.
- **There is no `source.file`**: a deck is plain HTML. Find the element in
  `<deck>/index.html` by `target.text` (the `-` line of a text change), then
  confirm with `target.selector` / `target.html`. Trust the text over the
  hash: slides may have moved since the note was written.
- **Text changes were usually applied already.** A reviewer who could, used
  *Apply to file*; what reaches you as a *Text change* note is text Redline
  could not write (it appears twice in the deck, holds markup it cannot
  keep, or is produced by the runtime). Make the change in the source, and
  clear the text's `data-draft` mark if it has one.
- **Moving slides**: notes on a slide with an `id` follow it; notes keyed
  `#slide-N` stay with position N. Do not rewrite page keys; if you moved
  such a slide, say so in the reply — or give the slide an `id` first.
- The `redline` MCP tools (`list_notes`, `get_note`, `update_note`), when
  registered, do the same through the running studio.

## Sketch notes

A sketch is a drawing over the slide — boxes, arrows, freehand lines, short
labels — and its note comes with a screenshot that has the drawing on top
(`assets/<id>.png`). **Look at it before changing anything.** Read it as a
person sketching on a whiteboard: a box is "a thing here, about this big",
an arrow is "move / connect / this points to that", a label names what goes
there. It is a rough layout instruction, not geometry to reproduce — build
it from the partials and primitives, inside the slide budgets. If it asks
for something no example fits, build it new (markup in the deck, CSS in
`shared/project.css`, ideas in `shared/docs/slides/INSPIRATION.md`). If it
would overflow, leave the note open and reply with the question.

## New slides (`data-draft`)

A slide added with **+ Slide** (+) arrives with a note like *New
“offerings” slide from the library…*, a `data-draft="<partial>"` on its
`<section>`, and `data-draft` on every text it brought. Those texts are the
partial's **example copy** — plausible-looking and wrong for this deck. For
such a note:

- Write real copy for **every** `data-draft` text on that slide, from the
  note's instruction, the deck around it and the partial's doc
  (`shared/docs/slides/<partial>.md`). Swap example names,
  icons and figures too.
- Remove `data-draft` from each text as you rewrite it, and from the
  `<section>` when none are left. A mark left on purpose (the example line is
  genuinely right) is still removed — the mark means "nobody has looked".
- Check the fold: a new layout plus real copy is the classic overflow.

## Procedure

1. Read `.redline/INDEX.md`, take the deck's pages, and list the open notes.
   If the person named specific notes, do only those.
2. For each open note, find the element in `<deck>/index.html` and make the
   change: no inline styles, compose from the partials and classes, respect
   the slide budgets (`shared/docs/DECKS.md`, *Slide content sizing*). A note
   asking for *more* content on a full slide is usually a note asking for a
   split. Never edit `shared/` for one deck; a new layout's CSS goes in
   `shared/project.css`, the project's own stylesheet (`shared/local.css`
   in a decks repo, whose design comes from another repo).
3. A note you cannot or should not act on (ambiguous, contradicts another
   note, would overflow the slide) — leave it **open** and reply with the
   question. Do not guess at a client-facing slide.
4. Close each note you did, as Redline's skill says: tick it and add one
   short reply saying what changed.
5. Verify. Any note that changed copy length or layout needs the render:
   `npx decks shoot <deck> --slides N --theme both` for the touched slides
   (shots land in `<deck>/screenshots/`), or `npx decks check --visual`.
   Served by the studio, changes to `index.html` reload the deck on its
   slide by themselves, Redline open.
6. Report: how many notes applied, which were left open and why.

Do not delete notes; the person deletes them when they are happy.
