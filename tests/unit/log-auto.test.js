/* Detailed logging that TiviBro turns on by itself for a few days (app/js/log.js autoVerbose, issues #235 and #238):
   on a 1 GB TV after it closed while playing or its helper froze, so the next report has every request.
     node tests/unit/log-auto.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const src = fs.readFileSync(path.join(__dirname, '../../app/js/log.js'), 'utf8');

// A fresh Log over a given localStorage and clock.
function load(store, now) {
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const D = class extends Date { constructor(...a) { if (a.length) super(...a); else super(now.t); } static now() { return now.t; } };
  const ctx = { console: { log() {}, warn() {}, error() {}, info() {}, debug() {} }, localStorage: ls, Date: D, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, navigator: {}, document: { addEventListener() {} } };
  ctx.window = ctx; ctx.addEventListener = () => {}; vm.createContext(ctx);
  vm.runInContext(src + '\nthis.Log = Log;', ctx);
  return ctx.Log;
}
const store = {}, now = { t: Date.UTC(2026, 11, 2) };
let L = load(store, now);
ok('off to begin with', !L.verbose && L.verboseWhy === 'off');
L.autoVerbose(3, 'closed while playing on a TV with about 1 GB');
ok('on by itself, saying why and until when', L.verbose && /^on by itself until 2026-12-05 \(closed while playing/.test(L.verboseWhy), L.verboseWhy);
L = load(store, now);
ok('kept after TiviBro starts again', L.verbose);
now.t += 4 * 86400e3; L = load(store, now);
ok('off once the days run out', !L.verbose && L.verboseWhy === 'off');
L.autoVerbose(3, 'the network helper froze'); L.verbose = false;
ok('the viewer turning it off ends it', !L.verbose);
L.autoVerbose(3, 'again');
ok('and it stays off while that choice stands', !L.verbose);
now.t += 4 * 86400e3; L = load(store, now); L.autoVerbose(3, 'later');
ok('until the days have run out', L.verbose);
L.verbose = true;
ok('the viewer\'s own "on" reads as on', L.verboseWhy === 'on');

if (fail) { console.log(fail + ' log auto test(s) failed'); process.exit(1); }
console.log('all log auto tests passed');
