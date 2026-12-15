/* A live channel whose link has no media ending and answers with an HLS playlist (issue #425: a Slovak forwarder's
   get.php?x=JOJP).  The MPEG-TS player gets nothing from it; TiviBro then looks at what the link sends, sees a
   playlist and plays it as HLS, instead of retrying MPEG-TS eight times and giving up.  Needs ffmpeg.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/php-hls.js */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('SKIP no ffmpeg'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phphls-'));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=f=440', '-t', '40',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '50', '-c:a', 'aac', '-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'event', '-hls_segment_filename', 'seg%03d.ts', 'media.m3u8'], { cwd: dir });
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0];
    if (u === '/list.m3u') { r.writeHead(200); return r.end('#EXTM3U\n#EXTINF:-1 group-title="SK",JOJ Plus FHD\nhttp://127.0.0.1:' + srv.address().port + '/sktv-forwarders/get.php?x=JOJP\n'); }
    // The forwarder: an HLS playlist under a .php link, said to be HTML as such scripts often do.
    if (u === '/sktv-forwarders/get.php') { r.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' }); return r.end(fs.readFileSync(path.join(dir, 'media.m3u8'), 'utf8').replace(/^seg/gm, 'http://127.0.0.1:' + srv.address().port + '/seg')); }
    fs.readFile(path.join(dir, path.basename(u)), (e, d) => { r.writeHead(e ? 404 : 200, { 'Access-Control-Allow-Origin': '*' }); r.end(e ? '' : d); });
  });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  const SET = { meter: 'off', playlists: [{ id: 'f1', name: 'Fwd', type: 'm3u', m3u: 'http://127.0.0.1:' + srv.address().port + '/list.m3u' }], active: 'f1' };
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('k')) { localStorage.clear(); localStorage.setItem('tivibro.settings', s); sessionStorage.setItem('k', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); }, [JSON.stringify(SET)]);
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 });
    await page.evaluate(() => Views.startChannel(Library.data.channels[0], false, () => Views.goFull()));
    await page.waitForTimeout(15000);
    const st = await page.evaluate(() => ({ t: document.querySelector('video').currentTime, log: Log.lines().filter(l => /HLS playlist|Start "|Gave up|Playing after/.test(l)) }));
    ok('it looked at the link and found a playlist', st.log.some(l => /answers with an HLS playlist/.test(l)), st.log);
    ok('and plays it as HLS', st.t > 3 && st.log.some(l => /hls engine/.test(l)), st);
    ok('no giving up', !st.log.some(l => /Gave up/.test(l)), st.log);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e.message); }
  await b.close(); srv.close();
  console.log(fails ? fails + ' failures' : 'all forwarder checks passed');
  process.exit(fails ? 1 : 0);
})();
