/* The helper's /update/verify (updatesig.js) answers the app without the helper's secret, beside the secret-only
   /update/ routes of updates through the helper (updatefetch.js).  In alpha 284 those caught it, and every update
   from Settings was refused as having no valid signature. */
'use strict';
const path = require('path'), http = require('http'), fs = require('fs');
const proxy = require(path.join(__dirname, '../../service/proxy.js'));
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };

(async () => {
  const r = proxy.create({ ctl: 'SECRET' }); await new Promise((f) => r.server.listen(0, '127.0.0.1', f));
  const port = r.server.address().port;
  const post = (p, body, h) => new Promise((res) => {
    const q = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}) }, (rs) => {
      let b = ''; rs.on('data', (d) => b += d); rs.on('end', () => res({ status: rs.statusCode, text: b }));
    });
    q.end(JSON.stringify(body));
  });
  const bad = await post('/update/verify', { version: '1', ipkUrl: 'x', sha256: 'a'.repeat(64), sig: 'A'.repeat(200) });
  ok('a signature is checked without the secret', bad.status === 200 && JSON.parse(bad.text).ok === false, bad);
  // A real signed release, when one is kept beside the tests (tests/fixtures/signed-manifest.json): it checks out.
  const fx = path.join(__dirname, '../fixtures/signed-manifest.json');
  if (fs.existsSync(fx)) {
    const m = JSON.parse(fs.readFileSync(fx, 'utf8'));
    const good = await post('/update/verify', { version: m.version, ipkUrl: m.ipkUrl, sha256: m.ipkHash.sha256, sig: m.tivibroSig });
    ok('...and a real release\'s signature checks out', good.status === 200 && JSON.parse(good.text).ok === true, good);
  }
  const fetch = await post('/update/fetch?url=x&sha=y', {});
  ok('the helper\'s own update download still needs the secret', fetch.status === 403, fetch);
  r.server.close();
  console.log(fails ? fails + ' failed' : 'all update signature route checks passed');
  process.exit(fails ? 1 : 0);
})();
