/* Watch from the start (fromstart.js) with a Plex server: a movie on now found by its TMDB id, offered, and played
   from the start on the Plex tab.  Against the stand-in Plex server (tests/mock/mock_plex.js).
     MOCK_PORT=8088 node tests/mock/mock_provider.js &
     (cd app && python3 -m http.server 8078 --bind 127.0.0.1) &
     node tests/soak/fromstart.js        SHOTS=<folder> keeps the screenshots */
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
    await page.waitForTimeout(1500);
    const r = await ev(async () => {
      const c = Library.data.channels[0], now = Date.now(), p = { t: 'Northbound', s: now - 20 * 60000, e: now + 80 * 60000 };
      Epg.nowNext = () => ({ now: p }); Movies.of = () => ({ id: 'tmdb:999', title: 'Northbound', year: 2022 });
      const first = FromStart.items(c).length;
      await new Promise((f) => setTimeout(f, 2500));
      const it = FromStart.items(c);
      return { first, n: it.length, subs: it.map((x) => x.sub), toast: document.getElementById('toast').innerText };
    });
    ok('first look: none yet, a message when found', r.first === 0 && /Northbound is in your Plex too/.test(r.toast), r);
    ok('then the menu has it', r.n >= 1 && r.subs[0] === 'From your Plex', r);
    await shot('fromstart-toast');
    await ev(() => { const it = FromStart.items(Library.data.channels[0]); it[0].action(); });
    await page.waitForTimeout(2500);
    ok('picked: the Plex tab plays it', await ev(() => Views.tab === 'plex' && !!(Player.meta && Player.meta.plex)), await ev(() => Views.tab));
    // Back from the movie: its page, not the Plex home (as if played from the page).
    for (let i = 0; i < 3 && await ev(() => Views.full); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(900); }
    await page.waitForTimeout(2000);
    const after = await ev(() => { const p = document.getElementById('plexPage'); return { page: !!(p && !p.classList.contains('hidden')), title: (PlexPage._test.item() || {}).title, full: Views.full }; });
    ok('Back from it: the movie\'s page', after.page && !after.full && /Northbound/.test(after.title), after);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e && e.stack); }
  console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); relay.server.close(); m.close();
  process.exit(fails ? 1 : 0);
})();
