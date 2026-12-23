/* Screenshots for the promo video (scripts/promo/promo.html), all from the app in a browser with the demo provider:
   the guide, catch-up, the info panel's quick actions, live pause, Multiview, movies, themes and Extra large text,
   Who's watching, Recording settings, and Sports with the football field (made-up teams over a real ESPN board).
     node tests/mock/mock_provider.js &   npm run serve &
     node scripts/demo/promo-shots.js [out dir]      (default /tmp/promo/shots)
   My media comes from tests/soak/media-shots.js --shots <dir>, the phone app's screens from the Android workflow's
   tivibro-phone-screens artifact. */
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const R = require('./record.js');
const APP = process.env.DEMO_APP || 'http://127.0.0.1:8078/index.html';
const OUT = process.argv[2] || '/tmp/promo/shots';
if (require.main === module) fs.mkdirSync(OUT, { recursive: true });

// Made-up teams for the Sports shots, two per game: name, place, abbreviation and colours.
const TEAMS = [['Comets', 'Northport', 'NPC', '1f6feb', 'f2b33d'], ['Herons', 'Lakeshore', 'LKH', '0f8a6c', 'e8ecf8'],
  ['Forge', 'Iron Valley', 'IVF', 'b4441b', '1a1a1a'], ['Owls', 'Cedar Bay', 'CBO', '5b3fa8', 'f2b33d'],
  ['Peaks', 'Summit', 'SUM', '2a6fdb', '9fd3ff'], ['Lynx', 'Riverton', 'RVL', 'c0392b', 'f5d76e'],
  ['Tide', 'Bayside', 'BAY', '0aa3b8', '0b3d5c'], ['Wolves', 'Granite Falls', 'GFW', '6b7280', '111827']];
const PEOPLE = ['D.Hart', 'L.Brandt', 'A.Quinn', 'R.Okafor', 'M.Cole', 'K.Moss', 'T.Vance', 'J.Rivers'];
// A team's badge: a shield in its colours with its abbreviation.
function badge(t) {
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M50 4 L92 20 L86 66 Q70 90 50 97 Q30 90 14 66 L8 20 Z' fill='#${t[3]}' stroke='#${t[4]}' stroke-width='6'/><text x='50' y='63' font-family='Arial Black,Arial' font-weight='900' font-size='30' text-anchor='middle' fill='#${t[4]}'>${t[2]}</text></svg>`);
}
/* The real ESPN board in tests/fixtures with made-up teams and players: every team renamed in turn, its logo a badge,
   and each game's last play retold with made-up names, so no real team or player shows in the video. */
function madeUpBoard() {
  const bd = JSON.parse(fs.readFileSync(path.join(__dirname, '../../tests/fixtures/espn-nfl-live.json'), 'utf8'));
  bd.events.forEach((e, i) => {
    const c = e.competitions[0], was = {};
    c.competitors.forEach((x, j) => {
      const t = TEAMS[(i * 2 + j) % TEAMS.length];
      was[x.team.abbreviation] = t[2];
      Object.assign(x.team, { displayName: t[1] + ' ' + t[0], shortDisplayName: t[0], name: t[0], location: t[1], abbreviation: t[2], color: t[3], alternateColor: t[4], logo: badge(t) });
      delete x.team.logos; delete x.leaders;
    });
    delete c.leaders;
    const a = c.competitors.find((x) => x.homeAway === 'away') || c.competitors[1], h = c.competitors.find((x) => x.homeAway === 'home') || c.competitors[0];
    e.name = a.team.displayName + ' at ' + h.team.displayName; e.shortName = a.team.abbreviation + ' @ ' + h.team.abbreviation;
    const s = c.situation;
    // "1st & 10 at KC 33": the field's words carry the real abbreviations.
    if (s) ['downDistanceText', 'shortDownDistanceText', 'possessionText'].forEach((f) => { if (s[f]) s[f] = s[f].replace(/\b[A-Z]{2,4}\b/g, (m) => was[m] || m); });
    if (s && s.lastPlay) {
      const p = (k) => PEOPLE[(i * 3 + k) % PEOPLE.length];
      s.lastPlay.text = '(Shotgun) ' + p(0) + ' pass short right to ' + p(1) + ' for 8 yards (' + p(2) + ').';
      delete s.lastPlay.athletesInvolved;
    }
  });
  return bd;
}

// A page with the demo provider at 8:04pm, the key banner taken away.
async function open(b) {
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit' })).newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript(R.init({ time: R.primeTime() })[0]);
  await p.goto(APP);
  await p.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await p.waitForTimeout(5000);
  await p.evaluate(() => { const k = document.getElementById('demoKey'); if (k) k.remove(); });
  return p;
}
const shotOf = (p) => (n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const key = (p, code) => p.evaluate((c) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })), code);

/* The guide with a channel in its window, the themes and Extra large text on it, catch-up (hold ◀), fullscreen, the
   info panel's quick actions, and live pause rewound a little. */
async function watching(b) {
  const p = await open(b), shot = shotOf(p), w = (ms) => p.waitForTimeout(ms), ev = (f, a) => p.evaluate(f, a);
  await p.keyboard.press('ArrowDown'); await w(300); await p.keyboard.press('Enter'); await w(4000);
  await shot('guide');
  for (const t of ['tokyo', 'dracula', 'catppuccin', 'terminal', 'nord', 'rosepine']) { await ev((x) => { Store.settings.palette = x; Views.applyLook(); }, t); await w(900); await shot('theme-' + t); }
  await ev(() => { Store.settings.palette = 'mono'; Store.settings.textSize = 'xl'; Views.applyLook(); }); await w(1500); await shot('text-xl');
  await ev(() => { Store.settings.textSize = 'm'; Views.applyLook(); }); await w(800);
  await p.keyboard.down('ArrowLeft'); await w(900); await p.keyboard.up('ArrowLeft'); await w(1500);
  for (let i = 0; i < 2; i++) { await p.keyboard.press('ArrowLeft'); await w(400); }
  await shot('catchup');
  const k1 = await ev(() => Library.channels(Library.ALL)[1].k);
  await ev((k) => Views.startChannel(Library.find(k), false, () => Views.goFull()), k1); await w(4000);
  await shot('full');
  await p.keyboard.press('ArrowUp'); await w(1200); await p.keyboard.press('Enter'); await w(1200); await shot('info-actions');
  await p.keyboard.press('Escape'); await w(600); await p.keyboard.press('Escape'); await w(600);
  await key(p, 19); await w(5000); await key(p, 412); await w(1500); await shot('pause');
  await key(p, 415); await w(800);
  return p.errs;
}

// Multiview's other boxes draw the helper's pictures, which the demo doesn't make: a stand-in card for each.
function card(word, c1, c2) {
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><defs><radialGradient id="g" cx="30%" cy="20%" r="90%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><rect width="960" height="540" fill="url(#g)"/><text x="480" y="270" font-family="Arial Black,Arial" font-weight="900" font-size="120" fill="#fff" text-anchor="middle">${word}</text><text x="480" y="330" font-family="Arial" font-size="26" letter-spacing="6" fill="rgba(255,255,255,.7)" text-anchor="middle">DEMO STREAM</text></svg>`);
}
/* Multiview with four boxes filled, then Movies, a movie playing, Who's watching (made-up names) and Recording
   settings with the channel in the corner. */
async function more(b) {
  const p = await open(b), shot = shotOf(p), w = (ms) => p.waitForTimeout(ms), ev = (f, a) => p.evaluate(f, a);
  const ks = await ev(() => Library.channels(Library.ALL).slice(0, 6).map((c) => c.k));
  await ev((k) => new Promise((res) => Views.startChannel(Library.find(k[0]), false, () => { Views.goFull(); res(); })), ks); await w(3000);
  await ev((k) => { Library.maxConn = () => 4; Multiview.start(Library.find(k[0]), [Library.find(k[3])]); }, ks); await w(1200);
  await p.keyboard.press('KeyG'); await w(400);
  await ev(() => { const el = Array.from(document.querySelectorAll('#modal:not(.hidden) #modalBody > div')).find((d) => /^Four boxes/.test(d.textContent.trim())); if (el) el.click(); }); await w(800);
  await ev((k) => { Multiview.add(Library.find(k[4])); Multiview.add(Library.find(k[5])); }, ks); await w(1500);
  const cards = [card('SPORTS', '#1f9d55', '#06301a'), card('MOVIES', '#a63de0', '#1b0630'), card('WEATHER', '#e0902f', '#2d1504')];
  await ev((a) => Array.from(document.querySelectorAll('#mv .mv-box')).filter((x) => !x.classList.contains('main')).forEach((x, i) => {
    const im = document.createElement('img'); im.src = a[i % a.length]; im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;z-index:1'; x.appendChild(im);
    x.querySelectorAll('*').forEach((e) => { if (e !== im && /mv-(name|label|ch|tag)/.test(e.className)) e.style.zIndex = 3; });
  }), cards);
  await w(800); await shot('multiview');
  await p.keyboard.press('Escape'); await w(500);
  await ev(() => Views.switchTab('movies')); await w(7000); await shot('movies');
  await p.keyboard.press('ArrowDown'); await w(400); await p.keyboard.press('Enter'); await w(3500); await shot('movie-page');
  await ev(() => { Store.settings.me = { name: 'Alex', colour: '#5b8cff' }; Store.settings.profiles = [{ id: 'mia', name: 'Mia', colour: '#ff7a3d' }, { id: 'kid', name: 'Leo', colour: '#3ddc97', kids: true, allow: { groups: {}, cats: {}, tabs: {} } }]; Store.saveSettings(); Views.buildTabs(); Profiles.choose(); });
  await w(2000); await shot('who');
  await ev(() => { UI.close(); delete Store.settings.me; Store.settings.profiles = []; Store.saveSettings(); Views.buildTabs(); Views.switchTab('settings'); }); await w(1500);
  await ev(() => { const s = Settings.phone.sections().filter((x) => /Recording/.test(x.title))[0]; Settings.section(s.id); }); await w(1200); await shot('set-recording');
  return p.errs;
}

/* Sports with the made-up board: the info panel's field on a channel showing the game (over a turf backdrop in place
   of the demo stream), the Sports cards, and the game's page. */
async function sports(b) {
  const p = await open(b), shot = shotOf(p), w = (ms) => p.waitForTimeout(ms), ev = (f, a) => p.evaluate(f, a);
  await ev((bd) => {
    const lg = Sports.league('nfl');
    window._games = bd.events.filter((e) => e.status.type.state === 'in' && e.competitions[0].situation && e.competitions[0].situation.yardLine != null).map((e) => Sports._game(lg, e));
    const g = window._games[0], ch = Library.channels(Library.ALL), aw = g.teams[0], hm = g.teams[1];   // away first
    Field.gameFor = () => g; Teams.espnOf = () => g;
    Sports.rows = () => [{ id: 'live', title: 'Live now', sub: window._games.length + ' games', items: window._games }];
    Sports._keepSeen(window._games, Date.now() - 100000);
    Sports.channels = (x) => { const k = window._games.indexOf(x); return k >= 0 ? [{ c: ch[(k * 3) % ch.length], r: 0 }] : []; };
    Sports.summary = () => Promise.resolve({ lines: [{ abbr: aw.abbr, score: aw.score, periods: ['7', '3', '7', '3'] }, { abbr: hm.abbr, score: hm.score, periods: ['10', '7', '6', '7'] }],
      leaders: [{ abbr: aw.abbr, list: [{ who: 'D.Hart', value: '22/31, 248 YDS, 2 TD', what: 'Passing yards' }, { who: 'T.Vance', value: '14 CAR, 71 YDS', what: 'Rushing yards' }] }], standings: [], venue: '', city: '' });
    const title = aw.full + ' at ' + hm.full;
    Epg.nowNext = () => ({ now: { t: 'Sunday Football: ' + title, s: Date.now() - 3600e3, e: Date.now() + 3600e3 }, next: { t: 'Football Night', s: Date.now() + 3600e3, e: Date.now() + 5400e3 } });
  }, madeUpBoard());
  await ev(() => { const st = document.createElement('style'); st.id = 'turf'; st.textContent = 'video{opacity:0!important}body{background:repeating-linear-gradient(90deg,#1f5d2a 0 120px,#23672f 120px 240px)!important}#app{background:transparent!important}'; document.head.appendChild(st); });
  await ev(() => Views.startChannel(Library.channels(Library.ALL)[0], false, () => Views.goFull())); await w(2500);
  await ev(() => document.querySelectorAll('video').forEach((v) => { v.parentNode.style.background = 'radial-gradient(ellipse at 50% 30%,rgba(255,255,255,.10),rgba(0,0,0,.55) 75%),repeating-linear-gradient(90deg,#1f5d2a 0 120px,#23672f 120px 240px)'; }));
  await w(300);
  await shot('sp-osd');
  await p.keyboard.press('Escape'); await w(500);
  await ev(() => { document.getElementById('turf').remove(); Views.switchTab('sports'); }); await w(2500);
  await shot('sp-cards');
  await p.keyboard.press('Enter'); await w(3000);
  await shot('sp-page');
  return p.errs;
}

// The made-up board is shared with scripts/demo/showcase.js (the README's Sports animation).
module.exports = { madeUpBoard, badge, card, TEAMS };
if (require.main === module) (async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [].concat(await watching(b), await more(b), await sports(b));
  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
  await b.close();
})();
