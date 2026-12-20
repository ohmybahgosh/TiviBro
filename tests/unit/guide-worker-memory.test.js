// The app's own guide worker (epg.js workerMain, used without the network helper) keeps a guide's programmes in
// memory: its titles and descriptions were slices of each piece of the file, so the whole file stayed in memory with
// its markup.  Reads a 31 MB guide and checks what stays held with the result is well under what it was (55 MB).
'use strict';
require('v8').setFlagsFromString('--expose_gc');
const gc = require('vm').runInNewContext('gc');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), vm = require('vm');
const REPO = path.join(__dirname, '../..'), acorn = require(path.join(REPO, 'node_modules/acorn'));
const PubEpg = require(path.join(REPO, 'app/js/pubepg.js'));
const src = fs.readFileSync(path.join(REPO, 'app/js/epg.js'), 'utf8');
const body = acorn.parse(src, { ecmaVersion: 2016 }).body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const fn = (name) => { const n = body.find((x) => x.type === 'FunctionDeclaration' && x.id.name === name); return src.slice(n.start, n.end); };
const H = 3600e3, now = Date.now(), N = 1200, PER = 58;
const pad = (n) => String(n).padStart(2, '0');
const stamp = (t) => { const d = new Date(t); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00 +0000'; };
const file = path.join(os.tmpdir(), 'tb-wprov-' + process.pid + '.xml');
const out = fs.openSync(file, 'w');
let s = '<?xml version="1.0"?><tv>';
for (let c = 0; c < N; c++) s += '<channel id="ch' + c + '.us"><display-name>Channel Number ' + c + '</display-name><icon src="http://logo/' + c + '.png"/></channel>\n';
fs.writeSync(out, s);
for (let c = 0; c < N; c++) { s = ''; for (let i = 0; i < PER; i++) { const st = now - 4 * H + i * 30 * 60000; s += '<programme start="' + stamp(st) + '" stop="' + stamp(st + 30 * 60000) + '" channel="ch' + c + '.us"><title lang="en">Programme title number ' + i + ' on ' + c + '</title><credits><actor>Somebody Famous</actor><actor>Another Person</actor><director>A Director</director></credits><category lang="en">Drama</category><desc lang="en">' + 'A long description of this programme. '.repeat(3) + '</desc></programme>\n'; } fs.writeSync(out, s); }
fs.writeSync(out, '</tv>'); fs.closeSync(out);
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/xml' }); fs.createReadStream(file).pipe(r); });
srv.listen(0, '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + srv.address().port, ids = [];
  for (let c = 0; c < N; c++) ids.push('ch' + c + '.us');
  let peak = 0, kept = null;
  const tick = setInterval(() => { gc(); const m = process.memoryUsage(); peak = Math.max(peak, m.heapUsed); }, 200);
  const self = { postMessage: (m) => { if (!m.map) return; kept = m; } };
  const ctx = { self, fetch, TextDecoder, TransformStream, Promise, Date, Math };
  vm.createContext(ctx);
  vm.runInContext('(function(){ ' + fn('progFlag') + fn('readFlag') + fn('norm') + fn('unprefixed') + fn('tagCountry') + fn('regional') + fn('claimKey') + ' self.norm = norm; self.claimKey = claimKey; self.unprefixed = unprefixed; self.tagCountry = tagCountry; self.regional = regional; self.progFlag = progFlag; self.readFlag = readFlag; self.pubKeys = function () { return { keys: [], country: "" }; }; })();', ctx);
  ctx.self.alike = PubEpg.alike;
  vm.runInContext('(' + fn('workerMain') + ')();', ctx);
  self.onmessage({ data: { sources: [{ url: base + '/prov.xml', label: 'provider guide', provider: true }], ids, past: {}, names: {}, from: now - 86400e3, recent: now - 6 * H, to: now + 3 * 86400e3 } });
  (function wait() {
    if (!kept) return setTimeout(wait, 100);
    gc(); const after = process.memoryUsage().heapUsed;
    clearInterval(tick); srv.close();
    const size = fs.statSync(file).size; fs.unlinkSync(file);
    const n = Object.keys(kept.map).reduce((a, k) => a + kept.map[k].length, 0), ok = n === 69600 && after < size * 1.4;
    console.log((ok ? 'PASS' : 'FAIL') + ' a ' + (size / 1e6).toFixed(0) + ' MB guide: ' + n + ' programmes kept in ' + (after / 1e6).toFixed(0) + ' MB (peak ' + (peak / 1e6).toFixed(0) + ' MB)');
    process.exit(ok ? 0 : 1);
  })();
});
