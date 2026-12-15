/* ============================================================
   This project's own slide runtime
   ------------------------------------------------------------
   OWNED BY THE PROJECT, like project.css: `decks init` writes it once and
   `decks update` never touches it. scripts.js loads it in every deck,
   after its own runtimes (then shared/local.js), and `decks package`
   ships it. Empty, it costs one small request and does nothing.

   This is where behaviour a slide needs goes, when the engine does not
   have it: a live background on the title slide, a lightbox, a timer, a
   marquee. Its CSS goes in project.css. Hook in through window.decks
   ("Your own runtime: project.js" in shared/docs/DECKS.md):

     decks.ready(function (Reveal) { … });      // once, the deck laid out
     decks.slide(function (slide, previous) { … });   // the slide on screen
     decks.overview(function (open) { … });     // the overview grid
     decks.print, decks.showAll()               // finished state: no motion

   The rules that keep it working everywhere:

   · Print and the overview grid show every slide FINISHED. When
     decks.print is true (?print-pdf) or decks.showAll() is, draw the end
     state and start nothing that moves; in print, ready() runs after
     Reveal's PDF layout, with each section inside a .pdf-page (select
     `.reveal section`, not `.slides > section`). If ready() has async
     work to finish first, return a Promise: decks pdf / shoot / check
     wait for it (up to 10s).
   · Hook in by class, never by slide number: decks are reordered.
   · Nothing here may need the network: a package opens offline.
   · While the review overlay is open, html has .umage-reviewing: hold
     still (pause timers and autoplay).
   · decks.receiver is true in the speaker view's preview frames: skip
     anything heavy (WebGL) there.
   ============================================================ */
