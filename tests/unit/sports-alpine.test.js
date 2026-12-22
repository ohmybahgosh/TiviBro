/* Alpine skiing's FIS boundary and shared Sports projection, with no external requests. */
'use strict';
process.env.TZ = 'UTC';
const assert = require('assert'), { EventEmitter, once } = require('events'), https = require('https'), zlib = require('zlib');
const { create } = require('../../service/alpine');
const RACE = 'A_raceal.csv', EVENT = 'A_event.csv';
const raceHeader = 'Raceid\tRacedate\tWebcomment\tCatcode\tGender\tDisciplinecode\tPlace\tEventid\tResults\n';
const eventHeader = 'Sectorcode\tEventid\tTimezone\tPlace\tOrgEmail\n';
const race = (id, comment = '', discipline = 'DH', date = '\x002027-01-22 00:00:00\x00', cat = 'WC') =>
  `${id}\t${date}\t${comment}\t${cat}\tM\t${discipline}\t\t3\t0\n`;
const event = 'AL\t3\t\x00Europe/Vienna\x00\tKitzbühel\t\x00discard\tthis\x00\x00and\nthis\x00\n';

/* Build a real single-disk archive with a mix of stored and raw-deflated members. */
function zip(files) {
  const local = [], central = [];
  let offset = 0, centralSize = 0;
  files.forEach(([name, text, stored, declared]) => {
    const n = Buffer.from(name), buf = Buffer.from(text), data = stored ? buf : zlib.deflateRawSync(buf);
    const size = declared === undefined ? buf.length : declared;
    let crc = -1;
    for (const byte of buf) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    crc = (crc ^ -1) >>> 0;
    const a = Buffer.alloc(30), b = Buffer.alloc(46);
    a.writeUInt32LE(0x04034b50); a.writeUInt16LE(20, 4); a.writeUInt16LE(stored ? 0 : 8, 8);
    a.writeUInt32LE(crc, 14); a.writeUInt32LE(data.length, 18); a.writeUInt32LE(size, 22); a.writeUInt16LE(n.length, 26);
    b.writeUInt32LE(0x02014b50); b.writeUInt16LE(20, 6); b.writeUInt16LE(stored ? 0 : 8, 10);
    b.writeUInt32LE(crc, 16); b.writeUInt32LE(data.length, 20); b.writeUInt32LE(size, 24);
    b.writeUInt16LE(n.length, 28); b.writeUInt32LE(offset, 42);
    local.push(a, n, data); central.push(b, n); offset += a.length + n.length + data.length; centralSize += b.length + n.length;
  });
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}

/* Inject HTTPS responses below the real downloader, with an independent cache clock. */
function upstream(initial) {
  const f = { next: initial, count: 0, now: Date.parse('2027-01-21T23:15:00Z') };
  f.get = (url, cb) => {
    assert.strictEqual(url, 'https://api.fis-ski.com/data-feeds/calendar');
    f.count++;
    const req = new EventEmitter();
    let aborted = false;
    req.abort = () => { aborted = true; };
    const body = f.next;
    setImmediate(() => {
      const res = new EventEmitter();
      res.statusCode = Buffer.isBuffer(body) ? 200 : body.status;
      res.headers = Buffer.isBuffer(body) ? {} : body.headers || {};
      cb(res);
      if (!aborted && Buffer.isBuffer(body)) {
        res.emit('data', body.subarray(0, 7)); res.emit('data', body.subarray(7)); res.emit('end');
      }
    });
    return req;
  };
  const read = create(f.get, () => f.now);
  f.read = () => new Promise(resolve => read(resolve));
  return f;
}

/* A malformed refresh must not replace good rows or look like a valid empty calendar. */
async function helper() {
  const members = [[RACE, raceHeader + race('1', ' Cancelled') + race('2', 'cAnCeLeD') + race('3') + race('3', '', 'GS') +
    race('4', '', 'TRA') + race('5', '', 'SL', '2027-02-29') + race('no-id') + race('6', '', 'DH', '2027-01-22', 'TRA')], [EVENT, eventHeader + event, true]];
  const f = upstream(zip(members));
  const [a, b] = await Promise.all([f.read(), f.read()]);
  assert.deepStrictEqual(a, { races: [{ id: '3', date: '2027-01-22', place: 'Kitzbühel', eventPlace: 'Kitzbühel', zone: 'Europe/Vienna', discipline: 'DH', gender: 'M' }] });
  assert.strictEqual(a, b);
  assert.strictEqual(f.count, 1);
  assert.strictEqual(await f.read(), a);
  assert.strictEqual(f.count, 1);
  f.now += 6 * 3600000;
  f.next = zip([members[0]]);
  assert.strictEqual(await f.read(), a);
  f.next = { status: 429, headers: { 'retry-after': '1200' } };
  assert.strictEqual(await f.read(), a);
  assert.strictEqual(f.count, 2);
  f.now += 15 * 60000;
  assert.strictEqual(await f.read(), a);
  f.now += 15 * 60000;
  assert.strictEqual(await f.read(), a);
  assert.strictEqual(f.count, 3);
  f.now += 5 * 60000;
  f.next = zip([[RACE, raceHeader], members[1]]);
  assert.deepStrictEqual(await f.read(), { races: [] });
  const corrupt = zip(members);
  corrupt[30 + RACE.length] ^= 0x80;
  for (const invalid of [Buffer.from('bad ZIP'), corrupt, zip([members[0]]), zip([...members, members[1]]),
    zip([[RACE, 'unrecognized\n'], members[1]]), zip([[RACE, 'x'.repeat(4 * 1024 * 1024 + 1), false, 1], members[1]]),
    Buffer.alloc(2 * 1024 * 1024 + 1), { status: 503 }]) {
    assert.strictEqual(await upstream(invalid).read(), undefined);
  }
  console.log('PASS FIS ZIP, quoted calendar, filtering, concurrent reads and cache/backoff');
}

/* Use the real loopback control route. Only an authorized, parameterless GET can ask for the feed. */
async function route() {
  const f = upstream({ status: 503 }), get = https.get;
  https.get = f.get;
  const server = require('../../service/proxy').create({ ctl: 'alpine-unit', log: () => {} }).server;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/sports/alpine`;
  const headers = { 'X-TiviBro-Ctl': 'alpine-unit' };
  try {
    assert.strictEqual((await fetch(url)).status, 403);
    assert.strictEqual((await fetch(url, { headers: { ...headers, Origin: 'https://example.invalid' } })).status, 403);
    assert((await fetch(url, { method: 'POST', headers })).status >= 400);
    assert((await fetch(url + '?extra=1', { headers })).status >= 400);
    assert.strictEqual(f.count, 0);
    const response = await fetch(url, { headers });
    assert.strictEqual(response.status, 502);
    assert.strictEqual(response.headers.get('access-control-allow-origin'), '*');
    assert.deepStrictEqual(await response.json(), { error: "Alpine skiing schedule couldn't be loaded." });
    assert.strictEqual(f.count, 1);
  } finally { https.get = get; await new Promise(resolve => server.close(resolve)); }
  console.log('PASS fixed helper GET, control gate, CORS and unavailable schedule response');
}

const fs = require('fs'), vm = require('vm');
const START = Date.parse('2027-01-21T23:15:00Z'), MIN = 60000;
const row = (id, date, place = 'Kitzbühel', discipline = 'DH', gender = 'M', zone = 'Europe/Vienna') =>
  ({ id, date, place, eventPlace: place, zone, discipline, gender });

/* Use a fixed viewer-local clock and make any accidental ESPN call fail for an Alpine-only view. */
function tv(races) {
  const f = { now: START, calls: 0, races, reject: false, progs: [], scans: 0, hidden: new Set(), fav: new Set(), events: {} };
  const timers = new Map();
  let nextTimer = 0;
  f.advance = (ms) => {
    f.now += ms;
    for (const [id, timer] of timers) if (timer.at <= f.now) { timers.delete(id); timer.fn(); }
  };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [f.now])); }
    static now() { return f.now; }
  }
  f.ctx = vm.createContext({ Date: Clock, console,
    setTimeout: (fn, delay) => { timers.set(++nextTimer, { fn, at: f.now + delay }); return nextTimer; }, clearTimeout: id => timers.delete(id),
    Store: { settings: { sportsLeagues: [] }, edits: { reminders: [] }, saveEdits() {} },
    Library: { data: { channels: [] }, find: (k) => f.ctx.Library.data.channels.find(x => x.k === k), shownAnywhere: c => !f.hidden.has(c.k), isFav: k => f.fav.has(k) },
    Events: { of: c => f.events[c.k] }, Epg: { onUpdate: fn => { f.updateGuide = fn; },
      during: (from, to, cb) => { f.scans++; f.window = [from, to]; f.progs.forEach(([key, p]) => { if (p.s < to && p.e > from) cb(key, p); }); },
      request: () => { throw new Error('Unexpected guide request'); }, desc: () => { throw new Error('Unexpected description request'); } },
    U: { hhmm: (t) => new Date(t).toISOString().slice(11, 16) },
    Net: { port: 0, ctlFetch: async (url, opts) => {
      f.calls++;
      assert.strictEqual(url, 'http://127.0.0.1:47811/sports/alpine');
      assert.strictEqual(opts.cache, 'no-store');
      if (f.reject) throw new Error('offline');
      return { ok: true, json: async () => ({ races: structuredClone(f.races) }) };
    } }, fetch: () => { throw new Error('Unexpected ESPN request'); } });
  vm.runInContext(fs.readFileSync('app/js/sports.js', 'utf8'), f.ctx);
  return f;
}

/* The TV checks only on demand, keeps rows on failure, and still resolves an explicitly requested hidden race. */
async function projection() {
  const f = tv([row('3', '2027-01-22'), row('4', '2027-01-27', 'Levi', 'SL', 'W'), row('5', '2027-01-28')]), S = f.ctx.Sports;
  await S.refresh(true);
  assert.strictEqual(f.calls, 0);
  assert(!S.leagues().find(l => l.id === 'alpine'));
  S.setLeagues(['alpine']);
  await S.refresh(true);
  assert.strictEqual(S.errOf('alpine'), 'Alpine skiing needs the network helper.');
  assert.strictEqual(f.calls, 0);
  f.ctx.Net.port = 47811;
  await Promise.all([S.refresh(true), S.refreshToday(['alpine'], true), S.readAhead(['alpine'], 6)]);
  await S.refresh(true);
  assert.strictEqual(f.calls, 1);
  assert.strictEqual(S.errOf('alpine'), '');
  const g = S.byId('alpine:3');
  assert(g && g.tbd && g.s === Date.parse('2027-01-22T12:00:00Z') && g.teams.length === 0);
  assert.strictEqual(S.title(g), "Kitzbühel · Men's Downhill");
  assert.strictEqual(S.when(g), 'Time TBD');
  assert.strictEqual(S.day('alpine', 1)[0], g);
  assert.strictEqual(S.covered('alpine', g.s), false);
  assert.strictEqual(await S.summary(g), null);
  assert.strictEqual(S.rows()[0].items.map(x => x.id).join(), 'alpine:3,alpine:4');
  f.now += 15 * MIN;
  await S.refresh(false);
  assert.strictEqual(S.byId(g.id), g);
  f.now += 15 * MIN;
  f.reject = true;
  await S.refresh(true);
  assert.strictEqual(S.byId(g.id), g);
  assert.strictEqual(S.errOf('alpine'), "Alpine skiing schedule couldn't be loaded.");
  S.setLeagues([]);
  assert.strictEqual(S.all().length, 0);
  assert.strictEqual(S.byId(g.id), g);
  f.reject = false;
  f.now += 15 * MIN;
  f.races = [];
  await S.readAhead(['alpine'], 1);
  assert.strictEqual(S.byId(g.id), null);
  S.setLeagues(['alpine']);
  assert.strictEqual(S.rows().length, 0);
  console.log('PASS on-demand Alpine projection, helper recovery, refresh throttle, and hidden ID lookup');
}

/* Cross-midnight listings match the venue's race date, only with unambiguous title/description evidence. */
async function matching() {
  const f = tv([row('11', '2027-01-22'), row('12', '2027-01-22', 'Kitzbühel', 'SG'), row('13', '2027-01-22', 'Kitzbühel', 'DH', 'W'),
    row('14', '2027-01-23', 'Val Gardena / Gröden', 'GS'), row('15', '2027-01-24', 'Wengen'), row('16', '2027-01-22', 'Flachau', 'SL', 'W', 'Unavailable/Zone')]);
  const S = f.ctx.Sports, live = Date.parse('2027-01-21T23:00:00Z'), future = Date.parse('2027-01-23T14:00:00Z');
  const title = 'Ski alpin: Abfahrt Herren – Kitzbühel';
  function put(k, t, s = live, extra = {}) {
    f.ctx.Library.data.channels.push({ k, n: k === 'best' ? 'DE: New feed' : 'US: Summit Sports ' + k, num: k === 'best' ? 100 : 1 });
    const p = { t, s, e: s + 60 * MIN, ...extra };
    f.progs.push([k, p]); return p;
  }
  const good = put('right', title);
  put('wrong-race', 'Ski alpin: Super-G Herren – Kitzbühel');
  put('wrong-gender', 'Ski alpin: Abfahrt Damen – Kitzbühel');
  put('highlights', 'Ski alpin: Abfahrt Herren – Kitzbühel Highlights');
  put('replay', title, live, { rp: 1 });
  put('hidden', title); f.hidden.add('hidden');
  put('ambiguous', 'Ski alpin – Kitzbühel');
  put('prev', title, live - 30 * MIN);
  put('training', title + ' Training');
  put('two-disciplines', title + ' und Super-G');
  put('both-genders', title + ' und Damen');
  put('cross-country', title + ' und Langlauf');
  put('generic', 'Skiing World Cup – Kitzbühel', live, { d: title });
  put('conflict', title, live, { d: 'Abfahrt Damen in Kitzbühel' });
  put('later', title, live + 150 * MIN);
  const timed = put('scheduled', 'Men’s Giant Slalom – Saslong', future);
  put('complete', 'Alpine skiing – Gröden', future + 15 * MIN, { d: 'Men’s Giant Slalom' }); f.fav.add('complete');
  const fallback = put('fallback', 'Slalom Damen – Flachau', Date.parse('2027-01-22T13:00:00Z'));
  put('fallback-no-gender', 'Slalom – Flachau', fallback.s);
  put('fallback-no-discipline', 'Ski alpin Damen – Flachau', fallback.s);
  put('fallback-wrong-day', 'Slalom Damen – Flachau');
  f.events.right = { start: good.s, end: good.e, title };
  f.ctx.Library.data.channels.push({ k: 'guessed', n: 'Event channel' }, { k: 'dated', n: 'Event channel' });
  f.events.guessed = { start: good.s, end: good.e, title, guess: true };
  f.events.dated = { start: future, end: future + 60 * MIN, title: 'Ski alpin – Val Gardena' };
  f.ctx.Net.port = 47811;
  S.setLeagues(['alpine']);
  await S.refresh(false);
  const ids = (g) => S.channels(g).map(x => x.c.k).join();
  const shelf = () => S.rows().find(x => x.id === 'lg:alpine');
  const men = S.byId('alpine:11'), next = S.byId('alpine:14'), unlisted = S.byId('alpine:15');
  assert.deepStrictEqual(f.window, [Date.parse('2027-01-20T00:00:00Z'), Date.parse('2027-01-29T00:00:00Z')]);
  assert.strictEqual(ids(men), 'right');
  assert.strictEqual(S.channels(men)[0].p, good);
  assert.strictEqual(men.state, 'in'); assert.strictEqual(men.s, live); assert(!men.tbd);
  assert(S.day('alpine', 0).includes(men));
  assert(!S.rows().some(x => x.id === 'live'));
  assert.strictEqual(ids(next), 'scheduled,complete,dated');
  assert.strictEqual(next.s, timed.s); assert.strictEqual(next.state, 'pre');
  assert.strictEqual(S.remind(next, f.ctx.Library.find('scheduled')), true);
  assert.strictEqual(f.ctx.Store.edits.reminders[0].s, timed.s);
  assert.strictEqual(f.ctx.Store.edits.reminders[0].e, timed.e);
  assert.strictEqual(S.remind(men, f.ctx.Library.find('right')), null);
  assert.strictEqual(ids(unlisted), ''); assert.strictEqual(S.when(unlisted), 'Time TBD');
  assert.strictEqual(S.remind(unlisted, f.ctx.Library.find('right')), null);
  assert.strictEqual(ids(S.byId('alpine:16')), 'fallback');
  assert.strictEqual(f.scans, 1);
  put('best', 'Downhill Herren – Kitzbuehel');
  f.ctx.Store.settings.audioLang = 'de';
  let updates = 0;
  S.onChange(() => updates++);
  f.updateGuide(); f.updateGuide();
  assert.strictEqual(ids(men), 'right');
  f.advance(15000);
  assert.strictEqual(updates, 1);
  assert.strictEqual(ids(men), 'best,right'); assert.strictEqual(f.scans, 2);
  f.hidden.add('best');
  assert.strictEqual(ids(men), 'right'); assert.strictEqual(f.scans, 2);
  // Only on channels in hidden groups: those, marked, instead of "not on your channels" (the C2: TNT Sports hidden).
  f.hidden.add('right'); f.hidden.add('later');
  const hid = S.channels(men);
  assert(hid.length >= 2 && hid.every(x => x.hid) && hid.some(x => x.c.k === 'right'), JSON.stringify(hid.map(x => [x.c.k, x.hid])));
  f.hidden.delete('right'); f.hidden.delete('later');
  assert.strictEqual(ids(men), 'right'); assert(!S.channels(men)[0].hid);
  f.advance(60 * MIN);
  assert.strictEqual(ids(men), 'later'); assert.strictEqual(men.state, 'pre');
  f.advance(180 * MIN);
  assert.strictEqual(ids(men), '');
  assert(!shelf().items.includes(men)); assert(shelf().items.includes(unlisted));
  f.races = f.races.filter(r => r.id !== '14');
  await S.refresh(true);
  assert.strictEqual(S.byId(next.id), null); assert.strictEqual(ids(next), '');
  console.log('PASS venue-zone matching, conflicts and replays, hidden groups, guide invalidation, timed reminders and expired/removed broadcasts');
}

/* The quick look before the full reading of a title (ALPINE_PRE, so a big guide isn't read word by word: a C2 with
   9,900 channels froze for a minute): every discipline and "alpine" word still gets through it. */
function prefilter() {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../app/js/sports.js'), 'utf8');
  const pre = new RegExp(/ALPINE_PRE = \/(.*)\/i;/.exec(src)[1], 'i');
  const words = Function('return (' + /var DISC_WORDS = (\{[\s\S]*?\});/.exec(src)[1] + ')')();
  const marks = /ALPINE_MARK = \/\\b\((.*)\)\\b\//.exec(src)[1].split('|');
  const all = [].concat.apply([], Object.keys(words).map(k => words[k].split('|'))).concat(marks);
  const missed = all.filter(w => !pre.test(w));
  assert.deepStrictEqual(missed, []);
  assert(!pre.test('The Late Show') && !pre.test('NFL Football'));
  console.log('PASS the quick look lets every Alpine word through (' + all.length + ') and passes on others');
}

helper().then(route).then(projection).then(matching).then(prefilter).then(() => process.exit(0), e => { console.error(e); process.exit(1); });
