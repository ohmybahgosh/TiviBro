/* Recording rules on the TV (app/js/recrules.js): Record every episode from the guide's Hold OK menu, a custom
   recording every day, both shown on the Recordings screen, stopped from there, and the provider's connection limit
   (the mock allows 2 at once) keeping a sweep from scheduling a third.
     node tests/soak/recrules.js      (mock provider on :8077, relay_dev on :47811, npm run serve) */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };

(async () => {
  // A USB drive, stood in for by a folder (service/record.js looks in /tmp/usb/<disk>/<partition>).
  require('fs').mkdirSync('/tmp/usb/sdy/RULETEST', { recursive: true });
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(250); } };
  const until = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 15000 }).catch(() => {});
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await ev(() => Record.drives());
  // Left over from an earlier run: cleared first.
  await ev(async () => {
    await Record.list();
    for (const u of Record.rules) await Record.ruleOp({ op: 'delete', id: u.id, cancel: true });
    for (const r of Record.recs) { if (r.status === 'recording' || r.status === 'scheduled') await Record.stop(r.id); await Record.remove(r.id).catch(() => {}); }
  });

  // A channel whose guide has a show coming up that airs more than once.
  const pick = await ev(async () => {
    for (const c of Library.channels(Library.ALL).slice(0, 40)) {
      let l = null;
      for (let i = 0; i < 20 && !(l && l.length); i++) { l = Epg.request(c); if (!(l && l.length)) await new Promise((r) => setTimeout(r, 300)); }
      const now = Date.now(), fut = (l || []).filter((p) => p.s > now + 600000 && p.t);
      const twice = fut.filter((p) => fut.filter((q) => q.t === p.t).length > 1)[0];
      if (twice) return { k: c.k, t: twice.t, s: twice.s, n: fut.filter((q) => q.t === twice.t).length };
    }
    return null;
  });
  ok('a channel with a show on more than once', !!pick, 'none found');
  if (!pick) { await b.close(); process.exit(1); }

  const labels = await ev((x) => RecRules.menuItems(Library.find(x.k), Epg.request(Library.find(x.k)).filter((p) => p.s === x.s)[0]).map((i) => i.label), pick);
  ok('the guide\'s Hold OK menu offers Record every episode and Custom recording', labels.join('|') === 'Record every episode…|Custom recording…', labels.join('|'));

  // Record every episode: this channel, every showing, keep the last 3.
  await ev((x) => RecRules.menuItems(Library.find(x.k), Epg.request(Library.find(x.k)).filter((p) => p.s === x.s)[0])[0].action(), pick);
  await page.waitForTimeout(400);
  await key('ArrowDown', 2); await key('ArrowRight');                 // Episodes: every showing
  await key('ArrowDown'); await key('ArrowRight', 3);                 // Keep: the last 3
  const keepSay = await ev(() => document.querySelector('.modal .mi.focus small').textContent);
  ok('Left and Right change a value in place', /the last 3/.test(keepSay), keepSay);
  await key('ArrowDown'); await key('Enter');
  await until(() => Record.rules.length === 1 && Record.recs.some((r) => r.rule === Record.rules[0].id));
  let st = await ev((x) => ({ rules: Record.rules, recs: Record.recs.filter((r) => r.status === 'scheduled').map((r) => ({ t: r.title, rule: r.rule, key: r.key })) }), pick);
  const sr = st.rules[0] || {};
  ok('a series rule is kept by the helper', sr.kind === 'series' && sr.title === pick.t && sr.keep === 3 && sr.newOnly === false && !sr.any, JSON.stringify(sr));
  const mine = st.recs.filter((r) => r.rule === sr.id);
  ok('and each showing of it is scheduled, on its channel', mine.length >= 1 && mine.every((r) => r.t === pick.t && r.key === pick.k), JSON.stringify(st.recs));
  const again = await ev(() => RecRules.sweep());
  ok('a second sweep adds nothing', again === 0, again);
  const label2 = await ev((x) => RecRules.menuItems(Library.find(x.k), Epg.request(Library.find(x.k)).filter((p) => p.s === x.s)[0])[0].label, pick);
  ok('the guide then offers the rule there is', label2 === 'Series recording…', label2);

  // Custom recording on another channel: every day, 10 minutes later than offered, 55 minutes.
  const k2 = await ev((k) => Library.channels(Library.ALL).filter((c) => c.k !== k)[3].k, pick.k);
  await ev((k) => RecRules.timeForm(Library.find(k)), k2);
  await page.waitForTimeout(400);
  await key('ArrowDown'); await key('ArrowRight');                    // Repeat: every day
  const rows = await ev(() => [].slice.call(document.querySelectorAll('.modal .mi span')).map((x) => x.textContent));
  ok('every day: no Date row, and Keep appears', rows.indexOf('Date') < 0 && rows.indexOf('Keep') > 0, rows.join('|'));
  await key('ArrowDown'); await key('ArrowRight', 2);                 // Starts at: +10 minutes
  await key('ArrowDown'); await key('ArrowLeft');                     // Length: 55 minutes
  await key('ArrowDown', 3); await key('Enter');                      // Name, Keep, Record
  await until(() => Record.rules.length === 2);
  await until(() => Record.recs.filter((r) => r.rule === Record.rules[1].id).length >= 6, null, 20000);
  st = await ev(() => { const u = Record.rules.filter((x) => x.kind === 'time')[0]; return { u, n: Record.recs.filter((r) => r.rule === (u && u.id)).length, d: Record.recs.filter((r) => r.rule === (u && u.id)).map((r) => r.end - r.start) }; });
  ok('a custom recording every day is a time rule', st.u && st.u.days.length === 7 && st.u.dur === 55 * 60000 && st.u.key === k2, JSON.stringify(st.u));
  ok('scheduled for each day of the week ahead, 55 minutes each', st.n >= 7 && st.n <= 8 && st.d.every((x) => x === 55 * 60000), JSON.stringify(st));

  // The Recordings screen: both rules in their own section.
  await ev(() => Views.switchTab('recordings'));
  await until(() => document.querySelectorAll('#rcList .rc-row.rule').length + document.querySelectorAll('#rcList .rc-headrow').length > 0);
  // Down to the rules (past the scheduled ones).
  for (let i = 0; i < 40; i++) { if (await ev(() => !!document.querySelector('#rcList .rc-row.rule.focus'))) break; await key('ArrowDown'); }
  const side = await ev(() => document.getElementById('rcSide').textContent);
  ok('the Recordings screen lists the rules, with what each has scheduled', /scheduled/.test(side) && /Records/.test(side), side.slice(0, 200));
  const grouped = await ev(() => Recordings.items.filter((x) => x.later).map((x) => x.list.length));
  ok('a rule\'s week of scheduled recordings is one row', grouped.length === 1 && grouped[0] >= 7, JSON.stringify(grouped));
  await page.screenshot({ path: '/tmp/recrules-screen.png' });
  // OK on a rule: Change or Stop; Stop asks first (Cancel focused), then its scheduled recordings go.
  const which = await ev(() => Recordings.items.filter((x) => x.rule)[0] && document.querySelector('#rcList .rc-row.rule.focus b').textContent);
  await key('Enter');
  const opts = await ev(() => [].slice.call(document.querySelectorAll('.modal .mi span')).map((x) => x.textContent));
  ok('OK on a rule offers Change and Stop', opts.join('|') === 'Change…|Stop the rule', opts.join('|'));
  await key('ArrowDown'); await key('Enter'); await key('ArrowUp'); await key('Enter');
  await until(() => Record.rules.length === 1);
  st = await ev(() => ({ rules: Record.rules.map((u) => u.title), left: Record.recs.filter((r) => r.rule && !Record.rules.some((u) => u.id === r.rule)).length }));
  ok('a rule stopped from the screen goes, with what it had scheduled', st.rules.length === 1 && st.rules[0] !== which && st.left === 0, JSON.stringify(st) + ' ' + which);

  // The connection limit (2 at once): a series on another channel at the same times as the remaining rule's
  // recordings would make 3, so the sweep leaves those out.
  st = await ev(async () => {
    const u = Record.rules[0], keep = Record.recs.filter((r) => r.rule === u.id && r.status === 'scheduled')[0];
    // A second recording overlapping it, by hand: now two at once.
    const other = Library.channels(Library.ALL).filter((c) => c.k !== keep.key)[7];
    await Record.scheduleRaw(other, { start: keep.start, end: keep.end, title: 'By hand' });
    await Record.list();
    const third = Library.channels(Library.ALL).filter((c) => c.k !== keep.key && c.k !== other.k)[9];
    await Record.ruleOp({ op: 'save', rule: { kind: 'time', key: third.k, channel: Library.name(third), title: 'Third', start: keep.start, dur: keep.end - keep.start, days: [] } });
    await RecRules.sweep();
    const id = Record.rules.filter((x) => x.title === 'Third')[0].id;
    return { skipped: RecRules.skippedOf(id), made: Record.recs.filter((r) => r.rule === id).length, max: Record.limitOf(other) };
  });
  ok('the provider allows 2 at once', st.max === 2, JSON.stringify(st));
  ok('a sweep never schedules a third at once, and says so', st.skipped === 1 && st.made === 0, JSON.stringify(st));
  // By hand, past the limit: asked first.
  const asked = await ev(async () => {
    const r = Record.recs.filter((x) => x.title === 'By hand')[0], c = Library.channels(Library.ALL)[11];
    let went = false; Record.guard(c, r.start, r.end, () => { went = true; });
    await new Promise((res) => setTimeout(res, 300));
    return { went, title: document.getElementById('modal').classList.contains('hidden') ? '' : document.getElementById('modalTitle').textContent };
  });
  ok('recording by hand past the limit asks first', !asked.went && /allows 2 at once/.test(asked.title), JSON.stringify(asked));
  await key('Escape');

  // Any channel: a show found through the whole guide, scheduled on a channel that shows it.
  st = await ev(async () => {
    for (const u of Record.rules.slice()) await Record.ruleOp({ op: 'delete', id: u.id, cancel: true });
    const now = Date.now(), hit = Epg.search((t) => !!t, 400).filter((r) => r.p.s > now + 3600e3)[0];
    if (!hit) return { none: true };
    const home = Library.channels(Library.ALL)[0];
    await Record.ruleOp({ op: 'save', rule: { kind: 'series', title: hit.p.t, key: home.k, channel: Library.name(home), any: true } });
    const made = await RecRules.sweep(), id = Record.rules[0].id;
    const recs = Record.recs.filter((r) => r.rule === id);
    return { t: hit.p.t, made, skipped: RecRules.skippedOf(id), titles: recs.every((r) => r.title === hit.p.t), keys: recs.map((r) => r.key) };
  });
  ok('any channel: found through the whole guide', !st.none && st.made + st.skipped >= 1 && st.titles, JSON.stringify(st));

  // Put back: no rules, no recordings.
  await ev(async () => {
    for (const u of Record.rules.slice()) await Record.ruleOp({ op: 'delete', id: u.id, cancel: true });
    for (const r of Record.recs.slice()) { if (r.status === 'recording' || r.status === 'scheduled') await Record.stop(r.id); await Record.remove(r.id).catch(() => {}); }
  });
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all recording rule tests passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
