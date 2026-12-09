// Issue #337: a poster that failed every try is remembered for the session, so the next picture of it (rows drawn
// again, the same title elsewhere) gives up at once instead of asking the dead host three more times.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const src = fs.readFileSync(path.join(__dirname, '../../app/js/net.js'), 'utf8');
const timers = []; let now = 1e12;
const ctx = {
  console, Promise, Date: { now: () => now }, setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  localStorage: { getItem: () => null, setItem() {} }, document: { hidden: false },
  Log: { info() {}, warn() {}, error() {}, debug() {} }, Store: { settings: { network: 'direct' }, playlist: {} }, U: { toast() {} },
  fetch: () => new Promise(() => {}), btoa: (s) => Buffer.from(s, 'binary').toString('base64'), unescape, encodeURIComponent
};
vm.createContext(ctx);
vm.runInContext(src + '\nthis.Net = Net;', ctx);
const Net = ctx.Net;
// A picture element as the pages use it: src, and (once it's in a row) a parent.
const pic = (u) => { const e = { parentNode: {}, _src: u, removeAttribute() { this._src = ''; } }; Object.defineProperty(e, 'src', { get() { return this._src; }, set(v) { this._src = v; } }); return e; };
const DEAD = 'http://posters.example/wp-content/uploads/Insider-200x300.jpg';
const a = pic(DEAD);
ok('first failure: tried again later', Net.retryImage(a, true) === true);
ok('second failure: tried again later', Net.retryImage(a, true) === true);
ok('third failure: gives up', Net.retryImage(a, true) === false);
ok('the address is remembered as dead', Net.imageDead(DEAD) === true);
const b = pic(DEAD);
ok('a new picture of it gives up at once, with no more tries', Net.retryImage(b, true) === false && !b._tries);
const c = pic('http://posters.example/other.jpg');
ok('another poster still gets its tries', Net.retryImage(c, true) === true && Net.imageDead('http://posters.example/other.jpg') === false);
// A row's picture reused for another title keeps no memory of the last one's address.
a.src = 'http://posters.example/next.jpg'; a._tries = 0;
ok('a reused picture showing another image is tried again', Net.retryImage(a, true) === true && a._orig === 'http://posters.example/next.jpg');
const logo = pic('http://logos.example/gone.png');
ok('a channel logo is not remembered (a helper still starting would hide logos all session)', Net.retryImage(logo) === false && !Net.imageDead('http://logos.example/gone.png'));
now += 11 * 60 * 1000;
ok('after ten minutes a dead poster is tried again', Net.imageDead(DEAD) === false && Net.retryImage(pic(DEAD), true) === true);
console.log(fails ? fails + ' failures' : 'all dead-image checks passed');
process.exit(fails ? 1 : 0);
