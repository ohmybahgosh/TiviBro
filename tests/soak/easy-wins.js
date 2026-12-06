/* Three small things TiviMate users ask for: Snooze on a reminder (views.js snooze), Left and Right as a page in the
   channel list (Settings: Left and Right in the channel list), and CH + and CH − changing a Multiview box's channel.
     node tests/soak/easy-wins.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(250); } };
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);

  // 1. Snooze: a reminder for something starting now asks, Snooze puts it back five minutes later.
  const rem = await ev(() => {
    const c = Library.channels(Library.ALL)[0], now = Date.now();
    Store.edits.reminders.push({ k: c.k, s: now - 30000, e: now + 3600e3, t: 'Snooze test' }); Store.saveEdits();
    Views.dueReminder(now);
    return [...document.querySelectorAll('#modal .mi')].map((x) => x.textContent);
  });
  ok('the reminder offers Snooze 5 minutes', rem.some((t) => /Snooze 5 minutes/.test(t)), rem.join(' | '));
  const at = rem.findIndex((t) => /Snooze 5 minutes/.test(t));
  await key('ArrowDown', at); await key('Enter');
  const snz = await ev(() => { const r = Store.edits.reminders.filter((x) => x.t === 'Snooze test')[0]; return r ? { snz: r.snz, alert: Remind.alertAt(r), before: (+Store.settings.remindBefore || 0) * 60000, now: Date.now() } : null; });
  ok('snoozed for five minutes', snz && Math.abs(snz.snz - snz.now - 300000) < 5000, JSON.stringify(snz));
  ok('the TV\'s own alert gets the snoozed time', snz && snz.alert === snz.snz + snz.before, JSON.stringify(snz));
  const again = await ev((t) => { Views.dueReminder(t - 60000); const a = !!document.querySelector('#modal'); Views.dueReminder(t + 1000); return [a && document.querySelector('#modal') ? 'x' : '', document.getElementById('modalTitle') ? document.getElementById('modalTitle').textContent : '']; }, snz.snz);
  ok('it asks again after five minutes, not before', /Snooze test/.test(again[1]), JSON.stringify(again));
  await ev(() => { UI.close(); Store.edits.reminders = Store.edits.reminders.filter((x) => x.t !== 'Snooze test'); Store.saveEdits(); });

  // 2. Left and Right as a page down and up in the channel list.
  await ev(() => { Store.settings.chanLR = 'page'; Store.saveSettings(); Views.switchTab('live'); });
  await page.waitForTimeout(800);
  // All channels (the mock's 60-odd fill several pages), the channel list in focus.
  const gi = await ev(() => { Views.setZone('groups'); return Library.groups(true).findIndex((g) => g.id === Library.ALL); });
  for (let i = 0; i < 80 && (await ev(() => Views.__gsel())) !== gi; i++) await key((await ev(() => Views.__gsel())) < gi ? 'ArrowDown' : 'ArrowUp');
  await key('Enter'); await page.waitForTimeout(500);
  const s0 = await ev(() => Views.__sel());
  await key('ArrowRight');
  const s1 = await ev(() => Views.__sel());
  ok('Right goes a page down', s1 - s0 > 3, s0 + ' -> ' + s1);
  await key('ArrowLeft');
  const s2 = await ev(() => [Views.__sel(), Views.zone]);
  ok('Left goes a page up', s2[0] === s0 && s2[1] === 'channels', JSON.stringify(s2));
  await key('ArrowLeft', 2);
  ok('Left at the top goes to the groups', (await ev(() => Views.zone)) === 'groups');
  await ev(() => { delete Store.settings.chanLR; Store.saveSettings(); });

  // 3. CH + in Multiview: the box's next channel, tuned once the presses stop.
  const mv = await ev(async () => {
    const list = Library.channels(Library.ALL), a = list[0], c = list[1];
    Views.startChannel(a, false, function () { Views.goFull(); });
    await new Promise((r) => setTimeout(r, 2500));
    Multiview.start(a, [c]);
    await new Promise((r) => setTimeout(r, 1500));
    return { open: Multiview.open, boxes: Multiview._boxes() };
  });
  ok('Multiview opens with two channels', mv.open && mv.boxes.filter(Boolean).length === 2, JSON.stringify(mv));
  await ev(() => { Multiview._keys('right'); Multiview._keys('chup'); Multiview._keys('chup'); });
  const mid = await ev(() => Multiview._boxes());
  await page.waitForTimeout(1200);
  const after = await ev(() => Multiview._boxes());
  ok('two quick presses tune once, two channels on, skipping the one on screen', mid[1] === mv.boxes[1] && after[1] && after[1] !== mv.boxes[1] && after[1] !== mv.boxes[0], JSON.stringify([mv.boxes, mid, after]));
  await ev(() => Multiview.close(false));

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all easy-win checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
