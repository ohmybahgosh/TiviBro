/* A helper frozen for good is stopped from outside (service/freezewatch.js, issues #256, #261): a helper whose loop is
   blocked is stopped and leaves a note the next one logs; a helper that is alive, or only paused along with the loop
   (as webOS pauses TiviBro in the background), is left alone.
     node tests/unit/freezewatch.test.js */
'use strict';
const assert = require('assert'), cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const W = path.join(__dirname, '../../service/freezewatch.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-'));
// The shell: webOS's is BusyBox, so with BusyBox when this computer has it (FW_SH picks another).
let SH = process.env.FW_SH || '';
if (!SH) { try { const bb = cp.execSync('command -v busybox').toString().trim(); if (bb) { SH = path.join(dir, 'sh'); fs.symlinkSync(bb, SH); } } catch (e) {} }
const helper = (body) => cp.spawn(process.execPath, ['-e', `require(${JSON.stringify(W)}).start({ dir: ${JSON.stringify(dir)}, beat: 300, nap: 1, stuck: 3${SH ? ', sh: ' + JSON.stringify(SH) : ''} }); ${body}`], { stdio: 'ignore' });
const ended = (c, ms) => new Promise((r) => { const t = setTimeout(() => r(null), ms); c.on('exit', (code, sig) => { clearTimeout(t); r(sig || code); }); });
(async () => {
  // Frozen: a loop that never lets go, as the stuck helper.
  const frozen = helper('setTimeout(() => { for (;;) {} }, 200);');
  assert.strictEqual(await ended(frozen, 12000), 'SIGKILL', 'a frozen helper is stopped');
  const note = path.join(dir, 'tivibro-helper-stopped');
  assert.ok(+fs.readFileSync(note, 'utf8') > 3, 'and leaves a note saying how long it was frozen');
  // The next helper says so once, then the note goes.
  const said = cp.execFileSync(process.execPath, ['-e', `require(${JSON.stringify(W)}).start({ dir: ${JSON.stringify(dir)}, log: (o) => console.log(JSON.stringify(o)) }); process.exit(0);`]).toString();
  assert.ok(/froze and was stopped from outside/.test(said) && !fs.existsSync(note), 'the next helper logs it: ' + said);
  // Alive: answering, left alone.
  const alive = helper('setInterval(() => {}, 1000);');
  assert.strictEqual(await ended(alive, 6000), null, 'a helper that is alive is left alone');
  // Paused along with its watch (SIGSTOP on both, as webOS pauses a backgrounded app), then let go: left alone.
  const paused = helper('setInterval(() => {}, 1000);');
  await new Promise((r) => setTimeout(r, 1500));
  const kids = cp.execSync('pgrep -P ' + paused.pid + ' || true').toString().trim().split(/\s+/).filter(Boolean);
  assert.ok(kids.length === 1, 'the watch runs beside the helper');
  [paused.pid].concat(kids.map(Number)).forEach((p) => process.kill(p, 'SIGSTOP'));
  await new Promise((r) => setTimeout(r, 6000));
  [paused.pid].concat(kids.map(Number)).forEach((p) => process.kill(p, 'SIGCONT'));
  assert.strictEqual(await ended(paused, 5000), null, 'a helper only paused along with its watch is left alone');
  alive.kill(); paused.kill();
  // Its watch ends with it.
  await new Promise((r) => setTimeout(r, 2500));
  assert.ok(kids.every((p) => { try { process.kill(+p, 0); return false; } catch (e) { return true; } }), 'the watch ends when the helper ends');
  fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir);
  console.log('all freeze watch checks passed (' + (process.env.FW_SH || (SH ? 'BusyBox sh' : '/bin/sh')) + ')');
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
