/* USB headphones and speakers on a rooted TV (service/usbaudio.js): TiviBro runs USB Audio's own script, shipped
   unchanged in app/assets with its helper beside it, always with its own app id as the owner, and reads its JSON.
   The script itself is tested in the USB Audio project. */
'use strict';
const fs = require('fs'), path = require('path');
const U = require('../../service/usbaudio');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };

const A = path.join(__dirname, '../../app/assets');
const sh = fs.readFileSync(path.join(A, 'usb-audio.sh'), 'utf8');
ok('the script and its helper ship side by side in the app\'s assets', fs.existsSync(path.join(A, 'ua.js')));
ok('the script has a VERSION line (the newest copy wins at start)', /^VERSION="\d+\.\d+\.\d+"$/m.test(sh));
ok('the script knows TiviBro\'s app id as a sharer', /SHARERS="\$APP_ID app\.tivibro\.tv"/.test(sh));
ok('TiviBro\'s own id matches appinfo.json', JSON.parse(fs.readFileSync(path.join(__dirname, '../../app/appinfo.json'), 'utf8')).id === U.OWNER);
// On the TV the service is .../palm/services/app.tivibro.tv.service, beside .../palm/applications/app.tivibro.tv.
ok('the script path is the installed app\'s assets', U.create({ exec() {} }).SCRIPT.replace(/\\/g, '/').endsWith('/applications/app.tivibro.tv/assets/usb-audio.sh'));

const ST = { version: '1.0.0', state: 'on', supported: true, fails: [], owners: ['org.ohmybahgosh.usbaudio', 'app.tivibro.tv'], device: { present: true, name: 'USB Audio Device' }, soundOutput: 'usb_speaker', usbOutput: true };
function tv(answers) {
  const calls = [];
  const a = U.create({ script: '/x/usb-audio.sh', exec(cmd, cb) { calls.push(cmd); const r = answers(cmd); setImmediate(() => r instanceof Error ? cb(r) : cb(null, r)); } });
  return { a, calls };
}
(async () => {
  let t = tv(() => JSON.stringify(ST) + '\n');
  let st = await new Promise(r => t.a.status(r));
  ok('status: the script\'s JSON, with TiviBro\'s line and the other apps', st.state === 'on' && st.mine === true && st.others.join() === 'org.ohmybahgosh.usbaudio', st);
  ok('...read with status --json', t.calls[0] === "sh '/x/usb-audio.sh' status --json", t.calls);

  t = tv(c => /status/.test(c) ? JSON.stringify(ST) : 'ok');
  await new Promise(r => t.a.turn(true, r));
  await new Promise(r => t.a.turn(false, r));
  ok('on and off always name TiviBro as the owner', t.calls.includes("sh '/x/usb-audio.sh' on --owner app.tivibro.tv") && t.calls.includes("sh '/x/usb-audio.sh' off --owner app.tivibro.tv"), t.calls);

  t = tv(c => /status/.test(c) ? JSON.stringify(ST) : 'ok');
  await new Promise(r => t.a.use(r));
  await new Promise(r => t.a.test('left', r));
  await new Promise(r => t.a.test('; rm -rf /', r));
  ok('use, and a tone on one side or both (nothing else reaches the command)', t.calls.includes("sh '/x/usb-audio.sh' use") && t.calls.includes("sh '/x/usb-audio.sh' test left") && t.calls.includes("sh '/x/usb-audio.sh' test"), t.calls);

  t = tv(c => { if (/status/.test(c)) return JSON.stringify(Object.assign({}, ST, { state: 'off', owners: [] })); const e = new Error('exit 1'); e.out = 'Not turned on:\n  - This TV\'s audiod config has no usb_speaker output.\n'; return e; });
  const r = await new Promise(res => t.a.turn(true, (e, s) => res({ e, s })));
  ok('a refusal comes back in the script\'s own words, with the status after it', r.e && /Not turned on: +- This TV/.test(r.e.message) && r.s.state === 'off', r.e && r.e.message);

  t = tv(() => new Error('needs a rooted TV'));
  st = await new Promise(r => t.a.status(r));
  ok('no root: unavailable, with the reason', st.state === 'unavailable' && /rooted/.test(st.error), st);

  // build.sh puts ua.js back unminified in the IPK (scripts/ipk-keep.js): a small package rebuilt and read back.
  {
    const os = require('os'), cp = require('child_process'), zlib = require('zlib'), K = require('../../scripts/ipk-keep.js');
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ipk-'));
    fs.mkdirSync(path.join(d, 'usr/a/assets'), { recursive: true });
    fs.writeFileSync(path.join(d, 'usr/a/assets/ua.js'), 'var a=1;');
    fs.writeFileSync(path.join(d, 'usr/a/other.txt'), 'other');
    cp.execFileSync('tar', ['czf', path.join(d, 'data.tar.gz'), '-C', d, 'usr']);
    const head = n => { const h = Buffer.alloc(60, ' '); h.write(n.padEnd(16), 0, 'latin1'); h.write('`\n', 58, 'latin1'); return h; };
    const ipk = path.join(d, 'x.ipk');
    fs.writeFileSync(ipk, K.arWrite([{ head: head('debian-binary'), data: Buffer.from('2.0\n') }, { head: head('data.tar.gz'), data: fs.readFileSync(path.join(d, 'data.tar.gz')) }]));
    fs.writeFileSync(path.join(d, 'orig.js'), '// the original, comments and all\nvar a = 1;\n');
    cp.execFileSync(process.execPath, [path.join(__dirname, '../../scripts/ipk-keep.js'), ipk, 'usr/a/assets/ua.js=' + path.join(d, 'orig.js')]);
    const out = path.join(d, 'out'); fs.mkdirSync(out);
    const m = K.arRead(fs.readFileSync(ipk));
    fs.writeFileSync(path.join(out, 'data.tar.gz'), m.find(x => x.name === 'data.tar.gz').data);
    cp.execFileSync('tar', ['xzf', 'data.tar.gz'], { cwd: out });
    ok('the IPK gets the file back byte for byte, the rest untouched', fs.readFileSync(path.join(out, 'usr/a/assets/ua.js'), 'utf8') === fs.readFileSync(path.join(d, 'orig.js'), 'utf8') && fs.readFileSync(path.join(out, 'usr/a/other.txt'), 'utf8') === 'other' && m.map(x => x.name).join() === 'debian-binary,data.tar.gz');
  }

  if (fail) { console.log(fail + ' USB audio test(s) failed'); process.exit(1); }
  console.log('all USB audio tests passed');
})();
