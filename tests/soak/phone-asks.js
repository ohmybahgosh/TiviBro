/* The phone app's questions for TiviBro (POST /v1/ask), with TiviBro in a browser and the reference
   client as the phone: the guide, a channel's schedule, reminders, recordings, favorites, Movies and Shows, typing
   into the TV, a backup, and adding a playlist from a shared link.
     node tests/soak/phone-asks.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const C = require('../../scripts/companion/tb-phone.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const RELAY = 'http://127.0.0.1:47811';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
const ctl = (u, body) => fetch(RELAY + u, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let s = await ctl('/companion/status');
  for (const p of s.phones) await ctl('/companion/forget', { id: p.id });
  await ctl('/companion/set', { on: true });
  s = await ctl('/companion/pair', { open: true });
  const cred = await C.pair({ host: '127.0.0.1', port: s.port }, s.pairing.code, { name: 'Ask test' });
  const ask = (w, a, o) => C.ask(cred, w, a, o).then((r) => r.data);

  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);

  // The guide: a page of channels with what is on at a time, and the two after.
  let g = null;
  for (let i = 0; i < 8; i++) { g = await ask('guide', { offset: 0, limit: 20 }); if (!g.pending) break; await wait(1000); }
  const total = await ev(() => Library.channels(Library.ALL).length);
  ok('the guide comes a page at a time', g.total === total && g.rows.length === Math.min(20, total), JSON.stringify({ total: g.total, rows: g.rows.length }));
  const withProg = g.rows.filter((r) => r.p && r.p.length);
  ok('with programmes, now first', withProg.length > 0 && withProg.every((r) => r.p[0].e > Date.now() && r.p[0].t), JSON.stringify(withProg[0]));
  const later = Date.now() + 3 * 3600e3;
  const g2 = await ask('guide', { offset: 0, limit: 20, at: later });
  const r2 = g2.rows.find((r) => r.p && r.p.length);
  ok('and at a later time', r2 && r2.p[0].e > later, JSON.stringify(r2));
  // A TV show TMDB knows (series.js) comes with its poster and facts, marked as a series, as on the TV.
  await ev(() => { window.__seriesOf = Series.known; window.__moviesOf = Movies.of; Movies.of = () => null; Series.known = (c, p) => (p && p.t ? { poster: 'http://img.example/show.jpg', year: '2009', network: 'NBC', genre: 'Comedy', rating: '8.1' } : null); });
  const g3 = await ask('guide', { offset: 0, limit: 20 });
  await ev(() => { Series.known = window.__seriesOf; Movies.of = window.__moviesOf; });
  const shp = g3.rows.map((r) => r.p && r.p[0]).find((p) => p && p.m);
  ok('a TV show in the guide has its poster and facts for the phone', shp && shp.m.k === 's' && shp.m.i === 'http://img.example/show.jpg' && shp.m.n === 'NBC' && shp.m.y === '2009', JSON.stringify(shp));

  // What's on now comes with a few lines of its description (the mock's guide has them), and the guide's marks.
  let gdx = null;
  for (let i = 0; i < 5; i++) { gdx = await ask('guide', { offset: 0, limit: 20 }); if (gdx.rows.some((r) => r.p && r.p[0] && r.p[0].d)) break; await wait(800); }
  const wdx = gdx.rows.map((r) => r.p && r.p[0]).filter((p) => p && p.d);
  ok('the guide: what\'s on now has a few lines of its description', wdx.length > 0 && wdx.every((p) => p.d.length <= 200), JSON.stringify(gdx.rows.slice(0, 2)));
  ok('…only what\'s on now (the next ones stay short)', gdx.rows.every((r) => !r.p || r.p.slice(1).every((p) => !p.d)));
  ok('…and no working fields leak out', gdx.rows.every((r) => !r.p || r.p.every((p) => !('_p' in p) && !('_c' in p))));

  // The phone's Search: channels by name, what's on now and later, in one answer.
  const fw = withProg[0].p[0].t.split(' ')[0], chName = await ev((k) => Library.name(Library.find(k)), withProg[0].k);
  const fd = await ask('find', { q: fw });
  ok('Search from the phone: programmes on now matching the words, each with its channel', fd.now.length > 0 && fd.now.every((p) => p.k && p.n && p.t.toLowerCase().indexOf(fw.toLowerCase()) >= 0 && p.s <= Date.now()), JSON.stringify(fd.now.slice(0, 2)));
  const fc = await ask('find', { q: chName.slice(0, 5) });
  ok('…and channels by name, with what\'s on them', fc.chans.some((c) => c.n === chName && c.k), JSON.stringify(fc.chans.slice(0, 3)));
  ok('…one letter finds nothing (two at least)', (await ask('find', { q: 'a' })).chans.length === 0);
  ok('the guide: a channel\'s picture (HD, 4K) when its name says', g.rows.every((r) => !r.q || /^(SD|HD|FHD|4K)$/.test(r.q)));
  // One programme in full, for the phone's details sheet.
  const k0 = withProg[0].k, p0 = withProg[0].p[0];
  const det = await ask('prog', { k: k0, s: p0.s });
  ok('a programme in full: its title, times, channel and description', det.t === p0.t && det.s === p0.s && det.k === k0 && det.ch && typeof det.d === 'string' && det.d.length > 0, JSON.stringify(det).slice(0, 300));
  ok('…and other showings, as a list', Array.isArray(det.more));
  const gone = await ask('prog', { k: k0, s: 1 }).then(() => 'answered', (e) => e.message);
  ok('a programme no longer in the guide: said so', /no longer in the guide/.test(gone), gone);
  const cuK = await ev(() => { const c = Library.channels(Library.ALL).find((x) => x.arch); return c && c.k; });
  if (cuK) {
    const cs = await ask('schedule', { k: cuK });
    const nowP = cs.progs.find((p) => p.s <= Date.now() && p.e > Date.now());
    const cd = await ask('prog', { k: cuK, s: nowP.s });
    ok('on a catch-up channel, a programme on now can be watched from the start', cd.cu === 1 && cd.arch > 0, JSON.stringify(cd).slice(0, 200));
    await ask('catchup', { k: cuK, s: nowP.s });
    await wait(1500);
    ok('…and Watch from the start plays it on the TV from its start', await ev((k) => Views.playing && Views.playing.k === k, cuK));
    await ev(() => { if (Views.full) Views.runAction('exit', 'player'); });
  }

  // One channel's schedule, and a reminder.
  const k = withProg[0].k;
  const sch = await ask('schedule', { k });
  ok('a channel\'s schedule lists its programmes', sch.k === k && sch.progs.length >= 3 && sch.progs.every((p) => p.t && p.s && p.e), JSON.stringify(sch).slice(0, 200));
  const fut = sch.progs.find((p) => p.s > Date.now());
  let rr = await ask('remind', { k, s: fut.s, on: true });
  ok('a reminder from the phone is set on the TV', rr.on && await ev((x) => Store.edits.reminders.some((r) => r.k === x.k && r.s === x.s), { k, s: fut.s }));
  const sch2 = await ask('schedule', { k });
  ok('and shows in the schedule', sch2.progs.find((p) => p.s === fut.s).r === 1);
  await ask('remind', { k, s: fut.s, on: false });
  ok('and comes off again', await ev((x) => !Store.edits.reminders.some((r) => r.k === x.k && r.s === x.s), { k, s: fut.s }));

  // Recordings (the phone's Recordings screen, a programme's Record and a channel's Record now), to a USB drive
  // stood in for by a folder (service/record.js looks in /tmp/usb/<disk>/<partition>).
  require('fs').mkdirSync('/tmp/usb/sdz/PHONETEST', { recursive: true });
  await ev(() => Record.drives());
  let rl = await ask('recordings', { op: 'list' });
  // Left over from an earlier run (the helper keeps its list): cleared first.
  for (const r of rl.items) { if (r.st === 'recording' || r.st === 'scheduled') await ask('recordings', { op: 'stop', id: r.id }); await ask('recordings', { op: 'delete', id: r.id }).catch(() => {}); }
  ok('the phone gets the recordings and the drive', rl && Array.isArray(rl.items) && rl.drive && rl.drive.name, JSON.stringify(rl).slice(0, 200));
  rl = await ask('recordings', { op: 'add', k, s: fut.s });
  const rsch = rl.items.find((r) => r.k === k && r.st === 'scheduled');
  ok('Record on a programme still to come schedules it', !!rsch && /Will record/.test(rl.msg), JSON.stringify(rl).slice(0, 300));
  const pd = await ask('prog', { k, s: fut.s });
  ok('the programme says it is set to record, with the recording', pd.rec === 'sched' && pd.recId === (rsch && rsch.id), JSON.stringify({ rec: pd.rec, id: pd.recId }));
  rl = await ask('recordings', { op: 'add', k, s: fut.s });
  ok('asking again does not record it twice', rl.items.filter((r) => r.k === k && r.st === 'scheduled').length === 1 && /Already/.test(rl.msg), rl.msg);
  rl = await ask('recordings', { op: 'stop', id: rsch.id });
  ok('Cancel recording from the phone', rl.items.find((r) => r.id === rsch.id).st === 'cancelled' && /cancelled/.test(rl.msg), rl.msg);
  rl = await ask('recordings', { op: 'delete', id: rsch.id });
  ok('and deleting it', !rl.items.some((r) => r.id === rsch.id), rl.msg);
  rl = await ask('recordings', { op: 'now', k });
  const rlive = rl.items.find((r) => r.k === k && r.st === 'recording');
  ok('Record now on a channel', !!rlive && /Recording/.test(rl.msg), JSON.stringify(rl).slice(0, 300));
  const del0 = await C.ask(cred, 'recordings', { op: 'delete', id: rlive.id }).catch((e) => e);
  ok('a recording still recording is not deleted', del0.code === 'tv' && /Stop the recording first/.test(del0.message), del0.message);
  rl = await ask('recordings', { op: 'stop', id: rlive.id });
  ok('Stop recording from the phone keeps what was recorded', rl.items.find((r) => r.id === rlive.id).st !== 'recording' && /stopped/.test(rl.msg), rl.msg);
  await ask('recordings', { op: 'delete', id: rlive.id });
  // Recording rules from the phone (recrules.js fromPhone): a custom recording every weekday, changed, then stopped.
  const at0 = Date.now() + 3 * 3600e3;
  rl = await ask('recordings', { op: 'rule', rule: { kind: 'time', k, title: 'Phone rule', start: at0, dur: 1800000, days: [1, 2, 3, 4, 5], keep: 2 } });
  const pr = (rl.rules || []).find((u) => u.t === 'Phone rule');
  ok('a custom recording on chosen days from the phone is a rule on the TV', !!pr && pr.kind === 'time' && pr.days.join() === '1,2,3,4,5' && pr.keep === 2 && pr.n >= 3 && /Will record/.test(rl.msg), JSON.stringify(rl.rules) + ' ' + rl.msg);
  ok('its recordings carry the rule', rl.items.filter((r) => r.rule === (pr && pr.id)).length === (pr && pr.n));
  rl = await ask('recordings', { op: 'rule', rule: { id: pr.id, kind: 'time', k, title: 'Phone rule', start: at0, dur: 3600000, days: [0, 6], keep: 0 } });
  const pr2 = rl.rules.find((u) => u.id === pr.id);
  ok('changed from the phone: the same rule, scheduled again by it', pr2 && pr2.days.join() === '0,6' && pr2.dur === 3600000 && rl.items.filter((r) => r.rule === pr.id && r.st === 'scheduled').every((r) => r.e - r.s === 3600000), JSON.stringify(pr2));
  rl = await ask('recordings', { op: 'unrule', id: pr.id });
  ok('and stopped from the phone, with what it had scheduled', !rl.rules.some((u) => u.id === pr.id) && !rl.items.some((r) => r.rule === pr.id) && /Stopped/.test(rl.msg), rl.msg);
  rl = await ask('recordings', { op: 'rule', rule: { kind: 'series', k, title: fut.t, nw: 1 } });
  const ps = rl.rules.find((u) => u.kind === 'series');
  ok('Every episode from the phone is a series rule', !!ps && ps.t === fut.t && ps.nw === 1 && /every episode/i.test(rl.msg), JSON.stringify(rl.rules));
  rl = await ask('recordings', { op: 'unrule', id: ps.id });
  for (const r of rl.items) { if (r.st === 'recording' || r.st === 'scheduled') await ask('recordings', { op: 'stop', id: r.id }); await ask('recordings', { op: 'delete', id: r.id }).catch(() => {}); }
  const st0 = await ev(() => JSON.stringify(Phone && typeof Record !== 'undefined' ? Record.shown() : null));
  ok('the TV tells the phone it records', st0 === 'true', st0);

  // Favorites.
  const fk = g.rows[3].k;
  let f = await ask('fav', { k: fk, on: true });
  ok('a favorite from the phone', f.on && await ev((x) => Library.isFav(x), fk));
  let l = null;
  for (let i = 0; i < 10; i++) { l = await C.call(cred, 'GET', '/v1/lineup'); if (l.channels && l.channels.find((c) => c.k === fk && c.fav)) break; await wait(500); }
  ok('the phone\'s channel list follows', !!(l.channels && l.channels.find((c) => c.k === fk && c.fav)));
  f = await ask('fav', { k: fk, on: false });
  ok('and off again', !f.on && await ev((x) => !Library.isFav(x), fk));

  // A channel whose last tries failed (issue #37): "not playing lately" in the phone's list and guide.
  const dk = g.rows[4].k;
  await ev((k) => { const c = Library.data.channels.find((x) => x.k === k); DeadList.failed(c, '', 404); DeadList.failed(c, '', 404); }, dk);
  for (let i = 0; i < 20; i++) { l = await C.call(cred, 'GET', '/v1/lineup'); if (l.channels && l.channels.find((c) => c.k === dk && c.dead)) break; await wait(500); }
  ok('a channel not playing lately is marked in the phone\'s list (and only that one)', !!(l.channels && l.channels.find((c) => c.k === dk && c.dead === 1)) && l.channels.filter((c) => c.dead).length === 1);
  const gd = await ask('guide', { offset: 0, limit: 20 });
  ok('and in the phone\'s guide', gd.rows.find((r) => r.k === dk).dead === 1 && gd.rows.filter((r) => r.dead).length === 1, JSON.stringify(gd.rows[4]).slice(0, 200));
  await ev((k) => { DeadList.played(Library.data.channels.find((x) => x.k === k), ''); }, dk);
  for (let i = 0; i < 20; i++) { l = await C.call(cred, 'GET', '/v1/lineup'); if (l.channels && !l.channels.some((c) => c.dead)) break; await wait(500); }
  ok('once it plays, the mark goes on the phone too', !l.channels.some((c) => c.dead) && !(await ask('guide', { offset: 0, limit: 20 })).rows.some((r) => r.dead));

  // Movies and Shows.
  const mc = await ask('vodcats', { kind: 'movie' });
  ok('movie categories, as on the TV', mc.cats.length > 2 && mc.cats.some((c) => c.id === '_all'), JSON.stringify(mc.cats.slice(0, 4)));
  const mi = await ask('voditems', { kind: 'movie', cat: '_all', offset: 0, limit: 5 });
  ok('movies a page at a time', mi.total > 5 && mi.items.length === 5 && mi.items.every((x) => x.id && x.n), JSON.stringify(mi.items[0]));
  const q = mi.items[0].n.split(' ')[0];
  const ms = await ask('voditems', { kind: 'movie', q });
  ok('searching movies', ms.items.length > 0 && ms.items.every((x) => x.n.toLowerCase().includes(q.toLowerCase())), q);
  const info = await ask('vodinfo', { kind: 'movie', id: mi.items[0].id });
  ok('a movie\'s details', info.n === mi.items[0].n && info.plot && info.year, JSON.stringify(info).slice(0, 200));
  // My list and watched marks from the phone or a script (discussion #430): idempotent, and seen in the lists.
  const m0 = mi.items[0].id;
  const on1 = await ask('vodmine', { kind: 'movie', id: m0, on: true }), on2 = await ask('vodmine', { kind: 'movie', id: m0, on: true });
  ok('vodmine puts a movie on My list, and asking again changes nothing', on1.mine && on1.changed && on2.mine && !on2.changed, JSON.stringify([on1, on2]));
  const my = await ask('voditems', { kind: 'movie', cat: '_my' }), inf2 = await ask('vodinfo', { kind: 'movie', id: m0 });
  ok('…it is in My list, marked mine in the items and the details', my.items.some((x) => x.id === m0 && x.mine === 1) && inf2.mine === true, JSON.stringify(my.items.slice(0, 2)));
  const off1 = await ask('vodmine', { kind: 'movie', id: m0, on: false });
  ok('…and off it again', !off1.mine && off1.changed && !(await ask('voditems', { kind: 'movie', cat: '_my' })).items.some((x) => x.id === m0));
  const w1 = await ask('vodwatched', { kind: 'movie', id: m0, on: true });
  ok('vodwatched marks a movie watched, seen in its details and the items', w1.watched && w1.changed && (await ask('vodinfo', { kind: 'movie', id: m0 })).w === true && (await ask('voditems', { kind: 'movie', cat: '_all', offset: 0, limit: 5 })).items[0].w === 1);
  await ask('vodwatched', { kind: 'movie', id: m0, on: false });
  ok('…and not watched again', !(await ask('vodinfo', { kind: 'movie', id: m0 })).w);
  const si = await ask('voditems', { kind: 'series', cat: '_all' });
  const sinfo = await ask('vodinfo', { kind: 'series', id: si.items[0].id });
  ok('a show\'s seasons and episodes', sinfo.seasons.length > 0 && sinfo.seasons[0].eps.length > 0 && sinfo.seasons[0].eps[0].id, JSON.stringify(sinfo).slice(0, 200));
  const ep = sinfo.seasons[0].eps[1] || sinfo.seasons[0].eps[0];
  const we = await ask('vodwatched', { kind: 'series', id: si.items[0].id, ep: sinfo.seasons[0].eps[0].id, on: true });
  ok('vodwatched marks one episode of a show', we.watched && (await ask('vodinfo', { kind: 'series', id: si.items[0].id })).seasons[0].eps[0].w === true);
  await ask('vodwatched', { kind: 'series', id: si.items[0].id, ep: sinfo.seasons[0].eps[0].id, on: false });
  // …and it reaches Trakt with the episode's season and number (Trakt stood in for and connected, the show known on TMDB).
  await ev(() => { window.__tk = []; window.__tw = [Trakt.connected, Trakt.markEpisodes, Series.show]; Trakt.connected = () => true; Trakt.markEpisodes = (id, eps, on) => window.__tk.push([id, eps, on]); Series.show = () => ({ id: 'tmdb:tv:1400' }); });
  await ask('vodwatched', { kind: 'series', id: si.items[0].id, ep: sinfo.seasons[0].eps[0].id, on: true });
  await page.waitForFunction(() => window.__tk.length > 0, null, { timeout: 8000 }).catch(() => {});
  const tkEp = await ev(() => window.__tk);
  ok('…and Trakt hears of the episode, by its season and number', tkEp.length === 1 && tkEp[0][0] === 'tmdb:tv:1400' && tkEp[0][1][0][0] === sinfo.seasons[0].s && tkEp[0][1][0][1] === sinfo.seasons[0].eps[0].e && tkEp[0][2] === true, JSON.stringify(tkEp));
  await ask('vodwatched', { kind: 'series', id: si.items[0].id, ep: sinfo.seasons[0].eps[0].id, on: false });
  await ev(() => { Trakt.connected = window.__tw[0]; Trakt.markEpisodes = window.__tw[1]; Series.show = window.__tw[2]; });
  // The side menu open on the TV when the phone starts it (discussion #36: it stayed drawn over Movies).
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400);
  const navWas = await ev(() => document.body.classList.contains('nav-open'));
  await ask('vodplay', { kind: 'series', id: si.items[0].id, ep: ep.id });
  await page.waitForFunction(() => Views.mode === 'vod', null, { timeout: 15000 }).catch(() => {});
  const playing = await ev(() => Views.vod && Views.vod.meta && Views.vod.meta.title);
  ok('an episode picked on the phone plays on the TV', !!playing && playing.indexOf(sinfo.n) === 0, playing);
  ok('...and the side menu that was open on the TV is put away', navWas && !(await ev(() => document.body.classList.contains('nav-open'))), String(navWas));
  await ev(() => { Views.stopAll(); Views.switchTab('live'); });
  await page.waitForTimeout(800);

  // My media on the phone: the shelves as categories, a movie's details, and playing it on the TV.
  ok('no My media tab without a source', (await ask('vodcats', { kind: 'media' })).none === true);
  await ev(() => {
    const id = MediaStore.addSource({ type: 'dlna', name: 'Home server', control: 'http://127.0.0.1:9/ctl' });
    const u = 'http://127.0.0.1:8077/movie/demo/demo/Moana.2.2024.mp4';
    MediaStore.applyScan(id, { movies: [
      { id: 'd:/m/a.mkv', title: 'Moonlight Harbor', year: '2015', file: 'Moonlight.Harbor.2015.1080p.mkv', size: 8e9, ext: 'mkv', info: ['1080p'], url: u },
      { id: 'd:/m/b.mkv', title: 'The Glass Orchard', year: '2017', file: 'b.mkv', size: 6e9, ext: 'mkv', info: [], url: u }] });
  });
  await page.waitForTimeout(600);
  const md_mc = await ask('vodcats', { kind: 'media' });
  ok('My media on the phone: its shelves', md_mc.cats.map((c) => c.id).indexOf('browse') < 0 && md_mc.cats.filter((c) => c.id === 'all')[0].count === 2, JSON.stringify(md_mc));
  const md_mm = await ask('voditems', { kind: 'media', cat: 'all' });
  // A to Z without "The": The Glass Orchard, then Moonlight Harbor.
  ok('its movies', md_mm.total === 2 && md_mm.items[0].n === 'The Glass Orchard' && md_mm.items[1].n === 'Moonlight Harbor' && md_mm.items[1].y === '2015', JSON.stringify(md_mm));
  const moon = md_mm.items.filter((x) => x.n === 'Moonlight Harbor')[0] || md_mm.items[0];
  const md_mf = await ask('voditems', { kind: 'media', q: 'glass' });
  ok('searching My media', md_mf.items.length === 1 && md_mf.items[0].n === 'The Glass Orchard');
  const md_mdi = await ask('vodinfo', { kind: 'media', id: moon.id });
  ok('a movie\'s details, with its file and source', md_mdi.n === 'Moonlight Harbor' && /1080p/.test(md_mdi.media) && /Home server/.test(md_mdi.media), JSON.stringify(md_mdi));
  await ask('vodplay', { kind: 'media', id: moon.id, fromStart: true });
  await page.waitForFunction(() => Views.mode === 'vod', null, { timeout: 15000 }).catch(() => {});
  const md_mp = await ev(() => ({ tab: Views.tab, title: Views.vod && Views.vod.meta && Views.vod.meta.title, local: !!(Views.vod && Views.vod.meta && Views.vod.meta.local) }));
  ok('a movie picked on the phone plays from My media on the TV', md_mp.tab === 'media' && md_mp.local && /Moonlight Harbor/.test(md_mp.title || ''), JSON.stringify(md_mp));
  await ev(() => { Views.stopAll(); MediaStore.sources().forEach((x) => MediaStore.removeSource(x.id)); Views.switchTab('live'); });
  await page.waitForTimeout(800);

  // My media sources from the phone (sealed): the list, adding, removing, the TMDB token; and the
  // Settings rows the phone does itself.
  const mmPlain = await C.ask(cred, 'mymedia', { op: 'sources' }).catch((e) => e);
  ok('My media sources need a sealed request', mmPlain instanceof Error || (mmPlain && mmPlain.error), JSON.stringify(mmPlain && (mmPlain.message || mmPlain)));
  const mm = (w, a) => C.ask(cred, 'mymedia', Object.assign({ op: w }, a || {}), { seal: true }).then((r) => r.data, (e) => ({ err: e.message }));
  ok('no sources yet', JSON.stringify((await mm('sources')).sources) === '[]');
  const setp = await ask('settings', { op: 'page', sec: 'media', path: [] }, { seal: true });
  const tagged = setp.rows.filter((r) => r.phone).map((r) => r.phone + (r.sid ? ':s' : '')).join();
  ok('Settings > My media: Add media is done on the phone, and TMDB is a way to Online services', /media-add/.test(tagged) && setp.rows.some((r) => r.go === 'keys' && r.label === 'TMDB'), tagged);
  // Browsing is a heading on the page (the same headings as Movies and shows and Plex), not a page of its own.
  const dispAt = setp.rows.findIndex((r) => r.kind === 'head' && r.label === 'Browsing');
  ok('and Order shows by is there, under Browsing', dispAt >= 0 && setp.rows.slice(dispAt).some((r) => r.label === 'Order shows by' && r.kind === 'choice' && r.options.length === 4), setp.rows.map((r) => r.label).join(' | '));
  ok('a WebDAV address must be a web address', /https?:\/\//.test((await mm('addwebdav', { address: 'nas.local/movies' })).err || ''));
  ok('a server needs looking for first', /again/.test((await mm('adddlna', { i: 0 })).err || ''));
  await ev(() => {
    Media.discover = () => Promise.resolve([{ name: 'Living room NAS', control: 'http://127.0.0.1:9/ctl' }]);
    Media.addServer = (sv) => { MediaStore.addSource({ type: 'dlna', name: sv.name, control: sv.control }); return Promise.resolve({ count: 0 }); };
  });
  const disc = await mm('discover');
  ok('looking for servers lists them by name only', JSON.stringify(disc.servers) === '[{"i":0,"name":"Living room NAS"}]', JSON.stringify(disc));
  const added = await mm('adddlna', { i: 0 });
  ok('adding one from the phone', /Living room NAS added/.test(added.msg) && added.sources.length === 1 && added.sources[0].type === 'dlna', JSON.stringify(added));
  const setp2 = await ask('settings', { op: 'page', sec: 'media', path: [] }, { seal: true });
  const lib = setp2.rows.filter((r) => r.label === 'Living room NAS' && r.kind === 'page')[0];
  ok('it is a library page in Settings > My media', !!lib, setp2.rows.map((r) => r.label + ':' + r.kind).join(' | '));
  const libp = await ask('settings', { op: 'page', sec: 'media', path: [lib.i] }, { seal: true });
  const srow = libp.rows.filter((r) => r.phone === 'media-source')[0];
  ok('its page has the phone\'s own form, with its id', srow && srow.sid === added.sources[0].id, JSON.stringify(srow));
  ok('and Holds, Show on Home and Remove library', ['Holds', 'Show on Home', 'Remove library'].every((l) => libp.rows.some((r) => r.label === l)), libp.rows.map((r) => r.label).join(' | '));
  ok('a content choice that isn\'t one is refused', /choices/.test((await mm('mode', { id: added.sources[0].id, mode: 'music' })).err || ''));
  const rm = await mm('remove', { id: added.sources[0].id });
  ok('removing it from the phone', /removed/.test(rm.msg || '') && rm.sources.length === 0, JSON.stringify(rm));
  ok('a token TMDB wouldn\'t take is refused', !!(await mm('token', { token: 'short' })).err);

  // The log for the phone (sealed): the Report a problem text.
  const logAns = await ask('logs', {}, { seal: true });
  // Sports rows from the phone, as Blue on the TV's Sports: leagues shown and the rows' order (no ESPN needed).
  const sr = await ask('sports', { op: 'rows', on: ['nhl', 'laliga', 'nope'], order: ['lg:laliga', 'live'] });
  const srOn = (sr.all || []).filter((r) => r.league && r.on).map((r) => r.league).sort().join();
  ok('sports rows: the leagues shown, unknown ones left out', srOn === 'laliga,nhl', JSON.stringify(sr.all));
  ok('sports rows: the order asked first, the rest after', sr.all && sr.all[0].id === 'lg:laliga' && sr.all[1].id === 'live' && sr.all.length > 10, JSON.stringify((sr.all || []).slice(0, 3)));
  await ev(() => { delete Store.settings.sportsLeagues; delete Store.settings.sportsOrder; Store.saveSettings(); });
  // Movies on now: without a TMDB token the details come from TheTVDB (alpha 216), so the phone still gets movies.
  const onOff = await ask('onnow', {});
  ok('Movies on now: without a TMDB token, from TheTVDB', !onOff.off && Array.isArray(onOff.on) && onOff.on.every((x) => /^tvdb:/.test(x.id)), JSON.stringify(onOff).slice(0, 300));
  await ev(() => {
    Movies.reset();
    let n = 0; const by = {};
    Media.guideLookup = (t) => { if (!(t in by)) by[t] = n++ < 4 ? { id: 'tmdb:' + n, title: 'Film ' + n, year: '2020', poster: 'http://x/p' + n + '.jpg', backdropHd: 'http://x/b' + n + '.jpg', logo: '', genre: 'Drama', rating: '7' } : null; return Promise.resolve(by[t] ? { metadata: by[t] } : { miss: true }); };
    Media.movieById = () => Promise.resolve({});
    MediaStore.setTmdbToken('mock-user-token-123456789012345');
  });
  for (let n = 0; n < 40 && !(await ev(() => Movies.shelves().on.length + Movies.shelves().soon.length)); n++) await wait(1500);
  const mv = await ask('onnow', {});
  const all = (mv.on || []).concat(mv.soon || []);
  ok('Movies on now: posters, backdrops and the channels showing each', !mv.off && all.length > 0 && all.every((m) => m.title && /p\d\.jpg$/.test(m.poster) && /b\d\.jpg$/.test(m.backdrop) && m.chans.length && m.chans[0].k && m.chans[0].s), JSON.stringify(mv).slice(0, 300));
  const dr = (mv.genres || []).filter((g) => g.t === 'Drama')[0];
  ok('Movies on now: genre shelves, each movie by id and showing', all.length < 2 || (dr && dr.ids.length === new Set(all.map((m) => m.id)).size && dr.ids.every((x) => /^tmdb:\d+\|(on|soon)$/.test(x))), JSON.stringify(mv.genres));
  const sched = await ev(() => { const x = Movies.shelves(); const g = x.on[0] || x.soon[0]; return g && g.c.k; });
  if (sched) { const sc = await ask('schedule', { k: sched }); ok('the schedule marks the movie with its poster', sc.progs.some((p) => p.m && /p\d\.jpg$/.test(p.m.i)), JSON.stringify(sc.progs.filter((p) => p.m)).slice(0, 200)); }
  await ev(() => { MediaStore.setTmdbToken(''); Movies.reset(); });

  // Show or hide channels in a group, hidden ones listed too; saved in one go.
  const gk = await ev(() => { const c = Library.data.channels[0]; return { k: c.k, g: c.g, n: Library.channels(c.g, true).length }; });
  const vis = await ask('vis', { op: 'list', group: '', k: gk.k });
  ok('show or hide: the channel\'s group, every channel ticked', vis.group === gk.g && vis.rows.length === gk.n && vis.rows.every((r) => r.on === 1 && r.k && r.n), JSON.stringify(vis).slice(0, 200));
  const two = vis.rows.slice(0, 2).map((r) => r.k), chg = {}; two.forEach((k) => { chg[k] = false; });
  const saved = await ask('vis', { op: 'save', group: vis.group, changes: chg });
  ok('saving hides them on the TV', /2 hidden/.test(saved.msg) && await ev((ks) => ks.every((k) => Library.isHidden(k)), two), saved.msg);
  const again = await ask('vis', { op: 'list', group: vis.group });
  ok('hidden ones stay in the list, unticked', again.rows.length === gk.n && again.rows.filter((r) => !r.on).map((r) => r.k).join() === two.join(), JSON.stringify(again.rows.filter((r) => !r.on)));
  chg[two[0]] = true; delete chg[two[1]];
  const back = await ask('vis', { op: 'save', group: vis.group, changes: chg });
  ok('and can be shown again', /1 shown/.test(back.msg) && await ev((k) => !Library.isHidden(k), two[0]), back.msg);
  await ev((k) => Library.hideChannel(k, false), two[1]);
  ok('the log reaches the phone, sealed', typeof logAns.text === 'string' && /# TiviBro problem report/.test(logAns.text) && /App log/.test(logAns.text), String(logAns.text).slice(0, 120));
  const lgPlain = await C.ask(cred, 'logs', {}).catch((e) => e);
  ok('and not without sealing', lgPlain instanceof Error || (lgPlain && lgPlain.error), String(lgPlain && (lgPlain.message || lgPlain.error)));

  // Typing into the TV: a rename box.
  await ev(() => UI.prompt('Rename group', 'Old name', function (v) { window.__renamed = v; }));
  await page.waitForTimeout(400);
  let st = null;
  for (let i = 0; i < 20; i++) { st = await C.call(cred, 'GET', '/v1/state'); if (st.state && st.state.inputs) break; await wait(500); }
  const box = st.state && st.state.inputs && st.state.inputs[0];
  ok('the phone sees a text box on the TV, with its label and text', box && box.label === 'Rename group' && box.value === 'Old name' && box.submit === 1, JSON.stringify(st.state && st.state.inputs));
  await ask('input', { id: box.id, value: 'Sports I watch', submit: true }, { seal: true });
  await page.waitForTimeout(300);
  ok('typing on the phone fills it and saves', await ev(() => window.__renamed) === 'Sports I watch');

  // A group with channels All leaves out (a Local channels group keeps stations whose network group is
  // hidden): the phone gets those channels too, marked as not in All, so the group isn't empty there.
  const loc = await ev(() => {
    var pg = Library.groups().filter(function (g) { return !Library.isVirtual(g.id) && !Library.isCustom(g.id); })[0];
    var keys = Library.channels(pg.id).slice(0, 2).map(function (c) { return c.k; });
    var g = Library.createGroup('Local channels'); Library.copyTo(g.id, keys); Library.hideGroup(pg.id, true);
    Phone.sendLineup();
    return { id: g.id, keys: keys, inGroup: Library.channels(g.id).length };
  });
  let lu = null;
  for (let i = 0; i < 12; i++) { lu = await C.call(cred, 'GET', '/v1/lineup'); if (lu.groups && lu.groups.some((g) => g.id === loc.id)) break; await wait(500); }
  const lg = lu.groups && lu.groups.find((g) => g.id === loc.id);
  const got = lg ? lg.keys.map((k) => lu.channels.find((c) => c.k === k)) : [];
  ok('a group with channels All leaves out still lists them on the phone', loc.inGroup === 2 && got.length === 2 && got.every((c) => c && c.na === 1), JSON.stringify({ loc, lg, got }));
  ok('and All on the phone still matches the TV\'s', lu.channels.filter((c) => !c.na).length === await ev(() => Library.channels(Library.ALL).length));
  await ev((x) => { Library.deleteGroup(x.id); Library.groups().forEach(function (g) { Library.hideGroup(g.id, false); }); }, loc);

  // A channel's options from the phone's long press: what it is, your groups, rename, a new group, hide.
  const ck = g.rows[5].k;
  let ci = await ask('chan', { k: ck, op: 'info' });
  ok('a channel\'s options: its name, provider group and your groups', ci.k === ck && ci.name && ci.group && Array.isArray(ci.groups) && !ci.hidden, JSON.stringify(ci));
  ci = await ask('chan', { k: ck, op: 'rename', name: 'Phone Named' });
  ok('renamed from the phone', ci.name === 'Phone Named' && ci.renamed && await ev((k) => Library.name(Library.find(k)) === 'Phone Named', ck));
  ci = await ask('chan', { k: ck, op: 'rename', name: '' });
  ok('and back to the provider\'s name', !ci.renamed && ci.name !== 'Phone Named');
  // A logo of your own (discussion #248): a link, then a small picture, both shown on the TV, then the provider's again.
  const pngLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  ci = await ask('chan', { k: ck, op: 'logo', url: 'https://example.org/my-logo.png' });
  ok('a logo of your own from a link', ci.ownLogo === 1 && ci.logo === 'https://example.org/my-logo.png' && await ev((k) => Views.logoOf(Library.find(k)) === 'https://example.org/my-logo.png', ck), JSON.stringify({ o: ci.ownLogo, l: ci.logo }));
  ci = await ask('chan', { k: ck, op: 'logo', url: pngLogo });
  ok('…or a picture from the phone, kept with the edits', ci.ownLogo === 1 && await ev((x) => Store.edits.logos[x.k] === x.u, { k: ck, u: pngLogo }));
  const badLogo = await ask('chan', { k: ck, op: 'logo', url: 'javascript:alert(1)' }).then(() => 'taken', (e) => String(e.message || e));
  ok('…not just any address', badLogo !== 'taken' && await ev((x) => Store.edits.logos[x.k] === x.u, { k: ck, u: pngLogo }), badLogo);
  ci = await ask('chan', { k: ck, op: 'logo', url: 'https://github.com/tv-logo/tv-logos/blob/main/countries/india/and-pictures-in.png' });
  ok('…a link to a logo\'s GitHub page becomes the picture\'s own link', ci.logo === 'https://raw.githubusercontent.com/tv-logo/tv-logos/main/countries/india/and-pictures-in.png', ci.logo);
  // A logo of your own that doesn't load: the channel's next logo shows instead (the playlist's here), until it loads again.
  const provLogo = await ev((k) => { const c = Library.find(k); return c.logo || ''; }, ck);
  await ask('chan', { k: ck, op: 'logo', url: 'http://127.0.0.1:8077/no-such-logo.png' });
  await ev((k) => { const c = Library.find(k), im = new Image(); im._c = c; im.onerror = function () { Views.logoFailed(this, this._c); }; im.src = Views.logoOf(c); window.__lgImg = im; }, ck);
  await page.waitForFunction((k) => Views.logoOf(Library.find(k)) !== 'http://127.0.0.1:8077/no-such-logo.png', ck, { timeout: 15000 }).catch(() => {});
  ok('…a logo that doesn\'t load gives way to the next one', (await ev((k) => Views.logoOf(Library.find(k)), ck)) === provLogo, await ev((k) => Views.logoOf(Library.find(k)), ck));
  ci = await ask('chan', { k: ck, op: 'logo', url: '' });
  ok('…and back to the provider\'s logo', !ci.ownLogo && await ev((k) => !Store.edits.logos[k], ck));
  ci = await ask('chan', { k: ck, op: 'newgroup', name: 'From the phone' });
  const ng = ci.groups.find((x) => x.name === 'From the phone');
  ok('a new group with the channel in it', ng && ng.has === 1 && await ev((id) => Library.channels(id).length === 1, ng.id), JSON.stringify(ci.groups));
  ci = await ask('chan', { k: ck, op: 'group', group: ng.id, on: false });
  ok('and taken out of it again', ci.groups.find((x) => x.id === ng.id).has === 0);
  ci = await ask('chan', { k: ck, op: 'hide', on: true });
  ok('hidden on the TV from the phone', ci.hidden && await ev((k) => !!Store.edits.hiddenChannels[k], ck));
  await ask('chan', { k: ck, op: 'hide', on: false });
  await ev((id) => Library.deleteGroup(id), ng.id);
  ok('an ordinary channel has no team to follow', ci.team == null || (await ask('chan', { k: ck, op: 'info' })).team === null);
  // A team's own channel: Follow from the phone (My teams).
  const tk = g.rows[6].k;
  const was = await ev((k) => { const c = Library.find(k), n = c.n; c.n = 'NFL | DETROIT LIONS'; Library.data.channels = Library.data.channels.slice(); return n; }, tk);
  ci = await ask('chan', { k: tk, op: 'info' });
  ok('a team channel offers its team', ci.team && ci.team.id === 'nfl:det' && ci.team.on === 0, JSON.stringify(ci.team));
  ci = await ask('chan', { k: tk, op: 'follow', on: true });
  ok('followed from the phone', ci.team.on === 1 && await ev(() => Teams.follows('nfl:det')) && /Following the Detroit Lions/.test(ci.msg), JSON.stringify(ci));
  ci = await ask('chan', { k: tk, op: 'follow', on: false });
  ok('and unfollowed', ci.team.on === 0 && !(await ev(() => Teams.follows('nfl:det'))));
  await ev((x) => { const c = Library.find(x[0]); c.n = x[1]; Library.data.channels = Library.data.channels.slice(); }, [tk, was]);

  // Settings from the phone: every page, the same rows as on the TV, and changes that stick.
  const sa = (o) => ask('settings', o, { seal: true });
  await ev(() => { Store.settings.advView = true; });   // every row in place (Advanced view), as the checks below expect
  const secs = await sa({ op: 'sections' });
  ok('the phone gets the TV\'s settings pages', secs.sections.some((x) => x.id === 'look' && x.title === 'Appearance') && secs.sections.length === 24, secs.sections.length + ' ' + secs.sections.map((x) => x.id).join(' '));
  // A phone in Spanish gets them in Spanish, while the TV stays in its own language; a message from later (a
  // restore point list, after the TV looked it up) too.
  // The everyday sections say what they're set to now, for the phone's big cards; the rest say nothing.
  const sportsSec = secs.sections.find((x) => x.id === 'sports'), lookSec = secs.sections.find((x) => x.id === 'look');
  ok('the phone\'s big cards get what each is set to now', !!(sportsSec && sportsSec.line) && !(lookSec && lookSec.line), JSON.stringify([sportsSec, lookSec]));
  // A search hit for a switch says whether it's on, as the switch on the TV does.
  const clockHits = await sa({ op: 'find', q: 'show clock' });
  const clockHit = (clockHits.hits || []).find((h) => h.label === 'Show clock');
  ok('a search hit shows a switch\'s value', !!clockHit && clockHit.value === ((await ev(() => Store.settings.showClock)) ? 'On' : 'Off'), JSON.stringify(clockHit));
  // The phone's live log: the whole log says where it's up to, then only newer lines come, names taken out.
  const full = await ask('logs', {}, { seal: true });
  await ev(() => Log.warn('player', 'live line from http://someprovider.example.net/live/1.ts'));
  const tail = await ask('logs', { since: full.seq }, { seal: true });
  ok('the phone\'s log follows along with only the new lines', typeof full.seq === 'number' && tail.lines.length >= 1 && tail.lines.some((l) => /live line/.test(l)) && !tail.lines.some((l) => /someprovider/.test(l)) && tail.seq > full.seq, JSON.stringify(tail).slice(0, 300));
  const esSecs = await ask('settings', { op: 'sections' }, { seal: true, lang: 'es' });
  ok('a phone in Spanish gets the pages in Spanish', esSecs.sections.some((x) => x.id === 'look' && x.title === 'Apariencia') && (await ev(() => I18n.t('Appearance'))) === 'Appearance', esSecs.sections.map((x) => x.title).join(', '));
  const esSnaps = await ask('snaps', { op: 'make', name: 'Phone check' }, { seal: true, lang: 'es' });
  ok('and the TV\'s messages, after waiting, in Spanish too', /guardado en la TV/.test(esSnaps.msg || ''), esSnaps.msg);
  const made = (esSnaps.items || []).filter((x) => x.name === 'Phone check')[0];
  if (made) await ask('snaps', { op: 'delete', id: made.id }, { seal: true });
  // The TV's language picked on a phone that is in another one: the TV shows it right away, not only after a restart.
  const langPick = async (name) => {
    const l = await ask('settings', { op: 'page', sec: 'language' }, { seal: true, lang: 'es' });
    const r = await ask('settings', { op: 'action', sec: 'language', i: l.rows.find((x) => x.label === name).i }, { seal: true, lang: 'es' });
    await wait(500);
    return { msg: r.msg, tv: await ev(() => [Store.settings.lang, I18n.lang(), I18n.t('Settings')].join(' ')) };
  };
  const toDe = await langPick('Deutsch'), toEn = await langPick('English');
  ok('a language picked on the phone shows on the TV right away', toDe.tv === 'de de Einstellungen' && toEn.tv === 'en en Settings', JSON.stringify([toDe, toEn]));
  ok('and the phone is told which one', /Deutsch/.test(toDe.msg || '') && /English/.test(toEn.msg || ''), JSON.stringify([toDe, toEn]));
  let pg = await sa({ op: 'page', sec: 'look' });
  const clock = pg.rows.find((r) => r.label === 'Show clock'), nums = pg.rows.find((r) => r.label === 'Numbers');
  ok('a page comes as rows: toggles, choices with their options', clock && clock.kind === 'toggle' && nums && nums.kind === 'choice' && nums.options.length === 3, JSON.stringify(pg.rows.slice(0, 4)));
  pg = await sa({ op: 'toggle', sec: 'look', i: clock.i, on: !clock.on });
  ok('a toggle from the phone changes the TV', await ev(() => Store.settings.showClock) === !clock.on && pg.page.rows.find((r) => r.label === 'Show clock').on === !clock.on);
  await sa({ op: 'toggle', sec: 'look', i: clock.i, on: clock.on });
  // What Search looks through (discussion #277): the phone gets the three switches and can turn one off.
  const lookRows = pg.page.rows, sMov = lookRows.find((r) => r.label === 'Movies in Search');
  ok('the phone gets the Search switches', !!sMov && sMov.kind === 'toggle' && sMov.on === true && lookRows.some((r) => r.label === 'Channels and the guide in Search') && lookRows.some((r) => r.label === 'Shows in Search'));
  if (sMov) {
    await sa({ op: 'toggle', sec: 'look', i: sMov.i, on: false });
    ok('and Movies in Search off from the phone leaves the Movies filter out of Search', await ev(() => Store.settings.searchMovies === false));
    await sa({ op: 'toggle', sec: 'look', i: sMov.i, on: true });
  }
  // Keep the web editor on (#365): the phone gets the switch and turns it on and off.
  const connPg = await sa({ op: 'page', sec: 'connect' }), keep = connPg.rows.find((r) => r.label === 'Keep it on');
  ok('the phone gets Keep it on for the web editor', !!keep && keep.kind === 'toggle' && keep.on === false, JSON.stringify(connPg.rows.map((r) => r.label)));
  if (keep) {
    await sa({ op: 'toggle', sec: 'connect', i: keep.i, on: true });
    ok('and turns it on from the phone', await ev(() => Store.settings.editorKeep === true));
    await sa({ op: 'toggle', sec: 'connect', i: keep.i, on: false });
    await ev(() => WebEdit.stop());
  }
  pg = await sa({ op: 'choice', sec: 'look', i: nums.i, v: 1 });
  ok('a choice from the phone changes the TV', await ev(() => Store.settings.numFont) === 'even' && await ev(() => document.body.classList.contains('nums-even')));
  await sa({ op: 'choice', sec: 'look', i: nums.i, v: 0 });
  // The screensaver's own page: its rows on the phone, and a look switched from there.
  const svRow = (await sa({ op: 'page', sec: 'look' })).rows.find((r) => r.label === 'Screensaver' && r.kind === 'page');
  const svPg = svRow ? await sa({ op: 'page', sec: 'look', path: [svRow.i] }) : { rows: [] };
  const neb = svPg.rows.find((r) => r.label === 'Nebula'), br = svPg.rows.find((r) => r.label === 'Brightness');
  ok('the phone opens the Screensaver page (looks, brightness)', neb && neb.kind === 'toggle' && br && br.kind === 'choice', JSON.stringify(svPg.rows.map((r) => r.label)).slice(0, 300));
  // (Glass: on by default.  Nebula is a download, off until it's turned on, so turning it off changed nothing.)
  const gls = svPg.rows.find((r) => r.label === 'Glass');
  if (gls) { await sa({ op: 'toggle', sec: 'look', path: [svRow.i], i: gls.i, on: false }); ok('...and turns a look off on the TV', await ev(() => (Store.settings.saverLooks || {}).glass) === false); await sa({ op: 'toggle', sec: 'look', path: [svRow.i], i: gls.i, on: true }); }
  // The screensaver turning the screen off instead (discussion #184): on the phone too, off at first.
  // The screensaver's switches live on its own page now.
  const svp = svRow ? [svRow.i] : [];
  const so = svPg.rows.find((r) => r.label === 'Turn the screen off instead');
  ok('the phone has Turn the screen off instead, off at first', so && so.kind === 'toggle' && so.on === false, JSON.stringify(svPg.rows.map((r) => r.label)).slice(-300));
  if (so) { await sa({ op: 'toggle', sec: 'look', path: svp, i: so.i, on: true }); ok('...and turns it on on the TV', await ev(() => Store.settings.saverScreenOff) === true); await sa({ op: 'toggle', sec: 'look', path: svp, i: so.i, on: false }); }
  // Just dim the screen (discussion #184): a choice the phone can change too.
  const ws = svPg.rows.find((r) => r.label === 'What it shows');
  ok('the phone has What it shows (the looks or just dim the screen)', ws && ws.kind === 'choice', JSON.stringify(svPg.rows.map((r) => r.label)).slice(-300));
  if (ws) { await sa({ op: 'choice', sec: 'look', path: svp, i: ws.i, v: 1 }); ok('...and Just dim the screen reaches the TV', await ev(() => Store.settings.saverShow) === 'dim'); await sa({ op: 'choice', sec: 'look', path: svp, i: ws.i, v: 0 }); }
  // Every TV setting reaches the phone and the web editor too: the newest ones as well (skip times, alpha 208).
  pg = await sa({ op: 'page', sec: 'playback' });
  const sk = pg.rows.find((r) => r.label === 'Skip times from online databases');
  ok('the phone has Skip times from online databases, on', sk && sk.kind === 'toggle' && sk.on === true, JSON.stringify(pg.rows.map((r) => r.label)).slice(0, 300));
  if (sk) { await sa({ op: 'toggle', sec: 'playback', i: sk.i, on: false }); ok('...and turns it off on the TV', await ev(() => Store.settings.skipOnline) === false); await sa({ op: 'toggle', sec: 'playback', i: sk.i, on: true }); }
  const sc = pg.rows.find((r) => r.label === 'Skip credits'), sIntro = pg.rows.find((r) => r.label === 'Skip intro');
  ok('the phone has Skip intro and Skip credits: button, automatically, off', sc && sIntro && sc.kind === 'choice' && sc.options.length === 3 && sIntro.options.length === 3, JSON.stringify(sc));
  if (sc) { await sa({ op: 'choice', sec: 'playback', i: sc.i, v: 1 }); ok('...and sets Skip credits to automatic on the TV', await ev(() => Store.settings.skipCreditsMode) === 'auto'); await sa({ op: 'choice', sec: 'playback', i: sc.i, v: 0 }); }
  // Catch-up without a guide (discussion #506): the phone gets the block length and sets it.
  const cub = pg.rows.find((r) => r.label === 'Catch-up without a guide plays');
  ok('the phone gets Catch-up without a guide plays', !!cub && cub.kind === 'choice' && cub.options.length === 3);
  if (cub) { await sa({ op: 'choice', sec: 'playback', i: cub.i, v: 2 }); ok('...and sets 3 hours on the TV', await ev(() => Store.settings.cuBlock) === 3); await sa({ op: 'choice', sec: 'playback', i: cub.i, v: 1 }); }
  // Dialogue boost and night mode (dialog.js): on the phone, last on Audio and subtitles, and they set the TV.
  const auPg = await sa({ op: 'page', sec: 'audio' }), db = auPg.rows.find((r) => r.label === 'Dialogue boost'), nm = auPg.rows.find((r) => r.label === 'Night mode');
  ok('the phone has Dialogue boost (off, low, high) and Night mode', db && nm && db.kind === 'choice' && db.options.length === 3 && nm.kind === 'toggle', JSON.stringify(auPg.rows.map((r) => r.label)).slice(-300));
  if (db) { await sa({ op: 'choice', sec: 'audio', i: db.i, v: 2 }); ok('...and sets dialogue boost to High on the TV', await ev(() => Store.settings.dialogBoost) === 'high'); await sa({ op: 'choice', sec: 'audio', i: db.i, v: 0 }); }
  if (nm) { await sa({ op: 'toggle', sec: 'audio', i: nm.i, on: true }); ok('...and turns night mode on on the TV', await ev(() => Store.settings.nightMode) === true); await sa({ op: 'toggle', sec: 'audio', i: nm.i, on: false }); }
  const ev2 = auPg.rows.find((r) => r.label === 'Even out the volume');
  ok('the phone has Even out the volume', ev2 && ev2.kind === 'toggle');
  if (ev2) { await sa({ op: 'toggle', sec: 'audio', i: ev2.i, on: true }); ok('...and turns it on on the TV', await ev(() => Store.settings.levelVolume) === true); await sa({ op: 'toggle', sec: 'audio', i: ev2.i, on: false }); }
  // A club absent from this season's lists can still be unfollowed through the shared Settings page.
  await ev(() => { Store.settings.myTeams.push('soccer:9999999'); });
  const wording = 'Show Football instead of Soccer';
  const football = (await sa({ op: 'page', sec: 'sports' })).rows.find(r => r.label === wording);
  ok('the phone offers Football in English, off by default', football && football.kind === 'toggle' && !football.on);
  if (football) {
    const changed = await sa({ op: 'toggle', sec: 'sports', i: football.i, on: true });
    const league = changed.page.rows.find(r => r.label === 'Football');
    ok('the phone changes the page title and the missing club label', league &&
      (await sa({ op: 'page', sec: 'sports', path: [league.i] })).title === 'Football' &&
      changed.page.rows.some(r => r.label === 'Football club #9999999'));
    const found = await sa({ op: 'find', q: 'football' });
    ok('Search settings finds the renamed page', found.hits.some(r => r.label === 'Football'));
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('tivibro.settings')).useFootball, null, { timeout: 3000 });
    ok('the TV keeps the saved follow', await ev(() => Teams.follows('soccer:9999999')));
    const es = await ask('settings', { op: 'page', sec: 'sports' }, { seal: true, lang: 'es' });
    ok('a Spanish phone keeps Fútbol and the same switch positions', es.rows.some(r => r.label === 'Fútbol') &&
      es.rows.some(r => r.i === football.i && r.kind === 'toggle' && r.on));
    for (const [language, label] of [['Polski', 'Piłka nożna'], ['Español', 'Fútbol']]) {
      await langPick(language);
      const rows = (await sa({ op: 'page', sec: 'sports' })).rows;
      ok(language + ' keeps its own word and has no switch', rows.some(r => r.label === label) &&
        !rows.some(r => r.kind === 'toggle' && r.label.includes('Soccer')));
    }
    await langPick('English');
    ok('switching back to English remembers Football', (await sa({ op: 'page', sec: 'sports' })).rows.some(r => r.label === 'Football'));
    await sa({ op: 'toggle', sec: 'sports', i: football.i, on: false });
  }
  const missingClub = (await sa({ op: 'page', sec: 'sports' })).rows.find(r => r.label === 'Soccer club #9999999');
  ok('the phone offers Unfollow for an absent club', missingClub && missingClub.kind === 'action' &&
    missingClub.sub === "Not in this season's lists" && missingClub.value === 'Unfollow');
  if (missingClub) await sa({ op: 'action', sec: 'sports', i: missingClub.i });
  ok('the phone removes the saved follow', await ev(() => !Teams.follows('soccer:9999999')));
  // Formula 1 followed (discussion #200): Settings > Sports has which sessions count, on the phone too.
  await ev(() => { Teams.follow(Teams.F1, true); });
  const spPg = await sa({ op: 'page', sec: 'sports' }), f1s = spPg.rows.find((r) => r.label === 'Formula 1 sessions');
  ok('following Formula 1: the phone has Formula 1 sessions (race, qualifying and the race, every session)', f1s && f1s.kind === 'choice' && f1s.options.length === 3, JSON.stringify(spPg.rows.map((r) => r.label)).slice(0, 300));
  if (f1s) { await sa({ op: 'choice', sec: 'sports', i: f1s.i, v: 0 }); ok('...and sets the race only on the TV', await ev(() => Store.settings.f1Sessions) === 'race'); await sa({ op: 'choice', sec: 'sports', i: f1s.i, v: 1 }); }
  await ev(() => { Teams.follow(Teams.F1, false); });
  // The TV's Guide button (guidekey.sh): on a TV without the Homebrew Channel, the phone gets the line saying it needs root.
  const kPg = await sa({ op: 'page', sec: 'remote' }), gkey = kPg.rows.find((r) => /The TV's Guide button/.test(r.label));
  ok('the phone has The TV\'s Guide button (a rooted TV only)', !!gkey, JSON.stringify(kPg.rows.map((r) => r.label)).slice(-300));
  // Where details come from (Movies: details from, Shows: details from): on the phone, as choices that switch the TV.
  const vodPg = await sa({ op: 'page', sec: 'vod' }), shw = vodPg.rows.find((r) => r.label === 'Shows: details from'), mov = vodPg.rows.find((r) => r.label === 'Movies: details from');
  ok('the phone has where details come from, for movies and for shows', shw && mov && shw.kind === 'choice' && shw.options.length === 3 && mov.options.length === 3, JSON.stringify(vodPg.rows.map((r) => r.label)).slice(0, 300));
  if (shw) { await sa({ op: 'choice', sec: 'vod', i: shw.i, v: 1 }); ok('...and sets shows to TheTVDB on the TV', await ev(() => Store.settings.metaShows) === 'tvdb'); await sa({ op: 'choice', sec: 'vod', i: shw.i, v: 0 }); }
  // Categories by language (issue #173): a toggle on the phone too, off at first, that turns the folders on on the TV.
  const lf = vodPg.rows.find((r) => r.label === 'Categories by language');
  ok('the phone has Categories by language, off at first', lf && lf.kind === 'toggle' && lf.on === false, JSON.stringify(vodPg.rows.map((r) => r.label)).slice(0, 300));
  if (lf) { await sa({ op: 'toggle', sec: 'vod', i: lf.i, on: true }); ok('...and turns the folders on on the TV', await ev(() => Store.settings.vodLangFolders) === true); await sa({ op: 'toggle', sec: 'vod', i: lf.i, on: false }); }
  // Category under each poster (discussion #144): a toggle on the phone too, off at first, that turns it on on the TV.
  const pc = vodPg.rows.find((r) => r.label === 'Category under each poster');
  ok('the phone has Category under each poster, off at first', pc && pc.kind === 'toggle' && pc.on === false, JSON.stringify(vodPg.rows.map((r) => r.label)).slice(0, 300));
  if (pc) { await sa({ op: 'toggle', sec: 'vod', i: pc.i, on: true }); ok('...and turns it on on the TV', await ev(() => Store.settings.vodPosterCat) === true); await sa({ op: 'toggle', sec: 'vod', i: pc.i, on: false }); }
  // Metadata language: Automatic at first, the TV's own language whatever the phone's, and any of TiviBro's to pick.
  const ml = vodPg.rows.find((r) => r.label === 'Metadata language');
  ok('the phone has Metadata language, on Automatic', ml && ml.kind === 'choice' && (await ev(() => MediaStore.preferences().languageSet)) === 'auto' && (await ev(() => I18n.within('es', () => MediaStore.preferences().language))) === 'en', JSON.stringify(ml));
  if (ml) { await sa({ op: 'choice', sec: 'vod', i: ml.i, v: 1 }); ok('...and picks one on the TV', await ev(() => MediaStore.preferences().languageSet) === 'en'); await sa({ op: 'choice', sec: 'vod', i: ml.i, v: 0 }); }
  // Movie and show titles, and A to Z by once they're translated.
  const mt = vodPg.rows.find((r) => r.label === 'Movie and show titles');
  ok('the phone has Movie and show titles, the provider\'s at first, and no A to Z by yet', mt && mt.kind === 'choice' && await ev(() => Store.settings.vodTitles) === 'provider' && !vodPg.rows.some((r) => r.label === 'A to Z by'), JSON.stringify(mt));
  if (mt) {
    await sa({ op: 'choice', sec: 'vod', i: mt.i, v: 1 });
    const pg2 = await sa({ op: 'page', sec: 'vod' }), abc = pg2.rows.find((r) => r.label === 'A to Z by');
    ok('...picks the metadata language, and then A to Z by is there', await ev(() => Store.settings.vodTitles) === 'local' && !!abc, JSON.stringify(pg2.rows.map((r) => r.label)).slice(0, 300));
    if (abc) { await sa({ op: 'choice', sec: 'vod', i: abc.i, v: 1 }); ok('...and picks the titles shown', await ev(() => Store.settings.vodNameSort) === 'shown'); await sa({ op: 'choice', sec: 'vod', i: abc.i, v: 0 }); }
    await sa({ op: 'choice', sec: 'vod', i: mt.i, v: 0 });
  }
  const mp = vodPg.rows.find((r) => r.label === 'Movie and show posters');
  ok('the phone has Movie and show posters, the provider\'s at first', mp && mp.kind === 'choice' && await ev(() => Store.settings.vodPosters) === 'provider', JSON.stringify(mp));
  if (mp) { await sa({ op: 'choice', sec: 'vod', i: mp.i, v: 1 }); ok('...and picks the metadata language', await ev(() => Store.settings.vodPosters) === 'local'); await sa({ op: 'choice', sec: 'vod', i: mp.i, v: 0 }); }
  const dePg = await ask('settings', { op: 'page', sec: 'playback' }, { seal: true, lang: 'de' });
  ok('a phone in German gets it in German', (dePg.rows || []).some((r) => r.label === 'Überspring-Zeiten aus Online-Datenbanken'), JSON.stringify((dePg.rows || []).map((r) => r.label)).slice(0, 300));
  const grp = await sa({ op: 'page', sec: 'channels' });
  const sub = grp.rows.find((r) => r.kind === 'page');
  if (sub) { const inner = await sa({ op: 'page', sec: 'channels', path: [sub.i] }); ok('and pages inside pages', inner.trail.length === 2 && inner.rows.length > 0, JSON.stringify(inner).slice(0, 200)); }
  let pages = 0, badPages = [];
  for (const sc of secs.sections) {
    const top = await sa({ op: 'page', sec: sc.id }).catch((x) => { badPages.push(sc.id + ': ' + x.message); return null; });
    if (!top) continue; pages++;
    for (const r of top.rows.filter((x) => x.kind === 'page')) { await sa({ op: 'page', sec: sc.id, path: [r.i] }).then(() => pages++, (x) => badPages.push(sc.id + ' > ' + r.label + ': ' + x.message)); }
  }
  ok('every settings page and the pages inside them open on the phone (' + pages + ')', !badPages.length && pages > 15, badPages.join(' | '));
  await ev(() => Settings.phone._convUnknown());
  const pb = await sa({ op: 'page', sec: 'audio', path: [] });
  const conv = (((pb.page || pb).rows) || []).find((r) => r.label === 'Audio converter') || {};
  ok('the phone sees the converter\'s state, not "checking…" for good', conv.value && !/checking/.test(conv.value), JSON.stringify(conv));
  const row3 = (((pb.page || pb).rows) || [])[(((pb.page || pb).rows) || []).indexOf(conv) + 1] || {};
  if (row3.kind === 'action' && /Get the converter/.test(row3.label)) ok('and only offers to get it when it isn\'t there', !/Built in/.test(conv.value), JSON.stringify([conv, row3]));
  const pbl = (((pb.page || pb).rows) || []).map((r) => r.label);
  ok('the phone\'s Audio and subtitles page has the audio converter', pbl.indexOf('Convert audio the TV can\'t play') >= 0 && pbl.indexOf('Audio converter') >= 0, pbl.filter((l) => /onver|udio/.test(l)).join(' | '));
  const e = await C.ask(cred, 'settings', { op: 'sections' }).catch((x) => x);
  ok('settings only travel sealed (the PIN goes with them)', e.code === 'sealed');
  await ev(() => { Store.settings.pin = Parental && (function () { return U.hash('tivibro:1234:pin'); })(); Store.settings.pinScope = 'both'; Parental.lock(); });
  let lk = await sa({ op: 'sections' });
  ok('locked with the TV\'s PIN: the phone is asked for it', lk.locked === true, JSON.stringify(lk));
  lk = await sa({ op: 'sections', pin: '0000' });
  ok('a wrong PIN is refused', lk.locked === true && /Wrong PIN/.test(lk.msg));
  lk = await sa({ op: 'sections', pin: '1234' });
  ok('the right PIN opens it', Array.isArray(lk.sections));
  await ev(() => { delete Store.settings.pin; Store.saveSettings(); });

  // Backups.
  const bk = await ask('backup', {}, { seal: true });
  ok('a backup for the phone, with the playlists', bk.backup && bk.backup.kind === 'backup' && bk.backup.settings.playlists.length > 0);

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();

  // A fresh TV: a link shared to the phone adds the playlist, and the set-up boxes can be typed into.
  const b2 = await chromium.launch();
  const p2 = await (await b2.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs2 = []; p2.on('pageerror', (e) => errs2.push(e.message));
  await p2.addInitScript(() => { if (!sessionStorage.getItem('fresh')) { localStorage.clear(); sessionStorage.setItem('fresh', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); });
  await p2.goto(APP);
  /* The dev helper kept a copy of the first TV's settings (recover.js): a cleared TV offers to put it back.  This
     one starts fresh. */
  await p2.waitForFunction(() => (document.querySelector('#viewSetup .welcome-opt') || /were cleared/.test((document.querySelector('.modal') || {}).textContent || '')) && window.Phone, null, { timeout: 30000 });
  await require('./_welcome.js')(p2);      // Start fresh (that offer, then the first screen), for the form
  await p2.waitForFunction(() => document.querySelector('#viewSetup input'), null, { timeout: 30000 });
  await p2.waitForTimeout(2500);
  for (let i = 0; i < 8; i++) { st = await C.call(cred, 'GET', '/v1/state'); if (st.state && st.state.inputs && st.state.inputs.some((x) => x.label === 'Full link')) break; await wait(700); }
  const fields = (st.state && st.state.inputs) || [];
  ok('a fresh TV\'s set-up boxes reach the phone', fields.some((x) => x.label === 'Full link') && fields.some((x) => x.label === 'Name (optional)'), JSON.stringify(fields));
  const name = fields.find((x) => x.label === 'Name (optional)');
  await ask('input', { id: name.id, value: 'From my phone' }, { seal: true });
  ok('and typing on the phone fills the TV\'s box', await p2.evaluate(() => [].slice.call(document.querySelectorAll('#viewSetup input')).some((i) => i.value === 'From my phone')));
  const add = await ask('playlist', { link: 'http://127.0.0.1:8077/get.php?username=demo&password=demo&type=m3u_plus' }, { seal: true });
  ok('a shared link adds the playlist', add && /Added/.test(add.msg), JSON.stringify(add));
  await p2.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }).catch(() => {});
  ok('and the fresh TV opens on it', await p2.evaluate(() => Store.playlist && Store.playlist.type === 'xtream' && Library.count() > 0));
  const bad = await C.ask(cred, 'playlist', { link: 'http://127.0.0.1:8077' }, { seal: true }).catch((e) => e);
  ok('a bare server address is turned down, with the reason', bad.code === 'tv' && /only a server address/.test(bad.message), bad.message);
  // A login the server turns down: the reason, and what the TV tried, masked (issue #87).
  const wrong = await C.ask(cred, 'playlist', { type: 'xtream', server: 'http://127.0.0.1:9', user: 'demo', pass: 'nottheword' }, { seal: true }).catch((e) => e);
  ok('a login that fails comes back with what the TV tried, masked', wrong.code === 'tv' && Array.isArray(wrong.log) && wrong.log.length > 0 && !wrong.log.some((l) => /nottheword/.test(l)), JSON.stringify({ m: wrong.message, log: wrong.log }).slice(0, 400));
  // Typed in on the phone with its type picked (the phone's Add a playlist form).
  const typed = await ask('playlist', { type: 'xtream', server: 'http://127.0.0.1:8077', user: 'demo', pass: 'demo', name: 'Typed on the phone' }, { seal: true });
  ok('an Xtream Codes login typed on the phone adds a playlist', typed && /Added/.test(typed.msg) && await p2.evaluate(() => Store.settings.playlists.some((p) => p.name === 'Typed on the phone' && p.type === 'xtream')), JSON.stringify(typed));
  const half = await C.ask(cred, 'playlist', { type: 'xtream', server: 'http://127.0.0.1:8077', user: 'demo' }, { seal: true }).catch((e) => e);
  ok('a login with a field missing is turned down, with the reason', half.code === 'tv' && /server, username and password/.test(half.message), half.message);
  // Its connection changed from the phone (Settings > Playlists and accounts > the playlist > Connection): a row the phone does itself.
  // An M3U file from the phone (discussion #246): kept on the TV (POST /v1/m3u), then added by its tivibro-file: address.
  let m3uText = '#EXTM3U\n'; for (let i = 0; i < 12; i++) m3uText += '#EXTINF:-1 group-title="From a file",File channel ' + i + '\nhttp://127.0.0.1:8077/live/demo/demo/' + (i + 1) + '.ts\n';
  const kept = await C.call(cred, 'POST', '/v1/m3u', { text: m3uText });
  ok('an M3U file from the phone is kept on the TV', kept && /^tivibro-file:[a-f0-9]{16}$/.test(kept.ref) && kept.channels === 12, JSON.stringify(kept));
  const fromFile = await ask('playlist', { type: 'm3u', m3u: kept.ref, name: 'From a file' }, { seal: true });
  ok('…and added as a playlist, its channels read from the file', fromFile && /Added "From a file" with 12 channels/.test(fromFile.msg), JSON.stringify(fromFile));
  const pid = await p2.evaluate(() => Store.settings.playlists.find((p) => p.name === 'Typed on the phone').id);
  const rows = await p2.evaluate((id) => { Store.settings.advView = true; const r = Settings.phone.page('playlists', []).rows; const i = r.findIndex((x) => x.kind === 'page' && /Typed on the phone/.test(x.label)); return i >= 0 ? Settings.phone.page('playlists', [r[i].i]).rows : []; }, pid);
  const conn = rows.find((r) => r.label === 'Connection');
  ok('Connection is a form on the phone, with the playlist and its type', conn && conn.phone === 'edit-playlist' && conn.sid === pid && conn.ptype === 'xtream', JSON.stringify(conn));
  const edited = await ask('playlist', { edit: pid, server: '', user: 'demo', pass: 'demo', name: 'Renamed on the phone' }, { seal: true });
  ok('changing it from the phone tests the login and saves it', edited && /New login works/.test(edited.msg) && await p2.evaluate(() => Store.settings.playlists.some((p) => p.name === 'Renamed on the phone')), JSON.stringify(edited));
  ok('no page errors on the fresh TV', !errs2.length, errs2.join(' | '));
  await b2.close();
  await C.call(cred, 'POST', '/v1/forget', {});
  console.log(fails ? fails + ' failures' : 'all phone question tests passed');
  process.exit(fails ? 1 : 0);
})();
