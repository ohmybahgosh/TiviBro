/* Downloading a provider's movie or episode to a network share (service/record.js, recdav.js, recsmb.js; for TVs that
   aren't rooted and for boxes): with no USB drive it goes to the share chosen in Settings > Recording.
   - WebDAV (a small server here): uploaded as it comes, filed in Movies/<Title (Year)>/ with its .nfo; a dropped
     connection starts the upload over (WebDAV can't add to a file), and the file still comes out whole.
   - A Windows share (tests/fixtures/fake-smb.js): a dropped connection carries on from what the share kept (a Range
     from the share's size, written at that byte).
   - Cancelled or failed: nothing left on the share. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tivibro-dlshare-'));
const ROOT = path.join(tmp, 'shares'), FAKE = path.join(__dirname, '..', 'fixtures', 'fake-smb.js');
fs.mkdirSync(path.join(ROOT, 'rec'), { recursive: true });
fs.chmodSync(FAKE, 0o755);
process.env.TIVIBRO_SMB = FAKE;
process.env.FAKE_SMB_ROOT = ROOT;
process.env.TIVIBRO_USB_DIR = path.join(tmp, 'usb');                 // no drive in it
process.env.TIVIBRO_REC_LIST = path.join(tmp, 'recordings.json');
process.env.TIVIBRO_REC_TICK_MS = '200';
process.env.TIVIBRO_DL_WAIT_MS = '50';
process.env.TIVIBRO_KV_DIR = path.join(tmp, 'kv');
const R = require('../../service/record');
let fail = 0;
const ok = (name, cond, info) => { if (cond) console.log('PASS ' + name); else { fail++; console.log('FAIL ' + name + (info !== undefined ? '  ' + info : '')); } };
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
function call(method, url, body) {
  return new Promise((resolve) => {
    const req = { method, url, headers: {}, on(ev, f) { if (ev === 'data' && body) f(JSON.stringify(body)); if (ev === 'end') f(); }, pause() {}, resume() {} };
    let code = 0, chunks = [];
    const res = { writeHead(c) { code = c; }, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); return true; },
      end(c) { if (c) chunks.push(Buffer.from(c)); let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString()); } catch (e) {} resolve({ code, j }); },
      on() { return res; }, once() { return res; }, emit() { return true; }, removeListener() { return res; } };
    R.handle(req, res, {}, () => {});
  });
}
const until = async (f, ms) => { for (let t = 0; t < (ms || 8000); t += 50) { if (await f()) return true; await wait(50); } return false; };
const recOf = async (id) => (await call('GET', '/record/list')).j.recs.filter((x) => x.id === id)[0];

// The provider: a 400 KB movie.  /cut.mkv drops the connection once at 150 KB; /slow.mkv never finishes.
const file = Buffer.alloc(400 * 1024); for (let i = 0; i < file.length; i++) file[i] = (i * 7) % 253;
let cuts = 0, ranges = [];
const prov = http.createServer((req, res) => {
  const m = /bytes=(\d+)-/.exec(req.headers.range || ''), from = m ? +m[1] : 0;
  ranges.push(req.url + ':' + from);
  if (req.url === '/slow.mkv') { res.writeHead(200, { 'Content-Length': file.length }); return res.write(file.slice(0, 1000)); }
  if (req.url === '/gone.mkv') { res.writeHead(404); return res.end(); }
  const body = file.slice(from);
  res.writeHead(m ? 206 : 200, Object.assign({ 'Content-Length': body.length }, m ? { 'Content-Range': 'bytes ' + from + '-' + (file.length - 1) + '/' + file.length } : {}));
  if (/cut/.test(req.url) && !(cuts++ % 2)) { res.write(body.slice(0, 150 * 1024)); return setTimeout(() => res.destroy(), 150); }
  res.end(body);
});

// A WebDAV share in memory, under /dav (login nas:secret).
const files = new Map(), dirs = new Set(['/dav']);
const dec = (p) => decodeURIComponent(p.split('?')[0]).replace(/\/+$/, '');
const dav = http.createServer((req, res) => {
  if (req.headers.authorization !== 'Basic ' + Buffer.from('nas:secret').toString('base64')) { res.writeHead(401); return res.end(); }
  const p = dec(req.url);
  if (req.method === 'MKCOL') { if (dirs.has(p)) { res.writeHead(405); return res.end(); } if (!dirs.has(path.dirname(p))) { res.writeHead(409); return res.end(); } dirs.add(p); res.writeHead(201); return res.end(); }
  if (req.method === 'PUT') {
    if (!dirs.has(path.dirname(p))) { res.writeHead(409); return res.end(); }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { files.set(p, Buffer.concat(chunks)); res.writeHead(201); res.end(); });
    req.on('aborted', () => files.set(p, Buffer.concat(chunks)));
    return;
  }
  if (req.method === 'HEAD') { const f = files.get(p); res.writeHead(f ? 200 : 404, f ? { 'Content-Length': f.length } : {}); return res.end(); }
  if (req.method === 'MOVE') {
    const to = dec(req.headers.destination.replace(/^https?:\/\/[^/]+/, ''));
    if (!files.has(p) || !dirs.has(path.dirname(to))) { res.writeHead(409); return res.end(); }
    files.set(to, files.get(p)); files.delete(p); res.writeHead(201); return res.end();
  }
  if (req.method === 'DELETE') { files.delete(p); dirs.delete(p); res.writeHead(204); return res.end(); }
  if (req.method === 'PROPFIND') {
    if (!dirs.has(p)) { res.writeHead(404); return res.end(); }
    const kids = [...files.keys(), ...dirs].filter((k) => path.dirname(k) === p && k !== p);
    res.writeHead(207, { 'Content-Type': 'application/xml' });
    return res.end('<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">' + [p].concat(kids).map((h) => '<D:response><D:href>' + encodeURI(h) + '</D:href></D:response>').join('') + '</D:multistatus>');
  }
  res.writeHead(405); res.end();
});

(async () => {
  await new Promise((f) => prov.listen(0, '127.0.0.1', f));
  await new Promise((f) => dav.listen(0, '127.0.0.1', f));
  const P = 'http://127.0.0.1:' + prov.address().port;
  R.start({ log: () => {} });

  // No drive and no share: refused.
  let r = await call('POST', '/record/download', { url: P + '/cut.mkv', title: 'X' });
  ok('no drive and no share: refused, naming both', r.code === 409 && /network share/.test(r.j.error), JSON.stringify(r));

  // WebDAV.
  r = await call('POST', '/record/target', { type: 'webdav', address: 'http://127.0.0.1:' + dav.address().port + '/dav', user: 'nas', pass: 'secret', name: 'NAS', check: true });
  ok('the WebDAV share is chosen', r.code === 200, JSON.stringify(r));
  r = await call('POST', '/record/download', { url: P + '/cut.mkv', title: 'Signal Lost', year: '2025', kind: 'movie', ext: 'mkv', from: 'My provider', meta: { title: 'Signal Lost', year: '2025' } });
  ok('with no drive, a download goes to the share', r.code === 200 && r.j.id, JSON.stringify(r));
  let id = r.j.id;
  await until(async () => (await recOf(id)).status !== 'recording');
  await until(async () => files.has('/dav/TiviBro Recordings/Movies/Signal Lost (2025)/Signal Lost (2025).mkv'));
  let x = await recOf(id), got = files.get('/dav/TiviBro Recordings/Movies/Signal Lost (2025)/Signal Lost (2025).mkv');
  ok('WebDAV: after a dropped connection it starts over and the file comes out whole, filed in Movies/<Title (Year)>', x.status === 'done' && got && got.equals(file), JSON.stringify([x.status, x.error, got && got.length, [...files.keys()]]));
  ok('...with its .nfo beside it', await until(async () => files.has('/dav/TiviBro Recordings/Movies/Signal Lost (2025)/Signal Lost (2025).nfo'), 3000));
  ok('...and no unfinished file left', ![...files.keys()].some((k) => /\.part\./.test(k)), [...files.keys()].join());

  // Cancelled part way on WebDAV: nothing left there.
  r = await call('POST', '/record/download', { url: P + '/slow.mkv', title: 'Slow', ext: 'mkv' });
  await wait(500);
  await call('POST', '/record/stop', { id: r.j.id });
  await wait(400);
  ok('WebDAV: cancelled, its unfinished file gone from the share', (await recOf(r.j.id)).status === 'cancelled' && ![...files.keys()].some((k) => /\.part\./.test(k)), [...files.keys()].join());

  // A Windows share.
  r = await call('POST', '/record/target', { type: 'smb', server: 'nas', share: 'rec', user: 'tv', pass: 'pw', name: 'NAS', check: true });
  ok('the Windows share is chosen', r.code === 200, JSON.stringify(r));
  ranges = [];
  r = await call('POST', '/record/download', { url: P + '/cut2.mkv', title: 'Harbour', ep: 'S01E02', kind: 'episode', ext: 'mkv' });
  id = r.j.id;
  const ef = path.join(ROOT, 'rec', 'TiviBro Recordings', 'TV', 'Harbour', 'Harbour - s01e02.mkv');
  await until(async () => (await recOf(id)).status !== 'recording' && fs.existsSync(ef));
  x = await recOf(id);
  ok('Windows share: a dropped connection carries on from what the share kept (Range), filed in TV/<Show>', x.status === 'done' && fs.existsSync(ef) && fs.readFileSync(ef).equals(file) && ranges.some((s) => /^\/cut2\.mkv:[1-9]\d*$/.test(s)), JSON.stringify([x.status, x.error, ranges]));

  // A provider that says the file isn't there: failed, nothing on the share.
  r = await call('POST', '/record/download', { url: P + '/gone.mkv', title: 'Gone', ext: 'mkv' });
  await until(async () => (await recOf(r.j.id)).status !== 'recording');
  const walk = (d) => { try { return fs.readdirSync(d).flatMap((n) => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [p]; }); } catch (e) { return []; } };
  ok('a link the provider says isn\'t there fails at once, nothing left on the share', (await recOf(r.j.id)).status === 'failed' && !walk(path.join(ROOT, 'rec')).some((f) => /\.part\./.test(f)), walk(path.join(ROOT, 'rec')).join());

  R._reset(); prov.close(); dav.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fail) { console.log(fail + ' share download test(s) failed'); process.exit(1); }
  console.log('all share download tests passed');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
