/* An Android TV box asleep (service/android.js): it stays on the network and answers the phone app, so it has to say
   it is asleep, and Turn on in the phone app has to wake it.  Runs the box's real helper with a paired phone; the
   box's own side (HelperService.kt) is played by the files it shares with the helper.
     node tests/unit/android-power.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const C = require('../../scripts/companion/tb-phone.js');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-box-'));
const at = (f) => path.join(dir, f);
const child = cp.spawn(process.execPath, [path.join(__dirname, '../../service/android.js')], { env: Object.assign({}, process.env, { TIVIBRO_DATA: dir, TIVIBRO_KV_DIR: at('kv'), TIVIBRO_DRIVES: '[]' }), stdio: 'ignore' });

async function until(fn, ms) { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await wait(50); } return false; }
function ctl(ready, u, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: ready.port, path: u, method: body ? 'POST' : 'GET', headers: { 'X-TiviBro-Ctl': ready.ctl, 'Content-Type': 'application/json' } }, (res) => {
      let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => { try { resolve(JSON.parse(s)); } catch (e) { reject(new Error(s.slice(0, 200))); } });
    });
    req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
  });
}

(async () => {
  let ready = null;
  await until(() => { try { ready = JSON.parse(fs.readFileSync(at('helper-ready.json'), 'utf8')); } catch (e) {} return !!ready; }, 15000);
  ok('the box helper starts', !!ready);
  const s = await ctl(ready, '/companion/set', { on: true });
  const code = (await ctl(ready, '/companion/pair', { open: true })).pairing.code;
  const cred = await C.pair({ host: '127.0.0.1', port: s.port }, code, { name: 'Phone' });
  const info = () => C.call(cred, 'GET', '/v1/info');
  const screen = (on, front, may) => fs.writeFileSync(at('screen.json'), JSON.stringify({ on, front: front !== false, may: may !== false }));

  let i = await info();
  ok('not known yet: nothing said, so the phone counts it as on', i.device === 'box' && !('power' in i), JSON.stringify(i));
  screen(true);
  ok('awake: on', (await info()).power === 'Active');
  await C.call(cred, 'POST', '/v1/open', {});
  await wait(200);
  ok('opening TiviBro on an awake box asks for no waking', !fs.existsSync(at('wake')));
  screen(false);
  ok('asleep: standby, which the phone shows as off', (await info()).power === 'Active Standby');
  ok('looking at it does not wake it', !fs.existsSync(at('wake')));
  await C.call(cred, 'POST', '/v1/open', {});
  ok('Turn on from the phone wakes it', await until(() => fs.existsSync(at('wake')), 2000));
  screen(true);
  ok('and it is on again', (await info()).power === 'Active');

  // Awake with another app on screen.
  ok('TiviBro on screen: open and visible', (await info()).tivibro.visible === true);
  fs.unlinkSync(at('wake'));
  screen(true, false);
  i = await info();
  ok('behind another app: on, TiviBro not on screen', i.power === 'Active' && i.tivibro.visible === false, JSON.stringify(i.tivibro));
  ok('it says it can not be turned off from the phone', i.off === false);
  ok('but still answers the phone without being opened', (await C.call(cred, 'GET', '/v1/state')).open === true && !fs.existsSync(at('open')));
  await C.call(cred, 'POST', '/v1/open', {});
  ok('Open TiviBro brings it forward', await until(() => fs.existsSync(at('open')), 2000) && !fs.existsSync(at('wake')));
  fs.unlinkSync(at('open'));
  screen(true, false, false);
  const e = await C.call(cred, 'POST', '/v1/open', {}).catch((x) => x);
  ok('where Android does not allow that, the phone is told what to allow', /Display over other apps/.test(e.message) && !fs.existsSync(at('open')), e.message);
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); fails++; }).then(() => {
  child.kill();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails ? fails + ' failed' : 'all box power checks passed');
  process.exit(fails ? 1 : 0);
});
