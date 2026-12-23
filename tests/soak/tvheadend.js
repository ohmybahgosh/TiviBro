/* A Tvheadend server as a playlist (discussion #509): its channels with tags as groups, logos and the server's own
   guide; a channel plays through the helper; Record sets a timer on the server, and the server's recordings show in
   Recordings, where one plays and is deleted.  Against the mock server (tests/mock/mock_tvh.js), started here.
     npm run serve &
     node tests/soak/tvheadend.js */
'use strict';
const { chromium } = require('playwright');
const M = require('../mock/mock_tvh.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 400) : '')); if (!c) fails++; };
M.start(0, async (mock, state) => {
  const SET = { meter: 'off', playlists: [{ id: 'p1', name: 'Tvheadend', type: 'tvh', server: '127.0.0.1:' + mock.address().port, user: M.USER, pass: M.PASS, providerEpg: 'xmltv' }], active: 'p1' };
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('k')) { localStorage.clear(); localStorage.setItem('tivibro.settings', s); sessionStorage.setItem('k', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); }, [JSON.stringify(SET)]);
  const ev = (f, a) => page.evaluate(f, a);
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
    const got = await ev(() => ({ n: Library.count(), groups: Library.data.groups.map((g) => g.name), logo: Library.data.channels[0].logo, url: Library.data.channels[0].url }));
    ok('the server\'s enabled channels', got.n === 3, got);
    ok('its tags as groups', got.groups.join() === 'News,Sports,TV channels', got.groups);
    ok('a logo from the server through the helper', /\/tvh\/img\/7\?tvh=/.test(got.logo), got.logo);
    // The guide from the server (its XMLTV through the helper).
    await page.waitForFunction(() => (Epg.request(Library.data.channels[0]) || []).length > 0, null, { timeout: 30000 }).catch(() => {});
    const progs = await ev(() => (Epg.request(Library.data.channels[0]) || []).map((p) => p.t));
    ok('the server\'s guide', progs.length >= 5 && /Test News show/.test(progs[0]), progs);
    // A channel plays through the helper, the server's stream asked as it comes.
    const link = await ev(() => Source.streamUrl(Library.data.channels[0]));
    ok('a channel\'s link is the helper\'s', /127\.0\.0\.1:47811\/tvh\/play\/c\d{31}\.ts\?tvh=/.test(link), link);
    const head = await ev((u) => fetch(u).then((r) => r.arrayBuffer().then((x) => ({ s: r.status, t: r.headers.get('content-type'), n: x.byteLength }))), link);
    ok('the stream comes', head.s === 200 && head.t === 'video/mp2t' && head.n === 188 * 400, head);
    await ev(() => Views.startChannel(Library.data.channels[0], false, () => Views.goFull()));
    await page.waitForTimeout(3000);
    ok('the player asked the server for the channel', state.asks.some((p) => /^\/stream\/channel\/c0+1$/.test(p)), state.asks.slice(-5));
    await ev(() => Views.showGuide && Views.showGuide());
    // Record on a later programme: a timer on the server, no drive needed.
    const later = await ev(() => { const c = Library.data.channels[1], p = (Epg.request(c) || []).filter((x) => x.s > Date.now())[1]; const m = Record.menuItem(c, p); return m ? { label: m.label, sub: m.sub, t: p.t } : null; });
    ok('Record says the server records it', later && later.label === 'Record' && /on the Tvheadend server/.test(later.sub), later);
    await ev(() => { const c = Library.data.channels[1], p = (Epg.request(c) || []).filter((x) => x.s > Date.now())[1]; return Record.menuItem(c, p).action(); });
    await page.waitForFunction(() => Record.recs.some((r) => r.where === 'tvh'), null, { timeout: 15000 }).catch(() => {});
    const recs = await ev(() => Record.recs.map((r) => ({ id: r.id, t: r.title, st: r.status, ch: r.channel, w: r.where })));
    ok('the server has it, by its programme', Object.keys(state.dvr).length === 1 && recs.length === 1 && recs[0].t === later.t && recs[0].st === 'scheduled' && recs[0].ch === 'Test Sports', recs);
    const marked = await ev(() => { const c = Library.data.channels[1], p = (Epg.request(c) || []).filter((x) => x.s > Date.now())[1]; const m = Record.menuItem(c, p); return m && m.label; });
    ok('the guide knows it records (Cancel recording)', marked === 'Cancel recording', marked);
    // Finished on the server: in Recordings, plays from the server, then deleted there.
    const uuid = Object.keys(state.dvr)[0];
    state.dvr[uuid].kind = 'finished'; state.dvr[uuid].filesize = 75200; state.dvr[uuid].sched_status = '';
    await ev(() => Record.list());
    await ev(() => { Views.stopAll(); Views.switchTab('recordings'); });
    await page.waitForTimeout(1500);
    const screen = await ev(() => document.body.innerText);
    ok('Recordings shows it, on the server', screen.indexOf(later.t) >= 0 && /On the Tvheadend server/.test(screen), screen.slice(0, 600));
    const before = state.asks.length;
    await ev(() => Record.watch(Record.recs[0], true));
    await page.waitForTimeout(3000);
    ok('it plays from the server', state.asks.slice(before).some((p) => p === '/dvrfile/' + uuid), state.asks.slice(before));
    await ev(() => Views.back && Views.back());
    await ev(() => Record.remove(Record.recs[0].id));
    ok('deleted on the server', Object.keys(state.dvr).length === 0 && (await ev(() => Record.recs.length)) === 0);
    // Record every episode on a Tvheadend channel: the server's own rule, and the sweep leaves that channel to it.
    const said = await ev(() => RecRules.fromPhone({ kind: 'series', k: Library.data.channels[1].k, title: 'Test Sports show 4', nw: true, keep: 2 }));
    await ev(() => Record.list());
    const rule = await ev(() => Record.rules.map((r) => ({ id: r.id, tvh: r.tvh, d: RecRules.describe(r) }))[0]);
    ok('a series rule kept by the server', /Tvheadend server records every episode/.test(said) && rule && rule.tvh && Object.keys(state.autorec).length === 1 && /on the Tvheadend server/.test(rule.d), [said, rule]);
    const mine = await ev((id) => Record.recs.filter((r) => r.rule === id).map((r) => r.title), rule.id);
    ok('what the server scheduled is the rule\'s, once', mine.length === 1 && mine[0] === 'Test Sports show 4' && Object.keys(state.dvr).length === 1, [mine, Object.keys(state.dvr).length]);
    await ev((id) => RecRules.stopRule(id).then(() => Record.list()), rule.id);
    ok('stopping the rule removes it on the server, with what it scheduled', Object.keys(state.autorec).length === 0 && Object.keys(state.dvr).length === 0 && (await ev(() => Record.rules.length)) === 0);
    // Stop on one recording now keeps it on the server.
    await ev(() => Record.now(Library.data.channels[0], { t: 'Now', s: Date.now(), e: Date.now() + 600000 }, true));
    const nowId = Object.keys(state.dvr)[0]; state.dvr[nowId].sched_status = 'recording';
    await ev(() => Record.list().then(() => Record.stop(Record.recs.find((r) => r.where === 'tvh').id, true)));
    ok('Stop on a recording now keeps it', state.stops === 1 && state.dvr[nowId] && state.dvr[nowId].kind === 'finished');
    await ev(() => Record.remove(Record.recs.find((r) => r.where === 'tvh').id, true));
    // The stream profile: the server's H.264 one for the next channel.
    const prof = await ev(() => { const pl = Store.settings.playlists[0]; pl.tvhProfile = 'webtv-h264-aac-matroska'; return Source.streamUrl(Library.data.channels[0]); });
    ok('a stream profile reaches the server', /\/tvh\/play\/c\d{31}\.mkv\?tvh=.*&profile=webtv-h264-aac-matroska$/.test(prof), prof);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end: ' + e.message, false); }
  await b.close(); mock.close();
  console.log(fails ? fails + ' failures' : 'all Tvheadend checks passed');
  process.exit(fails ? 1 : 0);
});
