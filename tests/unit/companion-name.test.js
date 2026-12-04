/* The name the phone app lists for a TV or an Android box (service/companion.js tvName): the viewer's own, the
   device's, else its model, with "LG" only on webOS.
     node tests/unit/companion-name.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const Companion = require('../../service/companion.js');

let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };

// A companion with this system info, turned on (which reads it), its status's name.
function nameWith(sys) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-name-'));
  const c = Companion.create({ dir, version: 'test', log: () => {}, launch: (p, cb) => cb(null), sysinfo: (cb) => cb(sys), app: () => ({}), editor: () => null });
  return new Promise((resolve) => {
    const res = { writeHead() {}, end() { const n = c.status().name; c.stop(); fs.rmSync(dir, { recursive: true, force: true }); resolve(n); } };
    const req = new (require('events'))(); req.method = 'POST';
    c.control(req, res, '/companion/set');
    process.nextTick(() => { req.emit('data', Buffer.from(JSON.stringify({ on: true }))); req.emit('end'); });
  });
}

(async () => {
  const tv = await nameWith({ model: 'OLED55C2PUA', webos: '7.3.0', name: '' });
  ok('an LG TV without a name: LG and its model', tv === 'LG OLED55C2PUA', tv);
  const box = await nameWith({ model: 'NVIDIA SHIELD Android TV, Android 11', webos: '', name: '' });
  ok('an Android box without a name: its model, no LG', box === 'NVIDIA SHIELD Android TV, Android 11', box);
  const named = await nameWith({ model: 'NVIDIA SHIELD Android TV, Android 11', webos: '', name: 'Living room Shield' });
  ok('an Android box with a device name: that name', named === 'Living room Shield', named);
  // Before the connection is turned on (Settings > Phone app shows the name): the box's name, not "LG TV".
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-name-'));
    const c = Companion.create({ dir, version: 'test', log: () => {}, launch: (p, cb) => cb(null), sysinfo: (cb) => cb({ model: 'X', webos: '', name: 'SHIELD' }), app: () => ({}), editor: () => null });
    const n = c.status().name; fs.rmSync(dir, { recursive: true, force: true });
    ok('off: the box\'s name already', n === 'SHIELD', n);
  }
  if (fails) { console.log(fails + ' name check(s) failed'); process.exit(1); }
  console.log('all companion name checks passed');
  process.exit(0);
})();
