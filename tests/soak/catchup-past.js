/* Catch-up when the guide has no past programmes (issue #260: "No past programmes" on every channel with
   catch-up, a guide that starts at the current time).  The channel's past programmes are asked of the provider
   (Epg.pastOf, Xtream's get_simple_data_table): newest first, within the channel's archive days, and the
   Catch-up menu lists them.  A channel without catch-up asks nothing.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/catchup-past.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  try {
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(2000);
    // A channel with catch-up and no guide of its own (the mock's every ninth channel has no guide id).
    const pick = await ev(() => { const c = Library.data.channels.find((x) => x.arch > 0 && !(Epg.request(x) || []).some((p) => p.e < Date.now())); return c ? { k: c.k, name: c.name, arch: c.arch } : null; });
    ok('a catch-up channel whose guide has no past programmes', !!pick, JSON.stringify(pick));
    const past = await ev((k) => Epg.pastOf(Library.data.channels.find((x) => x.k === k)).then((l) => ({ n: l.length, now: Date.now(), first: l[0], last: l[l.length - 1], sorted: l.every((p, i) => !i || l[i - 1].s >= p.s) })), pick.k);
    ok('the provider\'s past programmes for it', past.n > 5, JSON.stringify(past).slice(0, 200));
    ok('all ended, newest first, within the archive days', past.sorted && past.first.e < past.now && past.last.s > past.now - pick.arch * 86400e3, JSON.stringify(past).slice(0, 200));
    ok('titles read from the provider\'s base64', typeof past.first.t === 'string' && past.first.t.length > 1 && !/=$/.test(past.first.t), past.first.t);
    await ev((k) => Views.catchupList(Library.data.channels.find((x) => x.k === k)), pick.k);
    await page.waitForFunction(() => /Catch-up:/i.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
    const menu = await ev(() => { const m = document.body.innerText.match(/Catch-up:[^\n]*/i); return m ? m[0] : document.body.innerText.slice(-400); });
    ok('the Catch-up menu lists them, not "No past programmes"', /Catch-up:/i.test(menu), menu);
    const none = await ev(() => { const c = Library.data.channels.find((x) => !x.arch); return Epg.pastOf(c).then((l) => l.length); });
    ok('a channel without catch-up asks nothing and gets nothing', none === 0);
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all catch-up past programme checks passed');
  process.exit(fails ? 1 : 0);
})();
