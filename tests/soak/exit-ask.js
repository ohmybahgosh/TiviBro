/* Exiting from the remote asks first (views.js askExit): on webOS 6 and later TiviBro hands Back to the TV
   (platformBack), which asks "Do you want to exit the app?"; on webOS 4 and 5, where that only goes to the
   home screen, TiviBro asks itself and closes only on Exit.
     node tests/soak/exit-ask.js      (mock provider on :8077, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  async function tv(chrome) {
    const ua = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + chrome + '.0.0.0 Safari/537.36 WebAppManager';
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, userAgent: ua });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(R.init({ time: Date.now() })[0]);
    await page.addInitScript(() => { window.__back = 0; window.__closed = 0; window.PalmSystem = Object.assign(window.PalmSystem || {}, { platformBack: () => { window.__back++; } }); window.close = () => { window.__closed++; }; });
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    return { page, ctx, errs, ev: (f) => page.evaluate(f) };
  }
  const modal = (t) => t.ev(() => { const m = document.getElementById('modal'); return m && !m.classList.contains('hidden') ? m.innerText : ''; });
  // How many times "Press Back again to exit" was shown, and where the viewer is.
  const count = (t) => t.ev(() => { window.__said = 0; const f = U.toast; U.toast = function (m) { if (/Press Back again to exit/.test(m)) window.__said++; return f.apply(this, arguments); }; });
  const said = (t) => t.ev(() => window.__said);
  const nav = (t) => t.ev(() => document.body.classList.contains('nav-open'));
  // webOS 25 (Chromium 120): the TV's own question.
  let t = await tv(120);
  await count(t);
  for (let n = 0; n < 3; n++) { await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(400); }
  ok('webOS 6 and later: no "Press Back again" of TiviBro\'s own, the TV\'s question is the second step', await said(t) === 0, await said(t));
  ok('webOS 6 and later: the next Back hands it to the TV, which asks', await t.ev(() => window.__back) === 1 && await t.ev(() => window.__closed) === 0 && !(await modal(t)));
  ok('and TiviBro keeps running if the viewer stays', await t.ev(() => Library.count() > 0 && !!document.querySelector('#viewGuide, #viewLive')));
  await t.ctx.close();
  // webOS 4 (Chromium 53 UA): TiviBro asks.
  t = await tv(53);
  await t.ev(() => Views.exitApp(true)); await t.page.waitForTimeout(200);
  ok('webOS 4 and 5: the first Back says press again', /Press Back again to exit/.test(await t.ev(() => document.getElementById('toast').textContent)));
  await t.page.waitForTimeout(2700);
  await t.ev(() => Views.exitApp(true)); await t.page.waitForTimeout(150); await t.ev(() => Views.exitApp(true)); await t.page.waitForTimeout(400);
  let m = await modal(t);
  ok('webOS 4 and 5: TiviBro asks Exit TiviBro?, Cancel picked', /Exit TiviBro\?/.test(m) && /Cancel/.test(m) && await t.ev(() => window.__back) === 0, m);
  await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(300);
  ok('Cancel stays', await t.ev(() => window.__closed) === 0 && !(await modal(t)));
  await t.ev(() => Views.exitApp(true)); await t.page.waitForTimeout(150); await t.ev(() => Views.exitApp(true)); await t.page.waitForTimeout(300);
  await t.page.keyboard.press('ArrowUp'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(500);
  ok('Exit closes', await t.ev(() => window.__closed) === 1);
  await t.ctx.close();
  // Only the menu bar of the home screen says it: nothing before it is the last step.
  for (const start of ['guide', 'live']) {
    t = await tv(53);
    if (start === 'live') { await t.ev(() => { Store.settings.startTab = 'live'; Views.buildTabs(); Views.switchTab('live'); }); await t.page.waitForTimeout(600); }
    await count(t);
    const press = async (k, ms) => { await t.page.keyboard.press(k); await t.page.waitForTimeout(ms || 400); };
    let n = 0; while (!(await nav(t)) && n < 4) { await press('Escape', 2700); n++; }
    ok(start + ': Back to the groups and the menu says nothing', await nav(t) && await said(t) === 0, n + ' presses, said ' + await said(t));
    await press('Escape');
    ok(start + ': Back on the menu says it, once', await said(t) === 1 && !(await modal(t)), await said(t));
    if (process.env.SHOTS && start === 'guide') await t.page.screenshot({ path: process.env.SHOTS + '/exit-message.png' });
    await press('ArrowRight'); await press('Escape');
    ok(start + ': back on the screen, Back opens the menu again and asks nothing', await nav(t) && !(await modal(t)), await modal(t));
    await t.page.waitForTimeout(2700); await press('Escape'); await press('Escape');
    ok(start + ': twice on the menu asks', /Exit TiviBro\?/.test(await modal(t)), await modal(t));
    await press('Enter');
    await press('ArrowDown'); await press('ArrowUp');
    ok(start + ': after Cancel the arrows move on the screen, not in the closed menu', !(await nav(t)) && await t.ev(() => !document.querySelector('.tab.focus')), await t.ev(() => (document.querySelector('.tab.focus') || {}).textContent));
    await t.page.waitForTimeout(2700); await t.ev(() => { window.__said = 0; });
    if (await nav(t)) await press('ArrowRight');
    n = 0; while (!(await nav(t)) && n < 6) { await press('ArrowLeft', 700); n++; }
    ok(start + ': Left to the menu says nothing', await nav(t) && await said(t) === 0, n + ' presses, said ' + await said(t));
    ok(start + ': no page errors', !t.errs.length, t.errs.join(' | '));
    await t.ctx.close();
  }
  // A TV busy for a moment (discussion #36): Back pressed four times (the groups, the menu, the message and one more) while nothing moves on screen.  The presses
  // arrive together once it's free; the ones made before "Press Back again to exit" showed don't close TiviBro.
  t = await tv(53);
  const busy = (ms) => t.page.evaluate((ms) => { setTimeout(() => { const e = Date.now() + ms; while (Date.now() < e) { /* busy */ } }, 0); }, ms);
  await busy(1500); await t.page.waitForTimeout(100);
  // Sent without waiting for each to be handled, the way a remote's presses queue up behind a busy page.
  const cdp = await t.ctx.newCDPSession(t.page);
  const key = (type) => cdp.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  const sent = [];
  for (let n = 0; n < 4; n++) { sent.push(key('keyDown'), key('keyUp')); await new Promise((r) => setTimeout(r, 120)); }
  await Promise.all(sent);
  await t.page.waitForTimeout(1800);
  const after = { m: await modal(t), toast: await t.ev(() => document.getElementById('toast').textContent), nav: await t.ev(() => document.body.classList.contains('nav-open')) };
  ok('Back presses made while the TV was busy don\'t close TiviBro: "Press Back again" shows', !/Exit TiviBro\?/.test(after.m) && /Press Back again to exit/.test(after.toast), JSON.stringify(after));
  await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(400);
  ok('a Back pressed once that shows is the second press: TiviBro asks', /Exit TiviBro\?/.test(await modal(t)), await modal(t));
  const late = await t.ev(() => (Log.lines ? Log.lines() : []).map((l) => l.msg || l).filter((l) => /Buttons waited/.test(l)));
  ok('the log says buttons waited, and how long', late.length === 1 && /up to \d+ ms/.test(late[0]), JSON.stringify(late));
  ok('no page errors', !t.errs.length, t.errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all exit checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
