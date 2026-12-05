/* Recording rules: the helper keeps them (service/record.js /record/rule) and applies "keep the last N"; the app
   works out what each one records (app/js/recrules.js: a time on chosen days, and a series from the guide). */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tivibro-recrules-'));
const drive = path.join(tmp, 'usb');
fs.mkdirSync(path.join(drive, 'TiviBro Recordings', 'Show'), { recursive: true });
process.env.TIVIBRO_DRIVES = JSON.stringify([{ dir: drive, name: 'USB' }]);
process.env.TIVIBRO_REC_LIST = path.join(tmp, 'recordings.json');
process.env.TIVIBRO_REC_TICK_MS = '60000';
process.env.TIVIBRO_KV_DIR = path.join(tmp, 'kv');
// Three finished recordings of one rule, a day apart, each with its file on the drive.
const H = 3600e3, day = 864e5, t0 = Date.now() - 10 * day;
const recs = [0, 1, 2].map((i) => {
  const f = path.join(drive, 'TiviBro Recordings', 'Show', 'ep' + i + '.ts');
  fs.writeFileSync(f, 'x');
  return { id: 'r' + i, title: 'Show', channel: 'One', key: 'k1', start: t0 + i * day, end: t0 + i * day + H, status: 'done', bytes: 1, parts: [f], rule: 'u1', epk: 'e:s1e' + i };
});
fs.writeFileSync(process.env.TIVIBRO_REC_LIST, JSON.stringify({ recs, rules: [{ id: 'u1', kind: 'series', title: 'Show', key: 'k1', keep: 2 }] }));
const R = require('../../service/record');
const RR = require('../../app/js/recrules.js');
let fail = 0;
const ok = (name, cond, info) => { if (cond) console.log('PASS ' + name); else { fail++; console.log('FAIL ' + name + (info !== undefined ? '  ' + info : '')); } };
function call(method, url, body) {
  return new Promise((resolve) => {
    const req = { method, url, headers: {}, on(ev, f) { if (ev === 'data' && body) f(JSON.stringify(body)); if (ev === 'end') f(); } };
    let code = 0; const chunks = [];
    const res = { writeHead(c) { code = c; }, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); return true; }, end(c) { if (c) chunks.push(Buffer.from(c)); let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString()); } catch (e) {} resolve({ code, j }); }, on() {}, once() {}, emit() {}, removeListener() {} };
    R.handle(req, res, {}, () => {});
  });
}

(async () => {
  // ---------- the helper ----------
  let l = await call('GET', '/record/list');
  ok('the list carries the rules', l.j.rules && l.j.rules.length === 1 && l.j.rules[0].id === 'u1');
  R._keepOnly(l.j.recs[2]);
  l = await call('GET', '/record/list');
  ok('keep the last 2: the oldest recording goes, with its file', l.j.recs.length === 2 && !l.j.recs.some((r) => r.id === 'r0') && !fs.existsSync(recs[0].parts[0]), l.j.recs.map((r) => r.id).join());
  ok('the two newest stay', fs.existsSync(recs[1].parts[0]) && fs.existsSync(recs[2].parts[0]));
  let s = await call('POST', '/record/rule', { op: 'save', rule: { kind: 'time', key: 'k2', channel: 'Two', title: 'News', start: Date.now() + H, dur: 30 * 60000, days: [1, 1, 3, 9] } });
  const tr = s.j.rules.filter((r) => r.kind === 'time')[0];
  ok('a time rule is saved, with an id and its days cleaned', s.code === 200 && tr && /^u/.test(tr.id) && tr.days.join() === '1,3', JSON.stringify(s.j));
  ok('a rule without a title or time is refused', (await call('POST', '/record/rule', { op: 'save', rule: { kind: 'series' } })).code === 400 && (await call('POST', '/record/rule', { op: 'save', rule: { kind: 'time', key: 'k' } })).code === 400);
  const a = await call('POST', '/record/schedule', { url: 'http://127.0.0.1:9/ts', title: 'News', start: Date.now() + H, end: Date.now() + 2 * H, rule: tr.id, epk: 't:1' });
  ok('a recording carries its rule and episode', a.j.rule === tr.id && a.j.epk === 't:1', JSON.stringify(a.j));
  s = await call('POST', '/record/rule', { op: 'save', rule: Object.assign({}, tr, { dur: 60 * 60000 }), reset: true });
  l = await call('GET', '/record/list');
  ok('a rule changed: what it had scheduled goes (the app schedules again)', !l.j.recs.some((r) => r.rule === tr.id) && s.j.rules.filter((r) => r.id === tr.id)[0].dur === 3600000);
  await call('POST', '/record/schedule', { url: 'http://127.0.0.1:9/ts', title: 'News', start: Date.now() + H, end: Date.now() + 2 * H, rule: tr.id, epk: 't:2' });
  s = await call('POST', '/record/rule', { op: 'delete', id: tr.id, cancel: true });
  l = await call('GET', '/record/list');
  ok('a rule stopped: gone, with its recordings still to come; what it recorded stays', s.j.rules.length === 1 && !l.j.recs.some((r) => r.rule === tr.id) && l.j.recs.filter((r) => r.rule === 'u1').length === 2);

  // ---------- the app: what a rule records ----------
  const at = (y, m, d, h, mi) => new Date(y, m, d, h, mi).getTime();
  const now = at(2026, 11, 7, 12, 0);                       // a Monday, noon
  const daily = { start: at(2026, 11, 7, 20, 0), dur: H, days: [1, 2, 3, 4, 5] };
  let o = RR._occurrences(daily, now, 8 * day);
  ok('weekdays at 20:00: Monday to Friday this week, then Monday', o.length === 6 && new Date(o[0].s).getDay() === 1 && new Date(o[0].s).getHours() === 20 && new Date(o[5].s).getDate() === 14, o.map((x) => new Date(x.s).toString().slice(0, 21)).join(' | '));
  o = RR._occurrences({ start: at(2026, 11, 6, 23, 30), dur: 2 * H, days: [0] }, at(2026, 11, 7, 0, 30), day);
  ok('one that started last night and is still on counts', o.length === 1 && o[0].s === at(2026, 11, 6, 23, 30));
  o = RR._occurrences({ start: at(2026, 11, 9, 20, 0), dur: H, days: [1, 3] }, now, 8 * day);
  ok('nothing before the day it was set for', o.length === 2 && new Date(o[0].s).getDate() === 9 && new Date(o[1].s).getDate() === 14, o.map((x) => new Date(x.s).getDate()).join());
  ok('once: its one time, until it has ended', RR._occurrences({ start: now + H, dur: H, days: [] }, now, 7 * day).length === 1 && RR._occurrences({ start: now - 2 * H, dur: H, days: [] }, now, 7 * day).length === 0);

  const c1 = { k: 'c1' }, c2 = { k: 'c2' };
  const P = (t, s, extra) => Object.assign({ t, s, e: s + H }, extra || {});
  const hits = [
    { c: c1, p: P('Show', now + H, { ep: 'S1 E4' }) },
    { c: c2, p: P('Show', now + H, { ep: 'S1 E4' }) },                 // the same showing on another channel
    { c: c1, p: P('Show', now + day, { ep: 'S1 E5' }) },
    { c: c1, p: P('Show', now + 2 * day, { ep: 'S1 E3' }) },           // recorded before
    { c: c1, p: P('show ', now + 3 * day, { ep: 'S1 E6' }) },
    { c: c1, p: P('Show Extra', now + 4 * day) },
    { c: c1, p: P('Show', now - 2 * H, { ep: 'S1 E2' }) },             // over
    { c: c1, p: P('Show', now + 9 * day, { ep: 'S1 E9' }) },           // too far ahead
  ];
  const done = [{ rule: 'x', key: 'c1', start: now - 5 * day, status: 'done', epk: 'e:s1e3' }];
  let got = RR._pickSeries({ id: 'x', title: 'Show', newOnly: true }, hits, done, now, 7 * day);
  ok('series, new only: each episode once, the title matched whole, not one recorded before', got.map((h) => h.p.ep).join() === 'S1 E4,S1 E5,S1 E6', got.map((h) => h.p.ep).join());
  got = RR._pickSeries({ id: 'x', title: 'Show', newOnly: false }, hits, done, now, 7 * day);
  ok('series, every showing: one recorded before is recorded again', got.map((h) => h.p.ep).join() === 'S1 E4,S1 E5,S1 E3,S1 E6', got.map((h) => h.p.ep).join());
  const marked = [{ c: c1, p: P('Show', now + H, { n: 1 }) }, { c: c1, p: P('Show', now + day) }];
  ok('new only, with the guide marking new episodes: only those', RR._pickSeries({ id: 'x', title: 'Show', newOnly: true }, marked, [], now, 7 * day).length === 1);
  const sched = [{ rule: 'x', key: 'c1', start: now + H - 120000, status: 'scheduled', epk: 'e:s1e4' }];
  got = RR._pickSeries({ id: 'x', title: 'Show', newOnly: false }, hits.slice(0, 3), sched, now, 7 * day);
  ok('already scheduled for the rule: not again', got.map((h) => h.p.ep).join() === 'S1 E5', got.map((h) => h.p.ep).join());
  const byHand = [{ key: 'c1', start: now + H - 120000, end: now + 2 * H + 300000, status: 'scheduled' }];
  ok('a recording made by hand covers it: not again', RR._pickSeries({ id: 'x', title: 'Show' }, hits.slice(0, 1), byHand, now, 7 * day).length === 0);
  ok('an episode told apart by its description when there is no number', RR._epKey({ d: 'The crew goes to the moon and back again.' }) === 'd:the crew goes to the moon and back again.' && RR._epKey({ d: 'short' }) === '');

  R._reset();
  console.log(fail ? fail + ' FAILED' : 'all recording rule checks passed');
  process.exit(fail ? 1 : 0);
})();
