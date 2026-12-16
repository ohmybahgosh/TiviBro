/* Search results as rows of cards (searchrows.js, discussion #438): the rows made from Search's list of results,
   and moving around them.
     node tests/unit/search-rows.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '../../app/js/searchrows.js'), 'utf8') + '\nthis.SearchRows = SearchRows;';
const ctx = { console, Math, JSON, Object, Array, String, RegExp };
vm.createContext(ctx);
vm.runInContext(SRC, ctx);
const SR = ctx.SearchRows;
const failed = [];
function check(name, fn) {
  try { fn(); console.log('PASS ' + name); } catch (e) { failed.push(name); console.log('FAIL ' + name + '  ' + e.message); }
}
const ch = (n) => ({ c: { k: 'c' + n } }), mv = (n) => ({ v: { name: 'M' + n }, vkind: 'movie' });

check('a row for each part, its heading and count kept, movies as posters', () => {
  const rows = SR._rowsOf([{ head: 'Channels', count: '2' }, ch(1), ch(2), { head: 'Movies', count: '1' }, mv(1)]);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].title, 'Channels'); assert.strictEqual(rows[0].kind, 'wide'); assert.strictEqual(rows[0].items.length, 2);
  assert.strictEqual(rows[1].kind, 'poster'); assert.strictEqual(rows[1].count, '1');
  assert.strictEqual(rows.grid, false);
});
check('a part is cut at 40 cards when there are several', () => {
  const many = [{ head: 'Channels', count: '50' }].concat(Array.from({ length: 50 }, (x, i) => ch(i))).concat([{ head: 'Movies' }, mv(1)]);
  assert.strictEqual(SR._rowsOf(many)[0].items.length, 40);
});
check('one part (a filter on): a grid, six posters to a row, the name on the first row only', () => {
  const rows = SR._rowsOf(Array.from({ length: 15 }, (x, i) => mv(i)), 'Movies');
  assert.deepStrictEqual(Array.from(rows, (r) => r.items.length), [6, 6, 3]);
  assert.strictEqual(rows[1].more, true);
  assert.strictEqual(rows[0].count, '15');
  assert.strictEqual(rows[0].title, 'Movies'); assert.strictEqual(rows[1].title, '');
  assert.strictEqual(rows.grid, true);
});
check('past searches and empty parts make no rows', () => {
  assert.strictEqual(SR._rowsOf([{ hist: 'cnn' }, { head: 'On now' }]).length, 0);
});

// Moving around: a stand-in element that keeps what make() writes.
function fakeEl() {
  const tile = () => ({ classList: { add() {}, remove() {} }, querySelector: () => null });
  const shelf = (n) => ({ classList: { toggle() {} }, lastChild: { style: {}, children: Array.from({ length: n }, tile) } });
  const el = { set innerHTML(h) { const shelves = h.split('class="media-shelf"').slice(1).map((s) => shelf((s.match(/srow-tile/g) || []).length)); el.firstChild = { style: {}, children: shelves, querySelector: () => null }; } };
  return el;
}
check('◀ ▶ along a row, ▼ down a row, ▲ on the top row is not theirs', () => {
  const items = [{ head: 'Channels' }, ch(1), ch(2), ch(3), { head: 'Movies' }, mv(1)];
  const r = SR.make(fakeEl(), items, { describe: (it) => ({ title: 'x', sub: '' }) });
  assert.strictEqual(r.current(), items[1]);
  assert.ok(r.move('right')); assert.strictEqual(r.current(), items[2]);
  assert.ok(r.move('down')); assert.strictEqual(r.current(), items[5]);
  assert.ok(!r.move('right'));
  assert.ok(r.move('up')); assert.strictEqual(r.current(), items[2], 'back on the card it was on');
  assert.ok(!r.move('up'));
});
check('a grid keeps the column going down, as far as the row goes', () => {
  const items = Array.from({ length: 8 }, (x, i) => mv(i));
  const r = SR.make(fakeEl(), items, { describe: () => ({ title: 'x', sub: '' }), title: 'Movies' });
  for (let i = 0; i < 4; i++) r.move('right');
  r.move('down'); assert.strictEqual(r.current(), items[7], 'the last of the short row');
  r.move('up'); assert.strictEqual(r.current(), items[1]);
});
check('keep: the focus starts on the item kept from before', () => {
  const items = [{ head: 'Channels' }, ch(1), ch(2), { head: 'Movies' }, mv(1), mv(2)];
  const r = SR.make(fakeEl(), items, { describe: () => ({ title: 'x', sub: '' }), keep: items[5] });
  assert.strictEqual(r.current(), items[5]);
});

if (failed.length) { console.log('\n' + failed.length + ' failed'); process.exit(1); }
console.log('\nsearch rows: all passed');
