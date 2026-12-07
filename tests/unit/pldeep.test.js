/* Compare playlists' every-channel check (service/pldeep.js, discussion #301), against a made-up provider behind a
   stand-in for the helper's /x/ relay: channels started one at a time, the failed ones tried again after the wait,
   only those failing both times called dead, a full account waited on, stopping, and an M3U's live channels only. */
'use strict';
const http = require('http'), assert = require('assert');
const D = require('../../service/pldeep.js'), S = require('../../service/plscan.js');
D._gap = 1; D._retry = 300; D._busyWait = 50;
const live = Array.from({ length: 12 }, (_, i) => ({ stream_id: 100 + i, name: 'Channel ' + i }));
let used = 0, flaky = {}, open = 0, most = 0, tries = 0;
const srv = http.createServer((req, res) => {
  const m = /^\/x\/http\/prov\.example(\/[^?]*)(\?.*)?$/.exec(req.url);
  if (!m) { res.writeHead(404); return res.end(); }
  const path = m[1], qs = new URLSearchParams(m[2] || '');
  if (path === '/player_api.php') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(qs.get('action') ? live : { user_info: { auth: 1, status: 'Active', max_connections: '1', active_cons: String(used) } }));
  }
  const id = +((/\/(\d+)\.ts$/.exec(path) || [])[1]);
  if (id) {
    tries++; open++; most = Math.max(most, open); res.on('close', () => open--);
    // 103 and 107 never play; 105 fails once and plays the second time.
    const bad = id === 103 || id === 107 || (id === 105 && (flaky[105] = (flaky[105] || 0) + 1) === 1);
    if (bad) { res.writeHead(404); return res.end(); }
    res.writeHead(200); const b = Buffer.alloc(188 * 40); for (let i = 0; i < b.length; i += 188) b[i] = 0x47; return res.end(b);
  }
  if (path === '/list.m3u') { res.writeHead(200); return res.end('#EXTM3U\n#EXTINF:-1,One\nhttp://prov.example/live/u/p/101.ts\n#EXTINF:-1,A Film\nhttp://prov.example/movie/u/p/9.mkv\n#EXTINF:-1,Bad\nhttp://prov.example/live/u/p/103.ts\n'); }
  res.writeHead(404); res.end();
});
const until = (job) => new Promise((r) => { const t = setInterval(() => { if (job.phase === 'done') { clearInterval(t); r(job); } }, 20); });
srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port, X = { kind: 'xtream', server: 'http://prov.example', user: 'u', pass: 'p' };
  let job = {}; D.run(X, port, job); await until(job);
  assert.deepStrictEqual([job.total, job.done, job.ok, job.fail, job.again, job.back], [12, 12, 9, 3, 3, 1], JSON.stringify(job));
  assert.deepStrictEqual(job.dead.map((x) => x.id), ['103', '107']);
  assert.strictEqual(job.dead[0].n, 'Channel 3');
  assert.strictEqual(most, 1, 'never more than one stream open');
  console.log('PASS each channel started once, the failed ones again after the wait, only those failing twice dead, one stream at a time');
  // Every connection in use: it waits, then goes on when one is free.
  used = 1; tries = 0; job = {}; D.run(X, port, job);
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(tries === 0 && job.waiting, JSON.stringify(job));
  used = 0; await until(job);
  assert.strictEqual(job.done, 12);
  console.log('PASS a full account is waited on, not taken from whoever is watching');
  // Stopped: no dead list from half a check.
  job = {}; D._gap = 30; D.run(X, port, job);
  await new Promise((r) => setTimeout(r, 80)); job.stop = true; await until(job);
  assert.ok(job.done < 12 && !job.dead.length, JSON.stringify(job));
  D._gap = 1;
  console.log('PASS stopping ends it and calls nothing dead');
  job = {}; D.run({ kind: 'm3u', m3u: 'http://prov.example/list.m3u' }, port, job); await until(job);
  assert.deepStrictEqual([job.total, job.dead.length, job.dead[0] && job.dead[0].n], [2, 1, 'Bad']);
  job = {}; D.run({ kind: 'stalker', portal: 'x', mac: 'y' }, port, job);
  assert.ok(job.phase === 'done' && /only Xtream and M3U/.test(job.error));
  console.log('PASS an M3U\'s live channels only (no films), and a portal said not checkable');
  assert.ok(S.tryStart && S.relay);
  srv.close(); console.log('pldeep ok');
});
