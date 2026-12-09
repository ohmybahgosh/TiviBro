/* The first screen on a TV with no playlist (app/js/welcome.js): its ways in (the demo playlist has a test of its own: demo-playlist.js), Back between them, the phone
   app told the TV needs setting up (and told again once it has a playlist), and pairing from it, with a backup
   restored from the "phone" (the reference client) starting TiviBro with it.
     node tests/soak/welcome.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const C = require('../../scripts/companion/tb-phone.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const RELAY = 'http://127.0.0.1:47811';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
const ctl = (u, body) => fetch(RELAY + u, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A backup with one playlist on the mock provider, as Backup.create() makes it (the TV fills in the rest).
const BACKUP = { app: 'TiviBro', kind: 'backup', version: 'test', settings: { playlists: [{ id: 'pw1', name: 'Mock', type: 'xtream', server: 'http://127.0.0.1:8077', user: 'demo', pass: 'demo' }], active: 'pw1' } };

(async () => {
  let s = await ctl('/companion/status');
  for (const p of s.phones) await ctl('/companion/forget', { id: p.id });
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => { if (!sessionStorage.getItem('fresh')) { localStorage.clear(); sessionStorage.setItem('fresh', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); });
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(400); };
  // A copy of an earlier test's settings or playlist is offered back first (recover.js): declined.
  await require('./_welcome.js').decline(page);
  await page.waitForFunction(() => document.querySelector('#viewSetup .welcome-opt'), null, { timeout: 30000 });

  const opts = await ev(() => [].slice.call(document.querySelectorAll('.welcome-t')).map((x) => x.textContent));
  ok('the first screen offers the phone, the demo playlist, a backup file and starting fresh', opts.join('|') === 'Set up with my phone|Try the demo playlist|Restore a backup file|Start fresh', opts.join('|'));
  ok('the phone option has the focus', await ev(() => /Set up with my phone/.test(document.querySelector('.welcome-opt.focus').textContent)));
  await wait(1500);
  s = await ctl('/companion/status');
  await ctl('/companion/set', { on: true });
  await wait(500);
  const T = { host: '127.0.0.1', port: (await ctl('/companion/status')).port };
  ok('phones are told the TV still needs setting up', (await C.hello(T)).setup === true);

  // Restore a backup file: the web editor's code; Back comes back here.
  await key('ArrowDown'); await key('ArrowDown'); await key('Enter');     // past the demo playlist (second)
  await page.waitForFunction(() => document.querySelector('#viewSetup .remote-box'), null, { timeout: 20000 }).catch(() => {});
  ok('Restore a backup file shows the web editor\'s code', await ev(() => !!document.querySelector('#viewSetup .remote-box .join-qr')));
  await key('Escape');
  ok('Back returns to the first screen', await ev(() => !!document.querySelector('#viewSetup .welcome-list')));
  // Start fresh: the form; Back returns here too.
  await ev(() => { [].slice.call(document.querySelectorAll('.welcome-opt')).filter((o) => /Start fresh/.test(o.textContent))[0].click(); });
  await page.waitForTimeout(500);
  ok('Start fresh opens the set-up form', await ev(() => !!document.querySelector('#viewSetup input')));
  await key('Escape');
  ok('Back on the form returns to the first screen', await ev(() => !!document.querySelector('#viewSetup .welcome-list')));

  // Set up with my phone: pairing opens (the connection switched on), the "phone" pairs and restores a backup.
  await ev(() => { document.querySelector('.welcome-opt').click(); });
  await page.waitForFunction(() => document.querySelector('.pair-code') && /-/.test(document.querySelector('.pair-code').textContent), null, { timeout: 20000 });
  const code = await ev(() => document.querySelector('.pair-code').textContent);
  const cred = await C.pair(T, code, { name: 'Welcome test' });
  ok('pairing from the first screen says the TV needs setting up', cred.tv.setup === true, JSON.stringify(cred.tv));
  await page.waitForFunction(() => /Finish on your phone/.test((document.querySelector('.pair-stat') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ok('the TV says to finish on the phone', /Finish on your phone/.test(await ev(() => document.querySelector('.pair-stat').textContent)));
  const r = await C.ask(cred, 'restore', { backup: BACKUP }, { seal: true }).catch((e) => ({ error: e.message }));
  ok('a backup from the phone is restored', r && r.data && r.data.playlists === 1, JSON.stringify(r).slice(0, 200));
  await page.waitForFunction(() => window.Library && Library.count() > 0 && document.getElementById('viewSetup').classList.contains('hidden'), null, { timeout: 60000 }).catch(() => {});
  ok('TiviBro starts with it', await ev(() => window.Library && Library.count() > 0));
  await wait(1500);
  ok('and phones are told it is set up', (await C.hello(T)).setup === false);
  await C.call(cred, 'POST', '/v1/forget', {}).catch(() => {});
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all first screen tests passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
