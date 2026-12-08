/* The UI polish of December 2026 (the design canvas "TiviBro UI polish ideas"):
   - Messages: an icon by kind, a line that runs out, and Yellow to undo where one offers it (Favorites).
   - Button hints: a button's name as a key cap, colour buttons as dots.
   - The fullscreen info panel on a live channel: LIVE, start and end either side of the bar, Up next as a card,
     and at most six buttons named, then "+N more on Info".
   - The guide's NOW pill; the Channels screen's preview card and "until" times; Search before anything is typed.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/ui-polish.js */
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
  await page.waitForTimeout(2000);
  const ev = (f, a) => page.evaluate(f, a);

  // Messages.
  let r = await ev(() => { U.toast('Something failed to load', 3000); const t = document.getElementById('toast'); return [t.className, !!t.querySelector('.t-ic svg'), !!t.querySelector('.t-line'), t.querySelector('.t-tx').textContent]; });
  ok('a failure warns: its icon, its words and the line that runs out', /t-warn/.test(r[0]) && r[1] && r[2] && r[3] === 'Something failed to load', JSON.stringify(r));
  r = await ev(() => { let n = 0; U.toast('Saved', 3000, { undo: () => { n++; } }); const shown = !!document.querySelector('#toast .t-undo'); UI.press('yellow'); return [shown, n, document.getElementById('toast').classList.contains('hidden')]; });
  ok('a message with undo names Yellow, and Yellow undoes it and closes it', r[0] && r[1] === 1 && r[2], JSON.stringify(r));
  r = await ev(() => { let n = 0; U.toast('Saved', 3000, { undo: () => { n++; } }); UI.press('yellow'); UI.press('yellow'); return n; });
  ok('...only once', r === 1, r);

  // Favorites: removed and put back with Yellow.
  await ev(() => Views.switchTab('live')); await page.waitForTimeout(800);
  r = await ev(() => { const c = Library.channels(Library.ALL)[3], was = Library.isFav(c.k); Views.favToast(c, Library.toggleFav(c.k)); const mid = Library.isFav(c.k); UI.press('yellow'); return [was, mid, Library.isFav(c.k)]; });
  ok('Favorites: Yellow puts the change back', r[0] === r[2] && r[1] !== r[0], JSON.stringify(r));

  // Hints and the Channels screen.
  r = await ev(() => [...document.querySelectorAll('#hints kbd.kc')].map((k) => k.textContent));
  ok('the hints show buttons as key caps', r.indexOf('OK') >= 0, JSON.stringify(r));
  r = await ev(() => getComputedStyle(document.querySelector('#hints b')).borderRadius);
  ok('...and colour buttons as dots', r === '50%', r);
  r = await ev(() => ({ card: !!document.querySelector('#previewSlot .ps-card'), logo: !!document.querySelector('#previewSlot .ps-logo'), sub: document.querySelector('#chanList .row .sub').textContent, later: document.querySelectorAll('#infoNext .in-row').length }));
  ok('Channels: a card in the window before anything plays', r.card && r.logo, JSON.stringify(r));
  ok('...each row says until when, and three programmes come later', /until \d/.test(r.sub) && r.later === 3, JSON.stringify(r));

  // Search before typing.
  await ev(() => Views.switchTab('search')); await page.waitForTimeout(800);
  r = await ev(() => [...document.querySelectorAll('.search-list .row')].map((x) => x.textContent).filter((t) => /on now/.test(t)).length);
  ok('Search before typing: what is on now on Favorites', r > 0, r);

  // The guide.
  await ev(() => Views.switchTab('guide')); await page.waitForTimeout(1200);
  r = await ev(() => { const n = document.getElementById('gnowh'); return n ? n.textContent : ''; });
  ok('the guide marks now with a NOW pill', /now/i.test(r), r);

  // Fullscreen.
  await ev(() => Views.switchTab('live')); await page.waitForTimeout(600);
  await ev(() => UI.press('ok')); await page.waitForTimeout(5000);
  await ev(() => UI.press('right')); await page.waitForTimeout(800);
  r = await ev(() => { const o = document.getElementById('osd'); return { live: o.classList.contains('live'), s: document.getElementById('osdS').textContent, e: document.getElementById('osdE').textContent, next: !!document.querySelector('#osdNext b'), keys: [...document.querySelectorAll('#osdKeys span')].map((x) => x.textContent) }; });
  ok('fullscreen: LIVE, the start and end by the bar, Up next as a card', r.live && /\d/.test(r.s) && /min left/.test(r.e) && r.next, JSON.stringify(r));
  ok('...six buttons at most, then more on Info', r.keys.length <= 7 && /more on/.test(r.keys[r.keys.length - 1]), JSON.stringify(r.keys));
  await ev(() => UI.press('right')); await page.waitForTimeout(600);
  r = await ev(() => [document.getElementById('osd').classList.contains('more'), document.querySelectorAll('#osdKeys span').length]);
  ok('the full panel names them all', r[0] && r[1] > 7, JSON.stringify(r));

  // Zapping: the strip of cards, the one shown in the middle.
  r = await ev(() => { Views.runAction('chnext', 'player'); const z = document.getElementById('zapSides'); return [z.querySelectorAll('.zs-card').length, !!z.querySelector('.zs-card.here'), [...z.querySelectorAll('.zs-key')].map((k) => k.textContent)]; });
  ok('zapping: five channel cards, CH − and CH + beside the one shown', r[0] === 5 && r[1] && r[2].join() === 'CH −,CH +', JSON.stringify(r));
  await page.waitForTimeout(5000);
  // The quick menu in rows.  (A question the zap may have asked first, with the mock's recordings using its
  // connections, is closed.)
  await ev(() => { if (UI.modalOpen) UI.close(); Views.runAction('panel', 'player'); }); await page.waitForTimeout(800);
  r = await ev(() => ({ titles: [...document.querySelectorAll('#qpanel .qp-row-title')].map((x) => x.textContent), boxes: document.querySelectorAll('#qpanel .qp-rowbox').length, caps: document.querySelectorAll('#qpanel .qp-hints kbd').length }));
  ok('the quick menu: Playback and Channel rows, its buttons as key caps', r.titles[0] === 'Playback' && r.titles[1] === 'Channel' && r.boxes >= 2 && r.caps >= 4, JSON.stringify(r));
  await ev(() => UI.press('down')); await page.waitForTimeout(300);
  r = await ev(() => [...document.querySelectorAll('#qpanel .qp-rowbox')].map((b) => [...b.children].findIndex((c) => c.classList.contains('focus'))).concat(UI.modalOpen));
  ok('...▼ goes to the Channel row', r[1] >= 0, JSON.stringify(r));
  await ev(() => UI.press('back'));

  // The Movies home: ▲ from the first shelf onto the hero's buttons, ◀ ▶ along them, ▼ back.
  await ev(() => { if (Views.full && Views.exitFull) Views.exitFull(); Views.switchTab('movies'); }); await page.waitForTimeout(2500);
  r = await ev(() => { UI.press('up'); const a = [...document.querySelectorAll('#vodHomeInfo .vh-btn')].map((x) => x.textContent + (x.classList.contains('sel') ? '*' : '')); UI.press('right'); const b = (document.querySelector('#vodHomeInfo .vh-btn.sel') || {}).textContent; UI.press('down'); return { a, b, after: !!document.querySelector('#vodHomeInfo .vh-btn.sel') }; });
  ok('Movies: ▲ goes onto Play, ▶ to the next button, ▼ back to the shelves', r.a[0] === 'Play*' && r.b === r.a[1] && !r.after, JSON.stringify(r));

  // A provider show's page: its cast on the right, with initials.
  await ev(() => { if (Views.full && Views.exitFull) Views.exitFull(); Views.switchTab('shows'); }); await page.waitForTimeout(2500);
  await ev(() => { const x = Vod.allItems().filter((y) => y.kind === 'series')[0]; x.it.cast = 'Alex Rivera, Jordan Lee, Sam Okafor'; Vod.openItem(x); }); await page.waitForTimeout(3500);
  r = await ev(() => [...document.querySelectorAll('.shp-side .shp-face')].map((x) => x.textContent).join());
  ok('a show\'s page lists its cast with initials', r === 'AR,JL,SO', r);

  await b.close();
  ok('no page errors', !errs.length, errs.join(' | '));
  console.log(fails ? fails + ' failed' : 'all UI polish checks passed');
  process.exit(fails ? 1 : 0);
})();
