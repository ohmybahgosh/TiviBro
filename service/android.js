/* The helper on an Android TV box (the Android app's TV face, android/tv): what service.js is on webOS, without
   webOS.  The app's HelperService runs this file with the Node built into the app (nodejs-mobile), in a process
   of its own, and passes what it needs in the environment:
     TIVIBRO_DATA     the app's own folder (storage, the phone app connection's state, the ready file)
     TIVIBRO_CTL      the key the TV page uses for the helper's control routes (made new at every start)
     TIVIBRO_VERSION  the app's version, TIVIBRO_MODEL the box's model and Android version
   When the relay listens, it writes helper-ready.json ({ port, ctl, key, node, steps }) in TIVIBRO_DATA: the page asks the app
   for it (net.js, window.TiviBroAndroid) instead of luna's start answer.  Nothing here runs on webOS. */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto');
// How long the start took, for the log: the app's part before Node (HelperService.kt), then Node's own.
function steps() { return [process.env.TIVIBRO_STEPS, 'Node ' + Math.round(process.uptime() * 1000) + ' ms'].filter(Boolean).join(', '); }
var DATA = process.env.TIVIBRO_DATA || path.join(__dirname, 'data-android');
var CTL = process.env.TIVIBRO_CTL || crypto.randomBytes(16).toString('hex');
var READY = path.join(DATA, 'helper-ready.json');
// The helper's storage (kv.js, storage.js) in the app's folder: Android gives an app no other place to write.
if (!process.env.TIVIBRO_KV_DIR) process.env.TIVIBRO_KV_DIR = path.join(DATA, 'kv');
try { fs.mkdirSync(process.env.TIVIBRO_KV_DIR, { recursive: true }); } catch (e) {}
try { fs.unlinkSync(READY); } catch (e) {}

var proxy = require('./proxy.js');
// The TV app's page comes from the APK at this https origin (TvActivity's WebViewAssetLoader): the relay lets it in.
proxy.allowOrigin('https://appassets.androidplatform.net');
var PORTS = [47811, 47812, 47813, 47814, 47815];
var relay = null, port = 0;

/* What the box is doing, for the phone app: asleep it stays on the network and this helper goes on answering, and
   TiviBro behind another app still answers too, so neither shows by itself.  The box's side (HelperService.kt) keeps
   screen.json: on (awake), front (TiviBro on screen), may (Android lets it open TiviBro over another app).  It wakes
   the box when the file "wake" is written, and brings TiviBro forward for the file "open". */
var SCREEN = path.join(DATA, 'screen.json');
function box() { try { return JSON.parse(fs.readFileSync(SCREEN, 'utf8')) || {}; } catch (e) { return {}; } }
// The words are webOS's own, which the phone app already knows; '' when not known.
function power() { var b = box(); return b.on === undefined ? '' : b.on ? 'Active' : 'Active Standby'; }
/* The phone's Turn on and Open TiviBro: a sleeping box is woken (and HelperService brings TiviBro up in front once it
   is); an awake one brings TiviBro back on screen. */
function open(cb) {
  var b = box(), what = b.on === false ? 'wake' : b.front === false ? 'open' : '';
  if (!what) return cb(null);
  if (what === 'open' && b.may === false) return cb(new Error('To open TiviBro from the phone, allow Display over other apps for TiviBro in the box\'s settings.'));
  proxy.log({ lv: 'info', event: 'for the phone app: ' + what });
  fs.writeFile(path.join(DATA, what), String(Date.now()), function (e) { cb(e || null); });
}

// The phone app connection, as on a TV: the box shows up in the phone's TV list and takes its commands.
var companion = require('./companion').create({
  dir: DATA, log: function (o) { proxy.log(o); }, version: process.env.TIVIBRO_VERSION || 'android',
  launch: function (params, cb) { open(cb); },
  onScreen: function () { return box().front !== false; },
  power: power,
  sysinfo: function (cb) { cb({ model: process.env.TIVIBRO_MODEL || 'Android TV', webos: '', name: process.env.TIVIBRO_NAME || '' }); },
  // Always there for the phone's questions: TiviBro's page goes on answering behind another app (onScreen says which).
  app: function () { return { open: true, visible: true }; },
  editor: function () { return relay ? relay.editor : null; }
});

/* The relay on the first free port of PORTS (another app may hold one).  On success the ready file says where,
   with the control key and its tag (the same tag service.js sends to webOS's page). */
function listen(i) {
  if (i >= PORTS.length) { proxy.log({ lv: 'error', event: 'no free port', tried: PORTS }); return; }
  relay = proxy.create({ companion: companion, ctl: CTL });
  relay.server.once('error', function (e) {
    proxy.log({ lv: 'error', event: 'listen failed', port: PORTS[i], e: e.code || e.message });
    relay = null; listen(i + 1);
  });
  relay.server.listen(PORTS[i], '127.0.0.1', function () {
    port = PORTS[i];
    proxy.log({ lv: 'info', event: 'relay listening (Android)', port: port });
    var key = crypto.createHash('sha256').update('tivibro-ctl-tag\n' + CTL).digest('hex').slice(0, 16);
    try { fs.writeFileSync(READY, JSON.stringify({ port: port, ctl: CTL, key: key, node: process.version, steps: steps() })); } catch (e) { proxy.log({ lv: 'error', event: 'ready file not written', e: e.message }); }
    if (companion.on) companion.start(function () { proxy.log({ lv: 'info', event: 'phone app connection', port: companion.port }); });
  });
}
listen(0);

/* What the box's side needs to know about recordings (android/tv reads boot.json): until when one is due, so the
   helper starts at power-on (BootReceiver) after a power cut or a restart; when the next one starts and whether one
   is recording, so a box that sleeps is woken for it and kept awake while it records (RecWake).  Looked at every
   10 seconds, written only when it changed. */
var BOOT = path.join(DATA, 'boot.json'), bootWas = '';
function bootNote() {
  var until = 0, d = { next: 0, recording: false };
  try { var R = require('./record'); until = R.dueUntil(); d = R.dueNext(); } catch (e) {}
  var k = until + '|' + d.next + '|' + d.recording;
  if (k === bootWas) return;
  bootWas = k;
  try { fs.writeFileSync(BOOT, JSON.stringify({ until: until, next: d.next, recording: d.recording, at: Date.now() })); } catch (e) {}
}
setTimeout(bootNote, 5000);
var bootT = setInterval(bootNote, 10000);
if (bootT.unref) bootT.unref();

// Never let one bad request end the helper: logged, and it goes on (the app starts a new one only if it dies).
process.on('uncaughtException', function (e) { proxy.log({ lv: 'error', event: 'uncaught', e: String(e && e.stack || e).slice(0, 600) }); });
