/* The TV's memory in the helper's log (service/memlog.js): read from /proc, a line only when it moved, every five
   minutes or when nearly out, kept for reports, and nothing on a TV with more than about 1.5 GB. */
'use strict';
const M = require('../../service/memlog.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };

ok('MB from a /proc line', M._kb('MemTotal:     1015808 kB\nMemAvailable:   212344 kB\n', 'MemAvailable') === 207 && M._kb('x', 'MemTotal') === -1);
(async () => {
const s = await new Promise((r) => M._sample(r));
ok('a reading of this machine: free and total in MB', s && s.total > 0 && s.free >= 0 && s.free <= s.total, s);
ok('the first reading is always worth a line', M._worth({ free: 500, web: 300 }, Date.now()));
const big = s && s.total > 1600;
ok('nothing on a TV with more memory (this machine has ' + (s && s.total) + ' MB)', !big || M.start(() => {}) === false);
// The reads don't hold up the helper (issues #256, #261): the loop goes on while a look is under way.
let ran = false; const t0 = Date.now(); M._sample(() => {}); setImmediate(() => { ran = Date.now() - t0 < 50; });
await new Promise((r) => setTimeout(r, 30));
ok('a look never holds up the helper', ran);
const lines = [];
ok('started when asked to', M.start((o) => lines.push(o), { force: true, every: 20 }));
setTimeout(() => {
  ok('a line at once', lines.length >= 1 && lines[0].event === 'memory' && /MB free of/.test(lines[0].free), lines);
  ok('the reading kept for reports and /ping', M.history().length === 1 && M.now() && M.now().total === M.history()[0].total);
  ok('a 25 MB change is worth a line, 5 MB is not', M._worth({ free: M.now().free - 30, web: M.now().web }, Date.now()) && !M._worth({ free: M.now().free - 5, web: M.now().web }, Date.now()));
  ok('nearly out: every reading is a line', M._worth({ free: 100, web: M.now().web }, Date.now()) || M.now().free < 150);
  M.stop();
  ok('stopped: nothing kept', M.history().length === 0 && !M.now());
  console.log(fail ? fail + ' memory log test(s) failed' : 'all memory log tests passed');
  process.exit(fail ? 1 : 0);
}, 300);
})();
