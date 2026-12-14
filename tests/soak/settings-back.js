/* Settings links between sections, and Settings > Sports > Each team, in the real app.  OK on a row that lives in
   another section (Sports' Alerts for my teams, in Notifications) opens that section; Back comes back to the page and
   row it was opened from, not the Settings home.  Each team has every switch for one team.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/settings-back.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime(), settings: { myTeams: ['nhl:det', 'nfl:det'], teamsRemind: true } })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async k => { await page.keyboard.press({ ok: 'Enter', back: 'Backspace' }[k]); await page.waitForTimeout(400); };
  const backLabel = () => ev(() => document.querySelector('.nav-back').textContent.replace(/^‹\s*/, ''));
  const focused = () => ev(() => { const r = document.querySelector('.set-row.on, .set-item.on, .row.on'); return r ? r.textContent : document.querySelector('#setHelp') ? document.querySelector('#setHelp').textContent : ''; });
  try {
    await ev(() => { Views.switchTab('settings'); Settings.section('sports'); Settings.showRow('Alerts for my teams'); });
    await page.waitForTimeout(400);
    await key('ok');
    ok('the link opens Notifications, and Back is named after Sports', await backLabel() === 'Sports', await backLabel());
    await key('back');
    ok('Back comes back to Sports', await backLabel() === 'All settings' && await ev(() => document.body.innerText.includes('Each team')));
    ok('on the row it was opened from', /Alerts for my teams/.test(await focused()), await focused());
    await key('back'); await key('back');
    ok('then Back goes on as before (the Settings home)', await ev(() => !!document.querySelector('.set-home, .sh-tile')));
    // A section opened another way starts over: no way back to an old page.
    await ev(() => { Settings.section('sports'); Settings.showRow('Alerts for my teams'); }); await page.waitForTimeout(300);
    await key('ok');
    await ev(() => Settings.section('guide')); await page.waitForTimeout(300);
    ok('a section opened by name forgets the link', await backLabel() === 'All settings', await backLabel());
    // Each team.
    await ev(() => { Settings.section('sports'); Settings.showRow('Each team'); }); await key('ok');
    await ev(() => Settings.showRow('Detroit Red Wings')); await key('ok');
    const rows = await ev(() => document.body.innerText.match(/Score in the corner|Close-game alerts|Final score|Reminders before its games|Hide scores/g) || []);
    ok('a team\'s page has every switch', ['Score in the corner', 'Close-game alerts', 'Final score', 'Reminders before its games', 'Hide scores'].every(x => rows.indexOf(x) >= 0), rows);
    await ev(() => Settings.showRow('Close-game alerts')); await key('ok');
    ok('turning one off keeps that team in its list only', await ev(() => JSON.stringify(Store.settings.sportsCloseOff)) === '["nhl:det"]', await ev(() => Store.settings.sportsCloseOff));
    await key('ok');
    ok('and back on', await ev(() => JSON.stringify(Store.settings.sportsCloseOff)) === '[]');
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e.message); }
  await b.close();
  console.log(fails ? fails + ' failures' : 'all settings back checks passed');
  process.exit(fails ? 1 : 0);
})();
