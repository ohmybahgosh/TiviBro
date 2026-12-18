// Issue #346: with a guide source as well as the provider's per-channel guide, a channel the provider had nothing
// for was asked for again on every redraw (every second or two while it played).  An empty answer now counts as
// an answer for a few minutes.  Runs epg.js's own ask/guideFor/run in a sandbox with the guide redrawing on every answer.
'use strict';
const fs = require('fs'), vm = require('vm'), acorn = require('acorn'), assert = require('assert');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const body = acorn.parse(src, { ecmaVersion: 2016 }).body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const fn = (name) => { const n = body.find((x) => x.type === 'FunctionDeclaration' && x.id.name === name); assert(n, name); return src.slice(n.start, n.end); };
const varLine = (re) => { const m = re.exec(src); assert(m, String(re)); return m[0]; };

let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };

// answer: what the provider sends for every channel.
function sandbox(answer) {
  const ctx = { asked: 0, now: 1e12, answer: answer, Promise: Promise, Math: Math, JSON: JSON, isFinite: isFinite };
  ctx.Date = { now: () => ctx.now, parse: Date.parse };
  vm.createContext(ctx);
  vm.runInContext([
    varLine(/var queue = \[\][^\n]*/),
    'var fails = 0, pausedTill = 0, pauseMs = 0, pauseTimer = null;',
    'var cache = new Map(), listeners = [], xmlMode = true, xmlReady = true;',
    'var Log = { warn: function () {} }, setTimeout = function () {}, clearTimeout = function () {};',
    // Past 50 it stops answering: before the fix the redraws asked forever.
    'var U = { getJSON: function () { if (++asked > 50) return new Promise(function () {}); return Promise.resolve(answer); }, b64utf8: function (s) { return s; } };',
    'var Source = { shortEpgUrl: function () { return "u"; } };',
    'function PL() { return { type: "xtream", providerEpg: "short" }; }',
    'function shortAllowed() { return true; }',
    'function epgId() { return "fun.de"; }',
    'function toVote() { return true; }',               // never voted: the provider never had anything to compare
    'function vote() {}',
    fn('untangle'), fn('emit'), fn('failed'), fn('answered'), fn('pump'), fn('done'), fn('run'), fn('ask'), fn('guideFor'),
    'cache.set("fun.de", { at: 0, list: [] });',
    'var ch = { k: "x1", id: 1537187 };',
    'listeners.push(function () { guideFor(ch); });',  // the guide redraws on every answer, as the screen does
    'this.guideFor = guideFor; this.ch = ch;'
  ].join('\n'), ctx);
  return ctx;
}
const tick = () => new Promise((r) => setImmediate(r));

(async () => {
  const s = sandbox({ epg_listings: [] });
  for (let i = 0; i < 20; i++) { s.guideFor(s.ch); await tick(); s.now += 2000; }
  ok('an empty answer is not asked for again on every redraw', s.asked === 1, s.asked + ' requests in 40 s');
  s.now += 5 * 60000; s.guideFor(s.ch); await tick();
  ok('it is asked again after a few minutes', s.asked === 2, s.asked);

  const full = sandbox({ epg_listings: [{ title: 'A', start_timestamp: String(1e9 + 60), stop_timestamp: String(1e9 + 3600) }] });
  for (let i = 0; i < 10; i++) { full.guideFor(full.ch); await tick(); full.now += 2000; }
  ok('a channel with programmes is asked once too', full.asked === 1, full.asked);

  if (fails) process.exitCode = 1; else console.log('all guide short empty checks passed');
})();
