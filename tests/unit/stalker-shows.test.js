/* A portal's shows module holding movies too (discussion #248): when it marks some titles is_series 1 and others 0,
   the 0 ones are left out of Shows; a portal that marks none or all keeps every title.  What a read held is logged. */
'use strict';
const assert = require('assert');
const S = require('../../service/stalker.js');
const logs = [];
const log = (x) => logs.push(x);
const t = (id, s) => ({ id, name: 'T' + id, is_series: s });

let r = S._onlyShows([t(1, '1'), t(2, '0'), t(3, 1), t(4, 0)], '21', log);
assert.deepStrictEqual(r.map((x) => x.id), [1, 3], 'mixed marks: the movies are left out');
assert.strictEqual(logs.length, 1, 'logged once');
assert.deepStrictEqual(JSON.parse(logs[0].mainInfo), { cat: '21', titles: 4, marked: 2, movies: 2, left: 2 });
r = S._onlyShows([t(1, '1')], '21', log);
assert.strictEqual(logs.length, 1, '...once per category');
r = S._onlyShows([t(1, '0'), t(2, 0)], '22', log);
assert.strictEqual(r.length, 2, 'none marked as shows: every title stays');
r = S._onlyShows([{ id: 1 }, { id: 2 }], '23', log);
assert.strictEqual(r.length, 2, 'no marks at all: every title stays');
r = S._onlyShows([t(1, '1'), { id: 2 }], '24', log);
assert.strictEqual(r.length, 2, 'a title with no mark beside marked shows stays');
console.log('stalker-shows: all passed');
