/* ============================================================
   This repo's additions to its design's runtime
   ------------------------------------------------------------
   OWNED BY THE PROJECT, like local.css: `decks init` writes it once and
   `decks update` never touches it. scripts.js loads it right after
   project.js.

   It matters in a repo whose design comes from another repo
   (decks.json "mode": "decks"): there project.js belongs to the design,
   so behaviour a slide needs that the design does not have goes here,
   through the same window.decks hooks (see project.js and "Your own
   runtime: project.js" in shared/docs/DECKS.md).
   `npx decks design contribute` sends it back to the design, where it
   joins its project.js. Elsewhere it stays empty: write in project.js.
   ============================================================ */
