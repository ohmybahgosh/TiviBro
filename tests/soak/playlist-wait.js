/* A playlist whose server refuses the connection, with no channel list kept on the TV (issue #413: an M3U served
   from a computer at home that wasn't up yet): TiviBro waits and tries again, saying so, instead of going straight to
   the playlist's form; Back goes to the form.
     npm run serve &   node tests/soak/playlist-wait.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // Port 9 on this machine: nothing listens, so the connection is refused at once.
  await p.addInitScript(R.init({ time: Date.now(), settings: { playlists: [{ id: 'p1', name: 'Home server', type: 'm3u', m3u: 'http://127.0.0.1:9/list.m3u' }], active: 'p1' } })[0]);
  await p.goto(APP); await p.waitForTimeout(9000);
  const text = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  ok('a server that refuses: TiviBro waits for it and says so', /Waiting for the server of Home server/.test(text) && /tries again every 30 seconds/.test(text), text.slice(0, 300));
  ok('...and logs that it will try again', await p.evaluate(() => Log.lines().some((l) => /isn't answering; trying again in 30 s \(1 of 4\)/.test(l))));
  await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
  ok('Back goes to the playlist\'s form', /Edit playlist/.test(await p.evaluate(() => document.body.innerText)));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all playlist wait checks passed');
  process.exit(fails ? 1 : 0);
})();
