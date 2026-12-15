#!/usr/bin/env node
/* ============================================================
   decks — the local studio: serve the repo for authoring
   ------------------------------------------------------------
     node tools/studio.js                     → http://localhost:8000/
     node tools/studio.js 2026/my-deck --open → and open that deck

   One command for working on decks, replacing `npx serve`:

   · LIVE RELOAD. Decks already listen on /_live (shared/scripts.js, the
     the protocol it has always spoken): save index.html and the page
     reloads on the same slide, save a stylesheet and it swaps in place.
     A plain static server has no /_live, so without this there is none.
   · REVIEWING IS REDLINE. With a Redline checkout beside this repo (or
     REDLINE_DIR), decks get Redline's review overlay — E / C / K open it —
     with our deck tools as its extension (shared/redline.ext.js and
     shared/redline/: + Slide, Settings, deck switcher, preview), notes in
     .redline/ and text edits written straight into index.html. Reports
     and other plain pages of the project get Redline alone (comment, text,
     sketch, its launcher; E / C / K), edits written into that page's file.
     tools/lib/redline.js has the rules. No checkout: decks are served and
     live-reload, but there are no review tools.
   · THE DECK TOOLS SAVE THROUGH IT. Settings and + Slide read and write
     files through /_studio/fs, the switcher lists /_studio/decks.
   · IT RUNS THE NODE TOOLS FOR THEM. A page cannot start a process; the
     studio can. /_studio/run starts tools/export-pdf.js (with or without
     --notes), tools/package-deck.js or tools/shoot.js for a deck and
     streams their output back, so they are buttons. Likewise
     tools/present.js, which opens a presenting window for a meeting and
     exits.

   Local only: binds 127.0.0.1, answers only to a localhost Host header
   (no DNS rebinding), and refuses writes and runs whose Origin is not its
   own (no other site can drive it from your browser). An authoring tool,
   never deployed: decks are presented from their own index.html.

   --dev is for working ON the deck tools rather than with them: the
   terminal logs every write, run, live-reload event and Redline note, the
   browser's errors and failure toasts are forwarded here (so an agent
   running the studio in the background reads them in its output), and the
   settings sheet gets a button that runs tools/test-editor.js.
   See docs/contributing/README.md.

   Options: --port N (or PORT; default 8000, next free if taken), --open, --dev.
   ============================================================ */

const http = require('http');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn, exec } = require('child_process');
const { loadRedline, wantsOverlay, pageKind, withPageBoot } = require('./lib/redline');

const PROJECT = require('./lib/project').load();
const REPO = PROJECT.root;
const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const startDeck = (args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--port') || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
let port = +(opt('port') || process.env.PORT || 8000);
const DEV = flag('dev');
const dlog = (...a) => { if (DEV) console.log(new Date().toTimeString().slice(0, 8), ...a); };

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/* Never served, never written: git internals. */
const FORBIDDEN = rel => /^\.git(\/|$)/.test(rel);

/* A repo-relative path, or null if it climbs out or is off limits. */
function inRepo(rel) {
  rel = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (rel.includes('\0') || rel.split('/').includes('..')) return null;
  if (FORBIDDEN(rel)) return null;
  const abs = path.resolve(REPO, rel);
  return abs === REPO || abs.startsWith(REPO + path.sep) ? { rel, abs } : null;
}

const send = (res, code, body, type) => { res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(body); };
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');

function readBody(req, max = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > max) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// ----- live reload: what shared/scripts.js listens for on /_live ------------
const live = new Set();
const debounce = new Map();
try {
  fs.watch(REPO, { recursive: true }, (_e, filename) => {
    if (!filename) return;
    const rel = filename.replace(/\\/g, '/');
    if (/^(\.git|node_modules|\.redline|\.decks)(\/|$)/.test(rel) || /(^|\/)(\.shots|screenshots|package)\//.test(rel) || /(^|\/)package\.zip$/.test(rel)) return;
    clearTimeout(debounce.get(rel));
    debounce.set(rel, setTimeout(() => {
      debounce.delete(rel);
      const msg = `data: ${JSON.stringify({ path: rel })}\n\n`;
      dlog(`live  ${rel} → ${live.size} page(s)`);
      for (const c of live) { try { c.write(msg); } catch (e) { /* gone */ } }
    }, 100));
  });
} catch (e) {
  console.warn(`live reload is off: fs.watch failed (${e.message})`);
}

// ----- the editor's file API ---------------------------------------------------
async function fsApi(req, res, op, q) {
  const p = inRepo(q.get('p'));
  if (!p) return send(res, 403, 'Forbidden');
  let st = null;
  try { st = fs.statSync(p.abs); } catch (e) { /* missing */ }
  if (op === 'stat') return json(res, 200, { type: st ? (st.isDirectory() ? 'dir' : 'file') : null });
  if (op === 'ls') {
    if (!st || !st.isDirectory()) return send(res, 404, 'Not Found');
    return json(res, 200, fs.readdirSync(p.abs, { withFileTypes: true })
      .filter(e => !FORBIDDEN((p.rel ? p.rel + '/' : '') + e.name))
      .map(e => ({ name: e.name, dir: e.isDirectory() })));
  }
  if (op === 'read') {
    if (!st || !st.isFile()) return send(res, 404, 'Not Found');
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Mtime': String(Math.round(st.mtimeMs)) });
    return fs.createReadStream(p.abs).pipe(res);
  }
  if (req.method !== 'POST') return send(res, 405, 'Method Not Allowed');
  if (op === 'write') {
    const body = await readBody(req);
    fs.mkdirSync(path.dirname(p.abs), { recursive: true });
    fs.writeFileSync(p.abs, body);
    dlog(`write ${p.rel} (${body.length} bytes)`);
    return json(res, 200, { mtime: Math.round(fs.statSync(p.abs).mtimeMs) });
  }
  if (op === 'mkdir') { fs.mkdirSync(p.abs, { recursive: true }); return json(res, 200, {}); }
  if (op === 'rm') {
    if (st && st.isFile()) { fs.unlinkSync(p.abs); dlog(`rm    ${p.rel}`); }
    return json(res, 200, {});
  }
  return send(res, 404, 'Not Found');
}

// ----- running the Node tools for the editor -----------------------------------
const TASKS = {
  pdf: { script: 'export-pdf.js', extra: [], out: d => `${d}/${path.basename(d)}.pdf` },
  'pdf-notes': { script: 'export-pdf.js', extra: ['--notes'], out: d => `${d}/${path.basename(d)}-notes.pdf` },
  package: { script: 'package-deck.js', extra: [], out: d => `${d}/package/index.html`, lock: 'package' },
  // The same folder, plus <deck>/package.zip to upload (index.html at its root).
  'package-zip': { script: 'package-deck.js', extra: ['--zip'], out: d => `${d}/package.zip`, lock: 'package' },
  // b.slides: "7" or "7.2" (the editor's numbering) for one slide, absent for all.
  // --dev only, and not about a deck: the editor's own test suite.
  test: { script: 'test-editor.js', extra: ['--quick'], out: () => null, global: true, dev: true },
  shots: { script: 'shoot.js', extra: b => ['--theme', 'both', ...(/^\d+(\.\d+)?$/.test(b.slides || '') ? ['--slides', b.slides] : [])],
    out: d => `${d}/screenshots/index.html` },
  // A presenting window for an online meeting; exits once the browser is asked.
  // b.dry prints the command without opening anything (the tests use it).
  present: { script: 'present.js', out: () => null, extra: b => [
    ...(b.browser === 'edge' ? ['--edge'] : []),
    ...(/^(1280x720|1600x900|1920x1080)$/.test(b.size || '') ? ['--size', b.size] : []),
    ...(b.fullscreen === true ? ['--fullscreen'] : []),
    ...(b.window === true && b.fullscreen !== true ? ['--window'] : []),   // frameless unless asked
    ...(/^\d+(\.\d+)?$/.test(b.slide || '') ? ['--slide', b.slide] : []),
    ...(b.dry === true ? ['--dry'] : []),
  ] },
};
const running = new Map();

async function runTask(req, res) {
  if (req.method !== 'POST') return send(res, 405, 'Method Not Allowed');
  let body;
  try { body = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8') || '{}'); } catch (e) { return json(res, 400, { error: 'bad JSON' }); }
  const task = TASKS[body.task];
  const d = inRepo(String(body.deck || '').replace(/\/+$/, ''));
  if (!task || (task.dev && !DEV)) return json(res, 400, { error: 'unknown task' });
  if (!task.global && (!d || !d.rel || !fs.existsSync(path.join(d.abs, 'index.html')))) return json(res, 400, { error: 'no such deck' });
  const extra = typeof task.extra === 'function' ? task.extra(body) : task.extra;
  const target = task.global ? [] : [d.rel];
  const key = (task.lock || body.task) + ':' + target.join();   // package and package-zip write the same folder
  if (running.has(key)) return json(res, 409, { error: 'already running' });

  // Streamed back as plain lines; the last one is "@@done {json}".
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.write(`$ node tools/${[task.script, ...target, ...extra].join(' ')}\n`);
  const child = spawn(process.execPath, [path.join(__dirname, task.script), ...target, ...extra],
    { cwd: REPO, env: { ...process.env, PORT: String(port) } });
  running.set(key, child);
  console.log(`  run: ${[task.script, ...target, ...extra].join(' ')}`);
  child.stdout.on('data', c => res.write(c));
  child.stderr.on('data', c => res.write(c));
  child.on('close', code => {
    running.delete(key);
    const out = task.out(d && d.rel);
    dlog(`run   ${body.task} finished (${code})`);
    res.end(`\n@@done ${JSON.stringify({ ok: code === 0, code, file: out && fs.existsSync(path.join(REPO, out)) ? '/' + out : null })}\n`);
  });
}

// ----- the front page: every deck, for when you do not know the URL -------------
function deckList() {
  const hidden = require('./lib/project').load(REPO).isIgnored;   // re-read: the switcher's hide writes it
  const out = [];
  (function walk(rel, depth) {
    for (const e of fs.readdirSync(path.join(REPO, rel), { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'package' || e.name === 'screenshots') continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && depth < 6) walk(r, depth + 1);
      else if (/\.html?$/i.test(e.name) && !hidden(r)) {
        const text = fs.readFileSync(path.join(REPO, r), 'utf8');
        const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text);
        out.push({ rel: r, title: t ? t[1].replace(/\s+/g, ' ').replace(/^umage\.ai\s*[|·—–-]\s*/i, '').trim() : '', mtime: fs.statSync(path.join(REPO, r)).mtimeMs,
          kind: pageKind(text) });
      }
    }
  })('', 0);
  return out.sort((a, b) => b.mtime - a.mtime);
}
/* The slide partials + Slide offers: shared/slides first, then the folders decks.json adds. */
function partialList() {
  const byName = new Map();
  for (const dir of PROJECT.partials) {
    let names = [];
    try { names = fs.readdirSync(path.join(REPO, dir)).filter(n => /\.html$/i.test(n)); } catch (e) { continue; }
    for (const n of names) {
      const text = fs.readFileSync(path.join(REPO, dir, n), 'utf8');
      const c = /^\s*<!--([\s\S]*?)-->/.exec(text);
      byName.set(n, { file: dir + '/' + n, name: n.replace(/\.html$/i, ''), dir, desc: c ? c[1].split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim() : '', text });
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}
/* How the lists label a page that is not a deck (pageKind in lib/redline.js). */
const KIND_TAG = { report: 'report', page: 'page', fragment: 'fragment · no review', off: 'review off' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function frontPage() {
  const rows = deckList().map(d => {
    const href = '/' + d.rel.replace(/(^|\/)index\.html$/, '$1');
    const name = /(^|\/)index\.html$/.test(d.rel) ? d.rel.replace(/\/?index\.html$/, '').split('/').pop() : d.rel.split('/').pop();
    return `<a href="${esc(href)}"><small>${esc(d.rel)}</small><b>${esc(name || 'repo root')}${KIND_TAG[d.kind] ? ` <i>${KIND_TAG[d.kind]}</i>` : ''}</b><span>${esc(d.title)}</span></a>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>decks studio</title><style>
:root{color-scheme:dark}body{margin:0;background:#000;color:rgba(255,255,255,.85);font:15px/1.5 system-ui,sans-serif}
main{max-width:760px;margin:0 auto;padding:48px 16px}h1{font-weight:600;color:#fff;margin:0 0 4px}p{color:rgba(255,255,255,.6);margin:0 0 28px}
kbd{border:1px solid currentColor;border-radius:3px;padding:0 4px;font-size:12px}
a{display:grid;grid-template-columns:1fr auto;gap:0 12px;padding:10px 12px;border-radius:8px;color:inherit;text-decoration:none}
a:hover{background:#111}small{grid-column:1/-1;color:rgba(255,255,255,.5);font-size:12px}b{color:#fff;font-weight:600}b i{font:400 11px/1 system-ui,sans-serif;font-style:normal;color:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.25);border-radius:9px;padding:1px 6px;margin-left:6px;vertical-align:2px}span{color:rgba(255,255,255,.55);font-size:13px}
</style></head><body><main><h1>decks studio</h1>
<p>Live reload is on. ${redline
  ? 'In a deck: <kbd>E</kbd> edit text · <kbd>C</kbd> comment · <kbd>K</kbd> sketch · <kbd>A</kbd> add slide · <kbd>,</kbd> settings · <kbd>D</kbd> switch deck · <kbd>N</kbd> notes (Redline, <kbd>Alt+Shift+R</kbd>). On a report or another page: <kbd>E</kbd> / <kbd>C</kbd> / <kbd>K</kbd> or Redline’s button, bottom right. Hide a page from this list with <i>hide</i> in the deck switcher (D).'
  : 'No review tools: Redline was not found (see the terminal).'}</p>
${rows}</main></body></html>`;
}

// ----- http -------------------------------------------------------------------------
function serveFile(req, res, abs) {
  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not Found');
    /* A page is no-store: that keeps it out of Chrome's back/forward cache,
       where a deck you left stays alive with its event streams open (live
       reload, Redline's agent status). Chrome allows six connections to the
       studio, so two or three deck switches used them all up and the next
       request, a module, a fetch, hung. */
    const page = /\.html?$/i.test(abs);
    const headers = { 'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': page ? 'no-store' : 'no-cache', 'Last-Modified': st.mtime.toUTCString(), 'Content-Length': st.size,
      'Accept-Ranges': 'bytes' };
    /* Byte ranges: without them Chrome cannot seek a <video>, and a clip
       set to its last frame (the video-zoom slide) silently lands on 0. */
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (m && (m[1] || m[2])) {
      let start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]);
      let end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, { ...headers, 'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${st.size}` });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(abs, { start, end }).pipe(res);
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(abs).pipe(res);
  });
}

/* A report or other page, with what opens Redline on it (withPageBoot). Read
   whole: an HTML page is small, and Redline's injector buffers it anyway. */
function servePage(res, abs) {
  fs.readFile(abs, 'utf8', (err, html) => {
    if (err) return send(res, 404, 'Not Found');
    const body = Buffer.from(withPageBoot(html), 'utf8');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'text/html; charset=utf-8',
      'Cache-Control': 'no-store', 'Content-Length': body.length });
    res.end(body);
  });
}

async function handle(req, res) {
  const host = String(req.headers.host || '');
  if (!/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host)) return send(res, 403, 'The studio only answers on localhost.');
  const u = new URL(req.url, `http://${host}`);
  let p;
  try { p = decodeURIComponent(u.pathname); } catch (e) { return send(res, 400, 'Bad Request'); }

  if (p === '/_live') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    live.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) { /* gone */ } }, 30000);
    req.on('close', () => { live.delete(res); clearInterval(ping); });
    return;
  }

  // Redline's API and client (/__redline/*): its own checks (a custom
  // header on every write, which no other site can send without a preflight).
  if (redline && p.startsWith('/__redline/')) return redline.api(req, res, () => send(res, 404, 'Not Found'));

  if (p.startsWith('/_studio/')) {
    // Our own pages only: a write or a run from any other origin is refused,
    // and a cross-site read cannot be made at all.
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    if ((origin && origin !== `http://${host}`) || (site && site !== 'same-origin' && site !== 'none')) return send(res, 403, 'Forbidden');
    const route = p.slice('/_studio/'.length);
    if (route === 'hello') return json(res, 200, { studio: 1, root: path.basename(REPO), path: REPO, port, dev: DEV, redline: !!redline, tasks: Object.keys(TASKS).filter(t => DEV || !TASKS[t].dev) });
    // The deck switcher in shared/redline.ext.js: what the front page lists.
    if (route === 'decks') return json(res, 200, deckList().map(d => ({ rel: d.rel, title: d.title, mtime: Math.round(d.mtime), kind: d.kind })));
    // + Slide: every partial in the project's partial folders (decks.json), a project's own beating the runtime's of the same name.
    if (route === 'partials') return json(res, 200, partialList());
    if (route === 'log' && req.method === 'POST') {
      // --dev: the page's errors, printed where whoever runs the studio reads.
      let m = {};
      try { m = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8')); } catch (e) { /* print what we can */ }
      console.log(`[browser ${String(m.level || 'log')}] ${String(m.msg || '').slice(0, 4000)}${m.where ? `\n    at ${String(m.where).slice(0, 300)}` : ''}`);
      return json(res, 200, {});
    }
    if (route.startsWith('fs/')) return fsApi(req, res, route.slice(3), u.searchParams);
    if (route === 'run') return runTask(req, res);
    return send(res, 404, 'Not Found');
  }

  if (p === '/' && !fs.existsSync(path.join(REPO, 'index.html'))) return send(res, 200, frontPage(), 'text/html; charset=utf-8');

  const t = inRepo(p);
  if (!t) return send(res, 404, 'Not Found');
  let abs = t.abs;
  try {
    if (fs.statSync(abs).isDirectory()) {
      if (!p.endsWith('/')) { res.writeHead(302, { Location: p + '/' + u.search }); return res.end(); }
      abs = path.join(abs, 'index.html');
    }
  } catch (e) { /* 404 below */ }
  const kind = redline && wantsOverlay(req, u, abs);
  // A deck opens Redline itself (shared/scripts.js); a report or a page gets PAGE_BOOT for that.
  if (kind === 'deck') return redline.inject(req, res, () => serveFile(req, res, abs));
  if (kind) return redline.inject(req, res, () => servePage(res, abs));
  serveFile(req, res, abs);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(err => {
    console.error('studio error:', err);
    if (!res.headersSent) json(res, 500, { error: String(err.message || err) });
    else try { res.end(); } catch (e) { /* gone */ }
  });
});

/* A port is only ours if nothing holds it on ANY interface. Windows lets us
   bind 127.0.0.1:8000 while another server (a forgotten `npx serve -l 8000`)
   holds 0.0.0.0:8000 and [::]:8000 — and the browser resolves localhost to
   ::1 first, so it gets the other server: no /_studio, so the editor asks for
   a folder grant and every run button fails. Probe the wildcard first. */
function wildcardFree(p) {
  return new Promise(resolve => {
    const probe = net.createServer();
    probe.once('error', err => {
      if (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL') {
        const v4 = net.createServer();
        v4.once('error', () => resolve(false));
        v4.listen(p, '0.0.0.0', () => v4.close(() => resolve(true)));
      } else resolve(false);
    });
    probe.listen(p, '::', () => probe.close(() => resolve(true)));
  });
}
let tries = 0;
async function listenFrom(p) {
  while (!(await wildcardFree(p))) {
    if (tries++ >= 10) { console.error(`no free port from ${port}`); process.exit(1); }
    console.log(`  port ${p} is taken by another server — trying ${p + 1}`);
    p++;
  }
  port = p;
  server.listen(port, '127.0.0.1');
}
server.on('error', err => {
  if (err.code === 'EADDRINUSE' && tries++ < 10) return listenFrom(port + 1);
  console.error(err.message); process.exit(1);
});
server.on('listening', () => {
  const url = `http://localhost:${port}/` + (startDeck ? startDeck.replace(/\/?index\.html$/, '') + '/' : '');
  console.log(`decks studio — ${url}`);
  console.log('  live reload on · PDFs, packages and screenshots run from the deck tools');
  console.log(redline ? `  Redline overlay on (E / C / K / + / , in a deck) · notes in .redline/ · from ${redline.dir}`
    : `  NO REVIEW TOOLS · ${redlineWhy}\n  Clone github.com/umage-ai/redline beside this repo and build it (npm install && npm run build), or set REDLINE_DIR.`);
  if (redline) console.log(redline.agent
    ? `  Agent toolbar on (Alt+Shift+A, or Agent in Redline's bar) · runs ${redline.agent.label} here · from ${redline.agent.dir}`
    : `  No agent toolbar · ${redline.agentWhy}`);
  if (redline) redline.register(`http://localhost:${port}`);
  // A decks repo whose design is a local folder (DECKS_DESIGN, decks.local.json):
  // follow it live — a save there is copied in, and the decks here reload.
  if (PROJECT.mode === 'decks') {
    const design = require('./lib/design');
    const local = design.watchLocal(REPO, PROJECT.config, (err, r) => {
      if (err) return console.warn(`  design: ${err.message}`);
      const n = r.added.length + r.updated.length + r.removed.length;
      if (n) console.log(`  design: ${[...r.added, ...r.updated, ...r.removed].join(', ')}`);
      if (r.kept.length) dlog(`design: kept (changed here) ${r.kept.join(', ')}`);
    });
    for (const d of local) console.log(`  design from ${d.path} (local folder), live`);
  }
  if (DEV) console.log('  DEV: logging writes, runs and live events; browser errors print here');
  console.log('  (ctrl-c to stop)');
  if (flag('open')) exec((process.platform === 'win32' ? 'start ""' : process.platform === 'darwin' ? 'open' : 'xdg-open') + ` "${url}"`);
});
let redline = null, redlineWhy = '';
(async () => {
  ({ redline, why: redlineWhy } = await loadRedline({ dev: DEV, log: dlog }));
  listenFrom(port);
})();
process.on('SIGINT', () => process.exit(0));
