/* A group you unhide gets its guide straight away where the stored guide has its channels' names (app/js/epg.js
   shownChanged): hidden channels were left out of the name matching, so they are matched when they come back. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['shownChanged', 'rematchShown', 'shownPrint', 'ingest', 'matchNames', 'byNameKeys', 'nameOf', 'eachSliced', 'nameKeysOf', 'passReset',
  'hiddenTest', 'nameKeys', 'norm', 'unprefixed', 'tagCountry', 'regional', 'P', 'PL', 'given', 'stem', 'fits', 'doubts', 'untangle', 'recentKeys', 'shownState', 'matchPrint'];
const found = body.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name));
const code = found.map((n) => src.slice(n.start, n.end)).join('\n') +
  '\nvar matchGen = 1, keyMemo = {}, nameMemo = {}, SLICE_MS = 30, SYNC_MAX = 3000, doubt = {}, cache = new Map(), idPl = {}, alias = {}, findMemo = {},' +
  ' icons = {}, chList = [], status = {}, statusOf = {}, matched = {}, lastMatches = {}, lastEvents = {}, prepared = {}, xmlReady = true,' +
  ' lastShown = "", shownTimer = null, MATCH_V = "m1", guides = "", guideAt = {};' +
  '\nvar U = { hash: function (s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); } };';

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
// A fresh page per case, with timers run by hand (flush) and a count of names read and redraws asked.
function world() {
  assert.strictEqual(found.length, names.length, 'missing in epg.js: ' + names.filter((n) => !found.some((f) => f.id.name === n)).join());
  const timers = [];
  const c = { Date, Map, JSON, Object, Log: { info() {} }, names: 0, emits: 0, timers,
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].f = null; },
    Events: { shortNames: () => false, of: () => null },
    Store: { playlist: { id: 'main', nameMatch: true }, settings: {}, edits: { epgMap: {}, renames: {}, hiddenGroups: { x9: 1 }, hiddenChannels: {}, custom: [] } } };
  c.Library = { data: { channels: [{ k: 'a1', n: 'ZDF', g: 'x1' }, { k: 'h1', n: 'CNN', g: 'x9' }, { k: 'h2', n: 'Unknown TV', g: 'x9' }] },
    homeOf: (ch) => ch.g, name: (ch) => { c.names++; return ch.n; } };
  vm.createContext(c);
  vm.runInContext(code + '\nfunction emit() { this.emits++; }', c);
  c.flush = () => { const t = timers.splice(0); t.forEach((x) => x.f && x.f()); return new Promise((r) => setImmediate(r)); };
  const matches = {};
  [['ZDF', 'zdf.de'], ['CNN', 'cnn.us']].forEach(([n, id]) => c.nameKeys(n).forEach((k) => { matches[k] = id; }));
  return c.ingest({ map: { 'zdf.de': [{ s: 1, e: 2 }], 'cnn.us': [{ s: 1, e: 2 }] }, matches, icons: {}, channels: [], at: 1, report: [] }, c.Store.playlist).then(() => c);
}

check('unhiding a group matches its channels from the stored guide', () => world().then((c) => {
  assert.ok(!('h1' in c.matched));
  delete c.Store.edits.hiddenGroups.x9;
  c.shownChanged();
  return c.flush().then(() => {
    assert.strictEqual(c.matched.h1, 'cnn.us');
    assert.ok(!('h2' in c.matched));
    assert.strictEqual(c.matched.a1, 'zdf.de');
    assert.strictEqual(c.emits, 1);
  });
}));
check('nothing changed: no pass', () => world().then((c) => {
  c.names = 0;
  c.shownChanged();
  return c.flush().then(() => { assert.strictEqual(c.names, 0); assert.strictEqual(c.emits, 0); });
}));
check('ten changes in a row: one pass', () => world().then((c) => {
  delete c.Store.edits.hiddenGroups.x9;
  for (let i = 0; i < 10; i++) c.shownChanged();
  c.names = 0;
  return c.flush().then(() => {
    assert.strictEqual(c.timers.length, 0);
    assert.strictEqual(c.names, 2, 'names read: ' + c.names);
  });
}));
check('waits 1.5 seconds after the last change', () => world().then((c) => {
  c.shownChanged();
  assert.strictEqual(c.timers[c.timers.length - 1].ms, 1500);
}));

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all unhide checks passed');
});
