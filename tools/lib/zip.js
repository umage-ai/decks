/* ============================================================
   decks — a folder → one .zip, with Node's own zlib (no dependency)
   ------------------------------------------------------------
   zipDir(dir, file): every file under dir, at the zip's root (so
   index.html is the first thing a host that unpacks an upload finds),
   paths with forward slashes, names flagged UTF-8, each entry deflated
   unless that does not make it smaller (fonts, images: stored).
   Plain ZIP, no ZIP64: an entry or the archive past 4 GB is an error,
   which a deck package never comes near.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* MS-DOS date and time, local, two-second resolution; 1980 is the floor. */
function dosTime(d) {
  const y = Math.max(d.getFullYear(), 1980);
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(abs, base, out);
    else if (e.isFile()) out.push(abs);
  }
  return out;
}

const MAX = 0xffffffff;

/* Writes file (replacing it) from every file under dir; returns { files, bytes }.
   index.html goes first when there is one at the root. */
function zipDir(dir, file) {
  const files = listFiles(dir).map(abs => ({ abs, rel: path.relative(dir, abs).split(path.sep).join('/') }));
  files.sort((a, b) => (b.rel === 'index.html') - (a.rel === 'index.html'));
  const parts = [], central = [];
  let offset = 0;
  for (const { abs, rel } of files) {
    const data = fs.readFileSync(abs);
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const store = deflated.length >= data.length;
    const body = store ? data : deflated;
    if (data.length >= MAX || body.length >= MAX) throw new Error(`zip: ${rel} is too large for a plain zip`);
    const name = Buffer.from(rel, 'utf8');
    const { time, date } = dosTime(fs.statSync(abs).mtime);
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);              // version needed: 2.0
    local.writeUInt16LE(0x0800, 6);          // the name is UTF-8
    local.writeUInt16LE(store ? 0 : 8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, body);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);                // made by: 2.0, MS-DOS attributes
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(store ? 0 : 8, 10);
    cen.writeUInt16LE(time, 12);
    cen.writeUInt16LE(date, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    // extra, comment, disk, internal and external attributes: 0
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);

    offset += local.length + name.length + body.length;
    if (offset >= MAX) throw new Error('zip: the package is too large for a plain zip');
  }
  const cenSize = central.reduce((n, b) => n + b.length, 0);
  if (files.length > 0xffff) throw new Error('zip: too many files for a plain zip');
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenSize, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...parts, ...central, end]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, all);
  return { files: files.length, bytes: all.length };
}

module.exports = { zipDir, crc32 };
