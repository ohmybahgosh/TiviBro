/* TiviBro's helper asks for three permissions it is refused in developer mode (service/grant.sh says
   which and why).  On a rooted TV the Homebrew Channel can run grant.sh as root; the helper does that
   once when TiviBro opens, if the TV's manifest for TiviBro doesn't list the extra permissions yet
   (an in-app update writes it afresh), or an older grant lacks a group added since.  The groups apply to the helper from its next start.
   Not rooted, or the manifest can't be read: nothing happens, and the helper keeps its fallbacks
   (a reminder shows even if the screensaver is on). */
'use strict';
var fs = require('fs'), path = require('path');
var DIR = '/var/luna-service2-dev';
var PERMS = DIR + '/client-permissions.d/app.tivibro.tv.service.perms.json';
// The groups grant.sh adds (keep in step with it).  The newest last: missing() looks for it.
var GROUPS = ['tv.management', 'applications.internal', 'bluetooth.query'];

/* On a rooted TV: gives TiviBro's service the luna rights it lacks (the power state, alarms) by writing its manifest
   and permissions, once, when they're missing. */
function create(opts) {
  var call = opts.call, log = opts.log || function () {}, dir = opts.dir || DIR;
  var manifest = dir + '/manifests.d/app.tivibro.tv.json', perms = dir + '/client-permissions.d/app.tivibro.tv.service.perms.json';
  var tried = false;
  // true: missing; false: there; null: can't tell (no manifest, or not readable from here).
  function missing() {
    var m;
    try { m = JSON.parse(fs.readFileSync(manifest, 'utf8')); } catch (e) { return null; }
    if ((m.clientPermissionFiles || []).indexOf(perms) < 0) return true;
    try { return JSON.stringify(JSON.parse(fs.readFileSync(perms, 'utf8'))).indexOf(GROUPS[GROUPS.length - 1]) < 0; }
    catch (e) { return true; }
  }
  function ensure(cb) {
    cb = cb || function () {};
    if (tried) return cb('already tried');
    var need = missing();
    if (need !== true) return cb(need === false ? 'granted' : 'unknown');
    tried = true;
    call('luna://org.webosbrew.hbchannel.service/exec', { command: 'sh ' + JSON.stringify(path.join(opts.here || __dirname, 'grant.sh')) }, function (res) {
      var out = String(res && (res.stdoutString || res.stdout) || '').trim();
      var ok = res && res.returnValue !== false && /granted/.test(out);
      log({ lv: ok ? 'info' : 'warn', event: ok ? 'permissions added (power state, app in front, Bluetooth address)' : 'permissions not added', e: ok ? undefined : (res && (res.errorText || res.stderrString)) || out || 'no answer' });
      cb(ok ? 'added' : 'failed');
    });
  }
  return { ensure: ensure, missing: missing };
}
module.exports = { create: create, PERMS: PERMS };
