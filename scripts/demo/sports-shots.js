/* Two Sports pictures for the README and the user guide, with promo-shots.js's made-up teams (no real team, player,
   logo or broadcast shows):
     tv-sports-corner   a followed team's live score in the corner while another channel plays full screen
     tv-sports-final    a finished game's page: the final score, the winner and the score by period
     node tests/mock/mock_provider.js &   npm run serve &
     node scripts/demo/sports-shots.js          PNGs to docs/screenshots/ */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('./record.js');
const P = require('./promo-shots.js');

/* Opens the app at 8:04pm with the made-up board in place: Sports.all() and the Sports rows give its games, every
   team counts as followed, and each game is on one of the demo channels.  final: the first game is over. */
async function open(b, final) {
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit' })).newPage();
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(R.APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(4000);
  await page.evaluate(([bd, fin]) => {
    const k = document.getElementById('demoKey'); if (k) k.remove();
    document.querySelectorAll('#toast,.epgprog').forEach((e) => e.remove());
    const lg = Sports.league('nfl'), ch = Library.channels(Library.ALL);
    if (fin) { const e = bd.events[0]; e.status.type.state = 'post'; e.status.type.completed = true; e.status.type.detail = e.status.type.shortDetail = 'Final'; delete e.competitions[0].situation; }
    window._games = bd.events.filter((e) => e.status.type.state === 'in' || e.status.type.state === 'post').map((e) => Sports._game(lg, e));
    // Each team an id the score bar can follow (the made-up teams keep ESPN's, when the board had one).
    window._games.forEach((x) => x.teams.forEach((t) => { if (!t.id) t.id = 'nfl:' + t.abbr; }));
    Sports.hidesTeam = () => false;
    const g = window._games[0], aw = g.teams[0], hm = g.teams[1];
    Sports.all = () => window._games;
    Sports.rows = () => [{ id: fin ? 'final' : 'live', title: fin ? 'Final' : 'Live now', sub: window._games.length + ' games', items: window._games }];
    Teams.follows = () => true;
    Sports.channels = (x) => { const n = window._games.indexOf(x); return n >= 0 ? [{ c: ch[(n * 3 + 7) % ch.length], r: 0 }] : []; };
    Sports.summary = () => Promise.resolve({ lines: [{ abbr: aw.abbr, score: aw.score, periods: ['7', '3', '7', '3'] }, { abbr: hm.abbr, score: hm.score, periods: ['10', '7', '6', '7'] }],
      leaders: [{ abbr: aw.abbr, list: [{ who: 'D.Hart', value: '22/31, 248 YDS, 2 TD', what: 'Passing yards' }] }, { abbr: hm.abbr, list: [{ who: 'R.Okafor', value: '18 CAR, 104 YDS', what: 'Rushing yards' }] }],
      // A made-up division, the two teams in it, so the page's standings aren't empty.
      standings: [{ name: 'North Division', rows: [{ team: hm.name, rec: '9-4', extra: { k: 'PCT', v: '.692' } }, { team: aw.name, rec: '9-4', extra: { k: 'PCT', v: '.692' } },
        { team: 'Forge', rec: '6-7', extra: { k: 'PCT', v: '.462' } }, { team: 'Owls', rec: '3-10', extra: { k: 'PCT', v: '.231' } }] }], venue: '', city: '' });
  }, [P.madeUpBoard(), !!final]);
  return page;
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  // The corner: a demo channel full screen, a followed team's live game in the top corner.
  let page = await open(b, false);
  await page.evaluate(() => new Promise((res) => Views.startChannel(Library.channels(Library.ALL)[1], false, () => { Views.goFull(); res(); })));
  await page.waitForTimeout(3500);
  // The bar's own look every 30 s goes by the real board: drawn again from the made-up one just before the picture.
  await page.evaluate(() => SportsLive.refresh()); await page.waitForTimeout(60);
  await page.screenshot({ path: path.join(R.SHOTS, 'tv-sports-corner.png') });
  console.log('tv-sports-corner', await page.evaluate(() => { const e = document.getElementById('spBug'); return !!(e && !e.classList.contains('hidden')); }));
  await page.context().close();
  // The final: Sports, OK on the finished game.
  page = await open(b, true);
  await page.evaluate(() => Views.switchTab('sports')); await page.waitForTimeout(2500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(R.SHOTS, 'tv-sports-final.png') });
  console.log('tv-sports-final');
  await b.close();
})();
