/* Leaving the guide with a channel on: Settings and Search keep it in their corner unless "Keep the channel
   playing in Settings and Search" is off; Movies and Shows always stop it.
     node tests/soak/pip-keep.js      (mock provider on :8077, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  // Back to the guide with a channel playing in its corner, then on to screen t; says whether it still plays.
  const leaveTo = async (t) => {
    await ev(() => Views.switchTab('guide')); await page.waitForTimeout(600);
    await ev(() => Views.startChannel(Library.channels(Library.ALL)[3], false)); await page.waitForTimeout(2500);
    await ev((x) => Views.switchTab(x), t); await page.waitForTimeout(1500);
    return ev(() => !!Views.playing && [].some.call(document.querySelectorAll('video'), (v) => !v.paused && !!v.src));
  };
  ok('Settings keeps the channel by default', await leaveTo('settings'));
  ok('Search keeps it too', await leaveTo('search'));
  ok('Movies stops it', !(await leaveTo('movies')));
  ok('Shows stops it', !(await leaveTo('shows')));
  await ev(() => { Store.settings.pipKeep = false; });
  ok('switched off, Settings stops it', !(await leaveTo('settings')));
  ok('switched off, Search stops it', !(await leaveTo('search')));
  ok('the switch is in Settings > Playback', await ev(() => Settings.phone.page('playback', []).rows.some((r) => r.label === 'Keep the channel playing in Settings and Search')));
  await ev(() => { delete Store.settings.pipKeep; });
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failures' : 'all corner-picture checks passed');
  process.exit(fails ? 1 : 0);
})();
