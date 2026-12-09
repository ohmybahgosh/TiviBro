/* Multiview with four boxes (multiview.js): Green goes from two boxes to four and back, a third channel added makes
   it four by itself, ◀ ▶ ▲ ▼ move around the 2x2 grid, and back to two waits until only two channels are left.
   Each other box shows the helper's moving pictures (an Android box: videos of their own, android-tv.js).
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/multiview-four.js [--shots dir] */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const i = process.argv.indexOf('--shots'), SHOTS = i > 0 ? process.argv[i + 1] : '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0 && Net.port, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  // The boxes as the page draws them: how many, which are filled, where they are, which is selected.
  // Green opens the layout menu: the layout named n picked in it.
  const layoutTo = async (n) => { await page.keyboard.press('KeyG'); await page.waitForTimeout(400); await ev((x) => { const el = Array.from(document.querySelectorAll('#modal:not(.hidden) #modalBody > div')).find((d) => d.textContent.indexOf(x) === 0); if (el) el.click(); }, n); await page.waitForTimeout(600); };
  const boxes = () => ev(() => Array.from(document.querySelectorAll('#mv .mv-box')).map((el) => ({ empty: el.classList.contains('empty'), on: el.classList.contains('on'), main: el.classList.contains('main'), x: parseInt(el.style.left, 10), y: parseInt(el.style.top, 10), w: parseInt(el.style.width, 10) })));
  try {
    const chans = await ev(() => Library.channels(Library.ALL || 'all').slice(0, 5).map((c) => c.k));
    await ev((k) => new Promise((res) => Views.startChannel(Library.find(k[0]), false, () => { Views.goFull(); res(); })), chans);
    await page.waitForFunction(() => Player.playing, null, { timeout: 30000 });
    await ev((k) => Multiview.start(Library.find(k[0]), [Library.find(k[1])]), chans);
    await page.waitForFunction(() => Multiview.open, null, { timeout: 15000 }); await page.waitForTimeout(800);
    let bx = await boxes();
    ok('opens with two boxes, both filled, the first with sound', bx.length === 2 && !bx[0].empty && !bx[1].empty && bx[0].main, JSON.stringify(bx));
    const hints = await ev(() => document.querySelector('#mv .mv-hints').textContent);
    ok('the hints offer the layouts on Green', /Layout/.test(hints), hints);

    // Green: four boxes, the two channels kept, two empty.
    // Green: the layouts, the one in use ticked.
    await page.keyboard.press('KeyG'); await page.waitForTimeout(400);
    const menu = await ev(() => Array.from(document.querySelectorAll('#modal:not(.hidden) #modalBody > div')).map((x) => x.textContent.trim()));
    ok('Green lists the four layouts', ['Side by side', 'Picture in picture', 'One big, two small', 'Four boxes'].every((n) => menu.some((m) => m.indexOf(n) === 0)), JSON.stringify(menu));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    // Picture in picture: the first box fills the screen, the second is small in the bottom right corner over it.
    await layoutTo('Picture in picture');
    bx = await boxes();
    ok('picture in picture: the box with sound fills the screen, the other small in the corner', bx.length === 2 && bx[0].main && bx[0].w === 1920 && bx[1].w < 700 && bx[1].x > 1200 && bx[1].y > 600, JSON.stringify(bx));
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
    ok('...▶ moves to the small box', (await boxes())[1].on);
    const before = await ev(() => Multiview._boxes());
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const after = await ev(() => Multiview._boxes());
    bx = await boxes();
    ok('...OK on the small box swaps its channel into the big one, with the sound', after[0] === before[1] && after[1] === before[0] && bx[0].main && bx[0].on, JSON.stringify({ before, after }));
    // One big, two small: the big box on the left, two stacked on the right.
    await layoutTo('One big, two small');
    bx = await boxes();
    ok('one big, two small: a big box on the left and two stacked on the right', bx.length === 3 && bx[0].w > bx[1].w * 1.5 && bx[1].x === bx[2].x && bx[2].y > bx[1].y && bx[1].x > bx[0].x + bx[0].w - 2, JSON.stringify(bx));
    await layoutTo('Four boxes');
    bx = await boxes();
    ok('Green: four boxes in a 2x2 grid, the channels kept, two empty', bx.length === 4 && bx.filter((x) => !x.empty).length === 2 && bx[0].y === bx[1].y && bx[2].y === bx[3].y && bx[0].x === bx[2].x && bx[2].y > bx[0].y, JSON.stringify(bx));
    await shot('mv-four');

    // The demo login allows two connections: a third channel from it is refused at once, with the reason.
    const said = await ev((k) => { const t = U.toast, out = []; U.toast = (m) => out.push(String(m)); Multiview.add(Library.find(k[2])); U.toast = t; return out.join(' | '); }, chans);
    ok('a login allowing two connections: a third channel from it is refused, saying why', /allows 2 connections/.test(said) && (await boxes()).filter((x) => !x.empty).length === 2, said);
    // A login allowing four: a third channel from the quick menu's Watch in Multiview fills a box, a fourth too.
    await ev((k) => { Library.__maxConn = Library.maxConn; Library.maxConn = () => 4; Multiview.add(Library.find(k[2])); Multiview.add(Library.find(k[3])); }, chans); await page.waitForTimeout(800);
    bx = await boxes();
    ok('a third and fourth channel fill the empty boxes', bx.length === 4 && bx.every((x) => !x.empty), JSON.stringify(bx));
    const tiles = await ev(() => document.querySelectorAll('#mv .mv-box .mv-pic').length);
    ok('...each box without sound shows moving pictures', tiles === 3, tiles);

    // Moving around the grid: down from the first box is the third.
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
    bx = await boxes();
    ok('▼ moves to the box below', bx[2].on && !bx[0].on, JSON.stringify(bx.map((x) => x.on)));
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
    bx = await boxes();
    ok('▶ moves to the box beside it', bx[3].on, JSON.stringify(bx.map((x) => x.on)));

    // Hold OK: the box's menu.  Sound from this box moves the sound there (the remote without colour buttons).
    await page.keyboard.down('Enter'); await page.waitForTimeout(800); await page.keyboard.up('Enter'); await page.waitForTimeout(400);
    const items = await ev(() => Array.from(document.querySelectorAll('#modal:not(.hidden) #modalBody > div')).map((x) => x.textContent.trim()));
    ok('Hold OK opens the box\'s menu', items.some((x) => /Sound from this box/.test(x)) && items.some((x) => /Take it out/.test(x)), JSON.stringify(items));
    await ev(() => { const el = Array.from(document.querySelectorAll('#modal:not(.hidden) #modalBody > div')).find((x) => /Sound from this box/.test(x.textContent)); if (el) el.click(); });
    await page.waitForTimeout(500);
    bx = await boxes();
    ok('...Sound from this box gives that box the sound', bx[3].main && !bx[0].main, JSON.stringify(bx.map((x) => x.main)));

    // Back to two refused while four are filled; after taking two out (Yellow), Green goes back to two.
    await layoutTo('Side by side');
    ok('Side by side with four channels stays at four (take channels out first)', (await boxes()).length === 4);
    await page.keyboard.press('KeyY'); await page.waitForTimeout(400);
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200);
    await page.keyboard.press('KeyY'); await page.waitForTimeout(400);
    bx = await boxes();
    ok('Yellow takes two out', bx.filter((x) => !x.empty).length === 2, JSON.stringify(bx));
    await layoutTo('Side by side');
    bx = await boxes();
    ok('then Side by side: two boxes, the box with sound first', bx.length === 2 && bx.every((x) => !x.empty) && bx[0].main, JSON.stringify(bx));
    await ev(() => { Multiview.close(false); Library.maxConn = Library.__maxConn; });
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all four-box Multiview checks passed');
  process.exit(fails ? 1 : 0);
})();
