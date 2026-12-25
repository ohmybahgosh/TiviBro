/* Catch-up the provider refuses (issue #539): ◀ on a live channel asks for its archive; the provider answers 404 to
   every time.  TiviBro goes back to live and says why, instead of an error saying the channel isn't sent, and ◀
   again on that channel stays live for a few minutes instead of asking again.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/catchup-refused.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  let asked = 0;
  // The provider's archive: nothing, every time (directly or through the helper).
  await page.route(/timeshift|utc=/, (r) => { asked++; r.fulfill({ status: 404, body: 'not found' }); });
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  try {
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(2000);
    const k = await ev(() => { const c = Library.data.channels.find((x) => x.arch > 0); Views.startChannel(c, false); return c.k; });
    await page.waitForTimeout(2500);
    await ev(() => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
    await ev(() => Views._rewindLive());
    ok('◀ on live: catch-up asked of the provider', await ev(() => Views.mode) === 'catchup' || asked > 0, { mode: await ev(() => Views.mode), asked });
    await page.waitForFunction(() => Views.mode === 'live', null, { timeout: 60000 }).catch(() => {});
    const after = await ev(() => ({ mode: Views.mode, err: !document.getElementById('vidError') || document.getElementById('vidError').classList.contains('hidden'), toasts: window.__toasts.slice() }));
    ok('refused: back to live', after.mode === 'live', after);
    ok('...saying the provider sent no catch-up for that time', after.toasts.some((t) => /didn't send catch-up for that time/.test(t)), after.toasts);
    ok('...with no error card', after.err, after);
    const n = asked;
    await ev(() => Views._rewindLive());
    await page.waitForTimeout(1500);
    const again = await ev(() => ({ mode: Views.mode, toasts: window.__toasts.slice(-3) }));
    ok('◀ again soon after: stays live, asks nothing', again.mode === 'live' && asked === n, { again, asked, n });
    ok('...and says the catch-up didn\'t answer', again.toasts.some((t) => /catch-up didn't answer a moment ago/.test(t)), again.toasts);
    await ev(() => Player.stop());
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
