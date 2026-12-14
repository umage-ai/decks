/* ============================================================
   A throwaway static file server, for the tools that drive Chrome.
   ------------------------------------------------------------
   export-pdf.js used to need `npx serve -l 8000` running in another
   terminal, and "is the server up?" was the step everybody forgot —
   including the review editor, which can hand you the command but not a
   second terminal. Now a tool that finds nothing on the port starts one of
   these on a free port for as long as it runs, and stops it after.

   Read-only, 127.0.0.1 only, rooted at the repo. Not tools/studio.js: a
   print run needs no live reload and no editor API.
   ============================================================ */

const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.txt': 'text/plain',
};

/* The origin that serves THIS project: a studio already up on PORT
   (default 8000) whose /_studio/hello names the same root — it has the
   fonts warm and is what the person is looking at — else a throwaway
   server of our own. Not "whatever answers on 8000": that can be another
   project's studio, with a slide-library/ of the same name. */
async function projectServer(root) {
  const port = process.env.PORT || '8000';
  try {
    const r = await fetch(`http://localhost:${port}/_studio/hello`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) {
      const h = await r.json();
      if (h && h.studio && h.path && path.resolve(h.path).toLowerCase() === path.resolve(root).toLowerCase()) {
        return { origin: `http://localhost:${port}`, own: false, close: async () => {} };
      }
    }
  } catch (e) { /* nothing there: serve it ourselves */ }
  const own = await serveStatic(root);
  return { ...own, own: true };
}

/* Resolves to { origin, close() } once listening. */
function serveStatic(root) {
  root = path.resolve(root);
  const server = http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
    catch (e) { res.statusCode = 400; return res.end(); }
    let file = path.join(root, rel);
    if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) {
        if (!rel.endsWith('/')) { res.statusCode = 301; res.setHeader('Location', rel + '/'); return res.end(); }
        file = path.join(file, 'index.html');
      }
      fs.readFile(file, (e2, buf) => {
        if (e2) { res.statusCode = 404; return res.end('Not found'); }
        res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        res.end(buf);
      });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({
      origin: `http://127.0.0.1:${server.address().port}`,
      close: () => new Promise(r => server.close(() => r())),
    }));
  });
}

module.exports = { serveStatic, projectServer }
