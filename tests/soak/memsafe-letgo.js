/* A TV short of memory (issues #309, #310: a 1 GB TV closed on a 4K channel, and a minute after Shows loaded): a live
   channel starting lets go of big movie and show lists (Vod.letGo), Movies reads them again when opened, and a channel
   named 4K starts on the TV's own player (it falls back as usual when that fails).
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/memsafe-letgo.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP); await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), w = (ms) => page.waitForTimeout(ms);
  await ev(() => { Store.settings.memSafe = 'on'; Store.settings.letGoOver = 3; Store.saveSettings(); });
  await ev(() => Views.switchTab('movies')); await w(3000);
  const had = await ev(() => Vod.titleCount());
  ok('Movies loaded its list', had > 3, had);
  await ev(() => Views.switchTab('live')); await w(800);
  await ev(() => { const c = Library.channels(Library.ALL)[0]; Views.startChannel(c, false); }); await w(2500);
  const logs = await ev(() => Log.lines ? Log.lines().slice(-80).join('\n') : (Log.text ? Log.text() : ''));
  ok('a live channel lets the big lists go', /Let go of \d+ movies and shows/.test(logs), logs.slice(-500));
  ok('...and they still count', (await ev(() => Vod.titleCount())) >= had);
  await ev(() => Views.switchTab('movies')); await w(3000);
  ok('Movies reads them again when opened', await ev(() => Vod.allItems().length > 3));
  await ev(() => Views.switchTab('live')); await w(800);
  await ev(() => { const c = Object.assign({}, Library.channels(Library.ALL)[1]); c.n = 'RELAX ᵁᴴᴰ 3840P'; c.k = 'uhdtest'; Views.startChannel(c, false); }); await w(2500);
  const l2 = await ev(() => Log.lines ? Log.lines().slice(-40).join('\n') : (Log.text ? Log.text() : ''));
  ok('a 4K channel starts on the TV\'s own player', /A 4K channel on a TV short of memory/.test(l2) && /with native engine/.test(l2), l2.slice(-600));
  // Issue #405: the Built-in demuxer chosen in Settings' Player engine wins over the 4K rule.
  await ev(() => { Store.settings.engine = 'mse'; Store.saveSettings(); });
  await ev(() => { const c = Object.assign({}, Library.channels(Library.ALL)[3]); c.n = 'Be-in Sport 2 4K'; c.k = 'uhdtest3'; Views.startChannel(c, false); }); await w(2500);
  const l4 = await ev(() => Log.lines ? Log.lines().slice(-20).join('\n') : (Log.text ? Log.text() : ''));
  const l4b = l4.split('Be-in Sport 2 4K').slice(1).join('');
  ok('...unless the Player engine is the Built-in demuxer', !/A 4K channel on a TV short of memory/.test(l4b) && !/with native engine/.test(l4b), l4.slice(-500));
  await ev(() => { Store.settings.engine = 'auto'; Store.saveSettings(); });
  await ev(() => { Store.settings.memSafe = 'off'; Store.saveSettings(); });
  await ev(() => { const c = Object.assign({}, Library.channels(Library.ALL)[2]); c.n = 'Movies 4K'; c.k = 'uhdtest2'; Views.startChannel(c, false); }); await w(2000);
  const l3 = await ev(() => Log.lines ? Log.lines().slice(-20).join('\n') : (Log.text ? Log.text() : ''));
  ok('...but not on a TV with memory to spare', !/A 4K channel on a TV short of memory/.test(l3.split('Movies 4K').pop()), l3.slice(-400));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all memory-safe checks passed');
  process.exit(fails ? 1 : 0);
})();
