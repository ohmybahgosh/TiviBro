/* Text left in English on a screen although the language has it: the screens are drawn in Finnish (or --lang), and
   every piece of visible text is looked up again.  One that still changes was drawn without I18n.t.  The unit tests
   can't see this: the dictionaries are whole, the screen just doesn't ask them (Movies on now did that).
     MOCK_EVENTS=1 MOCK_TEAMS=1 node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/i18n-shown.js [--lang de] [--shots dir] */
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const MOCK = process.env.MOCK || 'http://127.0.0.1:8077';
const opt = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ''; };
const LANG = opt('--lang') || 'fi', SHOTS = opt('--shots');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '\n      ' + String(x).split('\n').join('\n      ') : '')); if (!c) fails++; };

/* In the page: each visible text that its own language would still change.  Names (channels, groups, programmes,
   movies) are left out: a group the provider calls "News" is meant to stay so. */
function left() {
  const names = new Set();
  Library.groups().forEach((g) => { names.add(g.name); names.add(Library.groupName(g.id)); });
  Library.channels(Library.ALL).forEach((c) => names.add(Library.name(c)));
  const w = document.createTreeWalker(document.body, 4, null, false), out = new Set(); let n;
  while ((n = w.nextNode())) {
    const s = n.nodeValue.trim(), e = n.parentElement;
    if (!/[a-z]{2}/i.test(s) || /^(SCRIPT|STYLE)$/.test(e.nodeName) || names.has(s) || e.closest('[data-raw]')) continue;
    const r = e.getBoundingClientRect(), st = getComputedStyle(e);
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || st.visibility === 'hidden') continue;
    // A joined line ("Category  ·  12 movies") piece by piece, or one translated half would hide the other.
    if (s.split(/ {3,}| +· +/).some((p) => { p = p.trim(); return /[a-z]{2}/i.test(p) && !names.has(p) && I18n.t(p) !== p; })) out.add(s + '   [' + (e.id || e.className || e.nodeName) + ']');
  }
  return [...out];
}

const FILMS = [['The Lighthouse Keeper', 2025, 'Thriller'], ['Midnight Express Lane', 2024, 'Action'], ['Paper Planes', 2025, 'Comedy'], ['Iron Orchard', 2023, 'Drama'], ['Signal Lost', 2025, 'Drama']];

(async () => {
  const b = await chromium.launch(), errs = [];
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime(), settings: { lang: LANG } })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(2500);
  const ev = (f, a) => page.evaluate(f, a);
  const look = async (name, go, arg, ms) => {
    await ev(go, arg); await page.waitForTimeout(ms || 900);
    const l = await ev(left); ok(name + ': nothing left in English', !l.length, l.join('\n'));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name.replace(/[^a-z0-9]+/gi, '-') + '.png') });
  };

  await look('Movies on now, with nothing on', () => {
    Media.guideLookup = () => Promise.resolve({ miss: true });
    MediaStore.setTmdbToken('mock-user-token-123456789012345'); Movies.reset(); Views.switchTab('onnow');
  }, null, 2500);
  await look('Movies on now', (films) => {
    const by = {}; let n = 0;
    Media.guideLookup = (t) => { if (!(t in by)) { const f = films[n++ % films.length]; by[t] = { id: 'tmdb:' + n, title: f[0], year: String(f[1]), genre: f[2] }; } return Promise.resolve({ metadata: by[t] }); };
    Movies.reset(); Movies.poke(); Movies.scan();
  }, FILMS, 4000);
  await look('a movie\'s options', () => UI.press('red'));
  await ev(() => UI.close());
  await look('My media', ([films, mock]) => {
    const id = MediaStore.addSource({ type: 'dlna', name: 'NAS', control: 'http://127.0.0.1:9/ctl' });
    MediaStore.applyScan(id, { movies: films.map((f, n) => ({ id: 'd:/' + n + '.mkv', title: f[0], year: String(f[1]), file: n + '.1080p.mkv', size: 6e9, ext: 'mkv', info: ['1080p', 'H.264'], url: mock + '/movie/demo/demo/' + (5000 + n) + '.mp4' })) });
    MediaStore.movies(null).forEach((m, n) => MediaStore.setMetadata(m.id, { provider: '', title: m.title, year: m.year, genre: films[n][2], runtime: '1h 40m', plot: '' }));
    const all = MediaStore.movies(null); MediaStore.saveResume(all[0].id, 2700, 6700); MediaStore.toggleFavorite(all[1].id);
    Views.buildTabs(); setTimeout(() => Views.switchTab('media'), 900);
  }, [FILMS, MOCK], 3500);
  for (let i = 1; i <= 4; i++) await look('My media, row ' + i + ' down', () => UI.press('down'));
  await look('My media\'s menu', () => UI.press('red'));
  for (const [tab, name] of [['movies', 'Movies'], ['shows', 'Shows']]) {
    await look(name, (t) => { UI.close(); Views.switchTab(t); }, tab, 3000);
    ok(name + ' is the screen open', await ev(() => Views.tab) === tab);       // an unknown one opens the home screen, without a word
    await look(name + ', a row down', () => UI.press('down'));
    await look(name + ', its menu', () => UI.press('red'));
    await look(name + ', arranging', () => { UI.close(); UI.press('red'); const it = [].find.call(document.querySelectorAll('.modal .opt, .modal .item, .modal li, .modal .mi'), (x) => x.textContent.indexOf(I18n.t('Arrange shelves')) >= 0); if (it) it.click(); });
    await look(name + ', a title', () => { UI.press('back'); UI.press('ok'); }, null, 2500);
    await ev(() => { UI.press('back'); UI.press('back'); });
  }
  await look('guide', () => { UI.close(); Views.switchTab('guide'); }, null, 1500);
  await look('the guide on a group', () => { UI.press('left'); });
  // What the stylesheet writes itself ("Movie" in a cell, "selected" on a picked channel), and the colours' names.
  const drawn = await ev(() => {
    Store.settings.guideTint = true; Views.refreshLists(true);
    const d = document.createElement('div'); d.innerHTML = '<div class="gp mv"><span class="gs">x</span></div><div class="row picked"><span class="name">x</span></div>'; document.body.appendChild(d);
    const at = (q, w) => getComputedStyle(d.querySelector(q), w).content.replace(/["·\s]/g, '');
    const r = { movie: at('.gs', '::before'), picked: at('.name', '::after'), want: [I18n.t('Movie'), I18n.t('selected')] }; d.remove(); return r;
  });
  ok('the words the stylesheet writes are in the language', drawn.movie === drawn.want[0] && drawn.picked === drawn.want[1] && drawn.want[0] !== 'Movie', JSON.stringify(drawn));
  await look('the guide with its colours named', () => Views.refreshLists(true));
  // With a channel in the window: what's in it and how to open it, whatever the guide knows about the highlighted one.
  await ev(() => { Store.settings.guideOk = 'preview'; });
  for (let i = 0; i < 3 && !(await ev(() => !!document.querySelector('#guideDetail .gd-ok'))); i++) { await ev(() => UI.press('right')); await page.waitForTimeout(600); }      // from the side menu or the groups, onto a channel
  await ev(() => UI.press('ok')); await page.waitForFunction(() => !!Views.playing && !Views.full, null, { timeout: 15000 });
  for (const [name, wait] of [['no programme', true], ['the guide still loading', false]]) {
    await look('the guide with a channel in the window, ' + name, (w) => {
      Epg._was = Epg._was || Epg.request; Epg.request = () => w; UI.press('down');
    }, wait, 2500);
    const line = await ev(() => (document.querySelector('#guideDetail .gd-now') || {}).textContent || '');
    const hints = await ev(() => document.getElementById('hints').textContent);
    ok('the line for the window is there, in the language', !!line && !/In the window|watch it/.test(line), line);
    ok('and the button that watches it', !/ watch /.test(hints), hints);
  }
  await ev(() => { Epg.request = Epg._was; });
  await look('channels', () => { Store.settings.channelsTab = true; Views.buildTabs(); Views.switchTab('live'); }, null, 1500);
  await look('a channel\'s menu', () => { const c = Library.channels(Library.ALL)[3]; Views.chanMenu(c, c.g); });
  for (const t of await ev(() => [].map.call(document.querySelectorAll('.tab[data-tab]'), (x) => x.dataset.tab))) {
    if (/^(guide|live|movies|shows|media|onnow|settings)$/.test(t)) continue;
    await look('the ' + t + ' screen', (x) => { UI.close(); Views.switchTab(x); }, t, 2500);
  }
  await look('adding a playlist', () => { UI.close(); App.setup({}); }, null, 1500);
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all text on screen is translated');
  process.exit(fails ? 1 : 0);
})();
