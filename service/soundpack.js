/* DTS and Dolby TrueHD on a rooted TV (Settings > Audio and subtitles > DTS and TrueHD on this TV).

   LG's webOS 25 firmware (also on the C2 after its update) has no DTS or TrueHD decoder, so TiviBro converts those
   tracks to Dolby Digital.  The DTS Restore Plus project (github.com/josippapez/dts_restore_plus, by josippapez,
   LGPL-2.1) puts real decoders back on rooted TVs whose firmware it has verified: DTS and DTS-HD MA up to 7.1,
   TrueHD and MLP, decoded on the TV at full quality.  TiviBro carries its package so nobody needs a second app:
     1. the package (about 31 MB) comes from TiviBro's own copy of their release (tag below, checked by SHA-256),
        onto the TV's storage, and is unpacked there;
     2. their read-only firmware check runs first: only a TV it calls "verified" goes on (never forced from here);
     3. their install.sh turns it on, their uninstall.sh turns it off, both as root through the Homebrew Channel
        (soundpack.sh), in the background, since they restart the TV's media pipeline.
   While it is on, the app plays DTS and TrueHD as they are (Caps.extra), with no conversion.

   create({ exec(command, cb(err, stdout)), log }) gives { status(cb), turn(on, cb) }.  exec is the Homebrew
   Channel's (service.js); without root it fails, and status says so. */
'use strict';
var fs = require('fs'), path = require('path');
var Ffmpeg = require('./ffmpeg'), Storage = require('./storage');

var UPSTREAM = 'webos25-2.86.8';                       // their release this copy is of
var TAG = 'soundpack-' + UPSTREAM;
var FILE = 'dts_restore_plus-restore-' + UPSTREAM + '.tar.gz';
var URL = 'https://github.com/ohmybahgosh/TiviBro/releases/download/' + TAG + '/' + FILE;
var SHA256 = '0ad7e50f8078b55d0b88dac672ced207145b91825d796ece82ebdb19ee2c2725';
var MAX = 64 * 1024 * 1024;
var SCRIPT = path.join(__dirname, 'soundpack.sh');

function q(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
// "key=value" lines into an object.
function lines(out) {
  var o = {};
  String(out || '').split(/\r?\n/).forEach(function (l) { var m = /^([A-Za-z]+)=(.*)$/.exec(l.trim()); if (m) o[m[1].toLowerCase()] = m[2]; });
  return o;
}

/* One per helper (service.js): the download's progress, their firmware check's last refusal, and status() /
   turn() as described at the top. */
function create(opts) {
  var cfg = { url: URL, sha: SHA256, dir: null };
  var dl = { state: 'none', percent: 0, error: '' }, getting = false, waiting = [];
  function log(o) { try { if (opts.log) opts.log(o); } catch (e) {} }
  function dir() { return cfg.dir || Storage.sub('soundpack'); }
  function pkgDir() { return path.join(dir(), UPSTREAM); }
  function run(args, cb) { opts.exec('sh ' + q(SCRIPT) + ' ' + args, cb); }
  function unpacked() { try { return fs.statSync(path.join(pkgDir(), 'restore', 'install.sh')).isFile(); } catch (e) { return false; } }

  /* The package on the TV's storage, unpacked: downloaded and checked the first time.  cb(err). */
  function ensure(cb) {
    if (unpacked()) return cb(null);
    waiting.push(cb);
    if (getting) return;
    getting = true;
    function end(e) {
      getting = false; dl.state = e ? 'failed' : 'ready'; dl.error = e ? e.message : ''; dl.percent = e ? 0 : 100;
      log({ lv: e ? 'warn' : 'info', event: e ? 'soundpack download failed' : 'soundpack ready', e: e ? e.message : undefined });
      var w = waiting; waiting = []; w.forEach(function (f) { f(e); });
    }
    var d; try { d = dir(); } catch (e) { return end(e); }
    var file = path.join(d, FILE), part = file + '.part';
    dl.state = 'getting'; dl.percent = 0;
    Ffmpeg.download(cfg.url, part, MAX, function (got, total) { if (total) dl.percent = Math.floor(got * 100 / total); }, function (e) {
      if (e) { try { fs.unlinkSync(part); } catch (x) {} return end(e); }
      Ffmpeg.sha256(part, function (e2, h) {
        if (e2 || h !== cfg.sha) { try { fs.unlinkSync(part); } catch (x) {} return end(e2 || new Error('the download didn\'t match (checksum)')); }
        fs.renameSync(part, file);
        run('unpack ' + q(file) + ' ' + q(pkgDir()), function (e3, out) {
          try { fs.unlinkSync(file); } catch (x) {}           // the unpacked folder is what's kept
          if (e3 || !/unpacked/.test(out || '')) return end(e3 || new Error(String(out || '').trim().replace(/^failed: /, '') || 'could not unpack'));
          end(null);
        });
      });
    });
  }

  /* Where things stand: { state: 'on' | 'off' | 'busy' | 'getting' | 'noroot', by, last, verdict, reason,
     percent, error }.  'by' is 'other' when the DTS Enabler app turned it on rather than TiviBro. */
  function status(cb) {
    run('status', function (e, out) {
      if (e) return cb({ state: 'noroot', error: e.message });
      var s = lines(out), r = { state: s.state || 'off', by: s.by || '', last: s.last || '', percent: dl.percent, error: dl.error, upstream: UPSTREAM };
      if (getting) r.state = 'getting';
      var m = /^(APPLIED|REFUSED|FAILED|REMOVED)=(.*)$/.exec(r.last);
      if (m) { r.result = m[1].toLowerCase(); r.verdict = m[2]; }
      if (lastCheck) { r.verdict = lastCheck.verdict; r.reason = lastCheck.reason; r.refused = true; }
      cb(r);
    });
  }
  var lastCheck = null;

  /* On: the package, their firmware check (a TV they haven't verified is refused, with their reason), then their
     install in the background.  Off: their uninstall.  cb(err, status) right away; status says 'busy' meanwhile. */
  function turn(on, cb) {
    ensure(function (e) {
      if (e) return cb(e);
      if (!on) return run('remove ' + q(pkgDir()), function (e2, out) { done(e2, out); });
      run('check ' + q(pkgDir()), function (e2, out) {
        if (e2) return cb(e2);
        var c = lines(out);
        log({ lv: 'info', event: 'soundpack check', verdict: c.verdict, reason: c.reason, label: c.label });
        // Kept to show in Settings when they refuse this TV; a TV they accept clears it.
        lastCheck = c.verdict !== 'verified' && c.verdict !== 'forced' ? { verdict: c.verdict || 'unverified', reason: c.reason || '' } : null;
        if (lastCheck) return cb(new Error(c.reason || 'this TV\'s firmware isn\'t on their verified list'));
        run('install ' + q(pkgDir()), function (e3, out3) { done(e3, out3); });
      });
    });
    function done(e, out) {
      if (e || /^failed: /m.test(out || '')) return cb(e || new Error(String(out).trim().replace(/^failed: /, '')));
      log({ lv: 'info', event: on ? 'soundpack turning on' : 'soundpack turning off' });
      status(function (s) { cb(null, s); });
    }
  }

  return { status: status, turn: turn, _config: function (o) { for (var k in o) cfg[k] = o[k]; } };
}

module.exports = { create: create, TAG: TAG, UPSTREAM: UPSTREAM, FILE: FILE, URL: URL, SHA256: SHA256, _lines: lines };
