/* The TV app as the Android app's TV face runs it (android/tv, still off in releases): the helper started as
   service/android.js and found through window.TiviBroAndroid (net.js android()), and the remote's buttons sent in as
   webOS key codes the way TvActivity.kt does it.  The Android pieces themselves are checked on a box; this checks
   the page's half.
     npm run serve &                     (the dev relay holds 47811, so the Android helper takes the next port)
     node tests/soak/android-tv.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
// The key snippet TvActivity.kt sends, read from it, so the two can't drift apart.
const kt = fs.readFileSync(path.join(__dirname, '../../android/tv/src/main/java/app/tivibro/tv/TvActivity.kt'), 'utf8');
const snippet = (/"\(function\(c,t\)\{([\s\S]*?)\}\)\(\$code,'\$type'\)"/.exec(kt.replace(/"\s*\+\s*"/g, '')) || [])[1];

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-android-'));
  const helper = cp.spawn(process.execPath, [path.join(__dirname, '../../service/android.js')], { env: Object.assign({}, process.env, { TIVIBRO_DATA: data }), stdio: 'ignore' });
  const ready = path.join(data, 'helper-ready.json');
  for (let i = 0; i < 40 && !fs.existsSync(ready); i++) await new Promise((r) => setTimeout(r, 250));
  const info = fs.existsSync(ready) ? fs.readFileSync(ready, 'utf8') : '';
  ok('android.js writes where it listens, with the control key', /"port":\d+/.test(info) && /"ctl":"[0-9a-f]{32}"/.test(info), info);
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  // The app's bridge as TvActivity gives it; no development relay, so the Android path is the one taken.
  await page.addInitScript((j) => {
    try { localStorage.removeItem('tivibro.devRelay'); } catch (e) {}
    window.__started = 0;
    window.TiviBroAndroid = { startHelper: () => { window.__started++; }, helperInfo: () => j, version: () => 'test', exit: () => {} };
  }, info);
  try {
    await page.goto(APP);
    await page.waitForFunction(() => window.Net && Net.port, null, { timeout: 60000 }).catch(() => {});
    const port = await page.evaluate(() => Net.port);
    ok('the page asks the app to start the helper', (await page.evaluate(() => window.__started)) >= 1);
    ok('...and uses the port it says', port === JSON.parse(info).port, port + ' vs ' + info);
    ok('the log says the Android app started it', await page.evaluate(() => Log.lines().some((l) => /started by the Android app/.test(String(l.msg || l)))));
    ok('the key snippet is found in TvActivity.kt', !!snippet);
    // Back and Red, sent the way TvActivity sends them, reach the app as its own buttons.
    const press = (code) => page.evaluate(({ s, c }) => { (new Function('c', 't', s))(c, 'keydown'); }, { s: snippet, c: code });
    await press(461);
    ok('Back (461) reaches the app as back', await page.evaluate(() => UI.isDown('back')));
    await press(403);
    ok('Red (403) reaches the app as red', await page.evaluate(() => UI.isDown('red')));
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); helper.kill();
  console.log(fails ? fails + ' failed' : 'all Android TV face checks passed');
  process.exit(fails ? 1 : 0);
})();
