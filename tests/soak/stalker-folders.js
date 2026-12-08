/* A big Stalker portal's categories (discussion #248).  A collection with folders (category 10 "Films" with Romance and
   Thriller) shows once in the list and opens to its own titles and its folders by their short names, with a row back
   and Back out of it.  A category past its newest 2,000 titles reads the rest by itself while it's open and the
   remote rests (its count 2000+ until the portal has no more), and the poster wall shows them all.
   Show a group's channels: When you press OK (discussion #258) reads a category only on OK.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/stalker-folders.js        (starts its own mock portal; SHOTS=<dir> saves screenshots) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const Mock = require('../mock/stalker_mock.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  // 2,100 titles: category 10 has 15, category 11 the other 2,085, 2,084 of them movies (more than one read of 2,000).
  const opts = { mac: '00:1A:79:00:00:01', titles: 2100, folders: true }, m = Mock.create(opts);   // opts.pageMs: slower pages, set below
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
    // No "subscription ended" message over the screens (the mock portal's end date is in the past).
    await ev(() => { Store.settings.subWarnDays = 0; });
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
    // Left open, with the remote resting, it reads on by itself (discussion #248: no need to scroll to its end), its
    // count saying how many of the portal's it has (2001/2085) until the portal has no more.  It goes on while a
    // channel plays on another screen, and the corner chip says how far it has come.
    const count11 = () => ev(() => String((Vod._test.catList().find((c) => String(c.id) === '11') || {}).count));
    await page.waitForFunction(() => /[+/]/.test(String((Vod._test.catList().find((c) => String(c.id) === '11') || {}).count)), null, { timeout: 60000 }).catch(() => {});
    opts.pageMs = 900;                                           // the rest comes slowly, so it's read while the channel plays
    await page.waitForFunction(() => /\/2085$/.test(String((Vod._test.catList().find((c) => String(c.id) === '11') || {}).count)), null, { timeout: 30000 }).catch(() => {});
    ok('a category of the newest 2,000 says how many the portal has', /^200[01]\/2085$/.test(await count11()), await count11());
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/count.png' });
    await ev(() => Views.switchTab('live')); await page.waitForTimeout(500);
    await ev(() => new Promise((r) => Views.startChannel(Library.data.channels[0], false, r)));
    const chip = () => ev(() => (document.getElementById('activity') || {}).textContent || '');
    await page.waitForFunction(() => /Reading/.test((document.getElementById('activity') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/chip-live.png' });
    ok('while a channel plays, the corner says how far the category has been read', /Reading .*2,?001 of 2,?085 \(95%\)/.test(await chip()), await chip());
    // ...and goes on saying it for as long as the part is being read, the count keeping its total (they went away for
    // the whole of every read before, and it looked as if reading had stopped, discussion #248).
    await page.waitForTimeout(1500);
    ok('the note stays up while the part is read, and the count keeps its total', /Reading .*of 2,?085/.test(await chip()) && /\/2085$/.test(await count11()), (await chip()) + ' | ' + (await count11()));
    await page.waitForFunction(() => String((Vod._test.catList().find((c) => String(c.id) === '11') || {}).count) === '2084', null, { timeout: 120000 }).catch(() => {});
    ok('and it reads the rest while the channel plays: all 2,084, no "of" once the portal has no more', (await count11()) === '2084', await count11());
    await page.waitForFunction(() => !/Reading/.test((document.getElementById('activity') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
    ok('the chip goes when it is done', !/Reading/.test(await chip()), await chip());
    opts.pageMs = 0;
    await ev(() => Views.stopAll()); await ev(() => Views.switchTab('movies')); await page.waitForTimeout(1500);
    await page.waitForTimeout(500);
    // OK on the category itself (the category list, not its titles) opens it as posters.
    await page.waitForTimeout(300);
    await ev(() => UI.press('left')); await page.waitForTimeout(500);
    await ev(() => UI.press('ok'));
    await page.waitForTimeout(3000);
    const head = () => ev(() => (document.getElementById('vodWallHead') || {}).textContent || '');
    await page.waitForFunction(() => /2,?084 movies/.test((document.getElementById('vodWallHead') || {}).textContent || ''), null, { timeout: 120000 }).catch(() => {});
    ok('the wall opens with all 2,084 read (title 20 is a show)', /2,?084 movies/.test(await head()), await head());
    await ev(() => { for (let i = 0; i < 340; i++) UI.press('down'); });
    await page.waitForTimeout(1000);
    ok('the wall goes to its end', /2,?084 movies/.test(await head()) && !!(await ev(() => document.querySelector('#vodWall .sel'))));
    /* The corner note shows only for the category being read (discussion #248: a folder left while its portal total
       came in kept "Reading Comedy: 2,002 of 7,491" up for good over Settings, while another folder was being read). */
    const note = await ev(() => {
      const d = { catItems: { zz: new Array(2002).fill({}) }, catNext: { zz: 2002 }, catAll: { zz: 7491 }, p: { type: 'stalker' }, reading: 'other' };
      const has = () => Activity.list().some((t) => /7,?491/.test(t));
      Vod._test.readChip(d, 'movie', 'zz', true); const whileOther = has();
      d.reading = 'zz'; Vod._test.readChip(d, 'movie', 'zz', true); const whileItself = has();
      Vod._test.readChip(null, 'movie'); return { whileOther, whileItself, after: has() };
    });
    ok('the reading note is not shown for a folder while another one reads', !note.whileOther, JSON.stringify(note));
    ok('...but is while it reads itself, and goes when reading stops', note.whileItself && !note.after, JSON.stringify(note));
    // Discussion #258: Show a group's channels: When you press OK.  Moving through the categories reads none of them;
    // OK reads and shows the one you're on.
    await ev(() => UI.press('back')); await page.waitForTimeout(800);             // the wall: back to the categories
    await page.waitForTimeout(4000);                                             // the last save of what was read (it waits for the remote to rest)
    /* Discussion #248: started again (a restart or an update), a category read to its end is kept with where its
       reading got to: it isn't read again from its newest 2,000, and its count has no "+" (nothing more to come). */
    await ev(() => { window.__again = 0; const info = Log.info; Log.info = function (a, m) { if (/^Category 11: /.test(String(m)) && !/kept on the TV/.test(String(m))) window.__again++; return info.apply(this, arguments); }; });
    await ev(() => Vod.reset());
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies')); await page.waitForTimeout(8000);
    const again = await ev(() => ({ reads: window.__again, row: (Vod._test.catList().find((c) => String(c.id) === '11') || {}).count }));
    ok('after a restart, a category read to its end is not read again', again.reads === 0 && String(again.row) === '2084', JSON.stringify(again));
    /* Discussion #248 ("after update again old scanning lost"): the playlist loaded again, at the start when it's due or
       on its schedule, used to throw every category read away.  They stay; only the category list is read again. */
    await ev(() => { window.__again = 0; Vod.reset(true); });
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies')); await page.waitForTimeout(3000);
    const fresh = await ev(() => ({ reads: window.__again, row: (Vod._test.catList().find((c) => String(c.id) === '11') || {}).count }));
    ok('after the playlist loads again, a category read is still there, not read again', fresh.reads === 0 && String(fresh.row) === '2084', JSON.stringify(fresh));
    // Search on a big portal asks the portal too: a film in a category never opened here is found (discussion #248).
    const found = await ev(() => Vod.findRemote('portal title 7').then((l) => l.filter((x) => x.kind === 'movie').map((x) => x.it.name)));
    ok('Search finds a film from a category never read, through the portal\'s own search', found.indexOf('Portal Title 7') >= 0, JSON.stringify(found.slice(0, 5)));
    // Starting again with no categories kept from before (the ones read above would otherwise need no reading).
    await ev(() => { Store.settings.groupsOnOk = true; localStorage.setItem('tivibro.vodCat.movie', '_my'); return Store.bigSet('vodbrowse:' + String(Store.playlist.id).replace(/[^A-Za-z0-9_-]/g, '') + ':movie', null); });
    await ev(() => Vod.reset());
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
    await ev(() => Views.switchTab('movies')); await page.waitForTimeout(1500);
    await page.waitForFunction(() => Vod._test.catList().some((c) => String(c.id) === '11') && /OK|Categories/.test(document.body.innerText), null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(1500);
    // Category reads counted as they're logged (the log keeps only its newest lines, so counting them there drifts).
    await ev(() => { window.__reads = 0; const info = Log.info; Log.info = function (a, m) { if (/^Category \S+: \d+/.test(String(m))) window.__reads++; return info.apply(this, arguments); }; });
    const reads = () => ev(() => window.__reads);
    if (/OK\s+play/.test(await ev(() => document.body.innerText))) { await ev(() => UI.press('left')); await page.waitForTimeout(500); }   // to the categories
    const r0 = await reads();
    // Down to a category not read yet (its count still empty), reading none on the way.
    const unread = () => ev(() => { const c = Vod._test.catList().find((x) => String(x.id) === Vod._test.curCat()); return !!c && !/^[@_]/.test(String(c.id)) && c.count === ''; });
    for (let i = 0; i < 12 && !(await unread()); i++) { await ev(() => UI.press('down')); await page.waitForTimeout(400); }
    await page.waitForTimeout(1500);
    ok('a category not read yet is found', await unread(), await ev(() => Vod._test.curCat()));
    ok('with When you press OK, moving through the categories reads none of them', (await reads()) === r0 && (await ev(() => Vod._test.curCat())) !== '_my', (await reads()) + ' vs ' + r0 + ' on ' + (await ev(() => Vod._test.curCat())));
    await ev(() => UI.press('ok'));
    await page.waitForFunction((n) => window.__reads > n, r0, { timeout: 120000 }).catch(() => {});
    ok('...and OK reads the one you are on', (await reads()) > r0, await ev(() => Vod._test.curCat()));
    await ev(() => { Store.settings.groupsOnOk = false; });
    // Shows on a portal with no shows of its own (discussion #248): its movie collection "Films" is in one folded
    // Probably movies row at the end ("More films" has a show, title 20, so it stays); OK on it shows it, OK again
    // folds it away.
    await ev(() => { Store.settings.vodCatWall = false; Views.switchTab('shows'); }); await page.waitForTimeout(3000);
    let sl = await ev(() => Vod._test.catList().map((x) => String(x.id) + (x.elseRow ? '*' + x.count : '')));
    ok('Shows: the movie categories are one folded row', sl.some((x) => /^@elsewhere\*\d/.test(x)) && sl.indexOf('@sub:10') < 0, JSON.stringify(sl));
    // To the categories (Shows may open on its titles), then down to the folded row.
    const c0 = await ev(() => Vod._test.curCat()); await ev(() => UI.press('down')); await page.waitForTimeout(250);
    if ((await ev(() => Vod._test.curCat())) === c0) { await ev(() => UI.press('left')); await page.waitForTimeout(400); }
    for (let k = 0; k < 12 && (await ev(() => Vod._test.curCat())) !== '@elsewhere'; k++) { await ev(() => UI.press('down')); await page.waitForTimeout(250); }
    console.log('cur ' + JSON.stringify(await ev(() => [Vod._test.curCat(), Views.tab])));
    await ev(() => UI.press('ok')); await page.waitForTimeout(500);
    sl = await ev(() => Vod._test.catList().map((x) => String(x.id)));
    ok('...OK shows them', sl.indexOf('@sub:10') > sl.indexOf('@elsewhere') && sl.indexOf('@elsewhere') >= 0, JSON.stringify(sl));
    await ev(() => UI.press('ok')); await page.waitForTimeout(500);
    sl = await ev(() => Vod._test.catList().map((x) => String(x.id)));
    ok('...and OK again folds them away', sl.indexOf('@sub:10') < 0, JSON.stringify(sl));
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); m.server.close();
  console.log(fails ? fails + ' failed' : 'all Stalker folder checks passed');
  process.exit(fails ? 1 : 0);
})();
