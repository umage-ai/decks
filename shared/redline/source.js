/* ============================================================
   decks — the deck's source, for the Redline deck tools
   ------------------------------------------------------------
   Settings (,) and + Slide (+) change index.html itself, so they need to
   find a slide's bytes in the file. Redline's own text edits find an
   element by its text; these find it by position, which is exact:

   HOW A SLIDE FINDS ITS SOURCE. scripts.js captured every element under
   .slides as parsed (window.umageReview.srcEls), before the runtime
   cloned or swapped anything. That list, in order, lines up one to one with
   the start tags inside .slides in the file — the parser made one from the
   other. Pairing them by tag name (with a short look-ahead for the odd
   implied <tbody>) gives every original element its byte offset.
   Skipped slides (data-visibility="hidden") are deleted by Reveal before
   scripts.js runs, so the pairing steps over them in the source too.

   Every EDITS entry takes the file's text and returns the new text, or
   throws when the file is not what the page was loaded from. Nothing here
   writes from the DOM.
   ============================================================ */

export const XHTML = 'http://www.w3.org/1999/xhtml';
const INLINE = new Set(['a', 'abbr', 'b', 'br', 'code', 'del', 'em', 'i', 'ins', 'kbd', 'mark', 'q',
  's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'wbr']);
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr']);

export const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
export const clip = (s, max) => { s = norm(s); return s.length > max ? s.slice(0, max - 1) + '…' : s; };
export const eolOf = src => src.includes('\r\n') ? '\r\n' : '\n';
export const indentAt = (src, offset) => src.slice(src.lastIndexOf('\n', offset - 1) + 1, offset).match(/^[ \t]*/)[0];
export const srcEls = () => (window.umageReview && window.umageReview.srcEls) || [];
export const isSrc = el => srcEls().includes(el);

export function inlineOnly(el) {
  for (const c of el.children) if (!INLINE.has(c.localName) || !inlineOnly(c)) return false;
  return true;
}

export function slideTitle(sec) {
  const h = sec.querySelector('h1, h2, h3');
  const t = h ? h.textContent : (sec.querySelector('.eyebrow') || {}).textContent;
  return clip(t || sec.id || '', 60);
}

export function tokenize(src) {
  const tokens = [], lower = src.toLowerCase(), n = src.length;
  let i = 0;
  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) break;
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (src[lt + 1] === '!' || src[lt + 1] === '?') { const e = src.indexOf('>', lt); i = e < 0 ? n : e + 1; continue; }
    const m = /^<(\/?)([a-zA-Z][\w:.-]*)/.exec(src.slice(lt, lt + 80));
    if (!m) { i = lt + 1; continue; }
    let j = lt + m[0].length, q = null;
    for (; j < n; j++) {
      const c = src[j];
      if (q) { if (c === q) q = null; }
      else if ((c === '"' || c === "'") && /=\s*$/.test(src.slice(Math.max(lt, j - 8), j))) q = c;
      else if (c === '>') break;
    }
    const end = Math.min(j + 1, n);
    const name = m[2].toLowerCase();
    if (m[1]) { tokens.push({ type: 'end', name, start: lt, end }); i = end; }
    else {
      tokens.push({ type: 'start', name, start: lt, end, self: src[j - 1] === '/' });
      if (RAW_TEXT.has(name)) { const c = lower.indexOf('</' + name, end); i = c < 0 ? n : c; }
      else i = end;
    }
  }
  return tokens;
}

/* Inner range of the element whose start tag is tokens[at]. Same-name
   nesting only, so an unclosed <p> elsewhere cannot throw it off. */
export function innerAt(tokens, at) {
  const open = tokens[at];
  if (!open || open.self || VOID.has(open.name)) return null;
  let depth = 0;
  for (let k = at + 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.name !== open.name) continue;
    if (t.type === 'start' && !t.self) depth++;
    else if (t.type === 'end') { if (depth === 0) return { start: open.end, end: t.start }; depth--; }
  }
  return null;
}

function slidesRange(src, tokens) {
  const at = tokens.findIndex(t => t.type === 'start' && t.name === 'div'
    && /\bclass\s*=\s*["'](?:[^"']*\s)?slides(?:\s[^"']*)?["']/.test(src.slice(t.start, t.end)));
  const box = at >= 0 && innerAt(tokens, at);
  return box ? { at, box } : null;
}
export const isHiddenTag = tag => /\sdata-visibility\s*=\s*["']?hidden/i.test(tag);

/* Element -> index into tokens, for every element scripts.js captured. */
export function align(src) {
  const els = srcEls();
  const tokens = tokenize(src);
  const range = slidesRange(src, tokens);
  if (!range) return null;
  const { at, box } = range;
  const captured = els.some(e => e.localName === 'section' && e.getAttribute('data-visibility') === 'hidden');
  const inner = [];
  for (let k = at + 1; k < tokens.length && tokens[k].start < box.end; k++) {
    const t = tokens[k];
    if (t.type !== 'start') continue;
    if (!captured && t.name === 'section' && isHiddenTag(src.slice(t.start, t.end))) {
      const r = innerAt(tokens, k);
      if (r) while (k + 1 < tokens.length && tokens[k + 1].start < r.end) k++;
      continue;
    }
    inner.push(k);
  }
  const map = new Map();
  let j = 0, miss = 0;
  for (const el of els) {
    const name = el.localName.toLowerCase();
    let k = j;
    while (k < inner.length && k < j + 4 && tokens[inner[k]].name !== name) k++;
    if (k < inner.length && tokens[inner[k]].name === name) { map.set(el, inner[k]); j = k + 1; }
    else miss++;
  }
  return { src, tokens, map, miss };
}

/* Skipped slides, from the source: Reveal has already deleted them. */
export function hiddenSlides(src) {
  const tokens = tokenize(src), range = slidesRange(src, tokens);
  if (!range) return [];
  const all = [], stack = [];
  for (let k = range.at + 1; k < tokens.length && tokens[k].start < range.box.end; k++) {
    const t = tokens[k];
    if (t.name !== 'section') continue;
    if (t.type === 'start') {
      const parent = stack[stack.length - 1] || null;
      const own = isHiddenTag(src.slice(t.start, t.end));
      const e = { k, parent, depth: stack.length, own, hidden: own || !!(parent && parent.hidden), start: t.start };
      all.push(e);
      stack.push(e);
    } else { const e = stack.pop(); if (e) e.end = t.end; }
  }
  const visTop = e => all.filter(x => x.depth === 0 && !x.hidden && x.start < e.start).length;
  return all.filter(e => e.own && !(e.parent && e.parent.hidden)).map(e => {
    const t = document.createElement('template');
    t.innerHTML = src.slice(e.start, e.end);
    const sec = t.content.querySelector('section');
    const h = e.depth === 0 ? visTop(e) : visTop(e.parent);
    return { k: e.k, title: sec ? slideTitle(sec) : '',
      where: e.depth ? `inside slide ${h + 1}` : h ? `after slide ${h}` : 'before slide 1' };
  });
}

/* ---- speaker notes: plain paragraphs in the sheet, <p>/<ul> in the file ---- */
const BLOCKS = /^(p|div|ul|ol|h[1-6]|blockquote)$/;
export function notesText(el) {
  if (!el) return '';
  const out = [];
  let run = '';
  const flush = () => { if (norm(run)) out.push(norm(run)); run = ''; };
  for (const c of el.childNodes) {
    if (c.nodeType === 1 && (c.localName === 'ul' || c.localName === 'ol')) {
      flush(); out.push([...c.children].map(li => '- ' + norm(li.textContent)).join('\n'));
    } else if (c.nodeType === 1 && BLOCKS.test(c.localName)) { flush(); out.push(norm(c.textContent)); }
    else if (c.nodeType === 1 && c.localName === 'br') flush();
    else run += c.textContent;
  }
  flush();
  return out.join('\n\n');
}
function notesHtml(text, ind, eol) {
  const e1 = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const blocks = text.trim().split(/\n\s*\n/).map(b => b.split('\n').map(l => l.trim()).filter(Boolean)).filter(b => b.length);
  const html = blocks.map(lines => lines.every(l => /^[-*•]\s+/.test(l))
    ? '<ul>' + lines.map(l => `${eol}${ind}  <li>${e1(l.replace(/^[-*•]\s+/, ''))}</li>`).join('') + `${eol}${ind}</ul>`
    : `<p>${e1(lines.join(' '))}</p>`);
  return eol + html.map(h => ind + h).join(eol) + eol + ind.slice(2);
}

/* Mark a partial's text: every highest element holding only text and
   inline markup gets data-draft, the section gets data-draft="<name>".
   Done on the SOURCE, by the same tag pairing as align(), so the partial
   keeps its own formatting byte for byte apart from the marks. */
export function draftMark(html, name) {
  const tokens = tokenize(html);
  const t = document.createElement('template');
  t.innerHTML = html;
  const sec = t.content.querySelector('section');
  const starts = tokens.map((x, i) => x.type === 'start' ? i : -1).filter(i => i >= 0);
  const map = new Map();
  let j = 0;
  for (const el of t.content.querySelectorAll('*')) {
    const nm = el.localName.toLowerCase();
    let k = j;
    while (k < starts.length && k < j + 4 && tokens[starts[k]].name !== nm) k++;
    if (k < starts.length && tokens[starts[k]].name === nm) { map.set(el, starts[k]); j = k + 1; }
  }
  const unit = el => el !== sec && el.namespaceURI === XHTML && inlineOnly(el) && el.textContent.trim();
  const units = [...sec.querySelectorAll('*')].filter(el => unit(el) && !(el.parentElement !== sec && unit(el.parentElement)));
  const marks = units.map(el => ({ k: map.get(el), attr: ' data-draft' })).filter(m => m.k !== undefined);
  if (map.has(sec)) marks.push({ k: map.get(sec), attr: ` data-draft="${name}"` });
  marks.sort((a, b) => tokens[b.k].start - tokens[a.k].start);
  let out = html;
  for (const m of marks) {
    const tk = tokens[m.k];
    const tag = out.slice(tk.start, tk.end).replace(/\s*(\/?>)$/, m.attr + '$1');
    out = out.slice(0, tk.start) + tag + out.slice(tk.end);
  }
  return { html: out, count: units.length };
}

/* ---- source edits ---- */
const attrRe = (attr, lead) => new RegExp(`${lead}${attr.replace(/[-]/g, '\\-')}(\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+))?(?=[\\s/>])`, 'i');
export function setAttrInTag(tag, attr, value) {
  if (value === null || value === undefined || value === '') return tag.replace(attrRe(attr, '\\s+'), '');
  const v = `${attr}="${String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
  const re = attrRe(attr, '(\\s)');
  return re.test(tag) ? tag.replace(re, `$1${v}`) : tag.replace(/\s*(\/?>)$/, ` ${v}$1`);
}
export function editStartTag(src, at, attr, value) {
  const t = tokenize(src)[at];
  return src.slice(0, t.start) + setAttrInTag(src.slice(t.start, t.end), attr, value) + src.slice(t.end);
}
const firstTag = (src, name) => tokenize(src).findIndex(t => t.type === 'start' && t.name === name);

const TIMER_HTML = `<!-- Schedule timer: top-left countdown chip; filled by shared/scripts.js.
     Slides carry data-end="HH:MM" anchoring the schedule; hover reveals
     ±5 minute nudges. Added from the deck tools' settings (,). -->
<div class="schedule-timer is-hidden" id="schedule-timer">
  <div class="schedule-timer-chip"><span class="schedule-timer-num">&mdash;</span></div>
  <button class="schedule-timer-btn schedule-timer-minus" type="button" aria-label="Shift schedule -5 minutes">&minus;5</button>
  <button class="schedule-timer-btn schedule-timer-plus"  type="button" aria-label="Shift schedule +5 minutes">+5</button>
  <button class="schedule-timer-btn schedule-timer-reset" type="button" aria-label="Reset schedule offset">Reset</button>
  <button class="schedule-timer-btn schedule-timer-now"   type="button" aria-label="Restart the presentation from now">Now</button>
</div>

`;

/* fileName: for the messages. R: Reveal. */
export function makeEdits(fileName, R) {
  const lost = what => new Error(`Could not find ${what} in ${fileName} — reload (F5) first`);
  const locate = (src, sec) => {
    const a = align(src);
    const at = a && a.map.get(sec);
    const r = at !== undefined && innerAt(a.tokens, at);
    if (!r) throw lost('this slide');
    return { a, at, r };
  };
  const E = {
    htmlAttr: (attr, v) => src => {
      const at = firstTag(src, 'html');
      if (at < 0) throw new Error('No <html> tag in ' + fileName);
      return editStartTag(src, at, attr, v);
    },
    bodyAttr: (attr, v) => src => {
      const at = firstTag(src, 'body');
      if (at < 0) throw new Error('No <body> tag in ' + fileName);
      return editStartTag(src, at, attr, v);
    },
    slideAttr: (sec, attr, v) => src => editStartTag(src, locate(src, sec).at, attr, v),
    title: v => src => {
      const esc1 = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      if (!/<title[^>]*>[\s\S]*?<\/title>/i.test(src)) throw new Error('No <title> in ' + fileName);
      return src.replace(/(<title[^>]*>)[\s\S]*?(<\/title>)/i, (m, a, b) => a + esc1 + b);
    },
    reveal: (key, v) => src => {
      const at = src.indexOf('Reveal.initialize(');
      const open = at < 0 ? -1 : src.indexOf('{', at);
      const close = open < 0 ? -1 : src.indexOf('});', open);
      if (close < 0) throw new Error('No Reveal.initialize({ … }) in ' + fileName);
      const block = src.slice(open, close);
      const re = new RegExp(`(^|[\\s{,])${key}\\s*:\\s*[^,\\n}]+`);
      let next;
      if (re.test(block)) next = block.replace(re, `$1${key}: ${v}`);
      else {
        const indent = (/\n([ \t]+)\w/.exec(block) || [, '    '])[1];
        next = block.replace('{', `{\n${indent}${key}: ${v},`);
      }
      return src.slice(0, open) + next + src.slice(close);
    },
    timer: on => src => {
      const tokens = tokenize(src);
      const at = tokens.findIndex(t => t.type === 'start' && /\bid\s*=\s*["']schedule-timer["']/.test(src.slice(t.start, t.end)));
      if (on) {
        if (at >= 0) return src;
        const where = src.search(/<script\b/i);
        if (where < 0) throw new Error('Nowhere to put the timer in ' + fileName);
        return src.slice(0, where) + TIMER_HTML.replace(/\n/g, eolOf(src)) + src.slice(where);
      }
      if (at < 0) return src;
      const r = innerAt(tokens, at);
      if (!r) throw new Error('The timer markup is not closed properly');
      let start = tokens[at].start, end = src.indexOf('>', r.end) + 1;
      const c = /<!--\s*Schedule timer[\s\S]*?-->\s*$/.exec(src.slice(0, start));
      if (c) start = c.index;
      while (/[ \t]/.test(src[start - 1] || '')) start--;
      end += /^[ \t]*(?:\r?\n)?(?:[ \t]*\r?\n)?/.exec(src.slice(end))[0].length;   // and the blank line it sat in
      return src.slice(0, start) + src.slice(end);
    },
    /* The theme is TWO things in the markup that must agree — data-brand on
       <html>, and one <link> to shared/themes/<name>/theme.css right after
       styles.css (check.js fails a deck where they do not). The project's
       default (shared/theme.css) needs neither, because styles.css imports it. */
    brand: name => src => {
      const def = window.UMAGE_DEFAULT_BRAND || 'default';
      let out = E.htmlAttr('data-brand', name === def ? '' : name)(src);
      out = out.replace(/[ \t]*<link\b[^>]*href="[^"]*shared\/themes\/[\w-]+\/theme\.css"[^>]*>[ \t]*\r?\n?/g, '');
      if (name === def) return out;
      const m = /([ \t]*)<link\b[^>]*href="([^"]*shared\/)styles\.css"[^>]*>[ \t]*(\r?\n)?/.exec(out);
      if (!m) throw new Error('No <link> to shared/styles.css in ' + fileName + ' — cannot place the theme after it');
      const eol = eolOf(out);
      const at = m.index + m[0].length;
      return out.slice(0, at) + (m[3] ? '' : eol)
        + `${m[1]}<link rel="stylesheet" href="${m[2]}themes/${name}/theme.css">${eol}` + out.slice(at);
    },
    slideId: (sec, oldId, v) => src => {
      let out = E.slideAttr(sec, 'id', v)(src);
      // Agenda links point at the id: carry them along rather than break them.
      if (oldId && v) out = out.split(`href="#${oldId}"`).join(`href="#${v}"`);
      return out;
    },
    unskip: k => src => {
      const t = tokenize(src)[k];
      if (!t || t.name !== 'section' || !isHiddenTag(src.slice(t.start, t.end))) throw new Error(fileName + ' changed — close and reopen settings');
      return editStartTag(src, k, 'data-visibility', null);
    },
    speakerNotes: (sec, text) => src => {
      const { a, at, r } = locate(src, sec);
      const eol = eolOf(src), ind = indentAt(src, a.tokens[at].start);
      const asideEl = [...sec.querySelectorAll('aside.notes')].find(isSrc);
      const ak = asideEl && a.map.get(asideEl);
      if (ak !== undefined) {
        const ar = innerAt(a.tokens, ak);
        if (text.trim()) return src.slice(0, ar.start) + notesHtml(text, ind + '    ', eol) + src.slice(ar.end);
        let from = a.tokens[ak].start;
        const to = src.indexOf('>', ar.end) + 1;
        while (/[ \t]/.test(src[from - 1] || '')) from--;
        if (src[from - 1] === '\n') from--;
        if (src[from - 1] === '\r') from--;
        return src.slice(0, from) + src.slice(to);
      }
      if (!text.trim()) return src;
      let pos = r.end;
      while (/\s/.test(src[pos - 1])) pos--;
      return src.slice(0, pos) + eol + ind + '  <aside class="notes">' + notesHtml(text, ind + '    ', eol) + '</aside>' + src.slice(pos);
    },
    /* The speaker view is Reveal's notes plugin: one script tag next to
       reveal.js and RevealNotes in the plugins list, as in the template.
       Both live in shared/vendor/reveal/ (tools/vendor-reveal.js). */
    speakerView: () => src => {
      const rv = /<script[^>]*\bsrc="([^"]*\/vendor\/reveal\/)reveal\.js"[^>]*><\/script>/i.exec(src);
      if (!rv) throw new Error('Could not find the shared/vendor/reveal/reveal.js script tag in ' + fileName);
      const eol = eolOf(src);
      let out = src;
      if (!/vendor\/reveal\/notes\.js/.test(out)) {
        const at = rv.index + rv[0].length;
        out = out.slice(0, at) + eol + `<!-- Speaker view (press S). Notes live in <aside class="notes"> on a slide and${eol}     are hidden everywhere else — main view, overview grid and print. -->${eol}<script src="${rv[1]}notes.js"></script>` + out.slice(at);
      }
      const pl = /plugins\s*:\s*\[([^\]]*)\]/.exec(out);
      if (pl && !/RevealNotes/.test(pl[1])) {
        const inner = pl[1].trim() ? pl[1].replace(/\s*$/, '') + ', RevealNotes ' : ' RevealNotes ';
        out = out.slice(0, pl.index) + `plugins: [${inner}]` + out.slice(pl.index + pl[0].length);
      } else if (!pl) out = E.reveal('plugins', '[ RevealNotes ]')(out);
      return out;
    },
    /* Move a top-level slide, whole lines and all, setting data-visibility
       on the way: behind the last slide in the deck (`before` null — where
       backup slides live, past the outro) or in front of `before`. */
    moveSlide: (sec, vis, before) => src => {
      const { a, at, r } = locate(src, sec);
      const lineStart = i => { const s = src.lastIndexOf('\n', i - 1) + 1; return src.slice(s, i).trim() ? i : s; };
      const lineEnd = i => { if (src[i] === '\r') i++; return src[i] === '\n' ? i + 1 : i; };
      const tag = a.tokens[at];
      const s0 = lineStart(tag.start), s1 = lineEnd(src.indexOf('>', r.end) + 1);
      const block = src.slice(s0, tag.start) + setAttrInTag(src.slice(tag.start, tag.end), 'data-visibility', vis) + src.slice(tag.end, s1);
      let ins;
      if (before) {
        const bt = a.map.get(before);
        if (bt === undefined) throw lost('the outro');
        ins = lineStart(a.tokens[bt].start);
      } else {
        const all = R.getHorizontalSlides(), last = all[all.length - 1];
        const lt = a.map.get(last), lr = lt !== undefined && innerAt(a.tokens, lt);
        if (!lr) throw lost('the last slide');
        ins = lineEnd(src.indexOf('>', lr.end) + 1);
      }
      if (ins >= s0 && ins <= s1) return src.slice(0, s0) + block + src.slice(s1);
      return ins > s1
        ? src.slice(0, s0) + src.slice(s1, ins) + block + src.slice(ins)
        : src.slice(0, ins) + block + src.slice(ins, s0) + src.slice(s1);
    },
    /* A new slide's markup, indented like `sec`, after it — or in front of
       it (`before`, for the outro, which has to stay last). */
    insertSlide: (sec, html, before) => src => {
      const { a, at, r } = locate(src, sec);
      const eol = eolOf(src), ind = indentAt(src, a.tokens[at].start);
      const block = html.split(/\r?\n/).map(l => l ? ind + l : l).join(eol);
      if (before) {
        const lineStart = src.lastIndexOf('\n', a.tokens[at].start - 1) + 1;
        return src.slice(0, lineStart) + block + eol + eol + src.slice(lineStart);
      }
      const end = src.indexOf('>', r.end) + 1;
      return src.slice(0, end) + eol + eol + block + src.slice(end);
    },
  };
  return E;
}
