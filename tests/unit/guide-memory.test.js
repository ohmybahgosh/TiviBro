// Issues #448 and #471: the helper grew past 190 MB on a 1 GB TV reading big guides, because titles and channel ids
// kept from each piece of the file (V8 sliced strings) held the pieces in memory.  Reads a 35 MB provider guide plus a
// second source through service/guide.js and checks the helper's memory stays well under the file's size (it was half
// again the file's size).
'use strict';
require('v8').setFlagsFromString('--expose_gc');
const gc = require('vm').runInNewContext('gc');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const REPO = path.join(__dirname, '../..');
const H = 3600e3, now = Date.now(), N = 1200, PER = 58;
const pad = (n) => String(n).padStart(2, '0');
const stamp = (t) => { const d = new Date(t); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00 +0000'; };
const file = path.join(os.tmpdir(), 'tb-bigprov-' + process.pid + '.xml');
{
  const out = fs.openSync(file, 'w');
  let s = '<?xml version="1.0"?><tv>';
  for (let c = 0; c < N; c++) s += '<channel id="ch' + c + '.us"><display-name>Channel Number ' + c + '</display-name><icon src="http://logo/' + c + '.png"/></channel>\n';
  fs.writeSync(out, s);
  for (let c = 0; c < N; c++) {
    s = '';
    for (let i = 0; i < PER; i++) { const st = now - 4 * H + i * 30 * 60000; s += '<programme start="' + stamp(st) + '" stop="' + stamp(st + 30 * 60000) + '" channel="ch' + c + '.us"><title lang="en">Programme title number ' + i + ' on ' + c + '</title><desc lang="en">' + 'A long description of this programme. '.repeat(8) + '</desc></programme>\n'; }
    fs.writeSync(out, s);
  }
  fs.writeSync(out, '</tv>'); fs.closeSync(out);
}
const small = '<?xml version="1.0"?><tv><channel id="ch1.us"><display-name>Channel Number 1</display-name></channel></tv>';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/xml' }); if (q.url === '/prov.xml') fs.createReadStream(file).pipe(r); else r.end(small); });
srv.listen(0, '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  process.env.TIVIBRO_GUIDE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-gm-'));
  const G = require(path.join(REPO, 'service/guide.js'));
  const ids = []; for (let c = 0; c < N; c++) ids.push('ch' + c + '.us');
  const msg = { sources: [{ url: base + '/prov.xml', label: 'provider guide', provider: true }, { url: base + '/extra.xml', label: 'extra', key: 'x' }], ids, past: {}, names: {}, from: now - 86400e3, recent: now - 6 * H, to: now + 3 * 86400e3 };
  let peak = 0;
  const tick = setInterval(() => { gc(); const m = process.memoryUsage(); peak = Math.max(peak, m.heapUsed + m.external); }, 300);
  const job = G.start({ pl: 'gm', kind: 'main', sig: 's1', msg }, () => {});
  (function wait() {
    if (job.phase !== 'done' && job.phase !== 'error') return setTimeout(wait, 100);
    clearInterval(tick); srv.close();
    const size = fs.statSync(file).size; fs.unlinkSync(file);
    const ok = job.phase === 'done' && peak < size;
    console.log((ok ? 'PASS' : 'FAIL') + ' a ' + (size / 1e6).toFixed(0) + ' MB guide read with at most ' + (peak / 1e6).toFixed(0) + ' MB in the helper (' + job.phase + ')');
    process.exit(ok ? 0 : 1);
  })();
});
