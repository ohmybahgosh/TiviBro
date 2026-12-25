/* TiviBro phone app connection (the "companion").
   Lets the TiviBro phone app find this TV on the network, pair with it once, and then wake TiviBro,
   open the web editor full screen and (later) act as a remote, even while TiviBro is closed.

   Off until the user switches it on in TiviBro (Settings, Phone app and web editor).  While on, the helper keeps
   running in the background with a small LAN server on port 47810 (TCP) and answers discovery on
   47810 (UDP).

   Security, with no certificates on a plain-http LAN:
   - Pairing needs the TV in hand: TiviBro shows a one-time code (and a QR code carrying it) for ten
     minutes.  The code itself never crosses the network.  The phone proves it knows it with an HMAC
     under a key stretched from the code (PBKDF2-SHA256, 100,000 rounds, salted with this TV's id);
     the TV answers with a fresh random key for that phone, encrypted under the same stretched key
     (AES-256-GCM), plus its own HMAC proof, so each side knows the other saw the code.  Someone
     listening on the network learns nothing they can use; five wrong tries close the pairing.
   - After that every request is signed with the phone's key (HMAC-SHA256 over the method, path,
     time, a random nonce and the body), checked against the TV's clock and a nonce list (no replay),
     and every answer is signed back, so the phone can tell a forged or altered answer.
   - Phones are listed in TiviBro and can be removed there; a removed phone's key stops working at
     once.  Keys stay in companion.json next to the helper, never in a backup.
   Questions that need TiviBro itself (the guide, Movies and Shows, favorites, reminders, typing into the
   TV, adding a playlist, backups) go through POST /v1/ask: queued for TiviBro like commands, answered on
   /companion/answer.  Logins and backups only travel sealed (AES-256-GCM under the phone's key).
   See docs/wiki/Phone-app-protocol.md.  Plain ES5 and callbacks for the old Node on webOS (compat.js). */
'use strict';
require('./compat');
var http = require('http');
var dgram = require('dgram');
var fs = require('fs');
var path = require('path');
var os = require('os');
var crypto = require('crypto');

var API = 1;
var PORT = 47810;                      // TCP: the phone API.  UDP: discovery.
var PORTS = [47810, 47816, 47817, 47818];
var DISCOVER = 'tivibro-discover-v1';
var KDF_ITER = 100000;
var PAIR_MS = 10 * 60000;              // a pairing code lasts ten minutes
var PAIR_TRIES = 5;                    // wrong tries before the code stops working
var SKEW_MS = 5 * 60000;               // signed requests: how far the phone's time may be from the TV's
var MAX_BODY = 64 * 1024;
var MAX_M3U_BODY = 48 * 1024 * 1024;   // an M3U playlist file (40 MB at most, m3ufiles.js) as JSON
var MAX_ASK_BODY = 40 * 1024 * 1024;   // a backup sent back to the TV (Restore) can be large
var MAX_PHONES = 12;
var CODE_ABC = 'ACDEFHJKMNPQRTWXY3479';   // nothing that can be misread: no 0/O, 1/I/L, 2/Z, 5/S, 6/G, 8/B, U/V
var APP_ID = 'app.tivibro.tv';

function hex(b) { return b.toString('hex'); }
function sha256(buf) { return crypto.createHash('sha256').update(buf || '').digest('hex'); }
function hmac(key, text) { return crypto.createHmac('sha256', key).update(text, 'utf8').digest('hex'); }
function same(a, b) {
  var x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function randomCode() {
  var b = crypto.randomBytes(12), out = '';
  for (var i = 0; i < 12; i++) out += CODE_ABC[b[i] % CODE_ABC.length];
  return out;
}
// What the user may type: any case, with spaces and dashes.
function normCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function showCode(c) { return c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8); }
function cleanText(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n || 40); }
function pairKey(code, tvId, cb) { crypto.pbkdf2(normCode(code), 'tivibro-pair-v1:' + tvId, KDF_ITER, 32, 'sha256', cb); }

/* Sealed bodies, for what must not cross the network readable: a provider link or password typed on
   the phone, and backups (which hold every login).  AES-256-GCM under a key made from the phone's key,
   bound to the phone and the request's nonce, so a sealed body can't be moved to another request.
   A sealed request always gets a sealed answer. */
function sealKey(key) { return crypto.createHmac('sha256', key).update('tivibro-seal-v1', 'utf8').digest(); }
function sealAad(dir, phoneId, nonce) { return Buffer.from('tivibro-seal-' + dir + '-v1\n' + phoneId + '\n' + nonce, 'utf8'); }
function sealObj(obj, key, dir, phoneId, nonce) {
  var iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sealKey(key), iv);
  c.setAAD(sealAad(dir, phoneId, nonce));
  var data = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final()]);
  return { iv: iv.toString('base64'), data: data.toString('base64'), tag: c.getAuthTag().toString('base64') };
}
function openObj(box, key, dir, phoneId, nonce) {
  var d = crypto.createDecipheriv('aes-256-gcm', sealKey(key), Buffer.from(String(box.iv || ''), 'base64'));
  d.setAAD(sealAad(dir, phoneId, nonce));
  d.setAuthTag(Buffer.from(String(box.tag || ''), 'base64'));
  var out = Buffer.concat([d.update(Buffer.from(String(box.data || ''), 'base64')), d.final()]);
  return JSON.parse(out.toString('utf8'));
}

function ips() {
  var out = [], ifs = os.networkInterfaces();
  Object.keys(ifs).forEach(function (n) {
    (ifs[n] || []).forEach(function (a) { if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push({ ip: a.address, mac: a.mac || '', ifname: n }); });
  });
  return out;
}

/* opts: dir (where companion.json lives), log, version,
   launch(params, cb(err)): open TiviBro,
   sysinfo(cb({ model, webos, name, wol, macs, bt, woble })): what the TV says about itself (best effort),
   app(): { open, visible }: is TiviBro running and on screen,
   editor(): the running web editor (editor.js instance) or null,
   volume(dir, cb(err, { level, muted })): the TV's own volume,
   blewake(request, cb(err, answer)): Wake on BLE registration (blewake.js), answered with TiviBro closed,
   onChange(): the state changed (pairing done, phone removed). */
function create(opts) {
  opts = opts || {};
  var log = opts.log || function () {};
  /* Next to the helper, where it always was.  That folder is read-only on a TV that isn't rooted (issue
     #54: "could not save  EACCES"), so pairing then goes in the helper's storage (opts.alt()) instead. */
  var FILE = path.join(opts.dir || __dirname, 'companion.json');
  function altFile() { try { var d = opts.alt && opts.alt(); return d ? path.join(d, 'companion.json') : ''; } catch (e) { return ''; } }
  (function () { try { fs.accessSync(FILE); } catch (e) { var a = altFile(); try { if (a) { fs.accessSync(a); FILE = a; } } catch (e2) {} } })();
  var st = load();
  var server = null, udp = null, port = 0, pairing = null, nonces = {}, fails = {}, sys = null, sysAt = 0, wantEditor = 0, udpCount = { t: 0, n: 0 };
  /* TiviBro is on its first screen with no playlist yet (welcome.js): phones are told when they pair and when they
     look, so the phone app can offer to set the TV up (copy from another TV, restore a backup, add a playlist).
     Only in memory: TiviBro says so again each time it starts. */
  var setupMode = false;
  /* The remote and Play on TV (phase 2).  Phones queue commands, which TiviBro on the TV picks up with
     a long poll (/companion/next) and carries out; TiviBro sends what it is playing (/companion/state)
     and, when a phone asks, its channel list (/companion/lineup).  Phones wait for changes with a
     long poll too (/v1/state).  Volume goes straight to the TV, with or without TiviBro, and so does
     registering the phone to turn the TV on over Bluetooth (/v1/blewake, blewake.js). */
  var asks = {};                       // command id -> a phone waiting for TiviBro's answer (/v1/ask)
  /* Is TiviBro busy?  It waits here for commands between jobs; when it hasn't come back for a while
     (loading a huge playlist, applying a big clean-up), phones are told, so the app can say so instead
     of looking stuck (issue #14).  Volume works anyway: it doesn't need TiviBro. */
  var appSeen = 0, wasBusy = false, busyTimer = null;
  function busyNow() { var a = opts.app ? opts.app() : {}; return !!a.open && !appWait.length && Date.now() - appSeen > 5000; }
  var cmds = [], cmdSeq = 0, appWait = [], phoneWait = [], tvState = { rev: 0, data: null, at: 0 }, lineup = null, lineupRev = 0, wantLineup = false, launchedAt = 0;

  function load() {
    var s = null;
    try { s = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
    s = s && typeof s === 'object' ? s : {};
    if (!/^[0-9a-f]{16}$/.test(s.id || '')) s.id = hex(crypto.randomBytes(8));
    s.on = !!s.on;
    s.name = cleanText(s.name, 40);
    s.phones = Array.isArray(s.phones) ? s.phones.filter(function (p) { return p && /^[0-9a-f]{12}$/.test(p.id) && typeof p.key === 'string'; }) : [];
    return s;
  }
  function save() {
    function write(file) {
      var tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(st), { mode: 384 });   // 0600: phone keys
      fs.renameSync(tmp, file);
    }
    try { write(FILE); return true; } catch (e) {
      var a = altFile();
      if (a && a !== FILE) { try { write(a); log({ lv: 'info', event: 'companion: saved in the helper\'s storage (' + e.code + ' next to the helper)' }); FILE = a; return true; } catch (e2) {} }
      log({ lv: 'error', event: 'companion: could not save', e: e.message }); return false;
    }
  }
  function changed() { if (opts.onChange) try { opts.onChange(); } catch (e) {} }

  function version() { return st.version || opts.version || ''; }
  // The name the phone app lists: the viewer's own, the TV's (or box's) device name, else its model.  "LG" only on webOS.
  function tvName() { var lg = !(sys && sys.webos === ''); return st.name || (sys && sys.name) || (sys && sys.model ? (lg ? 'LG ' : '') + sys.model : lg ? 'LG TV' : 'Android TV'); }
  function phoneView(p) { return { id: p.id, name: p.name, model: p.model, platform: p.platform, added: p.added, seen: p.seen || 0, ip: p.ip || '' }; }
  function addresses() { return ips().map(function (a) { return a.ip; }); }

  // For TiviBro on the TV (over the localhost relay).
  function status() {
    if (!sys) readSys();                                 // its name even before the phone app connection is on (a box said "LG TV")
    var pr = pairing && pairing.until > Date.now() ? pairing : null;
    var a = addresses();
    return {
      on: st.on, running: !!server, port: port || PORT, id: st.id, name: tvName(), ownName: st.name, ips: a,
      phones: st.phones.map(phoneView),
      pairing: pr ? { code: showCode(pr.code), until: pr.until, left: PAIR_MS - (Date.now() - pr.at), tries: pr.tries, paired: pr.paired || null,
        link: 'https://tivibro.app/pair#v=1&h=' + encodeURIComponent((a[0] || '') + ':' + (port || PORT)) + '&id=' + st.id + '&c=' + pr.code + '&n=' + encodeURIComponent(tvName()) } : null,
      lastPaired: pairing && pairing.paired ? pairing.paired : null,
      wantEditor: wantEditor
    };
  }

  /* ---------- the phone API (LAN) ---------- */
  // obj: what to answer, or its JSON text already made (the phone's channel list, phoneLineup).
  function send(res, code, obj, key, nonce) {
    var body = typeof obj === 'string' ? obj : JSON.stringify(obj);
    var h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (key && nonce) h['X-TiviBro-Sig'] = hmac(key, 'tivibro-res-v1\n' + nonce + '\n' + code + '\n' + sha256(Buffer.from(body, 'utf8')));
    res.writeHead(code, h);
    res.end(body);
  }
  function readBody(req, cb, max) {
    var chunks = [], size = 0, done = false;
    max = max || MAX_BODY;
    req.on('data', function (d) {
      size += d.length;
      if (size > max && !done) { done = true; cb(new Error('too large')); req.destroy(); return; }
      chunks.push(d);
    });
    req.on('end', function () { if (!done) { done = true; cb(null, Buffer.concat(chunks)); } });
    req.on('error', function (e) { if (!done) { done = true; cb(e); } });
  }
  function parse(buf) { try { var j = JSON.parse(buf.toString('utf8') || '{}'); return j && typeof j === 'object' ? j : {}; } catch (e) { return null; } }
  // Too many requests from one address in a minute (pairing guesses, or a phone gone wrong).
  function limited(who, n) {
    var t = Date.now(), f = fails[who];
    if (!f && Object.keys(fails).length > 500) for (var k in fails) if (t - fails[k].t > 60000) delete fails[k];
    if (!f || t - f.t > 60000) f = fails[who] = { t: t, n: 0 };
    f.n++;
    return f.n > n;
  }

  function hello() {
    return { app: 'TiviBro', api: API, id: st.id, name: tvName(), version: version(), pairing: !!(pairing && !pairing.paired && pairing.until > Date.now()), setup: setupMode, now: Date.now() };
  }

  /* /v1/pair: pairs a phone with the TV by the code on the TV's screen (with a proof, tries limited), and gives it
     its keys. */
  function pair(req, res, buf, who) {
    if (limited(who, 20)) return send(res, 429, { error: 'Too many tries.  Wait a minute.', code: 'busy' });
    var j = parse(buf);
    if (!j || typeof j.nonce !== 'string' || !/^[A-Za-z0-9+/=_-]{16,64}$/.test(j.nonce) || typeof j.proof !== 'string' || !j.phone || typeof j.phone !== 'object') return send(res, 400, { error: 'bad request', code: 'bad' });
    var pr = pairing;
    if (!pr || pr.paired || pr.until <= Date.now()) return send(res, 403, { error: 'Pairing is not open on this TV.  In TiviBro on the TV: Settings, Phone app and web editor, Pair the TiviBro app.', code: 'closed' });
    var name = cleanText(j.phone.name, 40) || 'Phone', model = cleanText(j.phone.model, 40), platform = cleanText(j.phone.platform, 20) || 'android';
    pairKey(pr.code, st.id, function (err, kp) {
      if (err) return send(res, 500, { error: 'server error', code: 'error' });
      if (pairing !== pr || pr.paired) return send(res, 403, { error: 'Pairing is not open on this TV.', code: 'closed' });
      var want = hmac(kp, 'tivibro-pair-v1\n' + st.id + '\n' + j.nonce + '\n' + name);
      if (!same(want, String(j.proof).toLowerCase())) {
        pr.tries++;
        log({ lv: 'warn', event: 'companion: wrong pairing code', from: who, tries: pr.tries });
        if (pr.tries >= PAIR_TRIES) { pairing = null; changed(); return send(res, 403, { error: 'Too many wrong codes.  Start pairing again on the TV.', code: 'closed' }); }
        changed();
        return send(res, 401, { error: 'That code is not right.  Check it on the TV.', code: 'wrong', left: PAIR_TRIES - pr.tries });
      }
      if (st.phones.length >= MAX_PHONES) return send(res, 409, { error: 'This TV already has ' + MAX_PHONES + ' phones.  Remove one in TiviBro on the TV first.', code: 'full' });
      var key = crypto.randomBytes(32), id = hex(crypto.randomBytes(6)), iv = crypto.randomBytes(12);
      var c = crypto.createCipheriv('aes-256-gcm', kp, iv);
      c.setAAD(Buffer.from('tivibro-key-v1\n' + id, 'utf8'));
      var data = Buffer.concat([c.update(key), c.final()]);
      var phone = { id: id, name: name, model: model, platform: platform, key: key.toString('base64'), added: Date.now(), seen: Date.now(), ip: who };
      st.phones.push(phone);
      if (!save()) { st.phones.pop(); return send(res, 500, { error: 'The TV could not store the pairing.', code: 'error' }); }
      pr.paired = { id: id, name: name, at: Date.now() };
      log({ lv: 'info', event: 'companion: phone paired', phone: name, from: who });
      changed();
      send(res, 200, {
        ok: true, tv: { id: st.id, name: tvName(), api: API, version: version(), setup: setupMode }, phone: id,
        key: { iv: iv.toString('base64'), data: data.toString('base64'), tag: c.getAuthTag().toString('base64') },
        proof: hmac(kp, 'tivibro-paired-v1\n' + id + '\n' + j.nonce)
      });
    });
  }

  // A signed request: X-TiviBro-Phone, -Time, -Nonce and -Sig.  Calls back with the phone and its key, or answers.
  function verify(req, res, buf, u, who, cb) {
    var h = req.headers, id = String(h['x-tivibro-phone'] || ''), t = +h['x-tivibro-time'], nonce = String(h['x-tivibro-nonce'] || ''), sig = String(h['x-tivibro-sig'] || '').toLowerCase();
    var p = null;
    for (var i = 0; i < st.phones.length; i++) if (st.phones[i].id === id) p = st.phones[i];
    if (!p) { if (limited(who, 60)) return send(res, 429, { error: 'busy', code: 'busy' }); return send(res, 401, { error: 'This TV doesn\'t know this phone (it may have been removed).  Pair again.', code: 'unpaired' }); }
    if (!/^[A-Za-z0-9+/=_-]{16,64}$/.test(nonce) || !t) return send(res, 400, { error: 'bad request', code: 'bad' });
    var key = Buffer.from(p.key, 'base64');
    var want = hmac(key, 'tivibro-req-v1\n' + req.method + '\n' + u + '\n' + t + '\n' + nonce + '\n' + sha256(buf));
    if (!same(want, sig)) { log({ lv: 'warn', event: 'companion: bad signature', phone: p.name, from: who }); return send(res, 401, { error: 'bad signature', code: 'signature' }); }
    var now = Date.now();
    if (Math.abs(now - t) > SKEW_MS) return send(res, 401, { error: 'This phone\'s clock and the TV\'s are more than 5 minutes apart.  Check the time on both (Settings, General, Time and date on the TV).', code: 'clock', now: now }, key, nonce);
    if (nonces[nonce]) return send(res, 401, { error: 'replayed', code: 'replay' }, key, nonce);
    nonces[nonce] = now;
    for (var n in nonces) if (now - nonces[n] > 2 * SKEW_MS) delete nonces[n];
    if (now - (p.seen || 0) > 60000 || p.ip !== who) { p.seen = now; p.ip = who; save(); changed(); } else p.seen = now;
    cb(p, key, nonce);
  }

  // What the TV says about itself, asked again now and then (a setting changed, Bluetooth was not ready at start).
  function readSys() {
    if (!opts.sysinfo) return;
    sysAt = Date.now();
    opts.sysinfo(function (s) { sys = s || {}; });
  }
  /* /v1/info for the phone app: this TV's name, version, addresses, what it is (TV or box) and its remote's buttons,
     and what TiviBro is doing. */
  function info(p) {
    var a = ips(), app = opts.app ? opts.app() : {}, ed = opts.editor && opts.editor();
    if (Date.now() - sysAt > 5 * 60000) readSys();
    return {
      ok: true, app: 'TiviBro', api: API, id: st.id, name: tvName(), version: version(), setup: setupMode,
      // An Android TV box or an LG TV: the phone's remote shows the buttons that device's own remote has
      // (a box's Menu and star instead of the colour buttons).
      device: BOX ? 'box' : 'tv',
      model: sys && sys.model || '', webos: sys && sys.webos || '',
      mac: a.length ? a[0].mac : '', macs: a.map(function (x) { return x.mac; }).filter(Boolean).concat(sys && sys.macs || []).filter(function (m, i, l) { return l.indexOf(m) === i; }),
      // Every card above, built-in Wi-Fi and Ethernet too (LG's ThinQ app wakes both): a TV on a USB Ethernet
      // adapter answers from the adapter, which has no power while the TV is off.  wol: Turn on via Wi-Fi.
      wol: sys && sys.wol != null ? sys.wol : undefined,
      // Wake on BLE (blewake.js): the TV's Bluetooth address, and whether its Bluetooth advertising setting is on.
      bt: sys && sys.bt || undefined,
      woble: sys && sys.woble != null ? sys.woble : undefined,
      ips: a.map(function (x) { return x.ip; }), port: port,
      tivibro: { open: !!app.open, visible: !!app.visible, editor: !!(ed && ed.status().running) },
      // The TV's power state (service.js): "Active" or "Screen Off" is on; anything else ("Active Standby") is off to the person.
      power: opts.power ? opts.power() || undefined : undefined,
      off: !!opts.powerOff,                     // the phone can turn the TV off (POST /v1/power)
      phone: phoneView(p), now: Date.now()
    };
  }

  function openApp(params, cb) {
    if (!opts.launch) return cb(new Error('TiviBro can\'t be opened from here.'));
    opts.launch(params || {}, cb);
  }

  // The web editor for this phone, signed in.  Starts TiviBro (which starts the editor) if needed.
  function editor(req, p, cb) {
    var ed = opts.editor && opts.editor(), s = ed && ed.status();
    if (s && s.running) {
      var host = String(req.headers.host || '').replace(/:\d+$/, '') || (addresses()[0] || '');
      if (!/^[0-9a-zA-Z.\-]+$/.test(host)) host = addresses()[0] || '';
      return cb(null, { ok: true, state: 'ready', url: 'http://' + host + ':' + s.port + '/#t=' + ed.grant('phone ' + p.name) });
    }
    wantEditor = Date.now();
    changed();
    if (appOpen()) return cb(null, { ok: true, state: 'starting', message: 'Starting the editor on the TV…' });
    openApp({ companion: { editor: true } }, function (e) {
      if (e) return cb(null, { ok: false, state: 'off', error: 'Could not open TiviBro on the TV: ' + e.message });
      cb(null, { ok: true, state: 'starting', message: 'Opening TiviBro on the TV…' });
    });
  }


  /* ---------- remote and Play on TV ---------- */
  // Running on an Android TV box (Node built for Android, or the box app's drive list), not on an LG TV.
  var BOX = process.platform === 'android' || !!process.env.TIVIBRO_DRIVES;
  var KEYS = ['ok', 'hold', 'up', 'down', 'left', 'right', 'back', 'chup', 'chdown', 'playpause', 'stop', 'rew', 'ff', 'info', 'red', 'green', 'yellow', 'blue',
    'menu', 'star', 'num0', 'num1', 'num2', 'num3', 'num4', 'num5', 'num6', 'num7', 'num8', 'num9'];
  var ACTIONS = ['home', 'guide', 'search', 'settings', 'live', 'movies', 'shows', 'last', 'fav', 'favorites', 'recents', 'audio', 'picture', 'exit', 'restart', 'reconnect', 'list', 'panel', 'osd', 'menu'];
  var CMD_TTL = 40000, HOLD = 20000;

  /* TiviBro running and on screen.  Sent to the background (Home, another input or app), webOS soon pauses it:
     still running, but it answers nothing until it is brought back.  So in the background it is opened
     (brought back) like a closed one, or the phone waits for ever ("Starting the editor on the TV…").
     visible is what TiviBro last said (remind.js); unknown counts as on screen. */
  function appOpen() { var a = opts.app ? opts.app() : {}; return !!a.open && a.visible !== false; }
  function flushApp() {
    var w = appWait; appWait = [];
    w.forEach(function (x) { clearTimeout(x.timer); x.go(); });
  }
  function flushPhones() {
    var w = phoneWait; phoneWait = [];
    w.forEach(function (x) { clearTimeout(x.timer); x.go(); });
  }
  // A command for TiviBro.  If TiviBro is closed, it is opened first and finds the command waiting.
  function queue(cmd, from) {
    var t = Date.now();
    cmds = cmds.filter(function (c) { return t - c.at < CMD_TTL; });
    cmdSeq++;
    cmd.id = cmdSeq; cmd.at = t; cmd.from = from;
    cmds.push(cmd);
    if (cmds.length > 50) cmds.splice(0, cmds.length - 50);
    flushApp();
    if (!appOpen() && t - launchedAt > 15000) {
      launchedAt = t;
      openApp({ companion: { open: true } }, function (e) { if (e) log({ lv: 'warn', event: 'companion: could not open TiviBro', e: e.message }); });
      return 'opening';
    }
    return appOpen() ? 'sent' : 'opening';
  }
  function stateView() {
    return { ok: true, rev: tvState.rev, open: appOpen(), busy: busyNow(), state: tvState.data, lineupRev: lineup ? lineup.rev : 0, now: Date.now() };
  }
  function phoneState(res, u, reply) {
    var since = +((/[?&]since=(\d+)/.exec(u) || [])[1] || 0), waitOk = /[?&]wait=1/.test(u);
    if (!waitOk || since !== tvState.rev) return reply(200, stateView());
    var x = { go: function () { reply(200, stateView()); } };
    x.timer = setTimeout(function () { phoneWait = phoneWait.filter(function (y) { return y !== x; }); x.go(); }, HOLD);
    phoneWait.push(x);
    res.on('close', function () { clearTimeout(x.timer); phoneWait = phoneWait.filter(function (y) { return y !== x; }); });
  }
  function phoneLineup(u, reply) {
    var have = +((/[?&]rev=(\d+)/.exec(u) || [])[1] || 0), fresh = lineup && Date.now() - lineup.at < 120000;
    if (!fresh && appOpen()) { wantLineup = true; flushApp(); }
    if (!lineup) return reply(200, { ok: true, pending: appOpen(), closed: !appOpen() });
    if (lineup.rev === have) return reply(200, { ok: true, rev: lineup.rev, same: true, pending: !fresh && appOpen() });
    // The list is kept as its JSON text (lineup.text): spliced in, not read back into objects.
    var head = JSON.stringify({ ok: true, rev: lineup.rev, at: lineup.at, pending: !fresh && appOpen() });
    reply(200, head.slice(0, -1) + ',' + lineup.text + '}');
  }
  function phoneCommand(path, buf, p, reply) {
    var j = parse(buf) || {}, cmd = null;
    if (path === '/v1/key') { if (KEYS.indexOf(j.key) < 0) return reply(400, { error: 'unknown key', code: 'bad' }); cmd = { type: 'key', key: j.key }; }
    else if (path === '/v1/action') { if (ACTIONS.indexOf(j.action) < 0) return reply(400, { error: 'unknown action', code: 'bad' }); cmd = { type: 'action', action: j.action }; }
    else if (path === '/v1/play') {
      // A channel (k), or the programme starting at s on it (a reminder: the other channels showing it follow), or a
      // followed team's game (team, "nhl:det": the phone's Sports widget), with its channels tried in turn.
      var team = typeof j.team === 'string' && /^[a-z0-9]{2,8}:[a-z0-9-]{1,40}$/.test(j.team) ? j.team : '';
      if (!team && (typeof j.k !== 'string' || !j.k || j.k.length > 300)) return reply(400, { error: 'bad channel', code: 'bad' });
      cmd = team ? { type: 'play', team: team } : { type: 'play', k: j.k };
      if (!team && +j.s > 0) cmd.s = +j.s;
    }
    else if (path === '/v1/text') { if (typeof j.text !== 'string') return reply(400, { error: 'bad text', code: 'bad' }); cmd = { type: 'text', text: cleanText(j.text, 100) }; }
    var how = queue(cmd, p.name);
    reply(200, { ok: true, id: cmd.id, state: how });
  }
  /* Questions and changes that need TiviBro itself (POST /v1/ask { what, args }): the guide, movies
     and shows, favorites, reminders, typing into the TV, adding a playlist, backups.  The phone waits
     for TiviBro's answer (each kind has its own limit); TiviBro is opened first if it is closed,
     except with noOpen (the phone's automatic backups never open TiviBro over something else). */
  var ASKS = { guide: 30000, find: 30000, schedule: 30000, prog: 30000, catchup: 15000, remind: 15000, fav: 15000, chan: 15000, vis: 20000, onnow: 20000, sports: 30000, settings: 20000, vodcats: 90000, voditems: 90000, vodinfo: 30000, vodplay: 20000, vodmine: 90000, vodwatched: 90000, medialibrary:30000, mediashow:30000, mediaepisodes:30000, mediaepisode:30000, mediaedit:30000, mediaplay:45000,
    mymedia: 60000, plex: 45000, reminders: 15000, recordings: 25000, snaps: 30000, playlist: 120000, share: 120000, input: 10000, backup: 45000, restore: 60000, logs: 30000, subfile: 20000, subs: 15000, quick: 10000, listen: 10000 };
  // Logins and backups only travel sealed.
  var SEALED = { share: 1, playlist: 1, input: 1, backup: 1, restore: 1, settings: 1, logs: 1, mymedia: 1, plex: 1 };
  function phoneAsk(j, p, reply, sealed) {
    if (!j || typeof j.what !== 'string' || !Object.prototype.hasOwnProperty.call(ASKS, j.what)) return reply(400, { error: 'unknown question', code: 'bad' });
    if (SEALED[j.what] && !sealed) return reply(400, { error: 'This needs a sealed request.', code: 'sealed' });
    var args = j.args && typeof j.args === 'object' ? j.args : {};
    // Settings while TiviBro is away: from the copy it left here (above).
    if (j.what === 'settings' && !appOpen() && snap && snapAsk(j, reply)) return;
    // The list of reminders while TiviBro is away: from the copy TiviBro gave the helper to schedule the TV's
    // own alerts (remind.js), so the phone app can keep its notifications in step without opening TiviBro.
    if (j.what === 'reminders' && (!args.op || args.op === 'list') && !appOpen() && opts.reminders) return reply(200, { ok: true, data: { msg: '', items: opts.reminders(), away: 1 } });
    if (j.noOpen && !appOpen()) return reply(200, { ok: true, closed: true });
    var cmd = { type: 'ask', what: j.what, args: args };
    if (typeof j.lang === 'string' && /^[A-Za-z]{2}(-[A-Za-z]{2})?$/.test(j.lang)) cmd.lang = j.lang;   // the phone's language: TiviBro answers in it
    var how = queue(cmd, p.name);
    var w = asks[cmd.id] = { reply: reply };
    w.timer = setTimeout(function () { delete asks[cmd.id]; reply(200, { ok: true, pending: true, state: how, busy: busyNow() }); }, ASKS[j.what]);
  }
  /* ---------- Settings while TiviBro is away (app/js/setsnap.js) ----------
     webOS pauses TiviBro behind another app, so it can't answer the phone's Settings then.  TiviBro leaves a copy of
     every Settings page here (POST /companion/snapshot, per language), and while it is away the phone's Settings are
     answered from it: the sections, a page, a search.  A switch or a choice changed then is kept (pending) and shown
     changed, and TiviBro makes it the next time it is on screen (GET /companion/pending).  Anything that does
     something at once (a button, a question) still needs TiviBro: those get "closed" as before.  The PIN: the copy
     carries its hash (Parental's FNV-1a of "tivibro:<pin>:pin"), checked here with the same 30 s lock after 5 tries. */
  // In the helper's storage when it has one (it outlives a TiviBro update, so waiting changes do too), else beside companion.json.
  var SNAP_FILE = (function () { try { var d = opts.alt && opts.alt(); if (d) return path.join(d, 'companion-settings.json'); } catch (e) {} return path.join(opts.dir || __dirname, 'companion-settings.json'); })();
  var snap = null, pending = [], pinFails = 0, pinLockUntil = 0;
  (function () {
    try { var o = JSON.parse(fs.readFileSync(SNAP_FILE, 'utf8')); if (o && o.snap && o.snap.langs) { snap = o.snap; pending = Array.isArray(o.pending) ? o.pending : []; } } catch (e) {}
  })();
  /* The copy and the waiting changes on disk, one write at a time, always ending on the newest.  Each change used to
     start its own write to the same .tmp file; they could finish out of order, so an older state landed last and a
     helper restart brought back a change the phone had already changed again.  stop() writes what's waiting at once. */
  var snapWriting = false, snapAgain = false, snapFinal = false;
  function snapBody() { return JSON.stringify({ snap: snap, pending: pending }); }
  function saveSnap() {
    if (snapWriting) { snapAgain = true; return; }
    snapWriting = true; snapAgain = false;
    var tmp = SNAP_FILE + '.tmp';
    fs.writeFile(tmp, snapBody(), { mode: 384 }, function (e) {
      var next = function () { snapWriting = false; if (snapAgain) saveSnap(); };
      if (e || snapFinal) return next();                 // stop() already wrote the newest
      fs.rename(tmp, SNAP_FILE, next);
    });
  }
  // Now, before the helper goes (only when a save is still waiting to be made).
  function flushSnap() {
    if (!snapAgain && !snapWriting) return;
    var tmp = SNAP_FILE + '.stop';                        // not the .tmp a write in flight may still be filling
    try { fs.writeFileSync(tmp, snapBody(), { mode: 384 }); fs.renameSync(tmp, SNAP_FILE); snapAgain = false; snapFinal = true; } catch (e) {}
  }
  // Exactly U.hash in app/js/util.js (a double multiply, then >>> 0), so the same PIN gives the same hash.
  function fnv(x) { var h = 0x811c9dc5; for (var i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); }
  function snapLang(code) {
    var L = snap && snap.langs || {}; code = String(code || '');
    return L[code] || L[code.split('-')[0]] || L.en || L[Object.keys(L)[0]] || null;
  }
  function samePlace(c, sec, p, i) { return c.sec === sec && c.path.join('.') === p.join('.') && c.i === i; }
  // A pending change shown on a row: a switch on or off, a choice picked, marked as waiting for TiviBro.
  function showPending(row, c) {
    if (c.op === 'toggle') row.on = c.on !== false;
    else { row.cur = c.v; if (row.options && row.options[c.v] != null) row.value = row.options[c.v]; }
    row.pending = true;
  }
  // The PIN check, as Parental.phoneOk does it: '' when it may go on, else the message for the phone.
  function pinSays(pin) {
    if (!snap.pin) return '';
    if (Date.now() < pinLockUntil) return 'Too many wrong PINs.  Try again in ' + Math.ceil((pinLockUntil - Date.now()) / 1000) + 's.';
    if (pin == null || pin === '') return 'Settings on this TV are locked with a PIN.';
    if (fnv('tivibro:' + String(pin) + ':pin') === snap.pin) { pinFails = 0; return ''; }
    if (++pinFails >= 5) { pinLockUntil = Date.now() + 30000; pinFails = 0; }
    return 'Wrong PIN';
  }
  // Every setting whose name (or note) has q, as Settings.phone.find answers: best matches first, at most 40.
  function snapFind(L, q) {
    q = String(q || '').toLowerCase().trim(); if (q.length < 2) return [];
    var hits = [], seen = {};
    Object.keys(L.pages).forEach(function (k) {
      var pg = L.pages[k], cut = k.indexOf('|'), sec = k.slice(0, cut), p = k.slice(cut + 1) ? k.slice(cut + 1).split('.').map(Number) : [];
      (pg.rows || []).forEach(function (r) {
        if (r.kind === 'head' || r.kind === 'info' || !r.label) return;
        var w = r.label.toLowerCase().indexOf(q) >= 0 ? 0 : String(r.sub || '').toLowerCase().indexOf(q) >= 0 ? 1 : -1, key = r.label + '|' + r.sub;
        if (w < 0 || seen[key]) return;
        seen[key] = 1; hits.push({ w: w, d: p.length, h: { label: r.label, sub: String(r.sub || '').split('  ')[0], trail: (pg.trail || []).join('  ›  '), sec: sec, path: p } });
      });
    });
    hits.sort(function (a, b) { return a.w - b.w || a.d - b.d; });
    return hits.slice(0, 40).map(function (x) { return x.h; });
  }
  /* A Settings question answered from the copy: true when answered.  False (TiviBro is needed): no copy, a page it
     hasn't, or an op that does something at once. */
  function snapAsk(j, reply) {
    var a = j.args && typeof j.args === 'object' ? j.args : {}, op = String(a.op || 'page'), L = snapLang(j.lang);
    if (!L || ['sections', 'page', 'find', 'toggle', 'choice'].indexOf(op) < 0) return false;
    var no = pinSays(a.pin);
    if (no) { reply(200, { ok: true, data: { locked: true, msg: no } }); return true; }
    if (op === 'sections') { reply(200, { ok: true, data: { sections: L.sections, away: true } }); return true; }
    if (op === 'find') { reply(200, { ok: true, data: { hits: snapFind(L, a.q), away: true } }); return true; }
    var sec = String(a.sec || ''), p = Array.isArray(a.path) ? a.path.map(Number) : [], pg = L.pages[sec + '|' + p.join('.')];
    if (!pg) return false;
    if (op === 'page') { reply(200, { ok: true, data: pagePending(pg, sec, p) }); return true; }
    var i = +a.i, row = (pg.rows || []).filter(function (r) { return r.i === i; })[0];
    if (!row || (op === 'toggle' ? row.kind !== 'toggle' : row.kind !== 'choice' || !(row.options || [])[+a.v])) { reply(200, { ok: true, data: { msg: (L.msgs || {}).changed || 'That changed on the TV.  Look again.', page: pagePending(pg, sec, p) } }); return true; }
    var c = { sec: sec, path: p, i: i, op: op, at: Date.now(), label: row.label };
    if (op === 'toggle') c.on = a.on !== false; else c.v = +a.v;
    pending = pending.filter(function (x) { return !samePlace(x, sec, p, i); });
    pending.push(c);
    if (pending.length > 100) pending.splice(0, pending.length - 100);
    saveSnap();
    log({ lv: 'info', event: 'companion: setting kept for TiviBro', op: op, label: String(row.label).slice(0, 60) });
    reply(200, { ok: true, data: { msg: (L.msgs || {}).saved || 'Saved.  The TV makes this change when TiviBro is next on screen.', page: pagePending(pg, sec, p) } });
    return true;
  }
  // A page from the copy with the changes still waiting for TiviBro shown on it.
  function pagePending(pg, sec, p) {
    var out = JSON.parse(JSON.stringify(pg));
    out.away = true;
    pending.forEach(function (c) { if (c.sec === sec && c.path.join('.') === p.join('.')) (out.rows || []).forEach(function (r) { if (r.i === c.i) showPending(r, c); }); });
    return out;
  }

  function answerAsk(j) {
    var w = asks[j.id];
    if (!w) return false;
    delete asks[j.id]; clearTimeout(w.timer);
    if (j.ok === false) w.reply(409, { error: cleanText(j.error, 300) || 'TiviBro on the TV could not do that.', code: 'tv',
      // What the TV tried (Add a playlist): its log lines, as the TV masked them.
      log: Array.isArray(j.log) ? j.log.slice(-20).map(function (x) { return String(x).replace(/[\u0000-\u001f]/g, ' ').slice(0, 400); }) : undefined });
    else w.reply(200, { ok: true, data: j.data === undefined ? null : j.data });
    return true;
  }

  function volume(dir, reply) {
    if (['up', 'down', 'mute'].indexOf(dir) < 0) return reply(400, { error: 'bad volume', code: 'bad' });
    if (!opts.volume) return reply(501, { error: 'The TV\'s volume can\'t be changed from here.', code: 'volume' });
    opts.volume(dir, function (e, v) {
      if (e) return reply(502, { error: 'The TV refused: ' + e.message, code: 'volume' });
      reply(200, { ok: true, volume: v || null });
    });
  }

  // Turn the TV off (standby), like the remote's power button.  Turning it on is the phone's own job
  // (Wake-on-LAN, Bluetooth): the helper isn't reachable while the TV is off.
  function powerOff(p, reply) {
    if (!opts.powerOff) return reply(501, { error: 'This TV can\'t be turned off from here.', code: 'power' });
    log({ lv: 'info', event: 'companion: turn off', phone: p.name });
    opts.powerOff(function (e) {
      if (e) return reply(502, { error: 'The TV refused: ' + e.message, code: 'power' });
      reply(200, { ok: true });
    });
  }

  // Wake on BLE: register, check or remove this phone's Bluetooth wake address (blewake.js).  TiviBro may be closed.
  function blewake(j, p, reply) {
    if (!opts.blewake) return reply(501, { error: 'This TV can\'t be turned on over Bluetooth from here.', code: 'blewake' });
    opts.blewake(j || {}, function (e, r) {
      if (e) return reply(400, { error: e.message, code: 'bad' });
      log({ lv: 'info', event: 'companion: blewake ' + j.op, phone: p.name, result: r });
      reply(200, Object.assign({ ok: true }, r));
    });
  }

  /* The phone app's routes on the local network (/v1/...): pairing, the remote's keys, status, settings, backups and
     the rest, each sealed for a paired phone. */
  function lan(req, res) {
    var u = req.url.split('#')[0], pathOnly = u.split('?')[0], who = String(req.socket.remoteAddress || '?').replace(/^::ffff:/, '');
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (pathOnly === '/v1/hello' && req.method === 'GET') return send(res, 200, hello());
    if (pathOnly === '/' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('TiviBro on this TV.  Use the TiviBro phone app to connect.\n'); }
    readBody(req, function (err, buf) {
      if (err) return send(res, 413, { error: 'too large', code: 'bad' });
      if (pathOnly === '/v1/pair' && req.method === 'POST') return pair(req, res, buf, who);
      verify(req, res, buf, u, who, function (p, key, nonce) {
        var reply = function (code, obj) { send(res, code, obj, key, nonce); };
        if (pathOnly === '/v1/ask' && req.method === 'POST') {
          var j = parse(buf);
          if (j && j.sealed) {
            var inner;
            try { inner = openObj(j.sealed, key, 'req', p.id, nonce); } catch (e) { return reply(400, { error: 'The sealed request could not be opened.', code: 'sealed' }); }
            return phoneAsk(inner, p, function (code, obj) { send(res, code, { sealed: sealObj(obj, key, 'res', p.id, nonce) }, key, nonce); }, true);
          }
          return phoneAsk(j, p, reply);
        }
        // An M3U playlist file from the phone (m3ufiles.js, discussion #246): kept here; the phone then adds "tivibro-file:<id>".
        if (pathOnly === '/v1/m3u' && req.method === 'POST') {
          var mj = parse(buf);
          if (!mj || typeof mj.text !== 'string') return reply(400, { error: 'No playlist file came.', code: 'bad' });
          var mf = require('./m3ufiles');
          // add: its channels join that playlist's (Change the connection > Add another file).
          return mf.save(mj.text, function (e, r) {
            if (e) return reply(400, { error: e.message, code: 'bad' });
            log({ lv: 'info', event: 'companion: playlist file kept', phone: p.name, channels: r.channels, added: r.added });
            reply(200, { ok: true, ref: r.ref, channels: r.channels, added: r.added });
          }, mf.isRef(mj.add) ? { add: mj.add } : null);
        }
        if (pathOnly === '/v1/info' && req.method === 'GET') return reply(200, info(p));
        if (pathOnly === '/v1/open' && req.method === 'POST') {
          return openApp({ companion: { open: true } }, function (e) { if (e) return reply(502, { error: 'Could not open TiviBro on the TV: ' + e.message, code: 'launch' }); reply(200, { ok: true }); });
        }
        if (pathOnly === '/v1/editor' && req.method === 'POST') return editor(req, p, function (e, r) { reply(r.ok ? 200 : 502, r); });
        if (pathOnly === '/v1/state' && req.method === 'GET') return phoneState(res, u, reply);
        if (pathOnly === '/v1/lineup' && req.method === 'GET') return phoneLineup(u, reply);
        if (/^\/v1\/(key|action|play|text)$/.test(pathOnly) && req.method === 'POST') return phoneCommand(pathOnly, buf, p, reply);
        if (pathOnly === '/v1/volume' && req.method === 'POST') return volume((parse(buf) || {}).dir, reply);
        if (pathOnly === '/v1/power' && req.method === 'POST') return powerOff(p, reply);
        if (pathOnly === '/v1/blewake' && req.method === 'POST') return blewake(parse(buf), p, reply);
        if (pathOnly === '/v1/forget' && req.method === 'POST') {
          st.phones = st.phones.filter(function (x) { return x.id !== p.id; }); save(); changed();
          log({ lv: 'info', event: 'companion: phone removed itself', phone: p.name });
          return reply(200, { ok: true });
        }
        reply(404, { error: 'not found', code: 'missing' });
      });
    }, pathOnly === '/v1/ask' ? MAX_ASK_BODY : pathOnly === '/v1/m3u' ? MAX_M3U_BODY : MAX_BODY);
  }

  /* ---------- discovery (UDP) ---------- */
  function onDiscover(msg, rinfo) {
    if (String(msg).slice(0, DISCOVER.length) !== DISCOVER || !server) return;
    var t = Date.now();
    if (t - udpCount.t > 1000) udpCount = { t: t, n: 0 };
    if (++udpCount.n > 20) return;
    var out = Buffer.from(JSON.stringify({ app: 'TiviBro', api: API, id: st.id, name: tvName(), port: port, version: version() }), 'utf8');
    try { udp.send(out, 0, out.length, rinfo.port, rinfo.address); } catch (e) {}
  }

  /* ---------- start and stop ---------- */
  function listen(i, cb) {
    if (i >= PORTS.length) return cb(new Error('No free port for the phone app (tried ' + PORTS.join(', ') + ').'));
    var srv = http.createServer(function (req, res) {
      try { lan(req, res); } catch (e) { log({ lv: 'error', event: 'companion request failed', e: e.message }); try { send(res, 500, { error: 'server error', code: 'error' }); } catch (x) {} }
    });
    srv.timeout = 150000;      // a phone may wait for TiviBro to add a playlist (up to two minutes)
    srv.once('error', function (e) { log({ lv: 'warn', event: 'companion listen failed', port: PORTS[i], e: e.code || e.message }); listen(i + 1, cb); });
    srv.listen(PORTS[i], '0.0.0.0', function () { server = srv; port = PORTS[i]; cb(null); });
  }
  function startUdp() {
    try {
      udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udp.on('error', function (e) { log({ lv: 'warn', event: 'companion discovery off', e: e.code || e.message }); try { udp.close(); } catch (x) {} udp = null; });
      udp.on('message', onDiscover);
      udp.bind(PORT, function () { try { udp.setBroadcast(true); } catch (e) {} });
    } catch (e) { log({ lv: 'warn', event: 'companion discovery off', e: e.message }); udp = null; }
  }
  function start(cb) {
    snapFinal = false;                                   // saving again after a stop
    cb = cb || function () {};
    if (!st.on) return cb(null, status());
    if (server) return cb(null, status());
    if (!sys) readSys();
    listen(0, function (e) {
      if (e) { log({ lv: 'error', event: 'companion could not start', e: e.message }); return cb(e); }
      startUdp();
      clearInterval(busyTimer);
      busyTimer = setInterval(function () { var b = busyNow(); if (b !== wasBusy) { wasBusy = b; flushPhones(); } }, 2000);
      log({ lv: 'info', event: 'companion listening', port: port, ips: addresses() });
      cb(null, status());
    });
  }
  function stop() {
    flushSnap();
    if (server) { try { server.close(); } catch (e) {} log({ lv: 'info', event: 'companion stopped' }); }
    if (udp) { try { udp.close(); } catch (e) {} }
    clearInterval(busyTimer); busyTimer = null;
    server = null; udp = null; port = 0; pairing = null; nonces = {};
  }

  /* ---------- control from TiviBro (localhost relay only) ---------- */
  function control(req, res, u) {
    var reply = function (code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    var done = function (e) { if (e) return reply(409, { error: e.message }); reply(200, status()); };
    if (u === '/companion/status') return reply(200, status());
    // The remote's Guide button (service.js guideKey): GET whether it opens TiviBro; POST { on } below.
    if (u === '/companion/guidekey' && req.method === 'GET') {
      if (!opts.guideKey) return reply(501, { error: 'not on this TV' });
      return opts.guideKey('status', function (e, st) { reply(e ? 409 : 200, e ? { error: e.message } : { on: st === 'on' }); });
    }
    // DTS and TrueHD on a rooted TV (soundpack.js): where it stands; POST { on } below turns it on or off.
    if (u === '/companion/soundpack' && req.method === 'GET') {
      if (!opts.soundpack) return reply(501, { error: 'not on this TV' });
      return opts.soundpack.status(function (st) { reply(200, st); });
    }
    // USB headphones and speakers on a rooted TV (usbaudio.js): where it stands; POST below changes it.
    if (u === '/companion/usbaudio' && req.method === 'GET') {
      if (!opts.usbAudio) return reply(501, { error: 'not on this TV' });
      return opts.usbAudio.status(function (st) { reply(200, st); });
    }
    // Backups on a USB drive (usbbackup.js): the drives and the backups on them.  POST below saves or reads one.
    if (u === '/companion/usbbackup' && req.method === 'GET') {
      if (!opts.usbBackup) return reply(501, { error: 'not on this TV' });
      return opts.usbBackup.list(function (r) { reply(200, r); });
    }
    // The TV's power state for TiviBro's screensaver, while it has turned the screen off ("Active" again: a button woke it).
    if (u === '/companion/screen' && req.method === 'GET') return reply(200, { power: opts.power ? opts.power() || '' : '' });
    // Changes made on the phone while TiviBro was away: handed over once, for TiviBro to make now (setsnap.js).
    if (u === '/companion/pending') { var ch = pending; pending = []; saveSnap(); return reply(200, { changes: ch }); }
    // TiviBro waits here for commands from phones (and for a phone wanting the channel list).
    if (u === '/companion/next') {
      appSeen = Date.now();
      var since = +((/[?&]since=(\d+)/.exec(req.url) || [])[1] || 0);
      var answer = function () {
        var t = Date.now(), list = cmds.filter(function (c) { return c.id > since && t - c.at < CMD_TTL; });
        cmds = cmds.filter(function (c) { return list.indexOf(c) < 0; });      // each command is carried out once
        appSeen = Date.now();
        reply(200, { cmds: list, seq: cmdSeq, wantLineup: wantLineup, on: st.on });
      };
      if (cmds.length || wantLineup || !st.on || since > cmdSeq) return answer();
      // One TiviBro waits at a time: an older poll (from before a reload) is answered empty, so a
      // command can never go to a page that is gone.
      var old = appWait; appWait = [];
      old.forEach(function (y) { clearTimeout(y.timer); y.empty(); });
      var x = { go: answer, empty: function () { reply(200, { cmds: [], seq: cmdSeq, wantLineup: false, on: st.on }); } };
      x.timer = setTimeout(function () { appWait = appWait.filter(function (y) { return y !== x; }); answer(); }, HOLD);
      appWait.push(x);
      res.on('close', function () { clearTimeout(x.timer); appWait = appWait.filter(function (y) { return y !== x; }); });
      return;
    }
    readBody(req, function (err, buf) {
      var j = !err && parse(buf);
      if (!j) return reply(400, { error: 'bad request' });
      if (u === '/companion/set' && req.method === 'POST') {
        if (typeof j.name === 'string') st.name = cleanText(j.name, 40);
        if (typeof j.version === 'string') st.version = cleanText(j.version, 40);
        if (typeof j.setup === 'boolean' && j.setup !== setupMode) { setupMode = j.setup; log({ lv: 'info', event: 'companion: ' + (j.setup ? 'TiviBro is on its first screen (no playlist yet)' : 'TiviBro has a playlist') }); }
        if (typeof j.on === 'boolean' && j.on !== st.on) {
          st.on = j.on;
          log({ lv: 'info', event: 'companion turned ' + (j.on ? 'on' : 'off') });
          if (!j.on) stop();
        }
        save();
        if (opts.onSwitch) try { opts.onSwitch(st.on); } catch (e) {}
        return st.on ? start(done) : done();
      }
      if (u === '/companion/pair' && req.method === 'POST') {
        if (j.open === false) { pairing = null; return done(); }
        if (!st.on) return reply(409, { error: 'Turn on the phone app connection first.' });
        return start(function (e) {
          if (e) return done(e);
          pairing = { code: randomCode(), at: Date.now(), until: Date.now() + PAIR_MS, tries: 0, paired: null };
          log({ lv: 'info', event: 'companion pairing open' });
          done();
        });
      }
      if (u === '/companion/forget' && req.method === 'POST') {
        var before = st.phones.length;
        st.phones = st.phones.filter(function (x) { return x.id !== j.id; });
        if (st.phones.length !== before) { save(); log({ lv: 'info', event: 'companion: phone removed on the TV' }); }
        return done();
      }
      // The remote's Guide button opening TiviBro, or the TV's own guide again (service.js guideKey).
      if (u === '/companion/guidekey' && req.method === 'POST') {
        if (!opts.guideKey) return reply(501, { error: 'not on this TV' });
        return opts.guideKey(j.on ? 'install' : 'remove', function (e, st) { reply(e ? 409 : 200, e ? { error: e.message } : { on: st === 'on' }); });
      }
      if (u === '/companion/soundpack' && req.method === 'POST') {
        if (!opts.soundpack) return reply(501, { error: 'not on this TV' });
        return opts.soundpack.turn(!!j.on, function (e, st) { reply(e ? 409 : 200, e ? { error: e.message } : st); });
      }
      // { on } turns it on or off for TiviBro, { use: true } sends the sound to the USB device, { test: '' | 'left' | 'right' } a tone.
      /* { save: backup, pass }: locked and written to the drive; { read: name, drive, pass }: opened and handed back. */
      if (u === '/companion/usbbackup' && req.method === 'POST') {
        if (!opts.usbBackup) return reply(501, { error: 'not on this TV' });
        if (j.save) return opts.usbBackup.save(j.save, j.pass, function (e, r) { reply(e ? 409 : 200, e ? { error: e.message } : r); });
        return opts.usbBackup.read(j.drive, j.read, j.pass, function (e, b) { reply(e ? 409 : 200, e ? { error: e.message } : { data: b }); });
      }
      if (u === '/companion/usbaudio' && req.method === 'POST') {
        if (!opts.usbAudio) return reply(501, { error: 'not on this TV' });
        var uaDone = function (e, st) { reply(e ? 409 : 200, e ? { error: e.message, status: st } : st); };
        if (j.use) return opts.usbAudio.use(uaDone);
        if (j.test != null) return opts.usbAudio.test(String(j.test), uaDone);
        return opts.usbAudio.turn(!!j.on, uaDone);
      }
      // TiviBro's screensaver turning the screen off, or on again (service.js screen).
      if (u === '/companion/screen' && req.method === 'POST') {
        if (!opts.screen) return reply(501, { error: 'not on this TV' });
        return opts.screen(!!j.on, function (e) { reply(e ? 409 : 200, e ? { error: e.message } : { ok: true }); });
      }
      if (u === '/companion/editor-done' && req.method === 'POST') { wantEditor = 0; return done(); }
      if (u === '/companion/answer' && req.method === 'POST') return reply(200, { ok: true, waiting: answerAsk(j) });
      // TiviBro's copy of its Settings, for the phone while it is away (setsnap.js).  A new copy replaces the old.
      if (u === '/companion/snapshot' && req.method === 'POST') {
        if (!j.langs || typeof j.langs !== 'object') return reply(400, { error: 'bad copy' });
        snap = { at: +j.at || Date.now(), version: cleanText(j.version, 40), pin: typeof j.pin === 'string' ? j.pin.slice(0, 40) : '', langs: j.langs };
        saveSnap();
        return reply(200, { ok: true, langs: Object.keys(j.langs), pending: pending.length });
      }
      if (u === '/companion/state' && req.method === 'POST') {
        var was = JSON.stringify(tvState.data), now = JSON.stringify(j.state || null);
        if (was !== now) { tvState = { rev: tvState.rev + 1, data: j.state || null, at: Date.now() }; flushPhones(); }
        return reply(200, { ok: true, rev: tvState.rev });
      }
      if (u === '/companion/lineup' && req.method === 'POST') {
        lineupRev++;
        /* Kept as text, not objects (issue #244, as the editor's list): up to 30,000 channels as small objects were
           megabytes of the helper's heap for as long as it ran, walked by every garbage collection on 1 GB TVs. */
        var chans = Array.isArray(j.channels) ? j.channels : [];
        lineup = { rev: lineupRev, at: Date.now(), count: chans.length,
          text: JSON.stringify({ groups: Array.isArray(j.groups) ? j.groups : [], channels: chans }).slice(1, -1) };
        j = null; chans = null;
        require('./relieve').soon('phone list');
        // Phones following the TV (GET /v1/state) hear of it at once (lineupRev), and fetch the new list.
        tvState = { rev: tvState.rev + 1, data: tvState.data, at: tvState.at }; flushPhones();
        wantLineup = false;
        return reply(200, { ok: true, rev: lineupRev });
      }
      reply(404, { error: 'not found' });
    }, 16 * 1024 * 1024);      // the channel list can be large
  }

  return {
    // What this keeps in memory, for the helper's own record (issue #244): the phone's channel list, the Settings copy's languages.
    held: function () { return { lineup: lineup ? lineup.count : 0, snapLangs: snap && snap.langs ? Object.keys(snap.langs).length : 0 }; },
    control: control, start: start, stop: stop, status: status,
    closePairing: function () { pairing = null; },
    // TiviBro closed: phones see it at once; its long polls are over.
    appGone: function () { tvState = { rev: tvState.rev + 1, data: null, at: Date.now() }; flushPhones(); appWait.forEach(function (x) { clearTimeout(x.timer); }); appWait = []; },
    get on() { return st.on; }, get running() { return !!server; }, get port() { return port; }, get id() { return st.id; }
  };
}

module.exports = { create: create, API: API, PORT: PORT, DISCOVER: DISCOVER, KDF_ITER: KDF_ITER, normCode: normCode, pairKey: pairKey, hmac: hmac, sha256: sha256, sealObj: sealObj, openObj: openObj };
