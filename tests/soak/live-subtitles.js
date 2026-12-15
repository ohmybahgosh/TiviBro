/* Subtitles on live HLS channels (issue #423): with Settings > Audio and subtitles > Subtitles automatically on, a
   channel's subtitles turn on on every channel, not only the first (hls.js reuses the video's text tracks, so the
   second channel's tracks never "appear").  A channel whose subtitles you switched in its Subtitles menu keeps that
   the next time.  Needs ffmpeg (makes a short HLS stream with WebVTT subtitles).
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/live-subtitles.js */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('SKIP no ffmpeg'); return; }
  // A minute of picture, sound and English WebVTT subtitles as HLS, its subtitles not on by default.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'livesubs-'));
  fs.writeFileSync(path.join(dir, 's.srt'), '1\n00:00:00,500 --> 00:00:59,000\nHello subtitle line\n');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=f=440', '-i', 's.srt', '-t', '30',
    '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '50', '-c:a', 'aac', '-c:s', 'webvtt', '-f', 'hls', '-hls_time', '4',
    '-hls_playlist_type', 'event', '-master_pl_name', 'master.m3u8', '-var_stream_map', 'v:0,a:0,s:0,sgroup:subs,language:eng', '-hls_segment_filename', 'seg%v_%03d.ts', 'out%v.m3u8'], { cwd: dir });
  const srv = http.createServer((q, r) => {
    const f = path.join(dir, path.basename(decodeURIComponent(q.url.split('?')[0])));
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Access-Control-Allow-Origin': '*' }); r.end(e ? '' : d); });
  });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const abs = (f, rx) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(dir, f), 'utf8').replace(rx, (m) => base + m));
  abs('out0.m3u8', /^seg\S+/gm); abs('out0_vtt.m3u8', /^out\S+\.vtt/gm);
  const master = fs.readFileSync(path.join(dir, 'master.m3u8'), 'utf8').replace('DEFAULT=YES', 'DEFAULT=NO,AUTOSELECT=NO').replace(/URI="(out0_vtt\.m3u8)"/, 'URI="' + base + '$1"').replace(/^out0\.m3u8/m, base + 'out0.m3u8');

  const SET = { meter: 'off', format: 'm3u8', autoSubs: true, subsLang: 'en', playlists: [{ id: 'p1', name: 'Demo', type: 'xtream', server: 'http://127.0.0.1:8077', user: 'demo', pass: 'demo', providerEpg: 'short', epgDays: 1 }], active: 'p1' };
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('k')) { localStorage.clear(); localStorage.setItem('tivibro.settings', s); sessionStorage.setItem('k', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); }, [JSON.stringify(SET)]);
  await page.route(/\/live\/[^/]+\/[^/]+\/\d+\.m3u8/, r => r.fulfill({ status: 200, contentType: 'application/vnd.apple.mpegurl', body: master }));
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 3, null, { timeout: 30000 });
    const modes = () => page.evaluate(() => [...document.querySelector('video').textTracks].filter(t => t.kind === 'subtitles').map(t => t.mode).join());
    const play = async (i) => { await page.evaluate(i => Views.startChannel(Library.data.channels[i], false, () => Views.goFull()), i); await page.waitForTimeout(5000); return modes(); };
    ok('the first channel: its English subtitles on', await play(0) === 'showing', await modes());
    ok('the second channel too', await play(1) === 'showing', await modes());
    ok('and the third', await play(2) === 'showing', await modes());
    await page.evaluate(() => Views.showText(null)); await page.waitForTimeout(300);
    await play(1);
    ok('a channel whose subtitles you turned off stays off', await play(2) === 'disabled', await modes());
    ok('another channel still has them on', await play(0) === 'showing', await modes());
    const lines = await page.evaluate(() => Log.lines().filter(l => /Subtitles in this stream/.test(l)));
    ok('the log says what each channel had and why', lines.some(l => /turned on$/.test(l)) && lines.some(l => /left off, as last chosen here/.test(l)), lines);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e.message); }
  await b.close(); srv.close();
  console.log(fails ? fails + ' failures' : 'all live subtitle checks passed');
  process.exit(fails ? 1 : 0);
})();
