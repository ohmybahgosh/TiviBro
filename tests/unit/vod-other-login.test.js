/* service/vod.js never parses or holds a list kept for another login of the same playlist (issue #429: the server
   was changed in the editor, the old login's 187,123 titles were parsed to be thrown away, the helper stalled 12 s
   and the TV closed TiviBro).  The sig at the head of the file is enough to tell. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-vodsig-')); process.env.TIVIBRO_KV_DIR = DIR; process.env.TIVIBRO_GUIDE_DIR = DIR;
const V = require('../../service/vod.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const read = (pl, kind, want) => new Promise(f => V._readList(pl, kind, f, want));

(async () => {
  const f = V._fileOf('p1', 'movie');
  // As writeList saves it: v, at and sig ahead of the rows.
  fs.writeFileSync(f, JSON.stringify({ v: 2, at: 5, sig: 'old', rows: [['1', 'A'], ['2', 'B']], cats: [] }));
  let parsed = 0; const real = JSON.parse; JSON.parse = function (t) { if (String(t).length > 40) parsed++; return real.apply(this, arguments); };
  let d = await read('p1', 'movie', 'new');
  JSON.parse = real;
  ok('another login\'s list is not given', d === null);
  ok('nor parsed', parsed === 0, parsed);
  ok('nor held', V.held().lists === 0, V.held());
  d = await read('p1', 'movie', 'old');
  ok('the same login\'s list is read and held', d && d.rows.length === 2 && V.held().titles === 2, V.held());
  d = await read('p1', 'movie', 'new');
  ok('a held list of another login is let go', d === null && V.held().lists === 0, V.held());
  d = await read('p1', 'movie');
  ok('without a sig (an M3U list) it is read as before', d && d.rows.length === 2);
  // An older file whose head can't be told: read whole, then checked.
  fs.writeFileSync(f, JSON.stringify({ rows: [['1', 'A']], v: 2, sig: 'old', cats: [] }));
  V._keep('x', 'movie', { v: 2, rows: [] }); V.forget('p1');
  d = await read('p1', 'movie', 'new');
  ok('an odd file of another login is still refused', d === null);
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) {}
  console.log(fail ? fail + ' failures' : 'all vod other-login tests passed');
  process.exit(fail ? 1 : 0);
})();
