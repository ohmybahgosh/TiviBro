/* A big portal's categories kept on a 1 GB TV (app/js/vod.js, discussion #248: "after update again old scanning lost").
   Each category read is kept in a record of its own and written only when it changed; the main record holds the
   index.  Up to diskMax titles stay, the category opened longest ago going first; a save the TV refuses halves that,
   and one refused at the smallest size stops saving.  Saves wait for the remote to rest.  An older copy (one record
   with every category in it) is taken in and written the new way.  A category kept on the TV opens from there, with no
   read of the portal.  And what reading a category costs stays small with 60,000 titles.
     node tests/unit/vod-keep-size.test.js */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');

const saves = [], logs = [], kv = {}, asked = [];
let answer = true, now = 1e12;
// Timers run when the test says (run()), on a clock the test moves.
let timers = [];
const run = (ms) => { now += ms; const due = timers.filter((t) => t.at <= now); timers = timers.filter((t) => t.at > now); due.forEach((t) => t.f()); };
const ctx = { console, I18n: { t: (s) => s },
  Store: { settings: {},
    bigSet: (k, v) => { saves.push({ k, v }); if (v === null) { delete kv[k]; return Promise.resolve(true); } if (answer === false && /:c:/.test(k)) return Promise.resolve(false); kv[k] = JSON.parse(JSON.stringify(v)); return Promise.resolve(true); },
    bigGet: (k) => Promise.resolve(kv[k] === undefined ? null : JSON.parse(JSON.stringify(kv[k]))) },
  Source: { sig: () => 'sig', api: (p, a, q) => a + q },
  Log: { warn: (a, m) => logs.push(m), info: () => {} },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  U: { debounce: (f) => { f.cancel = () => {}; return f; }, el: () => ({}), getJSON: (u) => { asked.push(u); return Promise.resolve([{ stream_id: 777, name: 'From the portal', category_id: 'c5' }]); } },
  VodView: { known: () => false, langName: (c) => c, tag: () => '', ADULT: /adult/i },
  UI: { lastKeyTime: 0 }, Net: {},
  Player: { memSafe: '1 GB' }, window: { Player: { memSafe: '1 GB' } }, document: { getElementById: () => null, querySelector: () => null },
  Date: { now: () => now },
  setTimeout: (f, ms) => { const t = { f, at: now + (ms || 0) }; timers.push(t); return t; }, clearTimeout: (t) => { timers = timers.filter((x) => x !== t); }, Promise };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/vod.js'), 'utf8') + '\n;this.Vod = Vod;', ctx);
const { saveBrowse, keptBrowse, loadKept, browseCat, trimKept, catKey, touch, newest, addItems, placeOf } = ctx.Vod._test;

const titles = (n, from) => Array.from({ length: n }, (_, i) => ({ id: from + i }));
const P = { id: 'pmx72bmar', type: 'stalker' }, MAIN = 'vodbrowse:pmx72bmar:movie';
// Twelve categories of 2000 read this session, oldest first: 24,000 titles held, none saved yet.
function portal() {
  const d = { browse: true, p: P, at: 1, cats: [], items: [], recent: [], total: 196850, adultCat: {}, catItems: {}, catOrder: [], catNext: {}, catAll: {}, disk: {}, diskOrder: [], dirty: {} };
  for (let c = 1; c <= 12; c++) { d.catItems['c' + c] = titles(2000, c * 10000); d.catOrder.push('c' + c); d.dirty['c' + c] = 1; }
  return d;
}
const tick = async () => { for (let i = 0; i < 40; i++) await new Promise((f) => setImmediate(f)); };
const save = async (d) => { saveBrowse('movie', d); run(3000); await tick(); };
const catSaves = () => saves.filter((x) => /:c:/.test(x.k) && x.v);

(async () => {
  // Every category read is kept, each in its own record; the main record is the index, with no titles of categories.
  let d = portal();
  await save(d);
  assert.strictEqual(catSaves().length, 12, 'twelve categories, twelve records');
  assert.strictEqual(Object.keys(d.disk).length, 12, 'all twelve kept: 24,000 titles is well under what a 1 GB TV keeps');
  const main = kv[MAIN];
  assert.ok(main && main.v === 2 && !main.catItems && main.diskOrder.length === 12, 'the main record is the index only');
  assert.strictEqual(kv[catKey('movie', P, 'c3')].items.length, 2000);

  // Only what changed is written again.
  saves.length = 0;
  d.catItems.c3 = d.catItems.c3.concat(titles(500, 900000)); d.dirty.c3 = 1;
  await save(d);
  assert.deepStrictEqual(catSaves().map((x) => x.k), [catKey('movie', P, 'c3')], 'one category changed, one written');
  assert.strictEqual(d.disk.c3, 2500);

  // Buttons being pressed: the save waits until the remote has rested, a minute at most.
  saves.length = 0;
  ctx.UI.lastKeyTime = now + 2000;                             // a press just before the 3 s are up
  saveBrowse('movie', d); run(3000); await tick();
  assert.strictEqual(saves.length, 0, 'no save while buttons are being pressed');
  run(1500); await tick();
  assert.strictEqual(saves.length, 1, 'it comes once the remote has rested 2.5 s');
  saveBrowse('movie', d);
  for (let t = 0; t < 70; t++) { ctx.UI.lastKeyTime = now; run(1500); }
  await tick();
  assert.strictEqual(saves.length, 2, 'pressing without a break still saves within a minute');
  ctx.UI.lastKeyTime = 0;

  // Opening a category moves it to the end: the one opened longest ago is the first to go past diskMax.
  assert.ok(touch(d, 'c1') && d.diskOrder[d.diskOrder.length - 1] === 'c1', 'c1 opened again, last now');
  assert.ok(!touch(d, 'c1'), 'already last: nothing to save');
  d.diskMax = 10000;
  const n = trimKept('movie', d);
  assert.strictEqual(n, 10000);
  assert.strictEqual(d.diskOrder.join(), 'c9,c10,c11,c12,c1', 'the five opened last stay, oldest first');
  assert.ok(!kv[catKey('movie', P, 'c2')] && kv[catKey('movie', P, 'c1')], 'the others\' records are let go, the one just opened stays');
  const big = { p: P, disk: { a: 5000, b: 30000 }, diskOrder: ['a', 'b'], diskMax: 1000 };
  trimKept('movie', big);
  assert.strictEqual(big.diskOrder.join(), 'b', 'the last one opened stays even when it alone is bigger');

  // The TV refuses: what's kept is halved, and said once.
  d = portal(); d.p = Object.assign({}, P, { id: 'second' }); answer = false;
  await save(d);
  assert.ok(/refused to keep more of its movies; keeping at most 50000/.test(logs[logs.length - 1]), logs[logs.length - 1]);
  // Refused down to the smallest size: no more saves until TiviBro starts again.
  d = portal(); d.p = Object.assign({}, P, { id: 'third' }); d.diskMax = 8000;
  await save(d);
  assert.ok(d.noKeep, 'stops trying at the smallest size');
  const was = saves.length;
  await save(d);
  assert.strictEqual(saves.length, was, 'and does not try again on the next category');
  assert.ok(/not trying again until TiviBro starts again/.test(logs[logs.length - 1]));
  answer = true;

  // A copy from before (one record, catItems in it): taken in, and written the new way at the next save.
  const old = { v: 1, sig: 'sig', at: now - 3600e3, cats: [{ id: 'x1', name: 'X' }], recent: titles(5, 1), total: 9, adultCat: {}, catItems: { x1: titles(18000, 100000), x2: titles(3000, 200000) }, catOrder: ['x2', 'x1'], catNext: { x1: 18000 }, catAll: { x1: 17997 }, catsV: 2 };
  const P2 = { id: 'oldcopy', type: 'stalker', plRefresh: 24 };
  d = keptBrowse('movie', P2, old);
  assert.ok(d && d.catItems.x1.length === 18000 && d.catItems.x2.length === 3000 && d.dirty.x1 && d.dirty.x2, 'its categories are in memory, to be written');
  await save(d);
  const kept2 = kv['vodbrowse:oldcopy:movie'];
  assert.ok(kept2.v === 2 && !kept2.catItems && kept2.disk.x1 === 18000 && kept2.disk.x2 === 3000, 'written as an index and two records');
  assert.strictEqual(kept2.catNext.x1, 18000, 'where the big folder had got to stays');

  // The next start: the index at once, the categories back from the TV a moment later, opened last first.
  d = keptBrowse('movie', P2, kept2);
  assert.ok(d && !Object.keys(d.catItems).length && d.items.length === 5, 'only the newest titles at once');
  assert.strictEqual(d.diskOrder.join(), 'x2,x1');
  loadKept('movie', d);
  run(5000); await tick(); run(0); await tick(); run(0); await tick();
  assert.ok(Array.isArray(d.catItems.x1) && d.catItems.x1.length === 18000, 'the folder of 18,000 is back, not scanned again');
  assert.ok(d.catItems.x2 === undefined, 'past 12,000 titles in memory the rest wait until opened');
  // Opened: from the TV, not the portal.
  asked.length = 0;
  browseCat(d, 'movie', 'x2'); await tick();
  assert.strictEqual(asked.length, 0, 'no read of the portal');
  assert.strictEqual(d.catItems.x2.length, 3000);
  assert.strictEqual(d.diskOrder[d.diskOrder.length - 1], 'x2', 'and it is the last opened now');
  // A category whose record is gone: from the portal after all.
  d.disk.c5 = 2000; d.diskOrder.push('c5');
  browseCat(d, 'movie', 'c5'); await tick();
  assert.ok(asked.some((u) => /category_id=c5/.test(u)) && d.catItems.c5.length === 1 && d.dirty.c5, 'read from the portal, to be kept again');

  /* A collection read to its end, its titles saying which folders they're in (it.cg): a folder comes from it with
     no read of the portal, whole (discussion #248: each folder of a collection of 16,714 was scanned again). */
  asked.length = 0;
  d.catItems.col = Array.from({ length: 3000 }, (_, i) => ({ id: 800000 + i, cg: i % 3 === 0 ? '7,9' : '8' }));
  d.catNext.col = 0;
  browseCat(d, 'movie', 'col~9'); await tick();
  assert.strictEqual(asked.length, 0, 'a folder of a whole collection: no read of the portal');
  assert.strictEqual(d.catItems['col~9'].length, 1000, 'its titles from the collection');
  assert.ok(d.catNext['col~9'] === 0 && d.catAll['col~9'] === 1000 && d.dirty['col~9'], 'whole: nothing more to read, and kept');
  d.catNext.half = 4000; d.catItems.half = d.catItems.col.slice();
  browseCat(d, 'movie', 'half~8'); await tick();
  assert.ok(asked.some((u) => /category_id=half~8/.test(u)), 'a collection read only in part: the folder is read from the portal');

  // Ids the helper's keys can't hold as they are.
  [catKey('movie', P, 'a b/c'), catKey('series', P, 'x'.repeat(200)), catKey('movie', P, '1~2')].forEach((k) => assert.ok(/^[A-Za-z0-9:_-]{1,80}$/.test(k), k));
  assert.notStrictEqual(catKey('movie', P, 'a b'), catKey('movie', P, 'a_b'), 'two ids made plain the same way stay two records');
  // A copy of another login is not used.
  assert.strictEqual(keptBrowse('movie', P2, Object.assign({}, kept2, { sig: 'other' })), null);

  // The newest titles in one pass: the same as sorting them all (ties in list order, adult and undated left out).
  const many = Array.from({ length: 60000 }, (_, i) => ({ id: i, added: i % 5 === 0 ? 0 : (i * 7919) % 5000, adult: i % 97 === 0 ? 1 : 0 }));
  const bySort = many.filter((it) => !it.adult && it.added > 0).sort((a, b) => b.added - a.added).slice(0, 100);
  assert.strictEqual(JSON.stringify(newest(many, 100).map((x) => x.id)), JSON.stringify(bySort.map((x) => x.id)), 'the newest 100 match a full sort, ties included');
  assert.strictEqual(newest([{ id: 1, added: 5 }], 100).length, 1, 'fewer than 100: all of them');

  // Titles added once each, and the map of places grown with them.
  const b = { items: [] };
  addItems(b, titles(3, 0)); addItems(b, titles(3, 2));
  assert.strictEqual(b.items.map((x) => x.id).join(), '0,1,2,3,4', 'a title already there is not added again');
  const m1 = placeOf(b);
  addItems(b, titles(2, 10));
  const m2 = placeOf(b);
  assert.ok(m1 === m2 && Object.keys(m2).length === 7, 'the places grow with titles added at the end');
  b.items = b.items.slice(1);
  assert.ok(placeOf(b) !== m2 && Object.keys(placeOf(b)).length === 6, 'a list changed some other way is mapped again');
  b.items.push({ id: 99 }); b.items.splice(0, 1);
  addItems(b, [{ id: 99 }, { id: 100 }]);
  assert.strictEqual(b.items.filter((x) => x.id === 99).length, 1, 'the seen ids follow a list changed some other way');
  console.log('all big portal checks passed');
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
