/* Recent channels (pins, when each was watched, the filters, the strip while watching), Settings > Notifications
   (every switch there, the old pages linking to it) and the info panel's poster and dialogue boost chip.
     node tests/soak/recent-notices.js      (mock provider on :8077, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  // The weather's answer, so nothing goes out.
  await ctx.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ current: { temperature_2m: 21.6, weather_code: 0, is_day: 1 } }) }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1000);

  // Recent: six channels watched, one pinned.
  const keys = await ev(() => {
    const ch = Library.channels(Library.ALL).slice(0, 6).map((c) => c.k);
    ch.slice().reverse().forEach((k) => Library.touchRecent(k));
    const now = Date.now(); ch.forEach((k, i) => { Store.edits.recentAt[k] = now - i * 3 * 864e5; Library.addWatch(k, (i + 1) * 600); });
    return ch;
  });
  ok('touchRecent keeps when each was watched', await ev((k) => Library.recentInfo(k[0]).at > 0, keys));
  ok('time this week is counted per day', await ev((k) => Library.recentInfo(k[2]).week === 1800, keys));
  ok('a pin goes to the front', await ev((k) => { Library.pinRecent(k[4], true); return Library.channels(Library.RECENT)[0].k === k[4]; }, keys));
  ok('three pins at most', await ev((k) => Library.pinRecent(k[1], true) && Library.pinRecent(k[2], true) && !Library.pinRecent(k[3], true), keys));
  await ev((k) => { Library.pinRecent(k[1], false); Library.pinRecent(k[2], false); }, keys);
  ok('Today shows the pins and today\'s only', await ev((k) => { Library.setRecentMode('today'); const l = Library.channels(Library.RECENT).map((c) => c.k); Library.setRecentMode('all'); return l.join() === [k[4], k[0]].join(); }, keys));
  ok('Most watched goes by time this week', await ev((k) => { Library.setRecentMode('most'); const l = Library.channels(Library.RECENT).map((c) => c.k); Library.setRecentMode('all'); return l[0] === k[4] && l[1] === k[5]; }, keys));
  ok('removing one takes it out of Recent', await ev((k) => { Library.dropRecent(k[3]); return !Library.channels(Library.RECENT).some((c) => c.k === k[3]); }, keys));

  // The strip while watching: Hold Yellow out of the box.
  ok('Hold Yellow opens the recent strip', await ev(() => Keymap.get('player', 'long:yellow') === 'recents'));
  await ev((k) => new Promise((r) => Views.startChannel(Library.find(k[0]), false, () => { Views.goFull(); r(); })), keys);
  await page.waitForTimeout(1500);
  await ev(() => Views.openStrip());
  await page.waitForTimeout(400);
  const strip = await ev(() => ({ open: Views.stripOpen, cards: document.querySelectorAll('#rstrip .rs-card').length, badge: [].map.call(document.querySelectorAll('#rstrip .rs-badge'), (x) => x.textContent) }));
  ok('the strip shows the recent channels and the All recent tile', strip.open && strip.cards >= 3, JSON.stringify(strip));
  ok('...with the pinned one marked, and the last channel', strip.badge.indexOf('Pinned') >= 0 && strip.badge.indexOf('Last') >= 0, JSON.stringify(strip.badge));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok('Back closes it', !(await ev(() => Views.stripOpen)));

  // The info panel: the poster above Up next, the dialogue boost chip.
  await ev(() => { window.__mo = Movies.of; Movies.of = () => ({ poster: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"/>') }); Store.settings.dialogBoost = 'low'; });
  await ev((k) => Views.startChannel(Library.find(k[1]), false, () => Views.goFull()), keys);
  await page.waitForTimeout(1500);
  const osd = await ev(() => ({ fx: !document.getElementById('osdFx').classList.contains('hidden'), poster: !document.getElementById('osdLivePoster').classList.contains('hidden') || !document.getElementById('osd').classList.contains('live') }));
  ok('the dialogue boost chip shows in the info panel', osd.fx);
  ok('the poster shows above Up next on a live programme', osd.poster);
  await ev(() => { Movies.of = window.__mo; Store.settings.dialogBoost = 'off'; });

  // Settings > Notifications: every switch, and where they were before links here.
  const rows = await ev(() => Settings.phone.page('notices', []).rows.map((r) => r.label));
  ['Hold notices during movies', 'Sound converter notes', 'Channel notes', 'Ask when a channel is slow to start', 'My teams\' scores while watching', 'Alerts for my teams',
    'Guide loading notices', 'Watchlist finds', 'Programmes you missed', 'Background work in the corner', 'New files in My media', 'Show matches in My media', 'Plex and Jellyfin tips',
    'Warn before a subscription ends', 'Provider trouble', 'Say when changes arrive'].forEach((l) => ok('Notifications has ' + l, rows.indexOf(l) >= 0));
  const linked = await ev(() => ({
    guide: Settings.phone.page('guide', []).rows.filter((r) => r.label === 'Guide loading notices')[0],
    sports: Settings.phone.page('sports', []).rows.filter((r) => r.label === 'Alerts for my teams')[0]
  }));
  ok('Guide and Sports link to them', !!(linked.guide && linked.sports && linked.guide.kind !== 'toggle' && linked.guide.kind !== 'choice'), JSON.stringify(linked));
  ok('Weather by the clock is in Appearance', await ev(() => Settings.phone.page('look', []).rows.some((r) => r.label === 'Weather by the clock')));
  await ev(() => { Store.settings.weather = true; Store.settings.weatherPlace = { name: 'Testville', lat: 1, lon: 2 }; Store.settings.showClock = true; return Weather.refresh(true).then(() => UI.clock()); });
  ok('the weather shows by the clock', await ev(() => /22°/.test(document.getElementById('clock').textContent)));
  ok('the screensaver has its own weather switch', await ev(() => { const r = Settings.phone.page('look', []).rows.filter((x) => x.label === 'Screensaver' && x.kind === 'page')[0]; return !!r && Settings.phone.page('look', [r.i]).rows.some((x) => x.label === 'Weather on the screensaver'); }));
  ok('weather on the screensaver follows the clock\'s switch until set', await ev(() => Weather.on(true) && (Store.settings.saverWeather = false, !Weather.on(true)) && Weather.on()));
  await ev(() => { delete Store.settings.weather; delete Store.settings.weatherPlace; delete Store.settings.saverWeather; UI.clock(); });
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failures' : 'all recent and notification checks passed');
  process.exit(fails ? 1 : 0);
})();
