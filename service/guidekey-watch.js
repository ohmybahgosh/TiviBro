/* The remote's Guide button opens TiviBro, on every input (Settings > Remote and buttons > The TV's Guide button;
   rooted TVs only, run as root by guidekey.sh).  webOS opens its own guide (com.webos.app.livemenu) before any app
   hears the button.  On the TV's own screens and apps it says why ("hotKey"), but on an HDMI input it launches the
   same guide with no reason at all, so watching the app events alone missed it there.  This watcher also reads the
   remotes' key presses straight from the kernel (/dev/input, read only: webOS still gets every press), so it knows
   the button was pressed whatever is on screen.  When LG's guide opens right after it, that guide is closed and
   TiviBro opens on its guide; when nothing of LG's comes up at all, TiviBro opens anyway.

   Node 8 to 18 (webOS 4 to 26): no newer syntax.  Exits when its boot hook is gone (the setting turned off). */
'use strict';
var fs = require('fs'), cp = require('child_process');

var LGGUIDE = 'com.webos.app.livemenu', TIVIBRO = 'app.tivibro.tv';
var GUIDE_KEYS = [362, 365];      // KEY_PROGRAM (what the Magic Remote's Guide sends on a C2), KEY_EPG
var RECENT_MS = 3000;             // a guide launch this soon after the press is the press's
var NOTHING_MS = 1500;            // nothing of LG's by then: open TiviBro anyway
var HOOK = process.env.TIVIBRO_GK_HOOK || '/var/lib/webosbrew/init.d/02-tivibro-guide-key';
var LOG = process.env.TIVIBRO_GK_LOG || '/tmp/tivibro-guide-key.log';
var DEBUG = fs.existsSync('/tmp/tivibro-guide-key.debug');   // touch it to log every key press and LG guide event

/* What to do, kept apart from the TV so the tests can drive it: key(code, now) for a press, life(event, now) for an
   app event; each returns 'open' (close LG's guide if up, then open TiviBro) or ''.  A press waits NOTHING_MS for
   LG's guide; check(now) answers then. */
function Decider() {
  var keyAt = 0, fg = '', handled = true;
  return {
    key: function (code, now) {
      if (GUIDE_KEYS.indexOf(code) < 0) return '';
      keyAt = now; handled = false;
      return '';
    },
    life: function (e, now) {
      if (!e || !e.appId) return '';
      if (e.event === 'foreground') fg = e.appId;
      if (e.event !== 'launch' || e.appId !== LGGUIDE) return '';
      // The Guide button on the TV's own screens ("hotKey"), or on an input right after the press (no reason given).
      if (e.reason === 'hotKey' || (keyAt && now - keyAt < RECENT_MS)) { handled = true; keyAt = 0; return 'open'; }
      return '';
    },
    check: function (now) {
      if (handled || !keyAt || now - keyAt < NOTHING_MS) return '';
      handled = true; keyAt = 0;
      return fg === TIVIBRO ? '' : 'open';
    }
  };
}

// Input event size: 16 bytes for a 32-bit process (webOS's node), 24 for a 64-bit one.
var EV_SIZE = /^(arm|ia32|x32|mips|mipsel|ppc)$/.test(process.arch) ? 16 : 24;
// The key code of each key press (value 1) in a chunk of raw input events; a part event is kept for the next chunk.
function presses(buf) {
  var out = [], n = Math.floor(buf.length / EV_SIZE), t = EV_SIZE - 8;
  for (var i = 0; i < n; i++) {
    var o = i * EV_SIZE;
    if (buf.readUInt16LE(o + t) === 1 && buf.readInt32LE(o + t + 4) === 1) out.push(buf.readUInt16LE(o + t + 2));
  }
  return { codes: out, rest: buf.slice(n * EV_SIZE) };
}

// The remotes' input devices (LG's IR and Magic Remotes), from the kernel's list.
function remotes(list) {
  var out = [];
  String(list || '').split(/\n\s*\n/).forEach(function (block) {
    var name = /^N: Name="([^"]*)"/m.exec(block), h = /^H: Handlers=.*\b(event\d+)\b/m.exec(block);
    if (name && h && /^LGE /.test(name[1]) && /\bkbd\b/.test(block)) out.push('/dev/input/' + h[1]);
  });
  return out;
}

// A line in the watcher's log, in the TV's local time like guidekey.sh's own lines ("12-11 07:25:23 ...").
function log(s) {
  var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
  var at = p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  try { fs.appendFileSync(LOG, at + ' ' + s + '\n'); } catch (e) {}
}
function luna(url, body) { cp.execFile('luna-send', ['-n', '1', url, JSON.stringify(body)], function () {}); }
function openTiviBro(why) {
  log('Guide button -> TiviBro (' + why + ')');
  luna('luna://com.webos.applicationManager/closeByAppId', { id: LGGUIDE });
  luna('luna://com.webos.applicationManager/launch', { id: TIVIBRO, params: { open: { action: 'guide' } } });
}

/* Runs the watcher on the TV: the app events from luna-send, the key presses from every remote, a look every half
   second for a press LG answered with nothing, and an exit once the hook is gone. */
function main() {
  var d = Decider();
  var life = cp.spawn('luna-send', ['-i', 'luna://com.webos.service.applicationmanager/getAppLifeEvents', '{"subscribe":true}']);
  var line = '';
  life.stdout.on('data', function (chunk) {
    var parts = (line + chunk).split('\n');
    line = parts.pop();
    parts.forEach(function (l) {
      var e = null;
      try { e = JSON.parse(l); } catch (err) { return; }
      if (DEBUG && e.appId === LGGUIDE) log('LG guide ' + e.event + ' ' + (e.reason || ''));
      if (d.life(e, Date.now()) === 'open') openTiviBro(e.reason === 'hotKey' ? 'LG guide' : 'LG guide on an input');
    });
  });
  life.on('exit', function () { kids.forEach(function (k) { k.kill(); }); process.exit(1); });          // guidekey.sh starts it again
  life.on('error', function (e) { log('no luna-send: ' + e.message); process.exit(1); });
  var devs = [], kids = [];
  try { devs = remotes(fs.readFileSync('/proc/bus/input/devices', 'utf8')); } catch (e) {}
  devs.forEach(function (dev) {
    // Through cat, not fs.createReadStream: a device read blocks one of Node's four file threads until a key is
    // pressed, so with seven remotes the later ones were never read.  A pipe from cat waits without a thread.
    var rest = Buffer.concat([]), c = cp.spawn('cat', [dev]), s = c.stdout;
    kids.push(c);
    c.on('error', function (e) { log('cannot read ' + dev + ': ' + e.message); });
    s.on('data', function (chunk) {
      var r = presses(Buffer.concat([rest, chunk]));
      rest = r.rest;
      r.codes.forEach(function (k) { if (DEBUG) log('key ' + k + ' on ' + dev); d.key(k, Date.now()); });
    });
  });
  // Stopped by guidekey.sh (turned off, or set up again): the cat readers go with it, not left behind.
  process.on('SIGTERM', function () { life.kill(); kids.forEach(function (k) { k.kill(); }); process.exit(0); });
  log('watching (' + (devs.length ? devs.join(' ') : 'no remotes found, app events only') + ')');
  setInterval(function () {
    if (d.check(Date.now()) === 'open') openTiviBro('nothing of LG\'s came up');
    if (!fs.existsSync(HOOK)) { log('stopped (turned off)'); life.kill(); kids.forEach(function (k) { k.kill(); }); process.exit(0); }
  }, 500);
}

if (require.main === module) main();
module.exports = { Decider: Decider, presses: presses, remotes: remotes, EV_SIZE: EV_SIZE };
