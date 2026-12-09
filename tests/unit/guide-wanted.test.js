/* What a guide load asks for (app/js/epg.js wantedSliced): every channel's guide id, hidden ones included, so a
   channel you unhide has its guide at once; names only for channels someone sees.  Worked out in slices, with
   each channel's name read once. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['wantedSliced', 'nameOf', 'eachSliced', 'nameKeysOf', 'passReset', 'hiddenTest', 'nameKeys', 'norm', 'unprefixed', 'tagCountry', 'regional', 'P'];
const found = body.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name));
const code = found.map((n) => src.slice(n.start, n.end)).join('\n') + '\nvar matchGen = 1, keyMemo = {}, nameMemo = {}, SLICE_MS = 30, SYNC_MAX = 3000;';

// The request as it was before slicing, for visible channels: what they ask must not change.
function oldWanted(ctx, pl, chans) {
  const mine = pl.id === 'main' ? '' : pl.id, days = +pl.epgDays || 1, ids = {}, nm = {};
  const keep = (map, k, c) => { const p = c.arch ? Math.min(days, +c.arch || days) : 0; if (!(k in map) || map[k] < p) map[k] = p; };
  chans.forEach((c) => {
    if ((c.p || '') !== mine) return;
    const m = ctx.Store.edits.epgMap[c.k];
    if (m) keep(ids, m, c);
    if (c.epg) keep(ids, c.epg, c);
    if (pl.nameMatch) {
      const n = ctx.Library.name(c), ks = ctx.nameKeys(n), kn = c.n !== n ? ctx.nameKeys(c.n) : [];
      ks.forEach((k) => keep(nm, k, c));
      kn.forEach((k) => { if (ks.indexOf(k) < 0) keep(nm, k, c); });
    }
  });
  delete nm[''];
  return { ids, names: nm };
}

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
const CHANS = [
  { k: 'a1', n: 'DE| ZDF HD', g: 'x1', epg: 'zdf.de', arch: 3 }, { k: 'a2', n: 'DE| ARTE', g: 'x1' },
  { k: 'a3', n: 'NDR Fernsehen HH', g: 'x1' }, { k: 'a4', n: 'PRIME: ZDFINFO', g: 'x2', epg: 'zdfinfo.de' },
  { k: 'h1', n: 'US| CNN', g: 'x9', epg: 'cnn.us' }, { k: 'h2', n: 'US| FOX NEWS', g: 'x9' },
  { k: 'h3', n: 'UK| BBC ONE', g: 'x8', epg: 'bbc1.uk' }, { k: 'h4', n: 'US| ESPN', g: 'x9' },
  { k: 'o1', n: 'NL| NPO 1', g: 'o:y1', p: 'o1', epg: 'npo1.nl' }, { k: 'o2', n: 'NL| RTL 4', g: 'o:y1', p: 'o1' },
];
// A fresh page per case: a counting Library.name with one rename, groups x8 and x9 hidden, one hand-picked id.
function world() {
  const c = { calls: 0, Date, setTimeout, Store: { playlist: { id: 'main' }, edits: { epgMap: { h2: 'foxnews.us' }, renames: { a2: 'Arte HD' }, hiddenGroups: { x9: 1, x8: 1 }, hiddenChannels: {}, custom: [] }, settings: {} } };
  c.Library = { data: { channels: CHANS }, homeOf: (ch) => ch.g, name: (ch) => { c.calls++; return c.Store.edits.renames[ch.k] || ch.n; } };
  vm.createContext(c);
  vm.runInContext(code, c);
  return c;
}
const PL = { id: 'main', nameMatch: true, epgDays: 2 };
const shown = CHANS.filter((c) => !c.p && !/^h/.test(c.k));

check('visible channels ask the same ids and names as before', () => {
  const c = world(), ref = oldWanted(c, PL, shown);
  return c.wantedSliced(PL, 1).then((w) => {
    shown.forEach((ch) => { if (ch.epg) assert.strictEqual(w.ids[ch.epg], ref.ids[ch.epg]); });
    assert.deepStrictEqual(Object.keys(w.names).sort(), Object.keys(ref.names).sort());
    Object.keys(ref.names).forEach((k) => assert.strictEqual(w.names[k], ref.names[k], k));
  });
});
check('hidden channels still ask their ids, not their names', () => {
  return world().wantedSliced(PL, 1).then((w) => {
    assert.ok('cnn.us' in w.ids && 'bbc1.uk' in w.ids && 'foxnews.us' in w.ids);
    assert.ok(!Object.keys(w.names).some((k) => /cnn|fox|bbc|espn/.test(k)), Object.keys(w.names).join());
  });
});
check("another playlist's channels are left to its own pass", () => {
  return world().wantedSliced(PL, 1).then((w) => {
    assert.ok(!('npo1.nl' in w.ids));
    assert.ok(!Object.keys(w.names).some((k) => /npo|rtl/.test(k)));
  });
});
check('Library.name is called once per visible channel', () => {
  const c = world();
  return c.wantedSliced(PL, 1).then(() => assert.strictEqual(c.calls, shown.length));
});
check('a newer generation gives null', () => {
  const c = world();
  c.matchGen = 2;
  return c.wantedSliced(PL, 1).then((w) => assert.strictEqual(w, null));
});

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all guide request checks passed');
});
