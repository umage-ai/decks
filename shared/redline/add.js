/* ============================================================
   decks — + Slide (+) for the Redline deck tools
   ------------------------------------------------------------
   A partial from shared/slides, after the slide on screen, with every text
   it brings marked data-draft until somebody rewrites it. Edits here are
   mostly made by an agent, so example copy has to be impossible to miss:
   the bar flags it, check.js lists it, and the slide arrives with a
   Redline note asking for the real copy (plus, optionally, what the person
   wants the slide to say).

   Where it goes: after this slide — but before the outro, which has to
   stay last for the wordmark. Added after a backup slide, it is a backup
   too. Only the layouts that fit the deck's format are offered: page-* on
   paper (then the deck layouts, which compose on a page), card-* for
   social, the rest for a 16:9 deck.
   ============================================================ */

import { draftMark, innerAt, norm, tokenize } from './source.js';

export function addSlide(ctx) {
  const { rl, R, esc, slideLabel, DECK, edits: EDITS, apply, studioFetch, openModal, closeModal } = ctx;
  let partials = null;

  /* shared/slides plus the project's own folders (decks.json "partials"),
     listed by the studio: a project partial beats the runtime's of the same name. */
  async function loadPartials() {
    if (partials) return partials;
    const r = await studioFetch('/_studio/partials');
    if (!r.ok) throw new Error(`the studio did not list the partials (${r.status}) — restart it`);
    return (partials = await r.json());
  }

  function insertPlace() {
    const sec = R.getCurrentSlide();
    if (!sec) return null;
    const i = R.getIndices(sec), h = i.h, v = i.v || 0;
    const vertical = !!(sec.parentElement && sec.parentElement.localName === 'section');
    const counted = R.getSlides();
    const backup = !vertical && sec.getAttribute('data-visibility') === 'uncounted';
    const before = !vertical && h > 0 && sec.classList.contains('slide-outro');
    const at = before ? [h, 0] : vertical ? [h, v + 1] : [h + 1, 0];
    return { sec, before, at, backup, label: before ? `before slide ${slideLabel(h, v)} (the outro stays last)` : `after slide ${slideLabel(h, v)}${backup ? ', as a backup' : ''}` };
  }

  const fits = all => {
    const kind = typeof window.UMAGE_FORMAT === 'object' ? window.UMAGE_FORMAT.kind : 'deck';
    const fam = n => n.startsWith('page-') ? 'paper' : n.startsWith('card-') ? 'social' : 'deck';
    const out = all.filter(p => kind === 'social' ? fam(p.name) === 'social' : kind === 'paper' ? fam(p.name) !== 'social' : fam(p.name) === 'deck');
    if (kind === 'paper') out.sort((a, b) => (fam(b.name) === 'paper') - (fam(a.name) === 'paper'));
    return out;
  };

  /* The note goes in first, keyed to where the slide will be, so the deck
     reloads (on the file write) with it already there. */
  async function insert(p, instruction) {
    const place = insertPlace();
    if (!place) return;
    try {
      const pt = tokenize(p.text);
      const k0 = pt.findIndex(x => x.type === 'start' && x.name === 'section');
      const r0 = k0 >= 0 && innerAt(pt, k0);
      if (!r0) throw new Error(p.file + ' has no <section>');
      let html = p.text.slice(pt[k0].start, p.text.indexOf('>', r0.end) + 1);
      // Partials are written for a deck one folder down (../shared/…, ../brand/…);
      // this one may sit deeper, so every path climbing out of the deck climbs further.
      const up = '../'.repeat(DECK.split('/').filter(Boolean).length);
      html = html.replace(/(["'(])\.\.\/(?!\.\.\/)/g, `$1${up}`);
      const marked = draftMark(html, p.name);
      if (place.backup) marked.html = marked.html.replace(/^<section/, '<section data-visibility="uncounted"');
      const id = (/^<section\b[^>]*\sid="([^"]+)"/.exec(marked.html) || [])[1];
      const key = id || 'slide-' + slideLabel(place.at[0], place.at[1]);
      const standing = `New “${p.name}” slide from the library: all ${marked.count} texts on it are the library's example copy, marked data-draft. Write the real copy for this deck, removing data-draft from each text and from the <section> as you go. Check the fold after (it is a new layout on this slide).`;
      const note = await ctx.createNote({ page: rl.page().split('#')[0] + '#' + key, whole: true,
        body: (instruction && instruction.trim() ? instruction.trim() + '\n\n' : '') + standing });
      const ok = await apply(EDITS.insertSlide(place.sec, marked.html, place.before),
        `Added “${p.name}” · ${marked.count} draft texts`, { slide: place.at });
      if (!ok && note) ctx.deleteNote(note.id);
    } catch (err) { rl.toast(err.message, true); }
  }

  function open() {
    openModal('add', async m => {
      m.innerHTML = `<header><b>Add a slide</b><input placeholder="Search the library: name, or what it is for" aria-label="Search layouts"></header>
        <div class="umx-flags umx-add-where"></div><div class="umx-list"><div class="umx-row"><span>Reading the slide library…</span></div></div>
        <div class="umx-flags"><span>The examples, rendered: <a href="/slide-library/" target="_blank" rel="noopener">slide library ↗</a> · more kinds of slide to build: <code>shared/docs/slides/INSPIRATION.md</code></span></div>`;
      const input = m.querySelector('input'), list = m.querySelector('.umx-list'), where = m.querySelector('.umx-add-where');
      const place = insertPlace();
      where.textContent = place ? `Goes in ${place.label}.` : '';
      input.focus();
      let all = [], shown = [], sel = 0, pick = null;
      try { all = fits(await loadPartials()); }
      catch (e) { list.innerHTML = `<div class="umx-row"><span>Could not read shared/slides: ${esc(e.message)}</span></div>`; return; }
      const paint = () => {
        if (pick) {
          list.innerHTML = `<div class="umx-add-detail"><b>${esc(pick.name)}</b><p>${esc(pick.desc)}</p>
            <p class="umx-muted">Every text it brings is the library’s example copy, marked <code>data-draft</code> and flagged until it is rewritten — a note asks Claude for the real copy.</p>
            <textarea rows="3" placeholder="What should this slide say? Goes into the note for Claude — optional, but it is what turns example copy into yours."></textarea>
            <div class="umx-actions"><span>Ctrl+Enter inserts · Esc back</span>
              <button type="button" class="umx-btn" data-add="back">Back</button>
              <button type="button" class="umx-btn primary" data-add="go">Insert slide</button></div></div>`;
          const ta = list.querySelector('textarea');
          ta.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); insert(pick, ta.value); }
            if (e.key === 'Escape') { e.preventDefault(); pick = null; paint(); input.focus(); }
          });
          ta.focus();
          return;
        }
        const words = norm(input.value).toLowerCase().split(' ').filter(Boolean);
        shown = all.filter(p => words.every(w => (p.name + ' ' + p.desc).toLowerCase().includes(w)));
        if (words.length) shown.sort((a, b) => (words.every(w => b.name.includes(w)) ? 1 : 0) - (words.every(w => a.name.includes(w)) ? 1 : 0));
        sel = Math.max(0, Math.min(sel, shown.length - 1));
        list.innerHTML = shown.length ? shown.map((p, i) => `<div class="umx-row${i === sel ? ' sel' : ''}" data-i="${i}"><b>${esc(p.name)}</b><span></span><span></span><small>${esc(p.desc)}</small></div>`).join('')
          : '<div class="umx-row"><span>No layout matches. <code>shared/docs/slides/README.md</code> maps intents to layouts.</span></div>';
        const s = list.querySelector('.sel');
        if (s) s.scrollIntoView({ block: 'nearest' });
      };
      paint();
      input.addEventListener('input', () => { sel = 0; pick = null; paint(); });
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % (shown.length || 1);
          paint();
        } else if (e.key === 'Enter') { e.preventDefault(); if (pick) insert(pick, ''); else if (shown[sel]) { pick = shown[sel]; paint(); } }
        else if (e.key === 'Escape') { e.preventDefault(); if (pick) { pick = null; paint(); } else closeModal(); }
      });
      list.addEventListener('click', e => {
        const b = e.target.closest('[data-add]');
        if (b && b.dataset.add === 'back') { pick = null; paint(); return input.focus(); }
        if (b && b.dataset.add === 'go') return insert(pick, list.querySelector('textarea').value);
        const row = e.target.closest('[data-i]');
        if (row && !pick) { pick = shown[+row.dataset.i]; paint(); }
      });
    });
  }

  return { open };
}
