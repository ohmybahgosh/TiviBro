/* The TV's Guide button opening TiviBro (service/guidekey.sh, rooted TVs): install writes the boot hook (which runs
   the script from TiviBro's folder) and takes away the hand-made setup of Nov 28; status says on or off; remove
   takes the hook away.  Run in a folder of its own (TIVIBRO_GK_ROOT), with no luna-send. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
let fail = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-gk-')), init = path.join(root, 'var/lib/webosbrew/init.d');
fs.mkdirSync(init, { recursive: true }); fs.mkdirSync(path.join(root, 'tmp'), { recursive: true });
fs.writeFileSync(path.join(init, '02-guide-tivibro'), '#!/bin/sh\n');
const sh = (op) => String(cp.execFileSync('sh', [path.join(__dirname, '../../service/guidekey.sh'), op], { env: Object.assign({}, process.env, { TIVIBRO_GK_ROOT: root, PATH: '/usr/bin:/bin' }) })).trim();
ok('off at first', sh('status') === 'off');
ok('install: on', sh('install') === 'on' && sh('status') === 'on');
const hook = fs.readFileSync(path.join(init, '02-tivibro-guide-key'), 'utf8');
ok('the hook runs guidekey.sh from TiviBro\'s folder, only while it is there', /\[ -f ".*service\/guidekey\.sh" \] && \(nohup sh ".*guidekey\.sh" run/.test(hook), hook);
ok('the hand-made setup is gone', !fs.existsSync(path.join(init, '02-guide-tivibro')));
ok('remove: off, the hook gone', sh('remove') === 'off' && !fs.existsSync(path.join(init, '02-tivibro-guide-key')));
// The key watcher (service/guidekey-watch.js): the press, LG's guide with or without a reason, and nothing at all.
const W = require('../../service/guidekey-watch.js');
{
  const d = W.Decider();
  ok('LG\'s guide from the TV\'s own screens ("hotKey") opens TiviBro', d.life({ event: 'launch', appId: 'com.webos.app.livemenu', reason: 'hotKey' }, 1000) === 'open');
  ok('LG\'s guide with no reason and no press (opened from LG\'s menus) is left alone', d.life({ event: 'launch', appId: 'com.webos.app.livemenu', reason: 'undefined' }, 9000) === '');
  d.life({ event: 'foreground', appId: 'com.webos.app.hdmi1' }, 9500);
  d.key(362, 10000);
  ok('on an HDMI input: the press, then LG\'s guide with no reason, opens TiviBro', d.life({ event: 'launch', appId: 'com.webos.app.livemenu', reason: 'undefined' }, 10400) === 'open');
  ok('and nothing more after it', d.check(12000) === '');
  d.key(362, 20000);
  ok('a press LG answers with nothing: wait first', d.check(20500) === '');
  ok('then TiviBro opens', d.check(21600) === 'open');
  d.life({ event: 'foreground', appId: 'app.tivibro.tv' }, 22000);
  d.key(362, 30000);
  ok('nothing to do when TiviBro is already up and LG opened nothing', d.check(31600) === '');
  d.key(103, 40000);
  ok('other buttons are not the Guide button', d.check(42000) === '');
}
{
  const n = W.EV_SIZE, t = n - 8, buf = Buffer.alloc(n * 3 + 5);
  [[1, 362, 1], [1, 362, 0], [0, 0, 0]].forEach((e, i) => { buf.writeUInt16LE(e[0], i * n + t); buf.writeUInt16LE(e[1], i * n + t + 2); buf.writeInt32LE(e[2], i * n + t + 4); });
  const r = W.presses(buf);
  ok('key events: a press is read, its release and sync left out', r.codes.join() === '362' && r.rest.length === 5, r.codes.join());
  const list = 'N: Name="CHECK INPUT"\nH: Handlers=kbd event0 \n\nN: Name="LGE RCU"\nH: Handlers=kbd event1 \n\nN: Name="LGE M-RCU - Builtin [0]"\nH: Handlers=kbd js0 event2 \n\nN: Name="ClickableMouse"\nH: Handlers=js6 event10 \n';
  ok('the remotes are LG\'s keyboard devices', W.remotes(list).join() === '/dev/input/event1,/dev/input/event2', W.remotes(list).join());
}
setTimeout(() => {
  fs.rmSync(root, { recursive: true, force: true });
  if (fail) { console.log(fail + ' failed'); process.exit(1); } else console.log('all Guide button tests passed');
}, 2500);   // the watcher started by install sees its hook gone and stops
