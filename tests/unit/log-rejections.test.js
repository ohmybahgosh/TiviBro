/* Promise rejections that come from a playback library, not TiviBro (app/js/log.js unhandledrejection): kept in the
   log as warnings, so they don't send "TiviBro hit an error" reports.  A rejection from TiviBro's own files stays an
   error.
     node tests/unit/log-rejections.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const src = fs.readFileSync(path.join(__dirname, '../../app/js/log.js'), 'utf8');
const ls = { getItem: () => null, setItem() {}, removeItem() {} }, on = {};
const ctx = { console: { log() {}, warn() {}, error() {}, info() {}, debug() {} }, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, navigator: {}, document: { addEventListener() {} } };
ctx.window = ctx; ctx.addEventListener = (k, f) => { on[k] = f; }; ctx.U = { pad: (n) => String(n).padStart(2, '0') }; vm.createContext(ctx);
vm.runInContext(src + '\nthis.Log = Log;', ctx);
const last = () => ctx.Log.lines().slice(-1)[0] || '';
// TypeError made inside the context, as the TV's would be (no frames: webOS 4's Chromium 53).
const err = (msg, stack) => { const e = vm.runInContext('new TypeError(' + JSON.stringify(msg) + ')', ctx); e.stack = stack; return e; };
on.unhandledrejection({ reason: err('Failed to fetch', 'TypeError: Failed to fetch') });
ok('"Failed to fetch" with no stack (a provider that was down, issue #478): a warning', /WARN .*read failed on the network/.test(last()), last());
on.unhandledrejection({ reason: err('Failed to fetch', 'TypeError: Failed to fetch\n    at http://x/js/vendor/mpegts.js:5:10') });
ok('...from a library file: a warning too', /WARN /.test(last()), last());
on.unhandledrejection({ reason: err('Failed to fetch', 'TypeError: Failed to fetch\n    at http://x/js/plex.js:12:3') });
ok('...from one of TiviBro\'s own files: still an error', /ERROR .*Unhandled promise rejection/.test(last()), last());
on.unhandledrejection({ reason: err("Failed to execute 'close' on 'MediaKeySession': The session is not callable.", "InvalidStateError: Failed to execute 'close' on 'MediaKeySession'\n    at http://x/js/vendor/dash-4.7.4.min.js:2:100") });
ok('the DASH player closing a key session the box let go (issue #515): a warning', /WARN .*protected video late/.test(last()), last());
on.unhandledrejection({ reason: err('x is undefined', '') });
ok('another rejection: still an error', /ERROR .*Unhandled promise rejection: TypeError: x is undefined/.test(last()), last());
console.log(fail ? fail + ' failed' : 'all rejection checks passed');
process.exit(fail ? 1 : 0);
