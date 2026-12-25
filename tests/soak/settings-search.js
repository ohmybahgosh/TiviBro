/* Search settings with the letters on the screen: typed with the arrows and OK alone, results as you type, into them
   and back, the Magic Remote, the TV's keyboard, and letters without marks in another language.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/settings-search.js          SHOTS=<folder> keeps screenshots */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html', SHOTS = process.env.SHOTS || '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  const ev = (f, a) => page.evaluate(f, a), wait = (t) => page.waitForTimeout(t), key = async (k) => { await page.keyboard.press(k); await wait(30); };
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  const at = () => ev(() => { const k = document.querySelector('.set-find .sp-k.sel'); return k && { r: +k.dataset.r, c: k.dataset.w ? k.dataset.w * 2 : +k.dataset.c, t: k.textContent }; });
  const text = () => ev(() => document.querySelector('.set-find .sp-text').textContent);
  const hits = () => ev(() => [...document.querySelectorAll('#setBody .opt.k-action')].map((e) => e.innerText.split('\n')[0]));
  const GRID = ['abcdef', 'ghijkl', 'mnopqr', 'stuvwx', 'yz1234', '567890'];
  // To a key and OK on it, with the arrows, as with a remote.
  const press = async (r, c) => {
    for (let i = 0; i < 30; i++) {
      const p = await at();
      if (!p) throw new Error('the letters lost the focus');
      if (p.r === r && p.c === c) break;
      await key(p.r < r ? 'ArrowDown' : p.r > r ? 'ArrowUp' : p.c < c ? 'ArrowRight' : 'ArrowLeft');
    }
    await key('Enter');
  };
  const type = async (w) => { for (const ch of w) { if (ch === ' ') { await press(6, 0); continue; } const r = GRID.findIndex((g) => g.includes(ch)); await press(r, GRID[r].indexOf(ch)); } await wait(300); };

  await ev(() => Views.switchTab('settings')); await wait(300);
  await ev(() => UI.press('yellow')); await wait(300);
  ok('Yellow shows the letters, on the first one, with no box over the page', (await at() || {}).t === 'a' && !(await ev(() => UI.modalOpen)), await at());
  const lay = await ev(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), p = q('.set-find'), k = q('.set-find .sp-keys'), t = q('#setNav .nav-title'), m = q('#setBody'), h = q('#hints'); return { under: p.top >= t.bottom, beside: p.right <= m.left, above: k.bottom <= h.top, cut: [...document.querySelectorAll('.set-find .sp-k')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) }; });
  ok('the letters fit: under the name, beside the results, above the hints, no key cut off', lay.under && lay.beside && lay.above && !lay.cut.length, lay);
  await shot('1-empty');
  await type('s');
  ok('one letter lists nothing yet', !(await hits()).length);
  await type('ub');
  let h = await hits();
  ok('settings are listed while typing, names that start with it first', h.length > 3 && /^sub/i.test(h[0]), h.slice(0, 5));
  ok('the focus stays on the letters', (await at() || {}).t === 'b' && await text() === 'sub');
  await shot('2-typing');
  await type('title size');
  ok('Space works, and narrows it down', (await hits())[0] === 'Subtitle size', await hits());
  await press(6, 2);
  ok('Delete takes one letter off', await text() === 'subtitle siz');
  await page.keyboard.down('Enter'); await wait(750); await page.keyboard.up('Enter'); await wait(250);
  ok('Delete held clears it', await text() === '' && !(await hits()).length, await text());

  await type('buffer');
  h = await hits();
  const p = await at(); for (let i = p.c; i <= 5; i++) await key('ArrowRight');
  await wait(100);
  ok('Right from the last letter goes to the first result', await ev(() => (document.querySelector('#setBody .opt.focus') || {}).innerText || '').then((t) => t.split('\n')[0] === h[0]) && !(await at()), h[0]);
  await shot('3-results');
  await key('ArrowDown'); await key('ArrowLeft');
  ok('Left goes back to the letters, on their near side', (await at() || {}).c === 5, await at());
  await key('ArrowRight'); await key('Escape');
  ok('Back from the results goes to the letters too', !!(await at()));
  await key('ArrowRight'); const want = await ev(() => document.querySelector('#setBody .opt.focus').innerText.split('\n')[0]);
  await key('Enter'); await wait(400);
  ok('OK opens the setting, and the letters are gone', await ev(() => document.querySelector('#setBody .opt.focus, #setBody .opt.here').innerText.split('\n')[0]) === want && !(await ev(() => document.querySelector('.set-find').offsetParent)), want);

  await ev(() => UI.press('yellow')); await wait(300);
  ok('the words are kept for next time', await text() === 'buffer');
  await page.mouse.move(5, 5); await page.click('.set-find .sp-k[data-w="1"]'); await wait(300);
  ok('the Magic Remote clicks a key', await text() === 'buffe', await text());
  await page.click('.set-find .sp-k[data-w="2"]'); await wait(300);
  await page.fill('#modal input', 'zzqx'); await page.keyboard.press('Enter'); await wait(400);
  ok('the TV\'s own keyboard still works', await text() === 'zzqx' && /No setting has that/.test(await ev(() => document.getElementById('setBody').innerText)));
  await key('ArrowRight'); await key('ArrowRight');
  ok('with nothing found the focus stays on the letters', !!(await at()));
  for (let i = 0; i < 8 && await at(); i++) await key('ArrowUp');
  ok('Up from the top row goes to the way back', !(await at()) && await ev(() => document.querySelector('#setNav .nav-back').classList.contains('on')));
  await key('ArrowDown');
  ok('...and Down to the letters again', !!(await at()));
  await key('Escape'); await wait(300);
  ok('Back leaves for the Settings home', await ev(() => document.getElementById('viewSettings').classList.contains('home')));

  // Letters without marks, in Finnish; and with a channel in the corner.
  await ev(() => I18n.set('fi')); await page.waitForFunction(() => I18n.lang() === 'fi', null, { timeout: 10000 }); await wait(1000);
  await ev(() => { Views.switchTab('guide'); Views.startChannel(Library.channels(Library.ALL)[2], true); });
  await page.waitForFunction(() => Player.playing, null, { timeout: 30000 }).catch(() => console.log('     (no channel in the corner: run scripts/demo/make-media.sh)'));
  await ev(() => Views.switchTab('settings')); await wait(800);
  await ev(() => UI.press('yellow')); await wait(300);
  ok('the keys follow a change of language', await ev(() => document.querySelector('.set-find [data-w="1"]').textContent === I18n.t('Delete') && I18n.t('Delete') !== 'Delete'));
  for (let i = 0; i < 4; i++) await press(6, 2);
  await type('aani');
  h = await hits();
  ok('"aani" finds "ääni"', h.length > 0 && h.some((t) => /ääni/i.test(t)), h);
  ok('no Finnish key is cut off', !(await ev(() => [...document.querySelectorAll('.set-find .sp-k')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).length);
  await shot('4-finnish');
  ok('no page errors', !errs.length, errs);
  await b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
