/* ============================================================
   decks — headless Chrome over the DevTools protocol
   ------------------------------------------------------------
   The plumbing three tools in here need: find an installed Chrome, launch it
   headless on a throwaway profile, attach to its page target, and drive it.
   Extracted from export-pdf.js, which had the only copy and grew two more
   when the screenshot and check tools arrived.

   NO NPM DEPENDENCIES, on purpose. Node 22's built-in fetch and WebSocket are
   enough, and a repo of static HTML decks should not need an install step
   before anyone can export a PDF.

   WHY CDP AND NOT `chrome --headless --print-to-pdf`. Reveal builds its print
   layout asynchronously (fonts → .pdf-page divs → a 'pdf-ready' event) and
   Chrome prints at the load event, which yields one blank page. Everything
   here exists so a caller can wait for a real readiness condition in the page
   before acting on it.
   ============================================================ */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME_CANDIDATES = [
  process.env.CHROME,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('No Chrome/Edge found — set the CHROME env var to the executable.');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Minimal CDP client over the built-in WebSocket. */
function cdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();   // CDP events: method → [fn]
    ws.onopen = () => resolve({
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      /* Events need their domain enabled first (Network.enable, Runtime.enable, …). */
      on(method, fn) { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); },
      close() { ws.close(); },
    });
    ws.onerror = e => reject(new Error('WebSocket error: ' + (e.message || 'connect failed')));
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    };
  });
}

/* Launch Chrome on `url`, attach, and hand the client to `run`. Always tears
   the browser and its profile down, even when `run` throws.

   width/height default to a desktop window rather than headless Chrome's
   ~800px: at 800 the deck's own max-width: 768px mobile breakpoint kicks in,
   which silently reshapes every slide. Callers that want exact deck
   coordinates should also emulate metrics — see `deckMetrics`. */
async function withChrome(url, run, opts = {}) {
  const { width = 1500, height = 900, args = [] } = opts;
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'umage-cdp-'));
  const chrome = spawn(findChrome(), [
    '--headless=new', '--disable-gpu', '--remote-debugging-port=0',
    `--window-size=${width},${height}`, '--hide-scrollbars',
    `--user-data-dir=${profileDir}`, '--no-first-run', ...args, url,
  ], { stdio: 'ignore' });

  try {
    // Chrome writes "port\n..." to DevToolsActivePort once it is listening.
    const portFile = path.join(profileDir, 'DevToolsActivePort');
    let debugPort = null;
    for (let i = 0; i < 120 && !debugPort; i++) {
      await sleep(200);
      if (fs.existsSync(portFile)) {
        debugPort = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
      }
    }
    if (!debugPort) throw new Error('Chrome debugger did not come up.');

    let target = null;
    for (let i = 0; i < 60 && !target; i++) {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      target = list.find(t => t.type === 'page' && t.url.startsWith('http'));
      if (!target) await sleep(200);
    }
    if (!target) throw new Error('Page target not found in Chrome.');

    const client = await cdp(target.webSocketDebuggerUrl);
    try {
      /* WAIT FOR THE NAVIGATION BEFORE HANDING THE CLIENT OVER, or every
         readiness check a caller writes is answered by about:blank.

         This was the root cause of a long hunt. Attaching succeeds while
         Chrome is still on its initial empty document, and about:blank has
         readyState 'complete', zero stylesheets and document.fonts.status
         'loaded'. So `waitFor(fonts loaded)` returned true on the first poll,
         `waitFor(all stylesheets parsed)` returned true because there were
         none to fail, and the report exporter printed an A4 page of unstyled
         serif HTML — twice, because the second check was written to catch the
         first and had the same hole in it.

         A readiness condition can only be trusted once the document under
         test is actually loaded, so that belongs here rather than in each
         caller's condition. */
      const arrived = await waitFor(client,
        `location.protocol.startsWith('http') && document.readyState !== 'loading'`,
        { tries: 100 });
      if (!arrived) throw new Error(`Page never navigated to ${url}`);
      return await run(client);
    } finally {
      client.close();
    }
  } finally {
    chrome.kill();
    await sleep(400);
    // Chrome can still hold a lock on its own profile for a moment; a failed
    // cleanup of a temp directory must never fail the caller's work.
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
}

/* Evaluate an expression in the page and return its value. */
async function evaluate(client, expression) {
  const { result } = await client.send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  });
  return result.value;
}

/* Poll an expression until it is true. Returns false on timeout rather than
   throwing, so callers can decide whether that is fatal. */
async function waitFor(client, expression, { tries = 150, every = 200 } = {}) {
  for (let i = 0; i < tries; i++) {
    if (await evaluate(client, expression) === true) return true;
    await sleep(every);
  }
  return false;
}

/* The readiness conditions our documents actually have. Live: Reveal is up and
   the webfont has applied — measurements taken before that are wrong. Print:
   Reveal has built its .pdf-page layout. Both: the project's own runtime
   (shared/project.js, local.js) has run its ready hooks — window.decks.settled,
   set by scripts.js; a runtime from before it has no window.decks. */
const PROJECT_SETTLED = `!(window.decks && window.decks.settled === false)`;
const READY_LIVE =
  `typeof Reveal !== 'undefined' && Reveal.isReady() && document.fonts.status === 'loaded' && ${PROJECT_SETTLED}`;
const READY_PRINT =
  `document.querySelectorAll('.reveal .pdf-page').length > 1 &&
   !document.body.classList.contains('loading-scroll-mode') &&
   document.fonts.status === 'loaded' && ${PROJECT_SETTLED}`;

/* EVERY LINKED STYLESHEET HAS PARSED, and this is not paranoia.

   document.fonts.status reports 'loaded' when there is nothing outstanding —
   INCLUDING at the moment before the stylesheet that will request the webfont
   has itself arrived. shared/scripts.js already carries a note about this for
   Reveal's own print layout; the report exporter then walked straight into it
   from the other direction, waiting on fonts alone, being told 'loaded' at
   roughly t=0, and printing an A4 PDF of completely unstyled HTML — serif
   type, no layout, and a 700px-tall wordmark. It looked like a broken
   stylesheet link and was a race.

   So: wait for the sheets FIRST, then the fonts. A cross-origin sheet throws
   on .cssRules, which counts as loaded — we only care that it resolved.

   readyState IS THE LOAD-BEARING HALF. The first version of this check asked
   only whether every <link rel=stylesheet> had resolved, and returned true for
   a document that had none — which at t=0 is every document, because the head
   has not been parsed yet. It passed instantly and printed the same unstyled
   PDF it was written to prevent, one layer further in. A readiness check that
   can be satisfied by an empty page is not a readiness check. */
const READY_STYLES = `(() => {
  if (document.readyState !== 'complete') return false;
  return [...document.querySelectorAll('link[rel=stylesheet]')].every(l => {
    if (!l.sheet) return false;
    try { return l.sheet.cssRules.length > 0; } catch (e) { return true; }
  });
})()`;

/* Pin the viewport to the deck's native size so getBoundingClientRect and
   Reveal.getScale() agree at 1:1 and screenshots come out 1280x720. */
function deckMetrics(client, width = 1280, height = 720) {
  return client.send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 1, mobile: false });
}

module.exports = {
  findChrome, sleep, cdp, withChrome, evaluate, waitFor, deckMetrics,
  READY_LIVE, READY_PRINT, READY_STYLES, PROJECT_SETTLED,
};
