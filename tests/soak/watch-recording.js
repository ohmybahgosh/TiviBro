/* Watching while recording (views.js viaRecording, connsFull): a channel that's recording plays from its recording's
   own connection to the provider, and with every connection the provider allows recording (the mock allows 2), a
   third channel isn't started behind the recordings' backs: you're asked first.
     node tests/soak/watch-recording.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };

(async () => {
  // A USB drive, stood in for by a folder (service/record.js looks in /tmp/usb/<disk>/<partition>).
  require('fs').mkdirSync('/tmp/usb/sdy/WATCHREC', { recursive: true });
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const until = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 15000 }).then(() => true, () => false);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await ev(async () => {
    await Record.drives(); await Record.list();
    for (const r of Record.recs) { if (r.status === 'recording' || r.status === 'scheduled') await Record.stop(r.id); await Record.remove(r.id).catch(() => {}); }
  });
  const keys = await ev(() => Library.channels(Library.ALL).slice(0, 3).map((c) => c.k));

  // 1. One recording: tuning its channel joins the recording's connection.
  await ev(async (k) => { await Record.now(Library.find(k[0]), null, true); await Record.list(); }, keys);
  ok('the recording runs', await until((k) => !!Record.recordingOn(Library.find(k[0])), keys));
  await ev((k) => { Views.switchTab('live'); Views.startChannel(Library.find(k[0]), false, function () { Views.goFull(); }); }, keys);
  const joined = await until((k) => !!Player.tshift && Player.current && Player.current.k === k[0] && Log.lines().some((l) => /from its recording's connection/.test(l)), keys, 20000);
  ok('the channel being recorded plays from the recording\'s connection (the drive\'s copy)', joined, await ev(() => Log.lines().filter((l) => /player/.test(l)).slice(-3).join(' / ')));
  ok('the picture plays', await until(() => { const v = document.getElementById('video'); return v && v.currentTime > 0.5; }, null, 25000));

  // 2. A second recording: the mock's two connections are both recording, so a third channel asks first.
  await ev(async (k) => { await Record.now(Library.find(k[1]), null, true); await Record.list(); }, keys);
  await ev((k) => { Views.startChannel(Library.find(k[2]), false); }, keys);
  await page.waitForTimeout(600);
  const menu = await ev(() => [document.getElementById('modalTitle') && document.getElementById('modalTitle').textContent, [...document.querySelectorAll('#modal .mi')].map((x) => x.textContent)]);
  ok('a third channel asks first', /recordings use them/.test(menu[0] || ''), JSON.stringify(menu));
  ok('it offers each recorded channel, stopping one, and trying anyway', menu[1].filter((t) => /^Watch /.test(t)).length === 2 && menu[1].filter((t) => /^Stop recording /.test(t)).length === 2 && menu[1].some((t) => /Try anyway/.test(t)), JSON.stringify(menu[1]));
  ok('nothing was started meanwhile', await ev((k) => !Player.current || Player.current.k !== k[2], keys));
  // A preview while moving through the lists doesn't open a menu.
  await ev((k) => { UI.close(); Views.startChannel(Library.find(k[2]), true); }, keys);
  await page.waitForTimeout(500);
  ok('a preview only says so', await ev(() => !document.querySelector('#modal:not(.hidden)')));
  // Stop recording one: the channel plays.
  await ev((k) => { Views.startChannel(Library.find(k[2]), false); }, keys);
  await page.waitForTimeout(500);
  const at = await ev(() => [...document.querySelectorAll('#modal .mi')].findIndex((x) => /^Stop recording /.test(x.textContent)));
  for (let i = 0; i < at; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150); }
  await page.keyboard.press('Enter');
  ok('stopping a recording plays the channel', await until((k) => Player.current && Player.current.k === k[2] && !Player.tshift, keys, 15000));
  ok('one recording left', await ev(async () => (await Record.list()).filter((r) => r.status === 'recording').length === 1));

  await ev(async () => { for (const r of await Record.list()) { if (r.status === 'recording') await Record.stop(r.id); await Record.remove(r.id).catch(() => {}); } Player.stop(); });
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all watch-while-recording checks passed');
  process.exit(fails ? 1 : 0);
})();
