/* USB headphones and speakers on a rooted TV (Settings > Audio and subtitles > USB headphones and speakers).

   LG's sound system has a "USB Device" output in its own Sound Out menu that it offers on one model only.  The
   USB Audio homebrew app turns it on for any TV that has it, and TiviBro shares that switch: it ships USB Audio's
   own script (app/assets/usb-audio.sh, with ua.js beside it), unchanged, and runs it as root through the Homebrew
   Channel with its own app id as the owner.  The script keeps one line per app that wants it on, so neither app
   undoes the other, and it does all the work: TiviBro never touches the shared files, the startup hook, configd
   (webOS 22 to 25) or systemprofile (webOS 26, where the script adds its switch on a RAM copy of /var/webos-profile
   and LG's files never change) itself, and never switches the sound by itself (only when "use" is asked for).
   status --json says which way it works ("mode": "configd" or "profile").

   create({ exec(command, cb(err, stdout)), log, script }) gives { status(cb), turn(on, cb), use(cb), test(side, cb) }.
   exec is the Homebrew Channel's (service.js); without root it fails, and status says so. */
'use strict';
var path = require('path');

var OWNER = 'app.tivibro.tv';
// The app's own folder (the service sits beside it): .../palm/services/<id>.service -> .../palm/applications/<id>
var SCRIPT = path.join(__dirname, '..', '..', 'applications', OWNER, 'assets', 'usb-audio.sh');

function q(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
// The script's words, on one line, for an error to show ("Not turned on:" and the reasons under it).
function said(out) { return String(out || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).join('  '); }

/* One per helper (service.js).  status(cb): the script's status --json, plus { mine, others } from its owners, or
   { state: 'unavailable', error } when it can't run (no root, an old Homebrew Channel). */
function create(opts) {
  var busy = false, script = opts.script || SCRIPT;
  function log(o) { try { if (opts.log) opts.log(o); } catch (e) {} }
  function run(args, cb) { opts.exec('sh ' + q(script) + ' ' + args, cb); }

  function status(cb) {
    run('status --json', function (e, out) {
      var j = null; try { j = JSON.parse(String(out || '').trim().split('\n').pop()); } catch (x) {}
      if (e || !j) return cb({ state: 'unavailable', supported: false, fails: [], error: e ? e.message : 'no answer from the script', busy: busy });
      var owners = j.owners || [];
      j.mine = owners.indexOf(OWNER) >= 0;
      j.others = owners.filter(function (o) { return o !== OWNER; });
      j.busy = busy;
      cb(j);
    });
  }
  // After a change: the error (the script's own words) or null, then the new status.
  function then(what, cb) {
    return function (e, out) {
      busy = false;
      log({ lv: e ? 'warn' : 'info', event: 'usb audio ' + what, e: e ? said(e.out) || e.message : undefined });
      status(function (st) { cb(e ? new Error(said(e.out) || e.message) : null, st); });
    };
  }

  /* On or off for TiviBro.  Off while another app (or SSH) still wants it: it stays on, and status says who. */
  function turn(on, cb) {
    if (busy) return cb(new Error('Still working on the last change'));
    busy = true;
    run((on ? 'on' : 'off') + ' --owner ' + OWNER, then(on ? 'on' : 'off', cb));
  }
  // Sound Out to the plugged-in USB device, when asked (never by itself).
  function use(cb) { run('use', then('use', cb)); }
  // A 3 second tone through the current output: both sides, or the left or the right.
  function test(side, cb) { run('test' + (side === 'left' || side === 'right' ? ' ' + side : ''), then('test', cb)); }
  return { status: status, turn: turn, use: use, test: test, SCRIPT: script };
}

module.exports = { create: create, OWNER: OWNER };
