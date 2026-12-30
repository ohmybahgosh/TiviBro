/* The channel matching is remembered between starts (app/js/epg.js listHash, matchPrint, loadMatch, saveMatch, and
   ingest given a remembered match): used only while nothing it depends on changed, and event channels, whose
   names change with their events, are always matched afresh. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['listHash', 'matchPrint', 'shownPrint', 'loadMatch', 'saveMatch', 'ingest', 'matchNames', 'byNameKeys', 'nameOf', 'eachSliced', 'nameKeysOf', 'passReset',
  'hiddenTest', 'nameKeys', 'norm', 'unprefixed', 'tagCountry', 'regional', 'P', 'given', 'stem', 'fits', 'doubts', 'untangle', 'recentKeys', 'shownState', 'shownChanged', 'rematchShown'];
const found = body.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name));
const code = found.map((n) => src.slice(n.start, n.end)).join('\n') +
  '\nvar matchGen = 1, keyMemo = {}, nameMemo = {}, SLICE_MS = 30, SYNC_MAX = 3000, doubt = {}, cache = new Map(), idPl = {}, alias = {}, findMemo = {},' +
  ' icons = {}, chList = [], status = {}, statusOf = {}, matched = {}, lastMatches = {}, lastEvents = {}, lastShown = "", shownTimer = null, prepared = {}, MATCH_V = "m1", guides = "", xmlReady = false, guideAt = {};' +
  '\nvar U = { hash: function (s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); } };';

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
const CHANS = () => [
  { k: 'a1', n: 'ZDF HD', g: 'x1' }, { k: 'a2', n: 'Das Erste', g: 'x1', epg: 'ard.de' }, { k: 'a3', n: 'ARTE', g: 'x2' },
  { k: 'e1', n: 'PPV 01', g: 'x2' }, { k: 'h1', n: 'CNN', g: 'x9' }, { k: 'o1', n: 'CNN', g: 'o:y', p: 'o1' },
];
// A fresh page per case.  e1 is an event channel showing "ARTE" now; the store is a Map, or one that fails.
function world(opts) {
  const o = opts || {}, store = new Map();
  const c = { Date, Map, setTimeout, clearTimeout, JSON, Object, Log: { info() {}, debug() {} }, names: 0, store,
    Events: { shortNames: (ch) => ch.k === 'e1', of: (ch) => (ch.k === 'e1' ? { short: 'ARTE' } : null) },
    Store: { playlist: { id: 'main', nameMatch: true, epgDays: 1 }, settings: {},
      edits: { epgMap: {}, renames: {}, hiddenGroups: { x9: 1 }, hiddenChannels: {}, custom: [{ id: 'c_fav', items: [] }], groupMerge: {} },
      bigGet: (k) => (o.broken ? Promise.reject(new Error('no helper')) : Promise.resolve(store.has(k) ? JSON.parse(store.get(k)) : null)),
      bigSet: (k, v) => { store.set(k, JSON.stringify(v)); return Promise.resolve(); } } };
  c.Library = { data: { channels: o.chans || CHANS() }, homeOf: (ch) => ch.g,
    name: (ch) => { c.names++; const ev = c.Events.shortNames(ch) && c.Events.of(ch); return c.Store.edits.renames[ch.k] || (ev ? ev.short : ch.n); } };
  vm.createContext(c);
  vm.runInContext(code, c);
  return c;
}
const PAIRS = [['ZDF', 'zdf.de'], ['ARTE', 'arte.de'], ['CNN', 'cnn.us']];
function guide(c, at) {
  const matches = {}, map = {};
  PAIRS.forEach(([n, id]) => { c.nameKeys(n).forEach((k) => { matches[k] = id; }); map[id] = [{ s: 1, e: 2, t: 'x' }]; });
  return { map, matches, icons: {}, channels: [], at, sig: 's1', report: [] };
}
const printOf = (c, pl) => c.listHash('', 1).then((h) => c.matchPrint(pl || c.Store.playlist, h));
// One full start: match the guide, then remember it as loadXml does.
function firstStart(c, g) {
  return c.ingest(g, c.Store.playlist, null).then(() => printOf(c)).then((print) => {
    c.saveMatch('main', { print, guide: g.sig + '|' + g.at, matched: c.matched, events: c.lastEvents[''] || [], asked: ['h1'] });
    return print;
  });
}

check('an unchanged start uses the stored match and asks Library.name only for event channels', () => {
  const c = world(), g = guide(c, 100);
  return firstStart(c, g).then(() => {
    const was = JSON.stringify(c.matched);
    c.matched = {}; c.names = 0;
    return Promise.all([printOf(c), c.loadMatch('main')]).then(([print, hit]) => {
      assert.ok(hit && hit.print === print, 'no stored match with the same fingerprint');
      return c.ingest(guide(c, 100), c.Store.playlist, hit).then(() => {
        assert.strictEqual(c.names, 1, 'names read: ' + c.names);
        assert.strictEqual(JSON.stringify(c.matched), was);
        assert.strictEqual(c.matched.e1, 'arte.de');
      });
    });
  });
});
check('the same channels reloaded (new objects, new load time) give the same fingerprint', () => {
  const c = world();
  return printOf(c).then((a) => { c.Library.data.channels = CHANS(); c.Library.data.at = Date.now(); return printOf(c).then((b) => assert.strictEqual(a, b)); });
});
const CHANGES = {
  'a rename': (c) => { c.Store.edits.renames.a1 = 'ZDF neu'; },
  'a hand-picked guide id': (c) => { c.Store.edits.epgMap.a3 = 'arte.fr'; },
  'a hidden group': (c) => { c.Store.edits.hiddenGroups.x2 = 1; },
  'a hidden channel': (c) => { c.Store.edits.hiddenChannels.a1 = 1; },
  'a merged group': (c) => { c.Store.edits.groupMerge.x2 = 'x1'; },
  'a Favorites item': (c) => { c.Store.edits.custom[0].items.push('h1'); },
  "another profile's Favorites": (c) => { c.Store.edits['favs@kid1'] = ['h1']; },
  'a group it was added to': (c) => { c.Store.edits.groupAdd = { x1: ['h1'] }; },
  'Show hidden': (c) => { c.Store.settings.showHidden = true; },
  'All channels includes hidden groups': (c) => { c.Store.settings.allHidden = true; },
  'Match by name': (c) => { c.Store.playlist.nameMatch = false; },
  'the days kept': (c) => { c.Store.playlist.epgDays = 3; },
  'name rules': (c) => { c.Store.playlist.names = { rules: { hd: false } }; },
  'event names': (c) => { c.Store.playlist.events = { short: false }; },
  "a channel's guide id": (c) => { c.Library.data.channels[0].epg = 'zdf.de'; },
  "a channel's name": (c) => { c.Library.data.channels[2].n = 'ARTE HD'; },
  'a channel more': (c) => { c.Library.data.channels.push({ k: 'a9', n: 'NEU', g: 'x1' }); },
};
Object.keys(CHANGES).forEach((what) => check('changing ' + what + ' changes the fingerprint', () => {
  const c = world();
  return printOf(c).then((a) => { CHANGES[what](c); return printOf(c).then((b) => assert.notStrictEqual(a, b)); });
}));
check('a new guide (another load time) matches every visible channel again', () => {
  const c = world();
  return firstStart(c, guide(c, 100)).then(() => c.loadMatch('main')).then((hit) => {
    c.names = 0;
    return c.ingest(guide(c, 200), c.Store.playlist, hit).then(() => assert.strictEqual(c.names, 4, 'names read: ' + c.names));
  });
});
check('a full pass remembers its matching for the next start', () => {
  const c = world(), g = guide(c, 100);
  return c.listHash('', 1).then((lh) => c.ingest(g, c.Store.playlist, null, lh).then(() => c.loadMatch('main')).then((m) => {
    assert.ok(m, 'nothing remembered');
    assert.strictEqual(m.print, c.matchPrint(c.Store.playlist, lh));
    assert.strictEqual(m.guide, 's1|100');
    assert.deepStrictEqual(m.matched, JSON.parse(JSON.stringify(c.matched)));
    assert.deepStrictEqual(m.events, ['e1']);
  }));
});
// A long list whose pass yields, and an edit made between two of its slices.
function editMidPass(edit) {
  const many = CHANS().concat(Array.from({ length: 5000 }, (_, i) => ({ k: 'z' + i, n: 'ZDF ' + i, g: 'x1' }))), c = world({ chans: many });
  // (the list hash first, as loadXml does; the edit lands inside the matching pass after it)
  return c.listHash('', 1).then((lh) => {
    let tick = 0, edited = false;
    c.Date = { now: () => ++tick };
    c.setTimeout = (fn, ms) => setTimeout(() => { if (!edited) { edited = true; edit(c); } fn(); }, ms);
    vm.runInContext('Date = this.Date; setTimeout = this.setTimeout', c);
    return c.ingest(guide(c, 100), c.Store.playlist, null, lh).then(() => assert.ok(edited, 'the pass never yielded')).then(() => ({ c, lh }));
  });
}
check('an unhide during a pass is not remembered as if it were in it, and is matched once the pass is through', () =>
  editMidPass((c) => { delete c.Store.edits.hiddenGroups.x9; }).then(({ c }) => c.loadMatch('main').then((m) => {
    assert.strictEqual(m, null, 'remembered a matching made before the unhide');
    assert.ok(c.shownTimer, 'no re-match asked for');
  })));
check('a rename during a pass is not remembered either', () =>
  editMidPass((c) => { c.Store.edits.renames.a3 = 'ZDF'; }).then(({ c }) => c.loadMatch('main').then((m) => assert.strictEqual(m, null))));
check('what is remembered is a copy, not the matching in use', () => {
  const c = world(), g = guide(c, 100);
  let later = null;
  c.Store.bigSet = (k, v) => new Promise((r) => setTimeout(() => { later = JSON.stringify(v); r(); }, 5));
  return c.listHash('', 1).then((lh) => c.ingest(g, c.Store.playlist, null, lh)).then(() => {
    c.matched.zz = 'picked.later';
    return new Promise((r) => setTimeout(r, 20));
  }).then(() => assert.ok(later && later.indexOf('picked.later') < 0, later));
});
check("another playlist's remembered matching is not used when the first playlist's guide changed", () => {
  const c = world(), o1 = { id: 'o1', nameMatch: true, epgDays: 1 };
  return c.listHash('o1', 1).then((lh) => c.ingest(guide(c, 100), c.Store.playlist, null, null)
    .then(() => c.ingest(guide(c, 100), o1, null, lh))
    .then(() => c.loadMatch('o1'))
    .then((hit) => {
      assert.ok(hit, 'nothing remembered for o1');
      c.names = 0;
      return c.ingest(guide(c, 200), c.Store.playlist, null, null).then(() => c.ingest(guide(c, 100), o1, hit, lh));
    }).then(() => assert.ok(c.names >= 1, 'o1 reused a matching made beside another guide')));
});
check('a recently watched channel changes nothing remembered, and is matched afresh on a remembered start', () => {
  const c = world();
  return firstStart(c, guide(c, 100)).then((print) => {
    c.Store.edits.recent = ['h1'];
    return printOf(c).then((p2) => {
      assert.strictEqual(p2, print);
      return c.loadMatch('main');
    });
  }).then((hit) => c.ingest(guide(c, 100), c.Store.playlist, hit).then(() => assert.strictEqual(c.matched.h1, 'cnn.us')));
});
check('a load a newer one replaced leaves the matching alone', () => {
  const c = world();
  c.matched = { keep: 'me' };
  return c.ingest(guide(c, 100), c.Store.playlist, null, null, 0).then((ok) => {
    assert.strictEqual(ok, false);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(c.matched)), { keep: 'me' });
  });
});
check('storage failing means no stored match, never an error', () => {
  return world({ broken: true }).loadMatch('main').then((hit) => assert.strictEqual(hit, null));
});
check('a stored match of another format is not used', () => {
  const c = world();
  c.store.set('epgmatch:main', JSON.stringify({ v: 'm0', print: 'x' }));
  return c.loadMatch('main').then((hit) => assert.strictEqual(hit, null));
});
check("another playlist's entry is its own", () => {
  const c = world();
  c.saveMatch('o1', { print: 'p-o1', guide: 'g', matched: { o1: 'cnn.us' }, events: [], asked: [] });
  return Promise.all([c.loadMatch('main'), c.loadMatch('o1')]).then(([m, o]) => { assert.strictEqual(m, null); assert.strictEqual(o.print, 'p-o1'); });
});

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all remembered-match checks passed');
});
