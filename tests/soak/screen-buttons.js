/* Buttons between screens (discussion #36):
   - Back from fullscreen to the guide gives the guide its own buttons again (a Hold Green set to Fullscreen there
     works at once, instead of Green's press running over and over);
   - a colour button's repeats don't press it again on the next screen;
   - Settings opened with Blue on Movies has two ways out: back to Movies, and All settings (the Settings home).
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/screen-buttons.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const ev = (f) => page.evaluate(f);
  const wait = 'new Promise((r) => setTimeout(r, 500))';

  // Fullscreen from the guide, then Back until it's left: the guide's buttons.
  const ctx = await ev(`(async () => {
    Views.switchTab('guide'); await new Promise((r) => setTimeout(r, 800));
    Views.startChannel(Library.channels('all')[0], false, Views.goFull); await new Promise((r) => setTimeout(r, 2500));
    for (let i = 0; i < 5 && document.body.classList.contains('full'); i++) { UI.press('back'); await ${wait}; }
    return [Views.tab, Keymap.context];
  })()`);
  ok('Back from fullscreen to the guide: the guide\'s own buttons', ctx[0] === 'guide' && ctx[1] === 'guide', JSON.stringify(ctx));

  // A held Green (repeats) with no hold of its own on the channel list: one press only.
  const held = await ev(`(async () => {
    Views.switchTab('live'); await ${wait};
    const was = Keymap.get('list', 'long:green'); Keymap.set('list', 'long:green', 'none');
    const down = (rep) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 404, which: 404, repeat: rep, bubbles: true }));
    down(false); await ${wait}; const after1 = Views.tab;
    down(true); await ${wait}; down(true); await ${wait};
    document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 404, which: 404, bubbles: true }));
    Keymap.set('list', 'long:green', was || 'none');
    return [after1, Views.tab];
  })()`);
  ok('a held Green presses once: its repeats don\'t press it on the next screen', held[0] === held[1], JSON.stringify(held));

  // Blue on Movies: back to Movies, or All settings.
  const s = await ev(`(async () => {
    Views.switchTab('movies'); await new Promise((r) => setTimeout(r, 1500));
    Settings.openFrom('vod'); await ${wait};
    const on = () => (document.querySelector('.set-nav .nav-back.on') || {}).textContent || '';
    const rows = [...document.querySelectorAll('.set-nav .nav-back')].map((e) => e.textContent);
    for (let i = 0; i < 4 && !/Movies/.test(on()); i++) UI.press('up');
    const top = on(); UI.press('down'); const second = on();
    UI.press('ok'); await ${wait};
    return { rows, top, second, home: !!document.querySelector('.set-home:not(.hidden)'), tab: Views.tab };
  })()`);
  ok('Blue on Movies: the list on the left has Movies and All settings', s.rows.length === 2 && /Movies/.test(s.rows[0]) && /All settings/.test(s.rows[1]), JSON.stringify(s.rows));
  ok('...▲ ▼ move between them', /Movies/.test(s.top) && /All settings/.test(s.second), JSON.stringify([s.top, s.second]));
  ok('...and All settings opens the Settings home, every section', s.home && s.tab === 'settings', JSON.stringify(s));
  const back = await ev(`(async () => {
    Views.switchTab('movies'); await new Promise((r) => setTimeout(r, 800));
    Settings.openFrom('vod'); await ${wait};
    for (let i = 0; i < 4 && !/Movies/.test((document.querySelector('.set-nav .nav-back.on') || {}).textContent || ''); i++) UI.press('up');
    UI.press('ok'); await ${wait}; return Views.tab;
  })()`);
  ok('...and ‹ Movies still goes back to Movies', back === 'movies', back);

  await b.close();
  ok('no page errors', !errs.length, errs.join(' | '));
  console.log(fails ? fails + ' failed' : 'all screen button checks passed');
  process.exit(fails ? 1 : 0);
})();
