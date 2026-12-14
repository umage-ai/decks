/* ============================================================
   decks — the format table, for the Node tools
   ------------------------------------------------------------
   The formats (deck, a4, carousel, …) are declared ONCE, as
   UMAGE_FORMATS at the top of shared/scripts.js, because the browser
   is where they take effect. The tools need the same numbers — the
   sweep measures a page against its own height, shoot.js sizes its
   window to the canvas — so they read that literal out of the file
   rather than keeping a second copy that could drift.

     const { formats, formatOf } = require('./lib/formats');
     formatOf(html)   // the format an index.html declares, 'deck' if none
   ============================================================ */

const fs = require('fs');
const path = require('path');

const SCRIPTS = path.join(require('./project').load().runtimeDir, 'scripts.js');

function formats() {
  const src = fs.readFileSync(SCRIPTS, 'utf8');
  const m = /var UMAGE_FORMATS = (\{[\s\S]*?\n\});/.exec(src);
  if (!m) throw new Error('UMAGE_FORMATS not found in shared/scripts.js');
  // An object literal of numbers and strings, written by us: safe to evaluate.
  return Function('"use strict"; return (' + m[1] + ');')();
}

/* The format a page's markup declares on <html>, with its numbers. */
function formatOf(html) {
  const all = formats();
  const tag = /<html\b[^>]*>/i.exec(html || '');
  const m = tag && /\sdata-format\s*=\s*["']?([\w-]+)/i.exec(tag[0]);
  const name = m && all[m[1]] ? m[1] : 'deck';
  return Object.assign({ name }, all[name]);
}

module.exports = { formats, formatOf };
