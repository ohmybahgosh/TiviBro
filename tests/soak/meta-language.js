/* Movie and show details in the viewer's language (Metadata language), with TMDB's answers made up in the page: the
   provider's Movies and Shows (the home's top, a show's page), the phone's answer for them, what stays when there's no
   translation, Movies on now, and a change of the setting while TiviBro runs.
     node tests/mock/mock_provider.js &      (on :8077)
     npm run serve &                         (app on :8078)
     node tests/soak/meta-language.js [--shots dir] */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const i = process.argv.indexOf('--shots'), SHOTS = i > 0 ? process.argv[i + 1] : '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 400) : '')); if (!c) fails++; };
const FI = 'Tämä juonikuvaus on suomeksi, ja se tulee TMDB:stä eikä palveluntarjoajalta.';

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a), w = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await w(1500);

  await ev((FI) => {
    window.__asked = []; window.__none = false;
    MediaStore.setTmdbToken('mock-user-token-123456789012345');
    const film = (id, t) => { const l = MediaStore.preferences().language, fi = l === 'fi' && !window.__none; return { metadata: { provider: 'TMDB', id, title: fi ? 'Suomeksi: ' + t : t, plot: fi ? FI : 'The English summary from TMDB, long enough to be shown.', plotIn: fi || l === 'en' ? l : '', genre: fi ? 'Draama, Jännitys' : 'Drama, Thriller', fallbackFields: fi || l === 'en' ? [] : ['plot', 'genre'], requestedLanguage: l, year: '2020', rating: '7.1', runtime: '100 min', network: '', cast: '', seasons: [{ number: 1 }] } }; };
    Media.guideLookup = (t) => { window.__asked.push(t); return Promise.resolve(film('tmdb:' + (100 + t.length), t)); };
    Media.tvByName = (t) => Promise.resolve(film('tmdb:tv:' + (100 + t.length), t));
    Media.movieById = (id) => Promise.resolve(film(id, 'uusi'));
    Media.tvSeason = () => { const x = film('x', 'x').metadata; return Promise.resolve({ metadata: { episodes: [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, title: 'Osa', plot: x.plot, plotIn: x.plotIn })) } }); };
    Movies.reset(); Series.reset();
  }, FI);
  const top = () => ev(() => (document.querySelector('#vodHomeInfo .media-summary') || {}).textContent || '');
  const facts = () => ev(() => (document.querySelector('#vodHomeInfo .media-facts') || {}).textContent || '');

  // English on Automatic: the provider's own words.
  await ev(() => Views.switchTab('movies')); await w(2500);
  const own = await top();
  ok('in English on Automatic: the provider\'s summary (only pictures and gaps come from TMDB)', own && !/TMDB/.test(own), own);

  // Finnish.
  await ev(() => new Promise((r) => I18n.use('fi', r))); await w(500);
  await ev(() => Views.switchTab('live')); await ev(() => Views.switchTab('movies')); await w(2500);
  ok('in Finnish: a movie\'s summary and genres in Finnish', (await top()) === FI && /Draama/.test(await facts()), [await top(), await facts()]);
  await shot('movies-fi');
  const mv = await ev(async () => { const it = (await Vod.phone.items('movie', '_all', '', 0, 1)).items[0]; return Vod.phone.info('movie', it.id); });
  ok('the phone app gets it too', mv.plot === FI && /Draama/.test(mv.genre) && !('from' in mv), mv);

  await ev(() => Views.switchTab('shows')); await w(3000);
  await ev(() => { UI.press('right'); UI.press('left'); }); await w(1500);
  ok('a show\'s summary too', (await top()) === FI, await top());
  await ev(() => UI.press('ok')); await w(3000);
  await ev(() => UI.press('down')); await w(1000);
  const page1 = await ev(() => document.querySelector('#viewVod').innerText);
  ok('and an episode\'s', page1.split(FI).length >= 2, page1.slice(0, 600));
  await shot('show-fi');
  await ev(() => UI.press('back')); await w(800);

  // No translation: the provider's stays.
  await ev(() => { window.__none = true; Media.updatePreferences({ language: 'uk' }); }); await w(300);
  await ev(() => Views.switchTab('live')); await ev(() => Views.switchTab('movies')); await w(2500);
  ok('nothing in the language: the provider\'s summary stays', (await top()) === own, [own, await top()]);

  // The provider's titles in the language too, once that's chosen: the home, a category's list, search and the phone.
  const hero = () => ev(() => (document.querySelector('#vodHomeInfo .media-title') || {}).textContent || '');
  await ev(() => { window.__none = false; Media.updatePreferences({ language: 'auto' }); window.__t = [];
    Media.titleOf = (k, t) => { window.__t.push(t); return Promise.resolve({ metadata: { title: (t === 'Midnight Express Lane' ? 'Aa' : 'Suomeksi') + ' ' + t.length + t.charAt(0), originalTitle: t, originalLanguage: 'en' } }); }; });
  await ev(() => Views.switchTab('live')); await ev(() => Views.switchTab('movies')); await w(1500);
  const nameWas = await hero();
  ok('titles stay the provider\'s, and aren\'t asked for, until that\'s chosen', !/Suomeksi/.test(nameWas) && !(await ev(() => window.__t.length)), nameWas);
  await ev(() => { Store.settings.vodTitles = 'local'; VodTitles.changed(); }); await w(3500);
  const nameNow = await hero();
  ok('chosen: the title at the top and under the posters, without leaving the screen', /^Suomeksi/.test(nameNow) && await ev(() => /Suomeksi|Aa /.test(document.querySelector('#vodHomeStage .media-tile-title').textContent)), nameNow);
  await shot('titles-fi');
  const its = await ev(async () => (await Vod.phone.items('movie', '_all', '', 0, 30)).items.map((x) => x.n)); await w(3000);
  const found = await ev(async () => (await Vod.phone.items('movie', '_all', 'suomeksi', 0, 5)).total), both = await ev(async (n) => (await Vod.phone.items('movie', '_all', n.toLowerCase(), 0, 5)).total, nameWas);
  ok('the phone has them, and finds either name', its.some((n) => /Suomeksi/.test(n)) && found > 0 && both > 0, [its.slice(0, 4), found, both]);
  const az = async (by) => { await ev((by) => { Store.settings.vodSort = 'name'; Store.settings.vodNameSort = by; }, by); return ev(async () => { const c = (await Vod.phone.cats('movie')).cats.filter((x) => !/^_/.test(x.id) && x.count > 3 && !x.adult)[0]; return (await Vod.phone.items('movie', c.id, '', 0, 50)).items.map((x) => x.n); }); };
  await az('shown'); await w(4000);
  const shownAz = await az('shown'), provAz = await az('provider'), inOrder = (l) => l.every((n, i) => !i || l[i - 1].localeCompare(n, undefined, { sensitivity: 'base', numeric: true }) <= 0);
  ok('A to Z by the titles shown, or by the provider\'s', inOrder(shownAz) && !inOrder(provAz) && shownAz.length === provAz.length, [shownAz, provAz]);
  // Posters, and the top's pictures: TMDB's logo and backdrop, also where the provider has none.
  await ev(() => { const px = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="342" height="513" fill="#276"/></svg>'); window.__px = px;
    const g = window.__plain = Media.guideLookup; Media.guideLookup = (...a) => g(...a).then((r) => { Object.assign(r.metadata, { logo: px + '#logo', backdropHd: px + '#bd', year: '2020', directors: ['Ohjaaja'] }); return r; });
    const real = VodTitles.cover; VodTitles.cover = (it, k) => (Store.settings.vodPosters === 'local' && !it.adult ? px : real(it, k));
    Media.updatePreferences({ language: 'de' }); });
  await ev(() => Views.switchTab('live')); await ev(() => Views.switchTab('movies')); await w(2500);
  ok('a provider\'s movie has its title as artwork at the top', await ev(() => /#logo$/.test((document.querySelector('#vodHomeInfo .media-logo') || {}).src || '')));
  await ev(() => { Store.settings.vodPosters = 'local'; VodTitles.changed(); }); await w(1500);
  ok('and posters in the language change without leaving the screen', await ev(() => [...document.querySelectorAll('#vodHomeStage .media-cover')].some((i) => i.src === window.__px)));
  await shot('posters-fi');
  await ev(() => { Media.guideLookup = window.__plain; Store.settings.vodPosters = 'provider'; Media.updatePreferences({ language: 'auto' }); });
  await ev(() => Views.switchTab('live')); await ev(() => Views.switchTab('movies')); await w(2500);
  await ev(() => { delete Store.settings.vodSort; Store.settings.vodNameSort = 'provider'; });
  await page.waitForFunction(() => /Suomeksi|Aa /.test((document.querySelector('#vodHomeStage .sel .media-tile-title') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  const playing = await ev(() => document.querySelector('#vodHomeStage .sel .media-tile-title').textContent);
  await ev(() => UI.press('ok')); await w(2500);
  ok('the player says it too', /Suomeksi|Aa /.test(playing) && await ev((n) => document.body.classList.contains('full') && document.body.innerText.indexOf(n) >= 0, playing), playing);
  for (let i = 0; i < 4 && await ev(() => document.body.classList.contains('full')); i++) { await ev(() => UI.press('back')); await w(700); }

  // Settings: the row, and its values.
  await ev(() => { window.__none = false; Media.updatePreferences({ language: 'auto' }); Views.switchTab('settings'); Settings.section('vod'); }); await w(500);
  const st = await R.settingsText(page, 'vod');
  ok('Settings > Movies and shows has it, on Automatic', /Tietojen kieli[\s\S]{0,400}Automaattinen \(TiviBron kieli\)/.test(st), st.slice(-900));
  ok('with Movie and show titles and, as they\'re translated, A to Z by', /Elokuvien ja sarjojen nimet/.test(st) && /Elokuvien ja sarjojen julisteet/.test(st) && /Aakkosjärjestyksen peruste/.test(st), st.slice(-900));
  await shot('settings-fi');

  // Movies on now, and a change while it's open.
  await ev(() => { Movies.reset(); Movies.scan(); }); await page.waitForFunction(() => Movies.shelves().on.length > 1, null, { timeout: 30000 }).catch(() => {});
  await ev(() => Views.switchTab('onnow')); await w(1500);
  const on = () => ev(() => ({ plot: (document.querySelector('.on-plot') || {}).textContent, title: (document.querySelector('.on-title') || {}).textContent, facts: (document.querySelector('.on-facts') || {}).textContent }));
  let o = await on(); ok('Movies on now in Finnish', o.plot === FI && /^Suomeksi/.test(o.title) && /Draama/.test(o.facts), o);
  await shot('onnow-fi');
  await ev(() => Media.updatePreferences({ language: 'en' }));
  await page.waitForFunction(() => /English summary/.test((document.querySelector('.on-plot') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
  o = await on(); ok('changed to English while it\'s open: it follows', /English summary/.test(o.plot || ''), o);

  ok('no page errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all metadata language checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
