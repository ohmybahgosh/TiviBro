/* A big portal's categories on a 1 GB TV (app/js/vod.js, discussion #248).  The copy kept on the TV: only the
   categories read last, within what the TV can save; a save the TV refuses halves the next one, and one refused at
   the smallest size stops saving.  It waits for the remote to rest, so pressing through categories isn't held up
   while it's made.  And what reading a category costs stays small with 60,000 titles: the newest 100 in one pass,
   titles and their places added to, not made again.
     node tests/unit/vod-keep-size.test.js */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');

const saves = [], logs = [];
let answer = true, now = 1e12;
// Timers run when the test says (run()), on a clock the test moves.
let timers = [];
const run = (ms) => { now += ms; const due = timers.filter((t) => t.at <= now); timers = timers.filter((t) => t.at > now); due.forEach((t) => t.f()); };
const ctx = { console, I18n: { t: (s) => s }, Store: { settings: {}, bigSet: (k, v) => { saves.push({ k, v }); return Promise.resolve(answer); } },
  Source: { sig: () => 'sig' }, Log: { warn: (a, m) => logs.push(m), info: () => {} },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  U: { debounce: (f) => { f.cancel = () => {}; return f; }, el: () => ({}) },
  VodView: { known: () => false, langName: (c) => c, tag: () => '' },
  UI: { lastKeyTime: 0 },
  Player: { memSafe: '1 GB' }, window: { Player: { memSafe: '1 GB' } }, document: { getElementById: () => null },
  Date: { now: () => now },
  setTimeout: (f, ms) => { const t = { f, at: now + (ms || 0) }; timers.push(t); return t; }, clearTimeout: (t) => { timers = timers.filter((x) => x !== t); }, Promise };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/vod.js'), 'utf8') + '\n;this.Vod = Vod;', ctx);
const { saveBrowse, keptCats, newest, addItems, placeOf } = ctx.Vod._test;

const titles = (n, from) => Array.from({ length: n }, (_, i) => ({ id: from + i }));
// Twelve categories of 2000 read, oldest first: 24,000 titles held while browsing.
function portal() {
  const d = { browse: true, p: { id: 'pmx72bmar' }, at: 1, cats: [], recent: [], total: 196850, adultCat: {}, catItems: {}, catOrder: [] };
  for (let c = 1; c <= 12; c++) { d.catItems['c' + c] = titles(2000, c * 10000); d.catOrder.push('c' + c); }
  d.catItems.reading = null;                                  // one being read is never kept
  return d;
}
const tick = () => new Promise((f) => setImmediate(f));
const save = async (d) => { saveBrowse('movie', d); run(3000); await tick(); };

(async () => {
  let d = portal();
  const k = keptCats(d, 12000);
  assert.strictEqual(k.catOrder.join(), 'c7,c8,c9,c10,c11,c12', 'the six categories read last fit in 12,000 titles, oldest first');
  assert.strictEqual(k.titles, 12000);
  assert.ok(!('reading' in k.catItems), 'a category still being read is left out');
  assert.strictEqual(keptCats({ catOrder: ['big'], catItems: { big: titles(5000, 0) } }, 1000).catOrder.join(), 'big', 'the newest category is kept even when it alone is bigger');

  await save(d);
  assert.strictEqual(saves.length, 1);
  assert.strictEqual(saves[0].k, 'vodbrowse:pmx72bmar:movie');
  assert.strictEqual(saves[0].v.catOrder.length, 6, 'on a 1 GB TV the saved copy holds 12,000 titles, not all 24,000');
  assert.strictEqual(d.catOrder.length, 12, 'what is held while browsing is untouched');

  // Buttons being pressed: the save waits until the remote has rested, a minute at most.
  ctx.UI.lastKeyTime = now + 2000;                             // a press just before the 3 s are up
  saveBrowse('movie', d); run(3000); await tick();
  assert.strictEqual(saves.length, 1, 'no save while buttons are being pressed');
  run(1500); await tick();
  assert.strictEqual(saves.length, 2, 'it comes once the remote has rested 2.5 s');
  saveBrowse('movie', d);
  for (let t = 0; t < 70; t++) { ctx.UI.lastKeyTime = now; run(1500); }
  await tick();
  assert.strictEqual(saves.length, 3, 'pressing without a break still saves within a minute');
  ctx.UI.lastKeyTime = 0;

  // The TV refuses: the next save keeps half, and says so once.
  answer = false;
  await save(d);
  assert.strictEqual(d.keepMax, 6000, 'a refused save halves what is kept');
  assert.ok(/too many to keep on the TV; keeping at most 6000/.test(logs[0]), logs[0]);
  await save(d);
  assert.strictEqual(saves[saves.length - 1].v.catOrder.length, 3, 'the next save keeps 6,000 titles');

  // Refused down to the smallest size: no more saves until TiviBro starts again.
  d = portal(); d.keepMax = 1000; d.catItems.c12 = titles(800, 0);
  await save(d);
  assert.ok(d.noKeep, 'stops trying at the smallest size');
  const n = saves.length;
  await save(d);
  assert.strictEqual(saves.length, n, 'and does not try again on the next category');
  assert.ok(/not trying again until TiviBro starts again/.test(logs[logs.length - 1]));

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
