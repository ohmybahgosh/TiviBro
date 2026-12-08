/* Search's movies and shows on a TV short of memory (Vod.lean): the helper searches the lists not loaded yet
   (Vod.findRemote), and the lists already loaded (Shows opened once) are searched here.  Before, a loaded list
   was searched by neither, so shows vanished from Search after opening Shows.
     node tests/unit/search-vod-pool.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '../../app/js/search.js'), 'utf8') + '\nthis.Search = Search;';
const failed = [];
function check(name, fn) {
  try { fn(); console.log('PASS ' + name); } catch (e) { failed.push(name); console.log('FAIL ' + name + '  ' + e.message); }
}
// Search's vodPool, with these titles loaded in the app (Vod.allItems).
function poolWith(loaded, key) {
  const ctx = {
    console, Math, JSON, Object, Array, String, RegExp, Promise, Date, setTimeout, clearTimeout,
    U: { $: () => null }, Library: { data: { channels: [] } }, Store: { settings: {}, edits: {} },
    Epg: {}, Events: {}, Views: {}, UI: {}, VList: function () {},
    Vod: Object.assign({ allItems: () => loaded.slice() }, key ? { searchKey: () => key } : {}), addEventListener() {}
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return ctx.Search._test.vodPool;
}
const names = (xs) => JSON.stringify(xs.map((x) => x.kind + ':' + x.it.name).sort());
const show = () => ({ it: { id: 49422, name: 'Dutton Ranch (2026) (US)' }, kind: 'series' });
const film = () => ({ it: { id: 7, name: 'Dutton Ranch: The Movie' }, kind: 'movie' });

check('lean, shows loaded and the helper found a movie: both are searched', () => {
  const r = poolWith([show()])('dutton', true, false, { q: 'dutton', items: [film()] });
  assert.strictEqual(names(r), names([film(), show()]));
});
check('lean, the helper not back yet: the loaded show at once, not older words\' matches', () => {
  const r = poolWith([show()])('dutton', true, false, { q: 'dutto', items: [film()] });
  assert.strictEqual(names(r), names([show()]));
});
check('lean, a list that loaded while the helper searched it: each title once', () => {
  const r = poolWith([show()])('dutton', true, false, { q: 'dutton', items: [show()] });
  assert.strictEqual(r.length, 1, names(r));
});
check('not lean: the loaded lists, as before', () => {
  const r = poolWith([show(), film()])('dutton', false, false, { q: null, items: [] });
  assert.strictEqual(names(r), names([film(), show()]));
});
check('matches for the same words but older lists (a list let go, another playlist): not reused', () => {
  const r = poolWith([show()], 'k2')('dutton', true, false, { q: 'dutton', key: 'k1', items: [film()] });
  assert.strictEqual(names(r), names([show()]));
});
check('big portal: the categories opened plus the portal\'s new matches, once each', () => {
  const other = { it: { id: 8, name: 'Dutton Ranch Specials' }, kind: 'series' };
  const r = poolWith([show(), film()])('dutton', false, true, { q: 'dutton', items: [show(), other] });
  assert.strictEqual(names(r), names([film(), show(), other]));
});

console.log(failed.length ? failed.length + ' failures' : 'all search pool tests passed');
process.exit(failed.length ? 1 : 0);
