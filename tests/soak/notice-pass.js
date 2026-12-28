/* A notice card the TV brings up by itself ("Still starting: <channel>", views.js slowAsk) lets CH +/- through
   (D500): the card closes and the next channel starts, as without it.  Other buttons still answer the card.
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/notice-pass.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 5, null, { timeout: 30000 });
  await page.evaluate(() => { const c = Library.channels(Library.ALL)[0]; Views.startChannel(c, false, function () { Views.goFull(); }); });
  await page.waitForTimeout(3000);
  const name = () => page.evaluate(() => Player.current && Player.current.n);
  const open = () => page.evaluate(() => UI.menu('Still starting: test', [{ label: 'Keep trying', action: function () { window.__kept = 1; } }], null,
    { notice: true, pass: ['chup', 'chdown'], onPass: function () { window.__passed = (window.__passed || 0) + 1; } }));
  const n0 = await name();
  await open();
  ok('the card is up', await page.evaluate(() => UI.modalOpen));
  await page.evaluate(() => UI.press('chup')); await page.waitForTimeout(2500);
  ok('CH + closes the card', !(await page.evaluate(() => UI.modalOpen)));
  ok('...and goes to another channel', (await name()) !== n0, n0 + ' -> ' + (await name()));
  ok('...telling the card it went', await page.evaluate(() => window.__passed === 1));
  await open();
  await page.evaluate(() => UI.press('ok')); await page.waitForTimeout(300);
  ok('OK still answers the card', await page.evaluate(() => window.__kept === 1 && !UI.modalOpen));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all notice checks passed');
  process.exit(fails ? 1 : 0);
})();
