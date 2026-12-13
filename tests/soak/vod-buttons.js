/* Movies and Shows buttons (keymap.js contexts "vodhome" and "vod", discussion #36) and the Watched shelf.
   - Out of the box the colour buttons do what they always did (Yellow searches on the home, Green the lists).
   - A button set under Settings > Remote and buttons does its new action on the home and in the lists, and the
     bottom bar says so; the screen's button set follows the home and the lists, also after a movie.
   - Marking a movie watched puts it first on the Watched shelf.
   - Settings > Remote and buttons lists both screens.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/vod-buttons.js [--shots dir] */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const shots = process.argv.indexOf('--shots') > 0 ? process.argv[process.argv.indexOf('--shots') + 1] : '';
let fails = 0;
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), w = ms => page.waitForTimeout(ms);
  const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
  const shot = async (n) => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png') }); };
  const state = () => ev(() => ({ tab: Views.tab, home: document.getElementById('viewVod').classList.contains('home-on'), ctx: Keymap.context,
    sel: (document.querySelector('#vodHomeStage .media-tile.sel') || { getAttribute: () => '' }).getAttribute('aria-label'),
    shelves: [].map.call(document.querySelectorAll('#vodHomeStage .media-shelf h2'), (h) => h.textContent),
    hints: document.getElementById('hints').textContent, modal: !document.getElementById('modal').classList.contains('hidden') }));

  await ev(() => Views.switchTab('movies')); await w(2500);
  let s = await state();
  ok('Movies opens on the home, with the home\'s buttons', s.home && s.ctx === 'vodhome', s);
  ok('no Watched shelf before anything is watched', s.shelves.indexOf('Watched') < 0, s.shelves);
  await ev(() => UI.press('yellow')); await w(800);
  s = await state(); ok('out of the box Yellow searches', s.tab === 'search', s);
  await ev(() => Views.switchTab('movies')); await w(2000);

  // Yellow set to Watched or not on the home.
  await ev(() => Keymap.set('vodhome', 'yellow', 'vwatched')); await ev(() => UI.press('right')); await w(300);
  s = await state(); const title = s.sel;
  ok('the bottom bar says Yellow marks watched now', /Watched/.test(s.hints) && !/Search/.test(s.hints), s.hints);
  await ev(() => UI.press('yellow')); await w(800);
  s = await state();
  ok('Yellow marks it watched: a Watched shelf with it', s.shelves.indexOf('Watched') >= 0, s.shelves);
  const first = await ev(() => { const a = Vod.homeApi(); return (a.items(a.WATCHED)[0] || {}).name; });
  ok('...first on the Watched shelf', first && title && title.indexOf(first) >= 0, [first, title]);
  await shot('home-watched');

  // The lists' buttons.
  await ev(() => UI.press('green')); await w(600);
  s = await state(); ok('Green: the lists, with their buttons', !s.home && s.ctx === 'vod', s);
  await ev(() => { Keymap.set('vod', 'red', 'vmine'); UI.press('right'); }); await w(300);
  const mine = () => ev(() => { const a = Vod.homeApi(); return a.items(a.MY).length; });
  const m0 = await mine();
  await ev(() => UI.press('red')); await w(500);
  ok('Red set to My list adds the title', (await mine()) === m0 + 1, [m0, await mine()]);
  s = await state(); ok('...and no menu opened', !s.modal, s);
  await ev(() => Keymap.set('vod', 'long:yellow', 'vhome'));
  ok('a held button set here counts as held in the lists', await ev(() => Keymap.hasLong('yellow')));
  await ev(() => Keymap.set('vod', 'blue', 'none')); await w(100); await ev(() => UI.press('left')); await w(200);
  s = await state(); ok('a colour button set to Nothing leaves the bottom bar', !/Settings/.test(s.hints), s.hints);
  await ev(() => UI.press('blue')); await w(400);
  s = await state(); ok('...and does nothing', s.tab === 'movies', s);

  // Back home and through a movie: the home's buttons again.
  await ev(() => { Keymap.set('vod', 'green', 'vhome'); UI.press('green'); }); await w(800);
  s = await state(); ok('Green home again: the home\'s buttons', s.home && s.ctx === 'vodhome', s);
  await ev(() => UI.press('ok')); await w(2500);
  for (let i = 0; i < 4 && await ev(() => document.body.classList.contains('full')); i++) { await ev(() => UI.press('back')); await w(900); }
  s = await state(); ok('after a movie: the home, with its buttons', s.home && s.ctx === 'vodhome', s);

  // Settings > Remote and buttons.
  const heads = await ev(() => { Views.switchTab('settings'); return new Promise((r) => setTimeout(() => { Settings.section('remote'); setTimeout(() => r(document.getElementById('viewSettings').textContent), 800); }, 600)); });
  ok('Settings lists the Movies and Shows home and lists', /Movies and Shows home/.test(heads) && /Movies and Shows lists/.test(heads), heads.slice(0, 300));
  await shot('settings-remote');

  await ev(() => { Keymap.reset('vod'); Keymap.reset('vodhome'); });
  ok('no page errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' failed' : 'all Movies and Shows button checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
