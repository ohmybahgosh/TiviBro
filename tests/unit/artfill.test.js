/* TheTVDB posters for titles with no picture (app/js/artfill.js, discussion #248, issue #259): a screenful in one
   ask, each answer (a miss too) kept on the TV, at most so many titles a day, nothing asked with TMDB only chosen,
   and a relay that's down paused rather than asked on every tile.
     node tests/unit/artfill.test.js */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');

const ls = {}, asks = [];
let tvdb = true, answer = null, timers = [];
const ART = 'https://artworks.thetvdb.com/banners/p/';
const ctx = { console, JSON, Date, Object, Array,
  localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
  setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout: () => {},
  Media: { tvdbOn: () => tvdb }, I18n: { lang: () => 'de' }, Log: { warn: () => {} },
  Series: { clean: (t) => ({ t: String(t).replace(/^EN - /, '').replace(/\s*\((\d{4})\)/, ''), y: (/\((\d{4})\)/.exec(t) || [])[1] || '' }) },
  U: { getJSON: (url) => { asks.push(decodeURIComponent(url)); return answer ? Promise.resolve(answer(url)) : Promise.reject(new Error('502')); } } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/artfill.js'), 'utf8') + '\n;this.ArtFill = ArtFill;', ctx);
const A = ctx.ArtFill;
const tick = () => new Promise((f) => setImmediate(f));
const run = async () => { while (timers.length) { const t = timers.splice(0); t.forEach((f) => f()); await tick(); await tick(); } };
const titles = (n, from) => Array.from({ length: n }, (_, i) => ({ id: from + i, name: 'EN - Title ' + (from + i) + ' (2020)' }));

(async () => {
  let changed = 0; A.onChange(() => changed++);
  // Ten titles on screen: two asks (eight at most each), names cleaned, the year sent, your language.
  answer = (url) => { const t = JSON.parse(new URL(url).searchParams.get('t')); return { ok: true, posters: t.map(([n]) => (/[02468]$/.test(n) ? ART + n.replace(/ /g, '') + '.jpg' : '')) }; };
  const a = titles(10, 1);
  a.forEach((it) => A.want(it, 'movie'));
  await run();
  assert.strictEqual(asks.length, 2, 'ten titles, two asks: ' + asks.length);
  assert.ok(/type=movie&lang=de&t=\[\["Title 10","2020"\]/.test(asks[0]), 'the newest first, cleaned, with its year: ' + asks[0]);
  assert.strictEqual(a.filter((it) => it.artFill).length, 5, 'the five TheTVDB has get its poster');
  assert.strictEqual(a[1].cover, ART + 'Title2.jpg', 'as the title\'s picture');
  assert.ok(changed >= 1, 'and the screen is told');

  // Kept: the same titles again (or a copy of one) ask nothing, misses included.
  const b = titles(10, 1); b.forEach((it) => A.want(it, 'movie')); await run();
  assert.strictEqual(asks.length, 2, 'answers and misses are kept: nothing asked again');
  assert.strictEqual(b[1].cover, ART + 'Title2.jpg', 'a kept poster is used at once');
  assert.ok(JSON.parse(ls['tivibro.artfill'] || '{}')['movie|title 1|2020'], 'kept on the TV, a miss too');

  // Episodes, titles already filled, and TMDB only: nothing asked.
  A.want({ name: 'X', ep: 1 }, 'series'); A.want({ name: 'Y', artFill: 'u' }, 'series');
  tvdb = false; A.want({ name: 'Z' }, 'series'); tvdb = true;
  await run();
  assert.strictEqual(asks.length, 2, 'no ask for an episode, a filled title or with TMDB only');

  // The relay down: one failed ask, then a pause, not an ask for every tile.
  answer = null;
  titles(3, 100).forEach((it) => A.want(it, 'series')); await run();
  titles(3, 200).forEach((it) => A.want(it, 'series')); await run();
  assert.strictEqual(asks.length, 3, 'paused after the relay failed: ' + asks.length);

  // A day's limit: no more asks once it's reached.
  A._test.reset(); answer = () => ({ ok: true, posters: [] });
  ls['tivibro.artfill.day'] = new Date().toISOString().slice(0, 10) + ':400';
  titles(3, 300).forEach((it) => A.want(it, 'movie')); await run();
  assert.strictEqual(asks.length, 3, 'nothing asked past the day\'s limit');
  console.log('all TheTVDB poster checks passed');
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
