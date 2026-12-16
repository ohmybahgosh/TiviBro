/* Search results as rows of cards (Settings > Appearance > Search, discussion #438): typed results come as a row for
   each part, the remote moves along and between rows, ▲ on the top row goes back to the filters, OK opens what's
   focused, and the setting off brings the list back.
     node tests/soak/search-rows.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const SHOTS = process.env.SHOTS || '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(250); } };
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await ev(() => { Store.settings.searchRows = true; Views.switchTab('search'); Search.query('news'); });
  await page.waitForTimeout(1500);
  const st = () => ev(() => ({ rows: !document.querySelector('.search-rows').classList.contains('hidden'), list: !document.querySelector('.search-list').classList.contains('hidden'),
    shelves: Array.from(document.querySelectorAll('.search-rows .media-shelf-title h2')).map((h) => h.textContent), sel: (document.querySelector('.search-rows .media-tile.sel .media-tile-title') || {}).textContent || '' }));
  let s = await st();
  ok('typed results come as rows, the list hidden', s.rows && !s.list && s.shelves.length >= 1, JSON.stringify(s));
  ok('a row for channels', s.shelves.indexOf('Channels') >= 0, JSON.stringify(s.shelves));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/rows1.png' });
  const first = s.sel;
  await key('ArrowDown');
  const s2 = await st();
  ok('▼ to the next row', s2.sel && s2.sel !== first, JSON.stringify([first, s2.sel]));
  const at = await ev(() => document.querySelector('.search-rows .media-tile.sel').getAttribute('data-i'));
  await key('ArrowRight');
  ok('▶ moves along the row', await ev(() => document.querySelector('.search-rows .media-tile.sel').getAttribute('data-i')) === String(+at + 1));
  await key('ArrowUp'); await key('ArrowUp');
  ok('▲ on the top row: back to the filters', await ev(() => !!document.querySelector('.schip.focus')));
  await key('ArrowDown');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/rows2.png' });
  // A filter on: a grid of channels.
  await ev(() => { Search.query('ne'); });
  await page.waitForTimeout(800);
  await ev(() => { document.querySelector('.schip[data-f="channels"]').click(); });
  await page.waitForTimeout(1200);
  s = await st();
  ok('one filter: a grid, four cards to a row', s.rows && await ev(() => document.querySelector('.search-rows .media-track').children.length === 4 && document.querySelectorAll('.search-rows .media-shelf-title').length === 1), JSON.stringify(s));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/rows3.png' });
  // OK on a channel plays it.
  await ev(() => { document.querySelector('.schip[data-f="all"]').click(); Search.query('news'); });
  await page.waitForTimeout(1200);
  await key('ArrowDown');
  const want = await ev(() => { const t = document.querySelector('.search-rows .media-tile.sel .media-tile-title'); return t && t.textContent; });
  await key('Enter');
  await page.waitForTimeout(2500);
  const playing = await ev(() => Player.current && (Library.name(Player.current) || Player.current.title));
  ok('OK plays what is focused', !!playing, JSON.stringify([want, playing]));
  await ev(() => { Views.stopAll && Views.stopAll(); Store.settings.searchRows = false; Views.switchTab('search'); Search.query('news'); });
  await page.waitForTimeout(1200);
  s = await st();
  ok('the setting off: the list again', !s.rows && s.list, JSON.stringify(s));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
  console.log('\nsearch rows: all passed');
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
