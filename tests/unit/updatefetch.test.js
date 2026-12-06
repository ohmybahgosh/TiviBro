/* An update downloaded by the helper for the Homebrew Channel (service/updatefetch.js): a release whose checksum
   matches is served to the Channel, one that doesn't is never served, and only this project's releases are fetched. */
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fails++; };
const U = require('../../service/updatefetch');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tbupd-'));
const body = Buffer.alloc(300000, 7), sha = crypto.createHash('sha256').update(body).digest('hex');
const srv = http.createServer((req, res) => {
  if (req.url === '/rel/redirect.ipk') { res.writeHead(302, { Location: '/rel/app.ipk' }); return res.end(); }
  if (req.url === '/rel/app.ipk') { res.writeHead(200, { 'Content-Length': body.length }); return res.end(body); }
  if (/^\/update\//.test(req.url)) return U.handle(req, res, {}, null);
  res.writeHead(404); res.end();
}).listen(0, async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  U._config({ dir, releases: base + '/rel/' });
  const wait = async () => { for (let i = 0; i < 100 && U.status().state === 'getting'; i++) await new Promise((r) => setTimeout(r, 50)); return U.status(); };
  const get = (p) => new Promise((r) => http.get(base + p, (res) => { const b = []; res.on('data', (d) => b.push(d)); res.on('end', () => r({ code: res.statusCode, body: Buffer.concat(b) })); }));

  U.fetch(base + '/rel/redirect.ipk', sha, null);
  ok('a release whose checksum matches is downloaded (through a redirect)', (await wait()).state === 'ready', JSON.stringify(U.status()));
  const f = await get('/update/file/tivibro-update.ipk');
  ok('...and served to the Homebrew Channel byte for byte', f.code === 200 && f.body.equals(body), f.code + ' ' + f.body.length);
  U.fetch(base + '/rel/app.ipk', 'cd'.repeat(32), null);
  const bad = await wait();
  ok('a download that doesn\'t match its checksum fails and is never served', bad.state === 'failed' && /checksum/.test(bad.error) && (await get('/update/file/tivibro-update.ipk')).code === 404, JSON.stringify(bad));
  U.fetch('https://example.com/rel/app.ipk', sha, null);
  ok('only this project\'s releases are fetched', U.status().state === 'failed' && /releases/.test(U.status().error), JSON.stringify(U.status()));
  ok('nothing else in its folder is served', (await get('/update/file/other.ipk')).code === 404);
  srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  if (fails) { console.log(fails + ' update fetch check(s) failed'); process.exit(1); }
  console.log('all update fetch checks passed');
});
