---
name: editor-dev
description: Change the deck review tools or the local studio themselves — the Redline extension shared/redline.ext.js and shared/redline/ (+ Slide, Settings, switcher, preview), tools/lib/redline.js, the review hook and live reload in shared/scripts.js, tools/studio.js, tools/shoot.js or test/test.js. Use when the user asks to add or fix a review-tool feature, a settings-sheet row, a studio endpoint or job, or says "editor dev mode" / "work on the editor". Not for editing a presentation's content.
---

# Working on the deck tools (dev mode)

This is the other mode. Editing a *presentation* goes through the studio
and Redline (`shared/docs/DECKS.md` → *Working on a deck*); this skill is for changing
the *tools*.

**One editor: Redline.** Under the studio, decks get Redline (a separate
repo, linked from a checkout) with our tools as its extension:
`shared/redline.ext.js` (the bar, switcher, preview, Deck panel) importing
`shared/redline/` (`source.js` — tokenizer and markup edits; `settings.js`;
`add.js`). The classic `shared/editor.js` was removed in Oct 2026. Read
*Redline* in `docs/editor/README.md` first. A deck feature belongs in the
extension when Redline's API can carry it; what Redline itself lacks is a
change in the Redline repo (note it there), not a fork of its behaviour
here. The tests need a built Redline checkout.

## Before touching code

1. Read `docs/editor/README.md` end to end — the pieces, the
   invariants, how to add a knob or a job, and the lessons. Most bugs
   so far were one of those lessons, re-learned.
2. Start the studio in dev mode, in the background, and keep reading its
   output while you work:

   ```bash
   node bin/decks.js studio --dev          # add a deck path and --open for the user
   ```

   It logs every write, run and live-reload event, and prints the page's
   uncaught errors and red toasts as `[browser error] …`. That output is
   your devtools.
3. Run the suite once **before** changing anything, so a failure afterwards
   is yours: `npm test -- --quick`.

## While changing it

- Keep the invariants: alignment one to one, hidden slides skipped in the
  source, never write from the DOM, no review code in decks.
- A new setting goes in three places (`makeEdits` in `shared/redline/source.js`,
  `render` and the handler in `shared/redline/settings.js`) and one line in
  the Settings list in `shared/docs/DECKS.md`. A new studio job: `TASKS` in `studio.js`,
  `JOB_LABEL` in `redline.ext.js`, a button.
- Test it in a real deck through the dev studio, not only in the suite.
  `shoot.js` or a CDP screenshot of the sheet beats guessing at CSS.
- Write patch scripts with the file-writing tool, not Bash heredocs — on
  this machine heredocs eat backslashes in regexes.

## Before calling it done

1. Add or extend a group in `test/test.js` for what you changed —
   asserting what a person would see (bytes in the file, notes in Redline,
   the slide landed on), not internals.
2. `npm test --` (full, with the alignment sweep over every
   deck) and `node bin/decks.js check` both pass. Add `--pdf` if you touched
   exports. Report failures with their output, never round them off.
3. Anything that cost you time goes into *Lessons* in
   `docs/editor/README.md` — newest first, symptom first.
4. User-facing behaviour changed? Update `shared/docs/DECKS.md` (*Reviewing a deck* /
   *Serving locally*) and the studio's front-page hint if keys changed.
