/* The Sports screen when ESPN refuses the connection (many VPNs): the message, Try again and Rows and leagues by the
   remote alone, and the scores coming back by themselves once ESPN answers.  ESPN is stood in for here.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/sports-retry.js [--shots <folder>] */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const at = process.argv.indexOf('--shots'), SHOTS = at > 0 ? process.argv[at + 1] : '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
const side = (n, a, h) => ({ homeAway: h, score: '2', team: { id: a, displayName: n, shortDisplayName: n, abbreviation: a } });
const board = () => ({ events: [{ id: '9001', date: new Date().toISOString(), name: 'Ridge at Harbor', status: { type: { state: 'in', shortDetail: '2nd 10:00' } },
  competitions: [{ date: new Date().toISOString(), status: { type: { state: 'in', shortDetail: '2nd 10:00' } }, competitors: [side('Harbor Hawks', 'HAR', 'home'), side('Ridge Rams', 'RID', 'away')] }] }] });

(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  let up = false, asked = 0, epl = 0;
  // The page's own request sees no CORS header on a refusal ("Failed to fetch"); the helper sees the 403.
  await page.route(/espn\.com/, (r) => {
    asked++; if (/eng\.1/.test(r.request().url())) epl++;
    if (up === 'epl' ? /eng\.1/.test(r.request().url()) : up) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify((up === 'epl' ? /eng\.1/ : /nhl/).test(r.request().url()) ? board() : { events: [] }) });
    return /127\.0\.0\.1/.test(r.request().url()) ? r.fulfill({ status: 403, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }) : r.abort();
  });
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), w = (ms) => page.waitForTimeout(ms), key = async (k) => { await page.keyboard.press(k); await w(300); };
  const text = () => ev(() => document.getElementById('spEmpty').innerText), sel = () => ev(() => (document.querySelector('#spEmpty .sp-btn.sel') || {}).textContent || '');
  const refused = () => page.waitForFunction(() => /refuses this connection/.test(document.getElementById('spEmpty').innerText), null, { timeout: 15000 }).then(() => true, () => false);
  const games = (ms) => page.waitForFunction(() => document.querySelectorAll('#spStage .sp-card').length > 0, null, { timeout: ms }).then(() => true, () => false);

  await ev(() => { Store.settings.sportsLeagues = ['nhl', 'epl']; Views.switchTab('sports'); });
  ok('refused: the screen says so', await refused(), await text());
  await w(1000);
  ok('Try again is chosen', await sel() === 'Try again', await sel());
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sports-refused.png') });
  await key('ArrowRight'); ok('Right: Rows and leagues', await sel() === 'Rows and leagues', await sel());
  await key('Enter'); ok('OK on it opens them', await ev(() => UI.modalOpen)); await key('Escape'); await ev(() => { if (UI.modalOpen) UI.press('back'); }); await w(300);
  await key('ArrowLeft'); ok('Left: back on Try again', await sel() === 'Try again', await sel());
  let n = asked; await key('Enter'); ok('OK asks again, and still refused says so', await refused() && asked > n, [n, asked]);
  await w(2500);
  up = true; await key('Enter');
  ok('ESPN answers again: Try again brings the games', await games(8000), await text());

  // Refused again, and nobody presses anything.
  up = false;
  await page.reload(); await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await w(1500);
  await ev(() => { Store.settings.sportsLeagues = ['nhl', 'epl']; Views.switchTab('sports'); });
  await refused(); await w(2500);
  n = asked; await w(5000); ok('it isn\'t asked over and over', asked - n <= 2, asked - n);
  up = true;
  ok('and the games come by themselves within half a minute', await games(30000), await text());

  // One league down, a game on in the other: the other's scores go on coming.
  up = 'epl';
  await page.reload(); await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await w(1500);
  await ev(() => { Store.settings.sportsLeagues = ['nhl', 'epl']; Views.switchTab('sports'); });
  ok('one league refused: the other shows', await games(15000), await text()); await w(3000);
  const e0 = epl, all0 = asked; for (let i = 0; i < 55 && epl === e0; i++) await w(1000);
  ok('its scores are asked for again while the refused one is retried', epl > e0 && asked - all0 > epl - e0, [e0, epl, all0, asked]);
  ok('no script errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all Sports retry checks passed'); process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
