/* The field (field.js) where it shows: the info panel, the guide's details and the Sports cards, from a real ESPN NFL
   board (tests/fixtures/espn-nfl-live.json, Dec 13 2026).  Cards without a field keep their usual layout (a card's
   if/else was once split, so every card drew the event name and venue over its teams).
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/sports-field.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const board = require('../fixtures/espn-nfl-live.json');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(R.init({ time: Date.now() })[0]);
  await p.goto(APP); await p.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  const ev = (f, a) => p.evaluate(f, a), w = (ms) => p.waitForTimeout(ms);
  // The board's games, a basketball game beside them (no field), and the guide and panel pointed at the first live one.
  const n = await ev((bd) => {
    const nfl = Sports.league('nfl'), gs = bd.events.map((e) => Sports._game(nfl, e));
    const other = Object.assign({}, gs[0], { id: 'nba1', lg: 'nba', sit: null, name: 'Boston Celtics at Brooklyn Nets', venue: 'Barclays Center' });
    window._games = gs.concat([other]);
    const live = gs.filter((g) => Field.has(g))[0];
    Field.gameFor = () => live; Teams.espnOf = () => live;
    Sports.rows = () => [{ id: 'live', name: 'Live now', items: window._games }];
    const o = Epg.nowNext;
    Epg.nowNext = (c) => { const nn = o(c) || {}; return { now: { t: 'NFL Football', s: Date.now() - 3600e3, e: Date.now() + 3600e3 }, next: nn.next || { t: 'NFL Postgame', s: Date.now() + 3600e3, e: Date.now() + 5400e3 } }; };
    return gs.filter((g) => Field.has(g)).length;
  }, board);
  ok('the board has games with a situation', n >= 2, n);
  await ev(() => { const c = Library.channels(Library.ALL)[0]; Views.startChannel(c, false, () => Views.goFull()); }); await w(2500);
  // ESPN runs ahead of the stream: with only answers fresher than that kept, the channel you watch shows no field.
  ok('no field from an answer fresher than the stream', await ev(() => document.getElementById('osdGame').classList.contains('hidden')));
  await ev(() => { Sports._keepSeen(window._games, Date.now() - 90000); Views.goFull(); }); await p.keyboard.press('ArrowUp'); await w(600);
  ok('the info panel shows the field', await ev(() => !document.getElementById('osdGame').classList.contains('hidden') && !!document.querySelector('#osdGame .fd-ball')));
  await ev(() => { Store.settings.osdField = false; Views.goFull(); }); await w(300);
  await p.keyboard.press('ArrowUp'); await w(600);
  ok('...and not when Settings turns it off', await ev(() => document.getElementById('osdGame').classList.contains('hidden')));
  await ev(() => { Store.settings.osdField = true; }); await p.keyboard.press('Escape'); await w(500);
  await ev(() => { if (Views.exitFull) Views.exitFull(); Views.switchTab('guide'); }); await w(2500);
  await p.keyboard.press('ArrowRight'); await w(800);
  ok('the guide\'s details show the field', await ev(() => !!document.querySelector('.guide-detail.has-field .gd-field .fd')));
  await ev(() => Views.switchTab('sports')); await w(2500);
  const cards = await ev(() => [].map.call(document.querySelectorAll('.sp-card'), (c) => ({ field: !!c.querySelector('.fd'), event: !!c.querySelector('.sp-event'), teams: c.querySelectorAll('.sp-team').length })));
  ok('a field on each live game ESPN places', cards.filter((c) => c.field).length === n, JSON.stringify(cards));
  ok('a card with two teams never draws the event name', cards.every((c) => c.teams !== 2 || !c.event), JSON.stringify(cards));
  // OK on a live game with a field: its page has the field in the banner, under the score.
  await p.keyboard.press('Enter'); await w(2500);                     // the first card has a field (the board's first live game)
  ok('the game page shows the field in its banner', await ev(() => !!document.querySelector('#spPage .sp-hero.has-field .sp-mid .fd-ball')));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all field checks passed');
  process.exit(fails ? 1 : 0);
})();
