/* Hockey, basketball, soccer and baseball drawn (arena.js) where they show: a rink, court, pitch or diamond on each
   live game's Sports card, and the
   game's page with its box score and leaders where they were and the shot chart beside the standings (▼).  ESPN's
   boards and summaries come from tests/fixtures (a Bruins game and a Celtics game of Dec 13 2026), set live.
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/sports-arena.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const SUM = { nhl: require('../fixtures/espn-nhl-summary-plays.json'), nba: require('../fixtures/espn-nba-summary-plays.json'),
  epl: require('../fixtures/espn-epl-summary-shots.json'), mlb: require('../fixtures/espn-mlb-summary-plays.json') };
const PATH = { nhl: '/nhl/', nba: '/nba/', epl: '/eng.1/', mlb: '/mlb/' };
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
// A league's board: the fixture's game, being played now.
function board(lg) {
  const h = SUM[lg].header, c = JSON.parse(JSON.stringify(h.competitions[0]));
  c.competitors.forEach((t) => { t.team.displayName = t.team.shortDisplayName = t.team.abbreviation; t.team.color = lg === 'nhl' ? 'c8102e' : '007a33'; });
  c.status = { period: 3, displayClock: '5:12', type: { state: 'in', shortDetail: '3rd 5:12', detail: '' } };
  return { events: [{ id: h.id, date: new Date(Date.now() - 3600e3).toISOString(), name: 'x', competitions: [c] }] };
}
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/site\.api\.espn\.com\/.*/, (r) => {
    const u = r.request().url(); let body = { events: [] };
    for (const lg of Object.keys(SUM)) { if (u.includes(PATH[lg] + 'scoreboard')) body = board(lg); if (u.includes(PATH[lg] + 'summary')) body = SUM[lg]; }
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await p.addInitScript(R.init({ time: Date.now(), settings: { sportsLeagues: ['nhl', 'nba', 'epl', 'mlb'] } })[0]);
  await p.goto(APP);
  await p.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  await p.evaluate(() => Views.switchTab('sports'));
  await p.waitForFunction(() => document.querySelectorAll('.sp-card .ar svg').length >= 4, null, { timeout: 20000 }).catch(() => {});
  const cards = await p.evaluate(() => ({ rink: document.querySelectorAll('.sp-card .ar-rink svg').length, court: document.querySelectorAll('.sp-card .ar-court svg').length,
    pitch: document.querySelectorAll('.sp-card .ar-pitch svg').length, diamond: document.querySelectorAll('.sp-card .ar-diamond svg').length,
    count: Array.from(document.querySelectorAll('.sp-card')).map((c) => c.textContent).filter((t) => /\d-\d, \d outs?/.test(t)).length }));
  ok('a live soccer game\'s card has a pitch', cards.pitch >= 1, JSON.stringify(cards));
  ok('a live baseball game\'s card has a diamond and the count', cards.diamond >= 1 && cards.count >= 1, JSON.stringify(cards));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/arena-cards.png' });
  ok('a live hockey game\'s card has a rink', cards.rink >= 1, JSON.stringify(cards));
  ok('a live basketball game\'s card has a court', cards.court >= 1, JSON.stringify(cards));
  // Issue #546: a remote without colour buttons reaches Follow and the leagues from Hold OK on a card.
  await p.evaluate(() => UI.press('hold')); await p.waitForTimeout(500);
  const held = await p.evaluate(() => (UI.menuLabels || []).slice());
  ok('Hold OK on a card: Follow a team and Rows and leagues are there', held.indexOf('Follow a team') >= 0 && held.indexOf('Rows and leagues') >= 0, held);
  await p.evaluate(() => UI.press('back')); await p.waitForTimeout(400);
  await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  const pg = await p.evaluate(() => ({
    banner: !!document.querySelector('#spPage .sp-hero .ar svg'),
    box: !!document.querySelector('#spPage .sp-box .sp-lscore'), leaders: document.querySelectorAll('#spPage .sp-box .sp-lead').length,
    chartInBox: !!document.querySelector('#spPage .sp-box .ar-chart'),
    chart: !!document.querySelector('#spPage .sp-arblk .ar-chart svg'), stand: !!document.querySelector('#spPage .sp-arblk .sp-arstand table.sp-stand'),
    plays: document.querySelectorAll('#spPage .ar-play').length, more: (document.querySelector('#spPage .sp-more') || {}).textContent || ''
  }));
  ok('the page\'s banner draws the court', pg.banner, JSON.stringify(pg));
  ok('box score and leaders keep their panel', pg.box && pg.leaders > 0 && !pg.chartInBox, JSON.stringify(pg));
  ok('the shot chart below, beside the standings', pg.chart && pg.stand, JSON.stringify(pg));
  ok('the last shots in words', pg.plays > 0 && pg.plays <= 4, pg.plays);
  ok('▼ names the shot chart', /shot chart/i.test(pg.more), pg.more);
  // Soccer's and baseball's game page charts: every shot on the pitch; the balls in play and the last at-bat.
  const ch = await p.evaluate(() => {
    const games = SportsHub.rows.reduce((a, r) => a.concat(r.items || r.games || []), []), out = {};
    ['epl', 'mlb'].forEach((lg) => { const g = games.find((x) => x.lg === lg), c = g && Arena.chart(g); out[lg] = c ? { svg: c.querySelectorAll('svg').length, plays: c.querySelectorAll('.ar-play').length } : null; });
    return out;
  });
  ok('the soccer page\'s chart: the pitch and the last shots', ch.epl && ch.epl.svg === 1 && ch.epl.plays === 4, JSON.stringify(ch));
  ok('the baseball page\'s chart: the field, the strike zone and the last balls in play', ch.mlb && ch.mlb.svg === 2 && ch.mlb.plays === 4, JSON.stringify(ch));
  ok('no errors on the page', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failures' : 'all arena soak checks passed');
  process.exit(fails ? 1 : 0);
})();
