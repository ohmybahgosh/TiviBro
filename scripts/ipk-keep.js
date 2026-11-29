#!/usr/bin/env node
/* Puts files back in a built IPK exactly as they are in the repository, after ares-package minified them.
     node scripts/ipk-keep.js <ipk> <path in the package>=<file> ...
   build.sh uses it for app/assets/usb-audio.sh's helper ua.js: the USB Audio app ships the same two files unminified,
   and the copy the TV's startup hook runs is picked between the apps by comparing them, so TiviBro's has to be byte for
   byte the same (a minified one would be taken for a different file at every start).
   An IPK is an ar archive (debian-binary, control.tar.gz, data.tar.gz); the file's entry in data.tar.gz gets the new
   bytes and size, everything else (order, owners, modes, times) stays as ares-package wrote it.  Plain Node, no
   packages. */
'use strict';
const fs = require('fs'), zlib = require('zlib');

// ar: "!<arch>\n", then for each member a 60-byte header (name/16, ..., size/10 at 48, "`\n") and its bytes, padded to even.
function arRead(buf) {
  if (buf.toString('latin1', 0, 8) !== '!<arch>\n') throw new Error('not an ar archive');
  const out = []; let o = 8;
  while (o + 60 <= buf.length) {
    const h = buf.slice(o, o + 60), size = parseInt(h.toString('latin1', 48, 58).trim(), 10);
    out.push({ head: h, name: h.toString('latin1', 0, 16).trim().replace(/\/$/, ''), data: buf.slice(o + 60, o + 60 + size) });
    o += 60 + size + (size % 2);
  }
  return out;
}
function arWrite(members) {
  const parts = [Buffer.from('!<arch>\n', 'latin1')];
  members.forEach(function (m) {
    const h = Buffer.from(m.head);
    h.write(String(m.data.length).padEnd(10), 48, 'latin1');
    parts.push(h, m.data);
    if (m.data.length % 2) parts.push(Buffer.from('\n'));
  });
  return Buffer.concat(parts);
}

// tar (ustar): 512-byte headers, the name at 0 (100) with a prefix at 345 (155), the size in octal at 124 (12), the
// checksum at 148 (8); each file's bytes padded to 512; two empty blocks at the end.
function tarSwap(tar, want) {
  const parts = [], done = {}; let o = 0;
  while (o + 512 <= tar.length) {
    const h = Buffer.from(tar.slice(o, o + 512));
    if (h.every(function (b) { return b === 0; })) { parts.push(tar.slice(o)); break; }
    const name = (h.toString('utf8', 345, 500).replace(/\0.*$/, '') ? h.toString('utf8', 345, 500).replace(/\0.*$/, '') + '/' : '') + h.toString('utf8', 0, 100).replace(/\0.*$/, '');
    const size = parseInt(h.toString('latin1', 124, 136).replace(/\0.*$/, '').trim() || '0', 8), padded = Math.ceil(size / 512) * 512;
    let body = tar.slice(o + 512, o + 512 + padded);
    const key = name.replace(/^\.\//, '');
    if (want[key]) {
      const data = fs.readFileSync(want[key]);
      h.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 'latin1');
      h.fill(' ', 148, 156);
      let sum = 0; for (let i = 0; i < 512; i++) sum += h[i];
      h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'latin1');
      body = Buffer.concat([data, Buffer.alloc(Math.ceil(data.length / 512) * 512 - data.length)]);
      done[key] = data.length - size;
    }
    parts.push(h, body);
    o += 512 + padded;
  }
  return { tar: Buffer.concat(parts), done: done };
}

function main(argv) {
  const ipk = argv[0], want = {};
  argv.slice(1).forEach(function (a) { const i = a.indexOf('='); want[a.slice(0, i)] = a.slice(i + 1); });
  if (!ipk || !Object.keys(want).length) { console.error('Usage: node scripts/ipk-keep.js <ipk> <path in package>=<file> ...'); process.exit(2); }
  const members = arRead(fs.readFileSync(ipk)), data = members.find(function (m) { return m.name === 'data.tar.gz'; });
  if (!data) throw new Error('no data.tar.gz in ' + ipk);
  const r = tarSwap(zlib.gunzipSync(data.data), want);
  const missing = Object.keys(want).filter(function (k) { return !(k in r.done); });
  if (missing.length) throw new Error('not in the package: ' + missing.join(', '));
  data.data = zlib.gzipSync(r.tar, { level: 9 });
  fs.writeFileSync(ipk, arWrite(members));
  Object.keys(r.done).forEach(function (k) { console.log('kept as in the repository: ' + k); });
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { arRead: arRead, arWrite: arWrite, tarSwap: tarSwap };
