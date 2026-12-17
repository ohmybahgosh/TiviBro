/* webOS JS service wrapper for the relay.  The app subscribes to "start"; while that
   subscription is open (and an activity holds the service), the relay keeps running.
   When the app closes, the subscription drops and the service shuts down on its own, unless the
   phone app connection is on (companion.js): then the helper stays, with only that LAN server
   running, and an activity every 5 minutes brings it back after the TV restarts or webOS stops it.
   install.sh also adds one that isn't part of the package (an update removes the package's own); the
   wake call below ends either for good once the phone app connection is off. */
'use strict';
var Service = require('webos-service');
var proxy = require('./proxy');

var service = new Service('app.tivibro.tv.service');
// Logged and carried on; several close together and the helper starts over (watchdog.js, issue #153).
var watchdog = null;
/* An error nothing caught: logged, and counted by the watchdog.  A connection the other side dropped is only a warning
   (issue #446: Node 0.12 on webOS 4 throws read ECONNRESET from a socket with nobody listening). */
process.on('uncaughtException', function (e) {
  var dropped = e && /^(ECONNRESET|ETIMEDOUT|EPIPE|ECONNABORTED)$/.test(e.code || '');
  proxy.log(dropped ? { lv: 'warn', event: 'connection dropped', e: e.message } : { lv: 'error', event: 'uncaught exception', e: e && (e.stack || e.message) });
  if (watchdog) watchdog.error(e);
});
var crypto = require('crypto');
var relay = null, port = 0, subs = 0, activity = null, idleTimer = null;
// Only TiviBro may switch the web editor and the phone app connection (see proxy.js): it gets this with the start reply.
var CTL = crypto.randomBytes(16).toString('hex');
var PORTS = [47811, 47812, 47813, 47814, 47815];
var homefeed = require('./homefeed');                // what launchers on the TV read (homefeed.js)
// Reminders while TiviBro is closed (remind.js): the activity manager calls "fire" at reminder time.
var alertN = 0;
function lcallP(uri, params, cb) { try { service.call(uri, params, function (m) { cb(m && m.payload || {}); }); } catch (e) { cb({ returnValue: false, errorText: e.message }); } }
var reminders = require('./remind').create({
  call: lcallP,
  log: function (o) { proxy.log(o); },
  // Rooted TVs: the alert the TV refuses TiviBro, sent as root by alert.sh through the Homebrew Channel.
  // The alert goes in a file; the command line only ever carries a number.
  rootAlert: function (alert, cb) {
    var n = (Date.now() % 1e9) * 10 + (alertN++ % 10), f = require('path').join(__dirname, 'alert-' + n + '.json');
    try { require('fs').writeFileSync(f, JSON.stringify(alert)); } catch (e) { return cb(false, 'not written: ' + e.message); }
    lcallP('luna://org.webosbrew.hbchannel.service/exec', { command: 'sh ' + JSON.stringify(require('path').join(__dirname, 'alert.sh')) + ' ' + n }, function (res) {
      var out = String(res && (res.stdoutString || res.stdout) || '');
      try { require('fs').unlinkSync(f); } catch (e) {}
      var id = /"alertId"\s*:\s*"([A-Za-z0-9._\-]{1,80})"/.exec(out);
      cb(res && res.returnValue !== false && /"returnValue"\s*:\s*true/.test(out), (res && res.errorText) || out.slice(0, 200), id ? id[1] : '');
    });
  },
  // The power state and the app in front, asked as root when developer mode refuses them (remind.js inUse).  Only
  // these two fixed questions: nothing from a reminder reaches the command line.
  rootAsk: function (uri, cb) {
    var Q = { 'luna://com.webos.service.tvpower/power/getPowerState': 1, 'luna://com.webos.applicationManager/getForegroundAppInfo': 1 };
    if (!Object.prototype.hasOwnProperty.call(Q, uri)) return cb(null);
    lcallP('luna://org.webosbrew.hbchannel.service/exec', { command: 'luna-send -n 1 -w 3000 ' + uri + " '{}'" }, function (res) {
      var out = String(res && (res.stdoutString || res.stdout) || ''), j = null;
      try { j = JSON.parse(out); } catch (e) {}
      cb(res && res.returnValue !== false && j ? j : null);
    });
  },
  grant: function () { if (typeof grant !== 'undefined' && grant) grant.ensure(); },
  // And closed again as root after a few seconds (an alert made as root may only be closed by root).
  rootClose: function (id, cb) {
    if (!/^[A-Za-z0-9._\-]{1,80}$/.test(id || '')) return cb(false);
    lcallP('luna://org.webosbrew.hbchannel.service/exec', { command: 'sh ' + JSON.stringify(require('path').join(__dirname, 'alert.sh')) + ' close ' + id }, function (res) { cb(res && res.returnValue !== false); });
  }
});

// Rooted TVs: the two permissions developer mode leaves out (grant.js), added once through the Homebrew Channel.
var grant = require('./grant').create({
  call: function (uri, params, cb) { try { service.call(uri, params, function (m) { cb(m && m.payload || {}); }); } catch (e) { cb({ returnValue: false, errorText: e.message }); } },
  log: function (o) { proxy.log(o); }
});

proxy.log({ lv: 'info', event: 'service loaded', node: process.version });

/* The TV's power changes (turned off, standby), kept in power.json, so the app can tell that its last
   session ended because the TV went off, not because it crashed.  Best effort: the call may be refused. */
var fs = require('fs'), path = require('path'), POWER = path.join(__dirname, 'power.json'), powerSub = null;
/* The TV's power state now ("Active", "Screen Off", "Active Standby"…), for the phone app: a TV kept on the network in
   standby (Quick Start+, a USB network adapter's Wi-Fi standby) still answers it, and is off to whoever holds the phone. */
var powerNow = '';
try { proxy.SYS.power = JSON.parse(fs.readFileSync(POWER, 'utf8')) || []; } catch (e) {}
function watchPower() {
  if (powerSub) return;
  try {
    powerSub = service.subscribe('luna://com.webos.service.tvpower/power/getPowerState', { subscribe: true });
    powerSub.on('response', function (m) {
      if (m && m.payload && m.payload.returnValue === false) { proxy.log({ lv: 'warn', event: 'power state refused', e: m.payload.errorText || m.payload.errorCode }); return; }
      var st = m && m.payload && m.payload.state;
      if (st) powerNow = String(st).slice(0, 40);
      if (!st || st === 'Active' || st === 'Screen Off') return;
      proxy.SYS.power.push({ t: Date.now(), state: String(st).slice(0, 40) });
      proxy.SYS.power = proxy.SYS.power.slice(-10);
      try { fs.writeFileSync(POWER, JSON.stringify(proxy.SYS.power)); } catch (e) {}
    });
  } catch (e) { proxy.log({ lv: 'warn', event: 'power state not available', e: e.message }); }
}

function listen(i, cb) {
  if (relay && port) return cb(null, port);
  if (i >= PORTS.length) { proxy.log({ lv: 'error', event: 'no free port', tried: PORTS }); return cb(new Error('no free port (tried ' + PORTS.join(', ') + ')')); }
  relay = proxy.create({ companion: companion, ctl: CTL });
  relay.server.once('error', function (e) {
    proxy.log({ lv: 'error', event: 'listen failed', port: PORTS[i], e: e.code || e.message });
    relay = null; listen(i + 1, cb);
  });
  relay.server.listen(PORTS[i], '127.0.0.1', function () { port = PORTS[i]; proxy.log({ lv: 'info', event: 'relay listening', port: port }); cb(null, port); });
}

/* The phone app connection.  TiviBro is opened with launch params when a phone asks for it. */
var APP = 'app.tivibro.tv', WAKE = 'tivibro-companion', AM = 'luna://com.palm.activitymanager';
function lcall(uri, params, cb) {
  try { service.call(uri, params, function (m) { cb((m && m.payload) || {}); }); } catch (e) { cb({ returnValue: false, errorText: e.message }); }
}
require('./record').setCall(lcall);      // the Homebrew Channel's root exec starts the recording agent on a rooted TV (record.js)
/* A command run as root through the Homebrew Channel, for soundpack.js and usbaudio.js.  cb(err, stdout); a
   command that fails carries what it wrote on err.out.  No Homebrew Channel (a TV that isn't rooted): an error. */
function hbExec(command, cb) {
  lcall('luna://org.webosbrew.hbchannel.service/exec', { command: command }, function (r) {
    if (!r || r.returnValue === false) {
      var e = new Error((r && r.errorText) || 'needs a rooted TV');
      e.out = String((r && (r.stdoutString || '') + '\n' + (r.stderrString || '')) || '');
      return cb(e);
    }
    cb(null, String(r.stdoutString || r.stdout || ''));
  });
}
// DTS and TrueHD on a rooted TV (soundpack.js): DTS Restore Plus's package.
var soundpack = require('./soundpack').create({ log: function (o) { proxy.log(o); }, exec: hbExec });
/* USB headphones and speakers on a rooted TV (usbaudio.js): LG's hidden USB output, shared with the USB Audio app. */
/* Backups on a USB drive (usbbackup.js): the drives recordings use, locked as the web editor's files are. */
var usbBackup = require('./usbbackup').create({ drives: function () { return require('./record').drives(); }, seal: require('./editor').seal, open: require('./editor').open });
var usbAudio = require('./usbaudio').create({ log: function (o) { proxy.log(o); }, exec: hbExec });
var companion = require('./companion').create({
  soundpack: soundpack, usbAudio: usbAudio, usbBackup: usbBackup,
  dir: __dirname, alt: function () { return require('./kv').sub('companion'); }, log: function (o) { proxy.log(o); }, version: require('./package.json').version,
  launch: function (params, cb) {
    lcall('luna://com.webos.applicationManager/launch', { id: APP, params: params }, function (r) {
      cb(r.returnValue === false ? new Error(r.errorText || 'the TV refused') : null);
    });
  },
  sysinfo: function (cb) {
    lcall('luna://com.webos.service.tv.systemproperty/getSystemInfo', { keys: ['modelName', 'sdkVersion'] }, function (r) {
      var out = { model: r.modelName || '', webos: r.sdkVersion || '' };
      lcall('luna://com.webos.settingsservice/getSystemSettings', { category: 'network', keys: ['deviceName', 'wolwowlOnOff', 'bleAdvertisingOnOff'] }, function (n) {
        out.name = (n.settings && n.settings.deviceName) || '';
        // "Turn on via Wi-Fi" (Mobile TV On): what lets the phone wake the TV.
        out.wol = n.settings && n.settings.wolwowlOnOff != null ? String(n.settings.wolwowlOnOff) === 'true' : null;
        // Bluetooth advertising: what lets the phone wake the TV over Bluetooth (blewake.js).
        out.woble = n.settings && n.settings.bleAdvertisingOnOff != null ? String(n.settings.bleAdvertisingOnOff) === 'on' : null;
        // The built-in Wi-Fi and Ethernet cards, for Wake-on-LAN even when another card (a USB adapter) is in use.
        lcall('luna://com.webos.service.connectionmanager/getinfo', {}, function (c) {
          out.macs = [c.wiredInfo, c.wifiInfo].map(function (x) { return x && x.macAddress ? String(x.macAddress).toLowerCase() : ''; }).filter(Boolean);
          // The TV's own Bluetooth address, which the phone puts in its wake advertisement (as ThinQ does).
          lcall('luna://com.webos.service.bluetooth2/adapter/getStatus', {}, function (b) {
            var ad = Array.isArray(b.adapters) && b.adapters[0], bt = String(ad && ad.adapterAddress || '').toLowerCase();
            out.bt = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(bt) ? bt : '';
            proxy.log({ lv: 'info', event: 'companion: this TV', model: out.model, webos: out.webos, name: out.name, wol: out.wol, cards: out.macs.length,
              bt: !!out.bt, woble: out.woble, btError: b.returnValue === false ? (b.errorText || b.errorCode) : undefined });
            cb(out);
          });
        });
      });
    });
  },
  app: function () { return { open: subs > 0, visible: reminders.visible }; },
  // The reminders to come, for the phone app while TiviBro is closed (its own list when open).
  reminders: function () { return reminders.upcoming(); },
  power: function () { return powerNow; },
  // The TV's own volume, for the phone's remote (works whether TiviBro is open or not).
  volume: function (dir, cb) {
    var A = 'luna://com.webos.service.audio/master/';
    function read() {
      lcall(A + 'getVolume', {}, function (v) {
        var s = v.volumeStatus || v;
        cb(null, v.returnValue === false ? null : { level: +(s.volume != null ? s.volume : -1), muted: !!(s.muteStatus != null ? s.muteStatus : s.muted) });
      });
    }
    if (dir === 'mute') {
      return lcall(A + 'getVolume', {}, function (v) {
        var s = v.volumeStatus || v, muted = !!(s.muteStatus != null ? s.muteStatus : s.muted);
        lcall(A + 'muteVolume', { muteVolume: !muted }, function (r) { if (r.returnValue === false) return cb(new Error(r.errorText || 'refused')); read(); });
      });
    }
    lcall(A + (dir === 'up' ? 'volumeUp' : 'volumeDown'), {}, function (r) { if (r.returnValue === false) return cb(new Error(r.errorText || 'refused')); read(); });
  },
  /* Turn the TV off, as its remote's power button does.  tvpower's powerOff first; where an app's helper
     isn't let call it, the Homebrew Channel's root exec (a rooted TV) sends the same call. */
  powerOff: function (cb) {
    var P = 'luna://com.webos.service.tvpower/power/powerOff', args = { reason: 'remoteKey' };
    lcall(P, args, function (r) {
      if (r.returnValue !== false) return cb(null);
      lcall('luna://org.webosbrew.hbchannel.service/exec', { command: 'luna-send -n 1 ' + P + ' \'' + JSON.stringify(args) + '\'' }, function (h) {
        cb(h && h.returnValue !== false ? null : new Error(r.errorText || (h && h.errorText) || 'refused'));
      });
    });
  },
  /* The screen off or on again, the TV still on (the TV's own "Screen off": sound and picture stop, any button
     brings them back), for TiviBro's screensaver set to turn the screen off (saver.js).  webOS 6 and later want
     standbyMode; older ones take nothing.  Where the helper isn't let call it, the Homebrew Channel's root exec
     (a rooted TV) sends the same call. */
  screen: function (on, cb) {
    watchPower();                       // its state, so TiviBro can tell when a button turned the screen on again
    var P = 'luna://com.webos.service.tvpower/power/' + (on ? 'turnOnScreen' : 'turnOffScreen'), tries = [{}, { standbyMode: 'active' }], i = 0, last = null;
    function next() {
      if (i >= tries.length * 2) return cb(new Error((last && last.errorText) || 'refused'));
      var args = tries[i % tries.length], root = i >= tries.length; i++;
      var done = function (r) { if (r && r.returnValue !== false && !(root && !/"returnValue"\s*:\s*true/.test(String(r.stdoutString || r.stdout || '')))) return cb(null); last = r; next(); };
      if (!root) lcall(P, args, done);
      else lcall('luna://org.webosbrew.hbchannel.service/exec', { command: 'luna-send -n 1 -w 3000 ' + P + ' \'' + JSON.stringify(args) + '\'' }, done);
    }
    next();
  },
  /* The remote's Guide button opening TiviBro (guidekey.sh), on a rooted TV: op 'install', 'remove' or 'status',
     run as root through the Homebrew Channel.  cb(error, 'on' | 'off').  No Homebrew Channel: an error. */
  guideKey: function (op, cb) {
    if (!/^(install|remove|status)$/.test(op)) return cb(new Error('bad op'));
    lcall('luna://org.webosbrew.hbchannel.service/exec', { command: 'sh ' + JSON.stringify(require('path').join(__dirname, 'guidekey.sh')) + ' ' + op }, function (r) {
      var out = String(r && (r.stdoutString || r.stdout) || ''), m = /\b(on|off)\s*$/.exec(out);
      if (!r || r.returnValue === false || !m) return cb(new Error((r && r.errorText) || out.trim().slice(0, 200) || 'needs a rooted TV'));
      cb(null, m[1]);
    });
  },
  // Wake on BLE: the phone's made-up Bluetooth address, registered with the TV's asc service (blewake.js).
  blewake: require('./blewake').create({ call: lcall, log: function (o) { proxy.log(o); } }).handle,
  editor: function () { return relay ? relay.editor : null; },
  onSwitch: function (on) { if (on) { hold(); wake(true); watchPower(); } else { wake(false); if (!subs) release(); } }
});
/* Every 5 minutes the activity manager calls "wake", which starts the helper if it isn't running
   (after the TV restarted, or webOS stopped it).  Persistent, so it outlives a restart.  That alone left the
   phone app saying the TV was off for up to five minutes after it was turned on, until TiviBro was opened.  So a
   second one is called the moment the TV's power state says it is on: at start-up, and on waking from standby. */
var WAKE_ON = 'tivibro-companion-on';
/* Turns the phone app's wake on or off: a webOS activity that starts the helper when the TV comes on (by the power
   state where allowed, else the network), so the phone finds the TV. */
function wake(on) {
  if (!on) { lcall(AM + '/cancel', { activityName: WAKE_ON }, function () {}); return lcall(AM + '/cancel', { activityName: WAKE }, function () {}); }
  /* The trigger: the TV's power state turning "Active" where TiviBro may read it (a rooted TV, after grant.js), else
     the network coming up, which every TV lets an app watch: after a restart that is moments after the TV is on.
     (webOS refuses a trigger on a service the app has no rights to: "doesn't have rights to call callback/trigger".) */
  var triggers = [
    { method: 'luna://com.webos.service.tvpower/power/getPowerState', params: { subscribe: true }, where: { prop: 'state', op: '=', val: 'Active' } },
    { method: 'luna://com.webos.service.connectionmanager/getStatus', params: { subscribe: true }, where: { prop: 'isInternetConnectionAvailable', op: '=', val: true } }
  ];
  (function tryOne(i, why) {
    /* A TV that lets no app call TiviBro back from a trigger (webOS 26 without root: "doesn't have rights to call
       callback/trigger") isn't a fault: the 5-minute wake below still runs, so it's noted, not kept as an error. */
    if (i >= triggers.length) return proxy.log({ lv: /rights to call/.test(why) ? 'info' : 'error', event: 'companion wake at power-on refused', e: why });
    lcall(AM + '/create', {
      activity: {
        name: WAKE_ON, description: 'TiviBro: the phone app connection, as soon as the TV is on',
        type: { background: true, persist: true, explicit: true },
        trigger: triggers[i],
        callback: { method: 'luna://app.tivibro.tv.service/wake', params: { on: true } }
      },
      start: true, replace: true
    }, function (r) {
      if (r.returnValue === false) return tryOne(i + 1, (why ? why + '; ' : '') + (r.errorText || r.errorCode));
      proxy.log({ lv: 'info', event: 'companion wake at power-on set', on: triggers[i].method.split('/').pop() });
    });
  })(0, '');
  lcall(AM + '/create', {
    activity: {
      name: WAKE, description: 'TiviBro: keep the phone app connection available',
      type: { background: true, persist: true, explicit: true },
      schedule: { interval: '5m' },
      callback: { method: 'luna://app.tivibro.tv.service/wake', params: {} }
    },
    start: true, replace: true
  }, function (r) { proxy.log({ lv: r.returnValue === false ? 'warn' : 'info', event: 'companion wake-up ' + (r.returnValue === false ? 'refused: ' + (r.errorText || r.errorCode) : 'scheduled') }); });
}
if (companion.on) {
  companion.start(function () {});
  hold(); wake(true); watchPower();
}

function hold() {
  if (activity) return;
  try { service.activityManager.create('tivibro-relay', function (a) { activity = a; proxy.log({ lv: 'info', event: 'keep-alive activity created' }); }); }
  catch (e) { proxy.log({ lv: 'error', event: 'keep-alive activity failed', e: e.message }); }
}
function release() {
  if (activity) { try { service.activityManager.complete(activity); } catch (e) {} activity = null; }
}

// The helper checks on itself while TiviBro uses it, and exits for a fresh start when it is stuck (watchdog.js).
watchdog = require('./watchdog').create({ port: function () { return relay ? port : 0; }, busy: function () { return subs > 0; }, log: function (o) { proxy.log(o); } });
// And from outside, for a freeze the helper's own watchdog can't see from inside (freezewatch.js, issues #256, #261).
try { require('./freezewatch').start({ log: function (o) { proxy.log(o); } }); } catch (e) { proxy.log({ lv: 'warn', event: 'freeze watch failed', e: e.message }); }
// The TV's memory in the log on 1 GB TVs, so a report after TiviBro closed shows what filled it (memlog.js).
try { require('./memlog').start(function (o) { proxy.log(o); }); } catch (e) { proxy.log({ lv: 'warn', event: 'memory log failed', e: e.message }); }
// And when its own work holds it up (a late timer), how long and what it was doing (lag.js, issue #172).
var Lag = require('./lag');
function lagDoing() {
  var d = Lag.mem();
  if (relay) d.requests = relay.stats.active;
  try { var g = require('./guide').busy(); if (g.length) d.guide = g; } catch (e) {}
  /* What the helper holds that can be big (issue #244: 78 MB of heap on a 1 GB TV with nothing playing): memory
     outside the heap (buffers), the Movies and Shows lists kept for a few minutes, the guides' description indexes. */
  try { var ex = process.memoryUsage().external; if (typeof ex === 'number') d.extMB = Math.round(ex / 1048576); } catch (e) {}
  try { var vh = require('./vod').held(); if (vh.lists) d.vod = vh.lists + ' lists, ' + vh.titles + ' titles'; } catch (e) {}
  try { var gi = require('./guide').held(); if (gi) d.guideIdx = gi; } catch (e) {}
  // Collections asked for after big work on this 1 GB TV (relieve.js): how many, and the heap before and after the last.
  try { var rs = require('./relieve').stats(); if (rs.count) d.relieved = rs.count + 'x, last ' + rs.last.why + ' ' + rs.last.heapMB.join('>') + ' MB in ' + rs.last.ms + ' ms'; } catch (e) {}
  try { var ch = companion && companion.held ? companion.held() : null; if (ch && ch.lineup) d.phoneList = ch.lineup; if (ch && ch.snapLangs) d.phoneSettings = ch.snapLangs + ' languages'; } catch (e) {}
  // The TV's own memory (memlog.js, 1 GB TVs only): free, and TiviBro's page's size, in MB.
  try { var m = require('./memlog').history().slice(-1)[0]; if (m) { d.tvFreeMB = m.free; if (m.web >= 0) d.pageMB = m.web; } } catch (e) {}
  return d;
}
Lag.create({ log: function (o) { proxy.log(o); }, doing: lagDoing });
/* And a black box for a freeze it never comes back from (issues #176-#178): what it was doing (every 2 s at first,
   then every 15 s, and whenever something is logged), in a file the next helper reads.  The latest log events say
   which job was running: an event's name, or a request's status and the end of its path (no host, no login). */
function recentLine(x) {
  if (x.event) return x.event;
  if (!x.u) return '';
  var path = String(x.u).replace(/^[a-z]+:\/\/[^\/]*/i, ''), q = path.indexOf('?'), action = /[?&]action=([\w-]+)/.exec(path);
  path = (q >= 0 ? path.slice(0, q) : path).split('/').pop().slice(0, 40);
  return (x.s || '...') + ' ' + path + (action ? '?action=' + action[1] : '');
}
/* The box on the TV's kept storage first (storage.js keepPath), so it outlives an unplug (issue #256); the helper's
   own folder and the temp folder as spares, and where older helpers left theirs. */
var box = Lag.blackbox({ file: require('./storage').keepPath('helper-state.json', __dirname),
  spare: [require('path').join(__dirname, 'helper-state.json'), require('path').join(require('os').tmpdir(), 'tivibro-helper-state.json')], log: function (o) { proxy.log(o); }, doing: lagDoing, watch: require('./freezewatch').describe,
  recent: function () { return proxy.LOG.slice(-4).map(recentLine); },
  // Which install this helper is (its own file's time): a different one in the box means an update stopped the one before.
  build: (function () { try { return String(require('fs').statSync(__filename).mtime.getTime()); } catch (e) { return ''; } })() });
proxy.watchLog(function () { box.mark(); });
process.on('exit', function () { box.close(); });
/* The box where the app can read it (issue #238): a helper frozen for good is never followed by one that reads its
   file, so Report a problem reads it instead (diag.js helperBox).  webOS keeps the helper out of the app's folder,
   so on a rooted TV a link to the box goes there, as root through the Homebrew Channel, once each start (an install
   or update replaces the folder).  Not rooted: no link, and the report goes without it. */
(function () {
  var p = require('path'), file = box.file(), link = p.join(__dirname, '..', '..', 'applications', 'app.tivibro.tv', 'helper-state.json');
  lcall('luna://org.webosbrew.hbchannel.service/exec', { command: 'ln -sf ' + JSON.stringify(file) + ' ' + JSON.stringify(link) }, function () {});
})();
// webOS ends an idle helper with SIGTERM: a normal end, so the box is closed first (Node's default would skip 'exit').
['SIGTERM', 'SIGINT'].forEach(function (sig) { try { process.on(sig, function () { box.close(); process.exit(0); }); } catch (e) {} });

service.register('start', function (message) {
  clearTimeout(idleTimer);
  listen(0, function (err, p) {
    if (err) return message.respond({ returnValue: false, errorText: err.message });
    if (message.isSubscription) { subs++; hold(); watchPower(); grant.ensure(); homefeed.tell(true); }
    proxy.log({ lv: 'info', event: 'start', subscribers: subs, port: p });
    message.respond({ returnValue: true, port: p, subscribed: !!message.isSubscription, ctl: CTL, key: crypto.createHash('sha256').update('tivibro-ctl-tag\n' + CTL).digest('hex').slice(0, 16) });
  });
}, function cancel() {
  subs = Math.max(0, subs - 1);
  proxy.log({ lv: 'info', event: 'subscriber left', subscribers: subs });
  if (!subs) { reminders.setVisible(false); companion.closePairing(); companion.appGone(); homefeed.tell(false); }      // the app closed
  if (!subs) idleTimer = setTimeout(function () {
    if (relay) { relay.server.close(); relay = null; port = 0; }
    if (!companion.on) release();
  }, 5000);
});

service.register('status', function (message) {
  message.respond({ returnValue: true, port: port, subscribers: subs, node: process.version, stats: relay ? relay.stats : null, companion: { on: companion.on, running: companion.running, port: companion.port }, log: proxy.LOG.slice(-50) });
});

// The app's reminders for one playlist, and whether TiviBro is on screen right now.
service.register('reminders', function (message) {
  try { message.respond(Object.assign({ returnValue: true }, reminders.set(message.payload || {}))); }
  catch (e) { proxy.log({ lv: 'error', event: 'reminders failed', e: e.message }); message.respond({ returnValue: false, errorText: e.message }); }
});
service.register('visible', function (message) {
  reminders.setVisible(!!(message.payload && message.payload.visible));
  message.respond({ returnValue: true });
});
// The launcher feed: the app hands it over ('feed'), launchers read it ('home', with subscribe: true for each new one).
service.register('feed', function (message) {
  message.respond(homefeed.set(message.payload && message.payload.feed, subs > 0));
});
service.register('home', function (message) {
  homefeed.read(message, subs > 0);
}, function (message) { homefeed.cancel(message); });
// Called by the activity manager at reminder time, also when nothing of TiviBro was running.
service.register('fire', function (message) {
  reminders.fire(message.payload || {}, function (what) { message.respond({ returnValue: true, result: what }); });
});
// Called by the activity manager every 5 minutes while the phone app connection is on (and by install.sh).
service.register('wake', function (message) {
  var act = message.payload && message.payload.$activity && message.payload.$activity.activityId;
  if (companion.on) { hold(); companion.start(function () {}); watchPower(); }
  if (act) lcall(AM + '/complete', { activityId: act, restart: companion.on }, function () {});
  message.respond({ returnValue: true, on: companion.on, running: companion.running });
});
