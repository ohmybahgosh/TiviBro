/* A show's pictures without TMDB (app/js/vod.js, #259).  Its poster wherever the provider puts it (seriesArt): most
   send cover; some leave it empty and send cover_big, stream_icon or only a backdrop.  And the big picture behind the
   selected show on the Shows home (detailsOf): TMDB's backdrop, else the provider's, else the poster, never black.
     node tests/unit/series-art.test.js */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');

const ctx = { console, I18n: { t: (s) => s }, Store: { settings: {} },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  VodView: { known: () => false, langName: (c) => c, tag: () => '' },
  U: { debounce: (f) => { f.cancel = () => {}; return f; }, el: () => ({}) }, window: {}, document: { getElementById: () => null } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/vod.js'), 'utf8') + '\n;this.Vod = Vod;', ctx);
const { seriesArt, seriesRow, detailsOf } = ctx.Vod._test;
const withKind = ctx.Vod.withKind;

assert.strictEqual(seriesArt({ cover: 'http://a/c.jpg', cover_big: 'http://a/b.jpg' }), 'http://a/c.jpg', 'cover first, as before');
assert.strictEqual(seriesArt({ cover: '', cover_big: 'http://a/b.jpg' }), 'http://a/b.jpg', 'an empty cover: cover_big');
assert.strictEqual(seriesArt({ cover: null, stream_icon: 'http://a/i.jpg' }), 'http://a/i.jpg', 'no cover: stream_icon');
assert.strictEqual(seriesArt({ backdrop_path: ['http://a/bd1.jpg', 'http://a/bd2.jpg'] }), 'http://a/bd1.jpg', 'only backdrops: the first');
assert.strictEqual(seriesArt({ backdrop_path: 'http://a/bd.jpg' }), 'http://a/bd.jpg', 'a single backdrop link');
assert.strictEqual(seriesArt({ cover: '  ' , cover_big: '' }), '', 'nothing usable: no poster');
assert.strictEqual(seriesArt({}), '', 'no picture at all');

// The home's picture for a show, with no TMDB (Series is not loaded here): the provider's backdrop, else the poster.
const row = (cover, bd) => seriesRow(['1', 'Show', cover, '', '', '2020', '5', 0, '', bd]);
const bdOf = (it) => withKind('series', () => detailsOf(it, null)).backdrop;
assert.strictEqual(bdOf(row('http://a/c.jpg', 'http://a/bd.jpg')), 'http://a/bd.jpg', 'the provider\'s backdrop first');
assert.strictEqual(bdOf(row('http://a/c.jpg', '')), 'http://a/c.jpg', 'no backdrop: the poster, not black');
assert.strictEqual(bdOf(row('', '')), '', 'no pictures at all: nothing');
assert.strictEqual(row('c', '').bd, '', 'a show without a backdrop keeps nothing extra');
console.log('all show picture checks passed');
