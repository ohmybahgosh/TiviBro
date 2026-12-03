// M3U playlists sent as a file (service/m3ufiles.js, discussion #246): kept on the TV, read by /live/m3u from its
// "tivibro-file:<id>" address like one from the web, refused when it isn't M3U, and let go when the playlist goes.
// Another file added to one, a backup's copy and back, and files nothing uses tidied away.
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

  // Another file added to it (Edit > Add another file): a new file with the new channels after the old, none twice.
  r = await save(M3U);
  const base = r.x.ref;
  let MORE = '#EXTM3U url-tvg="http://g/other.xml"\n#EXTINF:-1 group-title="Sports",Sports 1\n#EXTVLCOPT:http-user-agent=X\nhttp://s/sports1.ts\n#EXTINF:-1,Channel 3 again\nhttp://s/3.ts\n';
  r = await new Promise((f) => F.save(MORE, (e, x) => f({ e, x }), { add: base }));
  ok('another file adds only its new channels, as a new file', !r.e && r.x.added === 1 && r.x.channels === 51 && r.x.ref !== base, r.e || JSON.stringify(r.x));
  const joined = await new Promise((f) => F.read(r.x.ref, (e, t) => f(t)));
  ok('…the first file\'s header stays, the other\'s is left out, and an entry keeps its # lines', (joined.match(/#EXTM3U/g) || []).length === 1 && /#EXTVLCOPT:http-user-agent=X\nhttp:\/\/s\/sports1\.ts/.test(joined));
  r = await new Promise((f) => F.save('#EXTM3U\n#EXTINF:-1,Channel 1\nhttp://s/1.ts\n', (e, x) => f({ e, x }), { add: base }));
  ok('a file with nothing new is refused, saying so', r.e && /already in this playlist/.test(r.e.message), r.e && r.e.message);

  // A backup's copy: packed (gzip, base64) and put back under the same address.
  const gz = await new Promise((f) => F.pack(base, (e, z) => f(z)));
  F.remove(base); await new Promise((f) => setTimeout(f, 50));
  const back = await new Promise((f) => F.unpack(base, gz, (e) => f(e)));
  const again = await new Promise((f) => F.read(base, (e, t) => f(t)));
  ok('a file packed for a backup comes back the same, under its address', !back && again === M3U && gz.length < M3U.length, back);
  const damaged = await new Promise((f) => F.unpack(base, 'bm90IGd6aXA=', (e) => f(e)));
  ok('a damaged copy is refused', damaged && /damaged/.test(damaged.message));

  // tidy: files no playlist uses, sent more than a day ago, go; the rest stay.
  const old = path.join(DIR, 'playlists', base.slice(-16) + '.m3u'), t0 = Date.now() / 1000 - 2 * 86400;
  r = await save(M3U); const fresh = r.x.ref;
  fs.utimesSync(old, t0, t0);
  const extra = path.join(DIR, 'playlists', 'aaaaaaaaaaaaaaaa.m3u'); fs.writeFileSync(extra, M3U); fs.utimesSync(extra, t0, t0);
  const kept = await post(port, '/live/keep-files', { keep: [base] }, H);
  ok('keep-files lets go of an old file nothing uses, and keeps a used one and a new one', kept.status === 200 && kept.json.removed === 1 && fs.existsSync(old) && !fs.existsSync(extra) && F.isRef(fresh) && fs.existsSync(path.join(DIR, 'playlists', fresh.slice(-16) + '.m3u')), JSON.stringify(kept.json));
  const pk = await post(port, '/live/file-pack', { u: base }, H);
  const up = await post(port, '/live/file-unpack', { u: base, gz: pk.json && pk.json.gz }, H);
  const nope = await post(port, '/live/file-pack', { u: 'file:///etc/passwd' }, H);
  ok('file-pack and file-unpack through the helper; anything else is refused', pk.status === 200 && up.status === 200 && nope.status === 400, pk.status + ' ' + up.status + ' ' + nope.status);

  relay.server.close();
  console.log(fail ? fail + ' failed' : 'all playlist file tests passed');
  process.exit(fail ? 1 : 0);
})();
