// Logos kept on the TV (service/imgcache.js, discussion #248): a logo the helper relayed once comes from the TV next
// time, and an older copy stands in when the host says "too many requests" or can't be reached.
'use strict';
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
const ImgCache = require(path.join(__dirname, '../../service/imgcache.js'));
const proxy = require(path.join(__dirname, '../../service/proxy.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const get = (url) => new Promise((res) => http.get(url, (r) => { const b = []; r.on('data', d => b.push(d)); r.on('end', () => res({ status: r.statusCode, type: r.headers['content-type'], body: Buffer.concat(b).toString() })); }).on('error', e => res({ status: 0, body: e.message })));
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imgcache-'));
  ImgCache._reset(dir, 2000);
  let hits = 0, mode = 'ok';
  const up = http.createServer((req, res) => {
    hits++;
    if (req.url === '/tv.png' && /SmartTV/i.test(req.headers['user-agent'] || '')) { res.writeHead(429); return res.end('no TVs'); }
    if (mode === '429') { res.writeHead(429, { 'Retry-After': '2' }); return res.end('slow down'); }
    if (req.url === '/big.png') { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(Buffer.alloc(ImgCache.ITEM_MAX + 10)); }
    if (req.url === '/page.png') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>'); }
    res.writeHead(200, { 'Content-Type': 'image/png' }); res.end('PNG' + req.url);
  });
  await new Promise(f => up.listen(0, '127.0.0.1', f));
  const U = 'http://127.0.0.1:' + up.address().port;
  const r = proxy.create({}); await new Promise(f => r.server.listen(0, '127.0.0.1', f));
  const B = 'http://127.0.0.1:' + r.server.address().port + '/x/http/127.0.0.1:' + up.address().port;
  const wait = (ms) => new Promise(f => setTimeout(f, ms));

  let a = await get(B + '/logo.png');
  ok('the first time, from the host', a.status === 200 && a.body === 'PNG/logo.png' && hits === 1, [a.status, hits]);
  await wait(150);
  a = await get(B + '/logo.png');
  ok('the next time, from the TV: the host is not asked', a.status === 200 && a.body === 'PNG/logo.png' && a.type === 'image/png' && hits === 1, [a.status, hits]);
  // Three days later the host is asked again; it says no: the kept one stands in.
  const key = require('crypto').createHash('sha1').update(U + '/logo.png').digest('hex');
  fs.writeFileSync(path.join(dir, key + '.json'), JSON.stringify({ type: 'image/png', at: Date.now() - 4 * 86400e3 }));
  mode = '429';
  a = await get(B + '/logo.png');
  ok('an old one: the host is asked, and when it says 429 the kept one answers', a.status === 200 && a.body === 'PNG/logo.png' && hits >= 2, [a.status, hits]);
  ok('a logo never seen still gets the 429', (await get(B + '/other.png')).status === 429);
  mode = 'ok';
  hits = 0;
  await get(B + '/page.png'); await get(B + '/big.png'); await wait(150);
  await get(B + '/page.png'); await get(B + '/big.png');
  ok('not kept: a page that isn\'t an image, or one too big', hits === 4, hits);
  // Too much kept: trimmed, the oldest first.
  for (let i = 0; i < 6; i++) { await get(B + '/n' + i + '.png'); await wait(30); }
  ImgCache.trim(); await wait(200);
  const left = fs.readdirSync(dir).filter(n => !/\.json$/.test(n)).length;
  ok('the folder is kept under its size', left > 0 && left * 12 <= 2000, left);
  // A host that turns away every User-Agent saying SmartTV (imgur does): pictures are asked for without it.
  a = await get(B + '/tv.png');
  ok('a picture from a host that refuses SmartTV loads', a.status === 200, a.status);
  r.server.close(); up.close();
  console.log(fail ? fail + ' failures' : 'all kept-logo checks passed');
  process.exit(fail ? 1 : 0);
})();
