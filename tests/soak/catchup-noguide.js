/* Catch-up on a channel with no programmes anywhere (asked on r/tivibro: no guide for the channel, a provider with
   3 days of catch-up, and only seeking back a couple of hours reached it).  The Catch-up menu offers the days, then
   the hours, and an hour plays from the provider's catch-up, rolling into the next hour.  OK in the guide on a past
   time of such a channel plays from that time.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/catchup-noguide.js */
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
    const pick = await ev(() => { const c = Library.data.channels.find((x) => x.arch > 0 && !(Epg.request(x) || []).length); return c ? { k: c.k, arch: c.arch } : null; });
    ok('a catch-up channel with no guide', !!pick, JSON.stringify(pick));
    // The provider has no past programmes for it either.
    await ev(() => { Epg.pastOf = () => Promise.resolve([]); });
    await ev((k) => Views.catchupList(Library.data.channels.find((x) => x.k === k)), pick.k);
    await page.waitForFunction(() => /Yesterday/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    const days = await ev(() => document.body.innerText);
    ok('the menu offers the days to pick a time from', /Today/.test(days) && /Yesterday/.test(days) && /No programmes in the guide for this channel/.test(days), days.slice(-500));
    // Yesterday at 14:00, as the hours menu would play it.
    const t = await ev(() => { const d = new Date(); d.setHours(14, 0, 0, 0); return d.getTime() - 86400e3; });
    const seen = await ev(([k, tt]) => {
      const was = Source.catchupUrl, asked = [];
      Source.catchupUrl = function (c, s, e) { asked.push({ s, e }); return was.apply(this, arguments); };
      Views.catchupAt(Library.data.channels.find((x) => x.k === k), tt);
      return new Promise((r) => setTimeout(() => r({ asked, mode: Views.mode }), 3000));
    }, [pick.k, t]);
    ok('a block (2 hours unless set) plays from the provider\'s catch-up at that time', seen.mode === 'catchup' && seen.asked.length && seen.asked[0].s === t && seen.asked[0].e === t + 2 * 3600e3, JSON.stringify(seen));
    // D506: while catch-up plays, Red offers another time on the channel, and CH+ changes channel without Back to live.
    await ev(() => { UI.close(); Views.goFull(); }); await page.waitForTimeout(500);
    await ev(() => UI.press('red')); await page.waitForTimeout(400);
    const red = await ev(() => UI.menuLabels);
    ok('Red in catch-up: Catch-up… for another time', red.indexOf('Catch-up…') >= 0, JSON.stringify(red));
    await ev(() => UI.close()); await page.waitForTimeout(300);
    await ev(() => UI.press('chup')); await page.waitForTimeout(3500);
    const after = await ev((k) => ({ mode: Views.mode, k: Views.playing && Views.playing.k }), pick.k);
    ok('CH+ in catch-up: the next channel, live', after.mode === 'live' && after.k && after.k !== pick.k, JSON.stringify(after));
    // D506: a guide that starts this morning on a channel keeping 3 days: Pick a day and time reaches the days before.
    const gap = await ev((k) => {
      const c = Library.data.channels.find((x) => x.k === k), now = Date.now(), was = Epg.request;
      Epg.request = function (x) { return x === c ? [{ s: now - 3 * 3600e3, e: now - 2 * 3600e3, t: 'Morning show' }, { s: now - 2 * 3600e3, e: now - 3600e3, t: 'Midday show' }] : was.apply(this, arguments); };
      Views.catchupList(c); Epg.request = was;
      return UI.menuLabels;
    }, pick.k);
    ok('catch-up with only today\'s guide: Pick a day and time at the end', gap[0] === 'Midday show' && gap[gap.length - 1] === 'Pick a day and time', JSON.stringify(gap));
    await ev(() => UI.close());
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all catch-up without a guide checks passed');
  process.exit(fails ? 1 : 0);
})();
