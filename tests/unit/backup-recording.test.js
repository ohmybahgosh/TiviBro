/* A backup carries recording too (service/record.js /record/backup and /record/restore, app/js/webedit.js Backup): the
   recording rules, the network share with its login, and the single recordings still to come, which the helper keeps
   outside the settings.  On another device they come back, a recording to come pointed at that device's relay. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tivibro-bkrec-'));
const drive = path.join(tmp, 'usb');
fs.mkdirSync(drive, { recursive: true });
process.env.TIVIBRO_DRIVES = JSON.stringify([{ dir: drive, name: 'USB' }]);
process.env.TIVIBRO_REC_LIST = path.join(tmp, 'recordings.json');
process.env.TIVIBRO_REC_TICK_MS = '60000';
process.env.TIVIBRO_KV_DIR = path.join(tmp, 'kv');
const H = 3600e3, soon = Date.now() + 5 * H;
fs.writeFileSync(process.env.TIVIBRO_REC_LIST, JSON.stringify({
  recs: [
    { id: 'a1', title: 'Moon Garden', channel: 'Kids One', key: 'k1', url: 'http://127.0.0.1:47811/live/a', start: soon, end: soon + H, status: 'scheduled', bytes: 0, parts: [] },
    { id: 'a2', title: 'Rule one', channel: 'Kids One', key: 'k1', url: 'http://127.0.0.1:47811/live/a', start: soon + 2 * H, end: soon + 3 * H, status: 'scheduled', bytes: 0, parts: [], rule: 'u1' },
    { id: 'a3', title: 'Done', channel: 'Kids One', key: 'k1', url: 'http://127.0.0.1:47811/live/a', start: soon - 10 * H, end: soon - 9 * H, status: 'done', bytes: 1, parts: [] }
  ],
  rules: [{ id: 'u1', kind: 'series', title: 'Robot Picnic', key: 'k1', keep: 3 }],
  target: { type: 'webdav', address: 'https://nas.example/dav/', user: 'me', pass: 'pw', name: 'NAS', pause: false }
}));
const R = require('../../service/record');
let fail = 0;
const ok = (name, cond, info) => { if (cond) console.log('PASS ' + name); else { fail++; console.log('FAIL ' + name + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); } };
function call(method, url, body, host) {
  return new Promise((resolve) => {
    const req = { method, url, headers: { host: host || '' }, on(ev, f) { if (ev === 'data' && body) f(JSON.stringify(body)); if (ev === 'end') f(); } };
    let code = 0; const chunks = [];
    const res = { writeHead(c) { code = c; }, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); return true; }, end(c) { if (c) chunks.push(Buffer.from(c)); let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString()); } catch (e) {} resolve({ code, j }); }, on() {}, once() {}, emit() {}, removeListener() {} };
    R.handle(req, res, {}, () => {});
  });
}

(async () => {
  // ---------- the helper ----------
  const b = (await call('GET', '/record/backup')).j;
  ok('the rules go in the backup', b.rules.length === 1 && b.rules[0].title === 'Robot Picnic', b);
  ok('the share goes in, with its login', b.target && b.target.address === 'https://nas.example/dav/' && b.target.pass === 'pw' && b.target.pause === false);
  ok('a single recording to come goes in; a rule\'s and a finished one don\'t', b.upcoming.length === 1 && b.upcoming[0].title === 'Moon Garden', b.upcoming);

  // Another device: nothing of its own, its relay on another port.
  fs.writeFileSync(process.env.TIVIBRO_REC_LIST, JSON.stringify({ recs: [] }));
  R._reset();
  const r = await call('POST', '/record/restore', b, '127.0.0.1:47999');
  ok('restore answers what came back', r.code === 200 && r.j.rules === 1 && r.j.upcoming === 1 && r.j.target === true, r.j);
  const l = (await call('GET', '/record/list')).j;
  ok('the rules are back', l.rules && l.rules.length === 1 && l.rules[0].id === 'u1');
  ok('the share is back', l.target && l.target.name === 'NAS' && l.target.pause === false, l.target);
  const up = l.recs.filter((x) => x.status === 'scheduled');
  ok('the recording to come is scheduled again', up.length === 1 && up[0].title === 'Moon Garden' && up[0].start === soon);
  const again = await call('POST', '/record/restore', b, '127.0.0.1:47999');
  ok('restoring twice doesn\'t schedule it twice', again.j.upcoming === 0);
  const nb = (await call('GET', '/record/backup')).j;
  ok('it records from this device\'s relay', nb.upcoming[0].url === 'http://127.0.0.1:47999/live/a', nb.upcoming);
  R._reset();

  // ---------- the backup file (webedit.js Backup) ----------
  const web = fs.readFileSync(path.join(__dirname, '../../app/js/webedit.js'), 'utf8');
  const SRC = web.slice(web.indexOf('var Backup = (function'), web.indexOf('})();', web.indexOf('var Backup = (function')) + 5);
  const mem = { 'tivibro.settings': JSON.stringify({ playlists: [{ id: 'p1', type: 'tvh', server: 'http://tvh.example:9981', user: 'u', pass: 'p' }], active: 'p1' }) };
  let restored = null;
  const ctx = { console, Promise, JSON, Log: { info() {}, warn() {} }, TIVIBRO_VERSION: '0.6.0',
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    Record: { backupPart: () => Promise.resolve(b), restorePart: (x) => { restored = x; return Promise.resolve({ ok: true }); } },
    Store: { settings: JSON.parse(mem['tivibro.settings']), freeze() {}, fileEdits: () => ({}), bigGet: () => Promise.resolve(null), bigSet: () => Promise.resolve(), fileCall: () => null } };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\nthis.Backup = Backup;', ctx);
  const file = await ctx.Backup.create();
  ok('a Tvheadend playlist and its login are in the backup', file.settings.playlists[0].type === 'tvh' && file.settings.playlists[0].pass === 'p');
  ok('the backup holds the recording part', file.recording && file.recording.rules.length === 1 && file.recording.upcoming.length === 1);
  await ctx.Backup.restore(JSON.parse(JSON.stringify(file)));
  ok('a restore hands it to the helper', restored && restored.target && restored.target.name === 'NAS');
  restored = null;
  delete file.recording;
  await ctx.Backup.restore(file);
  ok('a backup from before, without it, leaves recording alone', restored === null);

  console.log(fail ? fail + ' FAILED' : 'all backup recording checks passed');
  process.exit(fail ? 1 : 0);
})();
