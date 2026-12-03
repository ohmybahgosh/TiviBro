/* A Stalker portal's collections with folders in them (app/js/vod.js bySub, discussion #248: "English collection" with
   Horror, Comedy... inside): the list shows each collection once, as a row that opens it; inside, a row back, the
   collection's own titles, then its folders by their short names.  A list with no folders stays as it was.
     node tests/unit/vod-sub-folders.test.js */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');

const ls = {};
const title = { textContent: 'Categories' };
const ctx = { console, I18n: { t: (s) => s }, Store: { settings: {} },
  localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
  VodView: { known: () => false, langName: (c) => c, tag: () => '' },
  U: { debounce: (f) => { f.cancel = () => {}; return f; }, el: () => ({}) }, window: {},
  document: { getElementById: (id) => (id === 'vodCats' ? { parentNode: { querySelector: () => title } } : null) } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/vod.js'), 'utf8') + '\n;this.Vod = Vod;', ctx);
const { bySub, shortName } = ctx.Vod._test;
const ids = (l) => JSON.stringify(l.map((c) => String(c.id)));

// As service/stalker.js lists them: a collection, then its folders "id~sub" named "Collection / Folder".
const cats = [{ id: '1', name: 'Hindi movies' }, { id: '158', name: 'English collection' },
  { id: '158~4496', name: 'English collection / Horror' }, { id: '158~4508', name: 'English collection / Comedy' },
  { id: '79', name: 'Kids' }, { id: '79~10', name: 'Kids / Cartoons' }];
const labels = {}; cats.forEach((c) => { labels[c.id] = c.name; });

// Every collection once: the rows that open them, with how many folders each has; the others as they are.
let rows = bySub(cats, labels);
assert.strictEqual(ids(rows), '["1","@sub:158","@sub:79"]', 'each collection once, its folders inside it: ' + ids(rows));
assert.ok(rows[1].subOf === '158' && rows[1].count === 2 && rows[1].name === 'English collection', 'the row opens the collection and counts its folders');

// Opened (each kind keeps its own, as language folders do): a row back, the collection's own titles, its folders.
ls['tivibro.vodSub.movie'] = '158'; ls['tivibro.vodSub.series'] = '158';
rows = bySub(cats, labels);
assert.strictEqual(ids(rows), '["@subup","158","158~4496","158~4508"]', 'inside: back, the collection itself, its folders: ' + ids(rows));
assert.ok(rows[0].subUp, 'the first row goes back');
assert.strictEqual(title.textContent, 'English collection', 'the column heading names the open collection');
assert.strictEqual(shortName('English collection / Horror'), 'Horror', 'a folder by its short name inside its collection');
assert.strictEqual(shortName('Kids'), 'Kids', 'a name without a collection stays as it is');

// A collection that's gone (the portal changed): every category again.
ls['tivibro.vodSub.movie'] = 'gone'; ls['tivibro.vodSub.series'] = 'gone';
assert.strictEqual(ids(bySub(cats, labels)), '["1","@sub:158","@sub:79"]', 'a collection no longer there shows them all');

// No folders at all: the list untouched.
const plain = [{ id: '1', name: 'A' }, { id: '2', name: 'B' }];
assert.strictEqual(bySub(plain, {}), plain, 'a portal without folders keeps its list');
console.log('all collection folder checks passed');
