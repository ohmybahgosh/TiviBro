/* The screensaver's space station footage (service/saverclips.js): downloaded only when asked, each loop checked by
   SHA-256 before it is kept, served to the TV's player with Range, and removed again.  A local server stands in
   for the GitHub release, a temporary folder for the TV's storage. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto');
const SC = require('../../service/saverclips.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saverclips-'));
  const files = { orbit: Buffer.alloc(3000, 1), station: Buffer.alloc(2000, 2), drift: Buffer.alloc(1000, 3) };
  let bad = false;
  const srv = http.createServer((q, r) => { const n = path.basename(q.url, '.mp4'); const b = files[n]; if (!b) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Length': b.length }); r.end(bad && n === 'drift' ? Buffer.alloc(1000, 9) : b); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const clips = {}; Object.keys(files).forEach((n) => { clips[n] = sha(files[n]); });
  SC._config({ base: 'http://127.0.0.1:' + srv.address().port + '/', clips, dir });

  ok('nothing there until asked', SC.status().state === 'none' && SC.status().have.length === 0);
  bad = true;
  let e = await new Promise((r) => SC.get(r));
  ok('a loop that doesn\'t match its checksum is refused, not kept', e && /checksum/.test(e.message) && SC.status().state === 'failed' && SC.status().have.indexOf('drift') < 0, SC.status());
  bad = false;
  e = await new Promise((r) => SC.get(r));
  ok('then all three, checked', !e && SC.status().state === 'ready' && SC.status().size === 6000, SC.status());
  ok('no half-written files left', !fs.readdirSync(dir).some((n) => /\.part$/.test(n)));

  // Served as the helper does (proxy.js routes /saver/clip/ here without the secret).
  const res = () => { const o = { code: 0, h: {}, body: Buffer.alloc(0) }; const w = new (require('stream').Writable)({ write(c, e2, cb) { o.body = Buffer.concat([o.body, c]); cb(); } }); w.writeHead = (c, h) => { o.code = c; o.h = h || {}; }; w.o = o; return w; };
  const serve = (url, range) => new Promise((done) => { const r = res(); r.on('finish', () => done(r.o)); const end = r.end.bind(r); r.end = (x) => { end(x); }; SC.handle({ url, method: 'GET', headers: range ? { range } : {} }, r, {}, null); });
  let o = await serve('/saver/clip/station.mp4', 'bytes=100-199');
  ok('a piece of a loop, with Range', o.code === 206 && o.body.length === 100 && o.h['Content-Range'] === 'bytes 100-199/2000', o.code + ' ' + o.body.length);
  o = await serve('/saver/clip/orbit.mp4');
  ok('a whole loop', o.code === 200 && o.body.length === 3000);
  o = await serve('/saver/clip/secret.mp4');
  ok('only our own names', o.code === 404);

  SC.remove();
  ok('removed again', SC.status().state === 'none' && fs.readdirSync(dir).length === 0, fs.readdirSync(dir));
  srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fail ? fail + ' footage test(s) failed' : 'all screensaver footage tests passed');
  process.exit(fail ? 1 : 0);
})();
