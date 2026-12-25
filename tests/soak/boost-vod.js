/* Dialogue boost turned on while a movie plays (discussion #500): the movie goes on from where it was, through the
   converter, and subtitles downloaded for it stay on.  In the real app on a pretend 2022 TV, with the movie's sound
   AAC (the TV plays it as it is until the boost asks for the converter).  As in convert-audio.js, the <video>
   element is stood in for (headless Chromium can't decode H.264), and the decisions, links and times are checked.
     node tests/mock/mock_provider.js &                       (on :8077)
     TIVIBRO_FFMPEG=/usr/local/bin/ffmpeg npm run serve &     (app on :8078, dev helper on :47811)
     node tests/soak/boost-vod.js */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const FF = process.env.TIVIBRO_FFMPEG || '/usr/local/bin/ffmpeg';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 400) : '')); if (!c) fails++; };

// The movie: 60 s of H.264 with stereo AAC, from a Range-capable "provider".
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-soak-boost-'));
const MKV = path.join(tmp, 'aac.mkv');
cp.execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=60', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=60',
  '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '25', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-metadata:s:a:0', 'language=eng', MKV]);
const file = fs.readFileSync(MKV);
const server = http.createServer((q, s) => {
  if (!/^\/movie\/u\/p\/9002\.mkv/.test(q.url)) { s.writeHead(404); return s.end(); }
  const r = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = r ? +r[1] : 0, b = r && r[2] ? Math.min(+r[2], file.length - 1) : file.length - 1;
  s.writeHead(r ? 206 : 200, Object.assign({ 'Content-Type': 'video/x-matroska', 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1 }, r ? { 'Content-Range': 'bytes ' + a + '-' + b + '/' + file.length } : {}));
  s.end(file.subarray(a, b + 1));
});
const SRT = '1\n00:00:01,000 --> 00:00:59,000\nA line that stays on the whole movie\n';

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const MOVIE = 'http://127.0.0.1:' + server.address().port + '/movie/u/p/9002.mkv';
  const b = await chromium.launch();
  try {
    const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(R.init({ time: Date.now() })[0]);
    await page.goto(APP);
    const ev = (f, a) => page.evaluate(f, a);
    await page.waitForFunction(() => window.Library && Library.count() > 0 && Net.port, null, { timeout: 60000 });
    const st = await ev(() => Convert.status(true));
    if (st.state !== 'ready') { ok('the dev helper has a converter (start it with TIVIBRO_FFMPEG=' + FF + ')', false, st); throw new Error('no converter'); }

    // A 2022 C2 and a stand-in <video> whose clock the test moves; a new src starts its clock at 0.
    await ev(() => {
      Caps._model('OLED65C2PUA');
      Store.settings.convertAudio = 'auto'; Store.settings.audioLang = ''; Dialog.set('off', false, false);
      var v = document.getElementById('video'), T = 0;
      window.__loads = [];
      v.addEventListener('error', function (e) { e.stopImmediatePropagation(); }, true);
      [['readyState', 4], ['paused', false], ['ended', false], ['seeking', false], ['duration', 60], ['videoWidth', 320], ['videoHeight', 180]].forEach(function (p) {
        Object.defineProperty(v, p[0], { get: function () { return p[1]; }, configurable: true });
      });
      Object.defineProperty(v, 'currentTime', { get: function () { return T; }, set: function (x) { T = +x; }, configurable: true });
      Object.defineProperty(v, 'buffered', { get: function () { return { length: 1, start: function () { return 0; }, end: function () { return T + 30; } }; }, configurable: true });
      v.play = function () { return Promise.resolve(); };
      v.pause = function () {};
      v.load = function () { window.__loads.push(v.getAttribute('src') || ''); T = 0; };
      window.__tick = setInterval(function () { T += 0.5; }, 500);
    });

    // 1. The movie plays as it is (AAC), from 0.
    await ev((u) => Views.playVod({ id: 'soak-boost', title: 'Boost soak movie', sub: '', item: { ext: 'mkv' } }, u, 0, function () {}), MOVIE);
    await page.waitForFunction(() => (document.getElementById('video').getAttribute('src') || '').indexOf('/9002.mkv') >= 0, null, { timeout: 20000 }).catch(() => {});
    const a0 = await ev(() => ({ src: document.getElementById('video').getAttribute('src') || '', conv: Player.converting }));
    ok('AAC: the movie plays as it is, not converted', !a0.conv && a0.src.indexOf('/convert/') < 0, a0);

    // 2. Subtitles downloaded for it (the same path as a file from the phone or OpenSubtitles), and it plays on.
    await page.waitForTimeout(1500);
    const added = await ev((t) => { try { return Subs.addText('Boost soak movie.en.srt', t).label; } catch (e) { return 'error: ' + e.message; } }, SRT);
    ok('downloaded subtitles are on', !/^error/.test(added), added);
    await ev(() => { document.getElementById('video').currentTime = 20; });
    await page.waitForTimeout(1200);
    const before = await ev(() => Player.position);
    ok('the movie is about 20 s in', before >= 20 && before < 23, before);

    // 3. Dialogue boost on, as the phone or the Sound menu does it: the converter takes over from there.
    await ev(() => { Dialog.set('high', null, null); Views.soundChanged(); });
    await page.waitForFunction(() => /\/convert\//.test(document.getElementById('video').getAttribute('src') || ''), null, { timeout: 20000 }).catch(() => {});
    const src1 = await ev(() => document.getElementById('video').getAttribute('src') || '');
    const t1 = +((/[?&]t=([\d.]+)/.exec(src1) || [])[1] || -1);
    ok('boost on: the movie goes through the converter', /\/convert\/[a-f0-9]{32}\//.test(src1), src1);
    ok('...from where it was, not from 0', t1 >= 19 && t1 < 25, src1);
    await page.waitForTimeout(1500);
    const p1 = await ev(() => Player.position);
    ok('the time shown carries on from there', p1 >= 20 && p1 < 28, p1);
    const subs1 = await ev(() => [].filter.call(document.getElementById('video').textTracks, function (t) { return t.kind === 'subtitles'; }).map(function (t) { return t.label + ':' + t.mode; }));
    ok('the downloaded subtitles are still on', subs1.some((s) => s.indexOf(added + ':showing') === 0), subs1);

    // 4. Boost off again: back to the movie as it is, still from where it was, subtitles still on.
    await ev(() => { document.getElementById('video').currentTime = 10; });
    await page.waitForTimeout(1200);
    const mid = await ev(() => Player.position);
    await ev(() => { Dialog.set('off', null, null); Views.soundChanged(); });
    await page.waitForFunction(() => !/\/convert\//.test(document.getElementById('video').getAttribute('src') || ''), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const a2 = await ev(() => ({ src: document.getElementById('video').getAttribute('src') || '', conv: Player.converting, pos: Player.position }));
    ok('boost off: the movie as it is again', !a2.conv && a2.src.indexOf('/convert/') < 0, a2);
    ok('...from where it was', a2.pos >= mid - 1 && a2.pos < mid + 6, { mid: mid, a2: a2 });
    const subs2 = await ev(() => [].filter.call(document.getElementById('video').textTracks, function (t) { return t.kind === 'subtitles'; }).map(function (t) { return t.label + ':' + t.mode; }));
    ok('the downloaded subtitles are still on', subs2.some((s) => s.indexOf(added + ':showing') === 0), subs2);

    await ev(() => { Player.stop(); clearInterval(window.__tick); Dialog.set('off', false, false); });
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('no exception', false, e.stack); }
  await b.close();
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
