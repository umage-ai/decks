#!/usr/bin/env node
/* ============================================================
   decks — publish a deck: package it, then hand the folder to the
   publishing tool the project configured
   ------------------------------------------------------------
   decks knows no host. decks.json "publish" names a command, and this
   runs it after `decks package` (tools/package-deck.js, reused as is):

     "publish": "rsync -a {package}/ deploy@example.com:/var/www/{name}/"
     "publish": { "command": "netlify deploy --dir {package} --prod", "pdf": true }

   Placeholders, each substituted into ONE argument, whatever it holds:
     {package}  absolute path of the package folder (<deck>/package)
     {deck}     absolute path of the deck folder
     {name}     the deck folder's name
     {title}    the deck's <title>
     {pdf}      absolute path of the PDF, empty if there is none
                (an argument that is only {pdf} is then left out)
     {zip}      absolute path of <deck>/package.zip, the package's
                contents zipped for an upload; naming it makes the zip

   The command is split into arguments (single and double quotes, and
   \" \\ inside double quotes) and run WITHOUT a shell, so nothing in a
   title can become a command. It runs in the project folder (where
   decks.json is), so a relative path such as tools/deploy.js works. Its
   output streams through; decks exits
   with its exit code.

   The package folder is rebuilt on every run: a publisher that keeps
   state (an id, a token) must keep it in the deck folder, not in the
   package.

   Usage:
     decks publish <deck> [--no-pdf] [--skip-package] [--dry-run] [-- extra args]
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { spawn } = require('cross-spawn');   // PATHEXT, and .cmd/.bat shims on Windows, each argument escaped; still no shell

const PROJECT = require('./lib/project').load();

const HELP = 'Usage: decks publish <deck> [--no-pdf] [--skip-package] [--dry-run] [-- extra args]';

/* "a 'b c' \"d \\\"e\\\"\"" -> ['a', 'b c', 'd "e"']. No shell features: no $, globs or pipes. */
function splitCommand(s) {
  const out = [];
  let cur = '', has = false, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === "'") { if (c === "'") q = null; else cur += c; }
    else if (q === '"') {
      if (c === '"') q = null;
      else if (c === '\\' && (s[i + 1] === '"' || s[i + 1] === '\\')) cur += s[++i];
      else cur += c;
    }
    else if (c === '"' || c === "'") { q = c; has = true; }
    else if (/\s/.test(c)) { if (has || cur) { out.push(cur); cur = ''; has = false; } }
    else { cur += c; has = true; }
  }
  if (q) throw new Error(`publish: unclosed ${q} in the command`);
  if (has || cur) out.push(cur);
  return out;
}

/* Each placeholder becomes part of the one argument it stands in; replaced in a single pass, so a value is never rescanned. */
function resolveArgs(words, values) {
  const out = [];
  for (const w of words) {
    const r = w.replace(/\{(package|deck|name|title|pdf|zip)\}/g, (_, k) => values[k]);
    if (w === '{pdf}' && r === '') continue;
    out.push(r);
  }
  return out;
}

function deckTitle(file) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(fs.readFileSync(file, 'utf8'));
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rarr: '→' };
  return m ? m[1].replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return String.fromCodePoint(n); }
    return ent[e.toLowerCase()] !== undefined ? ent[e.toLowerCase()] : all;
  }).replace(/\s+/g, ' ').trim() : '';
}

function fail(msg) { console.error(msg); process.exit(1); }

const NO_CONFIG = `No "publish" in decks.json. Add the command that publishes a package folder, e.g.

  {
    "publish": {
      "command": "netlify deploy --dir {package} --prod",
      "pdf": false
    }
  }

or a string: "publish": "rsync -a {package}/ host:/var/www/{name}/"
Placeholders: {package} {deck} {name} {title} {pdf} {zip}. Each is one argument; the command runs without a shell.
Keep any state file the tool writes in the deck folder ({deck}), not in the package: the package is rebuilt every time.`;

function main() {
  const all = process.argv.slice(2);
  const dd = all.indexOf('--');
  const mine = dd >= 0 ? all.slice(0, dd) : all;
  const extra = dd >= 0 ? all.slice(dd + 1) : [];
  const flag = n => mine.includes('--' + n);
  const deck = (mine.find(a => !a.startsWith('--')) || '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (!deck) fail(HELP);

  const cfg = PROJECT.config.publish;
  const spec = typeof cfg === 'string' ? { command: cfg } : cfg;
  if (!spec || typeof spec.command !== 'string' || !spec.command.trim()) fail(NO_CONFIG);

  const deckDir = path.join(PROJECT.root, deck);
  const index = path.join(deckDir, 'index.html');
  if (!fs.existsSync(index)) fail(`No index.html in ${deck}`);
  const name = path.basename(deckDir);
  const pkg = path.join(deckDir, 'package');
  const wantPdf = spec.pdf === true && !flag('no-pdf');
  const pdfFile = path.join(pkg, `${name}.pdf`);
  const zipFile = pkg + '.zip';

  let words;
  try { words = splitCommand(spec.command); } catch (e) { fail(e.message); }
  if (!words.length) fail(NO_CONFIG);
  const wantZip = words.some(w => w.includes('{zip}'));

  const dry = flag('dry-run');
  if (!flag('skip-package') && !dry) {
    const args = [path.join(__dirname, 'package-deck.js'), deck, ...(wantPdf ? [] : ['--no-pdf']), ...(wantZip ? ['--zip'] : [])];
    const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: process.cwd(), env: process.env });
    if (r.status !== 0) fail('Packaging failed; nothing was published.');
  } else if (!dry && !fs.existsSync(path.join(pkg, 'index.html'))) {
    fail(`--skip-package: there is no package at ${pkg} yet. Run decks package ${deck} first.`);
  } else if (!dry && wantZip && !fs.existsSync(zipFile)) {
    fail(`--skip-package: the command names {zip}, and there is no ${zipFile} yet. Run decks package ${deck} --zip first.`);
  }

  const argv = [...resolveArgs(words, {
    package: pkg, deck: deckDir, name, title: deckTitle(index), zip: zipFile,
    pdf: (dry && !flag('skip-package') ? wantPdf : fs.existsSync(pdfFile) && !flag('no-pdf')) ? pdfFile : '',
  }), ...extra];

  if (dry) {
    console.log('Would run (no shell, one line per argument):');
    for (const a of argv) console.log('  ' + JSON.stringify(a));
    return;
  }
  console.log(`Publishing ${deck}: ${path.basename(argv[0])}`);
  const child = spawn(argv[0], argv.slice(1), { stdio: 'inherit', cwd: PROJECT.root });
  child.on('error', e => {
    console.error(`Could not run "${argv[0]}": ${e.message}`);
    process.exit(127);
  });
  child.on('exit', code => process.exit(code === null ? 1 : code));
}

main();
