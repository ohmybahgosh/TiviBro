/* Titles, posters and details that come in after the screen was drawn are drawn where they belong: a category's list,
   Search (its list and its rows), a show on the Shows home and on its own page.  A poster that doesn't load gives way
   to the provider's.  And another source for the details (Movies: details from) or another language is asked afresh.
   TMDB's answers are made up in the page.
     node tests/mock/mock_provider.js &      (on :8077)
     npm run serve &                         (app on :8078)
     node tests/soak/titles-arrive.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 400) : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a), w = (ms) => page.waitForTimeout(ms);
  const until = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 6000 }).then(() => true, () => false);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await w(1500);
  // Titles wait in __hold until let go; posters: a working one, or one that isn't there.
  await ev(() => {
    window.__hold = []; window.__let = () => { window.__open = true; window.__hold.splice(0).forEach((f) => f()); };
    window.__good = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="342" height="513" fill="#276"/></svg>');
    window.__who = 'tmdb'; Media.metaWho = () => window.__who; window.__by = [];
    const film = (id, t) => { const l = MediaStore.preferences().language; return { metadata: { provider: 'TMDB', id, title: t, plot: 'Plot in ' + l + ' from ' + window.__who + ', and it is a long enough sentence to be shown.', plotIn: l, genre: '', requestedLanguage: l, fallbackFields: [], seasons: [] } }; };
    Media.guideLookup = (t) => { window.__by.push(t); return Promise.resolve(film('tmdb:' + (100 + t.length), t)); };
    Media.movieById = (id) => { window.__by.push(id); return Promise.resolve(film(id, 'x')); };
    Media.titleOf = (k, t) => new Promise((res) => { const go = () => res({ metadata: { title: 'Suomeksi ' + t, originalTitle: t, originalLanguage: 'en', posterIn: 'fi', poster: window.__bad ? 'https://127.0.0.1:1/none.jpg' : window.__good } }); window.__open ? go() : window.__hold.push(go); });
    // A show's details come in only when let go.
    window.__shows = {}; Series.show = (n) => window.__shows.on ? { id: 'tmdb:tv:5', name: n, plot: 'The show in Finnish, and it is a long enough sentence to be shown.', pin: MediaStore.preferences().language, backdropHd: '' } : null;
    Movies.reset();
  });
  await ev(() => new Promise((r) => I18n.use('fi', r)));

  // A category's list, drawn before the title is known.
  await ev(() => { Store.settings.vodHome = false; Store.settings.vodTitles = 'local'; Store.settings.vodPosters = 'local'; Views.switchTab('movies'); }); await w(2500);
  const names = () => ev(() => [...document.querySelectorAll('#vodItems .name')].map((x) => x.textContent).filter(Boolean));
  const before = await names();
  await ev(() => window.__let());
  ok('a category\'s list takes a title that came in after it was drawn', before.length > 0 && !before.some((n) => /Suomeksi/.test(n)) && await until(() => /Suomeksi/.test(document.querySelector('#vodItems').textContent)), [before.slice(0, 3), (await names()).slice(0, 3)]);

  // Search, as a list and as rows: nothing known yet, and the posters don't load.
  for (const rows of [false, true]) {
    const el = rows ? '.search-rows' : '.search-list', what = rows ? 'Search\'s rows' : 'Search\'s list';
    await ev((rows) => { window.__bad = true; window.__open = false; window.__hold = []; Store.settings.searchRows = rows; Media.updatePreferences({ language: rows ? 'de' : 'fi' }); Views.switchTab('live'); Views.switchTab('search'); Search.query('mid'); }, rows);
    await w(1800);
    await ev(() => { UI.press('down'); UI.press('down'); }); await w(300);
    const sel = () => ev((el) => { const s = document.querySelector(el + ' .sel .media-tile-title, ' + el + ' .sel .name'); return s ? s.textContent : ''; }, el), was = await sel();
    await ev(() => window.__let());
    ok(what + ' takes titles that came in, the focus kept', was && await until((el) => /Suomeksi/.test(document.querySelector(el).textContent), el) && (await sel()).replace('Suomeksi ', '') === was.replace('Suomeksi ', ''), [was, await sel()]);
    ok(what + ': a poster that doesn\'t load gives way to the provider\'s', await until((el) => {
      const pics = [...document.querySelectorAll(el + (el === '.search-rows' ? ' .media-cover' : ' img.logo'))].filter((i) => i.style.visibility !== 'hidden' && i.style.display !== 'none' && i.getAttribute('src'));
      return pics.length && pics.every((i) => !/127\.0\.0\.1(:|%3A)1(\/|%2F)/.test(i.src));
    }, el, 9000), await ev((el) => [...document.querySelectorAll(el + ' img')].map((i) => [i.style.display, i.style.visibility, i.src.slice(0, 80)]).slice(0, 6), el));
  }

  // The phone: a movie's details again for another language, and for another source.
  await ev(() => { Media.updatePreferences({ language: 'fi' }); });
  const info = () => ev(async () => { const it = (await Vod.phone.items('movie', '_all', '', 0, 1)).items[0]; return (await Vod.phone.info('movie', it.id)).plot; });
  const p1 = await info(); await ev(() => Media.updatePreferences({ language: 'de' })); const p2 = await info(); await ev(() => { window.__who = 'tvdb'; }); const p3 = await info();
  ok('the phone gets a movie\'s details in the language and from the source chosen now', /in fi from tmdb/.test(p1) && /in de from tmdb/.test(p2) && /in de from tvdb/.test(p3), [p1, p2, p3]);
  // The same on the TV's list.
  await ev(() => { Views.switchTab('live'); Views.switchTab('movies'); }); await w(1800);
  const onTv = () => ev(() => document.getElementById('vodInfo').textContent), t1 = await onTv();
  await ev(() => { window.__who = 'tmdb'; Views.switchTab('live'); Views.switchTab('movies'); }); await w(1800);
  const t2 = await onTv();
  ok('and so does the TV', /from tvdb/.test(t1) && /from tmdb/.test(t2), [t1.slice(-120), t2.slice(-120)]);

  // A show: the home's top, then its page.
  const late = async (sel) => { const had = await ev((s) => /in Finnish/.test(document.querySelector(s).textContent), sel); await ev(() => { window.__shows.on = true; Series.reset(); }); const got = await until((s) => /in Finnish/.test(document.querySelector(s).textContent), sel, 4000); await ev(() => { window.__shows.on = false; }); return !had && got; };
  await ev(() => { Media.updatePreferences({ language: 'fi' }); Store.settings.vodHome = true; Views.switchTab('shows'); }); await w(2500);
  ok('the Shows home takes a show\'s details that came in', await late('#vodHomeInfo'), await ev(() => document.querySelector('#vodHomeInfo').textContent.slice(0, 200)));
  await ev(() => { UI.press('right'); UI.press('left'); }); await w(600);
  await ev(() => UI.press('ok')); await w(2500);
  ok('and so does the show\'s page', await ev(() => !!document.querySelector('.shp-info')) && await late('#viewVod'), await ev(() => (document.querySelector('.shp-info') || {}).textContent));

  ok('no page errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all late title checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
