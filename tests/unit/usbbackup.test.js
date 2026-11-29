/* Backups on a USB drive (service/usbbackup.js): written locked to "TiviBro Backups" on the drive recordings use,
   listed newest first, and opened again only with their passphrase.  A fake drive in a temporary folder. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const Editor = require('../../service/editor.js');
const UB = require('../../service/usbbackup.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const call = (f, ...a) => new Promise((res) => f(...a, (e, r) => res({ e, r })));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'usbbk-'));
  let drives = [{ dir, name: 'sda1', freeMB: 1000 }];
  const ub = UB.create({ drives: () => drives, seal: Editor.seal, open: Editor.open });
  const backup = { app: 'TiviBro', kind: 'backup', format: 2, version: 'test', created: new Date().toISOString(), settings: { playlists: [{ id: 'p1', user: 'u', pass: 'secret' }] }, edits: {} };

  let r = await call(ub.save, backup, 'short');
  ok('a passphrase under 8 characters is refused', r.e && /8 characters/.test(r.e.message));
  r = await call(ub.save, backup, 'a good passphrase');
  ok('saved to the TiviBro Backups folder on the drive', !r.e && r.r.drive === 'sda1' && fs.existsSync(path.join(dir, UB.FOLDER, r.r.name)), r.e && r.e.message);
  const text = fs.readFileSync(path.join(dir, UB.FOLDER, r.r.name), 'utf8');
  ok('the file is locked (no login in it) and is the web editor\'s format', !/secret/.test(text) && JSON.parse(text).kind === 'backup-encrypted');
  ok('no half-written file left behind', !fs.readdirSync(path.join(dir, UB.FOLDER)).some((n) => /\.part$/.test(n)));

  const list = await new Promise((res) => ub.list(res));
  ok('listed with its drive', list.files.length === 1 && list.files[0].name === r.r.name && list.drives[0].name === 'sda1', list);

  let back = await call(ub.read, 'sda1', r.r.name, 'wrong passphrase');
  ok('the wrong passphrase opens nothing', back.e && /Wrong passphrase/.test(back.e.message));
  back = await call(ub.read, 'sda1', r.r.name, 'a good passphrase');
  ok('the right one gives the backup back', !back.e && back.r.settings.playlists[0].pass === 'secret');
  back = await call(ub.read, 'sda1', '../../etc/passwd', 'x');
  ok('only our own files in our folder', back.e && /no longer on the drive/.test(back.e.message));

  drives = [];
  r = await call(ub.save, backup, 'a good passphrase');
  ok('no drive: says so', r.e && /No USB drive/.test(r.e.message));
  ok('file names FAT can take', /^TiviBro backup \d{4}-\d\d-\d\d \d\d\.\d\d\.tivibro$/.test(UB._fileName(new Date())));

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(fail ? fail + ' USB backup test(s) failed' : 'all USB backup tests passed');
  process.exit(fail ? 1 : 0);
})();
