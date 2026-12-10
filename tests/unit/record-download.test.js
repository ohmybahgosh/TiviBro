/* Downloading a provider's movie or episode to the USB drive (service/record.js, discussion #94): the file as the
   provider has it, picked up where it stopped after a dropped connection (Range), started over when the provider
   ignores the Range, filed in Movies/<Title (Year)>/ or TV/<Show>/ with its .nfo, cancelled with nothing left behind,
   no drive: refused, and one download at a time. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tivibro-dl-'));
process.env.TIVIBRO_USB_DIR = path.join(tmp, 'usb');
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
    const req = { method, url, headers: {}, on(ev, f) { if (ev === 'data' && body) f(JSON.stringify(body)); if (ev === 'end') f(); } };
    let code = 0, chunks = [];
    const res = { writeHead(c) { code = c; }, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); return true; },
      end(c) { if (c) chunks.push(Buffer.from(c)); let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString()); } catch (e) {} resolve({ code, j }); }, on() {}, once() {}, emit() {}, removeListener() {} };
    R.handle(req, res, {}, () => {});
  });
}
const until = async (f, ms) => { for (let t = 0; t < (ms || 5000); t += 50) { if (f()) return true; await wait(50); } return false; };

(async () => {
  // The movie: 300 KB.  /cut.mkv drops the connection once part way; /norange.mp4 always sends it whole.
  const file = Buffer.alloc(300 * 1024); for (let i = 0; i < file.length; i++) file[i] = i % 251;
  let cuts = 0, ranges = [];
  const srv = http.createServer((req, res) => {
    const m = /bytes=(\d+)-/.exec(req.headers.range || ''), from = m ? +m[1] : 0;
    ranges.push(req.url + ':' + from);
    if (req.url === '/norange.mp4') { res.writeHead(200, { 'Content-Length': file.length }); return res.end(file); }
    if (req.url === '/gone.mkv') { res.writeHead(404); return res.end(); }
    if (req.url === '/page.mp4') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>Account expired</html>'); }
    if (req.url === '/hidden.mp4') { res.writeHead(200, { 'Content-Type': 'video/mp4' }); return res.end('  <!DOCTYPE html><html>Not found</html>'); }
    const body = file.slice(from);
    res.writeHead(m ? 206 : 200, Object.assign({ 'Content-Length': body.length }, m ? { 'Content-Range': 'bytes ' + from + '-' + (file.length - 1) + '/' + file.length } : {}));
    if (req.url === '/cut.mkv' && !cuts++) { res.write(body.slice(0, 100 * 1024)); return setTimeout(() => res.destroy(), 50); }
    res.end(body);
  });
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const base = 'http://127.0.0.1:' + srv.address().port;
  R.start({ log: () => {} });

  let r = await call('POST', '/record/download', { url: base + '/cut.mkv', title: 'X' });
  ok('no drive: refused, saying so', r.code === 409 && r.j.code === 'nodrive', JSON.stringify(r));
  const drive = path.join(tmp, 'usb', 'sda', 'sda'); fs.mkdirSync(drive, { recursive: true });
  r = await call('POST', '/record/download', { url: 'http://example.com/x.mkv', title: 'X' });
  ok('only through the relay', r.code === 400);

  r = await call('POST', '/record/download', { url: base + '/cut.mkv', title: 'Signal Lost', year: '2025', kind: 'movie', ext: 'mkv', from: 'My provider', meta: { title: 'Signal Lost', year: '2025', plot: 'A crew loses contact.' } });
  const id = r.j.id;
  const list = async () => (await call('GET', '/record/list')).j.recs.filter((x) => x.id === id)[0];
  await until(() => false, 1500);
  let x = await list();
  ok('a dropped connection picks up where it stopped (Range), and the file comes out whole', x.status === 'done' && x.bytes === file.length && ranges.some((s) => /^\/cut\.mkv:1\d{5}$/.test(s)), JSON.stringify([x, ranges]));
  const mf = path.join(drive, 'TiviBro Recordings', 'Movies', 'Signal Lost (2025)', 'Signal Lost (2025).mkv');
  ok('filed as a movie, with its own extension', fs.existsSync(mf) && fs.readFileSync(mf).equals(file), fs.readdirSync(path.join(drive, 'TiviBro Recordings')).join());
  const nfo = path.join(path.dirname(mf), 'Signal Lost (2025).nfo');
  ok('...with its .nfo, saying it was downloaded', fs.existsSync(nfo) && /<movie>/.test(fs.readFileSync(nfo, 'utf8')) && /Downloaded by TiviBro from My provider/.test(fs.readFileSync(nfo, 'utf8')));
  ok('it says it\'s a download, with its size', x.dl === 'movie' && x.total === file.length);

  r = await call('POST', '/record/download', { url: base + '/norange.mp4', title: 'Harbour', ep: 'S01E02', kind: 'episode', ext: 'mp4', from: 'My provider' });
  const id2 = r.j.id;
  await until(() => false, 1200);
  x = (await call('GET', '/record/list')).j.recs.filter((y) => y.id === id2)[0];
  const ef = path.join(drive, 'TiviBro Recordings', 'TV', 'Harbour', 'Harbour - s01e02.mp4');
  ok('an episode goes in TV/<Show>/ as "Show - s01e02"', x.status === 'done' && fs.existsSync(ef) && fs.statSync(ef).size === file.length, JSON.stringify(x));

  // A catch-up programme saved to Recordings: filed like a recording, by its show and the day and time it was on.
  const aired = new Date(2026, 11, 7, 20, 30).getTime();
  r = await call('POST', '/record/download', { url: base + '/norange.mp4', title: 'Evening News', kind: 'programme', aired, key: 'x12', ext: 'ts', from: 'News One' });
  const id3 = r.j.id;
  await until(() => false, 1200);
  x = (await call('GET', '/record/list')).j.recs.filter((y) => y.id === id3)[0];
  const pf = path.join(drive, 'TiviBro Recordings', 'TV', 'Evening News', 'Evening News - 2026-12-07 20.30.ts');
  ok('a catch-up programme goes in TV/<Show>/ as "Show - date time it was on"', x.status === 'done' && x.dl === 'programme' && x.channel === 'News One' && fs.existsSync(pf), JSON.stringify(x));

  r = await call('POST', '/record/download', { url: base + '/gone.mkv', title: 'Gone' });
  await until(() => false, 600);
  x = (await call('GET', '/record/list')).j.recs.filter((y) => y.id === r.j.id)[0];
  ok('a link the provider says isn\'t there fails at once', x.status === 'failed' && /404/.test(x.error), JSON.stringify(x));
  // Discussion #36: a failed download can be tried again, from the start (it fails again here: the link is still gone).
  const again = await call('POST', '/record/retry', { id: r.j.id });
  ok('a failed download can be tried again', again.code === 200 && again.j.status === 'recording' && !again.j.error, JSON.stringify(again));
  await until(() => false, 600);
  x = (await call('GET', '/record/list')).j.recs.filter((y) => y.id === r.j.id)[0];
  ok('...and fails again for the same reason', x.status === 'failed' && /404/.test(x.error), JSON.stringify(x));
  // Issue #339: a web page instead of the video fails, by its type or by its first bytes, and nothing is kept.
  for (const u of ['/page.mp4', '/hidden.mp4']) {
    r = await call('POST', '/record/download', { url: base + u, title: 'Page ' + u });
    await until(() => false, 600);
    x = (await call('GET', '/record/list')).j.recs.filter((y) => y.id === r.j.id)[0];
    ok('a web page instead of the video fails (' + u + ')', x.status === 'failed' && /web page/.test(x.error) && !x.parts, JSON.stringify(x));
  }
  const done1 = (await call('GET', '/record/list')).j.recs.filter((y) => y.status === 'done' && y.dl)[0];
  ok('a finished download can\'t be tried again', (await call('POST', '/record/retry', { id: done1.id })).code === 409);

  // Cancelled part way: nothing left behind.
  const slow = http.createServer((req, res) => { res.writeHead(200, { 'Content-Length': file.length }); res.write(file.slice(0, 1000)); });
  await new Promise((f) => slow.listen(0, '127.0.0.1', f));
  r = await call('POST', '/record/download', { url: 'http://127.0.0.1:' + slow.address().port + '/slow.mkv', title: 'Slow', ext: 'mkv' });
  await until(() => false, 400);
  await call('POST', '/record/stop', { id: r.j.id });
  x = (await call('GET', '/record/list')).j.recs.filter((y) => y.id === r.j.id)[0];
  const left = fs.readdirSync(path.join(drive, 'TiviBro Recordings')).filter((n) => /\.part$/.test(n));
  ok('stopped by hand: cancelled, its partial file gone', x.status === 'cancelled' && !left.length, JSON.stringify([x, left]));

  // One at a time (discussion #36): a second download waits, and starts when the first is stopped.
  const a = (await call('POST', '/record/download', { url: 'http://127.0.0.1:' + slow.address().port + '/a.mkv', title: 'First', ext: 'mkv' })).j;
  const b = (await call('POST', '/record/download', { url: 'http://127.0.0.1:' + slow.address().port + '/b.mkv', title: 'Second', ext: 'mkv' })).j;
  await until(() => false, 400);
  const byId = async (i) => (await call('GET', '/record/list')).j.recs.filter((y) => y.id === i)[0];
  let xa = await byId(a.id), xb = await byId(b.id);
  ok('one download at a time: the second waits, saying so', xa.status === 'recording' && !xa.waiting && xb.status === 'recording' && xb.waiting === true, JSON.stringify([xa, xb]));
  await call('POST', '/record/stop', { id: a.id });
  ok('...and starts when the first is stopped', await until(() => false, 300) || (await byId(b.id)).waiting === false, JSON.stringify(await byId(b.id)));
  await call('POST', '/record/stop', { id: b.id });

  // A box's shared Movies folder (TIVIBRO_DRIVES media): Android takes only video files there, so the unfinished file ends in .mkv.
  const movies = path.join(tmp, 'Movies'); fs.mkdirSync(movies);
  process.env.TIVIBRO_DRIVES = JSON.stringify([{ dir: movies, name: 'Internal shared storage · Movies', media: true }]);
  r = await call('POST', '/record/download', { url: 'http://127.0.0.1:' + slow.address().port + '/slow.mkv', title: 'Slow', ext: 'mkv' });
  await until(() => false, 400);
  const mparts = fs.readdirSync(path.join(movies, 'TiviBro Recordings'));
  ok('on a box\'s Movies folder the unfinished file is a video file (.part.mkv)', mparts.length === 1 && /^\.\w+\.part\.mkv$/.test(mparts[0]), mparts.join());
  await call('POST', '/record/stop', { id: r.j.id });
  ok('...and cancelling it there leaves nothing', !fs.readdirSync(path.join(movies, 'TiviBro Recordings')).length);
  delete process.env.TIVIBRO_DRIVES;

  // Formatting: only the root agent may, and the helper says so (the drive here is a folder, not a USB disk).
  const fg = await call('GET', '/record/format');
  ok('formatting: the helper (not root) says it can\'t, and lists nothing', fg.code === 200 && fg.j.can === false && !fg.j.drives.length, JSON.stringify(fg));
  const fp = await call('POST', '/record/format', { name: 'sda', fs: 'exfat' });
  ok('...and refuses to format, saying a rooted TV is needed', fp.code === 409 && /rooted TV/.test(fp.j.error), JSON.stringify(fp));

  R._reset(); srv.close(); slow.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fail) { console.log(fail + ' download test(s) failed'); process.exit(1); }
  console.log('all download tests passed');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
