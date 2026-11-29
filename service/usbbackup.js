/* Backups on a USB drive in the TV (Settings > Backups and restore points > On a USB drive).

   The same locked file the web editor downloads (editor.js seal: AES-256-GCM, a key from the passphrase you pick),
   written to "TiviBro Backups" on the drive, so it can be put back on this TV, another TV, or from a computer through
   the web editor.  The helper reaches USB drives on a rooted TV (webOS keeps them from apps in developer mode); the
   drives are the ones recordings use (record.js drives()).

   create({ drives, seal, open }) gives { list(cb), save(backup, pass, cb), read(drive, name, pass, cb) }.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs'), path = require('path');

var FOLDER = 'TiviBro Backups', EXT = '.tivibro', MAX_BYTES = 32 * 1024 * 1024;

// "TiviBro backup 2026-11-29 13.45.tivibro" (no characters FAT or exFAT refuse).
function fileName(d) {
  var p = function (x) { return (x < 10 ? '0' : '') + x; };
  return 'TiviBro backup ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + EXT;
}
// A name read back from the phone or the app: only one of ours, in our folder (never a path).
function safeName(n) { n = String(n || ''); return /^[^\\/\x00-\x1f]{1,120}\.tivibro$/.test(n) && n.indexOf('..') < 0 ? n : ''; }

// One per helper (service.js): opts.drives() lists the USB partitions, opts.seal and opts.open are editor.js's.
function create(opts) {
  function drives() { try { return opts.drives() || []; } catch (e) { return []; } }
  function driveBy(name) { return drives().filter(function (d) { return d.name === name; })[0] || null; }

  /* The backups on every drive, newest first: [{ drive, name, at, size }].  cb({ drives, files }). */
  function list(cb) {
    var ds = drives(), files = [];
    ds.forEach(function (d) {
      var dir = path.join(d.dir, FOLDER), names = [];
      try { names = fs.readdirSync(dir); } catch (e) { return; }
      names.forEach(function (n) {
        if (!safeName(n)) return;
        try { var st = fs.statSync(path.join(dir, n)); if (st.isFile()) files.push({ drive: d.name, name: n, at: st.mtime.getTime(), size: st.size }); } catch (e) {}
      });
    });
    files.sort(function (a, b) { return b.at - a.at; });
    cb({ drives: ds.map(function (d) { return { name: d.name, freeMB: d.freeMB }; }), files: files.slice(0, 50) });
  }

  /* Locked with the passphrase and written to the first drive (the one recordings use).  cb(err, { drive, name }). */
  function save(backup, pass, cb) {
    var d = drives()[0];
    if (!d) return cb(new Error('No USB drive TiviBro can write to.  Plug one in (on a rooted TV), then try again.'));
    if (typeof pass !== 'string' || pass.length < 8) return cb(new Error('Pick a passphrase of at least 8 characters to protect the backup.'));
    opts.seal(backup, pass, function (e, env) {
      if (e) return cb(e);
      var dir = path.join(d.dir, FOLDER), name = fileName(new Date()), file = path.join(dir, name);
      try { fs.mkdirSync(dir); } catch (x) { if (x.code !== 'EEXIST') return cb(new Error('Could not make a folder on the drive (' + x.code + ').')); }
      // Written beside it first, then renamed: a drive pulled out halfway leaves the last good backup as it was.
      fs.writeFile(file + '.part', JSON.stringify(env), function (e2) {
        if (e2) return cb(new Error('Could not write to the drive (' + (e2.code || e2.message) + ').'));
        fs.rename(file + '.part', file, function (e3) { if (e3) return cb(new Error('Could not write to the drive (' + e3.code + ').')); cb(null, { drive: d.name, name: name }); });
      });
    });
  }

  /* One backup read back and opened with its passphrase.  cb(err, backup). */
  function read(drive, name, pass, cb) {
    var d = driveBy(drive), n = safeName(name);
    if (!d || !n) return cb(new Error('That backup is no longer on the drive.'));
    var file = path.join(d.dir, FOLDER, n);
    fs.stat(file, function (e, st) {
      if (e || !st.isFile()) return cb(new Error('That backup is no longer on the drive.'));
      if (st.size > MAX_BYTES) return cb(new Error('That file is too large to be a TiviBro backup.'));
      fs.readFile(file, 'utf8', function (e2, text) {
        var env = null; try { env = JSON.parse(text); } catch (x) {}
        if (e2 || !env || env.app !== 'TiviBro') return cb(new Error('That is not a TiviBro backup file.'));
        if (env.kind === 'backup') return cb(null, env);            // an old unlocked one
        if (env.kind !== 'backup-encrypted') return cb(new Error('That is not a TiviBro backup file.'));
        opts.open(env, String(pass || ''), cb);
      });
    });
  }
  return { list: list, save: save, read: read };
}

module.exports = { create: create, FOLDER: FOLDER, _fileName: fileName, _safeName: safeName };
