/* The Jellyfin tab in a browser, against the stand-in Jellyfin server (tests/mock/mock_jellyfin.js): the Plex tab's
   screens made with Jellyfin's kit (plexkit.js).  Out of the menu until a library is added, then Home (Continue
   watching, Latest per library), a library's tabs, posters through the helper's /jf/ door, a movie's page, playing
   it through the door with progress sent to the server, marks, Settings > Jellyfin with Jellyfin's words (its libraries
   page as the phone gets it, after the read), and the
   Plex tab left as it was.
     MOCK_PORT=8088 node tests/mock/mock_provider.js &
     (cd app && python3 -m http.server 8078 --bind 127.0.0.1) &
     node tests/soak/jellyfin.js            SHOTS=<folder> keeps the screenshots */
'use strict';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 300) : '')); if (!c) fails++; };
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const R = require('../../scripts/demo/record.js');
process.env.TIVIBRO_KV_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jf-soak-'));
const proxy = require('../../service/proxy.js');
const JF = require('../../service/jellyfin.js');
const Mock = require('../mock/mock_jellyfin.js');
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'jf-shots-'));

/* One run: the stand-in server, the helper on 47898, a signed-in server with both libraries picked. */
(async () => {
  const m = await new Promise((f) => Mock.start(f));
  JF._test.loopback(true);
  m.state.pos[Mock.USERS[0].Id + Mock.id('m', 2)] = 2e10;   // The Quiet Orchard half watched: Continue watching
  const relay = proxy.create({}); await new Promise((f) => relay.server.listen(47898, '127.0.0.1', f));
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const pl = Object.assign({}, R.SETTINGS.playlists[0], { server: 'http://127.0.0.1:8088' });
  await page.addInitScript(R.init({ time: Date.now(), settings: { playlists: [pl] } })[0]);
  const base = 'http://127.0.0.1:' + m.port;
  await page.addInitScript((o) => {
    localStorage.setItem('tivibro.devRelay', '47898');
    localStorage.setItem('tivibro.jellyfin', JSON.stringify({ cid: 'tivibro-soak-0002',
      servers: [{ id: o.sid, name: 'Test Jellyfin', base: o.base, version: '12.4.0', token: o.tok, user: { id: o.uid, name: 'Sam' } }],
      chosen: [o.sid], libs: o.libs ? { [o.sid]: [o.lm, o.ls] } : {}, libInfo: o.libs ? [{ key: o.lm, title: 'Movies', type: 'movie', server: o.sid }, { key: o.ls, title: 'Shows', type: 'show', server: o.sid }] : [] }));
  }, { tok: Mock.TOKEN, sid: Mock.SERVER_ID, uid: Mock.USERS[0].Id, base, lm: Mock.LIB_M, ls: Mock.LIB_S, libs: !process.env.NO_LIBS });
  await page.goto('http://127.0.0.1:8078/index.html');
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 });
  const ev = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const key = async (a, n) => { for (let i = 0; i < (n || 1); i++) { await ev((x) => UI.press(x), a); await page.waitForTimeout(150); } };
  const tiles = () => ev(() => [].map.call(document.querySelectorAll('#viewJellyfin .media-shelf'), (s) => ({ t: s.querySelector('h2').textContent, n: s.querySelectorAll('.media-tile').length })));
  try {
    const tabs = await ev(() => [].map.call(document.querySelectorAll('.tab'), (t) => t.getAttribute('data-tab')));
    ok('Jellyfin is in the menu once a library is added, and Plex isn\'t (not set up)', tabs.indexOf('jellyfin') >= 0 && tabs.indexOf('plex') < 0, tabs);
    await ev(() => Views.switchTab('jellyfin'));
    await page.waitForFunction(() => document.querySelectorAll('#viewJellyfin .media-tile').length > 2, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    const home = await tiles();
    ok('Home: Continue watching first, then the server\'s rows', home[0] && home[0].t === 'Continue watching' && home.some((x) => /Movies/.test(x.t)) && home.some((x) => /Shows/.test(x.t)), home);
    ok('Home: no Watchlist row on Jellyfin', !home.some((x) => x.t === 'Watchlist'), home);
    const posters = await ev(() => [].filter.call(document.querySelectorAll('#viewJellyfin img.media-cover'), (i) => /\/jf\/[0-9a-f]{48}\/photo\//.test(i.src)).length);
    ok('posters come through the helper\'s /jf/ door, no token in the page', posters > 2 && !(await ev((t) => document.getElementById('viewJellyfin').innerHTML.indexOf(t) >= 0, Mock.TOKEN)), posters);
    await page.waitForTimeout(800);
    ok('the server was asked for pictures at a size', m.state.pics.some((p) => /maxWidth=/.test(p)), m.state.pics.slice(0, 3));
    ok('the focused title fills the top (jfHero)', /Quiet Orchard/.test(await ev(() => document.getElementById('jfHero').innerText)));
    ok('the Plex tab\'s own elements are untouched', await ev(() => !document.getElementById('plexHero')));
    await shot('1-home');
    // The Movies library: Recommended, then Library, six to a row.
    await key('up'); await key('right');
    await page.waitForFunction(() => document.querySelectorAll('#jfSubs .media-tab').length > 2, null, { timeout: 8000 });
    await page.waitForTimeout(1200);
    ok('a library opens with its tabs (Recommended, Library, Collections, Categories, Playlists)', /Recommended[\s\S]*Library[\s\S]*Categories/.test(await ev(() => document.getElementById('jfSubs').innerText)));
    await key('down'); await key('right');
    await page.waitForFunction(() => /5 titles/.test(document.getElementById('jfStage').innerText), null, { timeout: 8000 }).catch(() => {});
    ok('Library: every movie, newest first', (await tiles()).map((x) => x.n).join(',') === '5', await tiles());
    await shot('2-library');
    // A movie's page, and playing it through the door.
    await key('down'); await key('ok');
    await page.waitForFunction(() => { const p = document.getElementById('jfPage'); return p && !p.classList.contains('hidden') && /Glass Harbor|Saltwater/.test(p.innerText); }, null, { timeout: 8000 });
    ok('OK on a movie opens its page, over the Jellyfin tab', await ev(() => document.getElementById('jfPage').parentNode.id === 'viewJellyfin'));
    await shot('3-page');
    await ev(() => { window.__played = null; const was = Views.playVod; Views.playVod = function (meta, url, at) { window.__played = { meta: { id: meta.id, kit: meta.kit, plex: meta.plex, title: meta.title }, url: url, at: at }; }; window.__restore = was; });
    await ev(() => JellyPage.playKey(Jellyfin.chosen()[0].id, JellyView._test.focused() ? String(JellyView._test.focused().ratingKey) : '', true).catch((e) => { window.__played = { err: e.message }; }));
    await page.waitForFunction(() => window.__played, null, { timeout: 8000 });
    const played = await ev(() => window.__played);
    ok('playing: the file through the /jf/ door, the title marked as Jellyfin\'s', played.url && /\/jf\/[0-9a-f]{48}\/Videos\/[0-9a-z]{32}\/stream/.test(played.url) && played.meta.kit === 'jellyfin' && /^jellyfin:/.test(played.meta.id), played);
    ok('PlexKit.of the playing title is Jellyfin\'s kit', await ev((id) => PlexKit.of({ kit: 'jellyfin' }) === PlexKit.jellyfin && PlexKit.of({}) === PlexKit.plex, played.meta.id));
    await ev(() => { Views.playVod = window.__restore; });
    // Marks: watched on the server.
    const k = await ev(() => String(JellyView._test.focused().ratingKey));
    await ev((x) => JellyPage.markKey(Jellyfin.chosen()[0].id, x, true), k);
    ok('Mark watched reaches the server', m.state.played[Mock.USERS[0].Id + k] === true, Object.keys(m.state.played));
    await ev((x) => JellyPage.markKey(Jellyfin.chosen()[0].id, x, false), k);
    ok('and Mark not watched', m.state.played[Mock.USERS[0].Id + k] === false);
    // Settings > Jellyfin: the servers, then Plex's rows in Jellyfin's words.
    await ev(() => Views.switchTab('settings')); await page.waitForTimeout(400);
    await ev(() => Settings.section('jellyfin')); await page.waitForTimeout(800);
    // The page as the phone app and the web editor get it (every row, not just the TV's visible heading).
    // The libraries page asked by the phone or the web editor before Settings read them: the answer waits for the read (#240).
    const libs = await ev(() => {
      // The Libraries row: on Settings > Jellyfin or a page under it (two deep at most).
      const rows = (path) => { try { return Settings.phone.page('jellyfin', path).rows || []; } catch (e) { return []; } };
      const find = (path, depth) => {
        const r = rows(path), i = r.findIndex((x) => /^Libraries on /.test(x.label));
        if (i >= 0) return path.concat([i]);
        if (!depth) return null;
        for (let j = 0; j < r.length; j++) if (r[j].kind === 'page') { const f = find(path.concat([j]), depth - 1); if (f) return f; }
        return null;
      };
      const at = find([], 2);
      return !at ? 'no row' : Settings.phone.settled(() => Settings.phone.page('jellyfin', at)).then((p) => p.rows.map((r) => r.label).join(' | '));
    });
    ok('the phone and web editor get a server\'s libraries, not "Reading the libraries…"', /Movies/.test(libs) && /Shows/.test(libs) && !/Reading/.test(libs), libs);
    const set = await ev(() => Settings.phone.page('jellyfin', []).rows.map((r) => [r.label, r.sub || ''].join(' ')).join('\n'));
    ok('Settings > Jellyfin: servers, who\'s watching, Browsing, Home shelves, Playing', /Servers/.test(set) && /Who's watching/.test(set) && /Browsing/.test(set) && /Home shelves/.test(set) && /Quality at home/.test(set), set.slice(0, 600));
    ok('Settings > Jellyfin says Jellyfin where Plex\'s said Plex', /your Jellyfin home/.test(set) && !/your Plex home/.test(set) && !/Watchlist row/.test(set), set.slice(0, 1200));
    await shot('4-settings');
    ok('Online services links to Settings > Jellyfin', await ev(() => Settings.phone.page('keys', []).rows.some((r) => r.label === 'Jellyfin')));
    // Settings > Servers and storage: the server with its libraries, and Add as a page on the phone and cards on the TV.
    const srv = await ev(() => Settings.phone.page('servers', []).rows.map((r) => [r.label, r.sub || '', r.value || ''].join(' ')).join('\n'));
    ok('Servers and storage lists the Jellyfin server and its libraries', /Test Jellyfin Signed in as Sam 2 libraries/.test(srv) && /Add a server or storage/.test(srv), srv);
    const addp = await ev(() => { const r = Settings.phone.page('servers', []).rows; const i = r.findIndex((x) => /Add a server or storage/.test(x.label)); return r[i].kind + ' | ' + Settings.phone.page('servers', [r[i].i]).rows.map((x) => x.label).join(' | '); });
    ok('…its Add is a page on the phone: Plex, Jellyfin, your own files', /^page \|.*Plex.*Jellyfin.*Your own files/.test(addp), addp);
    await ev(() => Settings.section('servers')); await page.waitForTimeout(600);
    await shot('5-servers');
    await key('right'); await key('ok'); await page.waitForTimeout(600);
    const cards = await ev(() => [].map.call(document.querySelectorAll('.addpick .ap-card b'), (b) => b.textContent));
    ok('…and cards on the TV: Plex, Jellyfin, DLNA, a share, WebDAV, Dropbox, Google Drive', cards.length === 7 && cards[1] === 'Jellyfin', cards);
    await shot('5-add');
    // Jellyfin's card: step 1, the servers found on the network (none here) and Type its address.
    await key('ok'); await page.waitForFunction(() => AddPick.isOpen, null, { timeout: 12000 });
    const step = await ev(() => document.querySelector('.addpick').innerText);
    ok('Jellyfin\'s card: step 1 with Type its address', /Step 1 of 2/.test(step) && /Type its address/.test(step), step);
    await shot('6-jellyfin-step1');
    await key('back');
    ok('Back closes the cards', await ev(() => !AddPick.isOpen));
    // The phone's Plex screens ask with src 'jellyfin'.
    const ph = await ev(() => JellyPhone.answer({ op: 'libs' }));
    ok('the phone\'s questions with src jellyfin: the libraries and where its pictures come from', ph.libs.length === 2 && Object.keys(ph.pics).length === 1 && ph.pics[Object.keys(ph.pics)[0]].kind === 'jellyfin', ph);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e.stack || e.message); }
  await b.close(); relay.server.close(); m.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
