/* service/vod.js keeps lists in memory for the next ask.  On a TV with about 1 GB, at most 100,000 titles in all,
   the newest list always (issue #341: two lists of 228,078 titles at once, 299 MB, and the TV closed TiviBro);
   a bigger TV keeps them all. */
'use strict';
const os = require('os');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const path = require.resolve('../../service/vod.js');
// Loads service/vod.js as on a TV with mb of memory.
function load(mb) {
  const real = os.totalmem; os.totalmem = () => mb * 1048576;
  delete require.cache[path];
  try { return require(path); } finally { os.totalmem = real; }
}
const list = n => ({ v: 2, at: 1, rows: new Array(n).fill(['1', 'x']), cats: [] });
let V = load(964);
V._keep('a', 'movie', list(40000)); V._keep('b', 'movie', list(30000)); V._keep('b', 'series', list(20000));
ok('a 1 GB TV keeps small lists together', V.held().lists === 3, V.held());
V._keep('c', 'movie', list(114000));
ok('a big one pushes the others out', V.held().lists === 1 && V.held().titles === 114000, V.held());
V._keep('d', 'movie', list(60000));
ok('the newest stays, the older big one goes', V.held().lists === 1 && V.held().titles === 60000, V.held());
V = load(3000);
V._keep('a', 'movie', list(114000)); V._keep('b', 'movie', list(114000)); V._keep('b', 'series', list(5));
ok('a bigger TV keeps them all', V.held().lists === 3 && V.held().titles === 228005, V.held());
console.log(fail ? fail + ' failures' : 'all vod memo tests passed');
process.exit(fail ? 1 : 0);
