/* Movie and show details in the viewer's language: the helper's TMDB and TheTVDB lookups (every language TiviBro has,
   which text really is in it, foreign films found by their English names), the setting (app/js/mediastore.js), and the
   guide's movies and shows asked for again when the language changes (app/js/movies.js, series.js). */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const MM = require('../../service/media-metadata.js'), TV = require('../../service/tvdb.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), src = (f) => fs.readFileSync(path.join(__dirname, '../../', f), 'utf8');

(async () => {
  /* ---- TMDB ---- */
  let urls = [];
  const tmdb = (answer) => { const c = MM.create({ credential: 'demo-token', read: (u, h, cb) => { urls.push(u); cb(null, answer(u)); } }); return (q) => new Promise((res) => c.lookup(q, (e, r) => res(e || r))); };
  const fi = (u) => /language=fi-FI/.test(u);
  let look = tmdb((u) => /\/movie\/5\?/.test(u) ? { id: 5, title: fi(u) ? 'Kummisetä' : 'The Godfather', original_title: 'The Godfather', overview: fi(u) ? 'Mafiaperheen tarina.' : 'A mafia family.', genres: [{ name: fi(u) ? 'Rikos' : 'Crime' }] }
    : /\/movie\/6\?/.test(u) ? { id: 6, title: 'Small Film', overview: fi(u) ? '' : 'In English only.', genres: [{ name: fi(u) ? 'Draama' : 'Drama' }] } : { results: [] });
  let m = (await look({ id: 'tmdb:5', language: 'fi' })).metadata;
  ok('Finnish details, marked as Finnish, with the original title', m.title === 'Kummisetä' && m.plot === 'Mafiaperheen tarina.' && m.genre === 'Rikos' && m.plotIn === 'fi' && m.originalTitle === 'The Godfather', JSON.stringify(m));
  m = (await look({ id: 'tmdb:6', language: 'fi' })).metadata;
  ok('no Finnish summary: the English one, marked as not Finnish', m.plot === 'In English only.' && m.plotIn === '' && m.genre === 'Draama', JSON.stringify(m));
  urls = []; await look({ id: 'tmdb:5', language: 'pt-BR' });
  ok('Portuguese by its region, its pictures by two letters', /language=pt-BR/.test(urls[0]) && /include_image_language=pt,en,null/.test(urls[0]), urls[0]);
  const all = JSON.parse(src('i18n/langs.json')).langs.map((l) => l.code).filter((c) => c !== 'es-ES');
  urls = []; for (const l of all) await look({ id: 'tmdb:5', language: l });
  ok('every language TiviBro has is asked for as itself', all.every((l) => urls.some((u) => u.includes('language=' + l + (l.length > 2 ? '' : '-')))), urls.length);

  // Logos: the viewer's language, or an English one that says the same title.
  const pic = (f, l) => ({ file_path: '/' + f + '.png', iso_639_1: l, vote_average: 5 });
  const film = (id, t, en, from, orig, logos, posters) => [id, (u) => ({ id, title: fi(u) ? t : en, original_title: orig, original_language: from, overview: 'x', genres: [{ name: 'x' }], images: { logos, posters: posters || [] } })];
  const films = new Map([film(11, 'Batman - paluu', 'Batman Returns', 'en', 'Batman Returns', [pic('en', 'en')]), film(12, 'Last Christmas', 'Last Christmas', 'en', 'Last Christmas', [pic('en', 'en')], [pic('pen', 'en')]),
    film(13, 'Perhe on pahin', 'Meet the Parents', 'en', 'Meet the Parents', [pic('en', 'en'), pic('fi', 'fi')], [pic('pen', 'en'), pic('pfi', 'fi')]), film(14, 'Parasite', 'Parasite', 'ko', '기생충', [pic('en', 'en')]), film(15, 'Henkien kätkemä', 'Spirited Away', 'ja', '千と千尋の神隠し', [pic('en', 'en')])]);
  // A Finnish film's English logo says its English title, not the one shown.
  films.set(16, (u) => ({ id: 16, title: 'Mies vailla menneisyyttä', original_title: 'Mies vailla menneisyyttä', original_language: 'fi', overview: 'x', genres: [{ name: 'x' }], images: { logos: [pic('en', 'en')], posters: [] } }));
  look = tmdb((u) => { const h = /\/movie\/(\d+)\?/.exec(u); return h ? films.get(+h[1])(u) : { results: [] }; });
  const logo = async (id) => (await look({ id: 'tmdb:' + id, language: 'fi' })).metadata;
  ok('a Finnish logo first; an English one never over another title', /fi\.png/.test((await logo(13)).logo) && (await logo(11)).logo === '' && (await logo(15)).logo === '');
  ok('nor over a film of the viewer\'s own language', (await logo(16)).logo === '', (await logo(16)).logo);
  ok('an English logo where the title is the same, from a third country too', /en\.png/.test((await logo(12)).logo) && /en\.png/.test((await logo(14)).logo));
  ok('a poster says whether it is in Finnish', (await logo(13)).posterIn === 'fi' && (await logo(12)).posterIn === '');

  // Titles in other scripts: found by exactly that name, never another of the same script.
  look = tmdb((u) => /\/search\/movie/.test(u) ? { results: [{ id: 21, title: 'Матрица', original_title: 'The Matrix', original_language: 'en', popularity: 90 }, { id: 22, title: 'Бэтмен', original_title: 'Batman', original_language: 'en', popularity: 5 }] } : /\/search\/tv/.test(u) ? { results: [{ id: 31, name: 'الهيبة', original_name: 'الهيبة', vote_count: 9 }] } : { results: [] });
  const by = async (q) => { const r = await look(Object.assign({ guide: 'strong', brief: true, language: 'ru' }, q)); return r.metadata ? r.metadata.id : r.miss ? 'miss' : JSON.stringify(r); };
  ok('a movie by its Russian title', await by({ title: 'Бэтмен' }) === 'tmdb:22', await by({ title: 'Бэтмен' }));
  ok('one that isn\'t there is a miss', await by({ title: 'Солярис' }) === 'miss', await by({ title: 'Солярис' }));
  ok('a show by its Arabic one', await by({ title: 'الهيبة', kind: 'tv', language: 'ar' }) === 'tmdb:tv:31', await by({ title: 'الهيبة', kind: 'tv', language: 'ar' }));

  look = tmdb((u) => /\/season\/1\?/.test(u) ? { id: 9, name: 'S1', overview: 'x', episodes: [{ season_number: 1, episode_number: 5, name: fi(u) ? 'Jakso 5' : 'Kissed by Fire', overview: fi(u) ? '' : 'English.' }, { season_number: 1, episode_number: 6, name: fi(u) ? 'Kiipeily' : 'The Climb', overview: fi(u) ? 'Suomeksi.' : 'English.' }] } : { results: [] });
  const eps = (await look({ id: 'tmdb:tv:42', season: 1, language: 'fi' })).metadata.episodes;
  ok('"Jakso 5" is a placeholder: the English title; a real Finnish one stays', eps[0].title === 'Kissed by Fire' && eps[0].plot === 'English.' && eps[0].plotIn === '' && eps[1].title === 'Kiipeily' && eps[1].plotIn === 'fi', JSON.stringify(eps));

  const amelie = (u) => ({ id: 194, title: fi(u) ? 'Amélie - Ihmeellinen elämä' : 'Amelie from Montmartre', original_title: 'Le Fabuleux Destin', release_date: '2001-04-25', overview: 'x', vote_count: 900, genres: [{ name: 'x' }] });
  look = tmdb((u) => /\/movie\/194\?/.test(u) ? amelie(u) : { results: /search\/movie/.test(u) ? [amelie(u)] : [] });
  ok('My media: a file named in English is still found on a Finnish TV', ((await look({ title: 'Amelie from Montmartre', year: '2001', auto: true, language: 'fi' })).metadata || {}).id === 'tmdb:194');
  const heist = (u) => ({ id: 71, name: fi(u) ? 'Rahapaja' : 'Money Heist', original_name: 'La casa de papel', first_air_date: '2017-05-02', overview: 'x', vote_count: 900, popularity: 9 });
  look = tmdb((u) => /\/tv\/71\?/.test(u) ? heist(u) : { results: /search\/tv/.test(u) ? [heist(u)] : [] });
  ok('and a show, in My media and in the guide', ((await look({ kind: 'tv', title: 'Money Heist', auto: true, language: 'fi' })).metadata || {}).id === 'tmdb:tv:71' && ((await look({ kind: 'tv', guide: 'strong', title: 'Money Heist', language: 'fi' })).metadata || {}).id === 'tmdb:tv:71');

  const sheep = (u) => [{ id: 1, title: 'Black Sheep', popularity: 1, vote_count: 900, overview: fi(u) ? 'Veli auttaa.' : 'Helping his clumsy brother win the race for governor.' }, { id: 2, title: 'Black Sheep', popularity: 9, vote_count: 900, overview: fi(u) ? 'Lampaat.' : 'Genetically altered sheep attack a farm.' }];
  look = tmdb((u) => { const h = /\/movie\/(\d)\?/.exec(u); return h ? Object.assign({ genres: [{ name: 'x' }] }, sheep(u)[h[1] - 1]) : { results: /search\/movie/.test(u) ? sheep(u) : [] }; });
  const bs = await look({ guide: 'strong', title: 'Black Sheep', description: 'A man helping his brother win the race for governor.', language: 'fi' });
  ok('an English guide still tells films of one name apart', bs.metadata && bs.metadata.id === 'tmdb:1' && bs.metadata.plot === 'Veli auttaa.', JSON.stringify(bs));

  /* ---- TheTVDB ---- */
  const relay = (answer) => { TV._get = (u, h, cb) => cb(null, answer(u)); return (q) => new Promise((res) => TV.lookup(q, (e, r) => res(e || r))); };
  let td = relay((u) => /\/v1\/movie\/701/.test(u) ? { movie: { id: 701, title: 'Kummisetä', plot: 'Suomeksi.', plotLocal: /lang=fi/.test(u) } } : /\/v1\/movie\/702/.test(u) ? { movie: { id: 702, title: 'Old answer', plot: 'English.' } }
    : /season\/1\?lang=fi/.test(u) ? { episodes: [{ number: 1, season: 1, title: 'Yksi', plot: 'Suomeksi.' }, { number: 2, season: 1, title: '', plot: '' }] } : /season\/1\?lang=en/.test(u) ? { episodes: [{ number: 1, season: 1, title: 'One', plot: 'E1' }, { number: 2, season: 1, title: 'Two', plot: 'E2' }] } : { results: [] });
  m = (await td({ id: 'tvdb:movie:701', language: 'fi' })).metadata;
  const m2 = (await td({ id: 'tvdb:movie:702', language: 'fi' })).metadata;
  ok('TheTVDB: in Finnish when the relay says so, not sure otherwise', m.plotIn === 'fi' && m.requestedLanguage === 'fi' && m2.plotIn === '', JSON.stringify([m.plotIn, m2.plotIn]));
  const te = (await td({ id: 'tvdb:703', season: 1, language: 'fi' })).metadata.episodes;
  ok('TheTVDB: an episode without a translation is in English', te[0].title === 'Yksi' && te[0].plotIn === 'fi' && te[1].title === 'Two' && te[1].plot === 'E2' && te[1].plotIn === '', JSON.stringify(te));

  /* ---- the setting ---- */
  const kept = {}, own = { v: 'fi' };
  const c = { console, setTimeout, clearTimeout, Promise, Date, localStorage: { getItem: (k) => kept[k] || null, setItem: (k, v) => { kept[k] = v; } }, Store: { settings: {}, bigGet: () => Promise.resolve(null), bigSet: () => Promise.resolve() }, navigator: { language: 'fi-FI' },
    I18n: { own: () => own.v, langs: () => JSON.parse(src('i18n/langs.json')).langs } };
  vm.createContext(c); vm.runInContext(src('app/js/mediastore.js') + ';this.MediaStore = MediaStore;', c);
  const P = (x) => c.MediaStore.preferences(x);
  ok('Automatic follows TiviBro\'s language', P().language === 'fi' && P().languageSet === 'auto');
  own.v = 'es-ES'; ok('Spain\'s Spanish is Spanish', P().language === 'es');
  P({ language: 'uk' }); ok('any of TiviBro\'s languages can be picked', P().language === 'uk');
  P({ language: 'xx' }); ok('one it doesn\'t have is refused', P().language === 'uk');
  P({ language: 'auto' }); own.v = 'en'; ok('and Automatic again', P().language === 'en' && P().languageSet === 'auto');

  /* ---- the guide's movies ---- */
  const now = Date.now(), prog = { t: 'The Godfather', s: now - 600e3, e: now + 100 * 60000, mv: 1 }, ch = { k: 'c1', n: 'Film', g: 'g' }, asked = [];
  Object.assign(c, { window: {}, MediaStore: c.MediaStore, Log: { info() {}, warn() {} }, Library: { data: { groups: [], channels: [ch] }, dirty() {} },
    Epg: { keyOf: () => 'c1', during: (a, b, f) => f('c1', prog), desc: () => '' },
    Media: { metaWho: () => 'tmdb', guideLookup: (t, y, st, d, alts) => { asked.push('name ' + alts); return Promise.resolve({ metadata: { id: 'tmdb:5', title: 'The Godfather', plot: 'A mafia family.', genre: 'Crime', requestedLanguage: 'en' } }); },
      movieById: (id) => { asked.push('id ' + id); return Promise.resolve(/tv/.test(id) ? { metadata: { id, title: 'Rahapaja', plot: 'Suomeksi.', plotIn: 'fi', requestedLanguage: 'fi' } } : { metadata: { id, title: 'Kummisetä', plot: 'Mafiaperheen tarina.', genre: 'Rikos', originalTitle: 'The Godfather', requestedLanguage: 'fi' } }); },
      tvByName: () => Promise.resolve({ metadata: { id: 'tmdb:tv:71', title: 'Money Heist', plot: 'English.', requestedLanguage: 'en' } }) } });
  vm.runInContext(src('app/js/movies.js') + ';this.Movies = Movies;' + src('app/js/series.js') + ';this.Series = Series;', c);
  c.Movies.scan(); await wait(100);
  ok('in English first', (c.Movies.of(ch, prog) || {}).title === 'The Godfather' && !asked.some((a) => /^id/.test(a)), asked.join());
  c.Series.show('Money Heist', '', 'strong'); await wait(30); c.Series.show('Money Heist', '', 'strong'); await wait(100);
  ok('a show too', (c.Series.show('Money Heist', '', 'strong') || {}).title === 'Money Heist');
  own.v = 'fi'; c.Movies.poke(); c.Series.poke();
  ok('TiviBro goes to Finnish: what was known still shows', (c.Movies.of(ch, prog) || {}).title === 'The Godfather' && c.Series.show('Money Heist', '', 'strong').title === 'Money Heist');
  await wait(1300);
  const mv = c.Movies.of(ch, prog) || {};
  ok('then in Finnish, on the same movie, asked for once', mv.title === 'Kummisetä' && mv.genre === 'Rikos' && mv.o === 'The Godfather' && asked.filter((a) => a === 'id tmdb:5').length === 1, JSON.stringify([mv, asked]));
  ok('Movies on now has it in Finnish', c.Movies.shelves().on[0].m.title === 'Kummisetä');
  const sh = c.Series.show('Money Heist', '', 'strong');
  ok('and the show, asked for once', sh.title === 'Rahapaja' && sh.pin === 'fi' && asked.filter((a) => a === 'id tmdb:tv:71').length === 1, JSON.stringify([sh, asked]));
  // Kept from before a logo had to say the title shown.
  mv.logo = 'https://image.tmdb.org/t/p/w500/old.png'; delete mv.lg; sh.logo = mv.logo; delete sh.lg; asked.length = 0;
  c.Movies.poke(); c.Movies.of(ch, prog); c.Series.show('Money Heist', '', 'strong'); await wait(1300);
  ok('an old logo is looked at again, once', !c.Movies.of(ch, prog).logo && !c.Series.show('Money Heist', '', 'strong').logo && asked.filter((a) => /^id/.test(a)).length === 2, asked.join());
  c.Movies.reset(); asked.length = 0; c.Movies.scan(); await wait(600);
  ok('English is one of the languages a title is looked for in', asked.some((a) => /^name .*en/.test(a)), asked.join());

  console.log(fail ? fail + ' FAILED' : 'all metadata language checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
