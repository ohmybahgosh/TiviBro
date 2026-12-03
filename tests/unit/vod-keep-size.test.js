/* A big portal's categories kept on the TV (app/js/vod.js saveBrowse, discussion #248): only the categories read last,
   within what a 1 GB TV can save; a save the TV refuses halves the next one, and one refused at the smallest size
   stops saving instead of trying again on every category opened.
     node tests/unit/vod-keep-size.test.js */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');

const saves = [], logs = [];
let answer = true;
const ctx = { console, I18n: { t: (s) => s }, Store: { settings: {}, bigSet: (k, v) => { saves.push({ k, v }); return Promise.resolve(answer); } },
  Source: { sig: () => 'sig' }, Log: { warn: (a, m) => logs.push(m), info: () => {} },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  U: { debounce: (f) => { f.cancel = () => {}; return f; }, el: () => ({}) },
  VodView: { known: () => false, langName: (c) => c, tag: () => '' },
  Player: { memSafe: '1 GB' }, window: { Player: { memSafe: '1 GB' } }, document: { getElementById: () => null },
  setTimeout: (f) => { f(); return 0; }, clearTimeout: () => {}, Promise };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/vod.js'), 'utf8') + '\n;this.Vod = Vod;', ctx);
const { saveBrowse, keptCats } = ctx.Vod._test;

const titles = (n, from) => Array.from({ length: n }, (_, i) => ({ id: from + i }));
// Twelve categories of 2000 read, oldest first: 24,000 titles held while browsing.
function portal() {
  const d = { browse: true, p: { id: 'pmx72bmar' }, at: 1, cats: [], recent: [], total: 196850, adultCat: {}, catItems: {}, catOrder: [] };
  for (let c = 1; c <= 12; c++) { d.catItems['c' + c] = titles(2000, c * 10000); d.catOrder.push('c' + c); }
  d.catItems.reading = null;                                  // one being read is never kept
  return d;
}
const tick = () => new Promise((f) => setImmediate(f));

(async () => {
  let d = portal();
  const k = keptCats(d, 12000);
  assert.strictEqual(k.catOrder.join(), 'c7,c8,c9,c10,c11,c12', 'the six categories read last fit in 12,000 titles, oldest first');
  assert.strictEqual(k.titles, 12000);
  assert.ok(!('reading' in k.catItems), 'a category still being read is left out');
  assert.strictEqual(keptCats({ catOrder: ['big'], catItems: { big: titles(5000, 0) } }, 1000).catOrder.join(), 'big', 'the newest category is kept even when it alone is bigger');

  saveBrowse('movie', d); await tick();
  assert.strictEqual(saves.length, 1);
  assert.strictEqual(saves[0].k, 'vodbrowse:pmx72bmar:movie');
  assert.strictEqual(saves[0].v.catOrder.length, 6, 'on a 1 GB TV the saved copy holds 12,000 titles, not all 24,000');
  assert.strictEqual(d.catOrder.length, 12, 'what is held while browsing is untouched');

  // The TV refuses: the next save keeps half, and says so once.
  answer = false;
  saveBrowse('movie', d); await tick();
  assert.strictEqual(d.keepMax, 6000, 'a refused save halves what is kept');
  assert.ok(/too many to keep on the TV; keeping at most 6000/.test(logs[0]), logs[0]);
  saveBrowse('movie', d); await tick();
  assert.strictEqual(saves[2].v.catOrder.length, 3, 'the next save keeps 6,000 titles');

  // Refused down to the smallest size: no more saves until TiviBro starts again.
  d = portal(); d.keepMax = 1000; d.catItems.c12 = titles(800, 0);
  saveBrowse('movie', d); await tick();
  assert.ok(d.noKeep, 'stops trying at the smallest size');
  const n = saves.length;
  saveBrowse('movie', d); await tick();
  assert.strictEqual(saves.length, n, 'and does not try again on the next category');
  assert.ok(/not trying again until TiviBro starts again/.test(logs[logs.length - 1]));
  console.log('all kept-copy size checks passed');
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
