/* Search on the Plex tab (searchpad.js): the box on the left, results from the third letter, suggestions under the
   keys, and the remote between the box and the results.  Against the stand-in Plex server (tests/mock/mock_plex.js).
     MOCK_PORT=8088 node tests/mock/mock_provider.js &
     (cd app && python3 -m http.server 8078 --bind 127.0.0.1) &
     node tests/soak/plex-search.js        SHOTS=<folder> keeps the screenshots */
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
    await ev(() => Views.switchTab('plex'));
    await page.waitForFunction(() => document.querySelectorAll('#viewPlex .media-tile').length > 3, null, { timeout: 15000 });
    // Up to the tabs, along to Search, down into the box.
    await key('up');
    const nTabs = await ev(() => PlexView._test.tabs().length);
    await key('right', nTabs);
    ok('the Search tab shows the box on the left', await ev(() => !document.getElementById('plexFind').classList.contains('hidden') && document.getElementById('viewPlex').classList.contains('plex-searching')));
    ok('…and says to type 3 letters', /3 letters/.test(await ev(() => document.getElementById('plexEmpty').textContent)));
    await key('down');
    ok('down from the tab: the box has the focus, on a', await ev(() => document.querySelector('.searchpad.focus .sp-k.sel').textContent === 'a'));
    // n (row 3, second key), o, then r: two letters search nothing yet.
    await key('down', 2); await key('right'); await key('ok'); await key('right'); await key('ok');
    await page.waitForTimeout(700);
    ok('two letters: nothing searched yet', (await ev(() => document.querySelector('.sp-text').textContent)) === 'no' && await ev(() => document.querySelectorAll('#viewPlex .media-tile').length === 0));
    await key('right', 3); await key('ok');
    await page.waitForFunction(() => document.querySelectorAll('#viewPlex .media-tile').length > 0, null, { timeout: 8000 });
    await page.waitForTimeout(300);
    ok('the third letter searches: Northbound on the right', /Northbound/.test(await ev(() => document.getElementById('plexStage').innerText)));
    const sug = await ev(() => [].map.call(document.querySelectorAll('.sp-s'), (x) => x.innerText.replace(/\s+/g, ' ')));
    ok('suggestions under the keys, the match marked', sug.length >= 1 && /Northbound/.test(sug[0]) && await ev(() => document.querySelector('.sp-s .sp-m').textContent.toLowerCase() === 'nor'), sug);
    await shot('search-typed');
    // Right off the keys' last column: into the results; Left at their start: back to the keys.
    await key('right');
    ok('right at the keys\' edge: into the results', await ev(() => !!document.querySelector('#viewPlex .media-tile.sel') && !document.querySelector('.searchpad.focus')));
    await key('left');
    ok('left at the row\'s start: back to the keys', await ev(() => !!document.querySelector('.searchpad.focus .sp-k.sel')));
    // Down to the first suggestion, OK: searched, focus on the results.
    await key('down', 5);
    ok('down past the keys: the first suggestion', await ev(() => !!document.querySelector('.sp-s.sel')));
    await shot('search-suggestion');
    await key('ok');
    await page.waitForTimeout(800);
    ok('a suggestion picked: its title in the box, focus on the results', (await ev(() => document.querySelector('.sp-text').textContent)) === 'Northbound' && await ev(() => !!document.querySelector('#viewPlex .media-tile.sel')));
    // Back into the box (on the suggestion), up to the wide keys, left to Delete: Hold OK clears it.
    await key('left'); await key('up'); await key('left');
    await ev(() => { PlexView._test.keys('hold'); });
    await page.waitForTimeout(300);
    ok('Hold OK on Delete clears the box and the results', (await ev(() => document.querySelector('.sp-text').textContent)) === '' && await ev(() => document.querySelectorAll('#viewPlex .media-tile').length === 0));
    // A box with a speech recogniser: four wide keys (Space, Delete, Speak, Keyboard); Speak asks for voice, and the
    // remote moves between all four and up to the letters above.
    const four = await ev(() => {
      let asked = 0, kb = 0;
      const p = SearchPad.make({ T: (s) => s, voice: () => { asked++; }, keyboard: () => { kb++; }, keyLabel: 'Keyboard' });
      const keys = [...p.el.querySelectorAll('.sp-w')].map((k) => k.textContent);
      p.enter(false);
      for (let i = 0; i < 6; i++) p.key('down');           // a, g, m, s, y, 5, then the wide row
      const sel = () => (p.el.querySelector('.sel') || {}).textContent;
      const at = [sel()];
      p.key('right'); at.push(sel()); p.key('right'); at.push(sel()); p.key('ok');
      p.key('right'); at.push(sel()); p.key('ok');
      const edge = p.key('right');
      p.key('up'); const up = sel();
      return { keys, at, asked, kb, edge, up };
    });
    ok('a box with voice: Space, Delete, Speak, Keyboard', four.keys.join('|') === 'Space|Delete|Speak|Keyboard', four.keys);
    ok('...the remote goes through all four', four.at.join('|') === 'Space|Delete|Speak|Keyboard', four.at);
    ok('...Speak asks the box to listen, Keyboard opens the keyboard', four.asked === 1 && four.kb === 1, four);
    ok('...past the last one: out to the right; up: the letter above', four.edge === 'right' && four.up === '0', four);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e && e.stack); }
  console.log('screenshots: ' + SHOTS);
  console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); relay.server.close(); m.close();
  process.exit(fails ? 1 : 0);
})();
