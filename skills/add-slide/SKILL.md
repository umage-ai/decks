---
name: add-slide
description: Add a new slide to an existing deck in a decks project, either from an example partial (shared/slides, plus the project's own partial folders) or built new for the talk, and write its content. Use when the user asks to "add a slide for X", "insert a chapter on Y", or "add a profile slide for Z" to a specific deck.
---

# Adding a slide to an existing deck

## When this applies

The user has a deck (named, or the most recently edited folder) and wants
one more slide of a specific type: *"Add a profile slide for Sam to the
acme-pitch deck."*, *"Insert a pull-quote slide before the offerings."* Do
**not** trigger for scaffolding a new deck (`new-presentation`) or for a
text tweak on an existing slide (just edit it).

## Example or new?

Start at **`shared/docs/slides/README.md`**. The partials in
`shared/slides/` are a handful of examples (cover, outro, catchphrase,
section-divider, two-column, offerings, stat-row, quote, and page-article
and card-point for the paged formats), not a catalogue. If one fits, read
its doc (`shared/docs/slides/<partial>.md`) and the comment at the top of
the partial, which carry its budget and its traps.

The project may have its own partials too: the folders in `decks.json`
"partials". One with the same name as a tool partial replaces it (the
project's own outro, say). Use the project's.

If nothing fits, **build the slide new**. `shared/docs/slides/INSPIRATION.md`
describes many kinds of slide (agenda, team, roadmap, terminal, timeline, …)
and what makes each work. Copy the shape of the closest example, write the
markup in the deck and its CSS in `shared/project.css`, the project's own
stylesheet. Read `shared/docs/slides/LESSONS.md` before writing that CSS.

**In a decks repo** (`decks.json` `"mode": "decks"`: the design comes from
another repo), that CSS goes in **`shared/local.css`** instead: `project.css`
is the design's there. A new partial still goes in one of the design's
partial folders. `npx decks design contribute` sends both back to the
design; mention that in your report. If `decks.json` has `"extend": false`,
build only from what the design has, and say what was missing.
For a build, a link, sub-slides, speaker notes or anything else that
moves, `shared/docs/slides/TECHNIQUES.md` has the exact markup and its
trap. The worked examples on GitHub (a consultancy deck, an A4 report:
https://github.com/umage-ai/decks/tree/main/examples) show mechanics to borrow; match the deck you are adding to, not
the example's look.
If the layout will come back, offer to save it as a partial in the
project's partials folder, with invented example content and a comment that
says what it is for, how it grows and where it breaks — that is how the
project gets more valuable with every deck.

Browse the partials with `npx decks library`, then `/slide-library/` in the
studio.

## What to do

1. **Locate the deck's `index.html`.** If the user did not name one and
   there is only one deck, use it; otherwise ask. Make sure the studio is
   serving it (`npx decks studio <deck> --open`), so the person watches the
   slide arrive.
2. **Take the partial's `<section>…</section>`**, or write a new one.
3. **Place it.** By default immediately before the outro, so the deck still
   ends on it. Honour "at the start", "after the agenda", "before slide 3".
   By convention the cover stays first and the outro last; move them only
   if the user asks.
4. **Paste and write.** Rewrite the copy for the request. Partials are
   written for a deck one folder down (`../shared/…`); in a deeper deck add
   a `../` to each. Any text you leave as the partial's example copy gets
   `data-draft` (and the `<section>` `data-draft="<partial>"`) — exactly
   what **+ Slide** (+) in the studio does — so it is flagged and listed by
   `decks check` instead of being presented by accident.
5. **People and logos**: names, roles, portraits, figures and contact
   details come from the project's own record (`brand/BRAND.md` if it
   exists, its `CLAUDE.md` / `AGENTS.md`) and its image folders — never
   invented.
6. **Mind the review notes.** Redline notes on a slide with an `id` follow
   it; notes keyed `#slide-N` stay with position N, so after an insert the
   ones past it sit one slide early — say so when you hand back.

## Guardrails

- **Never touch `shared/` except `shared/project.css`** and, for a slide
  that needs behaviour, `shared/project.js` (`shared/local.css` /
  `local.js` in a decks repo). The rest belongs to the tool and `decks
  update` replaces it; those are the project's, and `decks update` leaves
  them alone. A runtime goes through `window.decks` and shows the finished
  state in print and the overview (DECKS.md, "Your own runtime").
- **No inline styles.** Compose with the existing classes, or add a class
  to `shared/project.css`. Colours through tokens only.
- **Cover first, outro last** is the convention. **+ Slide** keeps the
  outro last too.
- **Check both surfaces** for anything new: `T` flips the deck in place.

## Output expectations

After adding a slide:
- look at it: `npx decks shoot <deck> --slides N --theme both` (into
  `<deck>/screenshots/`), and read the PNGs — content past 720px is cut off
  silently;
- say which partial was used (or that the slide was built new, and what
  went into `shared/project.css`) and where it went (slide number, 1-based);
- mention any `data-draft` texts left, and that anything else can be pinned
  with **C** in the open deck.
