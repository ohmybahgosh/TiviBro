/* A provider that cuts off its whole movie list but answers one category at a time (issue #485): Movies still
   opens, with the categories, and a category's movies come when it's opened.
     MOCK_CUT_VOD=1 node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/vod-by-category.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  const ev = (f, a) => page.evaluate(f, a), w = ms => page.waitForTimeout(ms);
  const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
  await page.waitForFunction(() => Vod.offered().indexOf('movie') >= 0, null, { timeout: 30000 }); await w(2000);
  await ev(() => Views.switchTab('movies'));
  ok('Movies opens', await ev(() => Views.tab === 'movies'), await ev(() => Views.tab));
  // The whole list fails first (through the helper, then here), then the categories are read.
  let said = false;
  for (let i = 0; i < 60 && !said; i++) { await w(1000); said = await ev(() => Log.lines().some(l => /did not send its whole movie list/.test(l))); }
  ok('the cut-off movie list falls back to its categories', said, await ev(() => Log.lines().filter(l => /vod/.test(l)).slice(-4)));
  await w(1500);
  // The categories, then the first one's movies, as the list reads them (Vod._test.catList / itemsFor, with a category read in between).
  const cats = await ev(() => Vod._test.catList().map(c => String(c.id) + ':' + c.name));
  ok('the categories are listed', cats.filter(c => /^1\d\d:/.test(c)).length >= 2, cats);
  await ev(() => Vod._test.browseCat && Vod._test.itemsFor('100'));
  let n = 0;
  for (let i = 0; i < 20 && !n; i++) { await w(500); n = await ev(() => Vod._test.itemsFor('100').length); }
  ok('a category opened shows its movies', n > 0, { n, cats });
  ok('no page errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
