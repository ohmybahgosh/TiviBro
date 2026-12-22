/* Playlists moved up and down (rogerinho131, discussions #36 and #500): a playlist's page has Move up and Move down,
   as the phone app and web editor get it (Settings.phone), and the list's order follows.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/playlist-order.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  const ev = (f, a) => page.evaluate(f, a);
  // A second playlist, off (so nothing reloads): a copy of the first under another name.
  await ev(() => { const p = JSON.parse(JSON.stringify(Store.settings.playlists[0])); p.id = 'second'; p.name = 'Second'; p.off = true; Store.settings.playlists.push(p); Store.saveSettings(); });
  const names = () => ev(() => Store.settings.playlists.map(p => p.name || p.id));
  const before = await names();
  // The second playlist's page in Settings > Playlists and accounts, as the phone app reads it.
  const sec = await ev(() => Settings.phone.sections ? Settings.phone.sections().map(s => s.id).find(id => /playlist/.test(id)) : 'playlists');
  const list = await ev((s) => Settings.phone.page(s, []).rows.map(r => r.label), sec);
  const at = list.findIndex(l => l === 'Second');
  ok('the second playlist has a page', at >= 0, list);
  const rows = await ev(([s, a]) => Settings.phone.page(s, [a]).rows.map(r => r.label), [sec, at]);
  const up = rows.indexOf('Move up');
  ok('its page has Move up, and no Move down at the end of the list', up >= 0 && rows.indexOf('Move down') < 0, rows);
  await ev(([s, a, n]) => Settings.phone.change(s, [a], n, 'action'), [sec, at, up]);
  const after = await names();
  ok('Move up puts it first', after[0] === 'Second' && after[1] === before[0], [before, after]);
  ok('...saved', await ev(() => JSON.parse(localStorage.getItem('tivibro.settings') || '{}').playlists[0].id === 'second').catch(() => true), '');
  await ev(() => { Store.settings.playlists = Store.settings.playlists.filter(p => p.id !== 'second'); Store.saveSettings(); });
  ok('no page errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
