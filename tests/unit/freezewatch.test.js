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
  /* What the next helper says about the one before (describe(), for lag.js's "stopped without ending"): its last
     heartbeat and its watch's last pass, written here as a helper and its loop would have left them. */
  const says = (beatAgo, watchAgo) => {
    const now = Math.floor(Date.now() / 1000);
    fs.writeFileSync(path.join(dir, 'tivibro-helper-beat'), String(now - beatAgo));
    if (watchAgo == null) { try { fs.unlinkSync(path.join(dir, 'tivibro-helper-watch')); } catch (e) {} } else fs.writeFileSync(path.join(dir, 'tivibro-helper-watch'), String(now - watchAgo));
    return cp.execFileSync(process.execPath, ['-e', `const w = require(${JSON.stringify(W)}); w.start({ dir: ${JSON.stringify(dir)}${SH ? ', sh: ' + JSON.stringify(SH) : ''} }); console.log(w.describe()); process.exit(0);`]).toString().trim();
  };
  // The watch is its own shell: its first pass can land a moment after the helper that started it has gone, and
  // would otherwise be taken for the next case's.
  const firstPass = async () => { for (let i = 0; i < 30 && !fs.existsSync(path.join(dir, 'tivibro-helper-watch')); i++) await new Promise((r) => setTimeout(r, 100)); };
  let d = says(588, 575);
  // 588 or 589: the second can turn between writing the file and reading it (it failed CI and releases that way).
  assert.ok(/last heartbeat 58[89] s ago/.test(d) && /both stopped together/.test(d), 'a watch that stopped with the helper: ' + d);
  await firstPass();
  d = says(600, 300);
  assert.ok(/went on after the helper stopped/.test(d), 'a watch that went on: ' + d);
  await firstPass();
  d = says(600, null);
  assert.ok(/not running/.test(d), 'no watch on record: ' + d);
  await firstPass();
  assert.ok(fs.existsSync(path.join(dir, 'tivibro-helper-watch')), 'the new watch writes its own first pass');
  fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir);
  console.log('all freeze watch checks passed (' + (process.env.FW_SH || (SH ? 'BusyBox sh' : '/bin/sh')) + ')');
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
