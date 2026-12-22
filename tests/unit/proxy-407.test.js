/* A provider answering 407 (issues #489, #494): the relay sends it on as 403, since the TV's browser fails a 407
   from a server as a network error and the app never learned the provider refused the channel.
     node tests/unit/proxy-407.test.js */
'use strict';
const http = require('http');
const proxy = require('../../service/proxy.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fail++; };
const get = (url) => new Promise((res, rej) => { http.get(url, (r) => { r.resume(); r.on('end', () => res(r.statusCode)); }).on('error', rej); });
(async () => {
  const up = http.createServer((req, res) => { res.writeHead(/407/.test(req.url) ? 407 : 404, { 'Proxy-Authenticate': 'Basic' }); res.end('no'); });
  await new Promise(f => up.listen(0, '127.0.0.1', f));
  const r = proxy.create({}); await new Promise(f => r.server.listen(0, '127.0.0.1', f));
  const B = 'http://127.0.0.1:' + r.server.address().port, U = '127.0.0.1:' + up.address().port;
  ok('a provider\'s 407 reaches the app as 403', await get(B + '/x/http/' + U + '/live/u/p/407.ts') === 403, 'other');
  ok('...other refusals keep their code', await get(B + '/x/http/' + U + '/live/u/p/1.ts') === 404, 'other');
  r.server.close(); up.close();
  console.log(fail ? fail + ' failed' : 'all 407 relay tests passed');
  process.exit(fail ? 1 : 0);
})();
