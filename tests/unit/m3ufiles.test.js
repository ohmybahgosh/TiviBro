// M3U playlists sent as a file (service/m3ufiles.js, discussion #246): kept on the TV, read by /live/m3u from its
// "tivibro-file:<id>" address like one from the web, refused when it isn't M3U, and let go when the playlist goes.
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-m3uf-')); process.env.TIVIBRO_GUIDE_DIR = DIR; process.env.TIVIBRO_KV_DIR = DIR; process.env.TIVIBRO_STORAGE_DIR = DIR;
const F = require(path.join(__dirname, '../../service/m3ufiles.js'));
const proxy = require(path.join(__dirname, '../../service/proxy.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fail++; };
const post = (port, p, body, h) => new Promise((res, rej) => {
  const b = JSON.stringify(body);
  const q = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) }, h || {}) }, (r) => {
    let t = ''; r.on('data', (d) => t += d); r.on('end', () => res({ status: r.statusCode, json: (() => { try { return JSON.parse(t); } catch (e) { return null; } })() }));
  });
  q.on('error', rej); q.end(b);
});
const save = (t) => new Promise((r) => F.save(t, (e, x) => r({ e, x })));
let M3U = '#EXTM3U\n';
for (let i = 0; i < 50; i++) M3U += '#EXTINF:-1 tvg-id="c' + i + '" group-title="' + (i % 2 ? 'Films' : 'News') + '",Channel ' + i + '\nhttp://s/' + i + '.ts\n';

(async () => {
  let r = await save(M3U);
  ok('a playlist file is kept, with its tivibro-file: address and its channel count', !r.e && /^tivibro-file:[a-f0-9]{16}$/.test(r.x.ref) && r.x.channels === 50, r.e || r.x);
  const ref = r.x.ref;
  ok('…and its address is one', F.isRef(ref) && !F.isRef('tivibro-file:../../etc/passwd') && !F.isRef('http://x/list.m3u'));
  r = await save('<html>not a playlist</html>');
  ok('a file that isn\'t M3U is refused, saying so', r.e && /isn't an M3U playlist/.test(r.e.message), r.e && r.e.message);
  r = await save('   ');
  ok('an empty file is refused', r.e && /empty/.test(r.e.message));

  const relay = proxy.create({ ctl: 's3' }); await new Promise((f) => relay.server.listen(0, '127.0.0.1', f));
  const port = relay.server.address().port, H = { 'X-TiviBro-Ctl': 's3' };
  const got = await post(port, '/live/m3u', { u: ref }, H);
  ok('/live/m3u reads the file from the TV\'s storage: its channels and groups', got.status === 200 && got.json && got.json.channels.length === 50 && got.json.groups.length === 2, got.status + ' ' + JSON.stringify(got.json).slice(0, 200));
  const bad = await post(port, '/live/m3u', { u: 'tivibro-file:0000000000000000' }, H);
  ok('a file that is gone: an error, not a crash', bad.status === 502 && /no longer on this TV/.test(bad.json.error), JSON.stringify(bad.json));
  const odd = await post(port, '/live/m3u', { u: 'file:///etc/passwd' }, H);
  ok('anything else that isn\'t a relay address is still refused', odd.status === 400);
  const gone = await post(port, '/live/forget-file', { u: ref }, H);
  await new Promise((f) => setTimeout(f, 100));
  const after = await post(port, '/live/m3u', { u: ref }, H);
  ok('forget-file lets it go (the playlist was removed)', gone.status === 200 && after.status === 502, after.status);
  relay.server.close();
  console.log(fail ? fail + ' failed' : 'all playlist file tests passed');
  process.exit(fail ? 1 : 0);
})();
