/* The provider's movies and shows under their titles in the Metadata language (app/js/vodtitles.js): only the title in
   the name changes, a title without a translation stays, off by default, what's asked and kept, A to Z by either name,
   and the helper's short answer (one TMDB search, service/media-metadata.js brief). */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const MM = require('../../service/media-metadata.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), src = (f) => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');
const FI = { 'The Godfather': 'Kummisetä', 'Jaws': 'Tappajahai', 'Alien': 'Alien', 'Zorro': 'Aave', 'It': 'Se', 'Old': 'Vanha' };

(async () => {
  const asked = [], kept = {}, set = { vodTitles: 'provider', vodNameSort: 'provider' };
  let who = 'tmdb', lang = 'fi', down = false, tmdbAnswer = null;
  const c = { console, setTimeout, clearTimeout, Promise, Date, Log: { info() {}, warn() {} }, Views: { full: false }, Events: { of: () => null }, U: {},
    Store: { settings: set, bigGet: (k) => Promise.resolve(kept[k] || null), bigSet: (k, v) => { kept[k] = JSON.parse(JSON.stringify(v)); return Promise.resolve(); } },
    MediaStore: { preferences: () => ({ language: lang, languageSet: 'auto' }) },
    Media: { metaWho: () => who, titleOf: (kind, t, y, cc, pic) => { asked.push(kind + ' ' + t + '|' + y + '|' + cc + (pic ? '|poster' : '')); return down ? Promise.reject(new Error('down')) : Promise.resolve(tmdbAnswer || (FI[t] ? { metadata: { title: FI[t], originalTitle: t, originalLanguage: 'en' } } : { miss: true })); } } };
  vm.createContext(c);
  // provTitle as vod.js has it: read out of the file, so the test follows it.
  const V = src('vod.js'), from = V.indexOf('  var FIELD = '), to = V.indexOf('  function pad2(');
  vm.runInContext(src('movies.js') + ';' + src('series.js') + ';var Vod = (function () {' + V.slice(from, to) + 'return { provTitle: provTitle }; })();' + src('vodtitles.js') + ';this.T = VodTitles; this.Vod = Vod;', c);
  const T = c.T, put = (n, t, x) => T._test.put(n, t, x);

  ok('only the title changes: language, year and quality stay', put('EN - The Godfather (1972) [4K]', 'The Godfather', 'Kummisetä') === 'EN - Kummisetä (1972) [4K]' && put('Undefeatable | 1993 | TR-ENG', 'Undefeatable', 'Voittamaton') === 'Voittamaton | 1993 | TR-ENG');
  ok('"IT - IT (2017)": the title, not the language in front', put('IT - IT (2017)', 'IT', 'Se') === 'IT - Se (2017)', put('IT - IT (2017)', 'IT', 'Se'));
  ok('not there as written: nothing changes', put('Movie.Name.2011', 'Movie Name', 'Elokuva') === '');
  const tt = T._test.titleOf;
  ok('a foreign film without a translation keeps the provider\'s name', tt({ title: '千と千尋の神隠し', originalTitle: '千と千尋の神隠し', originalLanguage: 'ja' }) === '' && tt({ title: 'Henkien kätkemä', originalTitle: '千と千尋の神隠し', originalLanguage: 'ja' }) === 'Henkien kätkemä' && tt({ title: 'Napapiirin sankarit', originalTitle: 'Napapiirin sankarit', originalLanguage: 'fi' }) === 'Napapiirin sankarit');

  const god = { id: 1, name: 'EN - The Godfather (1972) [4K]' }, god2 = { id: 2, name: 'The Godfather (1972)' }, jaws = { id: 3, name: 'Jaws', year: '1975' }, alien = { id: 4, name: 'Alien (1979)' }, zorro = { id: 5, name: 'Zorro' }, none = { id: 6, name: 'Home Video' }, adult = { id: 7, name: 'Old', adult: true };
  ok('off by default: the provider\'s, nothing asked', T.shown(god, 'movie') === god.name && !asked.length);
  set.vodTitles = 'local';
  let told = 0; T.onChange(() => told++);
  T.shown(god, 'movie'); await wait(10); [god, god2, jaws, alien, none, adult].forEach((x) => T.shown(x, 'movie'));
  await wait(1900);
  ok('on: titles on screen, in Finnish', T.shown(god, 'movie') === 'EN - Kummisetä (1972) [4K]' && T.shown(god2, 'movie') === 'Kummisetä (1972)' && T.shown(jaws, 'movie') === 'Tappajahai', [T.of(god, 'movie'), T.of(jaws, 'movie')]);
  ok('the same title, or none found: as the provider has it; adult ones are never asked for', T.shown(alien, 'movie') === alien.name && T.shown(none, 'movie') === none.name && !asked.some((a) => /Old/.test(a)));
  ok('two versions of a film are one question, and a miss isn\'t asked again', asked.filter((a) => /Godfather/.test(a)).length === 1 && asked.filter((a) => /Home Video/.test(a)).length === 1 && told > 0, asked);
  ok('the provider\'s own name is untouched', god.name === 'EN - The Godfather (1972) [4K]');

  // The answer says the name it was made under: no translation, whoever's language that is; a service's English in its place neither.
  ok('an English film without a translation keeps the provider\'s name ("Der Pate")', tt({ title: 'The Godfather', originalTitle: 'The Godfather', originalLanguage: 'en' }) === '' && tt({ title: 'Shameless', originalTitle: 'Shameless (2011)', originalLanguage: '' }) === '' && tt({ title: 'Spirited Away', originalTitle: '千と千尋の神隠し', originalLanguage: 'ja', fallbackFields: ['title'] }) === '');
  ok('one made in the viewer\'s language has its own', tt({ title: 'Mies vailla menneisyyttä', originalTitle: 'Mies vailla menneisyyttä', originalLanguage: 'fi' }) === 'Mies vailla menneisyyttä');
  T.shown({ id: 90, name: 'US - The Office' }, 'series'); T.shown({ id: 91, name: 'UK - The Office' }, 'series'); T.shown({ id: 92, name: 'US - The Office (4K)' }, 'series'); await wait(1200);
  ok('two countries\' shows of one name are two questions, two versions of one are one', asked.filter((a) => /series The Office\|/.test(a)).sort().join() === 'series The Office||UK,series The Office||US', asked.filter((a) => /Office/.test(a)));

  // A to Z.
  const names = (l) => l.map((x) => x.id).join('');
  ok('A to Z by the provider\'s titles, unless changed', names(T.byName([zorro, jaws, god2, alien], 'movie')) === '4325' && !asked.some((a) => /Zorro/.test(a)), names(T.byName([zorro, jaws, god2, alien], 'movie')));
  set.vodNameSort = 'shown';
  const first = names(T.byName([zorro, jaws, god2, alien], 'movie'));
  c.Views.full = true; await wait(600);
  ok('while something plays the rest of a list waits', !asked.some((a) => /Zorro/.test(a)), asked);
  ok('by the titles shown: those known are in their new places', first === '4235', first);
  c.Views.full = false; T.shown(zorro, 'movie'); await wait(700);
  ok('and the rest once it was looked up ("Zorro" is "Aave")', names(T.byName([zorro, jaws, god2, alien], 'movie')) === '5423', names(T.byName([zorro, jaws, god2, alien], 'movie')));

  // Kept, and thrown away for another language.
  await wait(3100);
  ok('answers are kept on the TV', kept.vodtitles && Object.keys(kept.vodtitles.m).length >= 5, kept);
  lang = 'de'; ok('another language: the provider\'s names again until it\'s known', T.of(god, 'movie') === god.name);
  lang = 'fi'; T.of(god, 'movie');
  down = true; const n = asked.length; T.shown(jaws, 'movie'); await wait(500); T.shown(god, 'movie'); await wait(600);
  ok('the service is down: asked once, then left alone', asked.length === n + 1, asked.slice(n));

  // Posters.
  down = false; T.changed(); const cov = (x) => T.cover(x, 'movie'), P = 'https://image.tmdb.org/t/p/w185/fi.jpg';
  jaws.cover = 'http://p/jaws.jpg'; alien.cover = 'http://p/alien.jpg'; adult.cover = 'http://p/old.jpg';
  tmdbAnswer = { metadata: { title: 'Tappajahai', originalTitle: 'Jaws', originalLanguage: 'en', poster: P, posterIn: 'fi' } };
  ok('posters are the provider\'s until that is chosen', cov(jaws) === jaws.cover);
  set.vodPosters = 'local'; const m = asked.length; T.shown(jaws, 'movie'); T.shown(adult, 'movie'); await wait(600);
  ok('chosen: a title already known is asked for once more, for its poster', asked.length === m + 1 && /Jaws.*poster/.test(asked[m]) && cov(jaws) === P.replace('w185', 'w342') && jaws.cover === 'http://p/jaws.jpg', [asked.slice(m), cov(jaws)]);
  tmdbAnswer.metadata.posterIn = ''; T.shown(alien, 'movie'); await wait(600);
  ok('none in the language, or an adult title: the provider\'s stays', cov(alien) === alien.cover && cov(adult) === adult.cover);
  set.vodTitles = 'provider'; ok('posters alone leave the titles as they are', T.of(jaws, 'movie') === 'Jaws' && cov(jaws) !== jaws.cover); set.vodTitles = 'local';
  ok('one that won\'t load gives way to the provider\'s', T.failed(cov(jaws), jaws, 'movie') && cov(jaws) === jaws.cover && !T.failed(jaws.cover, jaws, 'movie'));

  /* ---- the helper ---- */
  const urls = [];
  const client = MM.create({ credential: 'demo-token', read: (u, h, cb) => { urls.push(u); const fi = /language=fi-FI/.test(u);
    cb(null, /search\/movie/.test(u) ? { results: [{ id: 5, title: fi ? 'Kummisetä' : 'The Godfather', original_title: 'The Godfather', original_language: 'en', release_date: '1972-03-14' }] } : /search\/tv/.test(u) ? { results: [{ id: 6, name: fi ? 'Frendit' : 'Friends', original_name: 'Friends', original_language: 'en', first_air_date: '1994-09-22', vote_count: 900 }] } : {}); } });
  const look = (q) => new Promise((res) => client.lookup(q, (e, r) => res(e || r)));
  const a = await look({ guide: 'strong', brief: true, title: 'The Godfather', year: '1972', language: 'fi' }), b = await look({ kind: 'tv', guide: 'strong', brief: true, title: 'Friends', language: 'fi' });
  ok('a title is one TMDB search, with no details', a.metadata.title === 'Kummisetä' && a.metadata.originalLanguage === 'en' && b.metadata.title === 'Frendit' && urls.length === 2, [a, b, urls]);

  urls.length = 0;
  const pics = MM.create({ credential: 'demo-token', read: (u, h, cb) => { urls.push(u); cb(null, /\/images/.test(u) ? { posters: /\/movie\//.test(u) ? [{ file_path: '/a.jpg', iso_639_1: 'fi', vote_average: 2 }, { file_path: '/b.jpg', iso_639_1: 'fi', vote_average: 6 }] : [] } : { results: [{ id: 5, title: 'Kummisetä', name: 'Frendit', original_title: 'The Godfather', original_name: 'Friends', release_date: '1972-03-14', vote_count: 900 }] }); } });
  const ask2 = (q) => new Promise((res) => pics.lookup(q, (e, r) => res((r || {}).metadata || e || r)));
  const pa = await ask2({ guide: 'strong', brief: true, poster: true, title: 'The Godfather', year: '1972', language: 'fi' }), pb = await ask2({ kind: 'tv', guide: 'strong', brief: true, poster: true, title: 'Friends', language: 'fi' });
  ok('with its poster: the best voted Finnish one, else none', /w342\/b\.jpg$/.test(pa.poster) && pa.posterIn === 'fi' && pb.poster === '' && pb.posterIn === '' && urls.filter((u) => /include_image_language=fi(&|$)/.test(u)).length === 2, [pa, pb, urls]);

  console.log(fail ? fail + ' FAILED' : 'all provider title checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
