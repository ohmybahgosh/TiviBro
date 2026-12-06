/* Compare playlists' check of each login on the helper (service/plscan.js, discussion #301), against a made-up
   provider behind a stand-in for the helper's /x/ relay: an Xtream login (account, counts, catch-up, guide ids,
   quality, names, sample starts), a full account (no samples), a wrong login, an expired one, and an M3U. */
'use strict';
const http = require('http'), assert = require('assert');
const S = require('../../service/plscan.js');
S._gap = 1;
let n = 0;
const ok = (name) => { n++; console.log('PASS ' + name); };
const live = [];
for (let i = 0; i < 40; i++) live.push({ stream_id: 100 + i, name: (i % 2 ? 'US | ' : 'UK: ') + 'Channel ' + i + (i % 4 === 0 ? ' FHD' : i % 4 === 1 ? ' HD' : i % 4 === 2 ? ' 4K' : ''), category_id: String(i % 8), tv_archive: i < 10 ? 1 : 0, epg_channel_id: i < 30 ? 'c' + i + '.us' : '' });
const accounts = { good: { status: 'Active', exp: Date.now() / 1000 + 86400 * 30, max: 2, used: 0 }, full: { status: 'Active', exp: 0, max: 1, used: 1 }, old: { status: 'Expired', exp: Date.now() / 1000 - 86400, max: 1, used: 0 } };
let starts = 0;
const srv = http.createServer((req, res) => {
  const m = /^\/x\/http\/prov\.example(\/[^?]*)(\?.*)?$/.exec(req.url);
  if (!m) { res.writeHead(404); return res.end(); }
  const path = m[1], qs = new URLSearchParams(m[2] || ''), a = accounts[qs.get('username')];
  if (path === '/player_api.php') {
    if (!a || qs.get('password') !== 'pw') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ user_info: { auth: 0 } })); }
    const act = qs.get('action');
    const body = !act ? { user_info: { auth: 1, status: a.status, exp_date: String(Math.round(a.exp)), max_connections: String(a.max), active_cons: String(a.used) } }
      : act === 'get_live_streams' ? live : act === 'get_vod_streams' ? Array.from({ length: 1234 }, (_, i) => ({ stream_id: i, name: 'Movie {' + i + '}' })) : Array.from({ length: 56 }, (_, i) => ({ series_id: i, name: 'Show ' + i }));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    // Sent in small pieces, so elements are split between them.
    const s = JSON.stringify(body); let k = 0;
    (function piece() { if (k >= s.length) return res.end(); res.write(s.slice(k, k + 97)); k += 97; setImmediate(piece); })();
    return;
  }
  if (/^\/live\//.test(path)) { starts++; res.writeHead(200, { 'Content-Type': 'video/mp2t' }); const b = Buffer.alloc(188 * 40); for (let i = 0; i < b.length; i += 188) b[i] = 0x47; return res.end(b); }
  if (path === '/list.m3u') {
    res.writeHead(200);
    return res.end('#EXTM3U url-tvg="http://g.example/x.xml"\n#EXTINF:-1 tvg-id="a.us" group-title="News",News One HD\nhttp://prov.example/live/good/pw/1.ts\n#EXTINF:-1 group-title="Movies",A Film\nhttp://prov.example/movie/good/pw/9.mkv\n#EXTINF:-1 catchup="default" group-title="Sport",Sport 2\nhttp://prov.example/live/good/pw/2.ts\n');
  }
  res.writeHead(404); res.end();
});
srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port, scan = (it) => new Promise((r) => S.scan(it, port, (e, x) => r(x)));
  let r = await scan({ kind: 'xtream', server: 'http://prov.example', user: 'good', pass: 'pw' });
  assert.strictEqual(r.status, 'active', JSON.stringify(r).slice(0, 300));
  assert.deepStrictEqual([r.live, r.mov, r.ser, r.cu, r.ids, r.max, r.used], [40, 1234, 56, 10, 30, 2, 0]);
  assert.deepStrictEqual(r.q, { uhd: 10, fhd: 10, hd: 10, sd: 0 });
  assert.ok(r.exp > Date.now() && r.keys.length === 40 && r.keys[1] === 'channel 1', r.keys.slice(0, 3).join());
  assert.deepStrictEqual(r.samples, { tried: 5, ok: 5 });
  ok('an Xtream login: the account, the three lists counted, catch-up, guide ids, quality, names and 5 channels that start');
  starts = 0;
  r = await scan({ kind: 'xtream', server: 'http://prov.example/', user: 'full', pass: 'pw' });
  assert.ok(r.status === 'active' && r.samples.tried === 0 && starts === 0 && /in use/.test(r.samples.skipped), JSON.stringify(r.samples));
  ok('every connection in use: no channel is started');
  r = await scan({ kind: 'xtream', server: 'http://prov.example', user: 'good', pass: 'nope' });
  assert.strictEqual(r.status, 'wrong');
  r = await scan({ kind: 'xtream', server: 'http://prov.example', user: 'old', pass: 'pw' });
  assert.ok(r.status === 'expired' && r.live === null);
  ok('a wrong login and an expired account are said, and an expired one isn\'t read further');
  r = await scan({ kind: 'm3u', m3u: 'http://prov.example/list.m3u' });
  assert.deepStrictEqual([r.status, r.live, r.mov, r.cu, r.ids, r.samples.ok], ['active', 2, 1, 1, 1, 2]);
  r = await scan({ kind: 'm3u', m3u: 'http://prov.example/nothing.m3u' });
  assert.strictEqual(r.status, 'wrong');
  ok('an M3U read line by line as it comes; a missing one said');
  assert.strictEqual(S._cleanName('US | ESPN 2 FHD'), 'espn 2');
  assert.strictEqual(S._relay(47811, 'https://a.example:8443/get.php?x=1'), 'http://127.0.0.1:47811/x/https/a.example:8443/get.php?x=1');
  ok('names made comparable; links go through the helper\'s relay');
  srv.close();
  console.log(n + ' passed');
});
