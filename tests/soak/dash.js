/* DASH channels (discussion #79): an .mpd plays in dash.js, loaded only when one is asked for, through the
   helper; a ClearKey channel from #KODIPROP gives the browser the keys in the playlist; when it can't play it
   says the channel is protected instead of reconnecting and blaming the provider.  The test streams are made here
   with ffmpeg (skipped without it).
     npm run serve &
     node tests/soak/dash.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const FF = process.env.TIVIBRO_FFMPEG || (fs.existsSync('/usr/local/bin/ffmpeg') ? '/usr/local/bin/ffmpeg' : 'ffmpeg');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
const KID = '0123456789abcdef0123456789abcdef', KEY = 'fedcba9876543210fedcba9876543210';

function make(dir, enc) {
  fs.mkdirSync(dir, { recursive: true });
  const a = ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '40',
    '-c:v', 'libx264', '-preset', 'veryfast', '-g', '50', '-keyint_min', '50', '-sc_threshold', '0', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k',
    '-f', 'dash', '-seg_duration', '2', '-use_template', '1', '-use_timeline', '0', '-adaptation_sets', 'id=0,streams=v id=1,streams=a'];
  if (enc) a.push('-format_options', 'encryption_scheme=cenc-aes-ctr:encryption_key=' + KEY + ':encryption_kid=' + KID);
  cp.execFileSync(FF, a.concat([path.join(dir, 'stream.mpd')]));
  if (enc) {   // ffmpeg doesn't write the ContentProtection a player looks for
    const kid = KID.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    /* enc 'wv': as many live channels are written (issue #201), only Widevine and PlayReady named, no ClearKey, though
       the playlist's licence is ClearKey. */
    const other = '<ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed" value="Widevine"/>\n<ContentProtection schemeIdUri="urn:uuid:9a04f079-9840-4286-ab92-e65be0885f95" value="MSPR 2.0"/>';
    const ck = enc === 'wv' ? other : '<ContentProtection schemeIdUri="urn:uuid:e2719d58-a985-b3c9-781a-b030af78d30e" value="ClearKey1.0"/>';
    // enc 'rep': written on each Representation only, as AWS MediaPackage does (issue #452).
    const f = path.join(dir, 'stream.mpd'), m = fs.readFileSync(f, 'utf8').replace(enc === 'rep' ? /(<AdaptationSet id="0"[^>]*>\s*<Representation[^>]*>)/ : /(<AdaptationSet id="0"[^>]*>)/, '$1\n<ContentProtection xmlns:cenc="urn:mpeg:cenc:2013" schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc" cenc:default_KID="' + kid + '"/>\n' + ck);
    fs.writeFileSync(f, m);
  }
}

(async () => {
  try { cp.execFileSync(FF, ['-version']); } catch (e) { console.log('SKIP no ffmpeg'); process.exit(0); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-dash-'));
  make(path.join(tmp, 'clear'), false); make(path.join(tmp, 'ck'), true); make(path.join(tmp, 'wv'), 'wv'); make(path.join(tmp, 'rep'), 'rep');
  let seenUA = '';
  let licAsked = 0, getAsked = 0;
  const srv = http.createServer((req, res) => {
    // A ClearKey licence server (license_type=clearkey with a license_key address, issue #185): answers the keys as JSON.
    if (/^\/cklic/.test(req.url) && req.method === 'POST') { licAsked++; req.resume(); res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); return res.end(JSON.stringify({ keys: [{ kty: 'oct', kid: 'ASNFZ4mrze8BI0VniavN7w', k: '_ty6mHZUMhD-3LqYdlQyEA' }], type: 'temporary' })); }
    // Key servers as IPTV playlists have them: one answering kid:key text, one refusing the standard POST and giving
    // its keys to a plain GET, as base64 of the key set.
    if (/^\/ckhex/.test(req.url) && req.method === 'POST') { licAsked++; req.resume(); res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' }); return res.end('0123456789abcdef0123456789abcdef:fedcba9876543210fedcba9876543210'); }
    if (/^\/ckget/.test(req.url)) { req.resume(); if (req.method !== 'GET') { res.writeHead(405, { 'Access-Control-Allow-Origin': '*' }); return res.end(); } getAsked++; res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end(Buffer.from(JSON.stringify({ keys: [{ kty: 'oct', kid: 'ASNFZ4mrze8BI0VniavN7w', k: '_ty6mHZUMhD-3LqYdlQyEA' }] })).toString('base64')); }
    // A provider refusing the manifest (an expired __hdnea__ token, issue #594).
    if (/^\/refused/.test(req.url)) { res.writeHead(403); return res.end(); }
    const f = path.join(tmp, decodeURIComponent(req.url.split('?')[0]).replace(/\.\./g, ''));
    if (/\.mpd$/.test(f)) seenUA = req.headers['user-agent'] || '';
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': /\.mpd$/.test(f) ? 'application/dash+xml' : 'video/mp4' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const BASE = 'http://127.0.0.1:' + srv.address().port;

  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const scripts = []; page.on('request', (r) => { if (/vendor\/dash/.test(r.url())) scripts.push(r.url()); });
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  try {
    await page.waitForFunction(() => window.Library && Library.count() > 0 && Net.port, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await ev(() => { window.__perr = ''; Player.on('state', (st, m) => { if (st === 'error') window.__perr = m || ''; }); });
    ok('dash.js is not loaded until a DASH channel plays', !scripts.length && !(await ev(() => !!window.dashjs)));

    // A clear DASH channel, with its own User-Agent (an M3U line's "|User-Agent=").
    await ev((u) => Player.play({ k: 'dash1', n: 'DASH Clear', url: u, dash: 1, ua: 'DashAgent/1' }), BASE + '/clear/stream.mpd');
    await page.waitForFunction(() => Player.playing, null, { timeout: 30000 }).catch(() => {});
    const a = await ev(() => ({ playing: Player.playing, engine: Player.engine, w: document.getElementById('video').videoWidth, t: document.getElementById('video').currentTime }));
    ok('a DASH channel plays in the DASH player', a.playing && a.engine === 'DASH player' && a.w === 640, JSON.stringify(a));
    ok('dash.js was loaded for it, once', scripts.length === 1, scripts.join(' '));
    ok('through the helper, with the channel\'s User-Agent', seenUA === 'DashAgent/1', seenUA);

    /* ClearKey: the keys written in the playlist (#KODIPROP license_key "kid:key") reach the browser's EME.
       (ffmpeg's encrypted DASH leaves out the per-segment encryption info, so this stream can't decode in any
       player: the check is that the licence is set up, and that the message says protected, not busy.) */
    let keyAsked = null;
    await ev(() => {
      const orig = navigator.requestMediaKeySystemAccess.bind(navigator);
      window.__ks = [];
      navigator.requestMediaKeySystemAccess = (ks, cfg) => { window.__ks.push(ks); return orig(ks, cfg); };
      const upd = MediaKeySession.prototype.update;
      window.__lic = null;
      MediaKeySession.prototype.update = function (r) { try { window.__lic = JSON.parse(new TextDecoder().decode(r)); } catch (e) { window.__lic = 'unreadable'; } return upd.call(this, r); };
    });
    await ev((u) => Player.play({ k: 'dash2', n: 'DASH ClearKey', url: u, dash: 1, drm: { type: 'clearkey', key: '0123456789abcdef0123456789abcdef:fedcba9876543210fedcba9876543210' } }), BASE + '/ck/stream.mpd');
    await page.waitForFunction(() => window.__lic, null, { timeout: 30000 }).catch(() => {});
    const c = await ev(() => ({ ks: window.__ks, lic: window.__lic, mk: !!document.getElementById('video').mediaKeys }));
    keyAsked = c.lic && c.lic.keys && c.lic.keys[0];
    ok('a ClearKey channel: the browser is asked for ClearKey', c.ks.indexOf('org.w3.clearkey') >= 0 && c.mk, JSON.stringify(c));
    ok('and given the playlist\'s key (kid and key in base64url)', keyAsked && keyAsked.kid === 'ASNFZ4mrze8BI0VniavN7w' && keyAsked.k === '_ty6mHZUMhD-3LqYdlQyEA', JSON.stringify(c.lic));

    // Issue #452: the protection written on each Representation, not the AdaptationSet: dash.js asked for no key at all.
    await ev(() => { window.__lic = null; window.__ks = []; });
    await ev((u) => Player.play({ k: 'dash2r', n: 'DASH ClearKey on the Representation', url: u, dash: 1, drm: { type: 'clearkey', key: '0123456789abcdef0123456789abcdef:fedcba9876543210fedcba9876543210' } }), BASE + '/rep/stream.mpd');
    await page.waitForFunction(() => window.__lic, null, { timeout: 30000 }).catch(() => {});
    const cr = await ev(() => ({ ks: window.__ks, lic: window.__lic }));
    ok('protection written only on the Representation: the playlist\'s key reaches the browser', cr.ks.indexOf('org.w3.clearkey') >= 0 && cr.lic && cr.lic.keys && cr.lic.keys[0].kid === 'ASNFZ4mrze8BI0VniavN7w', JSON.stringify(cr));

    // ClearKey from a licence server (issue #185): its address in license_key, asked through the helper.
    await ev(() => { window.__lic = null; });
    await ev((a) => Player.play({ k: 'dash2b', n: 'DASH ClearKey server', url: a.u, dash: 1, drm: { type: 'clearkey', key: a.lic } }), { u: BASE + '/ck/stream.mpd', lic: BASE + '/cklic?id=1132' });
    await page.waitForFunction(() => window.__lic, null, { timeout: 30000 }).catch(() => {});
    const cs = await ev(() => ({ lic: window.__lic, err: window.__perr }));
    ok('ClearKey from a licence server: asked, and its keys reach the browser', licAsked > 0 && cs.lic && cs.lic.keys && cs.lic.keys[0].kid === 'ASNFZ4mrze8BI0VniavN7w', JSON.stringify(cs) + ' asked ' + licAsked);
    // The same, on a stream that names only Widevine and PlayReady (issue #201): ClearKey is still what's asked for.
    await ev(() => { window.__lic = null; window.__perr = ''; window.__ks = []; });
    const asked0 = licAsked;
    await ev((a) => Player.play({ k: 'dash2c', n: 'DASH ClearKey, Widevine named', url: a.u, dash: 1, drm: { type: 'clearkey', key: a.lic } }), { u: BASE + '/wv/stream.mpd', lic: BASE + '/cklic?id=1133' });
    await page.waitForFunction(() => window.__lic || window.__perr, null, { timeout: 30000 }).catch(() => {});
    const cw = await ev(() => ({ lic: window.__lic, err: window.__perr, ks: window.__ks }));
    ok('a stream naming only Widevine: ClearKey from the playlist\'s licence server all the same', licAsked > asked0 && cw.lic && cw.lic.keys && cw.ks.indexOf('org.w3.clearkey') >= 0 && !/No license server/.test(cw.err), JSON.stringify(cw));
    // A key server answering kid:key text instead of the key set: read all the same.
    await ev(() => { window.__lic = null; window.__perr = ''; });
    await ev((a) => Player.play({ k: 'dash2d', n: 'DASH ClearKey, hex answer', url: a.u, dash: 1, drm: { type: 'clearkey', key: a.lic } }), { u: BASE + '/ck/stream.mpd', lic: BASE + '/ckhex?id=1' });
    await page.waitForFunction(() => window.__lic || window.__perr, null, { timeout: 30000 }).catch(() => {});
    const ch = await ev(() => ({ lic: window.__lic, err: window.__perr }));
    ok('a key server answering kid:key text: its keys reach the browser', ch.lic && ch.lic.keys && ch.lic.keys[0].kid === 'ASNFZ4mrze8BI0VniavN7w', JSON.stringify(ch));
    // A key server that refuses the standard POST: asked again with a plain GET, its base64 answer read.
    await ev(() => { window.__lic = null; window.__perr = ''; });
    await ev((a) => Player.play({ k: 'dash2e', n: 'DASH ClearKey, GET only', url: a.u, dash: 1, drm: { type: 'clearkey', key: a.lic } }), { u: BASE + '/ck/stream.mpd', lic: BASE + '/ckget?id=2' });
    await page.waitForFunction(() => window.__lic, null, { timeout: 40000 }).catch(() => {});
    const cg = await ev(() => ({ lic: window.__lic, err: window.__perr }));
    ok('a key server that only answers GET: asked once with GET, and its keys reach the browser', getAsked === 1 && cg.lic && cg.lic.keys && cg.lic.keys[0].kid === 'ASNFZ4mrze8BI0VniavN7w', JSON.stringify(cg) + ' GET ' + getAsked);
    // Widevine: a licence server from license_key, its User-Agent through the helper, its Content-Type to the browser.
    // ClearKey ids and keys already in base64 (issue #187), as some playlists write them: the same keys as the hex ones.
    const b64 = await ev(() => Player._dashProtection({ type: 'clearkey', key: 'ASNFZ4mrze8BI0VniavN7w==:/ty6mHZUMhD+3LqYdlQyEA==' }, { pl: null }));
    const hex = await ev(() => Player._dashProtection({ type: 'clearkey', key: '0123456789abcdef0123456789abcdef:fedcba9876543210fedcba9876543210' }, { pl: null }));
    ok('ClearKey keys written in base64 are the same keys as in hex', JSON.stringify(b64) === JSON.stringify(hex), JSON.stringify(b64));
    const wv = await ev(() => Player._dashProtection({ type: 'widevine', key: 'https://lic.example/wv?id=2|User-Agent=LicUA&Content-Type=application%2Foctet-stream&X-Custom-Data=t%3D1|R{SSM}|R' }, { pl: null }));
    const s = wv && wv['com.widevine.alpha'];
    ok('Widevine: the licence server goes through the helper with its User-Agent and own headers, and its Content-Type is sent', s && /^http:\/\/127\.0\.0\.1:\d+\/ua\/[A-Za-z0-9_-]+\/hd\/[A-Za-z0-9_-]+\/x\/https\/lic\.example\/wv\?id=2$/.test(s.serverURL) && JSON.parse(Buffer.from(/\/hd\/([A-Za-z0-9_-]+)/.exec(s.serverURL)[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()).H['X-Custom-Data'] === 't=1' && !s.httpRequestHeaders['X-Custom-Data'] && s.httpRequestHeaders && s.httpRequestHeaders['Content-Type'] === 'application/octet-stream' && !s.httpRequestHeaders['User-Agent'], JSON.stringify(wv));
    // A protected channel that doesn't play: it says it's protected (not "Provider busy").
    const logsBefore = await ev(() => Log.lines().length);
    await ev(() => { window.__perr = ''; });
    await ev((u) => Player.play({ k: 'dash3', n: 'DASH Wrong key', url: u, dash: 1, drm: { type: 'clearkey', key: '0123456789abcdef0123456789abcdef:00000000000000000000000000000000' } }), BASE + '/ck/stream.mpd');
    await page.waitForFunction(() => window.__perr, null, { timeout: 90000 }).catch(() => {});
    const w = await ev((n) => ({ state: Player.state, err: window.__perr, t: document.getElementById('video').currentTime, logs: Log.lines().slice(n).map((l) => l.msg || l).filter((l) => /busy|protected|DASH|licen/i.test(l)).slice(-4) }), logsBefore);
    ok('a protected channel that can\'t play: no "Provider busy", and says it\'s protected', !w.logs.some((l) => /busy/i.test(l)) && /protected \(ClearKey\)/.test(w.err), JSON.stringify(w));
    // A licence the playlist doesn't give at all.
    await ev(() => { window.__perr = ''; });
    await ev((u) => Player.play({ k: 'dash4', n: 'DASH No licence', url: u, dash: 1, drm: { type: 'clearkey', key: 'not-a-key' } }), BASE + '/ck/stream.mpd');
    await page.waitForTimeout(4000);
    const n = await ev(() => ({ state: Player.state, err: window.__perr }));
    ok('a licence it can\'t read: says the channel is protected', /protected \(ClearKey\)/.test(JSON.stringify(n)), JSON.stringify(n));
    // Issue #594: the helper's 127.0.0.1 in dash.js's message was the "error 127" said for a provider's 403.
    await ev(() => { window.__perr = ''; });
    await ev((u) => Player.play({ k: 'dash5', n: 'DASH Refused', url: u, dash: 1 }), BASE + '/refused/stream.mpd');
    await page.waitForFunction(() => window.__perr, null, { timeout: 90000 }).catch(() => {});
    const r = await ev(() => window.__perr);
    ok('#594: a refused manifest says the provider\'s 403, not "127"', /403/.test(r) && !/127/.test(r), r);
  } catch (e) { ok('harness: ' + e.message, false); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); srv.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? fails + ' FAILED' : 'all DASH checks passed');
  process.exit(fails ? 1 : 0);
})();
