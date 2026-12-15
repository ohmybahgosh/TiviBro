/* A live channel with a keyframe only every 10 seconds (issue #346) on TiviBro's player: cleaning up what was played
   must not take the pictures about to be shown with it, so it plays for a minute and a half without a hole to hop.
   Before the fix: a hop before every keyframe, and after four the switch to the TV's player.  Needs ffmpeg.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/long-gop.js */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('SKIP no ffmpeg'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'longgop-')), file = path.join(dir, 'gop.ts');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=f=440', '-t', '120',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '250', '-keyint_min', '250', '-sc_threshold', '0', '-bf', '0', '-b:v', '1M', '-c:a', 'aac', '-f', 'mpegts', file]);
  const buf = fs.readFileSync(file), rate = buf.length / 120;
  // The file as a live channel: 3 s at once, then in real time; and an M3U list with it.
  const srv = http.createServer((q, r) => {
    if (/\.m3u$/.test(q.url)) { r.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); return r.end('#EXTM3U\n#EXTINF:-1 group-title="Test",Long GOP\nhttp://127.0.0.1:' + srv.address().port + '/gop.ts\n'); }
    r.writeHead(200, { 'Content-Type': 'video/mp2t' });
    let pos = 0; const t0 = Date.now();
    const tick = () => {
      const want = Math.min(buf.length, Math.floor(rate * 3 + (Date.now() - t0) / 1000 * rate)), end = want - want % 188;
      if (end > pos) { r.write(buf.slice(pos, end)); pos = end; }
      if (pos >= buf.length - 188) return r.end();
      setTimeout(tick, 50);
    };
    tick(); q.on('close', () => { pos = buf.length; });
  });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  const SET = { meter: 'off', engine: 'ts', playlists: [{ id: 'g1', name: 'Gop', type: 'm3u', m3u: 'http://127.0.0.1:' + srv.address().port + '/pl.m3u' }], active: 'g1' };
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('k')) { localStorage.clear(); localStorage.setItem('tivibro.settings', s); sessionStorage.setItem('k', '1'); } localStorage.setItem('tivibro.devRelay', '47811'); }, [JSON.stringify(SET)]);
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 });
    await page.evaluate(() => Views.startChannel(Library.data.channels[0], false, () => Views.goFull()));
    await page.waitForTimeout(90000);
    const st = await page.evaluate(() => ({ t: document.querySelector('video').currentTime, log: Log.lines().filter(l => /Hopped|switching to the TV|own player|Start "/.test(l)) }));
    ok('played on for a minute and a half', st.t > 80, st.t);
    ok('no hole to hop before a keyframe', !st.log.some(l => /Hopped/.test(l)), st.log);
    ok('still on TiviBro\'s player', !st.log.some(l => /native engine/.test(l)), st.log);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('ran to the end', false, e.message); }
  await b.close(); srv.close();
  console.log(fails ? fails + ' failures' : 'all long-GOP checks passed');
  process.exit(fails ? 1 : 0);
})();
