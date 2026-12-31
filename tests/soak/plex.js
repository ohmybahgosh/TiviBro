/* The Plex tab in a browser, against the stand-in Plex server (tests/mock/mock_plex.js): out of the menu until a
   library is added, then Home with the server's rows in its order (music left out), a library's Plex tabs
   (Recommended, Library, Collections, Categories, Playlists), sort and filters reaching the server, a collection
   opened in place, posters through the helper's door, and screenshots of each.
     MOCK_PORT=8088 node tests/mock/mock_provider.js &
     (cd app && python3 -m http.server 8078 --bind 127.0.0.1) &
     node tests/soak/plex.js            SHOTS=<folder> keeps the screenshots */
'use strict';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 300) : '')); if (!c) fails++; };
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const R = require('../../scripts/demo/record.js');
process.env.TIVIBRO_KV_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plex-soak-'));
const proxy = require('../../service/proxy.js');
const PlexHelper = require('../../service/plex.js');
const Mock = require('../mock/mock_plex.js');
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'plex-shots-'));

(async () => {
  const m = await new Promise((f) => Mock.start(f));
  m.state.realPng = true;
  PlexHelper._test.loopback(true); PlexHelper._test.setPlexTv('http://127.0.0.1:' + m.port);
  const relay = proxy.create({}); await new Promise((f) => relay.server.listen(47897, '127.0.0.1', f));
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = global.__errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const pl = Object.assign({}, R.SETTINGS.playlists[0], { server: 'http://127.0.0.1:8088' });
  await page.addInitScript(R.init({ time: Date.now(), settings: { playlists: [pl] } })[0]);
  const base = 'http://127.0.0.1:' + m.port;
  await page.addInitScript((o) => {
    localStorage.setItem('tivibro.devRelay', '47897');
    localStorage.setItem('tivibro.plex', JSON.stringify({ cid: 'tivibro-soak-0001', token: o.tok, user: { name: 'hometheater', pass: true, home: true },
      servers: [{ id: o.machine, name: 'Home server', owned: true, online: true, token: o.st, connections: [{ uri: o.base, address: '127.0.0.1', port: o.port, local: true, relay: false }] }],
      chosen: [o.machine], libs: o.libs ? { [o.machine]: ['1'] } : {}, libInfo: o.libs ? [{ key: '1', title: 'Movies', type: 'movie', server: o.machine }] : [] }));
  }, { tok: Mock.TOKEN, st: Mock.SERVER_TOKEN, machine: Mock.MACHINE, base, port: m.port, libs: !process.env.NO_LIBS });
  await page.goto('http://127.0.0.1:8078/index.html');
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 });
  const ev = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const key = async (a, n) => { for (let i = 0; i < (n || 1); i++) { await ev((x) => UI.press ? UI.press(x) : PlexView._test.keys(x), a); await page.waitForTimeout(150); } };
  const tiles = () => ev(() => [].map.call(document.querySelectorAll('#viewPlex .media-shelf'), (s) => ({ t: s.querySelector('h2').textContent, n: s.querySelectorAll('.media-tile').length })));
  try {
    ok('Plex is in the menu once a library is added', await ev(() => [].some.call(document.querySelectorAll('.tab'), (t) => t.getAttribute('data-tab') === 'plex')));
    await ev(() => Views.switchTab('plex'));
    await page.waitForFunction(() => document.querySelectorAll('#viewPlex .media-tile').length > 3, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    const home = await tiles();
    ok('Home: Continue watching first, your Watchlist, then the server\'s rows in its order', home.map((x) => x.t).join('|') === 'Continue watching|Watchlist|Recently Added in Movies|Friday Night Picks', home);
    ok('Home: music left out', !home.some((x) => /Music/.test(x.t)));
    ok('Home: only the movie library\'s titles in Continue watching', home[0].n === 1, home[0]);
    const posters = await ev(() => [].filter.call(document.querySelectorAll('#viewPlex img.media-cover'), (i) => /\/plex\/[0-9a-f]{48}\/photo\//.test(i.src)).length);
    ok('posters come through the helper\'s door, no token in them', posters > 3 && !(await ev(() => /mock-server-token/.test(document.getElementById('viewPlex').innerHTML))), posters);
    ok('the focused title fills the top', /Northbound/.test(await ev(() => document.getElementById('plexHero').innerText + ' ' + ((document.querySelector('#plexHero img.media-logo') || {}).alt || ''))));
    ok('a movie\'s edition is a badge on its poster', await ev(() => [].some.call(document.querySelectorAll('#viewPlex .media-edition'), (x) => x.textContent === 'Director\'s Cut')));
    ok('…and in the facts at the top', /Director's Cut/.test(await ev(() => document.getElementById('plexHero').innerText)));
    await shot('1-home');
    // The Movies library: Recommended first, then Library with sort and filter.
    await key('up'); await key('right');
    await page.waitForFunction(() => /Recently Released/.test(document.getElementById('plexStage').innerText), null, { timeout: 8000 });
    ok('a library opens on its Recommended tab: the server\'s rows', (await tiles()).map((x) => x.t).join('|') === 'Recently Released|Top Unwatched');
    await shot('2-recommended');
    await key('down'); await key('right');
    await page.waitForFunction(() => /10 titles/.test(document.getElementById('plexStage').innerText), null, { timeout: 8000 });
    ok('Library: every title, six to a row', (await tiles()).map((x) => x.n).join(',') === '6,4');
    ok('Library: newest first by default', /sort=addedAt%3Adesc/.test(m.state.lastAll), m.state.lastAll);
    await shot('3-library');
    // Poster size (Settings > Plex > Browsing): small posters, eight to a row, then back to large.
    await ev(() => { Plex.setPref('posterSize', 'small'); PlexView.resized(); });
    await page.waitForFunction(() => /10 titles/.test(document.getElementById('plexStage').innerText), null, { timeout: 8000 });
    await page.waitForTimeout(400);
    ok('Poster size small: eight to a row, narrower posters', (await tiles()).map((x) => x.n).join(',') === '8,2' && await ev(() => document.querySelector('#plexStage .media-tile').offsetWidth) === 178, (await tiles()).map((x) => x.n).join(','));
    await shot('3b-library-small');
    await ev(() => { Plex.setPref('posterSize', 'large'); PlexView.resized(); });
    await page.waitForFunction(() => document.querySelector('#plexStage .media-tile') && document.querySelector('#plexStage .media-tile').offsetWidth === 244, null, { timeout: 8000 });
    await key('down'); await key('red'); await page.waitForTimeout(300);
    ok('Red on Library: sort and filters', (await ev(() => UI.menuLabels.join('|'))).indexOf('Unwatched only') >= 0, await ev(() => UI.menuLabels));
    await ev(() => { UI.press('down'); UI.press('ok'); });
    await page.waitForFunction(() => /7 titles/.test(document.getElementById('plexStage').innerText), null, { timeout: 8000 }).catch(() => {});
    ok('Unwatched only reaches the server', /unwatched=1/.test(m.state.lastAll), m.state.lastAll);
    await ev(() => UI.close && UI.close());
    await key('up', 3); await key('down'); await key('right');
    await page.waitForFunction(() => /Copper Trilogy/.test(document.getElementById('plexStage').innerText), null, { timeout: 8000 });
    await key('down'); await key('ok');
    await page.waitForFunction(() => /Midnight Ferry/.test(document.getElementById('plexStage').innerText), null, { timeout: 8000 });
    ok('a collection opens in place with its movies', (await tiles())[0].n === 3);
    await key('back'); await page.waitForTimeout(500);
    ok('Back returns to the collections', /Copper Trilogy/.test(await ev(() => document.getElementById('plexStage').innerText)));
    await shot('4-collections');
    await key('up'); await key('right'); await page.waitForTimeout(1500);
    ok('Categories: a row a genre, its titles read when reached', (await tiles()).map((x) => x.t).join('|') === 'Drama|Comedy');
    await key('right'); await page.waitForTimeout(1500);
    ok('Playlists', /Movie Marathon/.test(await ev(() => document.getElementById('plexStage').innerText)));
    await shot('5-playlists');
    // Streaming Top 10s: matched by TMDB id (Northbound), not by a lookalike name (Copper Sky is not "Copper Skies").
    await ev(() => { VodHome.top10 = function () { return { date: '2026-11-26', charts: [{ service: 'Netflix', movies: [{ r: 1, t: 'Copper Skies' }, { r: 3, t: 'Northbound', tmdb: 999 }], shows: [] }] }; }; PlexTop._test.reset(); PlexView.open(); PlexView._test.home(); });
    await page.waitForFunction(() => PlexView._test.rows().some((r) => /Streaming Top 10s you have/.test(r.title) && r.items.length), null, { timeout: 15000 });
    const top = await ev(() => { const r = PlexView._test.rows().filter((x) => /Streaming Top 10s/.test(x.title))[0]; return { names: r.items.map((m) => m.title), line: r.line(r.items[0]), html: document.getElementById('plexStage').innerText }; });
    ok('Streaming Top 10s you have: the Plex titles on the charts, matched by TMDB id', JSON.stringify(top.names) === '["Northbound"]', top);
    ok('"#3 on Netflix" under its poster', top.line === '#3 on Netflix' && /#3 on Netflix/.test(top.html), top);
    const searches = m.state.searches;
    await ev(() => PlexView.resume()); await page.waitForTimeout(1500);
    ok('the matches are kept: no new searches the second time', m.state.searches === searches, [searches, m.state.searches]);
    await ev(() => { Plex.setPref('topServices', ['Netflix']); PlexView.resume(); }); await page.waitForTimeout(1500);
    ok('a Top 10 on Netflix row when picked', (await ev(() => PlexView._test.rows().map((r) => r.title))).indexOf('Top 10 on Netflix') >= 0);
    await shot('5b-top10');
    ok('the Watchlist row: the titles on your Plex Watchlist that your servers have', JSON.stringify(await ev(() => (PlexView._test.rows().filter((r) => r.title === 'Watchlist')[0] || { items: [] }).items.map((x) => x.title))) === '["Northbound"]');
    // Arrange home shelves: one turned off, then all back.
    const homeT = await ev(() => PlexView.homeTitles());
    await ev((t) => { Plex.setPref('hiddenRows', { [t]: 1 }); PlexView.resume(); }, homeT[homeT.length - 1]); await page.waitForTimeout(1500);
    ok('Arrange home shelves: a row turned off is gone', (await ev(() => PlexView._test.rows().map((r) => r.title))).indexOf(homeT[homeT.length - 1]) < 0);
    await ev(() => { Plex.setPref('hiddenRows', {}); Plex.setPref('topServices', []); PlexView.resume(); }); await page.waitForTimeout(1500);
    // A box remote's Menu ≡ on a shelf (a Fire TV remote has no Red): Move this shelf up, then Hide this shelf, then back.
    const mi = () => ev(() => [...document.querySelectorAll('#modalBody .mi')].map((x) => x.textContent));
    const pickMi = async (label) => { const l = await mi(), i = l.findIndex((t) => t.indexOf(label) === 0); for (let n = 0; n < i; n++) await ev(() => UI.press('down')); await ev(() => UI.press('ok')); await page.waitForTimeout(1500); };
    const shelves = () => ev(() => PlexView._test.rows().map((r) => r.title).filter(Boolean));
    const s0 = await shelves();
    await ev((t) => { const k = PlexView._test.keys, here = () => { const z = PlexView._test.zone(); return z.indexOf('rows') === 0 && (PlexView._test.rows()[+z.split(':')[1]] || {}).title === t; }; for (let i = 0; i < 14 && !here(); i++) k('down'); }, s0[1]);
    await ev(() => PlexView._test.keys('menu')); await page.waitForTimeout(400);
    const menu = await mi();
    ok('Menu ≡ on a shelf offers moving and hiding it', menu.some((t) => /^Move this shelf up/.test(t)) && menu.some((t) => /^Hide this shelf/.test(t)) && menu.some((t) => /^Arrange home shelves/.test(t)), menu);
    await pickMi('Move this shelf up');
    const s1 = await shelves();
    ok('Move this shelf up swaps it with the one above', s1[0] === s0[1] && s1[1] === s0[0], { s0, s1 });
    ok('and the focus stays on it', await ev((t) => (PlexView._test.rows()[+PlexView._test.zone().split(':')[1]] || {}).title === t, s0[1]));
    await ev(() => PlexView._test.keys('menu')); await page.waitForTimeout(400);
    await pickMi('Hide this shelf');
    ok('Hide this shelf takes it off Home', (await shelves()).indexOf(s0[1]) < 0, await shelves());
    await ev(() => { Plex.setPref('hiddenRows', {}); Plex.setPref('rowOrder', []); PlexView.resume(); }); await page.waitForTimeout(1500);
    await ev(() => UI.close && UI.close());
    // Moving along a row keeps the row's posters as they are (no rebuild), and the hero shows the title's logo.
    const keep = await ev(() => { window.__tile = document.querySelector('#plexStage .media-tile'); PlexView._test.keys('right'); return document.querySelector('#plexStage .media-tile') === window.__tile; });
    ok('◀ ▶ along a row: the posters stay, nothing is drawn again', keep);
    await page.waitForFunction(() => document.querySelector('#plexHero img.media-logo'), null, { timeout: 8000 }).catch(() => {});
    ok('the hero shows the title\'s logo (Plex\'s clearLogo)', (await ev(() => !!document.querySelector('#plexHero img.media-logo'))) && m.state.logo);
    await page.waitForFunction(() => document.querySelector('#viewPlex > .plex-art.on'), null, { timeout: 8000 }).catch(() => {});
    ok('a blurred backdrop behind it all (the layer showing)', /blur=36/.test(await ev(() => (document.querySelector('#viewPlex > .plex-art.on .plex-bg') || { style: {} }).style.backgroundImage)));
    const glide = await ev(() => {
      let down = 0;
      while (PlexView._test.rows()[down] && PlexView._test.rows()[down].items.length < 2) down++;
      for (let i = 0; i < down; i++) PlexView._test.keys('down');
      const r = document.querySelector('#plexStage .media-shelf.active .plex-ring'), a = r.style.transform;
      PlexView._test.keys('right'); const b = r.style.transform; PlexView._test.keys('left');
      for (let i = 0; i < down; i++) PlexView._test.keys('up');
      return [a, b, PlexView._test.zone()];
    });
    ok('the focus ring glides to the next poster (one ring per row, moved, not redrawn)', /translate3d/.test(glide[0]) && glide[0] !== glide[1], glide);
    await ev(() => UI.press('hold')); await page.waitForTimeout(1200);
    const hold = await ev(() => UI.menuLabels);
    ok('hold OK on a title: its options', hold.indexOf('Details') >= 0 && hold.some((l) => /^Resume from|^Play$/.test(l)) && hold.indexOf('Remove from Watchlist') >= 0, hold);
    await ev(() => UI.press('back')); await page.waitForTimeout(300);
    await shot('5c-hero');
    // The Top 10 tab: a pill per service, its movies and its shows that your Plex has, in the chart's order.
    const t10 = await ev(() => { const tabs = PlexView._test.tabs(); return tabs.map((t) => t.id).indexOf('top'); });
    ok('a Top 10 tab once there are charts', t10 > 0);
    await ev((i) => { PlexView._test.tab(i); }, t10); await page.waitForTimeout(1500);
    const chart = await ev(() => ({ subs: document.getElementById('plexSubs').innerText, rows: PlexView._test.rows().map((r) => r.title + ':' + r.items.map((m) => r.line(m) + ' ' + m.title).join(',')) }));
    ok('Top 10: every service on one page, the chart\'s movies you have with their place', chart.rows[0] === 'Top 10 movies on Netflix:#3 Northbound', JSON.stringify(chart));
    await shot('5d-top10-tab');
    await ev(() => PlexView._test.home()); await page.waitForTimeout(1200);
    // A movie's page and playing it.
    await ev(() => { PlexView._test.home(); }); await page.waitForTimeout(1500);
    await page.waitForFunction(() => (PlexView._test.focused() || {}).title === 'Northbound', null, { timeout: 8000 });
    await key('ok');
    await page.waitForFunction(() => { var p = document.getElementById('plexPage'); return p && !p.classList.contains('hidden') && /Resume/.test(p.innerText); }, null, { timeout: 8000 });
    const pg = await ev(() => document.getElementById('plexPage').innerText);
    ok('the page: Resume from where you stopped, From start, Trailer', /Resume/.test(pg) && /From 40:00/.test(pg) && /From start/.test(pg) && /Trailer/.test(pg), pg);
    ok('the buttons: one big Resume, then round icon buttons, each with its name', await ev(() => { const b = document.getElementById('plexPageBtns'); return b.children[0].classList.contains('ab-main') && [].slice.call(b.children, 1).every((x) => x.classList.contains('ab-ic') && x.querySelector('svg') && x.querySelector('.ab-name').textContent); }));
    // Trailer on a movie's page (quiet): its trailer file plays behind the page after a moment, through the helper.
    // (a TV with plenty of memory: the test page's size can count as a 1 GB TV; the mock's file isn't a real video,
    // so the trailer is checked by what was started)
    /* The stand-in's file won't play in this browser: without the converter, TiviBro would offer to get it in a
       panel that takes the keys meant for the player's Options below.  Don't ask, as on a TV where it was declined. */
    await ev(() => { Store.settings.convertNever = true; });
    await ev(() => { window.__ms = Store.settings.memSafe; Store.settings.memSafe = 'off'; Plex.setPref('pageTrailer', 'quiet'); PlexPage.reshow(); }); await page.waitForTimeout(3200);
    const tr = await ev(() => { const v = document.querySelector('#plexPage video.plex-trailer'); return { src: PlexPage._test.trailer(), muted: !v || v.muted }; });
    await ev(() => { Store.settings.memSafe = window.__ms; });
    ok('Trailer on a movie\'s page: the trailer plays behind it, without sound', /\/plex\/[0-9a-f]{48}\/library\/parts\//.test(tr.src) && tr.muted, JSON.stringify(tr));
    await ev(() => { Plex.setPref('pageTrailer', 'off'); PlexPage.quiet(); });
    ok('…and it goes with the page', await ev(() => !document.querySelector('#plexPage video.plex-trailer')));
    ok('the page: Dolby Vision, 4K, Atmos and the scores', /Dolby Vision/.test(pg) && /4K/.test(pg) && /Atmos/.test(pg) && /Critics 92%/.test(pg), pg);
    ok('the page: the edition as a badge', await ev(() => ((document.querySelector('#plexPage .plex-edition') || {}).textContent) === 'Director\'s Cut'));
    await shot('6-movie');
    ok('the page is the title picked', (await ev(() => PlexPage._test.item().title)) === 'Northbound');
    // Its rows, as Plex shows them: Cast and crew, the collection's other titles, More like this.
    await page.waitForFunction(() => PlexPage._test.shelf(), null, { timeout: 8000 }).catch(() => {});
    const prow = await ev(() => (PlexPage._test.shelf() || { rows: [] }).rows.map((r) => r.title + ':' + r.items.length));
    ok('the page\'s rows: Cast and crew, Extras, More in the collection, More like this', JSON.stringify(prow) === JSON.stringify(['Cast and crew:3', 'Extras:1', 'More in The Copper Trilogy:3', 'More like Northbound:2']), prow);
    const keepPage = await ev(() => { const b = document.getElementById('plexPageBtns'); PlexPage._test.keys('right'); PlexPage._test.keys('left'); return document.getElementById('plexPageBtns') === b; });
    ok('◀ ▶ on the buttons doesn\'t draw the page again', keepPage);
    // ◀ from the first button: the side menu, and ▶ comes back to the page (it was stuck on the page before).
    const navOpen = await ev(() => { PlexPage._test.keys('left'); return document.body.classList.contains('nav-open'); });
    await ev(() => UI.press('right')); await page.waitForTimeout(200);
    const navBack = await ev(() => !document.body.classList.contains('nav-open') && !document.getElementById('plexPage').classList.contains('hidden'));
    ok('◀ from the first button opens the side menu, ▶ goes back to the page', navOpen && navBack, { navOpen, navBack });
    await ev(() => PlexPage._test.keys('down')); await page.waitForTimeout(500);
    await shot('6b-page-rows');
    ok('▼ scrolls the rows into view', /translateY\(-/.test(await ev(() => document.getElementById('plexPageScroll').style.transform)));
    // Hold OK on a title in a row: its options, as on the Plex tab.
    await ev(() => { PlexPage._test.keys('down'); PlexPage._test.keys('down'); PlexPage._test.keys('hold'); }); await page.waitForTimeout(900);
    const holdRows = await ev(() => UI.menuLabels || []);
    ok('hold OK on a title in a row: its options', holdRows.some((x) => /^(Play|Resume from)/.test(x)), holdRows);
    await ev(() => { UI.press('back'); PlexPage._test.keys('up'); PlexPage._test.keys('up'); }); await page.waitForTimeout(300);
    // OK on a person: their titles; Back comes back to the page as it was.
    await ev(() => PlexPage._test.keys('ok')); await page.waitForTimeout(1200);
    const person = await ev(() => ({ hidden: document.getElementById('plexPage').classList.contains('hidden'), rows: PlexView._test.rows().map((r) => r.title) }));
    ok('OK on a person: their titles in the library', person.hidden && person.rows.length > 0, person);
    await ev(() => PlexView._test.keys('back')); await page.waitForTimeout(500);
    const backTo = await ev(() => ({ shown: !document.getElementById('plexPage').classList.contains('hidden'), title: PlexPage._test.item().title, row: PlexPage._test.shelf().row }));
    ok('Back from a person\'s titles: the page again, on the same row', backTo.shown && backTo.title === 'Northbound' && backTo.row === 0, backTo);
    await ev(() => PlexPage._test.keys('up'));
    // The Watchlist button (on: it's on the list) takes it off, through Plex's catalogue with its key.
    const wl = await ev(() => { const bs = PlexPage._test.buttons(), i = bs.findIndex((b) => b.id === 'list'); return { i, on: i >= 0 && bs[i].on, lit: i >= 0 && document.getElementById('plexPageBtns').children[i].classList.contains('on') }; });
    ok('the Watchlist button is lit for a title on it', wl.on && wl.lit, wl);
    await ev((n) => { for (let i = 0; i < n; i++) PlexPage._test.keys('right'); PlexPage._test.keys('ok'); for (let i = 0; i < n; i++) PlexPage._test.keys('left'); }, wl.i); await page.waitForTimeout(800);
    ok('…sent to Plex with the title\'s catalogue key', /removeFromWatchlist\?ratingKey=5d776b59ad5437001f79c6f8/.test(m.state.watchlisted || ''), m.state.watchlisted);
    await key('ok'); await page.waitForTimeout(2500);
    const src = await ev(() => (Views.vod && Views.vod.url) || '');
    ok('Resume plays the file through the door', /\/plex\/[0-9a-f]{48}\/library\/parts\/7\/1700000000\/file\.mkv$/.test(src), src);
    ok('Plex\'s intro and credits markers go to Skip intro', JSON.stringify(await ev(() => Views.vodMeta && Views.vodMeta.marks)) === JSON.stringify({ intro: [5, 65], recap: null, credits: 6900, creditsEnd: -1, creditsAll: [[6900, -1]] }));
    await page.waitForTimeout(10500);
    ok('where you are goes to Plex', /ratingKey=18/.test(m.state.timeline || '') && /state=(playing|paused)/.test(m.state.timeline || ''), m.state.timeline);
    ok('Plex\'s chapters go to the player', JSON.stringify(await ev(() => Views.vodMeta && Views.vodMeta.chapters)) === JSON.stringify([{ s: 0, e: 600, t: 'Opening' }, { s: 600, e: 7200, t: 'The ferry' }]));
    // Something else starts without the title's own stop: its place is never sent to Plex as this title's (it marked a
    // Plex movie watched from another file's last minutes).  Then the title again, for what follows.
    const before = m.state.timeline;
    await ev(() => Views.playVod({ id: 'other', title: 'Another movie', sub: '' }, 'http://127.0.0.1:8078/missing.mkv', 6800, function () {}));
    await page.waitForTimeout(11000);
    ok('another movie playing: nothing more goes to Plex for this title', m.state.timeline === before, m.state.timeline);
    await ev(() => { Views.stopAll(); PlexPage.open({ ratingKey: '18', title: 'Northbound', type: 'movie', server: Plex.chosen()[0].id }, function () {}); });
    await page.waitForFunction(() => (PlexPage._test.item() || {}).Media && PlexPage._test.buttons().length, null, { timeout: 8000 });
    await key('ok'); await page.waitForTimeout(2500);
    const pic = await ev(() => Views.vodMeta && Views.vodMeta.pics ? Views.vodMeta.pics(125) : '');
    ok('seek previews come from the server\'s own pictures, through the door', /\/plex\/[0-9a-f]{48}\/library\/parts\/7\/indexes\/sd\/125000$/.test(pic), pic);
    ok('the picture is there', (await ev((u) => fetch(u).then((r) => r.status), pic)) === 200 && /indexes\/sd\/125000/.test(m.state.preview || ''));
    ok('the subtitle picked in Plex (a file beside it) is read through the door', !!m.state.subFile);
    // Options while watching: the Plex tab first; Back in Subtitles comes back to Options; Plex's subtitle search.
    const pick = async (label) => { const at = (await ev(() => UI.menuLabels)).indexOf(label); if (at < 0) return false; await ev((n) => { while (UI.menuAt !== n && UI.menuAt >= 0) UI.press(UI.menuAt < n ? 'down' : 'up'); UI.press('ok'); }, at); await page.waitForTimeout(600); return true; };
    await ev(() => UI.press('red')); await page.waitForTimeout(600);
    const opt = await ev(() => UI.menuLabels);
    ok('Options while watching open on Plex\'s: Quality, Audio, Subtitles, Playback info', ['Quality', 'Audio', 'Subtitles', 'Playback info'].every((x) => opt.indexOf(x) >= 0), opt);
    await pick('Quality');
    const ql = await ev(() => UI.menuLabels);
    ok('Quality: Plex\'s list, 4K down to 0.7 Mbps', ql.length >= 9 && /4K/.test(ql[1]) && /480p/.test(ql[ql.length - 1]), ql);
    await ev(() => UI.press('back')); await page.waitForTimeout(400);
    ok('Back in Quality: Options again, not closed', (await ev(() => UI.menuLabels)).indexOf('Playback info') >= 0);
    await pick('Subtitles');
    const sl = await ev(() => UI.menuLabels);
    ok('Subtitles: the title\'s, Off, and Search for subtitles', sl.indexOf('Search for subtitles') >= 0 && sl.indexOf('Off') === 0, sl);
    await pick('Search for subtitles'); await ev(() => UI.press('ok')); await page.waitForTimeout(1200);
    const found = await ev(() => UI.menuLabels);
    ok('Search for subtitles: what Plex found', found.indexOf('Northbound.2019.1080p.es') >= 0 && /language=en&/.test(m.state.subSearch || ''), [found, m.state.subSearch]);
    await ev(() => UI.press('back')); await page.waitForTimeout(500);
    const backLang = await ev(() => UI.menuLabels);
    await ev(() => UI.press('ok')); await page.waitForTimeout(1200);
    ok('Back from what Plex found: the languages again', backLang.indexOf('English') >= 0, backLang);
    await ev(() => UI.press('ok')); await page.waitForTimeout(3500);
    ok('the one picked: fetched by the server and turned on', /key=%2Fopensubtitles%2F123/.test(m.state.subFetched || '') && /subtitleStreamID=9/.test(m.state.partPut || ''), [m.state.subFetched, m.state.partPut]);
    // Settings > Plex > Quality away from home: a file bigger than the cap is converted down to it.
    await ev(() => { Views.stopAll(); Plex.setPref('homeQuality', 8000); PlexPage.open({ ratingKey: '18', title: 'Northbound', type: 'movie', server: Plex.chosen()[0].id }, function () {}); });
    await page.waitForFunction(() => (PlexPage._test.item() || {}).Media && PlexPage._test.buttons().length, null, { timeout: 8000 });
    // (where it stops, for Back below: 50:00)
    await ev(() => { window.__pos = Object.getOwnPropertyDescriptor(Player, 'position'); Object.defineProperty(Player, 'position', { get: () => 3000, configurable: true }); });
    await ev(() => PlexPage._test.keys('ok')); await page.waitForTimeout(2500);
    const capped = await ev(() => (Views.vod && Views.vod.url) || '');
    ok('a 60 Mbps file with an 8 Mbps cap: the server converts it to 8 Mbps', /maxVideoBitrate=8000/.test(capped), capped);
    // Back from it to its page: Resume from where it stopped now (50:00), without reading the title again.
    // (the stand-in's file won't play: the first Back closes the player's controls, the second stops)
    for (let i = 0; i < 3 && await ev(() => document.body.classList.contains('full')); i++) { await ev(() => UI.press('back')); await page.waitForTimeout(700); }
    await page.waitForTimeout(500);
    const backPg = await ev(() => { const p = document.getElementById('plexPage'); return p && !p.classList.contains('hidden') ? p.innerText : ''; });
    await ev(() => { if (window.__pos) Object.defineProperty(Player, 'position', window.__pos); else delete Player.position; });
    ok('Back from a movie to its page: Resume from where it stopped', /From 50:00/.test(backPg), backPg.slice(0, 300) + ' ' + JSON.stringify(await ev(() => ({ mode: Views.mode, full: document.body.classList.contains('full'), tab: Views.tab, off: (PlexPage._test.item() || {}).viewOffset, modal: UI.modalOpen, txt: document.body.innerText.slice(0, 200) }))));
    await ev(() => Plex.setPref('homeQuality', 0));
    // An old MPEG-2 file the TV can't play as is: the server converts it (HLS), from where you start.
    await ev(() => { Views.stopAll(); PlexPage.open({ ratingKey: '13', title: 'Low Tide', type: 'movie', server: Plex.chosen()[0].id }, function () {}); });
    await page.waitForFunction(() => (PlexPage._test.item() || {}).title === 'Low Tide' && (PlexPage._test.item() || {}).Media && PlexPage._test.buttons().length, null, { timeout: 8000 });
    await ev(() => PlexPage._test.keys('ok'));
    await page.waitForFunction(() => /metadata%2F13/.test((Views.vod && Views.vod.url) || ''), null, { timeout: 8000 }).catch(() => {});
    const conv = await ev(() => (Views.vod && Views.vod.url) || '');
    ok('a file the TV can\'t play: the server converts it', /\/plex\/[0-9a-f]{48}\/video\/:\/transcode\/universal\/start\.m3u8\?path=%2Flibrary%2Fmetadata%2F13/.test(conv) && /protocol=hls/.test(m.state.transcode || '') && /protocol=hls&container=mpegts&videoCodec=h264/.test(m.state.profileExtra || ''), conv);
    const convSess = /session=([\w-]+)/.exec(conv) || [];
    // An episode ends: Up next counts down to the next one; after the episodes in a row set, Still watching? asks.
    await ev(() => { Views.stopAll(); Plex.setPref('stillAfter', 1); PlexPage.open({ ratingKey: '41', title: 'Episode 1', type: 'episode', server: Plex.chosen()[0].id }, function () {}); });
    await page.waitForFunction(() => (PlexPage._test.item() || {}).Media && PlexPage._test.buttons().length, null, { timeout: 8000 });
    await ev(() => PlexPage._test.keys('ok')); await page.waitForTimeout(2000);
    ok('the next title started: the last one\'s conversion ended on the server', !!convSess[1] && (m.state.stopped || []).indexOf(convSess[1]) >= 0, [convSess[1], m.state.stopped]);
    // A file with one sound track (Plex's details say which): the player knows it, so the file isn't read first.
    const med = await ev(() => { const P = PlexPage._test.mediaOf; const st = (a, v) => ({ Stream: [{ streamType: 1, displayTitle: v || '4K (HEVC Main 10 HDR10)' }].concat(a) });
      return [P(st([{ streamType: 2, codec: 'EAC3', channels: 6, samplingRate: 48000 }]), {}), P(st([{ streamType: 2, codec: 'eac3' }, { streamType: 2, codec: 'ac3' }]), {}), P(st([{ streamType: 2, codec: 'eac3' }], '4K (HEVC Main 10 Dolby Vision)'), {}), P(st([]), {}),
        P(st([{ streamType: 2, codec: 'truehd', channels: 8 }, { streamType: 2, codec: 'ac3', channels: 6, selected: true }]), {})]; });
    ok('one sound track: its codec, channels and rate; several the TV all plays: their codecs, so no check; Dolby Vision, none, or one the TV can\'t play: checked as before',
      JSON.stringify(med) === JSON.stringify([{ audio: ['eac3'], channels: 6, rate: 48000 }, { audio: ['eac3', 'ac3'], channels: 0, rate: 0 }, null, null, null]), med);
    await ev(() => PlexPage.ended(false)); await page.waitForTimeout(1500);
    const up1 = await ev(() => document.body.innerText);
    ok('an episode ends: Up next with the next one, counting down', /Up next/i.test(up1) && /Episode 2/.test(up1), up1.slice(-400));
    await shot('7-upnext');
    await ev(() => UI.press('ok')); await page.waitForTimeout(2500);
    ok('Play now starts the next episode', /parts\/7/.test(await ev(() => (Views.vod && Views.vod.url) || '')) && (await ev(() => (PlexPage._test.item() || {}).ratingKey)) === '42');
    await ev(() => PlexPage.ended(false)); await page.waitForTimeout(1500);
    const up2 = await ev(() => document.body.innerText);
    ok('after the episodes in a row set: Still watching? waits for OK', /Still watching\?/i.test(up2) && /Keep watching/.test(up2), up2.slice(-400));
    await ev(() => { UI.press('back'); Plex.setPref('stillAfter', 3); }); await page.waitForTimeout(800);
    // The last episode, or a movie, ends: its page comes back (the show's for an episode), as in Plex, not the tab.
    await ev(() => { Views.stopAll(); PlexPage.playKey(Plex.chosen()[0].id, '43', true); }); await page.waitForTimeout(2500);
    await ev(() => PlexPage.ended(false)); await page.waitForTimeout(2500);
    const after = await ev(() => ({ shown: !document.getElementById('plexPage').classList.contains('hidden'), key: String((PlexPage._test.item() || {}).ratingKey), vod: !!Views.vod }));
    ok('a title ends without a next one: its show\'s page, not the Plex tab', after.shown && after.key === '40' && !after.vod, JSON.stringify(after));
    await ev(() => { UI.press('back'); }); await page.waitForTimeout(800);
    // Play all: the list's titles one after another with Up next, then the last one's page.
    await ev(() => { Views.stopAll(); const sv = Plex.chosen()[0].id; return Plex.call(sv, '/library/metadata/40/allLeaves').then((j) => { const l = j.MediaContainer.Metadata; PlexPage.playAll(sv, [l[0], l[2]], false); }); }); await page.waitForTimeout(2500);
    const q1 = await ev(() => String((PlexPage._test.item() || {}).ratingKey));
    const dryAsk = await ev(() => { PlexPage._test.stalled(); PlexPage._test.stalled(); PlexPage._test.stalled(); const t = document.body.innerText; UI.press('back'); return t; });
    ok('a Plex title that keeps running dry: a lower quality offered', /keeps stopping to load/.test(dryAsk) && /Play at/.test(dryAsk), dryAsk.slice(-300));
    await ev(() => PlexPage.ended(false)); await page.waitForTimeout(1500);
    const qUp = await ev(() => document.body.innerText);
    await ev(() => UI.press('ok')); await page.waitForTimeout(2500);
    const q2 = await ev(() => String((PlexPage._test.item() || {}).ratingKey));
    ok('Play all: the first, Up next with the second, then the second', q1 === '41' && /Episode 3/.test(qUp) && q2 === '43', q1 + ' ' + q2);
    await ev(() => PlexPage.ended(false)); await page.waitForTimeout(2500);
    ok('…and after the last of the list, its page', await ev(() => !document.getElementById('plexPage').classList.contains('hidden') && !Views.vod));
    await ev(() => { UI.press('back'); }); await page.waitForTimeout(800);
    // From a server away from home: down a quality at once after two dry spells, said on screen, and kept for its next titles.
    await ev(() => { Plex.setPref('autoQuality', true); Views.stopAll(); PlexPage.playKey(Plex.chosen()[0].id, '43', true); }); await page.waitForTimeout(2500);
    const far = await ev(() => {
      const s = Plex.server(Plex.chosen()[0].id), was = s.local, cap0 = PlexPage._test.quality();
      s.local = false; PlexPage._test.stalled(); PlexPage._test.stalled();
      return new Promise((r) => setTimeout(() => { const out = { cap0: cap0, cap: PlexPage._test.quality(), text: document.body.innerText.slice(-600) }; s.local = was; r(out); }, 3500));
    });
    ok('a far server that keeps stopping: down a quality by itself, and said', far.cap > 0 && (!far.cap0 || far.cap < far.cap0) && /kept stopping to load/.test(far.text), JSON.stringify(far).slice(0, 400));
    // Settings > Plex > Lower the quality by itself off (the default): the quality it learned is left alone.
    const offCap = await ev(() => { const s = Plex.server(Plex.chosen()[0].id), was = s.local; s.local = false; Plex.setPref('autoQuality', false); const q = PlexPage._test.quality(); Plex.setPref('autoQuality', true); const q2 = PlexPage._test.quality(); s.local = was; return { off: q, on: q2 }; });
    ok('…and with Lower the quality by itself off, its titles start at the quality picked', offCap.off === far.cap0 && offCap.on === far.cap, JSON.stringify(offCap) + ' ' + far.cap0);
    await page.waitForTimeout(2000);
    await ev(() => { Views.stopAll(); UI.press('back'); }); await page.waitForTimeout(800);
    // A show's page: Play its next episode, Seasons and Cast and crew rows.
    await ev(() => { Views.stopAll(); PlexPage.open({ ratingKey: '40', type: 'show', title: 'The Harbor Lights', server: Plex.chosen()[0].id }, function () {}); });
    await page.waitForFunction(() => PlexPage._test.shelf() && (PlexPage._test.item() || {}).type === 'show', null, { timeout: 8000 }).catch(() => {});
    const sp = await ev(() => ({ btns: PlexPage._test.buttons().map((b) => b.label), rows: PlexPage._test.shelf().rows.map((r) => r.title) }));
    // Live updates: the stamp moves when something is watched elsewhere.
    const st1 = await ev(() => PlexView._test.stamp());
    m.state.viewedAt = 200;
    const st2 = await ev(() => PlexView._test.stamp());
    ok('live updates: the server\'s stamp changes when something is watched elsewhere', /10@100/.test(st1) && /10@200/.test(st2) && st1 !== st2, st1 + ' / ' + st2);
    const th = await ev(() => PlexPage._test.theme());
    ok('a show\'s page plays its theme through the helper', /\/plex\/[0-9a-f]{48}\/library\/metadata\/40\/theme\/1$/.test(th), th);
    const off = await ev(() => { Store.settings.noSpoilers = true; const r = [Plex.spoiler({ type: 'episode' }), Plex.spoiler({ type: 'episode', viewCount: 1 }), Plex.epPic({ type: 'episode', thumb: '/t', grandparentArt: '/a' })]; Store.settings.noSpoilers = false; return r; });
    ok('Hide spoilers: an unwatched episode hides, a watched one doesn\'t, the show\'s backdrop instead', off[0] === true && off[1] === false && off[2] === '/a', JSON.stringify(off));
    ok('a show\'s page: Resume its next episode, its seasons as tabs, that season\'s episodes, Cast and crew', sp.btns[0] === 'Resume S2 · E1' && sp.btns.indexOf('Shuffle') > 0 && sp.rows[0] === '' && sp.rows[1] === '3 episodes' && sp.rows.indexOf('Cast and crew') > 1, sp);
    const tabs = await ev(() => { const sh = PlexPage._test.shelf(); return { kind: sh.rows[0].kind, on: sh.rows[0].items.filter((x) => x.on).map((x) => x.title), eps: sh.rows[1].items.length }; });
    ok('…the season you\'re up to marked, its three episodes under it', tabs.kind === 'tabs' && tabs.on[0] === 'Season 2' && tabs.eps === 3, tabs);
    await ev(() => PlexPage._test.keys('down')); await page.waitForTimeout(500);
    const onEp = await ev(() => { const f = PlexPage._test.shelf().focused(); return f && f.item.ratingKey; });
    ok('▼ from the buttons lands on the episode you\'re up to', onEp === '41', onEp);
    await shot('6c-show');
    await ev(() => PlexPage._test.keys('ok')); await page.waitForTimeout(2500);
    ok('OK on an episode plays it (no page in between)', /parts\/7/.test(await ev(() => (Views.vod && Views.vod.url) || '')) && (await ev(() => (PlexPage._test.item() || {}).ratingKey)) === '41');
    await ev(() => { Views.stopAll(); PlexPage.open({ ratingKey: '45', title: 'Season 2', type: 'season', server: Plex.chosen()[0].id }, function () {}); });
    await page.waitForFunction(() => document.querySelectorAll('#plexPage .sea-ep').length === 3, null, { timeout: 8000 }).catch(() => {});
    const sea = await ev(() => ({ n: document.querySelectorAll('#plexPage .sea-ep').length, open: [].map.call(document.querySelectorAll('#plexPage .sea-ep'), (r) => r.classList.contains('open')), txt: (document.querySelector('#plexPage .sea-ep.open') || {}).innerText || '', crumb: (document.querySelector('#plexPage .plex-crumb') || {}).innerText || '' }));
    ok('a season\'s page: its episodes listed, the one you\'re up to open with its summary', sea.n === 3 && sea.open[0] && !sea.open[1] && /episode 1 watch the harbor/.test(sea.txt) && /The Harbor Lights/.test(sea.crumb), sea);
    await ev(() => PlexPage._test.keys('down')); await page.waitForTimeout(300);
    ok('▼ opens the next one instead', await ev(() => document.querySelectorAll('#plexPage .sea-ep')[1].classList.contains('open')));
    await shot('6d-season');
    await ev(() => PlexPage._test.keys('hold')); await page.waitForTimeout(1200);
    const epMenu = await ev(() => UI.menuLabels || []);
    ok('Hold OK on an episode: Play from here, Episode details, See all of Season 2, Mark watched up to here', ['Play from here', 'Episode details', 'See all of Season 2', 'Mark watched up to here'].every((x) => epMenu.indexOf(x) >= 0), epMenu);
    await shot('6e-episode-menu');
    await ev((n) => { for (let i = 0; i < n; i++) UI.press('down'); UI.press('ok'); }, epMenu.indexOf('Episode details')); await page.waitForTimeout(1500);
    await page.waitForFunction(() => document.querySelectorAll('#plexPage .plex-sib').length === 2, null, { timeout: 6000 }).catch(() => {});
    const epPg = await ev(() => ({ key: (PlexPage._test.item() || {}).ratingKey, sibs: [].map.call(document.querySelectorAll('#plexPage .plex-sib'), (x) => x.innerText), btns: PlexPage._test.buttons().map((b) => b.label) }));
    ok('Episode details: its page, the episodes either side, a Season 2 button', epPg.key === '42' && epPg.sibs.length === 2 && epPg.btns.indexOf('Season 2') > 0, epPg);
    await shot('6f-episode');
    await ev(() => PlexPage._test.keys('chup')); await page.waitForTimeout(1200);
    ok('CH+ on an episode\'s page: the next episode', (await ev(() => (PlexPage._test.item() || {}).ratingKey)) === '43');
    await ev(() => PlexPage._test.keys('back')); await page.waitForTimeout(1200);
    ok('Back from the episode: the season\'s page again', await ev(() => (PlexPage._test.item() || {}).type === 'season' && document.querySelectorAll('#plexPage .sea-ep').length === 3));
    await ev(() => { PlexPage._test.keys('up'); PlexPage._test.keys('ok'); }); await page.waitForTimeout(2500);
    ok('OK in a season\'s list plays that episode', (await ev(() => (PlexPage._test.item() || {}).ratingKey)) === '41' && /parts\/7/.test(await ev(() => (Views.vod && Views.vod.url) || '')));
    await ev(() => Views.stopAll());
    await ev(() => PlexPage._test.keys('back'));
    // Red on a show: play the next episode, mark it all watched.
    await ev(() => { Views.stopAll(); UI.close && UI.close(); PlexView.openShow({ ratingKey: '40', type: 'show', title: 'The Harbor Lights', server: Plex.chosen()[0].id }); PlexView._test.keys('red'); });
    await page.waitForTimeout(1200);
    const showMenu = await ev(() => UI.menuLabels);
    ok('Red on a show: Play the next episode, Mark all watched', showMenu.indexOf('Play S2 · E1') >= 0 && showMenu.indexOf('Mark all watched') >= 0, showMenu);
    await ev(() => UI.press('back')); await page.waitForTimeout(300);
    // The phone app's Plex tab (plexphone.js): lists from the TV, posters from the server, playing on the TV.  A library comes
    // sorted and filtered as the TV's (Unwatched only, turned on above, leaves 7 of the 10).
    const ph = await ev(async () => {
      const libs = await PlexPhone.answer({ op: 'libs' }), home = await PlexPhone.answer({ op: 'home' });
      const lib = await PlexPhone.answer({ op: 'lib', server: libs.libs[0].server, key: libs.libs[0].key, offset: 0 });
      const found = await PlexPhone.answer({ op: 'search', q: 'Northbound' });
      let bad = ''; try { await PlexPhone.answer({ op: 'lib', server: libs.libs[0].server, key: '../x' }); } catch (e) { bad = e.message; }
      const played = await PlexPhone.answer({ op: 'play', server: libs.libs[0].server, key: '18' });
      const pr = PlexView.read.libPrefs(libs.libs[0]); return { tvTotal: pr.unwatched ? 7 : 10, libs: libs.libs.map((l) => l.title), pics: Object.keys(libs.pics).length, rows: home.rows.map((r) => r.title), first: lib.items[0], total: lib.total, found: found.items.map((x) => x.title), bad, played };
    });
    ok('phone: the libraries picked, with where posters come from', JSON.stringify(ph.libs) === '["Movies"]' && ph.pics === 1, ph);
    ok('phone: Home rows, a library a page at a time, search', ph.rows[0] === 'Continue watching' && ph.total === ph.tvTotal && ph.first && ph.first.key && ph.found.indexOf('Northbound') >= 0, ph);
    ok('phone: a key that isn\'t a Plex title is refused', /isn't a Plex title/.test(ph.bad), ph.bad);
    await page.waitForTimeout(2500);
    ok('phone: Play on TV opens Plex and plays where you stopped', ph.played.title === 'Northbound' && /library\/parts\/7/.test(await ev(() => (Views.vod && Views.vod.url) || '')) && (await ev(() => Views.tab)) === 'plex');
    // The phone's Plex laid out as the TV's: a library's views, a category read when shown, a title's page, a person's titles.
    await ev(() => Views.stopAll());
    const ph2 = await ev(async () => {
      const libs = await PlexPhone.answer({ op: 'libs' }), l = libs.libs[0], a = { server: l.server, key: l.key };
      const rec = await PlexPhone.answer(Object.assign({ op: 'view', view: 'recommended' }, a));
      const cols = await PlexPhone.answer(Object.assign({ op: 'view', view: 'collections' }, a));
      const cats = await PlexPhone.answer(Object.assign({ op: 'view', view: 'categories' }, a));
      const drama = await PlexPhone.answer(Object.assign({ op: 'genre', genre: 'Drama' }, a));
      const page = await PlexPhone.answer({ op: 'details', server: l.server, key: '18' });
      const cast = page.rows.filter((r) => r.kind === 'person')[0], p = cast && cast.people.filter((x) => x.id === '902')[0];
      const films = p ? await PlexPhone.answer({ op: 'children', type: 'filter', server: l.server, sec: p.sec || '1', field: p.field, id: p.id, title: p.tag }) : { items: [] };
      const marked = await PlexPhone.answer({ op: 'watched', server: l.server, key: '18', on: true });
      let bad = ''; try { await PlexPhone.answer(Object.assign({ op: 'view', view: 'everything' }, a)); } catch (e) { bad = e.message; }
      return { views: libs.views.map((v) => v.id), rec: rec.rows.map((r) => r.title), cols: cols.items.map((x) => x.title), cats: cats.rows.map((r) => r.genre), drama: drama.items.length,
        title: page.item.title, info: page.info, rows: page.rows.map((r) => r.title + ':' + r.kind), person: p, films: films.items.map((x) => x.title), marked, bad };
    });
    ok('phone: a library\'s views as on the TV (Recommended, Library, Collections, Categories, Playlists)', JSON.stringify(ph2.views) === '["recommended","library","collections","categories","playlists"]', ph2.views);
    ok('phone: Recommended rows, Collections, Categories read a genre when shown', ph2.rec.indexOf('Recently Released') >= 0 && ph2.cols.indexOf('The Copper Trilogy') >= 0 && ph2.cats.join() === 'Drama,Comedy' && ph2.drama > 0, ph2);
    ok('phone: a title\'s page with its facts, trailer and rows (Cast and crew are people)', ph2.title === 'Northbound' && ph2.info.facts && ph2.info.trailer === '80' && ph2.rows.indexOf('Cast and crew:person') >= 0 && ph2.person && ph2.person.role === 'Captain Vey', ph2);
    ok('phone: a person\'s titles; Mark watched reaches Plex', ph2.films.indexOf('Northbound') >= 0 && ph2.marked.on === true, ph2);
    ok('phone: a view a library doesn\'t have is refused', /isn't a view/.test(ph2.bad), ph2.bad);
    // Settings > Plex on the phone app and the web editor (Settings.phone, as they ask): every row, and changes reach the TV.
    await ev(() => Views.stopAll());
    const spg = await ev(() => {
      const pg = Settings.phone.page('plex', []), rows = pg.rows.map((r) => r.label);
      const q = pg.rows.find((r) => r.label === 'Quality away from home'), d = pg.rows.find((r) => r.label === 'Play files as they are'), w = pg.rows.find((r) => r.label === 'Watchlist row');
      const was = { q: Plex.prefs().awayQuality, d: Plex.prefs().direct, w: Plex.prefs().watchRow };
      if (q) Settings.phone.change('plex', [], q.i, 'choice', { v: 3 });
      if (d) Settings.phone.change('plex', [], d.i, 'toggle', { on: false });
      if (w) Settings.phone.change('plex', [], w.i, 'toggle', { on: !was.w });
      const now = { q: Plex.prefs().awayQuality, d: Plex.prefs().direct, w: Plex.prefs().watchRow };
      Plex.setPref('awayQuality', was.q); Plex.setPref('direct', was.d); Plex.setPref('watchRow', was.w);
      const sv = pg.rows.find((r) => r.label === 'Servers'), svRows = sv ? Settings.phone.page('plex', [sv.i]).rows.map((r) => r.label) : [];
      return { rows, opts: q ? q.options.length : 0, now, svRows };
    });
    const want = ['Signed in as', 'Servers', 'Poster size', 'Arrange Home shelves', 'Watchlist row', 'Streaming Top 10s you have', 'A Top 10 row for each service', 'Quality at home', 'Quality away from home', 'Play files as they are', 'Still watching?', 'Sign out of Plex'];
    ok('Settings > Plex on the phone and in the web editor: every row the TV has', want.every((x) => spg.rows.indexOf(x) >= 0), spg.rows);
    ok('...Plex\'s quality list there too', spg.opts >= 9, spg.opts);
    ok('...and changes from the phone reach the TV (quality, playing files as they are, the Watchlist row)', spg.now.q === 20000 && spg.now.d === false && typeof spg.now.w === 'boolean', spg.now);
    ok('...with the servers page, a switch for each server', spg.svRows.indexOf('Look for servers again') >= 0 && spg.svRows.length >= 2, spg.svRows);
    // Report a problem: a Plex part in the report (no server names or addresses), and Plex as where it happened.
    const rep = await ev(() => Diag.report().then((r) => r.text));
    ok('a report has a Plex part: servers by how they\'re reached, what played and how', /Plex: signed in/.test(rep) && /Plex last played: /.test(rep) && rep.indexOf('Mock Server') < 0 && rep.indexOf('127.0.0.1:' + m.port) < 0, rep.split('\n').filter((l) => /Plex/.test(l)).join(' | '));
    ok('no page errors', !errs.length, errs);
  } finally { await b.close(); relay.server.close(); m.close(); }
  console.log('screenshots in ' + SHOTS);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.error('page errors: ' + JSON.stringify(global.__errs || [])); process.exit(1); });
