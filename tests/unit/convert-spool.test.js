// How much of a converted movie the helper's spool keeps (service/convert.js spoolLimits): by the stream's own rate,
// 30 s ahead and 20 behind, never more than 160 and 128 MB, at most a quarter of the room left, and never under
// 10 s (or two pieces) ahead.
'use strict';
const C = require('../../service/convert.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const MB = 1048576, GB = 1024 * MB, L = C._limits;
let l = L(60e6 / 8, 2 * GB);
ok('a 4K remux (60 Mbps) with room: the most, 160 ahead and 128 behind', l.ahead === 160 * MB && l.behind === 128 * MB, l);
l = L(8e6 / 8, 2 * GB);
ok('a 1080p movie (8 Mbps): 30 s ahead (two pieces at least), 20 behind, of its own rate', l.ahead === 32 * MB && l.behind === 20e6, l);
l = L(0, 0);
ok('no rate known yet and no room said: the most', l.ahead === 160 * MB && l.behind === 128 * MB, l);
l = L(60e6 / 8, 700 * MB);
ok('a 1 GB TV with 700 MB free: everything within a quarter of it', l.ahead + l.behind + 32 * MB <= 175 * MB + 1 && l.ahead >= 75e6, l);
l = L(60e6 / 8, 100 * MB);
ok('almost no room: still 10 s ahead to keep the player fed, nothing kept behind past the room', l.ahead === 75e6 && l.behind === 0, l);
l = L(2e6 / 8, 100 * MB);
ok('a slow stream with little room: two pieces ahead at least', l.ahead === 32 * MB, l);
console.log(fail ? fail + ' failures' : 'all spool size tests passed');
process.exit(fail ? 1 : 0);
