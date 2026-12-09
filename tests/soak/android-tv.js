/* The TV app as the Android app's TV face runs it (android/tv, still off in releases): the helper started as
   service/android.js and found through window.TiviBroAndroid (net.js android()), and the remote's buttons sent in as
   webOS key codes the way TvActivity.kt does it.  The Android pieces themselves are checked on a box; this checks
   the page's half.
     npm run serve &                     (the dev relay holds 47811, so the Android helper takes the next port)
     node tests/soak/android-tv.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
// The key snippet TvActivity.kt sends, read from it, so the two can't drift apart.
const kt = fs.readFileSync(path.join(__dirname, '../../android/tv/src/main/java/app/tivibro/tv/TvActivity.kt'), 'utf8');
// (c, t, r): the key code, keydown or keyup, and whether it's a held button's repeat.
const snippet = (/"\(function\(c,t,r\)\{([\s\S]*?)\}\)\(\$code,'\$type',\$rep\)"/.exec(kt.replace(/"\s*\+\s*"/g, '')) || [])[1];

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-android-'));
  const helper = cp.spawn(process.execPath, [path.join(__dirname, '../../service/android.js')], { env: Object.assign({}, process.env, { TIVIBRO_DATA: data }), stdio: 'ignore' });
  const ready = path.join(data, 'helper-ready.json');
  for (let i = 0; i < 40 && !fs.existsSync(ready); i++) await new Promise((r) => setTimeout(r, 250));
  const info = fs.existsSync(ready) ? fs.readFileSync(ready, 'utf8') : '';
  ok('android.js writes where it listens, with the control key', /"port":\d+/.test(info) && /"ctl":"[0-9a-f]{32}"/.test(info), info);
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  // The app's bridge as TvActivity gives it; no development relay, so the Android path is the one taken.
  await page.addInitScript((j) => {
    try { localStorage.removeItem('tivibro.devRelay'); } catch (e) {}
    window.__started = 0;
    // Its updater as PhoneTvApp answers: a check finds 0.6.0-alpha.999, an install downloads it.
    let up = { state: 'idle' };
    window.__installs = 0;
    window.TiviBroAndroid = { startHelper: () => { window.__started++; }, helperInfo: () => j, version: () => 'test', exit: () => {},
      checkUpdate: () => { up = { state: 'checking' }; setTimeout(() => { up = { state: 'available', version: '0.6.0-alpha.999', pre: true, size: 70000000 }; }, 600); },
      updateState: () => JSON.stringify(up),
      launchUri: () => { const u = window.__launch || ''; window.__launch = ''; return u; },
      setReminders: (j) => { window.__rem = j; },
      keepAwake: (on) => { (window.__awake = window.__awake || []).push(on); },
      // The box's own player as BoxPlayer.kt answers: a snapshot the test moves (window.__box).
      boxOpen: (u, o) => { window.__boxOpen = { u, o: JSON.parse(o) }; window.__box = { state: 'buffering', want: true, pos: 0, dur: -1, buf: 0, w: 0, h: 0, audio: [] }; },
      boxPlay: () => { window.__box.want = true; }, boxPause: () => { window.__box.want = false; window.__box.playing = false; },
      boxSeek: (s) => { window.__box.pos = s; window.__box.state = 'buffering'; }, boxRate: () => {}, boxStop: () => { window.__boxStops = (window.__boxStops || 0) + 1; window.__box = null; },
      boxAudio: (id) => { window.__box.audio.forEach((t) => { t.on = t.id === id; }); }, boxText: (id) => { (window.__boxText = window.__boxText || []).push(id); }, boxRect: (x, y, w, h, pw) => { window.__boxRect = [x, y, w, h, pw]; },
      boxState: () => JSON.stringify(window.__box || { state: 'idle' }),
      boxTileOpen: (id, u) => { (window.__tiles = window.__tiles || {})[id] = { u, rect: null }; }, boxTileRect: (id, x, y, w, h) => { if (window.__tiles[id]) window.__tiles[id].rect = [x, y, w, h]; },
      boxTileStop: (id) => { delete window.__tiles[id]; }, boxTileState: (id) => JSON.stringify(window.__tiles && window.__tiles[id] ? { state: 'ready' } : { state: 'gone' }),
      device: () => JSON.stringify({ manufacturer: 'Test', model: 'Box', android: '11', sdk: window.__sdk || 28, memMB: 2048 }),
      __reset: () => { up = { state: 'available', version: '0.6.0-alpha.999', pre: true, size: 70000000 }; },
      overlay: () => !!window.__overlay, askOverlay: () => { window.__askedOverlay = (window.__askedOverlay || 0) + 1; return true; },
      installUpdate: () => { window.__installs++; up = Object.assign({}, up, { state: 'installing', progress: 40 }); } };
  }, info);
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Net && Net.port, null, { timeout: 60000 }).catch(() => {});
    const port = await page.evaluate(() => Net.port);
    ok('the page asks the app to start the helper', (await page.evaluate(() => window.__started)) >= 1);
    ok('...and uses the port it says', port === JSON.parse(info).port, port + ' vs ' + info);
    ok('the log says the Android app started it', await page.evaluate(() => Log.lines().some((l) => /started by the Android app/.test(String(l.msg || l)))));
    ok('the key snippet is found in TvActivity.kt', !!snippet);
    // Back and Red, sent the way TvActivity sends them, reach the app as its own buttons.
    const press = (code) => page.evaluate(({ s, c }) => { (new Function('c', 't', 'r', s))(c, 'keydown', false); }, { s: snippet, c: code });
    await press(461);
    ok('Back (461) reaches the app as back', await page.evaluate(() => UI.isDown('back')));
    await press(403);
    ok('Red (403) reaches the app as red', await page.evaluate(() => UI.isDown('red')));
    /* The settings audit (webOS-only rows stay off a box, and the box changes nothing on webOS): every row label two
       pages deep, as the phone app reads them, here and on a page with no Android bridge. */
    const WEBOS_ONLY = ['Decode DTS and TrueHD on the TV', 'DTS and TrueHD decoders', 'USB sound output', 'USB sound', 'The TV\'s Guide button opens TiviBro', 'The TV\'s Guide button',
      'Turn the screen off instead', 'Dolby Vision 7 (UHD Blu-ray)', 'Include test versions', 'Go back to an earlier version'];
    const labels = (pg) => pg.evaluate(async () => {
      const out = new Set(), F = Settings.phone;
      const secs = F.sections().sections || F.sections();
      for (const x of secs) {
        const p = await F.settled(() => F.page(x.id, []));
        (p.rows || []).forEach((r, i) => { out.add(String(r.label || '')); });
        for (const [i, r] of (p.rows || []).entries()) if (r.kind === 'page') { try { (F.page(x.id, [i]).rows || []).forEach((q) => out.add(String(q.label || ''))); } catch (e) {} }
      }
      return { labels: [...out], secs: secs.map((x) => x.id) };
    });
    await page.evaluate(() => { TIVIBRO_VERSION = '0.6.0-alpha.99'; Store.settings.setLevel = 'all'; });
    const box = await labels(page);
    const leaked = WEBOS_ONLY.filter((l) => box.labels.indexOf(l) >= 0);
    ok('no webOS-only setting on a box', !leaked.length, leaked.join(' | '));
    ok('the Recording section is on a box too (its own storage and USB drives)', box.secs.indexOf('recording') >= 0, box.secs.join(','));
    // The box carries the converter (android/tv bundleTools): its rows and dialogue boost are there as on a TV.
    // (The converter's row is worded for the box there: "Convert audio the box can't play".)
    const SAME = ['Convert audio the box can\'t play', 'Dialogue boost', 'Night mode', 'Even out the volume'];
    const missing = SAME.filter((l) => box.labels.indexOf(l) < 0);
    ok('the converter and dialogue boost are on a box too', !missing.length, missing.join(' | '));
    ok('the box still has its everyday settings', ['Playback', 'Guide'].every((x) => box.secs.some((id) => id === x.toLowerCase())) || box.secs.length > 10, box.secs.join(','));
    // The same page on webOS terms (no bridge): every one of those rows is still there.
    const tvPage = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    await tvPage.addInitScript(R.init({ time: Date.now() })[0]);
    await tvPage.goto(APP);
    await tvPage.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }).catch(() => {});
    await tvPage.evaluate(() => { TIVIBRO_VERSION = '0.6.0-alpha.99'; Store.settings.setLevel = 'all'; });
    const tv = await labels(tvPage);
    // Rows that show only with a rooted TV, the converter's state or a Magic Remote seen: not expected in the test browser.
    const MAYBE = ['Decode DTS and TrueHD on the TV', 'USB sound output', 'The TV\'s Guide button opens TiviBro', 'Go back to an earlier version', 'Check for updates', 'Include test versions'];
    const lost = WEBOS_ONLY.filter((l) => MAYBE.indexOf(l) < 0 && tv.labels.indexOf(l) < 0);
    ok('without the bridge (webOS), every one of them is still in Settings', !lost.length, lost.join(' | '));
    ok('...and the Recording section too', tv.secs.indexOf('recording') >= 0, tv.secs.join(','));
    // Updates through the Android app: a check finds the release, Settings offers it, and installing goes to the app.
    const upd = await page.evaluate(async () => {
      // The release's notes, as GitHub gives them (the box's app gives only the version).
      const get = U.getJSON; U.getJSON = function (url) { return /releases\/tags\/v0\.6\.0-alpha\.999$/.test(url) ? Promise.resolve({ body: '### New in alpha 999\n- **A new thing**: in detail.' }) : get.apply(U, arguments); };
      await Update.installer();
      await Update.check(false);
      const before = { state: Update.state.state, v: Update.state.latest && Update.state.latest.version, installer: Update.state.installer, notes: (Update.state.latest && Update.state.latest.notes || []).join(' | ') };
      Update.install();
      await new Promise((r) => setTimeout(r, 800));
      return Object.assign(before, { after: Update.state.state, progress: Update.state.progress, installs: window.__installs });
    });
    ok('a box finds its update through the Android app', upd.state === 'available' && upd.v === '0.6.0-alpha.999' && upd.installer === 'android', JSON.stringify(upd));
    ok('...with the release\'s notes from GitHub, not "No notes for this release"', /A new thing/.test(upd.notes), upd.notes);
    ok('...and installs it through the app, with its progress', upd.installs === 1 && upd.after === 'installing' && upd.progress === 40, JSON.stringify(upd));
    // Android 10 and later: before the first install, a question about opening again afterwards (Display over other
    // apps); the install goes on whatever the answer, and the question comes only once.
    const reopen = await page.evaluate(async () => {
      const dev0 = Platform.device; Platform.device = () => ({ sdk: 30 }); window.__overlay = false; TiviBroAndroid.__reset();
      await new Promise((r) => setTimeout(r, 900));                  // the last install's follow sees it available again
      UI.close();
      Update.install();
      await new Promise((r) => setTimeout(r, 400));
      const title = (document.getElementById('modalTitle') || {}).textContent || '', buttons = [...document.querySelectorAll('#modal .mbtns .btn')].map((x) => x.textContent);
      const before = window.__installs;
      const turn = [...document.querySelectorAll('#modal .mbtns .btn')].find((x) => /Turn it on/.test(x.textContent));
      if (turn) turn.click();
      await new Promise((r) => setTimeout(r, 300));
      const waited = window.__installs === before, asked = window.__askedOverlay;
      document.dispatchEvent(new Event('visibilitychange'));           // back from the box's page
      await new Promise((r) => setTimeout(r, 800));
      const after = window.__installs;
      TiviBroAndroid.__reset(); await new Promise((r) => setTimeout(r, 900)); UI.close(); Update.install();
      await new Promise((r) => setTimeout(r, 400));
      const again = document.querySelector('#modal:not(.hidden)') ? (document.getElementById('modalTitle') || {}).textContent || '' : '';
      UI.close(); Platform.device = dev0;
      return { title, buttons, waited, asked, before, after, again, twice: window.__installs };
    });
    ok('Android 10 and later: asks before the first install whether TiviBro may open again after it', /Open TiviBro again after updating/.test(reopen.title) && reopen.buttons.some((t) => /Not now/.test(t)), JSON.stringify(reopen));
    ok('...Turn it on opens the box\'s page and installs once TiviBro is back', reopen.asked >= 1 && reopen.waited && reopen.after === reopen.before + 1, JSON.stringify(reopen));
    ok('...and asks only once', !/Open TiviBro again/.test(reopen.again) && reopen.twice === reopen.after + 1, JSON.stringify(reopen));
    const pos = await page.evaluate(() => { const v = document.createElement('video'); document.body.appendChild(v); return new Promise((r) => setTimeout(() => { const o = [document.getElementById('video').getAttribute('poster'), v.getAttribute('poster')]; v.remove(); r(o); }, 50)); });
    ok('video elements get a see-through poster on a box (no grey play button), made later ones too', pos.every((x) => /^data:image\/gif/.test(x || '')), JSON.stringify(pos));
    ok('Settings on a box offers Check for updates', box.labels.indexOf('Check for updates') >= 0);
    ok('...and Open TiviBro for reminders (Display over other apps)', box.labels.indexOf('Open TiviBro for reminders') >= 0, box.labels.filter((l) => /remind/i.test(l)).join(' | '));
    // Links and the remote's Guide button (TvActivity OPENS): a link the box was started with is read once, through
    // Platform, and the Guide button opens the TV guide through Launch as TvActivity sends it.
    const link = await page.evaluate(() => { window.__launch = 'tivibro://view/recordings'; const a = Launch.parse(Launch.launchParams()); return { a: a, again: Launch.launchParams() }; });
    ok('the link a box started TiviBro with goes to Launch, once', link.a && link.a.action === 'view' && link.a.name === 'recordings' && !link.again, JSON.stringify(link));
    const opens = /"tivibro:\/\/guide"/.test(kt) && /KEYCODE_GUIDE to "tivibro:\/\/guide"/.test(kt);
    const openJs = (/"(window\.Launch&&Launch\.handle\(" \+)/.exec(kt) || [])[1];
    ok('TvActivity maps the Guide button to the guide', opens && !!openJs);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => Launch.handle('tivibro://guide'));
    await page.waitForTimeout(1500);
    const g = await page.evaluate(() => ({ tab: String(Views.tab), pending: Launch.pending && Launch.pending.action, n: Library.count() }));
    // Reminders go to the Android app as alarms (Reminders.kt), not to luna; its Watch link opens the reminder.
    const rem = await page.evaluate(() => {
      const c = { k: 'test:1' }, s = Date.now() + 3600e3;                   // no channel needed: the box page may have none yet
      (Store.edits.reminders = Store.edits.reminders || []).push({ k: c.k, s: s, e: s + 1800e3, t: 'Test show' });
      Remind.sync(true);
      const got = JSON.parse(window.__rem || '{}'), r = (got.list || [])[0] || {};
      const back = Launch.parse('tivibro://reminder?pid=' + encodeURIComponent(got.pid || '') + '&k=' + encodeURIComponent(r.k || '') + '&s=' + r.s);
      Store.edits.reminders.pop(); Remind.sync(true);
      return { pid: got.pid, k: r.k === c.k, t: r.t, back: back && back.action === 'reminder' && back.k === c.k && +back.s === s, after: (JSON.parse(window.__rem || '{}').list || []).length };
    }).catch((e) => ({ error: e.message }));
    ok('reminders go to the Android app, and its Watch link opens the reminder', rem.k && rem.t === 'Test show' && rem.back && rem.after === 0, JSON.stringify(rem));
    // The screen: kept on through the app's flag only while something plays or TiviBro is in use (awake.js on a box).
    const aw = await page.evaluate(() => ({ state: Awake.status.state, calls: window.__awake || [] }));
    ok('on a box the screensaver is the box\'s own, held off through the app (keepAwake)', aw.state === 'android' && aw.calls.length >= 1 && aw.calls.every((x) => typeof x === 'boolean'), JSON.stringify(aw));
    // The box's own player behind the page's video element (boxvideo.js): its properties and events, then the element back.
    const bv = await page.evaluate(async () => {
      const v = document.createElement('video'); document.body.appendChild(v);
      // A card under the video's place (the guide's corner): hidden while the box's picture is there, back after.
      Object.assign(v.style, { position: 'fixed', left: '100px', top: '100px', width: '400px', height: '225px', zIndex: 50 });
      const card = document.createElement('div'); Object.assign(card.style, { position: 'fixed', left: '120px', top: '120px', width: '300px', height: '150px', zIndex: 10, background: 'rgb(26, 29, 33)' });
      document.body.appendChild(card);
      const seen = []; ['loadedmetadata', 'playing', 'timeupdate', 'pause', 'seeked', 'ended'].forEach((e) => v.addEventListener(e, () => seen.push(e)));
      Store.settings.boxPlayer = true;
      const usable = BoxVideo.on();
      let picked = 0;
      BoxVideo.attach(v, 'http://127.0.0.1:47811/x/movie.mkv', { ua: 'TB', live: false, tracks: () => { picked++; }, fx: { b: 'medium', n: true }, lang: 'fr', box: { rate: 'stay', wait: 2, decoder: 'sw', tunnel: true, pass: false, buffer: 'large' } });
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      Object.assign(window.__box, { state: 'ready', playing: true, pos: 12.5, dur: 5400, buf: 40, w: 3840, h: 2160, audio: [{ id: '0:0', lang: 'en', label: 'English 5.1', codec: 'audio/eac3', ch: 6, on: true }, { id: '0:1', lang: 'fr', label: '', codec: 'audio/ac3', ch: 2, on: false }] });
      await wait(600);
      const at = { card: card.style.visibility, hidden: v.style.opacity === '0', t: v.currentTime, d: v.duration, w: v.videoWidth, rs: v.readyState, ahead: v.buffered.end(0) - v.currentTime, paused: v.paused, tracks: v.audioTracks.length,
        theme: (() => { const b = document.getElementById('boxBackdrop'); return b ? [getComputedStyle(b).backgroundColor, getComputedStyle(document.body).getPropertyValue('--ink').trim(), b.style.clipPath] : null; })() };
      v.audioTracks[1].enabled = true; const fr = window.__box.audio[1].on;
      // Closed captions from the box's player: a placed line (row 14 of 15) and one without a place (the bottom row).
      window.__box.cc = [{ t: 'ROLL UP\nHELLO THERE', l: -2, lt: 1, p: 0.5 }, { t: '>> NEWS', l: null, lt: 1, p: null }]; await wait(300);
      const cc = BoxVideo.cc(), ccSeen = BoxVideo.ccSeen; window.__box.cc = []; await wait(300); const ccGone = BoxVideo.cc();
      // Subtitle tracks from the box: listed as the element's text tracks, the one turned on chosen on the box, its lines drawn as cues.
      window.__box.text = [{ id: '2:0', lang: 'es', label: 'Español', on: false }]; await wait(300);
      const subTr = Array.from(v.textTracks).filter((t) => t.label === 'Español')[0];
      if (subTr) subTr.mode = 'showing'; await wait(300);
      window.__box.sub = [{ t: 'Hola' }]; window.__box.pos = 20; await wait(300);
      window.__box.sub = [{ t: 'Adiós' }]; window.__box.pos = 22; await wait(300);
      const subCues = subTr ? Array.from(subTr.cues).map((c) => [c.startTime, Math.round(c.endTime), c.text]) : null;
      window.__box.sub = []; window.__box.pos = 24; await wait(300);
      const subLeft = subTr ? subTr.cues.length : -1, subPicked = window.__boxText;
      v.currentTime = 600; await wait(150); window.__box.state = 'ready'; await wait(400);
      v.pause(); await wait(400); const paused = v.paused;
      window.__box.state = 'ended'; await wait(400);
      BoxVideo.detach();
      const subRetired = subTr ? Subs.gone(subTr) && subTr.mode === 'disabled' : false;
      const cardBack = card.style.visibility; card.remove();
      const themeGone = !document.getElementById('boxBackdrop');
      const back = { own: !Object.getOwnPropertyDescriptor(v, 'currentTime'), t: v.currentTime, stops: window.__boxStops, bg: v.style.background, op: v.style.opacity };
      Store.settings.boxPlayer = false; v.remove();
      // Dialogue boost is the box's own with its player: not through the converter.
      const conv = (function () { Store.settings.boxPlayer = true; const f = Dialog.fx; Dialog.fx = () => ({ b: 'medium' }); const r = Convert.noAc3(); Dialog.fx = f; return r; })();
      return { cardBack, themeGone, usable, opened: window.__boxOpen, at, fr, cc, ccSeen, ccGone, subCues, subLeft, subPicked, subRetired, paused, seen, back, rect: window.__boxRect, picked, noAc3: conv };
    }).catch((e) => ({ error: e.message }));
    ok('the box\'s own player plays behind the video element: time, length, size, buffer and tracks from it', bv.usable && bv.opened && bv.opened.o.ua === 'TB' && bv.at.t === 12.5 && bv.at.d === 5400 && bv.at.w === 3840 && bv.at.rs === 4 && bv.at.ahead > 27 && !bv.at.paused && bv.at.tracks === 2 && bv.fr && bv.at.hidden, JSON.stringify(bv));
    ok('...the theme\'s colour stays behind the page while it plays, with a hole where the picture is, and goes after (Nord turned black)', !!bv.at.theme && /100px 100px/.test(bv.at.theme[2]) && /evenodd/.test(bv.at.theme[2]) && bv.themeGone, JSON.stringify(bv.at.theme) + ' gone ' + bv.themeGone);
    ok('...and what lies under its picture is hidden while it plays (the guide corner\'s card), and back after', bv.at.card === 'hidden' && bv.cardBack === '', bv.at.card + ' / ' + bv.cardBack);
    ok('...its events reach the page (loadedmetadata, playing, timeupdate, seeked, pause, ended), and the picture is placed', ['loadedmetadata', 'playing', 'timeupdate', 'seeked', 'pause', 'ended'].every((e) => (bv.seen || []).indexOf(e) >= 0) && bv.paused && Array.isArray(bv.rect), JSON.stringify(bv.seen));
    ok('...with dialogue boost, the sound language and the box\'s player settings (frame rate, decoder, tunneling, passthrough, buffer) sent to the box, and the tracks callback once they are known', bv.opened && bv.opened.o.fx && bv.opened.o.fx.b === 'medium' && bv.opened.o.lang === 'fr' && bv.opened.o.box && bv.opened.o.box.rate === 'stay' && bv.opened.o.box.wait === 2 && bv.opened.o.box.tunnel === true && bv.opened.o.box.pass === false && bv.picked === 1, JSON.stringify(bv.opened) + ' picked ' + bv.picked);
    ok('...and AC-3 isn\'t converted on a box with its own player', bv.noAc3 === false, String(bv.noAc3));
    ok('...and detach gives the element back, the box\'s player stopped', bv.back && bv.back.own && bv.back.t === 0 && bv.back.stops >= 1 && bv.back.bg === '' && bv.back.op === '', JSON.stringify(bv.back));
    // A sound the box can't play (AC-3 on a Shield while its effects decode the sound): the player is told once.
    const ns = await page.evaluate(async () => {
      const v = document.createElement('video'); document.body.appendChild(v); Store.settings.boxPlayer = true;
      const got = [];
      BoxVideo.attach(v, 'http://127.0.0.1:47811/x/live.ts', { live: true, unplayable: (c, ch) => got.push(c + '/' + ch) });
      Object.assign(window.__box, { state: 'ready', playing: true, w: 1920, h: 1080, audio: [{ id: '1:0', codec: 'audio/ac3', ch: 6, on: false, ok: false }] });
      await new Promise((r) => setTimeout(r, 700));
      BoxVideo.detach(); v.remove(); Store.settings.boxPlayer = false;
      return got;
    });
    ok('...and a sound the box can\'t play is reported once, so the converter takes it (AC-3 on a Shield with dialogue boost)', ns.length === 1 && ns[0] === 'ac3/6', JSON.stringify(ns));
    // The picture's place for each Aspect: Original fits a 2.39:1 film with bars, Zoom covers the screen, Fill fills it.
    const fits = await page.evaluate(async () => {
      const v = document.createElement('video'); v.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px'; document.body.appendChild(v); Store.settings.boxPlayer = true;
      BoxVideo.attach(v, 'http://127.0.0.1:47811/x/film.mkv', { live: false });
      Object.assign(window.__box, { state: 'ready', w: 3840, h: 1608, audio: [] });
      const out = {};
      for (const f of ['contain', 'cover', 'fill']) { v.style.objectFit = f; await new Promise((r) => setTimeout(r, 400)); out[f] = (window.__boxRect || []).slice(0, 4).map(Math.round); }
      BoxVideo.detach(); v.remove(); Store.settings.boxPlayer = false;
      return out;
    });
    ok('...the box\'s picture follows Aspect: Original with bars, Zoom past the sides, Fill the whole screen', String(fits.contain) === '0,138,1920,804' && fits.cover[1] === 0 && fits.cover[3] === 1080 && fits.cover[2] > 2500 && String(fits.fill) === '0,0,1920,1080', JSON.stringify(fits));
    // An MKV whose subtitles the page reads itself: the box's copies stay out of the menu (a Plex movie listed each twice).
    const dupes = await page.evaluate(async () => {
      const v = document.createElement('video'); v.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px'; document.body.appendChild(v); Store.settings.boxPlayer = true; v._mkvSubsState = 'ready';
      BoxVideo.attach(v, 'http://127.0.0.1:47811/x/film.mkv', { live: false, fileSubs: true });
      Object.assign(window.__box, { state: 'ready', w: 1920, h: 1080, audio: [], text: [{ id: '2:0', lang: 'en', label: 'English', on: false }] });
      await new Promise((r) => setTimeout(r, 400));
      const kept = Array.from(v.textTracks).length; v._mkvSubsState = 'error'; await new Promise((r) => setTimeout(r, 400));
      const after = Array.from(v.textTracks).length;
      BoxVideo.detach(); v.remove(); Store.settings.boxPlayer = false;
      return { kept, after };
    });
    ok('...a file the page reads subtitles from keeps the box\'s copies out, until the page\'s reader gives up', dupes.kept === 0 && dupes.after === 1, JSON.stringify(dupes));
    // A box remote without colour buttons: their legends are left out until one is pressed.
    const legends = await page.evaluate(() => {
      const was = Store.settings.sawColors; delete Store.settings.sawColors;
      UI.hints([['red', 'Options'], ['', 'OK  Play']]); const before = document.getElementById('hints').textContent;
      document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 403, bubbles: true }));
      UI.hints([['red', 'Options'], ['', 'OK  Watch']]); const after = document.getElementById('hints').textContent;
      if (was) Store.settings.sawColors = was; else delete Store.settings.sawColors;
      return { before, after };
    });
    ok('...colour button legends wait for a colour button on a box', !/Options/.test(legends.before) && /Play/.test(legends.before) && /Options/.test(legends.after), JSON.stringify(legends));
    ok('...and the guide opens (or waits for the channels)', g.tab === 'guide' || (!g.n && g.pending === 'guide'), JSON.stringify(g));
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); helper.kill();
  console.log(fails ? fails + ' failed' : 'all Android TV face checks passed');
  process.exit(fails ? 1 : 0);
})();
