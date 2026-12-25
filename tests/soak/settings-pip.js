/* Settings with the channel still playing in the corner, Search settings (Yellow, discussion #60), and a held
   ◀ at now in the guide going back in time (not to the side menu).
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/settings-pip.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  // Every row's text, whole: nothing cut off (an element whose text is wider than it, clipped), and no row under the picture.
  const audit = () => ev(async () => {
    const bad = [], under = [];
    for (const s of Settings.phone.sections()) {
      Settings.section(s.id); await new Promise((r) => setTimeout(r, 100));
      const st = document.getElementById('stage'), sr = st.getBoundingClientRect(), on = !st.classList.contains('off'), br = document.getElementById('setBody').getBoundingClientRect();
      document.querySelectorAll('#setBody .opt, #setNav > div').forEach((el) => {
        [el, ...el.querySelectorAll('*')].forEach((x) => { if (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow === 'hidden') bad.push(s.id + ': ' + x.textContent.trim().slice(0, 50)); });
        const r = el.getBoundingClientRect();
        const top = Math.max(r.top, br.top), bot = Math.min(r.bottom, br.bottom);   // the part of the row the list shows
        if (on && el.closest('#setBody') && bot > top && bot > sr.top && top < sr.bottom && r.right > sr.left && r.left < sr.right) under.push(s.id + ': ' + el.textContent.trim().slice(0, 40));
      });
    }
    return { bad, under };
  });
  await ev(() => Views.switchTab('settings'));
  const before = await audit();
  ok('Settings with nothing playing: no corner picture', await ev(() => !document.getElementById('viewSettings').classList.contains('pip') && Player.current == null || !Views.playing));
  await ev(() => { Views.switchTab('guide'); Views.startChannel(Library.channels(Library.ALL)[2], true); });
  await page.waitForFunction(() => Player.playing, null, { timeout: 30000 }); await page.waitForTimeout(1000);
  await ev(() => Views.switchTab('settings')); await page.waitForTimeout(1200);
  const st = await ev(() => ({ pip: Views.pipOn, stage: document.getElementById('stage').getBoundingClientRect().toJSON(), slot: document.getElementById('setPreview').getBoundingClientRect().toJSON(), t0: document.getElementById('video').currentTime, info: document.querySelector('.set-now-info').innerText }));
  ok('Settings: the channel keeps playing in the top corner', st.pip && Math.abs(st.stage.left - st.slot.left) < 2 && Math.abs(st.stage.top - st.slot.top) < 2 && st.stage.width === st.slot.width, JSON.stringify(st));
  ok('the picture is drawn on top, not hidden under the box kept for it (it showed black, sound only)', await ev(() => { const r = document.getElementById('stage').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('#stage'); }));
  ok('with its name and what is on beside it', /Now playing/.test(st.info) && st.info.split('\n').length >= 2, st.info);
  /* The screensaver: the corner picture doesn't keep it away.  After the wait with no button (the remote's or a
     phone's) it comes, the corner channel stopping meanwhile, and the first button brings the channel back. */
  let sv = await ev(() => { Object.assign(Store.settings, { saver: 'on', saverScreenOff: false, saverShow: 'dim' }); Saver._idle(60000); Saver._check(); return Saver.on; });
  ok('the screensaver waits for its time with the channel in the corner', sv === false);
  sv = await ev(() => { Saver._idle(24 * 3600000); Saver._check(); return { on: Saver.on, playing: !!Views.playing, pip: Views.pipOn }; });
  ok('...then comes over Settings, and the corner channel stops', sv.on && !sv.playing && !sv.pip, JSON.stringify(sv));
  sv = await ev(() => ({ woke: Burnin.activity(), on: Saver.on }));
  await page.waitForFunction(() => Player.playing && Views.pipOn, null, { timeout: 30000 }).catch(() => {});
  sv = Object.assign(sv, await ev(() => ({ pip: Views.pipOn, name: document.querySelector('.set-now-info').innerText })));
  ok('the first button takes it away and the channel plays in the corner again', sv.woke && !sv.on && sv.pip && sv.name === st.info, JSON.stringify(sv));
  const after = await audit();
  ok('no setting cut off with the picture there (none more than without it)', after.bad.length <= before.bad.length && after.bad.every((x) => before.bad.indexOf(x) >= 0), JSON.stringify(after.bad.filter((x) => before.bad.indexOf(x) < 0)));
  ok('no setting under the picture', !after.under.length, JSON.stringify(after.under.slice(0, 5)));
  // The panel about the focused row sits under what's playing, never over its last lines (a long programme name, two lines).
  const over = await ev(async () => {
    const out = [], ch = Library.channels(Library.ALL)[2], nn = Epg.nowNext(ch);
    if (nn && nn.now) nn.now.t = 'Milwaukee Bucks at Detroit Pistons, the second game of the night';   // two lines
    Views.pipUpdate && Views.pipUpdate();
    for (const s of Settings.phone.sections()) {
      Settings.section(s.id); await new Promise((r) => setTimeout(r, 80));
      UI.press('right'); await new Promise((r) => setTimeout(r, 120));
      const h = document.getElementById('setHelp'), info = document.querySelector('#viewSettings .set-now-info');
      if (!h || h.classList.contains('empty') || !info) continue;
      const kids = [...info.children], last = kids.length ? kids[kids.length - 1].getBoundingClientRect().bottom : 0;
      const top = h.getBoundingClientRect().top;
      if (top < last + 4) out.push(s.id + ': help ' + Math.round(top) + ' < info ' + Math.round(last));
      if (h.getBoundingClientRect().bottom > window.innerHeight + 1) out.push(s.id + ': help off the screen');
    }
    return out;
  });
  ok('the help panel is never drawn over the playing channel\'s name and lines', !over.length, JSON.stringify(over.slice(0, 6)));
  // Every row's note fits its panel beside the picture (Buffer profile's ran out of the bottom): set smaller when long.
  const cut = await ev(async () => {
    const out = [];
    for (const s of Settings.phone.sections()) {
      Settings.section(s.id); await new Promise((r) => setTimeout(r, 60));
      UI.press('right'); await new Promise((r) => setTimeout(r, 60));
      for (let i = 0; i < 40; i++) {
        const h = document.getElementById('setHelp');
        if (h && !h.classList.contains('empty') && h.scrollHeight > h.clientHeight + 2) out.push(s.id + ': ' + (h.querySelector('b') || {}).textContent + ' ' + h.scrollHeight + '>' + h.clientHeight);
        const f = document.querySelector('#setBody .opt.focus'); UI.press('down'); await new Promise((r) => setTimeout(r, 30));
        if (document.querySelector('#setBody .opt.focus') === f) break;
      }
    }
    return out;
  });
  ok('every setting\'s note fits its panel beside the picture', !cut.length, JSON.stringify(cut.slice(0, 8)));
  await page.waitForTimeout(1500);
  ok('and it is still playing after going through every section', await ev(() => Views.pipOn && document.getElementById('video').currentTime) > st.t0);
  // A player setting starts it again; the set-up screen stops it.
  await ev(() => { Settings.section('playback'); }); await page.waitForTimeout(200);
  await ev(() => { window.__r = 0; const r = Player.retryNow; Player.retryNow = function () { window.__r++; return r.apply(this, arguments); }; Views.pipRestart(); });
  await page.waitForTimeout(1900);
  ok('a player setting changed: the picture starts again with it', await ev(() => window.__r) === 1);
  ok('the corner says how to get back', /Hold OK/.test(await ev(() => document.querySelector('.set-now-info').innerText)));
  // Search settings.
  await ev(() => UI.press('yellow')); await page.waitForTimeout(300);
  ok('Yellow opens a box to type in, ready for letters', await ev(() => document.activeElement === document.querySelector('#setBody .find-box input') && !UI.modalOpen));
  // Results come with the letters, no OK, and the box keeps the focus (the TV's keyboard stays up).
  const hits = () => ev(() => [...document.querySelectorAll('#setBody .opt:not(.find-box):not(.head)')].map((e) => e.innerText.split('\n')[0]));
  await page.keyboard.type('s'); await page.waitForTimeout(300);
  ok('one letter lists nothing yet', !(await hits()).length);
  await page.keyboard.type('ub'); await page.waitForTimeout(400);
  const sub = await hits();
  ok('settings are suggested while typing', sub.length > 3 && /sub/i.test(sub[0]), sub.slice(0, 5).join(' | '));
  await page.keyboard.type('title'); await page.waitForTimeout(400);
  ok('the box keeps the focus and every letter', await ev(() => { const i = document.querySelector('#setBody .find-box input'); return document.activeElement === i && i.value === 'subtitle'; }));
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
  ok('Down goes to the first suggestion', await ev(() => document.querySelectorAll('#setBody .opt:not(.head)')[1].classList.contains('focus') && document.activeElement.tagName !== 'INPUT'));
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(100);
  ok('Up goes back to the box', await ev(() => document.activeElement === document.querySelector('#setBody .find-box input')));
  const found = await ev(() => [...document.querySelectorAll('#setBody .opt')].map((e) => e.innerText.split('\n')[0]));
  ok('it lists the settings with that word', found.indexOf('Subtitle colour') >= 0 && found.indexOf('Keep downloaded subtitles') >= 0, found.join(' | '));
  await ev(() => [...document.querySelectorAll('#setBody .opt')].find((e) => /^Keep downloaded subtitles/.test(e.innerText)).click()); await page.waitForTimeout(400);
  ok('OK on one goes there, focused', JSON.stringify(await ev(() => [document.querySelector('#setNav .nav-title').innerText, document.querySelector('#setBody .opt.focus, #setBody .opt.here').innerText.split('\n')[0]])) === JSON.stringify(['Audio and subtitles', 'Keep downloaded subtitles']), await ev(() => [document.querySelector('#setNav .nav-title').innerText, (document.querySelector('#setBody .opt.focus, #setBody .opt.here') || {}).innerText]));
  await ev(() => UI.press('yellow')); await page.waitForTimeout(300);
  await page.fill('#setBody .find-box input', 'movies on now'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  await ev(() => [...document.querySelectorAll('#setBody .opt')].find((e) => /^Show Movies on now/.test(e.innerText)).click()); await page.waitForTimeout(400);
  ok('and into the page it is on', await ev(() => document.querySelector('#setBody .opt.focus, #setBody .opt.here').innerText.split('\n')[0]) === 'Show Movies on now');
  await ev(() => UI.press('yellow')); await page.waitForTimeout(300);
  await page.fill('#setBody .find-box input', 'zzqx'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  ok('nothing found says so', /No setting has that/.test(await ev(() => document.getElementById('setBody').innerText)));
  await ev(() => App.setup('new')); await page.waitForTimeout(400);
  ok('the set-up screen stops the corner picture', await ev(() => !Views.playing && !Views.pipOn));
  await ev(() => UI.press('back')); await page.waitForTimeout(500);
  // The guide: a held ◀ at now goes back in time.
  await ev(() => { Views.switchTab('guide'); }); await page.waitForTimeout(1200);
  await ev(() => { Views.closeNav(); UI.press('right'); }); await page.waitForTimeout(500);
  // A remote whose repeats start late: ◀ held down 900 ms before the first repeat.
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900);
  for (let i = 0; i < 10; i++) { await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(60); }
  await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(700);
  ok('a held ◀ at now goes back in time, not to the menu', await ev(() => !document.body.classList.contains('nav-open') && !/groups-open/.test(document.getElementById('viewGuide').className) && document.getElementById('gnowh').style.display === 'none'));
  // A quick press of ◀ at now still opens the groups.
  await ev(() => UI.press('back')); await page.waitForTimeout(600);        // Back in the past: to now
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(700);
  ok('a press of ◀ at now opens the groups', /groups-open/.test(await ev(() => document.getElementById('viewGuide').className)));
  // Hold OK in Settings: back to the channel in fullscreen.
  await ev(() => { Views.closeNav(); Views.startChannel(Library.channels(Library.ALL)[2], true); }); await page.waitForTimeout(2500);
  await ev(() => Views.switchTab('settings')); await page.waitForTimeout(800);
  await page.keyboard.down('Enter'); await page.waitForTimeout(800); await page.keyboard.up('Enter'); await page.waitForTimeout(800);
  ok('Hold OK in Settings goes back to the channel in fullscreen', await ev(() => Views.full && Views.tab === 'guide' && !!Views.playing), JSON.stringify(await ev(() => ({ full: Views.full, tab: Views.tab }))));

  // The Settings home (its search box and sections) keeps the picture too, in the same top-right column, clear of the sections.
  await ev(() => { Views.runAction('exit', 'player'); }); await page.waitForTimeout(500);
  await ev(() => { Views.switchTab('guide'); Views.startChannel(Library.channels(Library.ALL)[2], true); });
  await page.waitForFunction(() => Player.playing, null, { timeout: 30000 }); await page.waitForTimeout(800);
  await ev(() => { Views.switchTab('settings'); Settings.open(); }); await page.waitForTimeout(800);
  const hm = await ev(() => { const st = document.getElementById('stage').getBoundingClientRect(), h = document.querySelector('.set-home').getBoundingClientRect(), tiles = [...document.querySelectorAll('.set-home .sh-tile, .set-home .sh-chip')].map((e) => e.getBoundingClientRect().right);
    return { home: document.getElementById('viewSettings').classList.contains('home'), pip: Views.pipOn, left: st.left, w: st.width, right: Math.max.apply(null, tiles.concat([0])), h: h.width }; });
  ok('the Settings home: the picture at the top right, the sections clear of it', hm.home && hm.pip && hm.w > 300 && hm.right <= hm.left, JSON.stringify(hm));
  // Search keeps the channel in its corner too, right of the results, and Hold OK on the box goes back.
  await ev(() => Views.switchTab('search')); await page.waitForTimeout(800);
  const sr = await ev(() => ({ pip: Views.pipOn, st: document.getElementById('stage').getBoundingClientRect().toJSON(), wrap: document.querySelector('.search-wrap').getBoundingClientRect().toJSON() }));
  ok('Search: the channel plays in the corner, clear of the results', sr.pip && sr.st.left >= sr.wrap.right, JSON.stringify(sr));
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);        // the box to the filters
  const b4 = await ev(() => ({ el: document.activeElement && document.activeElement.tagName, modal: UI.modalOpen }));
  await page.keyboard.down('Enter'); await page.waitForTimeout(800); await page.keyboard.up('Enter'); await page.waitForTimeout(800);
  ok('Hold OK on the filters goes back to it in fullscreen', await ev(() => Views.full && !!Views.playing), JSON.stringify(Object.assign(b4, await ev(() => ({ full: Views.full, tab: Views.tab, playing: !!Views.playing, el: document.activeElement && document.activeElement.tagName })))));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  process.exit(fails ? 1 : 0);
})();
