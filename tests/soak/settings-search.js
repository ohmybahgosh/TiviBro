/* Search settings as you type, in the languages with letters of their own: names in Arabic, Hindi, Russian and
   Ukrainian are found, letters without marks find words with them, and names that start with the words come first.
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
  const hits = () => ev(() => [...document.querySelectorAll('#setBody .opt.k-action:not(.find-box)')].map((e) => e.innerText.split('\n')[0]));
  const BOX = '#setBody .find-box input';
  await ev(() => Views.switchTab('settings')); await wait(300);
  await ev(() => UI.press('yellow')); await wait(300);
  await shot('1-empty');
  await page.keyboard.type('sub'); await wait(400);
  let h = await hits();
  ok('names that start with the words come first', h.length > 3 && h.slice(0, 4).every((t) => /^sub/i.test(t)), h.slice(0, 5));
  await shot('2-typing');
  await key('ArrowDown'); await wait(200);
  await shot('3-results');
  // Each language in turn, a change of language a moment after a search included.
  for (const [code, word, name] of [['fi', 'aani', 'Audio track'], ['ar', 'ترجمة', 'Subtitle size'], ['ru', 'субтит', 'Subtitle size'], ['uk', 'субтит', 'Subtitle size'], ['hi', 'सबटाइटल', 'Subtitle size'], ['pl', 'glosnosc', ''], ['tr', 'altyazi', 'Subtitle size']]) {
    await ev((c) => I18n.set(c), code); await page.waitForFunction((c) => I18n.lang() === c, code, { timeout: 10000 }); await wait(300);
    await ev(() => UI.press('yellow')); await wait(200);
    await page.fill(BOX, word); await wait(400);
    h = await hits();
    const want = name ? await ev((n) => I18n.t(n), name) : '';
    ok(code + ': "' + word + '" finds ' + (want || 'a setting'), want ? h.includes(want) : h.length > 0, { want, h: h.slice(0, 6) });
    if (code === 'fi' || code === 'ar') await shot('4-' + code);
  }
  await page.fill(BOX, 'dns'); await wait(400);
  ok('the English name still works in another language', (await hits()).length > 0);
  ok('no page errors', !errs.length, errs);
  await b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
