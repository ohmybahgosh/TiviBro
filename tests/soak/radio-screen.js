/* Radio (discussion #621): an M3U playlist's radio stations leave the channel lists and the guide for a Radio screen
   in the side menu; a station plays there with what it plays now, its .pls is read for the stream, full screen shows
   the station large, CH + goes to the next station of its group, OK comes back with the station still playing, and
   switching the screen off puts the stations back in the lists.  Against tests/mock/mock_radio.js (started here).
     node tests/mock/mock_provider.js &   npm run serve &
     node tests/soak/radio-screen.js [--shots <dir>] */
'use strict';
const { chromium } = require('playwright');
const M = require('../mock/mock_radio.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const SHOTS = process.argv.indexOf('--shots') > 0 ? process.argv[process.argv.indexOf('--shots') + 1] : '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 400) : '')); if (!c) fails++; };
M.start(0, async (mock, state) => {
  const SET = { meter: 'off', tour: false, playlists: [{ id: 'r1', name: 'Radio test', type: 'm3u', m3u: 'http://127.0.0.1:' + mock.address().port + '/radio.m3u' }], active: 'r1' };
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('k')) { localStorage.clear(); localStorage.setItem('tivibro.settings', s); sessionStorage.setItem('k', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); }, [JSON.stringify(SET)]);
  const ev = (f, a) => page.evaluate(f, a);
  const press = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await ev((x) => UI.press(x), k); await page.waitForTimeout(250); } };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const lib = await ev(() => ({ radio: Library.radioCount, groups: Library.groups().filter((g) => !g.head && !Library.isVirtual(g.id)).map((g) => g.name),
      music: (Library.groups().find((g) => g.name === 'Music') || {}).id, all: Library.channels(Library.ALL).map((c) => c.n) }));
    ok('four radio stations found (radio="true", an .mp3 in a TV group, a .pls)', lib.radio === 4, lib);
    ok('the radio groups are out of the channel groups', lib.groups.indexOf('Jazz') < 0 && lib.groups.indexOf('News and talk') < 0 && lib.groups.indexOf('Music') >= 0, lib.groups);
    ok('All channels has no stations', lib.all.indexOf('Sunwave FM') < 0 && lib.all.indexOf('Night Jazz Radio') < 0 && lib.all.indexOf('Mock News') >= 0, lib.all);
    const music = await ev((g) => Library.channels(g).map((c) => c.n), lib.music);
    ok('a TV group keeps its TV channels, not its station', music.join() === 'Music Video Channel', music);
    ok('Radio is in the side menu', await ev(() => !!document.querySelector('.tab[data-tab="radio"]')));
    await ev(() => Views.switchTab('radio'));
    await page.waitForTimeout(600);
    const rg = await ev(() => Library.radioGroups().map((g) => g.name + ' ' + g.count));
    ok('the Radio screen\'s groups', rg.join('|') === 'All stations 4|Jazz 2|News and talk 1|Music 1', rg);
    const list = await ev(() => [...document.querySelectorAll('#raList .row')].filter((r) => r.style.display !== 'none').map((r) => r.querySelector('.name').textContent));
    ok('its stations listed', list.join() === 'Night Jazz Radio,Bayside Blues,City Talk 24,Sunwave FM', list);
    // OK plays the first station here, on the TV's own player, with no picture over the list.
    await press('ok');
    await page.waitForTimeout(5000);
    const p1 = await ev(() => ({ playing: Views.playing && Views.playing.n, radio: Player.radio, url: Player.radioUrl, kind: Player._test && Player._test.kind, t: document.getElementById('video').currentTime,
      off: document.getElementById('stage').classList.contains('off'), on: document.body.classList.contains('radio-on') }));
    ok('the station plays', p1.playing === 'Night Jazz Radio' && p1.radio && /\/stream\/jazz\.mp3$/.test(p1.url) && p1.t > 1, p1);
    ok('on the TV\'s own player, the window hidden', p1.kind === 'native' && p1.off && p1.on, p1);
    await page.waitForFunction(() => { const n = Radio._now(); return n.info && n.info.title; }, null, { timeout: 25000 }).catch(() => {});
    const side = await ev(() => ({ song: document.querySelector('#raSide .ra-song').textContent, artist: document.querySelector('#raSide .ra-artist').textContent, meta: document.querySelector('#raSide .ra-meta').textContent,
      row: document.querySelector('#raList .row.playing .sub').textContent }));
    ok('what it plays now, read from the stream', side.song === 'Blue Lanterns' && side.artist === 'The Harbor Trio', side);
    ok('with its sound and genre', /MP3/.test(side.meta) && /64 kbps/.test(side.meta) && /Jazz/.test(side.meta), side.meta);
    ok('and the song on its row', side.row === '♪ The Harbor Trio - Blue Lanterns', side.row);
    await shot('radio-screen');
    // OK again: full screen, the station large.
    await press('ok');
    await page.waitForTimeout(1200);
    const f = await ev(() => { const el = document.getElementById('radioFull'); return { full: Views.full, shown: !!el && getComputedStyle(el).display !== 'none', name: el && el.querySelector('.rf-name').textContent, song: el && el.querySelector('.rf-song').textContent }; });
    ok('full screen shows the station', f.full && f.shown && f.name === 'Night Jazz Radio' && f.song === 'Blue Lanterns', f);
    await press('back');
    await page.waitForTimeout(300);
    await shot('radio-full');
    // CH +: the next station of the group, here the .pls one, whose stream it names plays.
    await press('chup');
    await page.waitForTimeout(6000);
    const p2 = await ev(() => ({ playing: Views.playing && Views.playing.n, url: Player.radioUrl, t: document.getElementById('video').currentTime, full: Views.full }));
    ok('CH + goes to the next station', p2.playing === 'Bayside Blues' && p2.full, p2);
    ok('its .pls read for the stream', /\/stream\/pls\.mp3$/.test(p2.url) && state.asks.indexOf('/jazz.pls') >= 0 && p2.t > 1, p2);
    // OK: back to the list, still playing.
    await press('ok');
    await page.waitForTimeout(1500);
    const back = await ev(() => ({ tab: Views.tab, full: Views.full, playing: Views.playing && Views.playing.n, t: document.getElementById('video').currentTime, sel: document.querySelector('#raList .row.sel .name').textContent }));
    await page.waitForTimeout(1500);
    const t2 = await ev(() => document.getElementById('video').currentTime);
    ok('OK comes back to Radio, still playing', back.tab === 'radio' && !back.full && back.playing === 'Bayside Blues' && t2 > back.t, { back, t2 });
    ok('on the station playing', back.sel === 'Bayside Blues', back.sel);
    // Stop.
    await press('stop');
    await page.waitForTimeout(500);
    ok('Stop stops it', await ev(() => !Views.playing && !document.body.classList.contains('radio-on')));
    // An AAC station.
    await ev(() => { const c = Library.radioChannels(Library.RADIO_ALL).find((x) => x.n === 'City Talk 24'); Views.startChannel(c, true); });
    await page.waitForTimeout(5000);
    ok('an AAC station plays', await ev(() => Player.radio && document.getElementById('video').currentTime > 1), await ev(() => ({ t: document.getElementById('video').currentTime, err: document.getElementById('video').error && document.getElementById('video').error.message })));
    // Leaving the screen stops the station.
    await ev(() => Views.switchTab('guide'));
    await page.waitForTimeout(800);
    ok('leaving Radio stops the station', await ev(() => !Views.playing));
    // Switched off: the stations back in the lists, no Radio in the menu.
    await ev(() => { Store.settings.radioApart = false; Store.saveSettings(); Library.dirty(); Views.buildTabs(); });
    const off = await ev(() => ({ tab: !!document.querySelector('.tab[data-tab="radio"]'), groups: Library.groups().map((g) => g.name), music: Library.channels((Library.groups().find((g) => g.name === 'Music') || {}).id).map((c) => c.n) }));
    ok('switched off: Radio leaves the menu', !off.tab, off);
    ok('and the stations are back in their groups', off.groups.indexOf('Jazz') >= 0 && off.music.indexOf('Sunwave FM') >= 0, off);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('no exception', false, e.stack); }
  await b.close(); mock.close();
  console.log(fails ? fails + ' failed' : 'all radio screen checks passed');
  process.exit(fails ? 1 : 0);
});
