// The drive formatting tools (service/fmttools.js): the TV's own program first, else TiviBro's bundled one, checked
// against its SHA-256, unpacked, tried and kept; a wrong checksum or a missing one is refused.  Stand-in programs
// (small shell scripts) take the place of the ARM builds.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), crypto = require('crypto');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const F = require('../../service/fmttools');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-fmt-'));
const bundle = path.join(tmp, 'bundle'), sys = path.join(tmp, 'sys'), bin = path.join(tmp, 'bin');
[bundle, sys].forEach((d) => fs.mkdirSync(d));
// A stand-in program that says what it is, gzipped into the bundle; its checksum is returned.
const pack = (name, says) => {
  const gz = zlib.gzipSync(Buffer.from('#!/bin/sh\necho "' + says + '"\n'));
  fs.writeFileSync(path.join(bundle, name + '-armv7.gz'), gz);
  return crypto.createHash('sha256').update(gz).digest('hex');
};
const sums = { armv7: { 'sfdisk': pack('sfdisk', 'sfdisk from util-linux 2.40.2'), 'mkfs.vfat': pack('mkfs.vfat', 'mkfs.fat 4.2'), 'mkntfs': 'f'.repeat(64) } };
pack('mkntfs', 'mkntfs v2022.10.3');     // its checksum above is wrong on purpose
F._config({ sums, bundle, dir: bin, arch: 'armv7', sys: [sys] });
const get = (n) => new Promise((r) => F.tool(n, (e, p) => r({ e: e && e.message, p })));

(async () => {
  let r = await get('sfdisk');
  ok('a TV without sfdisk gets TiviBro\'s, unpacked into its own folder', !r.e && r.p.indexOf(bin) === 0 && fs.existsSync(r.p), r);
  ok('...made runnable', !!(fs.statSync(r.p).mode & 0o100));
  r = await get('mkntfs');
  ok('a bundled program that doesn\'t match its checksum is refused', /checksum/.test(r.e || ''), r);
  r = await get('mkfs.exfat');
  ok('one this TiviBro doesn\'t carry says the TV doesn\'t have it', /doesn't carry mkfs\.exfat|doesn't have mkfs\.exfat/.test(r.e || ''), r);
  // The TV's own copy wins when there is one.
  fs.writeFileSync(path.join(sys, 'mkfs.vfat'), '#!/bin/sh\necho mkfs.fat\n', { mode: 0o755 });
  r = await get('mkfs.vfat');
  ok('the TV\'s own program is used when it has one', r.p === path.join(sys, 'mkfs.vfat'), r);
  ok('the programs this TiviBro carries (a checksum each)', JSON.stringify(F.carried().sort()) === JSON.stringify(['mkfs.vfat', 'mkntfs', 'sfdisk']), F.carried());
  const both = await new Promise((res) => F.tools(['sfdisk', 'mkfs.exfat'], (missing, paths) => res({ missing, paths })));
  ok('tools() names what neither the TV nor TiviBro has', JSON.stringify(both.missing) === '["mkfs.exfat"]' && !!both.paths.sfdisk, both);
  // A stand-in that doesn't say what it is (it doesn't run here) is thrown away, not used.
  const bad = zlib.gzipSync(Buffer.from('#!/bin/sh\necho nothing\n'));
  fs.writeFileSync(path.join(bundle, 'sfdisk-armv7.gz'), bad);
  F._config({ sums: { armv7: { sfdisk: crypto.createHash('sha256').update(bad).digest('hex') } }, dir: path.join(tmp, 'bin2') });
  r = await get('sfdisk');
  ok('a program that doesn\'t run on this TV isn\'t used', /doesn't run/.test(r.e || '') && !fs.readdirSync(path.join(tmp, 'bin2')).length, r);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? fails + ' failures' : 'all formatting tool checks passed');
  process.exit(fails ? 1 : 0);
})();
