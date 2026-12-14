/* Crashes get reported (alpha 24 closed over and over on a C2 and nothing said so).
     node tests/soak/crash-report.js      (mock provider on :8077, npm run serve)
   webOS closes an app that runs out of memory without an error, so the app keeps a marker of what it
   is doing.  A session that ends with the marker still open is a crash: the next start asks to report
   it, says what it was doing, and the report carries that.  A normal exit asks nothing.  Test builds
   have Report a problem in the menu. */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const MOCK = process.env.MOCK || 'http://127.0.0.1:8077';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function start(state, init) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 1920, height: 1080 } }, state ? { storageState: state } : {}));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    if (init) await page.addInitScript(init);
    /* Every start runs the same version as the first (R.init's, from the newest tag): a start that ran the files'
       own 0.6.0 read the crash before as "TiviBro was updated" and let it go. */
    else await page.addInitScript((v) => { Object.defineProperty(window, 'TIVIBRO_VERSION', { get: () => v, set: () => {}, configurable: true }); }, R.DEMO_VERSION);
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
    return { ctx, page, ev: (f, a) => page.evaluate(f, a) };
  }
  const menuText = (ev) => ev(() => { const m = document.getElementById('modal'); return m && !m.classList.contains('hidden') ? m.innerText.replace(/\n+/g, ' | ') : ''; });

  // 1. A session that dies while loading a guide (as webOS does when memory runs out).
  const a = await start(null, R.init({ time: Date.now() })[0]);
  await a.page.waitForTimeout(1500);
  await a.page.waitForFunction(() => Epg.status.at && !Epg.loading, null, { timeout: 60000 });
  await a.ev(() => Log.state('guide', 'loading the guide from iptv-epg.org (2 of 3), 45%'));
  await a.page.waitForTimeout(2500);
  const crashed = await a.ctx.storageState();             // the storage as it was when the app was killed
  await a.ctx.close();

  const c = await start(crashed);
  await c.page.waitForTimeout(5000);
  ok('the next start knows the last session closed unexpectedly', await c.ev(() => !!Log.unclean && Log.unclean.checked && /iptv-epg\.org/.test(Log.unclean.text)), await c.ev(() => JSON.stringify(Log.unclean)));
  const m = await menuText(c.ev);
  ok('it asks to report it, saying what it was doing', /closed unexpectedly/.test(m) && /Send a report now/.test(m) && /Report with my phone/.test(m) && /iptv-epg/.test(m), m);
  ok('the log says so too', await c.ev(() => Log.lines().some(l => /ERROR .*closed unexpectedly last time, while .*loading the guide from iptv-epg\.org/.test(l))));
  const rep = await c.ev(() => Diag.report().then(r => ({ facts: r.facts.map(f => f.join(': ')).join(' | '), log: /closed unexpectedly/.test(r.text) })));
  ok('the report carries it', /Last session: closed unexpectedly, while .*loading the guide/.test(rep.facts) && rep.log, rep.facts.slice(0, 300));
  // Send a report now: straight from the TV through the relay (the mock stands in for it).
  await c.ev(m => { Store.settings.relayConfig = m + '/relay.json'; }, MOCK);
  await c.page.keyboard.press('Enter');
  await c.page.waitForFunction(() => /Report sent/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  const sent = await (await fetch(MOCK + '/last-report')).json();
  ok('Send a report now sends it from the TV, no phone', await c.ev(() => /Report sent, thank you\.\s+It is issue #42/.test(document.body.innerText)) &&
    /closed unexpectedly/.test(sent.title) && sent.area === 'The guide' && /^# TiviBro problem report/.test(sent.log || '') && /iptv-epg/.test(sent.what) && /^\d+\.\d+\.\d+/.test(sent.version || ''), JSON.stringify(Object.assign({}, sent, { log: (sent.log || '').slice(0, 40) })));
  // Issue #408: an adult channel's name in a report's title leaves the TV as "(an adult channel)", like the log.
  await c.ev(() => Diag.sendNow('"Passion XXX" won\'t play', 'This channel will not play on this TV.', { area: 'Watching fullscreen (quick menu, info panel, zapping)', after: 'from the player\'s error' }));
  const adultSent = await (await fetch(MOCK + '/last-report')).json();
  ok('an adult channel\'s name stays out of the title', adultSent.title === '"(an adult channel)" won\'t play', adultSent.title);
  // Issue #256: Report a problem offers one press from the TV, or the phone.
  await c.ev(() => Diag.openReport()); await c.page.waitForTimeout(800);
  const two = await menuText(c.ev);
  ok('Report a problem offers to send it now from the TV, or with the phone', /Send a report now/.test(two) && /Report with my phone/.test(two), two);
  await c.page.keyboard.press('ArrowDown'); await c.page.keyboard.press('Enter'); await c.page.waitForTimeout(1500);
  const qr = await c.ev(() => document.body.innerText);
  ok('Report with my phone opens the Report a problem code', /Report a problem/.test(qr) && /Scan the code/.test(qr), qr.slice(0, 120));
  await c.ev(() => UI.close && UI.close());
  // Issue #256: with the network helper not running, the phone's report page can't open, so Report a problem
  // sends the report straight from the TV, saying why.
  await c.ev(() => { window.__port = Object.getOwnPropertyDescriptor(Net, 'port'); Object.defineProperty(Net, 'port', { get: () => 0, configurable: true }); Diag.openReport(); });
  await c.page.waitForTimeout(800);
  const nh = await menuText(c.ev);
  ok('without the helper, Report a problem offers to send it from the TV', /Send a report now/.test(nh) && /network helper is not running/.test(nh) && !/Scan the code/.test(nh), nh);
  await c.page.keyboard.press('Enter');
  await c.page.waitForFunction(() => /Report sent/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  const nhSent = await (await fetch(MOCK + '/last-report')).json();
  ok('...and sends it, with the log and what the helper last said', /network helper does not start/.test(nhSent.title) && /network helper is not running/.test(nhSent.what) && /^# TiviBro problem report/.test(nhSent.log || ''), JSON.stringify(Object.assign({}, nhSent, { log: (nhSent.log || '').slice(0, 40) })));
  await c.ev(() => { Object.defineProperty(Net, 'port', window.__port); UI.close && UI.close(); });
  // Asked once: a restart of this (healthy) session asks nothing.
  await c.ev(() => Log.closing());
  const fine = await c.ctx.storageState(); await c.ctx.close();
  const d = await start(fine);
  await d.page.waitForTimeout(5000);
  ok('a normal exit asks nothing next time', !(await d.ev(() => Log.unclean)) && !/closed unexpectedly/.test(await menuText(d.ev)), await menuText(d.ev));
  // Not crashes: the marker left open by an update, or by the TV restarting, asks nothing.
  const forge = (st, change) => { const o = JSON.parse(JSON.stringify(st)); o.origins.forEach(org => org.localStorage.forEach(kv => { if (kv.name === 'tivibro.alive') { const v = JSON.parse(kv.value); v.open = true; v.s = 'gone' + Math.random(); change(v); kv.value = JSON.stringify(v); } })); return o; };
  for (const [name, change, why] of [['an update', v => { v.v = '0.0.1-alpha.1'; }, /TiviBro was updated/], ['a TV restart', v => { v.boot = 1000; }, /the TV restarted/]]) {
    const e = await start(forge(crashed, change));
    await e.page.waitForTimeout(5000);
    ok('the session before ' + name + ' is not a crash', !(await e.ev(() => Log.unclean)) && !/closed unexpectedly/.test(await menuText(e.ev)) && await e.ev(w => Log.lines().some(l => new RegExp(w).test(l)), why.source), await menuText(e.ev));
    await e.ctx.close();
  }
  // A hidden error from a worker ("Script error.", no file or line) isn't a crash (issue #37).
  const hid = await d.ev(() => { window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.', filename: '', lineno: 0 })); return { crash: !!Log.lastCrash && /Script error/.test(Log.lastCrash.m), warned: Log.lines().some(l => /WARN .*An error inside a playback library/.test(l)) }; });
  ok('a hidden worker error is a warning, not a crash to report', !hid.crash && hid.warned, JSON.stringify(hid));
  // A test browser sends no reports, but a real TV does even when it says navigator.webdriver (webOS 6, issue #417).
  const tb = await d.ev(() => {
    const keep = Store.settings.relayConfig, wasSys = window.webOSSystem; delete Store.settings.relayConfig;
    const out = { plain: Diag._testBrowser() };
    window.webOSSystem = { identifier: 'app.tivibro.tv' }; out.tv = Diag._testBrowser();
    window.webOSSystem = { platformBack() {} }; out.fake = Diag._testBrowser();
    window.webOSSystem = wasSys; if (keep) Store.settings.relayConfig = keep;
    return out;
  });
  ok('a test browser sends no reports, a TV saying webdriver does', tb.plain === true && tb.tv === false && tb.fake === true, JSON.stringify(tb));
  // Test builds: Report a problem in the menu.
  await d.ev(() => { TIVIBRO_VERSION = '0.6.0-alpha.99'; Views.buildTabs(); });
  const tabs = await d.ev(() => [].slice.call(document.querySelectorAll('.tab .lbl')).map(x => x.textContent));
  ok('test builds have Report a problem in the menu', tabs.indexOf('Report a problem') >= 0, tabs.join(', '));
  await d.ctx.close();

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all crash report checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
