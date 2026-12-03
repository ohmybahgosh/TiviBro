/* DTS and TrueHD on a rooted TV (service/soundpack.js + soundpack.sh): DTS Restore Plus's package downloaded and
   checked, its firmware check obeyed, its install and uninstall run in the background, and what it said reported.
   A stand-in package plays their scripts: install.sh links the boot hook and "binds" libgstlibav (a line in a
   stand-in /proc/mounts), uninstall.sh undoes both, init_dts25.sh answers the check with $FAKE_VERDICT. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process'), crypto = require('crypto');
const SP = require('../../service/soundpack');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
const R = path.join(root, 'tv'), MOUNTS = path.join(root, 'mounts'), store = path.join(root, 'store'), pkg = path.join(root, 'pkg');
['tmp', 'var/lib/webosbrew/init.d'].forEach((d) => fs.mkdirSync(path.join(R, d), { recursive: true }));
fs.mkdirSync(store); fs.mkdirSync(path.join(pkg, 'restore'), { recursive: true });
fs.writeFileSync(MOUNTS, 'proc /proc proc rw 0 0\n');
const LINE = 'tmpfs /usr/lib/gstreamer-1.0/libgstlibav.so tmpfs ro 0 0';
fs.writeFileSync(path.join(pkg, 'restore/install.sh'), `sleep 0.2\nln -sf /x "${R}/var/lib/webosbrew/init.d/restore_dts25"\necho '${LINE}' >> "${MOUNTS}"\necho "gate: verified"\necho APPLIED=verified\n`);
fs.writeFileSync(path.join(pkg, 'restore/uninstall.sh'), `rm -f "${R}/var/lib/webosbrew/init.d/restore_dts25"\ngrep -v libgstlibav "${MOUNTS}" > "${MOUNTS}.n"; mv "${MOUNTS}.n" "${MOUNTS}"\n`);
fs.writeFileSync(path.join(pkg, 'restore/init_dts25.sh'), 'echo "VERDICT=${FAKE_VERDICT:-verified}"\necho "REASON=${FAKE_REASON:-matches the C2 set}"\necho LABEL=C2\n');
const tgz = path.join(root, SP.FILE);
cp.execSync(`tar czf "${tgz}" -C "${pkg}" restore`);
const sum = crypto.createHash('sha256').update(fs.readFileSync(tgz)).digest('hex');

let served = 0;
const srv = http.createServer((req, res) => { served++; res.writeHead(200, { 'Content-Length': fs.statSync(tgz).size }); fs.createReadStream(tgz).pipe(res); });
let env = { TIVIBRO_SP_ROOT: R, TIVIBRO_SP_MOUNTS: MOUNTS };
const exec = (command, cb) => cp.exec(command, { env: Object.assign({}, process.env, env) }, (e, out) => cb(e && !out ? e : null, out));
const st = (sp) => new Promise((r) => sp.status(r));
const turn = (sp, on) => new Promise((r) => sp.turn(on, (e, s) => r({ e, s })));
async function until(sp, want) { for (let i = 0; i < 50; i++) { const s = await st(sp); if (s.state === want) return s; await wait(100); } return st(sp); }

srv.listen(0, '127.0.0.1', async () => {
  const url = 'http://127.0.0.1:' + srv.address().port + '/' + SP.FILE;
  const sp = SP.create({ exec, log: () => {} });
  sp._config({ url, sha: sum, dir: store });

  ok('off at first, nothing downloaded', (await st(sp)).state === 'off' && served === 0);
  let r = await turn(sp, true);
  ok('on: downloaded, checked, their install started in the background', !r.e && served === 1 && ['busy', 'on'].includes(r.s.state), r);
  let s = await until(sp, 'on');
  ok('...then on, turned on by TiviBro, with what their install said', s.state === 'on' && s.by === 'tivibro' && s.result === 'applied' && s.verdict === 'verified', s);
  ok('the package is kept unpacked for turning it off, the download itself removed', fs.existsSync(path.join(store, SP.UPSTREAM, 'restore', 'uninstall.sh')) && !fs.existsSync(path.join(store, SP.FILE)));
  r = await turn(sp, false);
  s = await until(sp, 'off');
  ok('off: their uninstall, nothing downloaded again', !r.e && s.state === 'off' && s.result === 'removed' && served === 1, s);

  // Their newer release ends with "install complete" and no APPLIED= line: still TiviBro's, so it can turn it off (Bob's C2, Dec 2).
  const kept = path.join(store, SP.UPSTREAM, 'restore', 'install.sh');
  fs.writeFileSync(kept, fs.readFileSync(kept, 'utf8').replace('echo APPLIED=verified', 'echo "DTS + TrueHD install complete. See /tmp/dts25.log for details."'));
  r = await turn(sp, true);
  s = await until(sp, 'on');
  ok('an install that ends without APPLIED= but is on: TiviBro\'s', s.state === 'on' && s.by === 'tivibro' && s.result === 'applied', s);
  r = await turn(sp, false);
  s = await until(sp, 'off');
  ok('...and TiviBro turns it off again', !r.e && s.state === 'off', r.e && r.e.message);

  env = Object.assign({}, env, { FAKE_VERDICT: 'unverified', FAKE_REASON: 'stock plugin hashes not in the table' });
  r = await turn(sp, true);
  s = await st(sp);
  ok('a TV they haven\'t verified: refused with their reason, nothing turned on', r.e && /hashes not in the table/.test(r.e.message) && s.state === 'off', r.e && r.e.message);
  env = { TIVIBRO_SP_ROOT: R, TIVIBRO_SP_MOUNTS: MOUNTS };

  // Turned on by the DTS Enabler app: shown as on, and TiviBro leaves it to that app to turn off.
  fs.symlinkSync('/x', path.join(R, 'var/lib/webosbrew/init.d/restore_dts25')); fs.appendFileSync(MOUNTS, LINE + '\n');
  s = await st(sp);
  ok('on by another app: shown as on, by other', s.state === 'on' && s.by === 'other', s);
  r = await turn(sp, false);
  ok('...and not turned off from TiviBro', r.e && /another app/.test(r.e.message) && (await st(sp)).state === 'on', r.e && r.e.message);

  const bad = SP.create({ exec, log: () => {} });
  const store2 = path.join(root, 'store2'); fs.mkdirSync(store2);
  bad._config({ url, sha: '0'.repeat(64), dir: store2 });
  r = await turn(bad, true);
  ok('a download that doesn\'t match its checksum is thrown away', r.e && /checksum/.test(r.e.message) && fs.readdirSync(store2).length === 0, r.e && r.e.message);

  const noroot = SP.create({ exec: (c, cb) => cb(new Error('needs a rooted TV')), log: () => {} });
  ok('no Homebrew Channel: says so', (await st(noroot)).state === 'noroot');
  ok('key=value lines read', SP._lines('state=on\nby=tivibro\nlast=APPLIED=verified').last === 'APPLIED=verified');

  srv.close();
  fs.rmSync(root, { recursive: true, force: true });
  if (fail) { console.log(fail + ' DTS and TrueHD test(s) failed'); process.exit(1); }
  console.log('all DTS and TrueHD tests passed');
});
