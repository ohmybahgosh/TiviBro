/* Text size (Settings > Appearance > Text size, discussion #362): Large and Extra large are one scale for the
   guide, the channel list and the info bar; Small is smaller than Medium on the same screens (issue #570).
     node tests/mock/mock_provider.js &      (the demo provider on :8077)
     npm run serve &                         (app on :8078 and the dev relay)
     node tests/soak/text-size.js [--shots dir]
   Checks that each size is bigger than the one before, that the guide's rows are at least Bigger / Biggest, that
   channel rows don't overlap their text, that the guide's programmes fit beside the wider names, that narrow
   programmes show only their start time when the range won't fit, that the button hints all fit, and that the
   channel list over fullscreen video follows (#368). */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const i = process.argv.indexOf('--shots'), SHOTS = i > 0 ? process.argv[i + 1] : '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fails++; };

// Sizes and positions of what each size changes, read from the page.
function measure() {
  const px = (sel) => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
  Views.switchTab('live');
  const rows = [...document.querySelectorAll('#chanList .row')].filter((r) => r.offsetParent).slice(0, 6);
  const clash = rows.filter((r) => { const n = r.querySelector('.name'), s = r.querySelector('.sub'); if (!n || !s || !s.textContent) return false;
    const a = n.getBoundingClientRect(), b = s.getBoundingClientRect(), o = r.getBoundingClientRect(); return a.bottom > b.top + 1 || b.bottom > o.bottom + 1; }).length;
  const live = { name: px('#chanList .row .name'), sub: px('#chanList .row .sub'), clash: clash };
  Views.switchTab('guide');
  const ch = document.querySelector('.grow .gch'), gp = document.querySelector('.grow .gprogs');
  return { live: live, gname: px('.grow .gch .n'), gtitle: px('.gp .gt'), gtime: px('.gp .gs'), row: document.body.className.match(/gr-\w+/) ? document.body.className.match(/gr-\w+/)[0] : 'm',
    // How far the programmes run past their column's right edge (the guide's sums for the names' width and app.css agree: 0).
    gap: ch && gp ? Math.round(Math.max.apply(null, [...gp.querySelectorAll('.gp')].filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect().right)) - gp.getBoundingClientRect().right) : null,
    cut: [...document.querySelectorAll('.gp .gs')].filter((s) => s.offsetParent && s.scrollWidth > s.clientWidth + 2).map((s) => s.textContent).slice(0, 5),
    starts: [...document.querySelectorAll('.gp .gs')].filter((s) => s.offsetParent && /^\d+:\d\d[ap]m$/.test(s.textContent)).length };
}

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit' })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0 && Library.channels(Library.ALL).some((c) => Epg.hasId(Epg.guideId(c))), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const ev = (f, a) => page.evaluate(f, a);

  const m = {};
  for (const size of ['s', 'm', 'l', 'xl']) {
    await ev((sz) => { Store.settings.textSize = sz; Store.settings.guideRows = 'm'; Views.applyLook(); Guide.resize(); }, size);
    await page.waitForTimeout(1200);
    m[size] = await ev(measure);
    await page.waitForTimeout(800);
    await shot('text-' + size + '-guide');
    const cut = await ev(() => [...document.querySelectorAll('.hints')].filter((h) => h.offsetParent && h.scrollWidth > h.clientWidth + 2).map((h) => h.innerText.slice(0, 60)));
    ok(size + ': the button hints fit', !cut.length, cut);
    ok(size + ': channel names and their programme lines don\'t touch', m[size].live.clash === 0, m[size].live);
    ok(size + ': the guide\'s programmes fit beside the names, up to the screen\'s edge', m[size].gap !== null && m[size].gap <= 2, m[size].gap);
    ok(size + ': no programme time is cut off', !m[size].cut.length, m[size].cut);
  }
  ok('Large is bigger than Medium, Extra large bigger than Large', ['live.name', 'gname', 'gtitle', 'gtime'].every((k) => {
    const v = (s) => k.split('.').reduce((o, p) => o[p], m[s]); return v('l') > v('m') && v('xl') > v('l'); }), m);
  // Small is smaller than Medium on every list (issue #570: it looked the same).
  ok('Small is smaller than Medium', ['live.name', 'live.sub', 'gname', 'gtitle', 'gtime'].every((k) => {
    const v = (s) => k.split('.').reduce((o, p) => o[p], m[s]); return v('s') < v('m'); }), { s: m.s, m: m.m });
  ok('the guide rows are at least Bigger with Large text and Biggest with Extra large', m.l.row === 'gr-l' && m.xl.row === 'gr-xl', [m.l.row, m.xl.row]);
  ok('narrow programmes show only their start at Extra large', m.xl.starts > 0, m.xl.starts);

  // The info bar follows the scale too.
  await ev(() => { Store.settings.textSize = 'xl'; Views.applyLook(); const c = Library.channels(Library.ALL)[1]; Views.startChannel(c, false, Views.goFull); });
  await page.waitForTimeout(3500);
  await ev(() => UI.press('info')); await page.waitForTimeout(1000);
  const osd = await ev(() => { const e = document.querySelector('.osd-name'); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; });
  ok('the info bar\'s channel name is bigger at Extra large', osd > 50, osd);
  await shot('text-xl-osd');
  // The channel list over fullscreen video (#368) gets the same bigger rows, so names and their lines don't touch.
  await ev(() => { UI.press('back'); Views.runAction('list', 'player'); }); await page.waitForTimeout(1000);
  const ov = await ev(() => { const rows = [...document.querySelectorAll('#ovList .row')].filter((r) => r.offsetParent).slice(0, 6);
    return { n: rows.length, w: document.getElementById('overlay').getBoundingClientRect().width, name: rows[0] ? parseFloat(getComputedStyle(rows[0].querySelector('.name')).fontSize) : 0,
      clash: rows.filter((r) => { const a = r.querySelector('.name'), b = r.querySelector('.sub'); return a && b && b.textContent && a.getBoundingClientRect().bottom > b.getBoundingClientRect().top + 1; }).length,
      overlap: rows.slice(1).filter((r, i) => r.getBoundingClientRect().top < rows[i].getBoundingClientRect().bottom - 1).length }; });
  ok('the channel list over fullscreen video has the bigger rows at Extra large', ov.n > 0 && ov.name > 30 && ov.w > 1000 && !ov.clash && !ov.overlap, ov);
  await shot('text-xl-overlay');

  await ev(() => { Store.settings.textSize = 'm'; Views.applyLook(); });
  ok('no page errors', !errs.length, errs);
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
