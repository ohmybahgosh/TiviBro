/* Recording on an Android box (service/record.js with TIVIBRO_DRIVES): the shared Movies folder offered as a drive
   (video files only, so no live pause there), and dueNext, which tells the box when to wake for the next one. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tivibro-recbox-'));
const movies = path.join(tmp, 'Movies'), own = path.join(tmp, 'files');
process.env.TIVIBRO_DRIVES = JSON.stringify([{ dir: movies, name: 'Internal shared storage · Movies', media: true }, { dir: own, name: 'Internal shared storage' }]);
process.env.TIVIBRO_REC_LIST = path.join(tmp, 'recordings.json');
process.env.TIVIBRO_REC_TICK_MS = '60000';
process.env.TIVIBRO_KV_DIR = path.join(tmp, 'kv');
const R = require('../../service/record');
let fail = 0;
const ok = (name, cond, info) => { if (cond) console.log('PASS ' + name); else { fail++; console.log('FAIL ' + name + (info !== undefined ? '  ' + info : '')); } };
function call(method, url, body) {
  return new Promise((resolve) => {
    const req = { method, url, headers: {}, on(ev, f) { if (ev === 'data' && body) f(JSON.stringify(body)); if (ev === 'end') f(); } };
    let code = 0; const chunks = [];
    const res = { writeHead(c) { code = c; }, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); return true }, end(c) { if (c) chunks.push(Buffer.from(c)); let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString()); } catch (e) {} resolve({ code, j }); }, on() {}, once() {}, emit() {}, removeListener() {} };
    R.handle(req, res, {}, () => {});
  });
}

(async () => {
  const d = R.drives();
  ok('the Movies folder and the app\'s own folder are both drives, the Movies one first', d.length === 2 && d[0].media === true && !d[1].media, JSON.stringify(d));
  ok('the Movies folder was checked with a video file name', !fs.existsSync(path.join(movies, '.tivibro-w.ts')) && fs.existsSync(movies));
  ok('nothing due: no wake-up', R.dueNext().next === 0 && R.dueNext().recording === false);
  const at = Date.now() + 3600e3;
  const r = await call('POST', '/record/schedule', { url: 'http://127.0.0.1:9/ts', title: 'Later', start: at, end: at + 1800e3 });
  ok('scheduled', r.j && r.j.status === 'scheduled', JSON.stringify(r.j));
  ok('dueNext says when the next one starts', R.dueNext().next === at && R.dueNext().recording === false, JSON.stringify(R.dueNext()));
  ok('dueUntil still says until when one is due', R.dueUntil() === at + 1800e3);
  await call('POST', '/record/stop', { id: r.j.id });
  ok('cancelled: no wake-up', R.dueNext().next === 0);
  R._reset();
  console.log(fail ? fail + ' FAILED' : 'all box recording checks passed');
  process.exit(fail ? 1 : 0);
})();
