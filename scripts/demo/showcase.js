/* The README's showcase animations, recorded from the app with the demo provider like scripts/demo/record.js:
     themes     the guide with a channel in its window, cycling through the themes (dark, light, the terminal)
     sports     Sports with made-up teams: the cards, a game's page, and the field over a channel showing the game
     welcome    the set-up tour's steps on a new playlist (needs the events mock: MOCK_EVENTS=1 MOCK_PORT=8088)
     movies     the Movies home: the hero over its backdrop, along the shelves, and More's choices
     multiview  four channels at once, sound moving between the boxes
     node scripts/demo/showcase.js [scene ...]      (all scenes when none are named)
   Needs the same servers as record.js.  Writes docs/media/raw/<scene>.webm; scripts/demo/encode.sh <scene> makes
   docs/media/<scene>.gif and .mp4.  No real team, player or logo shows: Sports uses promo-shots.js's made-up board. */
'use strict';
const { chromium } = require('playwright');
const R = require('./record.js');
const P = require('./promo-shots.js');

// The themes the animation shows, in order, with the names the Theme row gives them (Views.PALETTE_NAMES).
const THEMES = ['', 'tokyo', 'dracula', 'nord', 'catppuccin', 'gruvbox', 'paper', 'daylight', 'terminal', 'cinema', 'mono'];

/* Settles a scene's page: the demo playlist loaded and the key banner's style in place.  Returns ev(f, a). */
async function ready(page) {
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }).catch(() => {});
  return (f, a) => page.evaluate(f, a);
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

  // The guide with Nova News in its window, then each theme for a moment, its name in the banner.
  await R.scene(browser, 'themes', {}, async ({ page, press, mark, stop }) => {
    const ev = await ready(page);
    await press('ArrowDown', '', 300); await press('Enter', '', 3500);
    mark();
    for (const t of THEMES) {
      const name = await ev((x) => { Store.settings.palette = x; Views.applyLook(); return x ? Views.PALETTE_NAMES[x] : 'Midnight (the default)'; }, t);
      await ev((n) => window.__key && window.__key('THEME', n), name);
      await page.waitForTimeout(1700);
    }
    await ev(() => { Store.settings.palette = ''; Views.applyLook(); });
    await page.waitForTimeout(600);
    stop();
    // A still of the guide in every theme, for tivibro.app's theme carousel (site/img/shots/themes/<id>.webp via
    // scripts/demo/site-shots.sh): no key banner.
    if (process.env.THEME_SHOTS) {
      require('fs').mkdirSync(process.env.THEME_SHOTS, { recursive: true });
      await ev(() => { const k = document.getElementById('demoKey'); if (k) k.remove(); });
      for (const t of await ev(() => Object.keys(Views.PALETTES))) {
        await ev((x) => { Store.settings.palette = x; Views.applyLook(); }, t);
        await page.waitForTimeout(500);
        await page.screenshot({ path: require('path').join(process.env.THEME_SHOTS, t + '.png') });
      }
    }
  });

  /* Sports: the cards for today's games (made-up teams over a real ESPN board), along a row, a game's page, then the
     field in the info panel over a channel showing the game (a turf picture in place of the demo stream). */
  await R.scene(browser, 'sports', { settle: 6000 }, async ({ page, press, say, mark, stop }) => {
    const ev = await ready(page);
    await ev((bd) => {
      const lg = Sports.league('nfl');
      window._games = bd.events.filter((e) => e.status.type.state === 'in' && e.competitions[0].situation && e.competitions[0].situation.yardLine != null).map((e) => Sports._game(lg, e));
      const g = window._games[0], ch = Library.channels(Library.ALL), aw = g.teams[0], hm = g.teams[1];
      Field.gameFor = () => g; Teams.espnOf = () => g;
      Sports.rows = () => [{ id: 'live', title: 'Live now', sub: window._games.length + ' games', items: window._games }];
      Sports._keepSeen(window._games, Date.now() - 100000);
      Sports.channels = (x) => { const k = window._games.indexOf(x); return k >= 0 ? [{ c: ch[(k * 3) % ch.length], r: 0 }] : []; };
      Sports.summary = () => Promise.resolve({ lines: [{ abbr: aw.abbr, score: aw.score, periods: ['7', '3', '7', '3'] }, { abbr: hm.abbr, score: hm.score, periods: ['10', '7', '6', '7'] }],
        leaders: [{ abbr: aw.abbr, list: [{ who: 'D.Hart', value: '22/31, 248 YDS, 2 TD', what: 'Passing yards' }, { who: 'T.Vance', value: '14 CAR, 71 YDS', what: 'Rushing yards' }] }], standings: [], venue: '', city: '' });
      Epg.nowNext = () => ({ now: { t: 'Sunday Football: ' + aw.full + ' at ' + hm.full, s: Date.now() - 3600e3, e: Date.now() + 3600e3 }, next: { t: 'Football Night', s: Date.now() + 3600e3, e: Date.now() + 5400e3 } });
      Views.switchTab('sports');
    }, P.madeUpBoard());
    await page.waitForTimeout(2500);
    mark();
    await say('Every game on now, on your channels', 1800);
    await press('ArrowRight', '', 900); await press('ArrowRight', '', 900); await press('ArrowLeft', '', 700); await press('ArrowLeft', '', 700);
    await press('Enter', 'The game\'s page', 3200);
    await press('ArrowDown', '', 1400);
    await press('Escape', '', 900);
    // Watching the game: the field in the info panel, timed to the stream.
    await ev(() => { const st = document.createElement('style'); st.id = 'turf'; st.textContent = 'video{opacity:0!important}'; document.head.appendChild(st); Views.startChannel(Library.channels(Library.ALL)[0], false, () => Views.goFull()); });
    await page.waitForTimeout(2200);
    await ev(() => document.querySelectorAll('video').forEach((v) => { v.parentNode.style.background = 'radial-gradient(ellipse at 50% 30%,rgba(255,255,255,.10),rgba(0,0,0,.55) 75%),repeating-linear-gradient(90deg,#1f5d2a 0 120px,#23672f 120px 240px)'; }));
    await press('i', 'Where the ball is, live', 4200);
    stop();
  });

  /* The set-up tour on the demo playlist (the events mock on 8088 has countries, East and West feeds, local cities and
     event channels, as tests/soak/tour.js uses): each step for a moment, then Next.  The first screen itself is the
     firstrun clip (record.js). */
  const TOUR_PL = Object.assign({}, R.SETTINGS.playlists[0], { server: process.env.TOUR_MOCK || 'http://127.0.0.1:8088' });
  await R.scene(browser, 'welcome', { settle: 6000, settings: { playlists: [TOUR_PL] } }, async ({ page, mark, stop }) => {
    const ev = await ready(page);
    await ev(() => { document.querySelectorAll('#toast,.epgprog').forEach((e) => e.remove()); Tour.open({ first: true }); });
    await page.waitForTimeout(1500);
    mark();
    const step = () => ev(() => Tour.step), focused = () => ev(() => { const f = document.querySelector('#viewSetup .focus'); return f ? f.innerText.split('\n')[0] : ''; });
    await ev(() => window.__key && window.__key('ⓘ', 'The set-up tour, on a new playlist'));
    await page.waitForTimeout(2600);
    // The focus starts on Hide adult channels: one down is "Tidy up here, step by step".
    for (let k = 0; k < 6 && !/step by step/.test(await focused()); k++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); }
    await page.keyboard.press('Enter'); await page.waitForTimeout(1400);
    for (let n = 0; n < 9; n++) {
      const s = await step();
      if (s === 'watch' || s === 'more' || s === 'done') break;
      await page.waitForTimeout(1700);
      for (let k = 0; k < 80 && !/^Next$/.test(await focused()); k++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(30); }
      await page.keyboard.press('Enter'); await page.waitForTimeout(900);
      if (await step() === s) break;
    }
    await page.waitForTimeout(1200);
    stop();
  });

  // The Movies home: the hero over its backdrop, along the shelves, a movie's page.
  await R.scene(browser, 'movies', { settle: 6000 }, async ({ page, press, mark, stop }) => {
    const ev = await ready(page);
    await ev(() => Views.switchTab('movies'));
    await page.waitForTimeout(5000);
    mark();
    await press('ArrowRight', '', 900); await press('ArrowRight', '', 900); await press('ArrowRight', '', 1100);
    await press('ArrowDown', 'The next shelf', 1300);
    await press('ArrowUp', '', 700); await press('ArrowLeft', '', 600); await press('ArrowLeft', '', 600); await press('ArrowLeft', '', 900);
    // OK on a poster plays it; More, on the hero above the shelves, has the movie's other choices.
    await press('ArrowUp', '', 800); await press('ArrowRight', '', 700);
    await press('Enter', 'More: play, My list, watched', 3000);
    await press('ArrowDown', '', 1500);
    stop();
  });

  // Multiview: four channels at once (stand-in pictures in the other boxes), the sound moving with the focus.
  await R.scene(browser, 'multiview', {}, async ({ page, press, say, mark, stop }) => {
    const ev = await ready(page);
    const ks = await ev(() => Library.channels(Library.ALL).slice(0, 6).map((c) => c.k));
    await ev((k) => new Promise((res) => Views.startChannel(Library.find(k[0]), false, () => { Views.goFull(); res(); })), ks);
    await page.waitForTimeout(3000);
    mark();
    await say('Multiview: up to four channels', 1600);
    await ev((k) => { Library.maxConn = () => 4; Multiview.start(Library.find(k[0]), [Library.find(k[3])]); }, ks); await page.waitForTimeout(1500);
    await ev((k) => { Multiview.add(Library.find(k[4])); Multiview.add(Library.find(k[5])); }, ks); await page.waitForTimeout(1200);
    // The other boxes draw the helper's pictures, which the demo doesn't make: a stand-in card in each (promo-shots.js).
    const cards = [P.card('SPORTS', '#1f9d55', '#06301a'), P.card('MOVIES', '#a63de0', '#1b0630'), P.card('WEATHER', '#e0902f', '#2d1504')];
    await ev((a) => Array.from(document.querySelectorAll('#mv .mv-box')).filter((x) => !x.classList.contains('main')).forEach((x, i) => {
      const im = document.createElement('img'); im.src = a[i % a.length]; im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;z-index:1'; x.appendChild(im);
      x.querySelectorAll('*').forEach((e) => { if (e !== im && /mv-(name|label|ch|tag)/.test(e.className)) e.style.zIndex = 3; });
    }), cards);
    await page.waitForTimeout(1000);
    await press('ArrowRight', 'The sound follows the focus', 1500); await press('ArrowDown', '', 1500); await press('ArrowLeft', '', 1500);
    stop();
  });

  await browser.close();
})();
