/* The side menu opened while Movies or Shows still loads: the menu keeps the remote and its hints when the titles come
   in behind it, and ▶ goes back to the page as it is by then.  With the home, and with the category list.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/menu-while-loading.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  let slow = false, held = 0, broken = false;
  await page.route(/get_vod|get_series|\/vod[/?]/, async (r) => { if (slow) { held++; await new Promise((z) => setTimeout(z, 2000)); } if (slow && broken) return r.abort(); return r.continue().catch(() => {}); });
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const ev = (f, a) => page.evaluate(f, a), w = (ms) => page.waitForTimeout(ms), key = async (k) => { await page.keyboard.press(k); await w(250); };
  const look = () => ev(() => ({ open: document.body.classList.contains('nav-open'), tab: (document.querySelector('.tab.focus') || { getAttribute: () => '' }).getAttribute('data-tab'), hints: document.getElementById('hints').innerText,
    home: document.getElementById('viewVod').classList.contains('home-on'), spot: [].map.call(document.querySelectorAll('#viewVod .sel, #viewVod .focus'), (e) => { const row = e.closest('.media-shelf'); return (row ? [].indexOf.call(row.parentNode.children, row) + ':' + [].indexOf.call(e.parentNode.children, e) + ' ' : '') + e.textContent.slice(0, 30); }).join('|') + document.getElementById('vodHomeStage').style.transform, ctx: Keymap.context || '' }));
  // Opens [tab] with nothing kept, the menu at once, and waits for the titles to come in behind it.
  async function menuOver(tab) {
    await ev(() => Views.switchTab('guide')); await w(300);
    held = 0; slow = true;
    await ev((t) => { Vod.reset(true); Views.switchTab(t); }, tab); await w(250);
    await key('ArrowLeft'); if (!(await look()).open) await key('ArrowLeft');
    const early = await look(); await w(broken ? 6000 : 4500); slow = false;
    return early;
  }
  for (const [home, tab] of [[true, 'movies'], [true, 'shows'], [false, 'movies']]) {
    const n = (home ? 'home' : 'list') + ', ' + tab + ': ';
    await ev((h) => { Store.settings.vodHome = h; }, home);
    const early = await menuOver(tab), late = await look();
    ok(n + 'the menu opened while it loads', early.open && early.tab === tab && held > 0, [early, held]);
    ok(n + 'still open once the titles are in, with its own hints', late.open && late.hints === early.hints, [early.hints, late.hints]);
    await key('ArrowDown'); const down = await look();
    ok(n + 'Down moves the menu, not the page', down.open && down.tab && down.tab !== tab && down.spot === late.spot, [late, down]);
    await key('ArrowUp'); await key('ArrowRight'); const back = await look();
    ok(n + 'Right goes back to the page, with its hints', !back.open && back.home === home && back.hints !== early.hints, back);
    await key('ArrowRight'); await key('ArrowDown'); const moved = await look();
    ok(n + 'and the remote moves the page', !moved.open && moved.spot !== back.spot, [back, moved]);
  }
  // The titles don't come at all: the home gives way to the list behind the menu.
  await ev(() => { Store.settings.vodHome = true; }); broken = true;
  await menuOver('movies'); let s = await look();
  ok('titles that fail to load leave the menu alone too', s.open && s.tab === 'movies', s);
  await key('ArrowDown'); s = await look(); ok('Down still moves the menu', s.open && s.tab !== 'movies', s);
  await key('Enter'); s = await look(); ok('OK opens the screen chosen', !s.open && await ev(() => Views.tab) !== 'movies', s);
  ok('no script errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
