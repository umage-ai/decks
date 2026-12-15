/* ============================================================
   decks — deck tools for the Redline overlay
   ------------------------------------------------------------
   A Redline overlay extension (see tools/lib/redline.js): the studio lists
   this file in Redline's `extensions` option, and Redline imports it once
   its overlay has booted on a deck. Redline itself does comment (C), text
   (T, or E from the deck) and sketch (K); this adds what is ours:

     ▶ P present: the presenting window (Settings → Present online says
         how), or full screen here when the studio cannot open one
     Deck  a toolbar of its own for the rest, so Redline's bar stays one
         short row (a phone, the Agent beside it); their keys work from
         either toolbar. Beside it, while they apply, "↧ 46px" past the
         fold and "2 drafts" (click: rewrite them with Text)
     G   the slide on screen; click it to jump to a slide
     D   the deck switcher (every .html the studio lists, newest first)
     F   preview: overlay away, full screen, the slide replayed; Esc back
     +   + Slide: a layout from the library, marked draft (redline/add.js);
         + rather than A, which is the Agent's
     ,   Settings: deck and slide knobs, timer, rehearsal, present online
         (redline/settings.js)

   and a "Deck" section in the notes panel (N): PDF, speaker's copy,
   package, screenshots and the presenting window, run by the studio, plus
   a count of any old REVIEW.md notes still open. Notes are grouped per
   slide (by its id, else its number), and the deck is laid out beside the
   panel (or the settings sheet) while it is open.

   Settings and + Slide write index.html through the studio's /_studio/fs,
   finding the slide's bytes by position (redline/source.js). The studio's
   live reload then reloads the page; what to do after it (land on a slide,
   reopen the sheet, say what was saved) waits in sessionStorage.

   Studio-only, like Redline: nothing here ships in a deck or a package.
   Plain browser JS, no build — the studio serves it as it is.
   ============================================================ */

import { makeEdits, srcEls } from './redline/source.js';
import { settingsSheet } from './redline/settings.js';
import { addSlide } from './redline/add.js';

const JOB_LABEL = { pdf: 'PDF', 'pdf-notes': 'Speaker’s copy', package: 'Package', 'package-zip': 'Zip', shots: 'Screenshots', present: 'Presenting window', test: 'Editor tests' };
const AFTER = 'umage-redline-after';
/* The switcher labels what is not a deck (the studio's pageKind, tools/lib/redline.js). */
const KIND_TAG = { report: 'report', page: 'page', fragment: 'no review', off: 'review off' };

export default async function umageDeckTools(rl) {
  const R = window.Reveal;
  if (!R || !R.getCurrentSlide) return;   // not a deck: Redline alone
  window.umageRedline = rl;               // for the console, the tests and shared/scripts.js
  if (!(rl.version >= 2)) return rl.toast('Redline is too old for the deck tools: pull and build it', true);

  // ---- where we are --------------------------------------------------------
  const urlPath = decodeURIComponent(location.pathname);
  const HTML_NAME = /\.html?$/i.test(urlPath) ? urlPath.split('/').pop() : 'index.html';
  const DECK = urlPath.replace(/[^/]*$/, '').replace(/^\/+|\/+$/g, '');   // "2026/my-deck"
  const DECK_FILE = (DECK ? DECK + '/' : '') + HTML_NAME;
  const NOTES_FILE = (DECK ? DECK + '/' : '') + (/^index\.html?$/i.test(HTML_NAME) ? 'REVIEW.md' : HTML_NAME.replace(/\.html?$/i, '') + '.REVIEW.md');
  const slideLabel = (h, v) => (h + 1) + (v ? '.' + (v + 1) : '');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const studioFetch = (url, init) => fetch(url, { cache: 'no-store', ...init });
  const root = document.documentElement;

  let hello = {};
  try { hello = await (await studioFetch('/_studio/hello')).json(); } catch (e) { /* not the studio: nothing writes */ }
  if (hello.dev) devMode();

  // ---- our own layer inside Redline's shadow root (shielded from the deck) --
  const host = document.querySelector('redline-root');
  const layer = host && host.shadowRoot && host.shadowRoot.querySelector('.rl');
  if (!layer) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  layer.append(style);

  // ---- reviewing: zoom and kiosk hold still (shared/scripts.js reads this) --
  const reviewing = () => root.classList.toggle('umage-reviewing', rl.isOpen() && !previewing);
  let previewing = false;
  rl.on('open', reviewing);
  rl.on('close', reviewing);
  reviewing();

  // ---- a modal (decks, go to slide, add a slide) ----------------------------
  let modal = null;
  function closeModal() { if (modal) { modal.remove(); modal = null; } }
  function openModal(kind, build) {
    if (modal && modal.dataset.kind === kind) return closeModal();
    closeModal();
    if (sheet.isOpen()) sheet.toggle(false);
    if (!rl.isOpen()) rl.open();
    modal = document.createElement('div');
    modal.className = 'umx-modal';
    modal.dataset.kind = kind;
    layer.append(modal);
    build(modal);
  }
  rl.on('close', closeModal);
  rl.on('mode', m => { if (m !== 'idle') closeModal(); });

  // ---- writing the deck -----------------------------------------------------
  async function readDeck() {
    const r = await studioFetch('/_studio/fs/read?p=' + encodeURIComponent(DECK_FILE));
    if (!r.ok) throw new Error(`The studio could not read ${DECK_FILE} (${r.status})`);
    return r.text();
  }
  /* Read, change, write — never from the page. Then the studio's live
     reload reloads us; `after` says where to land and what to reopen. */
  async function apply(fn, what, after = {}) {
    try {
      const src = await readDeck();
      const next = fn(src);
      if (next === src) { rl.toast('Already so — nothing to change'); return false; }
      try { sessionStorage.setItem(AFTER, JSON.stringify({ to: urlPath, msg: `Saved · ${what}`, ...after })); } catch (e) { /* lands without the message */ }
      const w = await studioFetch('/_studio/fs/write?p=' + encodeURIComponent(DECK_FILE), { method: 'POST', body: next });
      if (!w.ok) { sessionStorage.removeItem(AFTER); throw new Error(`The studio refused the write (${w.status})`); }
      setTimeout(() => location.reload(), 2500);   // live reload normally gets there first
      return true;
    } catch (err) { rl.toast(err.message, true); return false; }
  }
  const redlineApi = (p, init) => studioFetch('/__redline' + p, { ...init, headers: { 'x-redline': '1', 'content-type': 'application/json', ...(init && init.headers) } });
  async function createNote({ page, body, whole = true }) {
    const r = await redlineApi('/notes', { method: 'POST', body: JSON.stringify({ note: {
      type: 'comment', page, whole, url: location.href, title: document.title, body,
      viewport: [innerWidth, innerHeight, devicePixelRatio], theme: root.getAttribute('data-theme') === 'light' ? 'light' : 'dark' } }) });
    if (!r.ok) throw new Error(`Redline did not take the note (${r.status})`);
    return r.json();
  }
  const deleteNote = id => redlineApi('/notes/' + id, { method: 'DELETE' }).catch(() => {});

  // ---- studio jobs: one at a time, shown in the panel and the sheet ---------
  const jobEl = document.createElement('div');
  jobEl.className = 'umx-job';
  const job = {
    state: null,
    can: t => !!(hello.tasks && hello.tasks.includes(t)),
    html() {
      const s = job.state;
      if (!s) return '';
      const label = JOB_LABEL[s.task];
      if (s.phase === 'running') return `${label} · ${esc(s.last || 'starting…')}`;
      if (s.task === 'test') return `${label} · ${esc(s.last || '')}`;
      if (s.task === 'present' && s.phase === 'done') return 'Presenting window open · share that window in the meeting';
      if (s.phase === 'done') return `${label} ready${s.file ? ` · <a href="${esc(s.file)}" target="_blank" rel="noopener">open ↗</a>` : ''}`;
      return `${label} failed · ${esc(s.last || '')}`;
    },
    paint() {
      jobEl.innerHTML = job.html();
      for (const el of layer.querySelectorAll('.umx-sheet-job')) el.innerHTML = job.html();
    },
    async run(task, extra) {
      if (job.state && job.state.phase === 'running') return rl.toast('One job at a time — wait for the current one', true);
      if (!job.can(task)) return rl.toast(`This studio cannot run ${JOB_LABEL[task]} — restart node tools/studio.js`, true);
      job.state = { task, phase: 'running', last: '' };
      sheet.render();
      job.paint();
      try {
        const r = await studioFetch('/_studio/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, deck: DECK, ...extra }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
        const reader = r.body.getReader(), dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('@@done') && !l.startsWith('$ '));
          if (lines.length) { job.state.last = lines[lines.length - 1].replace(/^(Wrote|Browse them:) .*[\\/]/, '$1 '); job.paint(); }
        }
        const m = /@@done (\{.*\})/.exec(buf);
        const res = m ? JSON.parse(m[1]) : { ok: false };
        job.state.phase = res.ok ? 'done' : 'failed';
        job.state.file = res.file;
        rl.toast(res.ok ? `${JOB_LABEL[task]} ready` : `${JOB_LABEL[task]} failed`, !res.ok);
      } catch (err) {
        job.state.phase = 'failed';
        job.state.last = err.message;
        rl.toast(err.message, true);
      }
      job.paint();
    },
  };

  // ---- lay the deck out beside the notes panel or the settings sheet --------
  const reveal = document.querySelector('.reveal');
  const SHEET_W = 460;
  function layout() {
    if (!reveal) return;
    const p = rl.panelState();
    const width = !rl.isOpen() ? 0 : sheet.isOpen() ? SHEET_W : p.open ? p.width : 0;
    if (width) reveal.style.setProperty('width', `calc(100% - ${width}px)`, 'important');
    else reveal.style.removeProperty('width');
    requestAnimationFrame(() => R.layout());
  }
  rl.on('panel', p => { if (p.open && sheet.isOpen()) sheet.toggle(false); layout(); });
  rl.on('close', () => { if (sheet.isOpen()) sheet.toggle(false); layout(); });
  rl.on('open', layout);

  const ctx = { rl, R, esc, slideLabel, DECK, HTML_NAME, layer, studioFetch, readDeck, apply, job, srcEls,
    edits: makeEdits(HTML_NAME, R), createNote, deleteNote, openModal, closeModal, dev: !!hello.dev,
    onToggle(on) {
      if (on) { closeModal(); if (!rl.isOpen()) rl.open(); if (rl.panelState().open) rl.togglePanel(false); }
      layer.classList.toggle('umx-sheet-on', on);   // Redline's bar and toasts centre left of the sheet
      layout();
      renderButtons(true);
    } };
  const sheet = settingsSheet(ctx);
  const adder = addSlide(ctx);

  // ---- the slide on screen: number + flags (G) ------------------------------
  function slideState() {
    const sec = R.getCurrentSlide(), i = R.getIndices();
    if (!sec) return null;
    const paged = root.classList.contains('paged-pages');
    const over = (paged ? sec.scrollHeight : sec.offsetHeight) - (R.getConfig().height || 720);
    return { label: slideLabel(i.h, i.v || 0), total: R.getHorizontalSlides().length, over, drafts: sec.querySelectorAll('[data-draft]').length };
  }
  // ▶ (P): present. The presenting window with the choices last made in
  // Settings → Present online when the studio can open one; else Preview.
  function present() {
    if (HTML_NAME !== 'index.html' || !job.can('present')) return preview();
    const i = R.getIndices();
    let p = { browser: 'chrome', size: '1280x720', mode: 'frameless', from: 'start' };
    try { Object.assign(p, JSON.parse(localStorage.getItem('umage-present') || '{}')); } catch (err) { /* defaults */ }
    return job.run('present', { browser: p.browser, size: p.size, fullscreen: p.mode === 'full', window: p.mode === 'window', ...(p.from === 'here' ? { slide: slideLabel(i.h, i.v || 0) } : {}) });
  }

  // The tools, in the order the Deck toolbar shows them. Their keys work from
  // either toolbar (onKey below), so they are listed once, here.
  const TOOLS = s => [
    { id: 'umage-slide', label: `Slide ${s.label}`, key: 'g', title: `Slide ${s.label} of ${s.total} — click (or G) to go to another`, onClick: gotoSlide },
    { id: 'umage-decks', label: 'Decks', key: 'd', title: 'Switch to another deck', onClick: decks },
    { id: 'umage-preview', label: 'Preview', key: 'f', title: 'Full screen, slide replayed; Esc comes back', onClick: preview },
    { id: 'umage-add', label: '+ Slide', key: '+', title: 'Add a slide from the library, after this one', onClick: () => adder.open() },
    { id: 'umage-settings', label: 'Settings', key: ',', title: 'Deck and slide settings', active: () => sheet.isOpen(), onClick: () => sheet.toggle() },
  ];
  // U+FE0E: the triangle as text, not the emoji a phone would draw.
  const PLAY = { id: 'umage-play', label: '▶︎', key: 'p', onClick: present,
    title: 'Present — opens the presenting window (Settings → Present online sets how); without the studio’s window, full screen here' };

  // Redline's own bar stays short — it is shared with Redline's modes and the
  // Agent, and it is one row on a phone: ▶, Deck (the rest of the tools, in a
  // toolbar of their own, the way the Agent does it), and a flag for each
  // thing wrong with the slide on screen, only while it is. A Redline older
  // than v5 has no extension toolbars: everything goes on its bar as before.
  const flagButtons = s => [
    s.over > 0 && { id: 'umage-fold', label: `↧ ${s.over}px`, active: () => true,
      title: `${s.over}px past the 720px fold: below it the slide is cut off, in the room and in the PDF. Split the slide, or shorten it.`,
      onClick: () => rl.toast(`${s.over}px past the fold — split the slide or shorten it`, true) },
    s.drafts > 0 && { id: 'umage-drafts', label: `${s.drafts} draft${s.drafts > 1 ? 's' : ''}`, active: () => true,
      title: 'Library copy nobody has rewritten yet (data-draft). Click to rewrite with Text; applying clears the mark.',
      onClick: () => { rl.setMode('text'); rl.toast('Click a draft text and write the real copy; Apply to file clears its draft mark'); } },
  ].filter(Boolean);
  const kbd = k => k === ',' ? ',' : k.toUpperCase();
  const deckBar = rl.version >= 5 ? rl.addToolbar({
    id: 'umage-deck', title: 'Deck', backTitle: 'Back to the Redline toolbar (Esc)',
    render(el) {
      const s = slideState();
      if (!s) return;
      // Key hints are for a keyboard: none on a phone, where the row must fit.
      const css = document.createElement('style');
      css.textContent = '@media (hover: none), (max-width: 560px) { kbd { display: none; } }';
      el.append(css);
      for (const b of [PLAY, ...TOOLS(s)]) {
        const btn = document.createElement('button');
        btn.dataset.ext = b.id;
        btn.title = `${b.title} (${kbd(b.key)})`;
        if (b.active && b.active()) btn.className = 'on';
        btn.append(b.label);
        const k = document.createElement('kbd');
        k.textContent = kbd(b.key);
        btn.append(k);
        btn.addEventListener('click', () => b.onClick());
        el.append(btn);
      }
    },
  }) : null;

  let shownIds = '';
  function renderButtons() {
    const s = slideState();
    if (!s) return;
    const buttons = deckBar
      ? [PLAY, { id: 'umage-deck', label: 'Deck', title: `Slide ${s.label} of ${s.total} — the deck tools: go to a slide, switch deck, preview, add a slide, settings`,
        active: () => deckBar.isOpen(), onClick: () => deckBar.show() }, ...flagButtons(s)]
      : [TOOLS(s)[0], ...flagButtons(s), ...TOOLS(s).slice(1), PLAY];
    const ids = buttons.map(b => b.id).join();
    if (ids !== shownIds) {
      for (const id of shownIds.split(',').filter(Boolean)) rl.removeButton(id);
      shownIds = ids;
    }
    // With the Deck toolbar the keys are ours (below), so the bar's buttons
    // carry no key hint and stay narrow; without it, Redline's.
    buttons.forEach(b => rl.addButton(deckBar ? { ...b, key: undefined, title: b.key ? `${b.title} (${kbd(b.key)})` : b.title } : b));
    if (deckBar && deckBar.isOpen()) deckBar.render();
  }
  let lastState = '';
  const refreshButtons = () => {
    const s = slideState();
    const sig = s ? `${s.label}|${s.over > 0 ? s.over : 0}|${s.drafts}|${sheet.isOpen()}` : '';
    if (sig !== lastState) { lastState = sig; renderButtons(); }
  };
  // P G D F A , with the overlay open, whichever toolbar is showing. Redline's
  // own listener runs first (it was added first, also on window, capturing)
  // and passes on any key that is not its own; a field being typed in keeps
  // its keys.
  if (deckBar) window.addEventListener('keydown', e => {
    if (!rl.isOpen() || e.ctrlKey || e.metaKey || e.altKey || modal) return;
    const t = e.composedPath()[0];
    if (t && t.nodeType === 1 && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const s = slideState();
    const b = s && [PLAY, ...TOOLS(s)].find(x => x.key === e.key.toLowerCase());
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    b.onClick();
  }, true);

  // ---- notes per slide, pinned to the slide rather than its position -------
  // A slide with an id is "/2026/my-deck#agenda" wherever it moves; any other
  // is "/2026/my-deck#slide-8", numbered as people number slides (8, 7.2).
  // The studio groups by path (pageKey: 'path'), which is what a deck falls
  // back to when this extension is not loaded: one notes file for the deck.
  const slideKey = () => {
    const sec = R.getCurrentSlide(), i = R.getIndices();
    if (!sec) return null;
    return sec.id ? sec.id : 'slide-' + slideLabel(i.h, i.v || 0);
  };
  const keyFn = (loc, builtIn) => { const k = slideKey(); return k ? builtIn.split('#')[0] + '#' + k : null; };
  rl.setPageKey(keyFn);

  R.on('slidechanged', () => {
    rl.setPageKey(keyFn);   // re-key now, not at Redline's next poll
    refreshButtons();
    if (modal && modal.dataset.kind === 'goto') closeModal();
  });
  setInterval(() => { if (rl.isOpen()) refreshButtons(); }, 1000);   // live as text is edited
  refreshButtons();

  function gotoSlide() {
    openModal('goto', m => {
      const s = slideState();
      m.innerHTML = `<header><b>Go to slide</b><input placeholder="7, or 7.2 for a vertical slide" aria-label="Slide number"></header>
        <div class="umx-flags">
          <div>Slide ${esc(s.label)} of ${s.total} — numbered as Redline’s notes, shoot.js and the speaker’s copy number them.</div>
          ${s.over > 0 ? `<div class="warn">↧ ${s.over}px past the fold: content below 720px is cut off. Split the slide, or shorten it.</div>` : ''}
          ${s.drafts ? `<div class="warn">${s.drafts} draft text${s.drafts > 1 ? 's' : ''}: library copy nobody has rewritten. <button class="umx-btn" data-act="text">Rewrite with Text (T)</button></div>` : ''}
        </div>`;
      const input = m.querySelector('input');
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const mm = /^\s*(\d+)(?:\.(\d+))?\s*$/.exec(input.value);
        if (!mm) return rl.toast('A slide number, like 7 or 7.2', true);
        closeModal();
        R.slide(+mm[1] - 1, mm[2] ? +mm[2] - 1 : 0);
      });
      const t = m.querySelector('[data-act="text"]');
      if (t) t.addEventListener('click', () => { closeModal(); rl.setMode('text'); rl.toast('Click an outlined text and write the real copy; Apply to file clears its draft mark'); });
      input.focus();
    });
  }

  // ---- deck switcher (D) ------------------------------------------------------
  const pageOf = rel => '/' + rel.replace(/(^|\/)index\.html?$/i, '$1').replace(/\/+$/, '');
  function openCount(key) {
    return rl.notes('all').filter(n => !n.done && (n.page === key || n.page.startsWith(key + '#'))).length;
  }
  function decks() {
    openModal('decks', async m => {
      m.innerHTML = `<header><b>Decks</b><input placeholder="Search name, path, title" aria-label="Search decks"></header><div class="umx-list"><div class="umx-row"><span>Loading…</span></div></div>`;
      const input = m.querySelector('input'), list = m.querySelector('.umx-list');
      input.focus();
      let all = [];
      try { all = await (await studioFetch('/_studio/decks')).json(); }
      catch (e) { list.innerHTML = `<div class="umx-row"><span>The studio did not answer: ${esc(e.message)}</span></div>`; return; }
      const here = pageOf(urlPath.replace(/^\//, ''));
      let shown = [];
      const paint = () => {
        const q = input.value.trim().toLowerCase();
        shown = all.filter(d => !q || (d.rel + ' ' + d.title).toLowerCase().includes(q)).slice(0, 80);
        list.innerHTML = shown.map((d, i) => {
          const key = pageOf(d.rel), n = openCount(key);
          const name = /(^|\/)index\.html?$/i.test(d.rel) ? d.rel.replace(/\/?index\.html?$/i, '').split('/').pop() || 'repo root' : d.rel.split('/').pop();
          return `<div class="umx-row${i === 0 ? ' sel' : ''}${key === here ? ' here' : ''}" data-i="${i}"><small>${esc(d.rel)}</small><b>${esc(name)}${KIND_TAG[d.kind] ? `<i class="umx-kind">${KIND_TAG[d.kind]}</i>` : ''}</b>`
            + `${n ? `<span class="cnt" title="open Redline notes">${n}</span>` : '<span></span>'}<button class="umx-hide" data-hide="${i}" title="Hide from this list and the studio's front page (switcher-ignore.json)">hide</button>`
            + (d.title ? `<span style="grid-column:1/-1">${esc(d.title)}</span>` : '') + '</div>';
        }).join('') || '<div class="umx-row"><span>Nothing matches.</span></div>';
      };
      const go = d => { closeModal(); location.href = '/' + d.rel.replace(/(^|\/)index\.html?$/i, '$1'); };
      paint();
      input.addEventListener('input', paint);
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
        else if (e.key === 'Enter' && shown[0]) { e.preventDefault(); go(shown[0]); }
      });
      list.addEventListener('click', async e => {
        const hide = e.target.closest('[data-hide]');
        if (hide) {
          e.stopPropagation();
          const d = shown[+hide.dataset.hide];
          try {
            let ignore = [];
            const r = await studioFetch('/_studio/fs/read?p=switcher-ignore.json');
            if (r.ok) ignore = JSON.parse(await r.text());
            if (!ignore.includes(d.rel)) ignore.push(d.rel);
            const w = await studioFetch('/_studio/fs/write?p=switcher-ignore.json', { method: 'POST', body: JSON.stringify(ignore, null, 2) + '\n' });
            if (!w.ok) throw new Error(w.statusText);
            all = all.filter(x => x !== d);
            paint();
            rl.toast(`Hidden: ${d.rel} (switcher-ignore.json)`);
          } catch (err) { rl.toast(`Could not hide it: ${err.message}`, true); }
          return;
        }
        const row = e.target.closest('[data-i]');
        if (row) go(shown[+row.dataset.i]);
      });
    });
  }

  // ---- preview (F): this slide as the room sees it ------------------------------
  function replaySlide() {
    const cur = R.getCurrentSlide(), i = R.getIndices();
    const ev = new Event('slidechanged', { bubbles: true });
    Object.assign(ev, { currentSlide: cur, previousSlide: cur, indexh: i.h, indexv: i.v || 0 });
    reveal.dispatchEvent(ev);
  }
  function preview() {
    previewing = true;
    rl.close();
    const back = () => {
      if (document.fullscreenElement) return;
      document.removeEventListener('fullscreenchange', back);
      previewing = false;
      rl.open();
    };
    const fs = root.requestFullscreen ? root.requestFullscreen() : Promise.reject(new Error('no full screen'));
    fs.then(() => document.addEventListener('fullscreenchange', back),
      () => { previewing = false; reviewing(); rl.toast('Full screen was refused; Alt+Shift+R brings the overlay back'); });
    requestAnimationFrame(replaySlide);
  }

  // ---- the Deck section in the notes panel: studio jobs ---------------------------
  // Built once and moved into each panel render, so a job's progress can be
  // painted straight into it without re-rendering the panel (which would
  // clobber a note being typed there).
  const box = document.createElement('div');
  box.className = 'umx-deck';
  box.innerHTML = `<code>${esc(DECK || '/')}${HTML_NAME === 'index.html' ? '' : ' · ' + esc(HTML_NAME)}</code>
    <div class="row">
      <button class="umx-btn primary" data-job="pdf" title="tools/export-pdf.js → ${esc(DECK.split('/').pop())}.pdf">PDF</button>
      <button class="umx-btn" data-job="pdf-notes" title="export-pdf.js --notes: every slide, then its speaker notes">Speaker’s copy</button>
      <button class="umx-btn" data-job="package" title="tools/package-deck.js: one offline folder + its PDF">Package</button>
      <button class="umx-btn" data-job="package-zip" title="package-deck.js --zip: the package, and package.zip to upload (index.html at its root)">Zip</button>
    </div>
    <div class="row">
      <button class="umx-btn" data-job="shots" data-scope="slide" title="tools/shoot.js, both surfaces → screenshots/">Screenshot this slide</button>
      <button class="umx-btn" data-job="shots" title="Every slide, both surfaces → screenshots/">All slides</button>
      <button class="umx-btn" data-job="present" title="tools/present.js with the choices last made in Settings → Present online">Present online</button>
    </div>
    <div class="umx-classic"></div>`;
  box.insertBefore(jobEl, box.querySelector('.umx-classic'));
  const classicEl = box.querySelector('.umx-classic');
  if (HTML_NAME !== 'index.html') jobEl.textContent = 'The exporters print the folder’s index.html, not this page.';
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-job]');
    if (!b) return;
    const task = b.dataset.job, i = R.getIndices();
    if (task === 'shots') return job.run('shots', b.dataset.scope === 'slide' ? { slides: slideLabel(i.h, i.v || 0) } : {});
    if (task === 'present') return present();   // ▶'s, with the choices Settings → Present online keeps
    job.run(task, {});
  });

  // Notes the retired classic editor left in REVIEW.md: still the apply-review skill's.
  (async () => {
    try {
      const st = await (await studioFetch('/_studio/fs/stat?p=' + encodeURIComponent(NOTES_FILE))).json();
      if (st.type !== 'file') return;
      const r = await studioFetch('/_studio/fs/read?p=' + encodeURIComponent(NOTES_FILE));
      if (!r.ok) return;
      const open = ((await r.text()).match(/^### \[ \]/gm) || []).length;
      if (open) classicEl.innerHTML = `${open} open note${open > 1 ? 's' : ''} from the old editor in <code>${esc(NOTES_FILE)}</code> — <i>apply the review notes</i> works through them.`;
    } catch (e) { /* no studio: nothing to say */ }
  })();

  rl.addPanelSection({ id: 'umage-deck', title: 'Deck', render: el => el.append(box) });

  rl.on('sourceWritten', w => rl.toast(`Saved to ${w.file}${w.line ? ':' + w.line : ''} — the deck reloads on this slide`));

  // ---- dev mode (studio --dev): the page's errors print in the studio's terminal --
  function devMode() {
    const log = (level, msg, where) => {
      try { fetch('/_studio/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ level, msg: String(msg), where: where || location.pathname + location.hash }), keepalive: true }).catch(() => {}); }
      catch (e) { /* never let logging break the page */ }
    };
    window.addEventListener('error', e => log('error', e.message, e.filename ? `${e.filename.replace(location.origin, '')}:${e.lineno}:${e.colno}` : ''));
    window.addEventListener('unhandledrejection', e => log('rejection', (e.reason && (e.reason.stack || e.reason.message)) || e.reason));
    const toast = rl.toast;
    rl.toast = (msg, error) => { if (error) log('toast', msg); return toast(msg, error); };
    log('info', `deck tools up on ${DECK_FILE}`);
  }

  // ---- after a write of ours reloaded the page; and keys pressed before we loaded --
  try {
    const a = JSON.parse(sessionStorage.getItem(AFTER) || 'null');
    sessionStorage.removeItem(AFTER);
    if (a && a.to === urlPath) {
      if (a.slide) R.slide(a.slide[0], a.slide[1] || 0);
      if (a.sheet === 'settings') sheet.toggle(true);
      if (a.msg) rl.toast(a.msg);
    }
  } catch (e) { /* lands as it is */ }
  // Asked for from the deck before this module had loaded (D, A or comma with the overlay closed).
  window.umageRedlineDeck = {
    pending() {
      const m = window.umageRedlinePending;
      window.umageRedlinePending = null;
      if (m === 'switch') decks();
      else if (m === 'add') adder.open();
      else if (m === 'settings') sheet.toggle();
    },
  };
  window.umageRedlineDeck.pending();
  layout();
}

const CSS = `
  .umx-modal { position: fixed; left: 50%; top: 12vh; transform: translateX(-50%); width: min(560px, calc(100vw - 32px));
    max-height: 70vh; display: flex; flex-direction: column; background: var(--bg); border: 1px solid var(--line);
    border-radius: 12px; box-shadow: 0 16px 50px rgba(0,0,0,.45); pointer-events: auto; overflow: hidden; }
  .umx-modal header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--line); }
  .umx-modal header b { font-weight: 700; }
  .umx-modal input, .umx-modal textarea, .umx-sheet input, .umx-sheet textarea, .umx-sheet select { font: inherit; color: var(--fg); background: var(--bg-2);
    border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; outline: none; box-sizing: border-box; }
  .umx-modal header input { flex: 1; }
  .umx-modal textarea, .umx-sheet textarea { width: 100%; resize: vertical; }
  .umx-modal input:focus, .umx-modal textarea:focus, .umx-sheet input:focus, .umx-sheet textarea:focus, .umx-sheet select:focus { border-color: var(--ink); }
  .umx-list { overflow: auto; padding: 4px; }
  .umx-row { display: grid; grid-template-columns: 1fr auto auto; gap: 2px 10px; align-items: center; padding: 7px 10px; border-radius: 8px; cursor: pointer; }
  .umx-row:hover, .umx-row.sel { background: var(--bg-3); }
  .umx-row small { grid-column: 1 / -1; color: var(--fg-3); font-size: 11px; }
  .umx-row span { color: var(--fg-2); font-size: 12px; }
  .umx-row .cnt { color: #fff; background: var(--ink); border-radius: 9px; padding: 0 6px; font-size: 11px; font-weight: 650; }
  .umx-row .umx-kind { font-style: normal; font-weight: 400; font-size: 10px; color: var(--fg-3); border: 1px solid var(--line); border-radius: 9px; padding: 0 6px; margin-left: 6px; vertical-align: 1px; }
  .umx-row.here b::after { content: '  · this deck'; color: var(--fg-3); font-weight: 400; }
  .umx-hide { color: var(--fg-3); font-size: 11px; padding: 2px 6px; border-radius: 6px; }
  .umx-hide:hover { color: var(--fg); background: var(--bg-2); }
  .umx-flags { padding: 8px 12px 12px; color: var(--fg-2); display: grid; gap: 6px; font-size: 12px; }
  .umx-flags:empty { display: none; }
  .umx-flags a { color: var(--ink-2); }
  .umx-flags .warn { color: var(--ink-2); }
  .umx-add-detail { display: grid; gap: 8px; padding: 8px 10px; }
  .umx-add-detail p { margin: 0; color: var(--fg-2); font-size: 12px; line-height: 1.5; }
  .umx-actions { display: flex; align-items: center; gap: 6px; }
  .umx-actions span { flex: 1; color: var(--fg-3); font-size: 11px; }
  .umx-btn { padding: 5px 10px; border-radius: 8px; background: var(--bg-3); color: var(--fg); }
  .umx-btn:hover { background: var(--line); }
  .umx-btn.primary { background: var(--ink); color: #fff; }
  .umx-btn[disabled] { opacity: .45; cursor: default; }
  .umx-deck { display: grid; gap: 8px; color: var(--fg-2); font-size: 12px; }
  .umx-deck .row { display: flex; flex-wrap: wrap; gap: 6px; }
  code { font: 11px ui-monospace, SFMono-Regular, Consolas, monospace; color: var(--fg-3); }
  .umx-deck a, .umx-sheet a { color: var(--ink-2); }
  .umx-job:empty, .umx-classic:empty { display: none; }
  .umx-muted { color: var(--fg-3); }
  .umx-warn { color: var(--ink-2); }
  .umx-ok { color: var(--ok); }

  .umx-sheet { position: fixed; top: 0; right: 0; bottom: 0; width: ${460}px; max-width: 100vw; display: flex; flex-direction: column;
    background: var(--bg); border-left: 1px solid var(--line); pointer-events: auto; color: var(--fg-2); font-size: 13px; box-sizing: border-box; }
  .umx-sheet[hidden] { display: none; }
  .umx-sheet-on .bar, .umx-sheet-on .toast { --panel-w: ${460}px; }
  .umx-set-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--line); }
  .umx-set-head b { color: var(--fg); font-size: 15px; font-weight: 650; }
  .umx-set-head span { flex: 1; color: var(--fg-3); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .umx-x { color: var(--fg-3); padding: 2px 6px; border-radius: 6px; }
  .umx-x:hover { color: var(--fg); background: var(--bg-3); }
  .umx-set-body { overflow-y: auto; padding: 2px 14px 20px; }
  .umx-set-body h3 { margin: 18px 0 2px; color: var(--fg-3); font-size: 11px; font-weight: 650; letter-spacing: .08em; text-transform: uppercase; }
  .umx-set-body h3 span { letter-spacing: 0; margin-left: 4px; color: var(--fg-2); }
  .umx-set-intro, .umx-set-note { margin: 10px 0 4px; font-size: 12px; line-height: 1.55; color: var(--fg-3); }
  .umx-i-inline { display: inline-grid; place-items: center; width: 14px; height: 14px; border: 1px solid var(--line); border-radius: 50%; font-size: 9px; }
  .umx-set-row { display: grid; grid-template-columns: 1fr auto; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); align-items: center; }
  .umx-set-wide { grid-template-columns: 1fr; align-items: start; }
  .umx-set-what b { color: var(--fg); font-weight: 600; margin-right: 4px; }
  .umx-set-what p { margin: 2px 0 0; font-size: 12px; line-height: 1.55; color: var(--fg-2); }
  .umx-set-what p b { color: var(--fg); margin: 0; }
  .umx-info { width: 16px; height: 16px; border: 1px solid var(--line); border-radius: 50%; color: var(--fg-3); font-size: 10px; line-height: 14px; padding: 0; vertical-align: 1px; }
  .umx-info:hover, .umx-set-row.open .umx-info { border-color: var(--ink); color: var(--ink-2); }
  .umx-set-more { display: none; margin-top: 4px; }
  .umx-set-row.open .umx-set-more { display: block; }
  .umx-set-keep { margin-top: 3px; font-size: 12px; line-height: 1.5; color: var(--fg-3); display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; }
  .umx-set-keep .umx-keep { color: var(--fg-2); }
  .umx-set-ctl input { width: 170px; }
  .umx-set-ctl input.short { width: 80px; }
  .umx-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 7px; overflow: hidden; }
  .umx-seg button { padding: 4px 9px; color: var(--fg-2); font-size: 12px; }
  .umx-seg button + button { border-left: 1px solid var(--line); }
  .umx-seg button:hover { color: var(--fg); background: var(--bg-3); }
  .umx-seg button.on { background: var(--ink); color: #fff; font-weight: 600; cursor: default; }
  .umx-pair { display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
  .umx-pair input { width: 70px; }
  .umx-set-ref { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12px; }
  .umx-set-ref td { padding: 6px 10px 6px 0; border-bottom: 1px solid var(--line); vertical-align: top; line-height: 1.5; color: var(--fg-2); }
  .umx-set-ref td:first-child { width: 36%; }
  .umx-set-sub { padding: 10px 0 12px; border-bottom: 1px solid var(--line); font-size: 12px; }
  .umx-set-sub > b { color: var(--fg); }
  .umx-set-sub .umx-btn { margin-top: 10px; }
  .umx-order tr[data-go], .umx-reh-slides tr[data-go] { cursor: pointer; }
  .umx-order tr[data-go]:hover td, .umx-reh-slides tr[data-go]:hover td { color: var(--fg); }
  .umx-order td:first-child, .umx-reh-slides td:first-child { width: 42px; }
  .umx-order td:nth-child(3), .umx-order td:nth-child(4), .umx-reh-slides td:last-child { white-space: nowrap; text-align: right; }
  .umx-reh-slides td:nth-child(3) { width: 30%; }
  .umx-bar-ms { display: block; height: 6px; width: var(--w); background: var(--ink); border-radius: 3px; opacity: .7; }
  .umx-skipped { display: flex; flex-direction: column; gap: 6px; font-size: 12px; text-align: right; }
  .umx-notes-ta { margin: 8px 0 6px; }
  .umx-set-details { margin-top: 18px; border-top: 1px solid var(--line); padding-top: 10px; }
  .umx-set-details summary { cursor: pointer; color: var(--fg-2); font-size: 12px; }
  .umx-set-details summary:hover, .umx-set-details[open] summary { color: var(--fg); }
`;
