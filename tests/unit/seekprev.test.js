// Seek previews end to end (service/seekprev.js), with the real ffmpeg on this computer (TIVIBRO_FFMPEG, default
// /usr/local/bin/ffmpeg): a 60 s H.264 MKV with a keyframe every 2 s served with Range, a picture at 37 s through
// the helper (a JPEG of the asked width), the same again from memory, the key, a missing file (204), and the
// app's link reading (app/js/seekprev.js source()).  Skipped when there is no ffmpeg with an mjpeg encoder.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };

// The app's side first: which link the pictures are made from.
const ctx = { Store: { settings: {} }, Net: { unwrap: (u) => { const m = /^http:\/\/127\.0\.0\.1:\d+\/x\/(https?)\/(.*)$/.exec(u); return m ? m[1] + '://' + m[2] : u; } }, U: {}, document: {}, Log: { info() {} } };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/seekprev.js'), 'utf8') + ';this.SeekPrev = SeekPrev;', ctx);
const S = ctx.SeekPrev;
ok('a plain movie link is used as it is', S._source('https://cdn.example/movie/1.mkv') === 'https://cdn.example/movie/1.mkv');
ok('the relay gives back the link inside', S._source('http://127.0.0.1:47811/x/https/cdn.example/movie/1.mkv') === 'https://cdn.example/movie/1.mkv');
ok('the converter\'s stream gives its u=', S._source('http://127.0.0.1:47811/convert/' + 'a'.repeat(32) + '/movie.mkv?u=' + encodeURIComponent('https://cdn.example/a.mkv') + '&t=0') === 'https://cdn.example/a.mkv');
ok('HLS gets no pictures', S._source('https://cdn.example/a/index.m3u8') === '');
ok('setting: Automatic unless On or Off', S.setting() === 'auto');
// Plex (Bob: a server with preview pictures off showed broken pictures in Chapters): the server's pictures when it
// has them; else the file as it plays through the helper's door, with Plex's chapters; nothing for a converted one.
ctx.Net.port = 47811; ctx.Net.active = true; ctx.Convert = { ensureKey: () => new Promise(() => {}) }; ctx.setTimeout = () => 0; ctx.clearTimeout = () => {};
const pch = [{ s: 0, e: 5, t: 'Intro' }, { s: 5, e: 5026, t: 'Chapter 2' }, { s: 5026, e: 5100, t: 'Credits' }];
S.start({ plex: true, id: 'plex:s:1', chapters: pch, pics: (t) => 'pic' + t }, 'http://127.0.0.1:47811/door/k/library/parts/7/1/file.mkv');
ok('Plex with its own pictures: those', S._movie().own(10) === 'pic10' && S._movie().chapters.length === 3);
S.start({ plex: true, id: 'plex:s:1', chapters: pch }, 'http://127.0.0.1:47811/door/k/library/parts/7/1/file.mkv');
ok('Plex without them: the file through the helper, with Plex\'s chapters', S._movie().u === 'http://127.0.0.1:47811/door/k/library/parts/7/1/file.mkv' && !S._movie().own && S._movie().chapters.length === 3 && !S._movie().noPics);
S.start({ plex: true, id: 'plex:s:1', chapters: pch, serverConvert: true }, 'http://127.0.0.1:47811/door/k/video/:/transcode/universal/start.m3u8?x=1');
ok('converted by the server: chapters, no pictures (no broken ones)', S._movie().noPics && S._movie().chapters.length === 3 && !S._allowed());
S.stop(); delete ctx.Convert; ctx.Net.port = 0;

// Chapters as ffmpeg prints them (service/seekprev.js parseChapters), and which of them skipper.js treats as an intro.
const SP = require('../../service/seekprev.js');
const ch = SP.parseChapters('  Chapters:\n    Chapter #0:0: start 0.000000, end 95.500000\n      Metadata:\n        title           : Opening Credits\n    Chapter #0:1: start 95.500000, end 2400.000000\n      Metadata:\n        title           : Chapter 2\n    Chapter #0:2: start 2400.000000, end 2520.000000\n    Chapter #0:3: start 2520.000000, end 2600.000000\n      Metadata:\n        title           : End Credits\n  Stream #0:0: Video: h264\n      Metadata:\n        title           : not a chapter\n');
ok('four chapters with their times and titles', ch.length === 4 && ch[0].t === 'Opening Credits' && ch[0].e === 95.5 && ch[2].t === '' && ch[3].t === 'End Credits', ch);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/skipper.js'), 'utf8') + ';this.Skipper = Skipper;', ctx);
const K = ctx.Skipper._test;
ok('an Opening Credits chapter is an intro, while it plays', !!K.introAt(ch, 30) && !K.introAt(ch, 94) && !K.introAt(ch, 200));
ok('Recap and Previously on count, a plain chapter and Credits do not', K.INTRO.test('Recap') && K.INTRO.test('Previously on') && !K.INTRO.test('Chapter 2') && !K.INTRO.test('End Credits'));
ok('the credits are found by name', K.CREDITS.test('End Credits') && K.CREDITS.test('Closing') && !K.CREDITS.test('Chapter 12'));

const FF = process.env.TIVIBRO_FFMPEG || '/usr/local/bin/ffmpeg';
const enc = (() => { try { return String(cp.execFileSync(FF, ['-hide_banner', '-encoders'], { stdio: ['ignore', 'pipe', 'ignore'] })); } catch (e) { return ''; } })();
if (!/ mjpeg /.test(enc)) { console.log('SKIP the service part: no ffmpeg with an mjpeg encoder at ' + FF); process.exit(fail ? 1 : 0); }
process.env.TIVIBRO_FFMPEG = FF;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-seekprev-'));
process.env.TIVIBRO_KV_DIR = path.join(tmp, 'store');
const MKV = path.join(tmp, 'movie.mkv');
const vcodec = / libx264 /.test(enc) ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '50'] : ['-c:v', 'mpeg4', '-g', '50'];
cp.execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25:duration=60'].concat(vcodec, [MKV]));
const file = fs.readFileSync(MKV);
let reads = 0;
const src = http.createServer((q, s) => {
  if (q.url !== '/movie.mkv') { s.writeHead(404); return s.end(); }
  const r = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), start = r ? +r[1] : 0, end = r && r[2] ? +r[2] : file.length - 1;
  reads++;
  s.writeHead(r ? 206 : 200, Object.assign({ 'Content-Type': 'video/x-matroska', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 }, r ? { 'Content-Range': 'bytes ' + start + '-' + end + '/' + file.length } : {}));
  s.end(file.subarray(start, end + 1));
});
const proxy = require('../../service/proxy.js'), Convert = require('../../service/convert.js');
const relay = proxy.create({ ctl: 'secret' });
const get = (port, p) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: p }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => res({ status: r.statusCode, type: r.headers['content-type'], body: Buffer.concat(c) })); }).on('error', rej));
const dims = (buf) => { const f = path.join(tmp, 'p.jpg'); fs.writeFileSync(f, buf); try { return String(cp.execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width', '-of', 'csv=p=0', f])).trim(); } catch (e) { return ''; } };

(async () => {
  await new Promise((r) => src.listen(0, '127.0.0.1', r));
  await new Promise((r) => relay.server.listen(0, '127.0.0.1', r));
  const hp = relay.server.address().port, sp = src.address().port, key = Convert.key, u = encodeURIComponent('http://127.0.0.1:' + sp + '/movie.mkv');
  const st = JSON.parse((await get(hp, '/preview/' + key + '/status')).body);
  ok('status: this ffmpeg can make pictures', st.ok === true, st);
  ok('a wrong key is turned away', (await get(hp, '/preview/' + 'b'.repeat(32) + '/frame.jpg?u=' + u + '&t=10')).status === 403);
  let t0 = Date.now(), r = await get(hp, '/preview/' + key + '/frame.jpg?u=' + u + '&t=37&w=320'), ms = Date.now() - t0;
  ok('a picture at 37 s: a JPEG', r.status === 200 && r.type === 'image/jpeg' && r.body[0] === 0xff && r.body[1] === 0xd8, { s: r.status, t: r.type });
  ok('320 pixels wide', dims(r.body) === 'mjpeg,320', dims(r.body));
  ok('small (under 40 KB)', r.body.length < 40000, r.body.length);
  const before = reads; t0 = Date.now(); const again = await get(hp, '/preview/' + key + '/frame.jpg?u=' + u + '&t=37&w=320');
  ok('the same picture again comes from memory: nothing read from the source', again.status === 200 && reads === before && Date.now() - t0 < 300, { reads: reads - before });
  // The piece cache: a second picture elsewhere reads only around its keyframe, not the start and the index again.
  const BC = require('../../service/blockcache.js');
  const r0 = reads; t0 = Date.now();
  const second = await get(hp, '/preview/' + key + '/frame.jpg?u=' + u + '&t=12&w=320');
  const st2 = BC.stats();
  ok('a second picture: a JPEG, with the movie read through the piece cache', second.status === 200 && second.body[0] === 0xff && st2.pieces > 0 && st2.reads > 0, st2);
  ok('...asking the source only a few times (' + (reads - r0) + ')', reads - r0 <= 3, reads - r0);
  ok('...and keeping no more than 16 MB', st2.bytes <= 16 << 20, st2.bytes);
  const lean = await get(hp, '/preview/' + key + '/frame.jpg?u=' + u + '&t=50&w=320&l=1');
  ok('a TV short of memory: the cache shrinks to 4 MB at most', lean.status === 200 && BC.stats().bytes <= 4 << 20, BC.stats());
  const miss = await get(hp, '/preview/' + key + '/frame.jpg?u=' + encodeURIComponent('http://127.0.0.1:' + sp + '/none.mkv') + '&t=5');
  ok('a file that isn\'t there: no picture (204)', miss.status === 204, miss.status);
  console.log('  (first picture in ' + ms + ' ms)');
  relay.server.close(); src.close();
  console.log(fail ? fail + ' FAILED' : 'all seek preview checks passed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
