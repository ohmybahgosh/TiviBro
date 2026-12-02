/* The phone Remote's quick buttons (ask "quick": views.js quickPhone and quickAct), with TiviBro in a browser and
   the reference client as the phone: nothing playing, the buttons for a live channel with their values, a change
   from a sheet (dialogue boost, sleep timer), a tap that acts at once (favorite), the tiles' Guide, and the answer
   in the phone's language.
     node tests/soak/phone-quick.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const C = require('../../scripts/companion/tb-phone.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const RELAY = 'http://127.0.0.1:47811';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
const ctl = (u, body) => fetch(RELAY + u, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

(async () => {
  let s = await ctl('/companion/status');
  for (const p of s.phones) await ctl('/companion/forget', { id: p.id });
  await ctl('/companion/set', { on: true });
  s = await ctl('/companion/pair', { open: true });
  const cred = await C.pair({ host: '127.0.0.1', port: s.port }, s.pairing.code, { name: 'Quick test' });
  const ask = (a, o) => C.ask(cred, 'quick', a || {}, o).then((r) => r.data);

  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);

  // Nothing playing: no buttons, and the tiles still answer.
  await ev(() => Views.stopAll && Views.stopAll());
  const none = await ask();
  ok('nothing playing: no buttons', none.none === true && Array.isArray(none.items) && !none.items.length, JSON.stringify(none));

  // A live channel fullscreen: the buttons that apply, each with a value.
  await ev(() => { const c = Library.channels(Library.ALL)[0]; Views.startChannel(c, false, Views.goFull); });
  await page.waitForFunction(() => Views.playing && Views.full, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const q = await ask();
  const ids = (q.items || []).map((x) => x.id);
  ok('a live channel: dialogue boost, sync, rewind, sleep and favorite are there', ['dialog', 'sync', 'pause', 'sleep', 'fav'].every((i) => ids.includes(i)), ids.join(','));
  ok('each button has a name and its value', q.items.every((x) => x.label && typeof x.v === 'string' && typeof x.on === 'boolean'), JSON.stringify(q.items[0]));
  ok('audio track only with more than one track', !ids.includes('audio') || await ev(() => Player.audioTracks().length > 1));

  // Dialogue boost from its sheet: the level changes on the TV, and the sheet says so.
  const d = await ask({ id: 'dialog', set: { level: 'high' }, detail: 'dialog' });
  ok('dialogue boost set to High from the phone', d.detail && d.detail.level === 'high' && await ev(() => Dialog.level() === 'high'), JSON.stringify(d.detail));
  ok('…and its button is lit with the new value', d.items.find((x) => x.id === 'dialog').on === true);
  await ask({ id: 'dialog', set: { level: 'off' } });

  // The sleep timer: on for 30 minutes, then off.
  const sl = await ask({ id: 'sleep', set: { min: 30 }, detail: 'sleep' });
  ok('sleep timer on from the phone', sl.detail && sl.detail.at > Date.now() + 29 * 60000 && sl.items.find((x) => x.id === 'sleep').on, JSON.stringify(sl.detail));
  const sl0 = await ask({ id: 'sleep', set: { min: 0 } });
  ok('…and off again', !sl0.items.find((x) => x.id === 'sleep').on);

  // Favorite: a tap acts at once, and a second tap puts it back.
  const was = await ev(() => Library.isFav(Views.playing.k));
  const f1 = await ask({ id: 'fav', run: true });
  ok('favorite toggled by a tap', f1.items.find((x) => x.id === 'fav').on === !was);
  await ask({ id: 'fav', run: true });
  ok('…and back', await ev(() => Library.isFav(Views.playing.k)) === was);

  // A button TiviBro doesn't know is refused.
  const bad = await ask({ id: 'nonsense', run: true }).then(() => 'answered', (e) => e.message);
  ok('an unknown button is refused', /Unknown quick button/.test(bad), bad);

  // In the phone's language.
  const es = await ask({}, { lang: 'es' });
  const dl = es.items.find((x) => x.id === 'dialog');
  ok('the names come in the phone\'s language', dl && dl.label !== 'Dialogue boost', dl && dl.label);

  // The Guide tile opens the guide on the TV.
  await ask({ go: 'guide' });
  await page.waitForTimeout(800);
  ok('the Guide tile opens the guide on the TV', await ev(() => Views.tab === 'guide'));

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  await C.call(cred, 'POST', '/v1/forget', {});
  console.log(fails ? fails + ' failures' : 'all quick button tests passed');
  process.exit(fails ? 1 : 0);
})();
