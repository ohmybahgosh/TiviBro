/* Matching a stored guide to the channels by name (app/js/epg.js ingest): in slices, for channels someone sees,
   with the same result as before for those, and the matches swapped in only once the pass is through. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['shownPrint', 'ingest', 'matchNames', 'byNameKeys', 'nameOf', 'eachSliced', 'nameKeysOf', 'passReset', 'hiddenTest', 'nameKeys', 'norm', 'unprefixed', 'tagCountry', 'regional',
  'P', 'given', 'stem', 'fits', 'doubts', 'untangle', 'shownState', 'recentKeys', 'shownChanged', 'rematchShown', 'matchPrint'];
const found = body.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name));
const code = found.map((n) => src.slice(n.start, n.end)).join('\n') +
  '\nvar matchGen = 1, keyMemo = {}, nameMemo = {}, SLICE_MS = 30, SYNC_MAX = 3000, doubt = {}, cache = new Map(), idPl = {}, alias = {}, findMemo = {},' +
  ' icons = {}, chList = [], status = {}, statusOf = {}, matched = { old: "x" }, lastMatches = {}, lastEvents = {}, lastShown = \'\', shownTimer = null, guides = "", xmlReady = false, MATCH_V = "m1", guideAt = {};' +
  '\nvar U = { hash: function (s) { return String(s.length); } };';

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
// A fresh page per case.  Group x9 is hidden; the main playlist matches names.
// A clock that moves 1 ms each time it is read, so a long pass yields however fast this computer is.
function world(chans) {
  let now = 0;
  assert.strictEqual(found.length, names.length, 'missing in epg.js: ' + names.filter((n) => !found.some((f) => f.id.name === n)).join());
  const c = { Date: { now: () => (now += 1) }, Map, setTimeout, Log: { info() {} }, firstYield: null,
    Store: { playlist: { id: 'main', nameMatch: true }, edits: { epgMap: {}, renames: { r1: 'ZDF' }, hiddenGroups: { x9: 1 }, hiddenChannels: {}, custom: [] }, settings: {} } };
  c.Library = { data: { channels: chans }, homeOf: (ch) => ch.g, name: (ch) => c.Store.edits.renames[ch.k] || ch.n };
  vm.createContext(c);
  vm.runInContext(code, c);
  return c;
}
// The guide: matches from a normalised name to a guide id, as the worker sends them.
function guide(c, pairs) {
  const matches = {};
  // (the worker also gives each guide name without a provider's prefix, '~')
  pairs.forEach(([n, id]) => c.nameKeys(n).forEach((k) => { [k, '~' + k].forEach((x) => { if (!(x in matches)) matches[x] = id; }); }));
  const map = {}; pairs.forEach(([, id]) => { map[id] = [{ s: 1, e: 2, t: 'x' }]; });
  map['given.de'] = [{ s: 1, e: 2, t: 'y' }];
  return { map, matches, icons: {}, channels: [], at: 1, report: [] };
}
// The name matching as it was, for channels someone sees.
function oldMatch(c, g, chans) {
  const out = {};
  chans.forEach((ch) => {
    if (ch.p || (c.given(ch) && c.cache.has(ch.epg))) return;
    const ks = c.nameKeys(c.Library.name(ch)).concat(c.nameKeys(ch.n));
    let id = '';
    for (const pass of [(k) => k[0] !== '~' && k[0] !== '^', (k) => k[0] === '~', () => true]) {
      const k = ks.find((x) => pass(x) && g.matches[x]); if (k) { id = g.matches[k]; break; }
    }
    if (id && !(c.doubt[ch.k] && id === ch.epg)) out[ch.k] = id;
  });
  return out;
}
const PAIRS = [['ZDF', 'zdf.de'], ['Das Erste', 'ard.de'], ['NDR Fernsehen', 'ndr.de'], ['ARTE', 'arte.de'], ['CNN', 'cnn.us']];
const shared = ['DE| PRO7', 'DE| SAT1', 'DE| KABEL1', 'DE| SIXX'].map((n, i) => ({ k: 's' + i, n, g: 'x1', epg: 'arte.de' }));
const CHANS = shared.concat([
  { k: 'a1', n: 'ZDF HD', g: 'x1' }, { k: 'a2', n: 'PRIME: DAS ERSTE', g: 'x1' }, { k: 'a3', n: 'NDR Fernsehen HH', g: 'x2' },
  { k: 'a4', n: 'DE| ARTE', g: 'x2', epg: 'given.de' }, { k: 'r1', n: 'Zweites Deutsches', g: 'x2' }, { k: 'h1', n: 'US| CNN', g: 'x9' },
]);

check('visible channels get the same matches as the old ingest', () => {
  const c = world(CHANS), g = guide(c, PAIRS);
  return c.ingest(g, c.Store.playlist).then((ok) => {
    assert.strictEqual(ok, true);
    const want = oldMatch(c, g, CHANS.filter((ch) => ch.g !== 'x9'));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(c.matched)), want);
    assert.ok(Object.keys(want).length >= 4, 'the fixture matches too little: ' + JSON.stringify(want));
  });
});
check('hidden channels are not matched by name', () => {
  const c = world(CHANS);
  return c.ingest(guide(c, PAIRS), c.Store.playlist).then(() => assert.ok(!('h1' in c.matched)));
});
check("another playlist's matches are added beside the first's", () => {
  const chans = CHANS.concat([{ k: 'o1', n: 'CNN', g: 'o:y', p: 'o1' }]), c = world(chans), g = guide(c, PAIRS);
  return c.ingest(g, c.Store.playlist).then(() => c.ingest(guide(c, PAIRS), { id: 'o1', nameMatch: true })).then(() => {
    assert.strictEqual(c.matched.o1, 'cnn.us');
    assert.strictEqual(c.matched.a1, 'zdf.de');
  });
});
check('matched changes only when the pass finishes', () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ k: 'm' + i, n: 'DE| ZDF ' + i, g: 'x1' })), c = world(many);
  let seen = null;
  c.setTimeout = (f, ms) => { if (!seen) seen = JSON.stringify(c.matched); return setTimeout(f, ms); };
  vm.runInContext('setTimeout = this.setTimeout', c);
  return c.ingest(guide(c, PAIRS), c.Store.playlist).then(() => {
    assert.strictEqual(seen, JSON.stringify({ old: 'x' }), 'changed mid-pass');
    assert.ok(!('old' in c.matched));
  });
});
check('a newer generation leaves matched as it was', () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ k: 'm' + i, n: 'DE| ZDF ' + i, g: 'x1' })), c = world(many);
  const p = c.ingest(guide(c, PAIRS), c.Store.playlist);
  c.matchGen = 2;
  return p.then((ok) => { assert.strictEqual(ok, false); assert.deepStrictEqual(JSON.parse(JSON.stringify(c.matched)), { old: 'x' }); });
});

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all guide matching checks passed');
});
