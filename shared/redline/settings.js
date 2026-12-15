/* ============================================================
   decks — Settings (,) for the Redline deck tools
   ------------------------------------------------------------
   What a deck and a slide can be told, and the switches for the ones that
   are a single attribute. Each change is an edit to index.html, then a
   reload — the runtime reads most of these once, at load, so showing them
   live would be showing something untrue. The sheet also doubles as the
   reference for every knob: what it does sits behind an (i).

   A new knob: its source transform in source.js (makeEdits), a row in
   render(), a case in the click / change handler, and the line in
   the Settings list in shared/docs/DECKS.md.

   READ THE MARKUP, NEVER THE LIVE CONFIG. The runtime is allowed to change
   the live one (it gives every deck a speaker-view slide number), so the
   rows read UMAGE_DECK_* — what the markup said, captured by scripts.js.
   ============================================================ */

import { hiddenSlides, isSrc, notesText, slideTitle } from './source.js';

export function settingsSheet(ctx) {
  const { rl, R, esc, slideLabel, HTML_NAME, DECK, edits: EDITS, apply, readDeck, studioFetch, job, layer } = ctx;
  let open = false, themes = null, hiddenList = [];
  // The project's default theme (shared/theme.css): no data-brand, no <link>.
  const DEF = window.UMAGE_DEFAULT_BRAND || 'default';
  const infoOpen = new Set();
  const PRESENT = { browser: 'chrome', size: '1280x720', mode: 'frameless', from: 'start' };   // frameless: present.js falls back to a browser window without the viewer
  try { Object.assign(PRESENT, JSON.parse(localStorage.getItem('umage-present') || '{}')); } catch (e) { /* defaults */ }
  const savePresent = () => { try { localStorage.setItem('umage-present', JSON.stringify(PRESENT)); } catch (e) { /* fine */ } };

  const sheet = document.createElement('div');
  sheet.className = 'umx-sheet';
  sheet.hidden = true;
  layer.append(sheet);

  /* ---- the values as the deck was written ---- */
  function current() {
    const root = document.documentElement, sec = R.getCurrentSlide();
    const sections = ctx.srcEls().filter(e => e.localName === 'section');
    const cfg = R.getConfig();
    let inherited = null;
    if (sec && !sec.getAttribute('data-end')) {
      const i = sections.indexOf(sec);
      for (let j = i - 1; j >= 0; j--) {
        const e = sections[j].getAttribute('data-end');
        if (e) { const ix = R.getIndices(sections[j]); inherited = { end: e, at: slideLabel(ix.h, ix.v || 0) }; break; }
      }
    }
    const idx = sec ? R.getIndices(sec) : { h: 0, v: 0 };
    const g = name => (typeof window[name] === 'string' ? window[name] : null);
    return {
      theme: g('UMAGE_DECK_THEME') || root.getAttribute('data-theme'),
      printTheme: root.getAttribute('data-print-theme') || '',
      brand: g('UMAGE_DECK_BRAND') || root.getAttribute('data-brand') || DEF,
      format: g('UMAGE_DECK_FORMAT') || root.getAttribute('data-format') || 'deck',
      title: document.title,
      lang: root.getAttribute('lang') || '',
      timer: !!document.getElementById('schedule-timer'),
      start: document.body.getAttribute('data-presentation-start') || document.body.getAttribute('data-workshop-start') || '',
      controls: !!cfg.controls, progress: !!cfg.progress,
      slideNumber: !!(window.UMAGE_DECK_SLIDE_NUMBER !== undefined && window.UMAGE_DECK_SLIDE_NUMBER !== null ? window.UMAGE_DECK_SLIDE_NUMBER : cfg.slideNumber),
      kiosk: root.getAttribute('data-kiosk') || '',
      sec, slideNo: slideLabel(idx.h, idx.v || 0),
      secTheme: sec ? sec.getAttribute('data-theme-own') || sec.getAttribute('data-theme') || '' : '',   // -own: parked while T pins the deck
      backup: !!sec && sec.getAttribute('data-visibility') === 'uncounted',
      secEnd: sec ? sec.getAttribute('data-end') || '' : '', inherited,
      secId: sec ? sec.id : '',
      secAnchor: sec ? (sec.classList.contains('slide-cover') ? 'slide-cover' : sec.classList.contains('slide-outro') ? 'slide-outro' : '') : '',
      revealStart: sec ? sec.getAttribute('data-auto-reveal-start') || '' : '',
      revealStep: sec ? sec.getAttribute('data-auto-reveal-step') || '' : '',
      secDur: sec ? sec.getAttribute('data-duration') || '' : '',
      notesEl: sec ? [...sec.querySelectorAll('aside.notes')].find(isSrc) || null : null,
      speakerView: typeof window.RevealNotes !== 'undefined' || !!(R.hasPlugin && R.hasPlugin('notes')),
      notesCount: ctx.srcEls().filter(e => e.localName === 'aside' && e.classList.contains('notes') && e.isConnected).length,
      blocks: typeof window.umageSchedule === 'function' ? window.umageSchedule() : [],
    };
  }

  /* The themes on offer: every shared/themes/<name>/theme.css, labelled by
     the "THEME: <label> —" line its header opens with. */
  async function loadThemes() {
    if (themes) return;
    themes = [[DEF, DEF]];
    try {
      const list = await (await studioFetch('/_studio/fs/ls?p=shared/themes')).json();
      const out = [];
      for (const e of list.filter(x => x.dir)) {
        try {
          const text = await (await studioFetch(`/_studio/fs/read?p=shared/themes/${encodeURIComponent(e.name)}/theme.css`)).text();
          const m = /THEME:\s*([^\n—]+?)\s*(?:—|\n)/.exec(text);
          out.push([e.name, m ? m[1] : e.name]);
        } catch (err) { /* no theme.css: not a theme */ }
      }
      if (out.length) themes = out.sort((a, b) => (a[0] === DEF ? -1 : b[0] === DEF ? 1 : a[1].localeCompare(b[1])));
    } catch (e) { /* keep the short list */ }
    render();
  }
  function themeOptions(cur) {
    const list = (themes || [[DEF, DEF]]).slice();
    if (!list.some(t => t[0] === cur)) list.push([cur, cur]);
    return list;
  }
  /* The formats are UMAGE_FORMATS in scripts.js — read, never copied. */
  function formatSelect(cur) {
    const all = typeof window.UMAGE_FORMATS === 'object' ? window.UMAGE_FORMATS : { deck: { label: 'Presentation 16:9' } };
    if (!all[cur]) cur = 'deck';
    return `<select data-set="format">${Object.keys(all).map(k =>
      `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(all[k].label)}${k === 'deck' ? '' : ' — ' + esc(k)}</option>`).join('')}</select>`;
  }

  /* ---- markup helpers ---- */
  const seg = (key, val, opts) => `<span class="umx-seg">${opts.map(([v, l]) =>
    `<button type="button" data-set="${key}" data-val="${esc(v)}"${String(val) === String(v) ? ' class="on"' : ''}>${esc(l)}</button>`).join('')}</span>`;
  /* A row shows its name and its control; what it does sits behind (i).
     Warnings and live facts (<span class="umx-warn"> / "umx-keep") stay visible. */
  const KEEP_RE = /<span class="umx-(?:warn|keep)\b[^"]*">[\s\S]*?<\/span>/g;
  const row = (title, where, desc, control) => {
    const keep = (desc.match(KEEP_RE) || []).join(' ');
    const more = desc.replace(KEEP_RE, '').replace(/(\s*<br>\s*)+$/g, '').replace(/(\s*<br>\s*){2,}/g, '<br>');
    return `
    <div class="umx-set-row${infoOpen.has(title) ? ' open' : ''}" data-row="${esc(title)}">
      <div class="umx-set-what"><b>${title}</b><button type="button" class="umx-info" data-info title="What is this?" aria-label="About ${esc(title)}">i</button>
        ${keep ? `<div class="umx-set-keep">${keep}</div>` : ''}
        <div class="umx-set-more"><code>${esc(where)}</code><p>${more}</p></div>
      </div>
      <div class="umx-set-ctl">${control || ''}</div>
    </div>`;
  };
  const ref = rows => `<table class="umx-set-ref">${rows.map(([a, b]) => `<tr><td><code>${esc(a)}</code></td><td>${b}</td></tr>`).join('')}</table>`;
  const doc = name => `<code>shared/docs/slides/${name}.md</code>`;
  const jobHere = re => (job.state && re.test(job.state.task) ? `<span class="umx-keep umx-sheet-job">${job.html()}</span>` : '');

  /* ---- the running order, as the timer will count it ---- */
  function runningOrder(blocks) {
    if (!blocks.length) return '';
    const fmtMin = m => m === null ? '—' : (m < 0 ? '−' : '') + (Math.abs(m) >= 60 ? Math.floor(Math.abs(m) / 60) + ' h ' : '') + Math.round(Math.abs(m) % 60) + ' min';
    const last = blocks[blocks.length - 1], first = blocks[0];
    const total = first.from !== null && last.end !== null ? last.end - first.from : null;
    return `<table class="umx-set-ref umx-order">${blocks.map(b => {
      const i = R.getIndices(b.sec);
      return `<tr data-go="${i.h},${i.v || 0}" title="Go to the slide"><td>${slideLabel(i.h, i.v || 0)}</td><td>${esc(slideTitle(b.sec))}</td>
        <td>${b.fromText ? esc(b.fromText) + '–' : ''}${esc(b.endText || '')}</td><td>${fmtMin(b.minutes)}${b.minutes !== null && b.minutes < 0 ? ' <span class="umx-warn">overlaps</span>' : ''}</td></tr>`;
    }).join('')}</table>
    <p class="umx-set-note">${blocks.length} block${blocks.length > 1 ? 's' : ''}${last.endText ? ` · finishes <b>${esc(last.endText)}</b>` : ''}${total !== null ? ` · ${fmtMin(total)} in all` : ''}${first.from === null && blocks.some(b => !b.endText) ? ' · <span class="umx-warn">set a presentation start to count lengths into clock times</span>' : ''}</p>`;
  }

  /* ---- rehearsal: time a run-through, slide by slide, against the plan.
     Runs live in this browser's localStorage, the last five per deck. ---- */
  const REH_KEY = 'umage-rehearsals:' + (DECK ? DECK + '/' : '') + HTML_NAME;
  let reh = null, rehChip = null, rehTimer = null, rehLast = null;
  const fmtMs = ms => { const t = Math.round(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const rehRuns = () => { try { return JSON.parse(localStorage.getItem(REH_KEY) || '[]'); } catch (e) { return []; } };
  function rehNote() {
    if (!reh) return;
    const now = Date.now();
    if (reh.cur) {
      const s = reh.slides[reh.cur] || (reh.slides[reh.cur] = { ms: 0, title: reh.title });
      s.ms += now - reh.curAt;
    }
    const sec = R.getCurrentSlide(), i = R.getIndices(sec);
    reh.cur = i.h + '.' + (i.v || 0);
    reh.title = !sec ? '' : slideTitle(sec) || (sec.classList.contains('slide-cover') ? 'Cover' : sec.classList.contains('slide-outro') ? 'Outro' : '');
    reh.curAt = now;
  }
  function startRehearsal() {
    reh = { at: Date.now(), slides: {}, cur: null, curAt: Date.now() };
    toggle(false);
    rl.close();
    R.slide(0, 0);
    rehNote();
    // Its own little host: Redline's layer is hidden while it is closed.
    rehChip = document.createElement('umage-rehearsal');
    const sh = rehChip.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>
      :host { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; }
      div { display: flex; align-items: center; gap: 10px; padding: 8px 10px 8px 12px; border-radius: 10px; background: rgba(19,19,22,.92);
        color: #a3a3ad; font: 13px/1 system-ui, sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.4); }
      b { color: #ececf1; font-weight: 600; font-variant-numeric: tabular-nums; }
      i { width: 8px; height: 8px; border-radius: 50%; background: #ff2d55; animation: k 1.4s steps(2, start) infinite; }
      @keyframes k { to { visibility: hidden; } }
      button { font: inherit; color: #ececf1; background: #26262d; border: 0; border-radius: 7px; padding: 5px 10px; cursor: pointer; }
    </style><div><i></i><b>0:00</b><span></span><button type="button">Stop</button></div>`;
    sh.querySelector('button').addEventListener('click', stopRehearsal);
    document.body.appendChild(rehChip);
    const tick = () => {
      if (!reh) return;
      const s = reh.slides[reh.cur];
      sh.querySelector('b').textContent = fmtMs(Date.now() - reh.at);
      sh.querySelector('span').textContent = 'this slide ' + fmtMs((s ? s.ms : 0) + Date.now() - reh.curAt);
    };
    rehTimer = setInterval(tick, 500);
    tick();
  }
  function stopRehearsal() {
    if (!reh) return;
    rehNote();
    const run = { at: reh.at, total: Date.now() - reh.at,
      slides: Object.entries(reh.slides).map(([k, x]) => ({ k, ms: x.ms, title: x.title }))
        .sort((a, b) => { const [ah, av] = a.k.split('.').map(Number), [bh, bv] = b.k.split('.').map(Number); return ah - bh || av - bv; }) };
    try { localStorage.setItem(REH_KEY, JSON.stringify([run, ...rehRuns()].slice(0, 5))); } catch (e) { /* shown this once */ }
    reh = null;
    clearInterval(rehTimer);
    if (rehChip) rehChip.remove();
    rehChip = null;
    rehLast = run;
    toggle(true);
    const h = [...sheet.querySelectorAll('h3')].find(x => x.textContent === 'Rehearsal');
    if (h) h.scrollIntoView({ block: 'start' });
  }
  R.on('slidechanged', () => { if (reh) rehNote(); });
  function rehearsalHtml(v) {
    const run = rehLast || rehRuns()[0];
    const intro = row('Time a run-through', 'this browser only', `Starts on slide 1 with the overlay out of the way; present as you would and press <b>Stop</b>
      (bottom right) at the end. You get the time on every slide${v.blocks.length ? ', and every block against the running order above' : ''}. Kept in this browser — the last five runs.`,
      '<button type="button" class="umx-btn primary" data-set="rehStart">Start rehearsal</button>');
    if (!run) return intro;
    const order = R.getSlides();
    const keyOf = sec => { const i = R.getIndices(sec); return i.h + '.' + (i.v || 0); };
    const starts = v.blocks.map(b => order.indexOf(b.sec));
    const byBlock = v.blocks.map(() => 0);
    for (const s of run.slides) {
      const idx = order.findIndex(sec => keyOf(sec) === s.k);
      let bi = -1;
      starts.forEach((st, j) => { if (st <= idx) bi = j; });
      if (bi >= 0) byBlock[bi] += s.ms;
    }
    const diff = (ms, plan) => { const d = ms - plan * 60000; return `<span class="${d > 60000 ? 'umx-warn' : 'umx-ok'}">${d >= 0 ? '+' : '−'}${fmtMs(Math.abs(d))}</span>`; };
    const when = new Date(run.at);
    const longest = Math.max(...run.slides.map(s => s.ms), 1);
    return intro + `<div class="umx-set-sub">
      <b>Last run</b> · ${when.toLocaleDateString()} ${when.toTimeString().slice(0, 5)} · <b>${fmtMs(run.total)}</b> in all
      ${v.blocks.length ? `<table class="umx-set-ref umx-order">${v.blocks.map((b, j) => {
        const i = R.getIndices(b.sec);
        const took = byBlock[j] ? `${fmtMs(byBlock[j])} ${b.minutes !== null ? diff(byBlock[j], b.minutes) : ''}` : '<span class="umx-muted">not reached</span>';
        return `<tr><td>${slideLabel(i.h, i.v || 0)}</td><td>${esc(slideTitle(b.sec))}</td><td>${b.minutes !== null ? Math.round(b.minutes) + ' min planned' : ''}</td><td>${took}</td></tr>`;
      }).join('')}</table>` : ''}
      <table class="umx-set-ref umx-reh-slides">${run.slides.map(s => {
        const [h, vv] = s.k.split('.').map(Number);
        return `<tr data-go="${h},${vv}" title="Go to the slide"><td>${slideLabel(h, vv)}</td><td>${esc(s.title || '')}</td><td><span class="umx-bar-ms" style="--w:${Math.round(100 * s.ms / longest)}%"></span></td><td>${fmtMs(s.ms)}</td></tr>`;
      }).join('')}</table>
      <button type="button" class="umx-btn" data-set="rehClear">Forget runs</button>
    </div>`;
  }

  function presentHtml(v) {
    const local = '<span class="umx-keep">Saved in this browser only, not in the deck.</span>';
    return `<h3>Present online <span>this browser</span></h3>
        ${row('Browser', 'tools/present.js --edge', `Which browser the presenting window opens in. Both are Chromium; pick the one that shares best on this machine.
          ${local}`, seg('presentBrowser', PRESENT.browser, [['chrome', 'Chrome'], ['edge', 'Edge']]))}
        ${row('Size', 'tools/present.js --size', `The deck’s size in the window. <b>720p</b> is its own canvas, drawn 1:1, and the smoothest to share.
          <b>1080p</b> is sharper on a meeting-room screen and for small print, at 2.25× the pixels. On Windows the scale is pinned to 1, so this is
          exactly what the meeting app captures (plus a 30px title bar).`, seg('presentSize', PRESENT.size, [['1280x720', '720p'], ['1920x1080', '1080p']]))}
        ${row('Mode', 'tools/present.js --frameless', `<b>Frameless</b> is a window with no frame at all, exactly the deck’s size — the cleanest thing to share. It is the
          frameless viewer (<code>decks viewer</code>), on Windows, macOS and Linux: drag it by its top edge, <b>Q</b> closes it.
          <b>Window</b> is Chrome or Edge, which keeps a 30px title bar the meeting shares with the deck.
          <b>Full screen</b> has no frame either but fills its monitor — best on a second screen.`,
          seg('presentMode', PRESENT.mode, [['frameless', 'Frameless'], ['window', 'Window'], ['full', 'Full screen']]))}
        ${row('Start at', 'tools/present.js --slide', 'From the cover, or from the slide on screen now.',
          seg('presentFrom', PRESENT.from, [['start', 'Beginning'], ['here', `Slide ${v.slideNo}`]]))}
        ${row('Launch', '?present', `Opens the deck from disk in its own app window: no tabs, no extensions, no review keys, no live reload,
          and it keeps painting when Teams covers it. <b>Share that window</b>, then click <b>Optimize</b> on Teams’ sharing bar
          (Zoom: <i>Optimize for video clip</i>). <b>S</b> in it opens the speaker view, which you do not share.
          Guide: <code>docs/presenting-online.md</code>.
          ${job.can('present') ? '' : '<span class="umx-warn">This studio was started before Launch existed — restart <code>node tools/studio.js</code>.</span>'}
          ${jobHere(/^present$/)}`,
          `<button type="button" class="umx-btn primary" data-set="runPresent"${job.can('present') ? '' : ' disabled'}>▶ Launch</button>`)}`;
  }

  function render() {
    if (!open) return;
    const keep = sheet.querySelector('.umx-set-body');
    const scroll = keep ? keep.scrollTop : 0;
    const v = current();
    const yes = [['true', 'On'], ['false', 'Off']];
    const blk = v.sec && v.blocks.find(b => b.sec === v.sec);
    const notesTxt = notesText(v.notesEl);
    const rich = v.notesEl && v.notesEl.querySelector('*:not(p):not(ul):not(ol):not(li):not(br)');
    const pdfName = (DECK.split('/').pop() || 'deck') + '.pdf';
    const notIndex = HTML_NAME === 'index.html' ? '' : '<span class="umx-warn">The tools work on a folder’s index.html — not this page.</span>';
    sheet.innerHTML = `
      <div class="umx-set-head">
        <b>Settings</b><span>${esc((DECK ? DECK + '/' : '') + HTML_NAME)}</span>
        <button type="button" data-set="close" class="umx-x" title="Close (Esc)">✕</button>
      </div>
      <div class="umx-set-body">
        <p class="umx-set-intro">Saved into <code>${esc(HTML_NAME)}</code>; the deck reloads on this slide. <b class="umx-i-inline">i</b> says what a setting does.</p>

        ${ctx.dev ? `<h3>Editor development</h3>
        ${row('Editor tests', 'tools/test-editor.js --quick', `The studio was started with <code>--dev</code>: browser errors print in its terminal.
          This runs the deck tools’ test suite on a scratch copy of the repo; nothing here is touched. About a minute.
          See <code>docs/contributing/README.md</code> in the tool. ${jobHere(/^test$/)}`,
          `<button type="button" class="umx-btn primary" data-set="runTests">Run tests</button>`)}` : ''}

        <h3>Deck</h3>
        ${row('Surface on screen', '<html data-theme>', 'The deck’s default for presenting. <b>T</b> flips it for this session only; a slide can still go against it (below).',
          seg('theme', v.theme, [['dark', 'Dark'], ['light', 'Paper']]))}
        ${row('Surface in print', '<html data-print-theme>', 'What the PDF export and the package’s hand-out use. A dark talk is often handed over on paper. Slides with their own surface keep it.',
          seg('printTheme', v.printTheme, [['', 'As on screen'], ['dark', 'Dark'], ['light', 'Paper']]))}
        ${row('Theme', '<html data-brand> + shared/themes/<name>/theme.css', `The brand the deck wears: palette on both surfaces, type, wordmark, and a few knobs (weights, label face, corners).
          Layout, slide sizes and motion are the same in every theme. The project’s default (<code>shared/theme.css</code>) needs no markup; any other adds one <code>&lt;link&gt;</code> after <code>styles.css</code>.
          Previewing one without saving: <code>?brand=&lt;name&gt;</code> on the URL. Themes live in <code>shared/themes/</code>.`,
          seg('brand', v.brand, themeOptions(v.brand)))}
        ${row('Format', '<html data-format>', `What the canvas is. <b>Presentation</b> (no attribute) is the 16:9 deck every talk uses.
          A <b>paper</b> format (A4, A3, Letter, either way round) makes every slide a printed PAGE: shown stacked like a document,
          <b>Z</b> to zoom, a folio on each page, and a PDF at the real paper size. A <b>social</b> format (carousel, square, story)
          is a 640px card for a phone. Text never flows from one page to the next — each section is one page, laid out by hand.
          The <code>page-*</code> and <code>card-*</code> layouts are made for these; <b>+ Slide</b> offers them.
          Previewing without saving: <code>?format=a4</code> on the URL; one page at a time: <code>?view=slides</code>.`,
          formatSelect(v.format))}
        ${row('Print preview', '?print-pdf', `Opens the deck’s print layout in a new tab — every slide as a page, finished state, print surface.
          The <b>speaker’s copy</b> adds a page after each slide with its notes, on paper and headed with the slide’s number,
          for printing and taking to the lectern. <b>Ctrl+P</b> in either saves a quick PDF (margins none, background graphics on).`,
          `<span class="umx-pair"><button type="button" class="umx-btn" data-set="printView">Print view ↗</button>
           <button type="button" class="umx-btn" data-set="notesView"${v.notesCount ? '' : ' disabled title="No slide has speaker notes yet"'}>Speaker’s copy ↗</button></span>`)}
        ${row('Generate PDF', 'tools/export-pdf.js · package-deck.js', `The export to hand over: images downscaled, fonts embedded once — a fraction of a Ctrl+P’s size.
          <i>PDF</i> writes <code>${esc(pdfName)}</code> next to the deck, <i>with notes</i> the speaker’s copy
          (<code>${esc(pdfName.replace(/\.pdf$/, '-notes.pdf'))}</code>), <i>package</i> the offline folder for the room (<code>package/</code>), <i>zip</i> the same folder plus <code>package.zip</code> to upload, <code>index.html</code> at its root.
          The same buttons are in the notes panel (N) under <i>Deck</i>. ${notIndex} ${jobHere(/^(pdf|pdf-notes|package|package-zip)$/)}`,
          `<span class="umx-pair"><button type="button" class="umx-btn primary" data-set="runPdf">PDF</button>
           <button type="button" class="umx-btn" data-set="runPdfNotes"${v.notesCount ? '' : ' disabled title="No slide has speaker notes yet"'}>With notes</button>
           <button type="button" class="umx-btn" data-set="runPackage">Package</button>
           <button type="button" class="umx-btn" data-set="runZip"${job.can('package-zip') ? '' : ' disabled title="This studio started before Zip existed: restart it"'}>Zip</button></span>`)}
        ${row('Screenshots', 'tools/shoot.js → screenshots/', `This slide or every slide, at ${R.getConfig().width || 1280}×${R.getConfig().height || 720} on <b>both</b> surfaces, at its last fragment —
          the honest check for anything past the fold. They land in <code>${esc(DECK.split('/').pop() || 'deck')}/screenshots/</code> (gitignored)
          with an <code>index.html</code> that shows them side by side; a whole-deck run replaces the old set. ${notIndex} ${jobHere(/^shots$/)}`,
          `<span class="umx-pair"><button type="button" class="umx-btn" data-set="runShot">This slide</button>
           <button type="button" class="umx-btn" data-set="runShots">Whole deck</button></span>`)}

        ${row('Title', '<title>', 'The browser tab, the deck switcher and the PDF’s document title.',
          `<input type="text" data-set="title" value="${esc(v.title)}" spellcheck="false">`)}
        ${row('Language', '<html lang>', 'Hyphenation, spell-check and screen readers. <code>en</code> or <code>da</code>.',
          `<input type="text" data-set="lang" value="${esc(v.lang)}" class="short" spellcheck="false">`)}
        ${hiddenList.length ? row('Skipped slides', '<section data-visibility="hidden">', 'Out of the deck, the overview and the PDF, but still in the file.',
          `<div class="umx-skipped">${hiddenList.map((h, i) => `<div><b>${esc(h.title || 'untitled')}</b> · ${esc(h.where)} <button type="button" class="umx-btn" data-set="unskip" data-val="${i}">Show again</button></div>`).join('')}</div>`) : ''}

        ${v.format === 'deck' ? presentHtml(v) : ''}

        <h3>Presentation timer</h3>
        ${row('Timer', '<div id="schedule-timer">', `A small countdown, top left, to when the current block should end. Blocks start at slides
          with a length (<code>data-duration</code>, minutes) or a fixed end time (<code>data-end</code>) — set per slide below. A slide
          without either belongs to the block before it; the cover and the outro never show the timer. Hover it for ±5-minute nudges,
          Reset, and Now. Live only, never printed.
          ${v.timer && !v.blocks.length ? '<br><span class="umx-warn">No slide starts a block yet, so it stays hidden.</span>' : ''}`,
          seg('timer', v.timer, yes))}
        ${row('Presentation start', '<body data-presentation-start>', 'The planned start, <code>HH:MM</code>. Block lengths count from here; the timer’s <b>Now</b> button shifts the whole schedule by however late you actually began.',
          `<input type="text" data-set="start" value="${esc(v.start)}" class="short" placeholder="HH:MM" spellcheck="false">`)}
        ${v.blocks.length ? `<div class="umx-set-sub"><b>Running order</b>${runningOrder(v.blocks)}</div>` : ''}

        <h3>Rehearsal</h3>
        ${rehearsalHtml(v)}

        <h3>Reveal chrome</h3>
        ${row('Arrows', 'Reveal.initialize · controls', 'Reveal’s corner arrows. Off in the house style — the clicker and the keyboard do it.', seg('controls', v.controls, yes))}
        ${row('Progress bar', 'Reveal.initialize · progress', 'A thin bar along the bottom edge.', seg('progress', v.progress, yes))}
        ${row('Slide number', 'Reveal.initialize · slideNumber', 'Reveal’s own counter, bottom right — the room sees it. The speaker view (S) shows the slide’s number either way, in this numbering.', seg('slideNumber', v.slideNumber, yes))}
        ${v.format === 'deck' ? row('Kiosk', '<html data-kiosk>', `Seconds per slide, for a deck that runs itself on a stand or a screen: it advances on its own and loops,
          a visitor’s arrow press moves it without stopping it, and backup slides are left out.
          A slide’s own <code>data-autoslide="ms"</code> overrides. Empty is off. Paused while the overlay is open; <b>Preview</b> (F) runs it.
          Previewing without saving: <code>?kiosk</code> or <code>?kiosk=8</code> on the URL.`,
          `<input type="text" data-set="kiosk" value="${esc(v.kiosk)}" class="short" placeholder="off" spellcheck="false">`) : ''}

        <h3>This slide <span>${esc(v.slideNo)}</span></h3>
        ${v.sec ? `
        ${row('In the deck', '<section data-visibility>', `<i>Skip</i> it for a shorter slot without deleting it: Reveal leaves it out of the deck, the overview and the PDF. Show it again under <i>Deck → Skipped slides</i>.
          <i>Backup</i> moves it behind the outro, for questions: out of the slide count, the progress and the speaker view’s pacing, but in the overview, the PDF and reach of <b>G</b>. A forward press from the outro steps into the backups. <i>Shown</i> moves a backup back in front of the outro.
          Notes pinned by slide number stay with the number; give the slide an anchor id (below) to keep its notes with it.`,
          seg('skip', v.backup ? 'uncounted' : '', v.format === 'deck' ? [['', 'Shown'], ['hidden', 'Skip'], ['uncounted', 'Backup']] : [['', 'Shown'], ['hidden', 'Skip']]))}
        ${row('Surface', '<section data-theme>', 'For the one slide that goes against the deck — a dark diagram in a paper deck. Works with no JavaScript and prints that way.',
          seg('secTheme', v.secTheme, [['', 'Deck default'], ['dark', 'Dark'], ['light', 'Paper']]))}
        ${row('Block length', '<section data-duration>', `Minutes for the block this slide starts — usually set on section dividers. End times are counted from the presentation start, block after block.
          ${blk && blk.fromText && blk.endText ? `<span class="umx-keep">Runs ${esc(blk.fromText)}–${esc(blk.endText)}</span>` : ''}${v.timer ? '' : '<br><span class="umx-warn">The timer is off for this deck.</span>'}`,
          `<input type="text" data-set="secDur" value="${esc(v.secDur)}" class="short" placeholder="min" spellcheck="false">`)}
        ${row('Ends at', '<section data-end>', `A fixed wall-clock end instead — it wins over a length and re-anchors everything after it, so a lunch break stays put however the morning runs.
          ${!v.secEnd && v.inherited ? `<span class="umx-keep">Inherits ${esc(v.inherited.end)} from slide ${esc(v.inherited.at)}</span>` : ''}`,
          `<input type="text" data-set="secEnd" value="${esc(v.secEnd)}" class="short" placeholder="${esc(v.inherited ? v.inherited.end : 'HH:MM')}" spellcheck="false">`)}
        ${row('Anchor id', '<section id>', 'What agenda links point at (<code>href="#id"</code> — never <code>#/id</code>, which dies in the PDF), and what Redline pins this slide’s notes to, so they follow it when it moves. Renaming it here updates the links too.',
          `<input type="text" data-set="secId" value="${esc(v.secId)}" spellcheck="false">`)}
        ${row('Reveal rhythm', '<section data-auto-reveal-start / -step>', `When this slide’s <code>.auto-reveal</code> items fade in: first item after <i>start</i> ms, then one every <i>step</i> ms (800 / 800 by default). Tables want a short step so the rows arrive as one wave.`,
          `<span class="umx-pair"><input type="number" min="0" step="50" data-set="revealStart" value="${esc(v.revealStart)}" placeholder="800"><input type="number" min="0" step="50" data-set="revealStep" value="${esc(v.revealStep)}" placeholder="800"></span>`)}
        <div class="umx-set-row umx-set-wide${infoOpen.has('Speaker notes') ? ' open' : ''}" data-row="Speaker notes">
          <div class="umx-set-what"><b>Speaker notes</b><button type="button" class="umx-info" data-info title="What is this?" aria-label="About speaker notes">i</button>
            ${v.speakerView && !rich ? '' : `<div class="umx-set-keep">${v.speakerView ? '' : '<span class="umx-warn">This deck does not load the speaker view yet, so S does nothing.</span> <button type="button" class="umx-btn" data-set="speakerOn">Turn on the speaker view</button>'}
              ${rich ? '<span class="umx-warn">These notes carry formatting (bold, links) that saving from here flattens.</span>' : ''}</div>`}
            <div class="umx-set-more"><code>&lt;aside class="notes"&gt;</code><p>Only you see these. Press <b>S</b> while presenting and a second window opens with this note, the current
              and the next slide, and a clock — keep it on the laptop and put the deck on the projector (<b>F</b> for full screen).
              Blank lines make paragraphs, lines starting “- ” a list. To print them, <i>Deck → Speaker’s copy</i>.</p></div>
            <textarea class="umx-notes-ta" rows="4" placeholder="What to say on this slide">${esc(notesTxt)}</textarea>
            <div><button type="button" class="umx-btn primary" data-set="notesSave">Save notes</button></div>
          </div>
        </div>
        ${v.secAnchor ? `<p class="umx-set-note">This is a <code>.${v.secAnchor}</code> slide — it shows the theme’s mark itself, so the small corner mark is hidden here.</p>` : ''}
        ` : '<p class="umx-set-note">No slide.</p>'}

        <details class="umx-set-details"><summary>Reference · on an element</summary>
        <p class="umx-set-intro">Set in the markup of the slide; the partial’s doc says where each one goes.</p>
        ${ref([
          ['class="auto-reveal"', 'Fades in after the slide arrives, in document order. <code>data-auto-reveal-delay="ms"</code> on one item overrides the slide’s rhythm. Always visible in print and the overview. ' + '<code>shared/docs/slides/ANIMATION.md</code>'],
          ['class="fragment"', 'Reveal’s own: appears on the next click instead of on a timer.'],
          ['data-count-to="42"', 'On an <code>.auto-reveal</code> element (or inside one) holding only the digits: counts up as it fades in. <code>data-count-from</code> sets the start, <code>data-count-suffix</code> a trailing “%”. Write the final value in the markup — that is what prints.'],
          ['data-mark="off"', 'On a <code>&lt;section&gt;</code>: no small corner mark on this slide (the cover and the closing slide never have one).'],
          ['<aside class="notes">', 'Speaker notes, inside the section — edited above. <b>S</b> opens the speaker view.'],
          ['data-draft', 'Example copy from the slide library that nobody has rewritten yet (<b>+ Slide</b> adds a slide marked this way). Flagged on the bar, listed by <code>check.js</code>; rewriting a text with <b>Text</b> clears it, and the apply-review skill tells Claude to.'],
        ])}
        </details>

        <details class="umx-set-details"><summary>Reference · keys while presenting</summary>
        ${ref([
          ['T', 'Paper / dark / deck default, for this session.'],
          ['Esc · O', 'The overview grid.'],
          ['S', 'Speaker view: notes, current and next slide, a clock, the slide number and — with block lengths set — a pacing clock.'],
          ['Alt+click', 'Zoom into that spot, 2x. Alt+click again or Esc comes back out.'],
          ['F · B', 'Full screen · black out the screen.'],
          ['?', 'Every key, including these.'],
          ['E · C · K · A · D · , · Alt+Shift+R', 'Redline: text, comment, sketch, add a slide, switch deck, settings, open or close it. Inside it: N notes, G go to slide, F preview.'],
        ])}
        </details>

        <details class="umx-set-details"><summary>Reference · fixed by the design system</summary>
        <p class="umx-set-intro">In <code>Reveal.initialize</code> and the same in every deck: <code>width: 1280, height: 720</code>,
          <code>center: true</code>, <code>margin: 0</code>, <code>transition: 'fade'</code>, <code>hash: true</code>. Content past
          720px is cut off silently — split the slide rather than resize the deck. Type, colours and motion live in
          <code>shared/styles.css</code>, never in a deck.</p>
        </details>
      </div>`;
    const body = sheet.querySelector('.umx-set-body');
    if (body) body.scrollTop = scroll;
  }

  async function loadHidden() {
    try { hiddenList = hiddenSlides(await readDeck()); render(); } catch (e) { /* listed when readable */ }
  }

  /* Backup slides (data-visibility="uncounted") live behind the outro: Reveal
     leaves them out of the count, the progress bar and the speaker view's
     pacing, which only adds up when they come last. */
  function backupSlide(v, on) {
    const sec = v.sec;
    if (on && v.secAnchor) return rl.toast('The cover and the outro frame the deck — they cannot be backups', true);
    if (sec.parentElement && sec.parentElement.localName === 'section') return rl.toast('A slide in a vertical stack cannot be a backup — move it out of the stack first', true);
    const all = R.getHorizontalSlides(), counted = R.getSlides();
    const outro = counted[counted.length - 1];
    const p = all.indexOf(sec);
    const to = on ? all.length - 1 : all.indexOf(outro);
    if (p < 0 || to < 0) return rl.toast('Could not place this slide — reload (F5) first', true);
    return apply(EDITS.moveSlide(sec, on ? 'uncounted' : null, on ? null : outro),
      on ? `Slide ${v.slideNo} is a backup, behind the outro` : `Slide ${v.slideNo} is back in the talk`, { slide: [to, 0], sheet: 'settings' });
  }

  function toggle(on) {
    open = on === undefined ? !open : on;
    sheet.hidden = !open;
    ctx.onToggle(open);
    if (open) { render(); loadThemes(); loadHidden(); }
  }

  sheet.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggle(false); return; }
    if (e.target.matches('input, textarea, select')) e.stopPropagation();   // typing is not a key binding
  });
  sheet.addEventListener('click', e => {
    const info = e.target.closest('[data-info]');
    if (info) {
      const r = info.closest('[data-row]');
      if (r.classList.toggle('open')) infoOpen.add(r.dataset.row); else infoOpen.delete(r.dataset.row);
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { const [h, vv] = go.dataset.go.split(',').map(Number); toggle(false); return R.slide(h, vv); }
    const b = e.target.closest('button[data-set]');
    if (!b || b.classList.contains('on') || b.disabled) return;
    const key = b.dataset.set, val = b.dataset.val, v = current();
    const rowEl = b.closest('.umx-set-row');
    const label = (rowEl ? rowEl.querySelector('b').textContent + ': ' : '') + b.textContent;
    const here = { sheet: 'settings' };
    const base = location.href.replace(/[?#].*$/, '');
    if (key === 'close') return toggle(false);
    if (key === 'printView') return window.open(base + '?print-pdf', '_blank');
    if (key === 'notesView') return window.open(base + '?print-pdf&showNotes=separate-page', '_blank');
    if (key === 'runPdf') return job.run('pdf');
    if (key === 'runPdfNotes') return job.run('pdf-notes');
    if (key === 'runPackage') return job.run('package');
    if (key === 'runZip') return job.run('package-zip');
    if (key === 'runShot') return job.run('shots', { slides: v.slideNo });
    if (key === 'runShots') return job.run('shots');
    if (key === 'runTests') return job.run('test');
    if (/^present(Browser|Size|Mode|From)$/.test(key)) { PRESENT[key.slice(7).toLowerCase()] = val; savePresent(); return render(); }
    if (key === 'runPresent') return job.run('present', { browser: PRESENT.browser, size: PRESENT.size, fullscreen: PRESENT.mode === 'full', window: PRESENT.mode === 'window',
      ...(PRESENT.from === 'here' ? { slide: v.slideNo } : {}) });
    if (key === 'rehStart') return startRehearsal();
    if (key === 'rehClear') { try { localStorage.removeItem(REH_KEY); } catch (err) { /* nothing kept */ } rehLast = null; return render(); }
    if (key === 'speakerOn') return apply(EDITS.speakerView(), 'Speaker view on (press S)', here);
    if (key === 'notesSave') return apply(EDITS.speakerNotes(v.sec, sheet.querySelector('.umx-notes-ta').value), 'Speaker notes', here);
    if (key === 'skip' && (val === 'uncounted' || (v.backup && val === ''))) return backupSlide(v, val === 'uncounted');
    if (key === 'skip' && v.backup) return rl.toast('A backup is already out of the talk — Shown moves it back first', true);
    if (key === 'skip') {
      if (v.secAnchor) return rl.toast('The cover and the outro frame the deck — they cannot be skipped', true);
      const i = R.getIndices(v.sec), vertical = !!(v.sec.parentElement && v.sec.parentElement.localName === 'section');
      return apply(EDITS.slideAttr(v.sec, 'data-visibility', 'hidden'), 'Skipped slide ' + v.slideNo,
        { slide: [i.h, vertical ? Math.max(0, (i.v || 0) - 1) : 0] });
    }
    if (key === 'unskip') {
      const hs = hiddenList[+val];
      return hs && apply(EDITS.unskip(hs.k), `Showing “${hs.title}” again`, here);
    }
    if (key === 'brand') apply(EDITS.brand(val), label, here);
    else if (key === 'theme') apply(EDITS.htmlAttr('data-theme', val), label, here);
    else if (key === 'printTheme') apply(EDITS.htmlAttr('data-print-theme', val), label, here);
    else if (key === 'timer') apply(EDITS.timer(val === 'true'), label, here);
    else if (key === 'secTheme') apply(EDITS.slideAttr(v.sec, 'data-theme', val), label, here);
    else if (['controls', 'progress', 'slideNumber'].includes(key)) apply(EDITS.reveal(key, val), label, here);
  });
  sheet.addEventListener('change', e => {
    const t = e.target, key = t.dataset.set, v = current();
    if (!key) return;
    const val = t.value.trim();
    const label = t.closest('.umx-set-row').querySelector('b').textContent;
    const here = { sheet: 'settings' };
    if ((key === 'start' || key === 'secEnd') && val && !/^([01]\d|2[0-3]):[0-5]\d$/.test(val)) return rl.toast('A time is HH:MM, 24-hour — 09:00, 13:30', true);
    if ((key === 'revealStart' || key === 'revealStep') && val && !/^\d+$/.test(val)) return rl.toast('Milliseconds, as a whole number', true);
    if (key === 'secDur' && val && !(/^\d+(\.\d+)?$/.test(val) && +val > 0)) return rl.toast('A length is minutes — 20, or 7.5', true);
    if (key === 'kiosk' && val && !(/^\d+(\.\d+)?$/.test(val) && +val > 0)) return rl.toast('Seconds per slide — 12, or 7.5. Empty turns it off', true);
    if (key === 'secDur') return apply(EDITS.slideAttr(v.sec, 'data-duration', val), label, here);
    if (key === 'kiosk') return apply(EDITS.htmlAttr('data-kiosk', val), label, here);
    if (key === 'format') apply(EDITS.htmlAttr('data-format', val === 'deck' ? '' : val), label, here);
    else if (key === 'title') apply(EDITS.title(val), label, here);
    else if (key === 'lang') apply(EDITS.htmlAttr('lang', val), label, here);
    else if (key === 'start') apply(src => EDITS.bodyAttr('data-presentation-start', val)(EDITS.bodyAttr('data-workshop-start', '')(src)), label, here);   // the old name goes
    else if (key === 'secEnd') apply(EDITS.slideAttr(v.sec, 'data-end', val), label, here);
    else if (key === 'revealStart') apply(EDITS.slideAttr(v.sec, 'data-auto-reveal-start', val), label, here);
    else if (key === 'revealStep') apply(EDITS.slideAttr(v.sec, 'data-auto-reveal-step', val), label, here);
    else if (key === 'secId') {
      if (val && !/^[a-z][\w-]*$/i.test(val)) return rl.toast('An id is letters, digits and dashes, starting with a letter', true);
      if (val && val !== v.secId && document.getElementById(val)) return rl.toast(`“${val}” is already used on this page`, true);
      apply(EDITS.slideId(v.sec, v.secId, val), label, here);
    }
  });
  R.on('slidechanged', render);

  return { toggle, isOpen: () => open, render, rehearsing: () => !!reh };
}
