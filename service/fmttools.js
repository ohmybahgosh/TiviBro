/* The drive formatting tools (Settings > Recording > Format a USB drive, record.js formatDrive): sfdisk, mkfs.exfat,
   mkntfs and mkfs.vfat.  The TV's own copy when webOS has one, else TiviBro's (scripts/fmt/build.sh, GPL), so every
   rooted TV formats all three file systems (discussion #36: a TV without mkfs.vfat couldn't make FAT32).  TiviBro's
   isn't in the package (most TVs never format, and most that do have their own): the one program missing is
   downloaded from the release named below (100 to 500 KB) the first time it's needed, checked against its SHA-256,
   unpacked into the recording agent's own folder (binDir: root never writes into the helper's), made runnable and
   tried once before it is used.  Plain ES5 and callbacks for Node 0.12 (webOS 4); nothing here waits on a child
   process (issue #296). */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), zlib = require('zlib');

/* The release the programs come from (.github/workflows/fmt.yml), and the SHA-256 of each .gz there. */
var TAG = 'fmt-1-tb1';
var SHA256 = {
  armv7: { 'sfdisk': '0b83f38a63b55f932b123cf536f537aa2e3d67ffcbcbbafc492fd9bb4ef2413e', 'mkfs.exfat': '1eb2e1b7e7a320b168eda3a36bd395ed7fcab2e68250f2d5dd636c6d0794b92a',
    'mkntfs': '796b7c2d22c6bd88765b35e936bcd31ce3ccfdfc942a73272331830b11c25e6b', 'mkfs.vfat': '4559c656fe6b5a4879b7cfa29107f032fb90e39c54617399b2e9be82660c1d42' },
  aarch64: { 'sfdisk': 'a5f3e4f1de1291c1d3e05c75b6302487ba71e2592a785081787b042aa7a9b5f6', 'mkfs.exfat': '333c99ebbdcf5436ffbc7ffa71d8e1c8a918b9719d6317d950b2a3d4803251f8',
    'mkntfs': '093f56c5cf6fd7c86bf6f31c83d17f5622d8a0185978ddd16131c971ee357c8a', 'mkfs.vfat': 'dbef753b1c5f9dcb1e2b93ce27efd38fe536e7155b86e69f4e547436108ba09b' }
};
var PROGRAMS = ['sfdisk', 'mkfs.exfat', 'mkntfs', 'mkfs.vfat'];
// How each one is tried: a run that prints its name (or the package's) shows it starts on this TV.
var PROBE = { 'sfdisk': [['--version'], /sfdisk/], 'mkfs.exfat': [['-V'], /exfatprogs|mkfs\.exfat/], 'mkntfs': [['--version'], /mkntfs|ntfs-3g/], 'mkfs.vfat': [['--help'], /mkfs\.fat|mkfs\.vfat|dosfstools/] };
var BASE = 'https://github.com/ohmybahgosh/TiviBro/releases/download/' + TAG + '/', MAX_BYTES = 4 * 1024 * 1024;
// bundle: a folder holding the .gz files already (tests); else they're downloaded from base.
var cfg = { sums: SHA256, base: BASE, bundle: '', dir: '', arch: null, sys: ['/usr/sbin', '/sbin', '/usr/bin', '/bin'] };
var ready = {}, waiting = {};

function str(v) { return v == null ? '' : String(v); }
function rm(f) { try { fs.unlinkSync(f); } catch (e) {} }
// The TV's own copy of a program, where webOS keeps them (the agent's PATH can be short).
function system(name) { for (var i = 0; i < cfg.sys.length; i++) { var f = path.join(cfg.sys[i], name); if (fs.existsSync(f)) return f; } return ''; }
/* The builds to try, best first: a 64-bit kernel under a 32-bit userland (a C2) runs the static 64-bit build too,
   as service/smb.js does; the 32-bit one otherwise. */
function arches() {
  if (cfg.arch != null) return cfg.arch ? [cfg.arch] : [];
  var a = '', m = ''; try { a = require('./ffmpeg').arch(); } catch (e) {}
  if (a !== 'armv7') return a ? [a] : [];
  try { m = require('./ffmpeg').unameM(); } catch (e) {}
  return m === 'aarch64' ? ['aarch64', 'armv7'] : ['armv7'];
}
function sha256(file, cb) {
  var h = crypto.createHash('sha256'), s = fs.createReadStream(file);
  s.on('data', function (d) { h.update(d); }); s.on('error', cb); s.on('end', function () { cb(null, h.digest('hex')); });
}
// Runs it once with its probe: a program that doesn't start here is never used.
function tryRun(name, file, cb) {
  var p = PROBE[name] || [['--version'], /./];
  try { cp.execFile(file, p[0], { timeout: 10000 }, function (e, out, err) { cb(p[1].test(str(out) + str(err)) ? null : new Error(name + ' doesn\'t run on this TV')); }); } catch (e) { cb(e); }
}
// Where TiviBro's copies go: the agent's own folder (binDir), else a temporary one.
function binDir() {
  var d = cfg.dir || path.join(process.env.TMPDIR || '/tmp', 'tivibro-fmt');
  try { fs.mkdirSync(d); } catch (e) {}
  return d;
}
/* One build of one program (a: armv7 or aarch64): the copy already unpacked if it runs, else its .gz downloaded from
   the release, checked, unpacked, made runnable and tried.  cb(err, path). */
function prepareOne(name, a, cb) {
  var dir = binDir(), final = path.join(dir, TAG + '-' + name + '-' + a), tmp = final + '.part';
  var gz = cfg.bundle ? path.join(cfg.bundle, name + '-' + a + '.gz') : final + '.gz';
  var want = str((cfg.sums[a] || {})[name]).toLowerCase();
  if (fs.existsSync(final)) return tryRun(name, final, function (e) { if (!e) return cb(null, final); rm(final); unpack(); });
  unpack();
  function unpack() {
    if (!/^[0-9a-f]{64}$/.test(want)) return cb(new Error('this TiviBro doesn\'t carry ' + name + ' yet'));
    if (cfg.bundle) return check();
    // Downloaded (ffmpeg.js's downloader: redirects followed, old TVs' certificates handled), then checked.
    require('./ffmpeg').download(cfg.base + name + '-' + a + '.gz', gz, MAX_BYTES, function () {}, function (e) {
      if (e) { rm(gz); return cb(new Error('couldn\'t download ' + name + ': ' + e.message)); }
      check();
    });
  }
  // The downloaded .gz goes once it's unpacked or refused (a test's bundle stays).
  function drop() { if (!cfg.bundle) rm(gz); }
  function check() {
    sha256(gz, function (e, hex) {
      if (e) { drop(); return cb(new Error('this TiviBro doesn\'t carry ' + name)); }
      if (hex !== want) { drop(); return cb(new Error(name + ' didn\'t match its checksum')); }
      var out = fs.createWriteStream(tmp, { mode: parseInt('700', 8) }), z = zlib.createGunzip(), done = false;
      function fin(err) {
        if (done) return; done = true;
        drop();
        if (err) { rm(tmp); return cb(err); }
        try { fs.chmodSync(tmp, parseInt('700', 8)); fs.renameSync(tmp, final); } catch (e2) { rm(tmp); return cb(e2); }
        tryRun(name, final, function (e3) { if (e3) { rm(final); return cb(e3); } cb(null, final); });
      }
      z.on('error', fin); out.on('error', fin); out.on('close', function () { fin(null); });
      fs.createReadStream(gz).on('error', fin).pipe(z).pipe(out);
    });
  }
}
/* cb(err, path): the program to run, the TV's own first.  Several asks for the same one while it's being unpacked
   share the one unpacking; the answer is kept for later asks. */
function tool(name, cb) {
  if (PROGRAMS.indexOf(name) < 0) { var s = system(name); return cb(s ? null : new Error('This TV doesn\'t have ' + name), s); }
  if (ready[name]) return cb(null, ready[name]);
  var own = system(name);
  if (own) return cb(null, own);
  if (waiting[name]) return waiting[name].push(cb);
  waiting[name] = [cb];
  var list = arches();
  (function next(i, firstErr) {
    if (i >= list.length) return end(firstErr || new Error('This TV doesn\'t have ' + name + ', which formatting needs.'));
    prepareOne(name, list[i], function (e, file) { if (!e) return end(null, file); next(i + 1, firstErr || e); });
  })(0, null);
  function end(e, file) {
    var l = waiting[name]; delete waiting[name];
    if (!e) ready[name] = file;
    l.forEach(function (f) { f(e, file); });
  }
}
/* cb(missing, paths): every program named, found or unpacked; missing lists the ones neither the TV nor TiviBro
   has.  One after another (an unpacking each at most). */
function tools(names, cb) {
  var paths = {}, missing = [];
  (function next(i) {
    if (i >= names.length) return cb(missing, paths);
    tool(names[i], function (e, p) { if (e || !p) missing.push(names[i]); else paths[names[i]] = p; next(i + 1); });
  })(0);
}
// Which of the four this TiviBro carries (a published release with checksums), for Settings to offer every file system.
function carried() { var s = cfg.sums; return PROGRAMS.filter(function (n) { return Object.keys(s).some(function (a) { return /^[0-9a-f]{64}$/.test(str((s[a] || {})[n])); }); }); }

module.exports = {
  tool: tool, tools: tools, system: system, carried: carried, TAG: TAG, SHA256: SHA256, PROGRAMS: PROGRAMS,
  binDir: function (d) { cfg.dir = d; ready = {}; },
  // tests: where the .gz files and system tools are (bundle, or base to download from), the checksums and the arch
  _config: function (o) { ['sums', 'base', 'bundle', 'dir', 'arch', 'sys'].forEach(function (k) { if (o[k] !== undefined) cfg[k] = o[k]; }); ready = {}; }
};
