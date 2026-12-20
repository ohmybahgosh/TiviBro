/* Memory while a live HLS channel plays on TiviBro's player for a long time (issues #468, #471: a 1.3 GB TV closed
   after minutes to hours on HLS channels, the page at 150 to 270 MB).  A live HLS stream from ffmpeg (720p, about
   4 Mbps, 4 s pieces, a sliding playlist) plays fullscreen; every 30 s the page's process size, the JS heap and how
   much video the player holds (behind and ahead) are written down.  The check: after the first two minutes the
   page grows by less than GROW_MB (default 40) over the second half (Chromium's own media memory settles in the first
   five minutes or so: about 230 to 380 MB here, then flat), and the player holds no more than about a minute of video.
   MEMSAFE=on plays it as a 1 GB TV does (Memory-safe playback).  MINUTES (default 20) sets the length.  Needs ffmpeg.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/hls-memory.js */
'use strict';
const { chromium } = require('playwright');
const { spawn, execFileSync, execSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const MINUTES = +process.env.MINUTES || 20, GROW_MB = +process.env.GROW_MB || 40;
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 600) : '')); if (!c) fails++; };
// The page's processes (renderer), in MB, as the TV's memory reading sees the web app.
const rss = () => { try { return +execSync("ps -eo rss,args | grep -- '--type=renderer' | grep -v grep | awk '{s+=$1} END {print int(s/1024)}'").toString().trim(); } catch (e) { return 0; } };
(async () => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('SKIP no ffmpeg'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hlsmem-'));
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-re', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25', '-f', 'lavfi', '-i', 'sine=f=440',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '4M', '-maxrate', '4M', '-bufsize', '8M', '-g', '50', '-c:a', 'aac', '-b:a', '128k',
    '-f', 'hls', '-hls_time', '4', '-hls_list_size', '6', '-hls_flags', 'delete_segments', path.join(dir, 'live.m3u8')], { stdio: 'inherit' });
  const srv = http.createServer((q, r) => {
    const h = { 'Access-Control-Allow-Origin': '*' };
    if (/\.m3u$/.test(q.url)) { r.writeHead(200, h); return r.end('#EXTM3U\n#EXTINF:-1 group-title="Test",HLS memory\nhttp://127.0.0.1:' + srv.address().port + '/live.m3u8\n'); }
    const f = path.join(dir, path.basename(q.url.split('?')[0]));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404, h); return r.end(); } r.writeHead(200, Object.assign(h, { 'Content-Type': /m3u8$/.test(f) ? 'application/vnd.apple.mpegurl' : 'video/mp2t' })); r.end(b); });
  });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  while (!fs.existsSync(path.join(dir, 'live.m3u8'))) await new Promise(f => setTimeout(f, 500));
  await new Promise(f => setTimeout(f, 9000));                  // a few pieces in the playlist first
  const SET = { meter: 'off', engine: 'hls', memSafe: process.env.MEMSAFE || 'auto', playlists: [{ id: 'h1', name: 'Hls', type: 'm3u', m3u: 'http://127.0.0.1:' + srv.address().port + '/pl.m3u' }], active: 'h1' };
  const b = await chromium.launch({ args: ['--js-flags=--expose-gc'] }), page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('k')) { localStorage.clear(); localStorage.setItem('tivibro.settings', s); sessionStorage.setItem('k', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); }, [JSON.stringify(SET)]);
  const samples = [];
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 });
    await page.evaluate(() => Views.startChannel(Library.data.channels[0], false, () => Views.goFull()));
    const t0 = Date.now();
    while (Date.now() - t0 < MINUTES * 60000) {
      await page.waitForTimeout(30000);
      await page.evaluate(() => { if (window.gc) window.gc(); });
      const m = (await cdp.send('Performance.getMetrics')).metrics, g = k => (m.find(x => x.name === k) || {}).value || 0;
      const v = await page.evaluate(() => {
        const el = document.querySelector('video'), b2 = el.buffered, t = el.currentTime;
        let behind = 0, ahead = 0;
        for (let i = 0; i < b2.length; i++) { behind += Math.max(0, Math.min(b2.end(i), t) - b2.start(i)); ahead += Math.max(0, b2.end(i) - Math.max(b2.start(i), t)); }
        return { t: Math.round(t), behind: Math.round(behind), ahead: Math.round(ahead), state: Player.state, engine: Player.engine };
      });
      const s = { min: +((Date.now() - t0) / 60000).toFixed(1), rss: rss(), heap: Math.round(g('JSHeapUsedSize') / 1048576), nodes: g('Nodes'), ...v };
      samples.push(s); console.log(JSON.stringify(s));
    }
    const settled = samples.filter(s => s.min >= MINUTES / 2), first = settled[0], last = settled[settled.length - 1];
    ok('played all the way', last.t > (MINUTES - 1) * 60 && last.state === 'playing', last);
    ok('the page grew by less than ' + GROW_MB + ' MB over the second half', last.rss - Math.min.apply(null, settled.map(s => s.rss)) < GROW_MB, { from: first.rss, to: last.rss, peak: Math.max.apply(null, settled.map(s => s.rss)) });
    ok('the JS heap stayed flat (under 15 MB growth)', last.heap - first.heap < 15, { from: first.heap, to: last.heap });
    ok('the player holds about a minute of video at most', settled.every(s => s.behind + s.ahead <= 75), settled.map(s => s.behind + '+' + s.ahead));
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e.message); }
  await b.close(); srv.close(); ff.kill('SIGKILL');
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? fails + ' failures' : 'all HLS memory checks passed');
  process.exit(fails ? 1 : 0);
})();
