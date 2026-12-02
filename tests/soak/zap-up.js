/* ▲ and ▼ full screen, set to change channels (the default): each press is a channel, both ways.  The info bar a
   channel change brings up used to take ▲ for the timeline on a channel with catch-up, so ▲ changed channels once and
   the second press landed on the timeline (reported on Reddit).  The bar opened with Info still gives ▲ the timeline.
     node tests/mock/mock_provider.js &      (on :8077)
     npm run serve &                         (app on :8078)
     node tests/soak/zap-up.js */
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
  const key = async (k, w) => { await page.keyboard.press(k); await page.waitForTimeout(w == null ? 900 : w); };
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // A channel with catch-up, in the middle of its group, with catch-up neighbours too.
  const k = await ev(() => { const l = Library.channels(Library.ALL); for (let i = 3; i < l.length - 3; i++) if (l[i].arch && l[i - 1].arch && l[i - 2].arch) return l[i].k; return ''; });
  ok('a channel with catch-up to start on', !!k, k);
  await ev((k) => new Promise((r) => Views.startChannel(Library.find(k), false, function () { Views.goFull(); r(); })), k);
  await page.waitForTimeout(1500);
  const at = () => ev(() => Views.playing && Views.playing.k);
  const k0 = await at();
  await key('ArrowUp'); const k1 = await at();
  await key('ArrowUp'); const k2 = await at();
  ok('▲ changes channel', k1 && k1 !== k0, k0 + ' ' + k1);
  ok('▲ again (the info bar still up from the first) changes channel again, not the timeline', k2 && k2 !== k1 && k2 !== k0, [k0, k1, k2].join(' '));
  await key('ArrowDown'); await key('ArrowDown');
  ok('▼ ▼ back where it started', (await at()) === k0, await at());
  // The bar opened on purpose: ▲ takes the timeline (the channel stays).
  await key('Escape', 400); await page.waitForTimeout(6000);
  const before = await at();
  await key('i', 600);
  const arch = await ev(() => !!(Views.playing && Views.playing.arch));
  await key('ArrowUp');
  ok('with the bar opened by Info, ▲ takes the timeline, the channel stays', !arch || (await at()) === before, before + ' ' + (await at()));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' zap check(s) failed' : 'all zap checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
