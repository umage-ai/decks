/* Files and hashes, shared by `decks update` (the runtime layer) and the
   design layer (lib/design.js). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TEXT = /\.(js|css|html?|md|svg|json|txt)$/i;
/* Line endings do not count: a Windows checkout with autocrlf is not an edit. */
function hashFile(abs) {
  let buf = fs.readFileSync(abs);
  if (TEXT.test(abs)) buf = Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'));
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
}
/* Every file under dir, relative and with forward slashes. */
function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out;
}
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } };

module.exports = { TEXT, hashFile, walk, copy, readJson };
