/* ============================================================
   decks — the presentation runtime
   Included by every deck. Depends on Reveal.js being initialized
   elsewhere (deck chooses its own Reveal config).
   ============================================================ */

/* ----- Format: what the canvas is — a 16:9 deck, a printed page, a card -----
   A deck has three independent choices: its surface (data-theme), its brand
   (data-brand) and its FORMAT (data-format on <html>). No data-format means
   "deck" — 1280x720, presented one slide at a time — and for a deck NOTHING
   in this block, or in any runtime it gates, does anything at all. Every
   presentation in the repo is a deck; this exists so that a handout can live
   beside it without either knowing about the other. See "Formats" in
   shared/docs/DECKS.md.

   A PAGED FORMAT IS FIXED PAGES, NOT FLOWING TEXT. Each <section> is one
   page, laid out by hand like a Publisher document; text never overflows
   onto the next page. A page that is too full is cut at its bottom margin,
   exactly like a slide past its fold.

   THE CANVAS KEEPS ITS 1280px WIDTH ON PAPER. Only the height changes (A4 is
   1280x1810), so the type scale and every component in the slide library
   render on a page exactly as they do on a slide — A4 just has more room
   below. The PDF is then printed at the real paper size by scaling
   (export-pdf.js reads `mm`). Social cards are read on a phone at ~390px,
   so they are drawn on a canvas HALF as wide (640): the same type sizes
   are then twice as large against the card. Their PDF comes out at `px`.

   THREE VIEWS of a paged document (html.paged-<view>):
     pages   the default. Every page stacked on a desk, like Word or
             Publisher, scrolled; Z cycles fit page / page width / actual
             size. Finished state (html.show-all), no animation.
     slides  ?view=slides (or data-view="slides"): Reveal's own one-at-a-time
             view at the format's size, animations and all — presenting a
             story card on a phone, and what check.js and shoot.js measure.
     print   ?print-pdf, as for a deck.
   ?format=<name> on the URL previews any deck in another format without
   touching the file, the same way ?brand does. */
var UMAGE_FORMATS = {
  'deck':             { w: 1280, h: 720,  kind: 'deck',   label: 'Presentation 16:9' },
  'a4':               { w: 1280, h: 1810, kind: 'paper',  mm: [210, 297],     label: 'A4 portrait' },
  'a4-landscape':     { w: 1280, h: 905,  kind: 'paper',  mm: [297, 210],     label: 'A4 landscape' },
  'a3':               { w: 1280, h: 1810, kind: 'paper',  mm: [297, 420],     label: 'A3 portrait' },
  'a3-landscape':     { w: 1280, h: 905,  kind: 'paper',  mm: [420, 297],     label: 'A3 landscape' },
  'letter':           { w: 1280, h: 1656, kind: 'paper',  mm: [215.9, 279.4], label: 'US Letter portrait' },
  'letter-landscape': { w: 1280, h: 989,  kind: 'paper',  mm: [279.4, 215.9], label: 'US Letter landscape' },
  'carousel':         { w: 640,  h: 800,  kind: 'social', px: [1080, 1350],   label: 'LinkedIn carousel 4:5' },
  'square':           { w: 640,  h: 640,  kind: 'social', px: [1080, 1080],   label: 'Social post 1:1' },
  'story':            { w: 540,  h: 960,  kind: 'social', px: [1080, 1920],   label: 'Phone 9:16' },
};
/* What the MARKUP said, for the editor — like UMAGE_DECK_BRAND. */
var UMAGE_DECK_FORMAT = document.documentElement.getAttribute('data-format') || 'deck';
var UMAGE_FORMAT = (function initFormat() {
  var root = document.documentElement;
  var q = null, v = null;
  try {
    var sp = new URLSearchParams(location.search);
    q = sp.get('format');
    v = sp.get('view');
  } catch (e) { /* old browser */ }
  if (q && UMAGE_FORMATS[q]) {
    if (q === 'deck') root.removeAttribute('data-format');
    else root.setAttribute('data-format', q);
  }
  var name = root.getAttribute('data-format') || 'deck';
  if (!UMAGE_FORMATS[name]) {
    console.warn('[umage] unknown data-format="' + name + '" — showing it as a deck');
    name = 'deck';
  }
  var f = { name: name, view: 'slides' };
  for (var k in UMAGE_FORMATS[name]) f[k] = UMAGE_FORMATS[name][k];
  // A PRESENTATION. Nothing below this line runs for a deck.
  if (f.kind === 'deck') return f;

  var print = /print-pdf/gi.test(location.search);
  f.view = print ? 'print' : ((v || root.getAttribute('data-view')) === 'slides' ? 'slides' : 'pages');
  root.classList.add('paged', 'paged-' + f.view);
  root.setAttribute('data-format-kind', f.kind);
  root.style.setProperty('--page-w', f.w + 'px');
  root.style.setProperty('--page-h', f.h + 'px');
  // A document shows its finished state; only the slides view animates.
  if (f.view !== 'slides') root.classList.add('show-all');
  if (typeof Reveal !== 'undefined' && Reveal.configure) {
    var cfg = {
      width: f.w, height: f.h, center: false,
      // Reveal swaps to its own scroll view under 435px. A page keeps ours.
      scrollActivationWidth: null,
    };
    if (f.view !== 'slides') {
      cfg.fragments = false;
      cfg.transition = 'none';
      cfg.backgroundTransition = 'none';
    }
    if (f.view === 'pages') {
      // The stack is laid out by styles.css and umagePages(), not by Reveal:
      // every page displayed, none scaled by Reveal, scrolling not swiping.
      cfg.disableLayout = true;
      cfg.viewDistance = 9999;
      cfg.mobileViewDistance = 9999;
      cfg.overview = false;
      cfg.touch = false;
    }
    Reveal.configure(cfg);
  }
  return f;
})();
function umagePaged() { return UMAGE_FORMAT.kind !== 'deck'; }

/* ----- Kiosk: seconds per slide, for a deck that runs itself -----
   data-kiosk="12" on <html> turns a deck into a loop for a stand or a
   reception screen: Reveal's autoSlide every 12 seconds (a slide's own
   data-autoslide="ms" overrides), round and round. ?kiosk or ?kiosk=8 on the
   URL previews it without touching the file; ?kiosk=0 turns it off. 0 when
   off. Never in print, in the speaker view's own frames, or in a paged
   document's page view (one page at a time, ?view=slides, does run). The
   runner is initKiosk, at the end of this file. */
var UMAGE_KIOSK = (function () {
  var v = document.documentElement.getAttribute('data-kiosk');
  try {
    var q = new URLSearchParams(location.search).get('kiosk');
    if (q !== null) v = q === '' ? '12' : q;
  } catch (e) { /* old browser: the markup decides */ }
  var s = parseFloat(v);
  if (!(s > 0) || /print-pdf|receiver/i.test(location.search)) return 0;
  if (umagePaged() && UMAGE_FORMAT.view !== 'slides') return 0;
  return s;
})();

/* ----- ?present: a live talk, nothing else -----
   tools/present.js opens a deck with ?present for an online meeting. The
   review editor's keys stay slide keys (no E / C / K / A / D / comma), and
   live reload is off, so a save in the repo cannot reload the slide that is
   on everybody's screen. See docs/presenting-online.md. */
var UMAGE_PRESENT = new URLSearchParams(window.location.search).has('present');

/* ----- The frameless viewer: what a window without a frame needs -----
   `decks present --frameless` opens the deck in the viewer (tools/lib/
   viewer.js): a borderless native window that injects Neutralino's client
   library. With no title bar there is nothing to drag and no close button,
   so the top 24px of the window become a drag handle (invisible, above the
   slide) and Q closes the window. Nothing happens in a browser. */
(function initViewer() {
  if (!window.NL_PORT) return;   // the viewer's injected globals: not in a browser
  if (typeof window.Neutralino === 'undefined') {
    // The viewer serves its client library at the root of its own server.
    var s = document.createElement('script');
    s.src = '/neutralino.js';
    s.onload = setUp;
    document.head.appendChild(s);
  } else setUp();
})();
function setUp() {
  try { window.Neutralino.init(); } catch (e) { return; }
  var bar = document.createElement('div');
  bar.id = 'umage-viewer-drag';
  bar.setAttribute('aria-hidden', 'true');
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:24px;z-index:2147483646;cursor:move;';
  document.body.appendChild(bar);
  window.Neutralino.window.setDraggableRegion(bar).catch(function () { /* an older viewer: no dragging */ });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'q' || e.key === 'Q') && !e.ctrlKey && !e.metaKey && !e.altKey) window.Neutralino.app.exit();
  }, true);
}

/* ----- Print export: ?print-pdf renders every slide in its final state -----
   Reveal's PDF layout (?print-pdf in the URL) lays all slides out at
   once and never fires slidechanged, so the animation runtimes below
   would leave .auto-reveal content invisible. Flag the document and let each runtime opt out;
   styles.css (html.print-export rules) pins the final visual state. */
var UMAGE_PRINT_EXPORT = /print-pdf/gi.test(window.location.search);
/* EACH SLIDE'S PADDING AS THE LIVE DECK HAS IT, read now — before Reveal's
   print layout moves every section into a .pdf-page and its print sheet
   zeroes padding with !important. Without this the print pass could only
   put back one house padding (2rem 3rem) on every slide, so a layout with
   its own spacing (a header band 60px down, a full-bleed cover) rode up or
   gained a frame on paper. A slide in a vertical stack sits inside its
   parent's padding, so the parent's is added to its own. */
var UMAGE_LIVE_PAD = UMAGE_PRINT_EXPORT ? (function () {
  var map = new Map();
  var px = function (s) { var c = getComputedStyle(s); return [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat); };
  document.querySelectorAll('.reveal .slides > section').forEach(function (top) {
    var own = px(top);
    var kids = top.querySelectorAll(':scope > section');
    if (!kids.length) { map.set(top, own); return; }
    kids.forEach(function (k) { var p = px(k); map.set(k, p.map(function (v, i) { return v + own[i]; })); });
  });
  return map;
})() : null;
if (UMAGE_PRINT_EXPORT) {
  document.documentElement.classList.add('print-export');
  /* .show-all means "every slide, in its finished state" — see the class's own
     note below. Print is one of the two things that need it. */
  document.documentElement.classList.add('show-all');
  // Cap every slide to a single PDF page. Reveal measures flattened
  // print-layout heights, which can run a few px past 720 for slides
  // that rely on overflow masking live — and
  // without the cap those slides are given a second, mostly-black page.
  if (typeof Reveal !== 'undefined' && Reveal.configure) {
    // pdfSeparateFragments defaults to TRUE, which gives every fragment its
    // own page: a diagram built in steps turned into eleven nearly
    // identical pages, and a handover PDF wants the finished diagram, not the
    // eleven builds that got there. Off, every fragment lands visible on one
    // page — the same thing html.print-export already does for .auto-reveal,
    // which is why this never came up before fragments were used.
    Reveal.configure({ pdfMaxPagesPerSlide: 1, pdfSeparateFragments: false });
  }
  // Reveal vertically centres each print slide with an inline `top`.
  // styles.css flips the slides from absolute to relative positioning
  // (Chromium's print pipeline silently drops grid/flex/SVG content
  // inside absolutely-positioned boxes), but a relative `top` is a
  // paint-time shift that the printer clips at the slide's unshifted
  // box — cutting the bottom of tall slides. Convert the offset into
  // real layout instead. The outro keeps its own full-height flex
  // frame (styles.css pins it to top: 0), so it opts out.
  if (typeof Reveal !== 'undefined' && Reveal.on) {
    var adjustPrintSlides = function () {
      document.querySelectorAll('.reveal .pdf-page > section').forEach(function (sec) {
        if (sec.classList.contains('slide-outro')) return;
        sec.style.top = '0px';
        // A page is laid out from its top margin down, never centred: it
        // already fills its .pdf-page (min-height in styles.css).
        if (umagePaged()) return;
        // All writes below need inline !important: Reveal's print
        // stylesheet declares margin/padding `0 !important`, and an
        // !important stylesheet rule beats plain inline style.
        // Idempotent: put the live padding back before measuring so re-runs
        // (after fonts settle) start from a clean slate. A section the
        // snapshot missed keeps styles.css's print padding.
        var pad = UMAGE_LIVE_PAD && UMAGE_LIVE_PAD.get(sec);
        ['top', 'right', 'bottom', 'left'].forEach(function (side, i) {
          if (pad) sec.style.setProperty('padding-' + side, pad[i] + 'px', 'important');
          else sec.style.removeProperty('padding-' + side);
        });
        var page = sec.parentElement.clientHeight || 719;
        // Border-box height, NOT scrollHeight — scrollHeight counts
        // absolutely-positioned overflow and would read a slide with
        // a decoration as nearly page-height.
        var h = sec.getBoundingClientRect().height;
        // Slides that overrun the page height (a few do live, where
        // the slide padding quietly absorbs the overflow below the
        // fold) give up their vertical padding before any content is
        // clipped — same graceful degradation the live deck shows.
        if (h > page) {
          sec.style.setProperty('padding-top', '0px', 'important');
          sec.style.setProperty('padding-bottom', '0px', 'important');
          h = sec.getBoundingClientRect().height;
        }
        // Centre by measured height (Reveal's own `top` is based on a
        // measurement that can run short for these flattened slides).
        // A deck set to center: false is laid out from the top live, so
        // it prints from the top too.
        var m = Reveal.getConfig().center === false ? 0 : Math.max(0, Math.floor((page - h) / 2));
        sec.style.setProperty('margin-top', m + 'px', 'important');
      });
    };
    Reveal.on('pdf-ready', function () {
      // Measurements are only valid once the webfont is actually
      // applied. pdf-ready often beats it, and document.fonts.ready
      // can resolve before a lazily-started load — so run now, and
      // keep re-running until fonts.status reports loaded (the
      // exporter's own readiness gate requires the same, so the final
      // pass always lands before printing).
      adjustPrintSlides();
      if (document.fonts) {
        document.fonts.ready.then(adjustPrintSlides);
        var tries = 0;
        var poll = setInterval(function () {
          tries++;
          if (document.fonts.status === 'loaded' || tries > 100) {
            clearInterval(poll);
            adjustPrintSlides();
          }
        }, 100);
      }
    });
  }
}

/* ----- Brand: which theme the deck wears -----
   A theme is shared/themes/<name>/theme.css: palette, type, wordmark and a
   few layout knobs (see "Themes" in shared/docs/DECKS.md). The project's
   default (shared/theme.css) is always loaded — styles.css imports it — so
   a deck with no data-brand needs nothing. Another brand is data-brand="<name>" on <html> PLUS a
   <link> to its theme.css after styles.css, both written by Settings (,)
   in the studio.

   This block does two things:
   · ?brand=<name> on the URL previews a theme without touching the file —
     the slide library under ?brand=<theme> is how a partial is checked in a
     brand it was not drawn in. ?brand=<the default theme> strips the brand
     sheet.
   · A safety net: data-brand naming a theme the markup forgot to link gets
     its sheet injected, so the deck is still right, just a frame late.
     check.js fails that deck anyway — late is a flash on screen and a race
     in print.
   UMAGE_DECK_BRAND keeps what the MARKUP said, for the editor, the same way
   UMAGE_DECK_THEME does for the surface. */
/* The default theme is the project's: shared/theme.css imports it, and it
   declares its name as --default-theme. Read once, here, before anything below
   decides by brand. */
var UMAGE_SHARED_BASE = (document.currentScript && document.currentScript.src || '').replace(/[^\/]*$/, '');
var UMAGE_DEFAULT_BRAND = (function () {
  try { return getComputedStyle(document.documentElement).getPropertyValue('--default-theme').trim().replace(/^["']|["']$/g, '') || 'default'; }
  catch (e) { return 'default'; }
})();
var UMAGE_DECK_BRAND = document.documentElement.getAttribute('data-brand') || UMAGE_DEFAULT_BRAND;
var UMAGE_BRAND = (function initBrand() {
  var root = document.documentElement;
  var base = UMAGE_SHARED_BASE;
  var q = null;
  try { q = new URLSearchParams(location.search).get('brand'); } catch (e) { /* old browser */ }
  if (q && /^[a-z0-9-]+$/.test(q)) {
    if (q === UMAGE_DEFAULT_BRAND) root.removeAttribute('data-brand');
    else root.setAttribute('data-brand', q);
  }
  var brand = root.getAttribute('data-brand') || UMAGE_DEFAULT_BRAND;
  var sheets = Array.prototype.slice.call(
    document.querySelectorAll('link[rel="stylesheet"][href*="themes/"]'))
    .filter(function (l) { return /themes\/[\w-]+\/theme\.css/.test(l.getAttribute('href')); });
  var has = false;
  sheets.forEach(function (l) {
    if (l.getAttribute('href').indexOf('themes/' + brand + '/theme.css') >= 0) has = true;
    else if (q) l.parentNode.removeChild(l);   // a preview replaces the deck's own brand
  });
  if (brand !== UMAGE_DEFAULT_BRAND && !has && base) {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = base + 'themes/' + brand + '/theme.css';
    document.head.appendChild(link);
    window.UMAGE_BRAND_SHEET = link;   // still loading: whatever reads the theme's knobs waits for it
  }
  return brand;
})();

/* ----- Review keys: E edits text, C comments, K sketches, D switches deck, + adds a slide, "," settings -----
   Reviewing is Redline's overlay (github.com/umage-ai/redline), which the
   studio adds to every deck it serves when it finds a Redline checkout
   (<script data-redline-client>, never in the file), with our deck tools
   as its extension (shared/redline.ext.js, shared/redline/). No overlay on
   the page — opened from disk, any other server, a package — and these
   keys do nothing. Everything the tools need from this file is below:

   · THE SLIDES AS PARSED. srcEls is every element under .slides in document
     order, captured here, before any runtime below clones, swaps or inserts
     anything. That order is what Settings and + Slide line up against
     index.html's start tags to find a slide in the source
     (shared/redline/source.js) — capture it any later and anything a
     runtime cloned or moved reads as source.

   Local only: file:// and localhost. Off in print, in a packaged deck, and
   while presenting (?present). */
(function initReviewHook() {
  if (UMAGE_PRINT_EXPORT || UMAGE_PRESENT) return;
  if (document.documentElement.hasAttribute('data-package')) return;
  var local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (!local) return;
  var slides = document.querySelector('.reveal .slides');
  if (!slides || typeof Reveal === 'undefined' || !Reveal.addKeyBinding) return;
  window.umageReview = { srcEls: Array.prototype.slice.call(slides.querySelectorAll('*')) };
  var redline = function () { return !!document.querySelector('script[data-redline-client]'); };
  var told = false;
  // The API arrives through window.redlineExtensions (queued until the overlay has booted).
  function review(mode) {
    if (!redline()) {
      if (!told) console.info('umage: review keys need the studio with Redline — node tools/studio.js');
      told = true;
      return;
    }
    var rl = { edit: 'text', comment: 'comment', sketch: 'sketch' }[mode];
    (window.redlineExtensions = window.redlineExtensions || []).push(function (api) {
      if (rl) return api.setMode(rl);
      api.open();
      window.umageRedlinePending = mode;   // shared/redline.ext.js picks it up
      if (window.umageRedlineDeck) window.umageRedlineDeck.pending();
    });
  }
  Reveal.addKeyBinding({ keyCode: 69, key: 'E', description: 'Review: edit text in place' }, function () { review('edit'); });
  Reveal.addKeyBinding({ keyCode: 67, key: 'C', description: 'Review: leave a note for the next AI pass' }, function () { review('comment'); });
  Reveal.addKeyBinding({ keyCode: 68, key: 'D', description: 'Review: switch to another deck' }, function () { review('switch'); });
  Reveal.addKeyBinding({ keyCode: 188, key: ',', description: 'Review: deck and slide settings' }, function () { review('settings'); });
  // + (the key beside 0 on most layouts, and the numpad's): A is the agent's.
  Reveal.addKeyBinding({ keyCode: 187, key: '+', description: 'Review: add a slide from the library' }, function () { review('add'); });
  Reveal.addKeyBinding({ keyCode: 107, key: '+', description: 'Review: add a slide from the library' }, function () { review('add'); });
  // K replaces Reveal's vim-style "up" on this one key; nothing in a deck
  // uses vertical navigation by K, and the arrows still do it.
  Reveal.addKeyBinding({ keyCode: 75, key: 'K', description: 'Review: sketch what you want over the slide' }, function () { review('sketch'); });
})();

/* ----- .show-all: every slide at once, in its finished state -----
   TWO SITUATIONS NEED THE SAME THING and used to know about only one of them.

   Every fade-in and every stepped diagram in this system is keyed to the
   ACTIVE slide: .auto-reveal starts at opacity 0 and the runtime adds
   .visible to the current slide's items only — clearing every other slide's
   as it goes — and Reveal hides fragments it has not stepped to yet. That is
   right while presenting and wrong the moment more than one slide is on
   screen.

   Print was the first case and got handled. THE OVERVIEW GRID (Escape) is the
   second and did not: it showed 78 of 80 auto-reveal elements at opacity 0 and
   all 11 fragments hidden, so the grid was a page of empty outlined
   rectangles — including the slide you were standing on. As a way to find a
   slide mid-talk that is worse than useless.

   So the "finished state" rules in styles.css now key on html.show-all rather
   than on html.print-export, and print adds both. Add a new time-keyed
   animation and you write ONE override for it, not one per situation and not
   one you discover is missing a year later.

   print-export keeps only what is genuinely about paper: the page box, the
   static wordmark, the per-page surface. */
(function initShowAll() {
  if (UMAGE_PRINT_EXPORT) return;   // already on, permanently
  if (typeof Reveal === 'undefined' || !Reveal.on) return;
  const root = document.documentElement;
  Reveal.on('overviewshown', () => root.classList.add('show-all'));
  Reveal.on('overviewhidden', () => root.classList.remove('show-all'));
  if (Reveal.isOverview && Reveal.isOverview()) root.classList.add('show-all');
})();

/* ----- The page view: every page of a paged document, stacked on a desk -----
   Only for a paged format in its default view (UMAGE_FORMAT.view 'pages');
   a deck never gets here. Reveal is configured with disableLayout, so it
   neither scales nor hides anything: styles.css stacks the sections inside
   .slides, and this sizes the stack with CSS zoom and keeps Reveal's idea of
   the current slide in step with what is on screen.

   WHY NOT REVEAL'S OWN SCROLL VIEW. It re-parents every section into
   wrappers (so every `.slides > section` rule silently stops matching, the
   trap print already taught us), maps scroll position to slide index
   proportionally (G to page 4 of 8 lands half a page off), and makes
   fragments scroll-triggered. Here the DOM stays exactly as parsed, which
   is what the review editor's source alignment depends on.

   THE CURRENT PAGE is the one under a line 40% down the window. Scrolling
   moves it and fires Reveal's slidechanged, so the editor, its notes panel
   and G all follow; navigating with a key moves the page to the top.

   ZOOM, cycled with Z: fit page (the whole page in the window), page width,
   and actual size (paper at 96 CSS px per inch; a social card at its
   canvas size). Held in sessionStorage, like T. */
(function umagePages() {
  if (UMAGE_FORMAT.view !== 'pages') return;
  if (typeof Reveal === 'undefined' || !Reveal.on) return;
  var root = document.documentElement;
  var f = UMAGE_FORMAT;
  var ZOOMS = ['page', 'width', 'actual'];
  var LABEL = { page: 'Fit page', width: 'Page width', actual: 'Actual size' };
  var GUTTER = 32;   // screen px around and between pages
  var zoom = 'page';
  try { if (ZOOMS.indexOf(sessionStorage.getItem('umage-zoom')) >= 0) zoom = sessionStorage.getItem('umage-zoom'); } catch (e) { /* default */ }
  var scroller = null, bar = null, fromScroll = false, raf = 0;

  function scale() {
    var vw = scroller.clientWidth, vh = scroller.clientHeight;
    if (zoom === 'width') return Math.max(0.1, (vw - 2 * GUTTER) / f.w);
    if (zoom === 'actual') return f.mm ? f.mm[0] / 25.4 * 96 / f.w : 1;
    return Math.max(0.1, Math.min((vw - 2 * GUTTER) / f.w, (vh - 2 * GUTTER) / f.h));
  }

  function layout() {
    var s = scale();
    root.style.setProperty('--page-zoom', String(s));
    // In deck px, so the gap reads the same on screen at every zoom.
    root.style.setProperty('--page-gap', (GUTTER / s) + 'px');
    renderBar();
  }

  /* Reveal marks every slide but the current one inert, which here would
     leave every page but one unclickable — and the editor works by click. */
  function uninert() {
    // Every page, backups too: getSlides() leaves out uncounted ones.
    document.querySelectorAll('.reveal .slides section').forEach(function (s) {
      if (s.hasAttribute('inert')) s.removeAttribute('inert');
      if (s.hasAttribute('hidden')) s.removeAttribute('hidden');
      s.removeAttribute('aria-hidden');
    });
  }

  function pageAt() {
    var top = scroller.getBoundingClientRect().top + scroller.clientHeight * 0.4;
    var slides = Reveal.getSlides(), best = null, dist = Infinity;
    for (var i = 0; i < slides.length; i++) {
      var r = slides[i].getBoundingClientRect();
      if (r.top <= top && r.bottom >= top) return slides[i];
      var d = Math.min(Math.abs(r.top - top), Math.abs(r.bottom - top));
      if (d < dist) { dist = d; best = slides[i]; }
    }
    return best;
  }

  function scrollTo(section) {
    if (!section) return;
    var r = section.getBoundingClientRect(), sr = scroller.getBoundingClientRect();
    scroller.scrollTop += r.top - sr.top - GUTTER;
  }

  function onScroll() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var s = pageAt();
      if (!s || s === Reveal.getCurrentSlide()) return;
      var i = Reveal.getIndices(s);
      fromScroll = true;
      try { Reveal.slide(i.h, i.v); } finally { fromScroll = false; }
    });
  }

  function renderBar() {
    if (!bar) return;
    var all = Reveal.getSlides(), cur = Reveal.getCurrentSlide();
    bar.querySelector('.pv-page').textContent = 'Page ' + (all.indexOf(cur) + 1) + ' of ' + all.length;
    // As a word processor counts it: 100% is the real paper size.
    var actual = f.mm ? f.mm[0] / 25.4 * 96 / f.w : 1;
    bar.querySelector('.pv-zoom').textContent = LABEL[zoom] + ' · '
      + Math.round(parseFloat(root.style.getPropertyValue('--page-zoom')) / actual * 100) + '%';
  }

  function cycleZoom() {
    var keep = Reveal.getCurrentSlide();
    zoom = ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length];
    try { sessionStorage.setItem('umage-zoom', zoom); } catch (e) { /* session only */ }
    layout();
    scrollTo(keep);
  }

  function start() {
    // The viewport scrolls, not .reveal — Reveal resets .reveal's scrollTop
    // to 0 every second outside its own scroll view.
    scroller = document.querySelector('.reveal-viewport') || document.body;
    bar = document.createElement('div');
    bar.className = 'umage-pagebar';
    bar.innerHTML = '<span class="pv-format"></span><span class="pv-page"></span><button type="button" class="pv-zoom" title="Zoom (Z)"></button>';
    bar.querySelector('.pv-format').textContent = f.label;
    bar.querySelector('.pv-zoom').addEventListener('click', cycleZoom);
    document.body.appendChild(bar);
    uninert();
    layout();
    // Arriving on #/3 (a reload, a link) shows that page, not page 1.
    if (Reveal.getIndices().h || Reveal.getIndices().v) scrollTo(Reveal.getCurrentSlide());
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { var keep = Reveal.getCurrentSlide(); layout(); scrollTo(keep); });
    if (window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe(scroller);
    Reveal.on('slidechanged', function (e) {
      uninert();
      if (!fromScroll) scrollTo(e.currentSlide);
      renderBar();
    });
    Reveal.addKeyBinding({ keyCode: 90, key: 'Z', description: 'Zoom: fit page / page width / actual size' }, cycleZoom);
    window.umagePages = { layout: layout, zoom: function (z) { if (ZOOMS.indexOf(z) >= 0) { zoom = z; layout(); } return zoom; } };
  }

  if (Reveal.isReady && Reveal.isReady()) start();
  else Reveal.on('ready', start);
})();

/* ----- The folio: wordmark, running title and page number on every page -----
   The master page of a paper format, in every view including print: a
   .page-folio is appended to each page at load, so a deck's markup never
   carries one and the numbers can never be stale. Paper only — social cards
   write their own counter, since a carousel card is designed whole.

   Not on a page marked data-folio="off" (covers, back pages), nor on the
   .slide-cover / .slide-outro anchors. Those still COUNT: the first content
   page after a cover is page 2, as in any printed document. The running
   title is data-folio="…" on <html>, optional. Styling: .page-folio. */
(function umageFolio() {
  if (UMAGE_FORMAT.kind !== 'paper') return;
  if (typeof Reveal === 'undefined' || !Reveal.on) return;
  function stamp() {
    var all = Reveal.getSlides();
    var title = document.documentElement.getAttribute('data-folio') || '';
    all.forEach(function (s, i) {
      if (s.querySelector(':scope > .page-folio')) return;
      if (s.getAttribute('data-folio') === 'off'
        || s.classList.contains('slide-cover') || s.classList.contains('slide-outro')) return;
      var el = document.createElement('div');
      el.className = 'page-folio';
      el.setAttribute('aria-hidden', 'true');
      ['page-folio-mark', 'page-folio-title', 'page-folio-no'].forEach(function (c) {
        var span = document.createElement('span');
        span.className = c;
        el.appendChild(span);
      });
      el.children[1].textContent = title;
      el.children[2].textContent = (i + 1) + ' / ' + all.length;
      s.appendChild(el);
    });
  }
  if (Reveal.isReady && Reveal.isReady()) stamp();
  else Reveal.on('ready', stamp);
})();

/* ----- Light and dark: a deck default, per-slide exceptions, T to flip -----

   THREE INPUTS, RESOLVED IN THIS ORDER, highest first:

     1. The session override — what T last set. Held in sessionStorage so a
        live-reload mid-talk does not throw away the surface you are actually
        presenting on. It is a hard pin: while it is set, per-slide marks are
        ignored, because someone pressing T in a bright room wants the WHOLE
        deck to follow, not to keep flickering back on the four slides that
        carry an exception.
     2. The active slide's own data-theme, for the slide that deliberately
        goes against the grain — a dark diagram in a paper deck.
     3. The deck default: data-theme on <html> in the deck's own markup.
        Authored, not computed, and read once at load so the runtime's own
        writes to <html> cannot be mistaken for it later. In print,
        data-print-theme on <html> takes its place when set — a dark deck
        handed over as a paper PDF. Slides with their own data-theme keep
        it on paper too; the print default only replaces the deck's.

   T cycles override → light → dark → off, so the third press hands the deck
   back to its markup rather than leaving it pinned. Registered through
   Reveal.addKeyBinding, which puts it in the ? help overlay for free.

   WHY <html> AND NOT THE SECTION. The tokens would resolve either way, but
   the slide background, the viewport behind it and the paper grain all live
   outside the section. Stamping the root is the only way the surface changes
   rather than just the type on it. Slides keep their own data-theme in the
   markup anyway — that is what makes a per-slide exception work with no JS
   at all, and what this reads in step 2.

   PRINT IS A SEPARATE PROBLEM. Reveal's print layout lays every slide out at
   once, so there is no "active slide" and no keyboard. stampPrintThemes walks
   the pages instead and marks each with its own slide's answer, which is what
   the .pdf-page background rules in styles.css consume. */
var UMAGE_THEMES = ['light', 'dark'];
var UMAGE_THEME_KEY = 'umage-theme';
/* Read before anything writes to the root. */
var UMAGE_DECK_THEME = (function () {
  var root = document.documentElement;
  var print = UMAGE_PRINT_EXPORT && root.getAttribute('data-print-theme');
  if (UMAGE_THEMES.indexOf(print) >= 0) return print;
  var own = root.getAttribute('data-theme');
  return UMAGE_THEMES.indexOf(own) >= 0 ? own : 'dark';
})();

(function initTheme() {
  var root = document.documentElement;

  function override(next) {
    try {
      if (next === undefined) {
        var v = sessionStorage.getItem(UMAGE_THEME_KEY);
        return UMAGE_THEMES.indexOf(v) >= 0 ? v : null;
      }
      next ? sessionStorage.setItem(UMAGE_THEME_KEY, next)
           : sessionStorage.removeItem(UMAGE_THEME_KEY);
    } catch (e) { /* private mode / file:// — the deck default still stands */ }
    return next || null;
  }

  /* The answer for one slide, ignoring the session override. A slide's own
     surface sits in data-theme-own while T pins the deck (pinSlides). */
  function slideTheme(section) {
    var own = section && (section.getAttribute('data-theme-own') || section.getAttribute('data-theme'));
    return UMAGE_THEMES.indexOf(own) >= 0 ? own : UMAGE_DECK_THEME;
  }

  /* T IS A HARD PIN, AND THE SLIDE'S OWN data-theme HAD TO FOLLOW IT. Writing
     the pin to <html> was not enough: a section carrying data-theme="dark"
     is a dark island in the theme's CSS ([data-theme="light"]
     [data-theme="dark"]), so on paper it kept white ink on the paper
     background, all but invisible. While pinned, every slide with a surface of
     its own takes the pin, its own value parked in data-theme-own; unpinned,
     it gets it back. Only slides: a depicted phone (an element inside one)
     stays dark on paper, as it should. */
  function pinSlides(pin) {
    document.querySelectorAll('.reveal .slides section[data-theme], .reveal .slides section[data-theme-own]').forEach(function (s) {
      if (pin) {
        if (!s.hasAttribute('data-theme-own')) s.setAttribute('data-theme-own', s.getAttribute('data-theme'));
        s.setAttribute('data-theme', pin);
      } else if (s.hasAttribute('data-theme-own')) {
        s.setAttribute('data-theme', s.getAttribute('data-theme-own'));
        s.removeAttribute('data-theme-own');
      }
    });
  }

  function apply() {
    var section = typeof Reveal !== 'undefined' && Reveal.getCurrentSlide
      ? Reveal.getCurrentSlide() : null;
    var pin = override();
    pinSlides(pin);
    // A page that goes against the grain carries its own surface on the
    // section; in the page view every page is on screen at once, so the root
    // keeps the document's default rather than following the current page.
    var theme = pin || (UMAGE_FORMAT.view === 'pages' ? UMAGE_DECK_THEME : slideTheme(section));
    if (root.getAttribute('data-theme') === theme) return;
    root.setAttribute('data-theme', theme);
    /* Canvas-drawn ambience reads its colours from CSS once, not per frame. */
    window.dispatchEvent(new CustomEvent('umage:theme', { detail: { theme: theme } }));
  }

  /* Every page carries its own slide's surface, so a deck that changes theme
     mid-way prints that way instead of taking whatever <html> last held.
     Reveal's print layout also copies the VIEWPORT's background inline onto
     every .pdf-page, and inline beats the per-page rule in styles.css: a
     page against the grain got its own ink on the document's surface (paper
     type on black). Drop the copy; the stylesheet paints the same surface
     for every page that is not against the grain. */
  function stampPrintThemes() {
    document.querySelectorAll('.reveal .pdf-page').forEach(function (page) {
      var section = page.querySelector('section');
      page.setAttribute('data-theme', slideTheme(section));
      page.style.removeProperty('background');
    });
  }

  /* The speaker's copy (export-pdf --notes → showNotes=separate-page): Reveal
     puts each slide's notes right after its page, as a bare div with no
     slide reference. Head each with the slide's number and title, and put
     it on paper — it is meant for a printer, whatever the deck's surface.
     The styling is .speaker-notes-pdf in styles.css. */
  function stampPrintNotes() {
    document.querySelectorAll('.reveal .speaker-notes-pdf[data-layout="separate-page"]').forEach(function (notes) {
      var page = notes.previousElementSibling;
      while (page && !page.classList.contains('pdf-page')) page = page.previousElementSibling;
      var section = page && page.querySelector('section[data-umage-no]');
      var head = document.createElement('div');
      head.className = 'notes-pdf-head';
      var no = document.createElement('b');
      if (section) no.textContent = 'Slide ' + section.getAttribute('data-umage-no');
      var title = section && section.querySelector('h1, h2, h3, .eyebrow');
      var t = document.createElement('span');
      t.textContent = title ? title.textContent.replace(/\s+/g, ' ').trim() : '';
      head.appendChild(no);
      head.appendChild(t);
      notes.insertBefore(head, notes.firstChild);
      notes.setAttribute('data-theme', 'light');
    });
  }

  /* The room's names for the two surfaces, not the attribute values. */
  var SURFACE = { light: 'Paper', dark: 'Dark' };

  function toast(theme, note) {
    var el = document.getElementById('umage-theme-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'umage-theme-toast';
      el.className = 'theme-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = '';
    [['tt-key', 'Surface'], ['tt-val', SURFACE[theme] || theme], ['tt-note', note]]
      .forEach(function (part) {
        if (!part[1]) return;
        var span = document.createElement('span');
        span.className = part[0];
        span.textContent = part[1];
        el.appendChild(span);
      });
    /* Restart the fade even if the last one has not finished. */
    el.classList.remove('is-up');
    void el.offsetWidth;
    el.classList.add('is-up');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.classList.remove('is-up'); }, 1100);
  }

  function cycle() {
    var order = [null, 'light', 'dark'];
    var next = order[(order.indexOf(override()) + 1) % order.length];
    override(next);
    apply();
    if (next) toast(next);
    else toast(slideTheme(typeof Reveal !== 'undefined' && Reveal.getCurrentSlide
      ? Reveal.getCurrentSlide() : null), 'deck default');
  }

  apply();   /* before Reveal is ready, so the first paint is already right */

  if (typeof Reveal === 'undefined' || !Reveal.on) return;

  if (UMAGE_PRINT_EXPORT) {
    /* Number the slides NOW, the way the editor and REVIEW.md do (7, 7.2):
       the print layout re-parents every section into a .pdf-page, after
       which Reveal can no longer say where one sat. */
    document.querySelectorAll('.reveal .slides > section').forEach(function (s, h) {
      var kids = s.querySelectorAll(':scope > section');
      if (!kids.length) s.setAttribute('data-umage-no', String(h + 1));
      Array.prototype.forEach.call(kids, function (k, v) {
        k.setAttribute('data-umage-no', (h + 1) + (v ? '.' + (v + 1) : ''));
      });
    });
    Reveal.on('pdf-ready', stampPrintThemes);
    Reveal.on('pdf-ready', stampPrintNotes);
    return;   /* no active slide and no keyboard on paper */
  }

  Reveal.on('slidechanged', apply);
  Reveal.on('ready', apply);
  if (Reveal.addKeyBinding) {
    Reveal.addKeyBinding(
      { keyCode: 84, key: 'T', description: 'Light / dark / deck default' },
      cycle);
  }
})();

/* ----- Auto-reveal: elements fade in after slide becomes active -----
   Reads data-auto-reveal-delay (ms) from each .auto-reveal element.
   Multiple elements stagger by their own delay values, so each slide
   controls its own rhythm.

   THE SLIDE CAN SET THE RHYTHM FOR ALL OF ITS ITEMS, which is what any
   slide with more than a handful of them needs. Put on the <section>:
     data-auto-reveal-start  first item's delay      (default 800)
     data-auto-reveal-step   gap between items       (default 800)
   The default pair is right for three or four items that each want to be
   read. It is badly wrong for a table: at 800ms a fifteen-row list takes
   thirteen seconds to finish, the last rows arrive long after the room has
   read the first, and nobody waits. Such a slide sets a step well below the
   fade duration so the rows overlap and arrive as one wave — see
   .proc-list--dense in styles.css, which shortens the fade to match.
   A per-element data-auto-reveal-delay still wins over both. */
(function initAutoReveal() {
  if (UMAGE_PRINT_EXPORT) return; // CSS forces every .auto-reveal visible
  if (typeof Reveal === 'undefined') return;

  let timers = [];
  function clearTimers() {
    timers.forEach(t => clearTimeout(t));
    timers = [];
  }

  function run() {
    clearTimers();
    document.querySelectorAll('.auto-reveal').forEach(el => el.classList.remove('visible'));
    restoreAll();

    const current = Reveal.getCurrentSlide();
    if (!current) return;
    rewind(current);

    const start = parseInt(current.dataset.autoRevealStart, 10);
    const step = parseInt(current.dataset.autoRevealStep, 10);
    const first = Number.isFinite(start) ? start : 800;
    const gap = Number.isFinite(step) ? step : 800;

    const items = current.querySelectorAll('.auto-reveal');
    items.forEach((el, i) => {
      const delay = parseInt(el.dataset.autoRevealDelay, 10);
      const fallback = first + i * gap;
      timers.push(setTimeout(() => {
        el.classList.add('visible');
        countUp(el);
      }, Number.isFinite(delay) ? delay : fallback));
    });
  }

  /* ----- Numbers that count up, riding on the reveal they belong to.
     Put data-count-to on an element (or inside one) that carries
     .auto-reveal, and it counts from data-count-from (default 0) to that
     value as it fades in. Rolling it into the reveal rather than giving it
     its own runtime is deliberate: the ORDER is already correct, and it
     inherits the print story for free — initAutoReveal returns early in
     print, so the markup's own text stands and nothing needs writing back.

     PUT IT ON AN ELEMENT THAT HOLDS ONLY THE DIGITS. Counting writes
     textContent, which destroys child elements — on a .stat-num wrapping a
     .stat-unit span, the unit is wiped on the first frame and returns as
     plain text (full size, full colour) on the last. A bare <span> around
     the number is the fix.

     WRITE THE FINAL VALUE IN THE MARKUP, formatted however it should end up
     ("1,040", "40"). It is cached on first sight and restored verbatim, so
     the formatting survives and print/overview show the real thing.

     data-count-suffix appends after the number while counting (a "%" or a
     "x" that lives in the same text node); anything in its own element —
     .stat-unit, say — needs nothing. */
  const ease = t => 1 - Math.pow(1 - t, 3);   // easeOutCubic
  const DURATION = 900;

  function counters(root) {
    const list = [];
    if (root.dataset && root.dataset.countTo !== undefined) list.push(root);
    root.querySelectorAll && root.querySelectorAll('[data-count-to]').forEach(e => list.push(e));
    return list;
  }

  /* Every counter in the deck back to its finished text. Called on each run
     so slides that are NOT current always read as finished — which is what
     the overview grid shows, and getting this wrong leaves a grid full of
     zeroes. */
  function restoreAll() {
    document.querySelectorAll('[data-count-to]').forEach(el => {
      if (el.dataset.countFinal === undefined) el.dataset.countFinal = el.textContent;
      el.textContent = el.dataset.countFinal;
    });
  }

  /* Only counters a reveal will count up again: one outside any
     .auto-reveal is never counted, so rewinding it left a "0" on screen. */
  function rewind(slide) {
    counters(slide).filter(el => el.closest('.auto-reveal')).forEach(el => {
      if (el.dataset.countFinal === undefined) el.dataset.countFinal = el.textContent;
      el.textContent = (el.dataset.countFrom || '0') + (el.dataset.countSuffix || '');
    });
  }

  function countUp(el) {
    const list = counters(el);
    if (!list.length) return;
    const specs = list.map(e => ({
      el: e,
      from: parseFloat(e.dataset.countFrom || '0'),
      to: parseFloat(e.dataset.countTo),
      suffix: e.dataset.countSuffix || '',
      final: e.dataset.countFinal,
    })).filter(c => Number.isFinite(c.to));
    if (!specs.length) return;

    const start = performance.now();
    (function tick(now) {
      const p = Math.min(1, (now - start) / DURATION);
      const v = ease(p);
      specs.forEach(c => {
        c.el.textContent = p < 1
          ? Math.round(c.from + (c.to - c.from) * v) + c.suffix
          : c.final;          /* land on the authored text, formatting intact */
      });
      if (p < 1) requestAnimationFrame(tick);
    })(start);
  }

  if (Reveal.isReady && Reveal.isReady()) run();
  else Reveal.on('ready', run);
  Reveal.on('slidechanged', run);
})();

/* ----- The running order: when each block of the deck should end -----
   A block starts at a slide carrying either
     data-end="HH:MM"      it ends at that wall-clock time, or
     data-duration="20"    it lasts that many minutes from where the
                           previous block ended (or from <body
                           data-presentation-start="HH:MM" for the first).
   A fixed data-end wins where both are set and re-anchors the clock, so a
   lunch break that cannot move does not move however long the morning ran.
   Planning in minutes is the usual case: change the start time and every
   end follows.

   Returns the blocks in deck order — { sec, from, end, minutes, fromText,
   endText } with times in minutes after midnight, null where there is no
   clock to count from. The schedule timer below reads it, and so does the
   review editor's settings sheet (its running order and rehearsal). Hidden
   (skipped) slides are already out of the DOM, so they take no time. */
function umageSchedule() {
  const body = document.body;
  const start = body && (body.dataset.presentationStart || body.dataset.workshopStart);
  const mins = s => {
    const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(s || '');
    return m ? +m[1] * 60 + +m[2] : null;
  };
  const fmt = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(((m % 60) + 60) % 60).padStart(2, '0');
  let clock = mins(start);
  const out = [];
  document.querySelectorAll('.reveal .slides section').forEach(sec => {
    if (sec.querySelector('section')) return;   // a vertical stack: its children carry the blocks
    const end = mins(sec.dataset.end);
    const dur = parseFloat(sec.dataset.duration);
    if (end !== null) {
      out.push({ sec, from: clock, end, minutes: clock !== null ? end - clock : null });
      clock = end;
    } else if (dur > 0) {
      out.push({ sec, from: clock, end: clock !== null ? clock + dur : null, minutes: dur });
      if (clock !== null) clock += dur;
    }
  });
  out.forEach(b => {
    b.fromText = b.from !== null ? fmt(b.from) : null;
    b.endText = b.end !== null ? fmt(b.end) : null;
  });
  return out;
}

/* ----- Schedule timer: a subtle wall-clock countdown in the top-left -----
   Each <section> can carry data-end="HH:MM" marking the wall-clock time
   the block is supposed to end, or data-duration="minutes" — see
   umageSchedule above, which turns both into end times. On every
   slidechanged we walk backward through previous siblings until we find a
   block start (so dividers anchor the schedule and content slides
   inherit), parse its end as a Date
   on today's calendar, and tick once a second. Display is whole
   minutes (ceil) — for 2:31 remaining we show "3". When the deadline
   passes the chip flips to a muted-red accent and shows the absolute
   minutes over (no minus sign). Slides with no data-end found in the
   walk-back hide the chip entirely. */
(function initScheduleTimer() {
  if (UMAGE_PRINT_EXPORT) return; // live-delivery aid; meaningless on paper
  const wrap = document.getElementById('schedule-timer');
  if (!wrap || typeof Reveal === 'undefined') return;

  const numEl = wrap.querySelector('.schedule-timer-num');
  const minusBtn = wrap.querySelector('.schedule-timer-minus');
  const plusBtn = wrap.querySelector('.schedule-timer-plus');
  const resetBtn = wrap.querySelector('.schedule-timer-reset');
  const nowBtn = wrap.querySelector('.schedule-timer-now');
  if (!numEl) return;

  // Schedule offset in minutes — persisted across reloads of the same
  // tab via sessionStorage. Survives the live-reload's full-page refresh
  // but doesn't carry into a future presentation in another browser session.
  const OFFSET_KEY = 'umage-schedule-offset-min';
  let offsetMin = parseInt(sessionStorage.getItem(OFFSET_KEY) || '0', 10);
  if (!Number.isFinite(offsetMin)) offsetMin = 0;

  let endTime = null;            // Date or null
  let lastText = '';
  let lastOver = null;

  function findEndAttr() {
    let el = Reveal.getCurrentSlide();
    // Title cards (logo) and closing cards (outro) opt out of the schedule
    // entirely — even though walking back from the outro would find an
    // earlier divider's data-end, those slides aren't part of the timed
    // flow.
    if (el && (el.classList.contains('slide-cover') || el.classList.contains('slide-outro'))) {
      return null;
    }
    const ends = new Map(umageSchedule().filter(b => b.endText).map(b => [b.sec, b.endText]));
    while (el && el.tagName === 'SECTION') {
      if (ends.has(el)) return ends.get(el);
      el = el.previousElementSibling;
    }
    return null;
  }

  function parseHHMM(hhmm) {
    // Returns a Date at hh:mm today, ignoring the session offset.
    const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(hhmm);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (h > 23 || min > 59) return null;
    const d = new Date();
    d.setHours(h, min, 0, 0);
    return d;
  }

  function parseEnd(hhmm) {
    // Parsed end-time, with the per-session offset applied.
    const d = parseHHMM(hhmm);
    if (!d) return null;
    return new Date(d.getTime() + offsetMin * 60000);
  }

  function render() {
    if (!endTime) {
      if (!wrap.classList.contains('is-hidden')) {
        wrap.classList.add('is-hidden');
        wrap.classList.remove('is-over');
        lastText = '';
        lastOver = null;
      }
      return;
    }
    const diffMs = endTime.getTime() - Date.now();
    const isOver = diffMs <= 0;
    // floor (not ceil) so "0" displays for the last full minute *before*
    // the deadline AND the first full minute *after* it — the colour flip
    // distinguishes them. With ceil the chip skipped 0 entirely (30 sec
    // remaining and 30 sec over both showed "1").
    const minutes = Math.floor(Math.abs(diffMs) / 60000);
    const text = String(minutes);

    if (text !== lastText) {
      numEl.textContent = text;
      lastText = text;
    }
    if (isOver !== lastOver) {
      wrap.classList.toggle('is-over', isOver);
      lastOver = isOver;
    }
    wrap.classList.remove('is-hidden');
  }

  function refresh() {
    const attr = findEndAttr();
    endTime = attr ? parseEnd(attr) : null;
    render();
  }

  function setOffset(newMin) {
    offsetMin = newMin;
    sessionStorage.setItem(OFFSET_KEY, String(offsetMin));
    refresh();
  }

  function shiftSchedule(deltaMin) {
    setOffset(offsetMin + deltaMin);
  }

  function resetSchedule() {
    setOffset(0);
  }

  // "Now" — anchor the presentation's planned start time to the current
  // wall-clock and jump to the first slide. Needs <body data-presentation-
  // start="HH:MM">; without it the button is a no-op so it's safe to
  // ship on any deck. data-workshop-start is the old name, still read.
  function setStartNow() {
    const startAttr = document.body &&
      (document.body.dataset.presentationStart || document.body.dataset.workshopStart);
    if (!startAttr) return;
    const startTime = parseHHMM(startAttr);
    if (!startTime) return;
    const deltaMin = Math.round((Date.now() - startTime.getTime()) / 60000);
    setOffset(deltaMin);
    if (Reveal && typeof Reveal.slide === 'function') Reveal.slide(0, 0);
  }

  function bindClick(btn, handler) {
    if (!btn) return;
    btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); handler(); });
  }

  bindClick(minusBtn, () => shiftSchedule(-5));
  bindClick(plusBtn,  () => shiftSchedule(+5));
  bindClick(resetBtn, resetSchedule);
  bindClick(nowBtn,   setStartNow);

  if (Reveal.isReady && Reveal.isReady()) refresh();
  else Reveal.on('ready', refresh);
  Reveal.on('slidechanged', refresh);
  setInterval(render, 1000);
})();

/* ----- Live reload: subscribe to the server's SSE file-watch stream -----
   The server pushes a change event for every file write; this client
   reacts only to files that affect THIS page (matching CSS link, JS
   script, or the deck's own HTML). CSS hot-swaps in place (slide
   position preserved); HTML and JS changes trigger a full reload.
   Disabled when ?noreload=1 is in the URL or when not served via
   http/https. */
(function initLiveReload() {
  if (UMAGE_PRINT_EXPORT) return; // never reload mid-export
  if (location.protocol === 'file:') return;
  if (new URLSearchParams(location.search).has('noreload')) return;
  if (UMAGE_PRESENT) return; // a save must not reload the slide on everybody's screen
  /* A packaged deck (tools/package-deck.js) has no watch server behind
     it, and the client retries an SSE stream that 404s — so a handover
     folder served over http would log a failed request every second for
     the length of the talk. The packager stamps the root; nothing else
     sets this. */
  if (document.documentElement.hasAttribute('data-package')) return;
  if (typeof EventSource === 'undefined') return;

  function hotReloadCss(linkEl) {
    const fresh = linkEl.cloneNode();
    const sep = linkEl.href.includes('?') ? '&' : '?';
    fresh.href = linkEl.href + sep + '_t=' + Date.now();
    fresh.onload = () => linkEl.remove();
    linkEl.parentNode.insertBefore(fresh, linkEl.nextSibling);
  }

  function findSameOriginElement(selector, urlProp, relPath) {
    for (const el of document.querySelectorAll(selector)) {
      try {
        const u = new URL(el[urlProp], location.href);
        if (u.origin !== location.origin) continue;
        if (u.pathname === '/' + relPath || u.pathname.endsWith('/' + relPath)) return el;
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function isOurDeckHtml(relPath) {
    if (!relPath.endsWith('.html')) return false;
    const here = new URL(location.href).pathname;
    if (here.endsWith('/') && relPath.endsWith('index.html')) {
      return ('/' + relPath).startsWith(here);
    }
    return here.endsWith('/' + relPath);
  }

  function reloadPage() { window.location.reload(); }

  const src = new EventSource('/_live');
  src.onmessage = (ev) => {
    let payload;
    try { payload = JSON.parse(ev.data); } catch (e) { return; }
    const rel = payload && payload.path;
    if (!rel) return;

    if (rel.endsWith('.css')) {
      const el = findSameOriginElement('link[rel="stylesheet"][href]', 'href', rel);
      if (el) hotReloadCss(el);
      // theme.css, engine.css, project.css, local.css and the default theme arrive
      // through styles.css's @import, so no <link> names them — and swapping
      // styles.css does not refetch an import.
      else if (/(^|\/)shared\/(themes\/|(theme|engine|project|local)\.css$)/.test(rel)) reloadPage();
      return;
    }
    if (rel.endsWith('.js')) {
      if (findSameOriginElement('script[src]', 'src', rel)) reloadPage();
      return;
    }
    if (rel.endsWith('.html') && isOurDeckHtml(rel)) {
      reloadPage();
      return;
    }
  };

  /* Reconnect reconciliation: SSE auto-reconnects after disconnects
     (sleep, wifi drops, server restarts), but any events the server
     pushed while we were gone are lost. On each reconnect we HEAD
     every same-origin resource and compare its last-modified header
     to what we remember — any difference triggers the same
     hot-reload / full-reload logic as a live event. */
  const knownMods = new Map();

  function watchedResources() {
    const urls = new Set([window.location.href]);
    document.querySelectorAll('link[rel="stylesheet"][href]').forEach(el => {
      try {
        const u = new URL(el.href, location.href);
        if (u.origin === location.origin) urls.add(u.href);
      } catch (e) { /* ignore */ }
    });
    document.querySelectorAll('script[src]').forEach(el => {
      try {
        const u = new URL(el.src, location.href);
        if (u.origin === location.origin) urls.add(u.href);
      } catch (e) { /* ignore */ }
    });
    return urls;
  }

  async function reconcile() {
    for (const url of watchedResources()) {
      try {
        const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
        const mod = res.headers.get('last-modified') || res.headers.get('etag');
        const prev = knownMods.get(url);
        knownMods.set(url, mod);
        if (prev === undefined || mod === prev) continue;
        if (url.endsWith('.css')) {
          for (const el of document.querySelectorAll('link[rel="stylesheet"]')) {
            if (new URL(el.href, location.href).href === url) hotReloadCss(el);
          }
        } else {
          if (url.split(/[?#]/)[0] === location.href.split(/[?#]/)[0]
              && await ownWrite(decodeURIComponent(location.pathname).replace(/\/$/, '/index.html'))) continue;
          reloadPage();
          return;
        }
      } catch (e) { /* ignore */ }
    }
  }

  // First open populates the baseline; subsequent opens (reconnects)
  // detect anything that changed while we were disconnected. The
  // prev-undefined check inside reconcile() handles the difference.
  src.onopen = () => { reconcile(); };
})();

/* ----- Speaker view (S): the slide number, and the pacing clock -----
   Two things Reveal's speaker window can do and was never told to.

   THE NUMBER. The speaker window shows the slide in the numbering the
   editor, REVIEW.md and the speaker's copy use — 9, 7.2 — over the length
   of the talk, and "backup" on the slides past the outro. The room never
   sees it: showSlideNumber 'speaker' shows it only inside the speaker
   window's own frames, and html.speaker-frame (set here) is what lets
   styles.css un-hide it there. A deck that chose its own slideNumber format
   keeps it. The editor reads what the markup said from
   UMAGE_DECK_SLIDE_NUMBER, not the function configured here.

   THE PACING CLOCK. The speaker view says how far ahead of or behind plan
   you are when slides carry data-timing (seconds). We already plan in
   blocks — data-duration / data-end, umageSchedule() — so on load each
   block's minutes are shared out evenly over the counted slides in it and
   written as data-timing. Nothing in the file changes. Slides before the
   first block take no time; a slide with its own data-timing keeps it; a
   deck that set defaultTiming or totalTime itself is left alone; a block
   with no clock to count from (data-end and no start time) gives nothing.
   Backup slides (data-visibility="uncounted") are outside the talk, and
   Reveal leaves them out of the pacing too. */
var UMAGE_DECK_SLIDE_NUMBER = null;
(function initSpeakerView() {
  if (UMAGE_PRINT_EXPORT || typeof Reveal === 'undefined' || !Reveal.configure) return;
  if (/receiver/i.test(location.search)) document.documentElement.classList.add('speaker-frame');

  const isBackup = s => !!s && s.getAttribute('data-visibility') === 'uncounted';
  const talkLength = () => Reveal.getHorizontalSlides().filter(s => !isBackup(s)).length;

  function pace() {
    if (typeof umageSchedule !== 'function') return false;
    const blocks = umageSchedule();
    if (!blocks.length) return false;
    const groups = blocks.map(() => []);
    let b = -1;
    for (const s of Reveal.getSlides()) {      // counted slides, in order
      while (b + 1 < blocks.length && (blocks[b + 1].sec === s ||
        (blocks[b + 1].sec.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING))) b++;
      if (b >= 0) groups[b].push(s);
    }
    let any = false;
    blocks.forEach((blk, i) => {
      if (!(blk.minutes > 0) || !groups[i].length) return;
      const each = Math.max(1, Math.round(blk.minutes * 60 / groups[i].length));
      for (const s of groups[i]) {
        if (!s.hasAttribute('data-timing')) s.setAttribute('data-timing', String(each));
        any = true;
      }
    });
    return any;
  }

  function setup() {
    const cfg = Reveal.getConfig();
    UMAGE_DECK_SLIDE_NUMBER = cfg.slideNumber;
    const opts = {};
    if (cfg.slideNumber === false || cfg.slideNumber === true) {
      opts.slideNumber = slide => {
        const i = Reveal.getIndices(slide);
        const n = (i.h + 1) + (i.v ? '.' + (i.v + 1) : '');
        return isBackup(slide) ? [n + ' · backup'] : [n, ' / ', talkLength()];
      };
      if (!cfg.slideNumber) opts.showSlideNumber = 'speaker';
    }
    if (cfg.defaultTiming == null && cfg.totalTime == null && pace()) opts.defaultTiming = 0;
    if (Object.keys(opts).length) Reveal.configure(opts);
  }
  if (Reveal.isReady && Reveal.isReady()) setup();
  else Reveal.on('ready', setup);
})();

/* ----- Zoom: Alt+click into part of a slide -----
   Reveal's zoom plugin, loaded here rather than by each deck's markup so
   every deck has it, old ones included. Alt+click (Ctrl+click on Linux)
   magnifies 2x around the pointer; Alt+click again or Esc comes back out,
   and so does moving to another slide. For the dense diagram or the
   screenshot somebody at the back asks about.

   Not in print, not in the speaker window's frames, and not on a paged
   document's page view (that one scrolls, and zoom.js transforms the
   body). While the editor is open Alt+click means "this element's
   container", so the press is kept from zoom.js, which listens on .reveal.
   Esc while zoomed only zooms out: without the guard it also opened the
   overview grid underneath. package-deck.js copies zoom.js with the rest
   of reveal, since no deck names it. */
(function initZoom() {
  if (UMAGE_PRINT_EXPORT || /receiver/i.test(location.search)) return;
  if (typeof Reveal === 'undefined' || !Reveal.registerPlugin || !Reveal.on) return;
  if (umagePaged() && UMAGE_FORMAT.view === 'pages') return;
  const me = document.currentScript && document.currentScript.src;
  const rv = document.querySelector('.reveal');
  if (!me || !rv) return;
  const root = document.documentElement;
  const zoomed = () => root.classList.contains('zoomed');
  const out = () => { const z = Reveal.getPlugin && Reveal.getPlugin('zoom'); if (z && z.destroy) z.destroy(); };

  function register() {
    if (typeof RevealZoom === 'undefined' || Reveal.hasPlugin('zoom')) return;
    Reveal.registerPlugin(RevealZoom);
    // zoom.js eases the body with its own 0.8s ease; ours is the house curve.
    document.body.style.transition = 'transform 0.8s cubic-bezier(0.42, 0, 0.9, 0.6)';
  }
  const s = document.createElement('script');
  s.src = me.replace(/[^\/]*$/, '') + 'vendor/reveal/zoom.js';
  s.onload = () => { if (Reveal.isReady && Reveal.isReady()) register(); else Reveal.on('ready', register); };
  s.onerror = () => console.warn('umage: shared/vendor/reveal/zoom.js did not load');
  document.head.appendChild(s);

  rv.addEventListener('mousedown', e => {
    if ((e.altKey || e.ctrlKey) && root.classList.contains('umage-reviewing')) e.stopPropagation();
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !zoomed()) return;
    e.preventDefault();
    e.stopPropagation();
    out();
  }, true);
  Reveal.on('slidechanged', () => { if (zoomed()) out(); });
})();

/* ----- Kiosk: the deck runs itself, round and round -----
   See UMAGE_KIOSK at the top of this file for how it is switched on. Reveal
   does the work — autoSlide, loop — and this adds what a stand needs:

   - A visitor's arrow press moves the deck but does not stop it
     (autoSlideStoppable off, so there is no pause button to find either).
   - Backup slides past the outro are not part of the loop: arriving at one
     from the outro goes straight round to the title card. G still reaches
     them.
   - The review overlay open holds the deck still; its Preview runs the loop. */
(function initKiosk() {
  if (!UMAGE_KIOSK || typeof Reveal === 'undefined' || !Reveal.configure) return;
  const root = document.documentElement;
  const ms = Math.round(UMAGE_KIOSK * 1000);
  root.classList.add('kiosk');
  Reveal.configure({ autoSlide: ms, loop: true, autoSlideStoppable: false });

  const held = () => root.classList.contains('umage-reviewing');
  let was = false;
  new MutationObserver(() => {
    const h = held();
    if (h === was) return;
    was = h;
    Reveal.configure({ autoSlide: h ? 0 : ms });
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  Reveal.on('slidechanged', e => {
    const counted = Reveal.getSlides();
    if (e.currentSlide && e.currentSlide.getAttribute('data-visibility') === 'uncounted' &&
        e.previousSlide === counted[counted.length - 1] && !held()) Reveal.slide(0);
  });
})();

/* ----- The project's own runtime: shared/project.js, then shared/local.js -----
   project.css lets a project style slides the engine does not have; this is
   the same for behaviour: a live background on the title slide, a lightbox,
   a timer, a marquee. Both files are PROJECT-OWNED (written once by
   `decks init`, never by `decks update`): project.js is the project's (in a
   decks repo, the design's, copied in by update), local.js a decks repo's
   additions to it, sent back with `decks design contribute` like local.css.

   Loaded HERE, not by a <script> in each deck, so every deck has them, old
   ones included, and AFTER everything above: the review hook has already
   captured the slides as parsed (anything these scripts clone or insert is
   never mistaken for source), and the print, overview and format runtimes
   are set up. In order, project.js first. A missing file is not an error.

   window.decks is the whole API — small on purpose (DECKS.md, "Your own
   runtime: project.js"):

     decks.ready(fn)     fn(Reveal) once the deck is laid out: Reveal ready,
                         and in print once its PDF layout exists (sections
                         are then inside .pdf-page). Registered late, it runs
                         at once. fn may return a Promise: the tools (pdf,
                         shoot, check --visual) wait for it, up to 10s.
     decks.slide(fn)     fn(current, previous) for the slide on screen: at
                         ready, then on every slidechanged. Never in print.
     decks.overview(fn)  fn(open) when the overview grid opens or closes.
     decks.print         ?print-pdf: every slide at once, finished, no motion.
     decks.showAll()     html.show-all now: print, the overview grid, a paged
                         document's page view. Show the finished state.
     decks.present / decks.receiver / decks.paged / decks.format / decks.base
                         presenting (?present), a speaker-view preview frame,
                         a paged format, its name, the URL of shared/.
     decks.settled       true once both files have run and every ready fn
                         has resolved — what the tools wait for. */
(function initProjectRuntime() {
  var root = document.documentElement;
  var readyFns = [], slideFns = [], overviewFns = [];
  var isReady = false, waiting = 2, laidOut = false;
  var api = window.decks = {
    print: UMAGE_PRINT_EXPORT,
    present: UMAGE_PRESENT,
    receiver: /receiver/i.test(location.search),
    paged: umagePaged(),
    format: UMAGE_FORMAT.name,
    base: UMAGE_SHARED_BASE,
    settled: false,
    showAll: function () { return root.classList.contains('show-all'); },
    ready: function (fn) { if (isReady) call(fn); else readyFns.push(fn); },
    slide: function (fn) {
      slideFns.push(fn);
      if (isReady && !UMAGE_PRINT_EXPORT && typeof Reveal !== 'undefined') safe(fn, [Reveal.getCurrentSlide(), null]);
    },
    overview: function (fn) { overviewFns.push(fn); },
  };
  function safe(fn, args) {
    try { return fn.apply(null, args); }
    catch (e) { console.error('decks: shared/project.js / local.js threw', e); }
  }
  var pending = [];
  function call(fn) {
    var r = safe(fn, [typeof Reveal !== 'undefined' ? Reveal : null]);
    if (r && typeof r.then === 'function') pending.push(r);
  }
  function fire() {
    if (isReady || waiting || !laidOut) return;
    isReady = true;
    readyFns.splice(0).forEach(call);
    if (!UMAGE_PRINT_EXPORT && typeof Reveal !== 'undefined' && Reveal.getCurrentSlide) {
      var cur = Reveal.getCurrentSlide();
      slideFns.forEach(function (fn) { safe(fn, [cur, null]); });
    }
    var cap = new Promise(function (r) { setTimeout(r, 10000); });
    Promise.race([Promise.all(pending.map(function (p) { return p.catch(function () {}); })), cap]).then(function () {
      api.settled = true;
      // A project script that changed a slide's height in print: centre it again.
      if (UMAGE_PRINT_EXPORT && pending.length && typeof adjustPrintSlides === 'function') adjustPrintSlides();
    });
  }
  if (typeof Reveal === 'undefined' || !Reveal.on) { laidOut = true; }
  else {
    var done = function () { laidOut = true; fire(); };
    if (UMAGE_PRINT_EXPORT) {
      if (document.querySelector('.reveal .pdf-page')) done(); else Reveal.on('pdf-ready', done);
    } else if (Reveal.isReady && Reveal.isReady()) done();
    else Reveal.on('ready', done);
    Reveal.on('slidechanged', function (e) {
      if (!isReady || UMAGE_PRINT_EXPORT) return;
      slideFns.forEach(function (fn) { safe(fn, [e.currentSlide, e.previousSlide]); });
    });
    Reveal.on('overviewshown', function () { overviewFns.forEach(function (fn) { safe(fn, [true]); }); });
    Reveal.on('overviewhidden', function () { overviewFns.forEach(function (fn) { safe(fn, [false]); }); });
  }
  if (!UMAGE_SHARED_BASE) { waiting = 0; fire(); return; }
  ['project.js', 'local.js'].forEach(function (f) {
    var s = document.createElement('script');
    s.src = UMAGE_SHARED_BASE + f;
    s.async = false;   // in order: project.js, then local.js
    s.onload = s.onerror = function () { waiting--; fire(); };
    document.head.appendChild(s);
  });
})();
