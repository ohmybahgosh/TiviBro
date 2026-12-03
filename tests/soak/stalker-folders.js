/* A big Stalker portal's categories (discussion #248).  A collection with folders (category 10 "Films" with Romance and
   Thriller) shows once in the list and opens to its own titles and its folders by their short names, with a row back
   and Back out of it.  A category opened as a full-screen poster wall reads past its newest 2,000 titles when you
   near the wall's end, as the list beside the categories does, and the wall grows, the same poster still focused.
   Show a group's channels: When you press OK (discussion #258) reads a category only on OK.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/stalker-folders.js        (starts its own mock portal) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const Mock = require('../mock/stalker_mock.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  // 2,100 titles: category 10 has 15, category 11 the other 2,085, 2,084 of them movies (more than one read of 2,000).
  const m = Mock.create({ mac: '00:1A:79:00:00:01', titles: 2100, folders: true });
  await new Promise((f) => m.server.listen(0, '127.0.0.1', f));
  const portal = 'http://127.0.0.1:' + m.server.address().port + '/stalker_portal/c/';
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  try {
    await page.waitForFunction(() => window.Library && Library.count() > 0 && Net.port, null, { timeout: 60000 });
    // The portal as the only playlist, browsed by category (portalBrowseOver: tests only), categories open as posters.
    const added = await ev((u) => WebEdit.run('addPlaylist', { type: 'stalker', name: 'Big portal', portal: u, mac: '00:1A:79:00:00:01' }).then((r) => String(r.msg), (e) => 'ERR ' + e.message), portal);
    const id = await ev(() => (Store.settings.playlists.find((x) => x.name === 'Big portal') || {}).id);
    await ev((i) => App.switchPlaylist(i), id);
    await page.waitForFunction(() => (Store.playlist.vod || {}).movies, null, { timeout: 30000 }).catch(() => {});
    ok('the portal is added', /Added "Big portal"/.test(added), added);
    await ev(() => {
      Store.settings.portalBrowseOver = 100; Store.settings.vodCatWall = true; Store.settings.vodHome = false;
      Store.settings.playlists.forEach((x) => { if (x.name !== 'Big portal') Store.detach(x.id); });
      localStorage.setItem('tivibro.vodCat.movie', '11');
      Vod.reset();
    });
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies'));
    // The collection: once in the list, then inside it its folders by their short names; Back comes out of it.
    const names = () => ev(() => Vod._test.withKind('movie', () => Vod._test.catList().map((c) => (c.subOf ? '>' : c.subUp ? '<' : '') + c.name)));
    await page.waitForFunction(() => Vod._test.withKind('movie', () => Vod._test.catList().some((c) => c.subOf)), null, { timeout: 60000 }).catch(() => {});
    let n = await names();
    ok('a collection with folders shows once, as a row that opens it', n.filter((x) => /Films/.test(x)).length === 1 && n.some((x) => x === '>Films') && !n.some((x) => /Romance|Thriller/.test(x)), JSON.stringify(n));
    await ev(() => { const l = Vod._test.withKind('movie', () => Vod._test.catList()); const i = l.findIndex((c) => c.subOf); localStorage.setItem('tivibro.vodSub.movie', l[i].subOf); Vod.reset(); });
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies')); await page.waitForTimeout(1500);
    n = await names();
    ok('inside it: a row back, the collection, then Romance and Thriller by their short names', n.some((x) => /^<.*Categories/.test(x)) && n.findIndex((x) => /^</.test(x)) < n.indexOf('Films') && n.indexOf('Romance') > 0 && n.indexOf('Thriller') > 0 && n.some((x) => /^Films$/.test(x)), JSON.stringify(n));
    for (let i = 0; i < 2 && (await names()).includes('Romance'); i++) { await ev(() => UI.press('back')); await page.waitForTimeout(800); }   // from the titles, Back goes to the categories first
    n = await names();
    ok('Back comes out of the collection', n.some((x) => x === '>Films') && !n.some((x) => x === 'Romance'), JSON.stringify(n));
    await ev(() => { localStorage.removeItem('tivibro.vodSub.movie'); localStorage.setItem('tivibro.vodCat.movie', '11'); Vod.reset(); });
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies'));
    await page.waitForFunction(() => Vod._test.curCat() === '11', null, { timeout: 60000 }).catch(() => {});
    ok('Movies opens on the big category', await ev(() => Vod._test.curCat()) === '11', await ev(() => Vod._test.curCat()));
    await page.waitForTimeout(1500);
    // OK on the category itself (the category list, not its titles) opens it as posters.
    await page.waitForTimeout(300);
    await ev(() => UI.press('left')); await page.waitForTimeout(500);
    await ev(() => UI.press('ok'));
    await page.waitForTimeout(3000);
    const head = () => ev(() => (document.getElementById('vodWallHead') || {}).textContent || '');
    await page.waitForFunction(() => /2,?00[01] movies/.test((document.getElementById('vodWallHead') || {}).textContent || ''), null, { timeout: 120000 }).catch(() => {});
    ok('the wall opens with the newest 2,000', /2,?00[01] movies/.test(await head()), await head());
    // To the end of the wall: the next ones are read and the wall grows.
    await ev(() => { for (let i = 0; i < 340; i++) UI.press('down'); });
    await page.waitForTimeout(1000);
    const focused = await ev(() => { const s = document.querySelector('#vodWall .sel'); return s ? s.textContent : ''; });
    await page.waitForFunction(() => /2,?084 movies/.test((document.getElementById('vodWallHead') || {}).textContent || ''), null, { timeout: 120000 }).catch(() => {});
    ok('near the end, the wall reads on and grows to all 2,084 (title 20 is a show)', /2,?084 movies/.test(await head()), await head());
    ok('the same poster stays focused', await ev(() => { const s = document.querySelector('#vodWall .sel'); return s ? s.textContent : ''; }) === focused);
    // Discussion #258: Show a group's channels: When you press OK.  Moving through the categories reads none of them;
    // OK reads and shows the one you're on.
    await ev(() => UI.press('back')); await page.waitForTimeout(800);             // the wall: back to the categories
    await ev(() => { Store.settings.groupsOnOk = true; localStorage.setItem('tivibro.vodCat.movie', '_my'); Vod.reset(); });
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies')); await page.waitForTimeout(1500);
    const reads = () => ev(() => Log.lines().map((l) => l.msg || l).filter((l) => /Category \S+: \d+/.test(l)).length);
    if (/OK\s+play/.test(await ev(() => document.body.innerText))) { await ev(() => UI.press('left')); await page.waitForTimeout(500); }   // to the categories
    const r0 = await reads();
    for (let i = 0; i < 4; i++) { await ev(() => UI.press('down')); await page.waitForTimeout(400); }
    await page.waitForTimeout(1500);
    ok('with When you press OK, moving through the categories reads none of them', (await reads()) === r0 && (await ev(() => Vod._test.curCat())) !== '_my', (await reads()) + ' vs ' + r0 + ' on ' + (await ev(() => Vod._test.curCat())));
    await ev(() => UI.press('ok'));
    await page.waitForFunction((n) => Log.lines().map((l) => l.msg || l).filter((l) => /Category \S+: \d+/.test(l)).length > n, r0, { timeout: 30000 }).catch(() => {});
    ok('...and OK reads the one you are on', (await reads()) > r0, await ev(() => Vod._test.curCat()));
    await ev(() => { Store.settings.groupsOnOk = false; });
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); m.server.close();
  console.log(fails ? fails + ' failed' : 'all Stalker folder checks passed');
  process.exit(fails ? 1 : 0);
})();
