/* TiviBro web editor server.
   Lets someone edit groups, channels and name rules from a browser on a computer on the same
   network, at http://<TV address>:<port>, protected by a password shown on the TV.

   The app stays the source of truth:
   - The app (on the TV) sends a snapshot of its playlist and edits over localhost
     (POST /editor/snapshot on the relay) and polls for changes (GET /editor/pending).
   - The browser logs in (POST /api/login), reads the snapshot (GET /api/state), and saves its
     edited copy (POST /api/save).  The app applies it and sends a fresh snapshot.
   Only editing data travels: group and channel names, logos and the user's edits.  Never the
   provider username, password or stream links (playlists show their host name only).
   Actions the app must carry out (add or change a playlist, guide sources, backup, restore)
   go through a small command queue: the browser posts a command, the app picks it up with
   its next check, runs it, and posts the result, which the browser polls for.  A backup is
   the one thing that contains logins, and only when the user asks to download it.

   The LAN server only runs while the user has switched it on in the app, and stops with the
   app.  Logins are rate limited per address.  Plain ES5 for the old Node on webOS TVs (see compat.js). */
'use strict';
require('./compat');                 // older Node on older webOS: fill in what is missing
var relieve = require('./relieve');  // the garbage of a big channel list let go of on 1 GB TVs
var http = require('http');
var fs = require('fs');
var path = require('path');
var os = require('os');
var crypto = require('crypto');

/* Backups hold provider logins, so they are encrypted here, in the helper, before they leave the TV.
   AES-256-GCM with a key from PBKDF2-SHA256 (200,000 rounds) over a passphrase the user picks.
   The browser only ever sees the encrypted file; on restore it sends the file and the passphrase,
   and the helper decrypts and hands the backup to the app over localhost. */
var KDF_ITER = 200000, TOKEN_MS = 24 * 3600e3;
function b64(b) { return b.toString('base64'); }
function seal(obj, pass, cb) {
  var salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  crypto.pbkdf2(String(pass), salt, KDF_ITER, 32, 'sha256', function (err, key) {
    if (err) return cb(err);
    try {
      var c = crypto.createCipheriv('aes-256-gcm', key, iv);
      var data = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final()]);
      cb(null, { app: 'TiviBro', kind: 'backup-encrypted', format: 2, version: obj.version || '', created: obj.created || new Date().toISOString(),
        playlists: (obj.settings && obj.settings.playlists || []).length,
        kdf: 'pbkdf2-sha256', iter: KDF_ITER, cipher: 'aes-256-gcm', salt: b64(salt), iv: b64(iv), tag: b64(c.getAuthTag()), data: b64(data) });
    } catch (e) { cb(e); }
  });
}
function open_(env, pass, cb) {
  var iter = +env.iter || KDF_ITER;
  if (env.kdf !== 'pbkdf2-sha256' || env.cipher !== 'aes-256-gcm' || iter < 10000 || iter > 5000000) return cb(new Error('This backup uses a format this version cannot read.'));
  crypto.pbkdf2(String(pass), Buffer.from(env.salt || '', 'base64'), iter, 32, 'sha256', function (err, key) {
    if (err) return cb(err);
    try {
      var d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv || '', 'base64'));
      d.setAuthTag(Buffer.from(env.tag || '', 'base64'));
      var out = Buffer.concat([d.update(Buffer.from(env.data || '', 'base64')), d.final()]);
      cb(null, JSON.parse(out.toString('utf8')));
    } catch (e) { cb(new Error('Wrong passphrase, or the file was changed.')); }
  });
}
// What the browser may see about a backup: names and servers, never logins.
function summary(b) {
  var hostOf = function (u) { var m = /^(?:https?:\/\/)?(?:[^@/]*@)?([^/:?#]+)/i.exec(u || ''); return m ? m[1] : ''; };
  return { created: b.created, version: b.version, playlists: (b.settings.playlists || []).map(function (p) { return { name: p.name || p.type, type: p.type, host: hostOf(p.type === 'm3u' ? p.m3u : p.server) }; }),
    restorePoints: Object.keys(b.snaps || {}).reduce(function (n, k) { return n + ((b.snaps[k] || []).length || 0); }, 0) };
}
function isBackup(b) { return !!(b && b.app === 'TiviBro' && b.kind === 'backup' && b.settings && Array.isArray(b.settings.playlists)); }

var STATIC = { '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'], '/names.js': ['names.js', 'application/javascript; charset=utf-8'], '/links.js': ['links.js', 'application/javascript; charset=utf-8'], '/plread.js': ['plread.js', 'application/javascript; charset=utf-8'], '/plrules.js': ['plrules.js', 'application/javascript; charset=utf-8'], '/events.js': ['events.js', 'application/javascript; charset=utf-8'], '/tidy.js': ['tidy.js', 'application/javascript; charset=utf-8'],
  '/tmdb.svg': ['tmdb.svg', 'image/svg+xml'], '/favicon.png': ['favicon.png', 'image/png'], '/favicon.ico': ['favicon.png', 'image/png'], '/wordmark.png': ['wordmark.png', 'image/png'], '/mark.png': ['mark.png', 'image/png'] };
// The languages (the TV's I18n engine and the editor's own dictionaries, shared with the phone app).
STATIC['/i18n.js'] = ['i18n.js', 'application/javascript; charset=utf-8'];
// langs:begin: the dictionaries, from i18n/langs.json (scripts/i18n-langs.js)
['es', 'es-ES', 'fr', 'pt-BR', 'pt-PT', 'ru', 'de', 'it', 'tr', 'pl', 'nl', 'ar', 'hi', 'hr', 'uk', 'fi'].forEach(function (l) { STATIC['/lang/' + l + '.js'] = ['lang/' + l + '.js', 'application/javascript; charset=utf-8']; });
// langs:end
var MAX_BODY = 25 * 1024 * 1024;

/* The web editor's server: a password-protected page on the local network where a browser edits the playlists,
   groups, favorites and settings.  It keeps what the app last sent (the snapshot) and what a browser saved (pending)
   until the app applies it. */
function create(log, ownPort) {
  log = log || function () {};
  var st = {
    server: null, port: 0, password: '', tokens: {},
    snapshot: null, snapRev: 0, chanBuf: null,   // what the app last sent: the channel list as text (channelsText), the rest as it came
    chanRev: 0,                          // bumps only when the channel list itself changes (issue #14)
    pending: null, pendingRev: 0,        // what a browser last saved, not yet applied by the app
    appliedRev: 0,                       // newest browser save the app has applied
    fails: {}, seen: {},
    commands: [], cmdSeq: 0, results: {},  // browser -> app actions and their outcomes
    seal: {},                            // command id -> passphrase for a backup being made (never sent to the app)
    progress: null,                      // live guide download progress from the app
    draft: null, draftSeq: 0, draftAck: 0 // newest autosaved draft from a browser, until the app has stored it
  };
  var dir = path.join(__dirname, 'editor');

  function ips() {
    var out = [], ifs = os.networkInterfaces();
    Object.keys(ifs).forEach(function (n) {
      (ifs[n] || []).forEach(function (a) { if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address); });
    });
    return out;
  }
  function clients() {
    var now = Date.now(), n = 0;
    Object.keys(st.seen).forEach(function (t) { if (now - st.seen[t] < 15000) n++; else delete st.seen[t]; });
    return n;
  }
  function status() {
    return { running: !!st.server, port: st.port, ips: ips(), clients: clients(), snapRev: st.snapRev, pendingRev: st.pendingRev, appliedRev: st.appliedRev, draftSeq: st.draftSeq, draftAck: st.draftAck };
  }

  function send(res, code, obj, type) {
    // An array of Buffers is written piece by piece (withChannels): a 12 MB channel list isn't copied for each answer.
    var parts = Array.isArray(obj) && obj.every(Buffer.isBuffer) ? obj : null;
    var body = parts ? null : typeof obj === 'string' || Buffer.isBuffer(obj) ? obj : JSON.stringify(obj);
    // Never inside another site's frame (a page could trick a click through it), no address sent on to links.
    res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'Referrer-Policy': 'no-referrer' });
    if (!parts) return res.end(body);
    parts.forEach(function (b, i) { if (i < parts.length - 1) res.write(b); else res.end(b); });
  }
  /* The channel list as text (issue #244): kept as a parsed list, 57,000 channels were tens of MB of small
     objects in the helper's memory for as long as the editor or the phone app was on, on TVs with 1 GB, and
     every garbage collection walked them all (the helper "held up" 3 to 4 s at a time).  A Buffer is one
     block outside the helper's heap; /api/state splices it back into its answer. */
  function channelsText(j) {
    return Buffer.from(JSON.stringify({ groups: Array.isArray(j.groups) ? j.groups : [], channels: Array.isArray(j.channels) ? j.channels : [] }).slice(1, -1), 'utf8');
  }
  // { ...head, data: { ...rest, groups, channels } } in pieces, the channel list st.chanBuf itself (not copied).
  function withChannels(head, rest) {
    var h = JSON.stringify(head), r = JSON.stringify(rest);
    return [Buffer.from(h.slice(0, -1) + (h.length > 2 ? ',' : '') + '"data":{', 'utf8')].concat(st.chanBuf, [Buffer.from((r.length > 2 ? ',' + r.slice(1) : '}') + '}', 'utf8')]);
  }
  /* A request body as the Buffers it came in (at most MAX_BODY in all): not joined into one, which would hold it twice. */
  function readParts(req, cb) {
    var chunks = [], size = 0, done = false;
    req.on('data', function (d) {
      size += d.length;
      if (size > MAX_BODY && !done) { done = true; cb(new Error('too large')); req.destroy(); return; }
      chunks.push(d);
    });
    req.on('end', function () { if (!done) { done = true; cb(null, chunks); } });
  }
  /* A snapshot sent split (?split=1): the rest as one line of JSON, a newline, then the channel list as the app wrote
     it ({"groups":[...],"channels":[...]}).  The channel list is kept as the bytes it came in, never read into objects:
     read and written back, 57,600 channels made the helper about 200 MB bigger over five saves from the editor, on a
     1 GB TV that closed TiviBro while someone edited (issues #244, #245); this way, about 20 MB.
     The list is kept as the pieces it came in (st.chanBuf, an array of Buffers), so it is held once.
     cb(err, rest, chanParts). */
  function readSplit(req, cb) {
    readParts(req, function (err, parts) {
      if (err) return cb(err);
      // The newline: in which piece, and where (no Buffer indexOf on Node 0.12, webOS 4).
      var p = 0, at = -1, head = [], rest;
      for (; p < parts.length && at < 0; p++) {
        for (var i = 0; i < parts[p].length; i++) if (parts[p][i] === 10) { at = i; break; }
        head.push(at < 0 ? parts[p] : parts[p].slice(0, at));
      }
      if (at < 0) return cb(new Error('no channel list'));
      try { rest = JSON.parse(Buffer.concat(head).toString('utf8')); } catch (e) { return cb(e); }
      var list = [parts[p - 1].slice(at + 1)].concat(parts.slice(p)).filter(function (b) { return b.length; });
      // The channel list's own braces go: what's kept is "groups":[...],"channels":[...], as channelsText makes it.
      while (list.length) {
        var last = list[list.length - 1], z = last.length;
        while (z > 0 && (last[z - 1] === 10 || last[z - 1] === 13 || last[z - 1] === 32)) z--;
        if (z) { list[list.length - 1] = last.slice(0, z); break; }
        list.pop();
      }
      var lead = [], got = 0;
      for (var k = 0; k < list.length && got < 11; k++) { lead.push(list[k]); got += list[k].length; }
      var first = Buffer.concat(lead).slice(0, 11).toString('binary');
      var tail = list.length ? list[list.length - 1] : null;
      if (first !== '{"groups":[' || !tail || tail[tail.length - 1] !== 125) return cb(new Error('bad channel list'));
      list[0] = list[0].slice(1);
      list[list.length - 1] = list[list.length - 1].slice(0, list[list.length - 1].length - 1);
      cb(null, rest, list);
    });
  }
  function readJSON(req, cb) {
    var chunks = [], size = 0, done = false;
    req.on('data', function (d) {
      size += d.length;
      if (size > MAX_BODY && !done) { done = true; cb(new Error('too large')); req.destroy(); return; }
      chunks.push(d);
    });
    req.on('end', function () {
      if (done) return; done = true;
      try { cb(null, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { cb(e); }
    });
  }
  function same(a, b) {
    var x = Buffer.from(String(a)), y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }

  /* ---------- LAN server (the browser) ---------- */
  function lan(req, res) {
    var u = req.url.split('?')[0];
    var who = req.socket.remoteAddress || '?';
    if (req.method === 'GET' && STATIC[u]) {
      var f = STATIC[u];
      return fs.readFile(path.join(dir, f[0]), function (err, buf) { if (err) return send(res, 404, 'missing ' + f[0], 'text/plain'); send(res, 200, buf, f[1]); });
    }
    if (u === '/api/login' && req.method === 'POST') {
      var fl = st.fails[who] || { n: 0, until: 0 }, all = st.allFails || (st.allFails = { n: 0, at: Date.now(), until: 0 });
      // Every address together too: guesses from many addresses at once (or a changing one) slow down as well.
      if (Date.now() - all.at > 600000) { all.n = 0; all.at = Date.now(); }
      var wait = Math.max(fl.until, all.until) - Date.now();
      if (wait > 0) return send(res, 429, { error: 'Too many wrong passwords.  Wait ' + Math.ceil(wait / 1000) + ' seconds.' });
      return readJSON(req, function (err, j) {
        if (err || !j || typeof j.password !== 'string') return send(res, 400, { error: 'bad request' });
        var typed = fold(j.password), real = fold(st.password);
        if (!real || !same(typed, real)) {
          fl.n++; if (fl.n >= 5) { fl.until = Date.now() + 60000; fl.n = 0; }
          all.n++; if (all.n >= 30) { all.until = Date.now() + 300000; all.n = 0; all.at = Date.now(); }
          st.fails[who] = fl;
          log({ lv: 'warn', event: 'editor login failed', from: who });
          return send(res, 401, { error: 'Wrong password.  It is shown on the TV under Settings, Phone app and web editor.' });
        }
        delete st.fails[who];
        var token = crypto.randomBytes(24).toString('hex');
        st.tokens[token] = Date.now();
        st.seen[token] = Date.now();
        log({ lv: 'info', event: 'editor login', from: who });
        send(res, 200, { token: token });
      });
    }
    /* The login token from the X-Token header.  Only a token this editor made counts: 48 hex characters that are
       the tokens list's own entry.  A bare st.tokens[tok] lookup would also find what every object inherits
       ("constructor", "__proto__", "toString"), and let anyone in without the password. */
    var tok = String(req.headers['x-token'] || '');
    if (!/^[0-9a-f]{48}$/.test(tok) || !Object.prototype.hasOwnProperty.call(st.tokens, tok)) return send(res, 401, { error: 'Please log in' });
    // A login lasts a day; then the password again (a browser left logged in on a shared computer).
    if (Date.now() - st.tokens[tok] > TOKEN_MS) { delete st.tokens[tok]; delete st.seen[tok]; return send(res, 401, { error: 'Please log in' }); }
    st.seen[tok] = Date.now();
    if (u === '/api/state' && req.method === 'GET') {
      if (!st.snapshot || !st.chanBuf) return send(res, 503, { error: 'The TV has not sent its channel list yet.  Keep TiviBro open on the TV.' });
      // A browser that already has this channel list gets the rest only (megabytes less to send and redraw).
      var have = +((/[?&]have=(\d+)/.exec(req.url) || [])[1] || 0);
      if (have && have === st.snapshot.chanRev) {
        var lite = {}; Object.keys(st.snapshot).forEach(function (k) { lite[k] = st.snapshot[k]; });
        lite.sameChannels = true;
        return send(res, 200, { rev: st.snapRev, appliedRev: st.appliedRev, data: lite });
      }
      return send(res, 200, withChannels({ rev: st.snapRev, appliedRev: st.appliedRev }, st.snapshot));
    }
    /* An M3U playlist file chosen in the browser (Add a playlist > A file, discussion #246): its text as it is, kept on
       the TV (m3ufiles.js); the page then adds the playlist with the "tivibro-file:<id>" address this answers. */
    if (u === '/api/m3u-file' && req.method === 'POST') {
      // ?add=<its address>: the file's channels join that playlist's (a new file; Edit > Add another file).
      var mc = [], ms = 0, mdone = false, M3uFiles = require('./m3ufiles'), madd = decodeURIComponent((/[?&]add=([^&]*)/.exec(req.url) || [])[1] || '');
      req.on('data', function (d) { ms += d.length; if (ms > M3uFiles.MAX && !mdone) { mdone = true; send(res, 413, { error: 'That file is too big for a playlist (40 MB at most).' }); req.destroy(); return; } mc.push(d); });
      return req.on('end', function () {
        if (mdone) return; mdone = true;
        M3uFiles.save(Buffer.concat(mc).toString('utf8'), function (e, r) {
          if (e) return send(res, 400, { error: e.message });
          log({ lv: 'info', event: 'editor: playlist file kept', channels: r.channels, added: r.added });
          send(res, 200, { ok: true, ref: r.ref, channels: r.channels, added: r.added });
        }, M3uFiles.isRef(madd) ? { add: madd } : null);
      });
    }
    if (u === '/api/rev' && req.method === 'GET') return send(res, 200, { rev: st.snapRev, pendingRev: st.pendingRev, appliedRev: st.appliedRev, progress: st.progress, tvSeen: st.tvSeen || 0, now: Date.now(), stuck: stuck(), draftSeq: st.draftSeq, draftAck: st.draftAck });
    if (u === '/api/draft' && req.method === 'POST') {
      // Autosaved work that hasn't been sent: the app keeps it on the TV, with a version history,
      // so a reload, a closed tab or another browser never loses it.  Only the newest is held here.
      return readJSON(req, function (err, j) {
        if (err || !j || typeof j.state !== 'string' || !j.state) return send(res, 400, { error: 'bad draft' });
        st.draftSeq++;
        st.draft = { seq: st.draftSeq, at: Date.now(), state: j.state, playlist: String(j.playlist || ''), changes: Math.max(0, +j.changes || 0),
          label: String(j.label || '').slice(0, 120), kind: ['auto', 'checkpoint', 'named'].indexOf(j.kind) >= 0 ? j.kind : 'auto', name: String(j.name || '').slice(0, 80) };
        send(res, 200, { ok: true, seq: st.draftSeq });
      });
    }
    if (u === '/api/save' && req.method === 'POST') {
      return readJSON(req, function (err, j) {
        if (err || !j || !j.edits) return send(res, 400, { error: 'bad request' });
        st.pendingRev++;
        // base, nbase: the TV's state the browser started from, so the app puts only its changes on top.
        st.pending = { rev: st.pendingRev, edits: j.edits, names: j.names || null, base: j.base || null, nbase: j.nbase || null, at: Date.now() };
        log({ lv: 'info', event: 'editor save', rev: st.pendingRev, from: who });
        send(res, 200, { ok: true, pendingRev: st.pendingRev });
      });
    }
    if (u === '/api/restore' && req.method === 'POST') {
      // { file, passphrase, check }: decrypt (or accept an old plain backup), then either describe it or restore it.
      return readJSON(req, function (err, j) {
        if (err || !j || !j.file) return send(res, 400, { error: 'That file could not be read.' });
        function go(b) {
          if (!isBackup(b)) return send(res, 400, { error: 'That is not a TiviBro backup file.' });
          if (j.check) return send(res, 200, { ok: true, summary: summary(b), encrypted: j.file.kind === 'backup-encrypted' });
          st.cmdSeq++;
          st.commands.push({ id: st.cmdSeq, type: 'restore', args: { data: b }, at: Date.now() });
          log({ lv: 'info', event: 'editor restore queued', id: st.cmdSeq, from: who });
          send(res, 200, { ok: true, id: st.cmdSeq, summary: summary(b) });
        }
        if (j.file.kind === 'backup-encrypted') {
          if (typeof j.passphrase !== 'string' || !j.passphrase) return send(res, 400, { error: 'Enter the passphrase you chose when you made this backup.' });
          return open_(j.file, j.passphrase, function (e, b) { if (e) { log({ lv: 'warn', event: 'editor restore: could not decrypt', from: who }); return send(res, 400, { error: e.message }); } go(b); });
        }
        go(j.file);
      });
    }
    if (u === '/api/command' && req.method === 'POST') {
      return readJSON(req, function (err, j) {
        if (err || !j || typeof j.type !== 'string') return send(res, 400, { error: 'bad request' });
        if (j.type === 'restore') return send(res, 400, { error: 'Use /api/restore.' });
        var pass = null;
        if (j.type === 'backup') {
          pass = j.args && j.args.passphrase;
          if (typeof pass !== 'string' || pass.length < 8) return send(res, 400, { error: 'Pick a passphrase of at least 8 characters to protect the backup.' });
          j.args = {};
        }
        st.cmdSeq++;
        if (pass) st.seal[st.cmdSeq] = pass;
        st.commands.push({ id: st.cmdSeq, type: j.type, args: j.args || {}, at: Date.now() });
        if (st.commands.length > 30) st.commands.splice(0, st.commands.length - 30);
        log({ lv: 'info', event: 'editor command', type: j.type, id: st.cmdSeq, from: who });
        send(res, 200, { ok: true, id: st.cmdSeq });
      });
    }
    if (u === '/api/result' && req.method === 'GET') {
      var id = +((/id=(\d+)/.exec(req.url) || [])[1] || 0), r = st.results[id];
      return send(res, 200, r ? Object.assign({ done: true }, r) : { done: false });
    }
    if (u === '/api/logout' && req.method === 'POST') { delete st.tokens[tok]; delete st.seen[tok]; return send(res, 200, { ok: true }); }
    if (u === '/api/scan') return scanRoute(req, res);
    if (u === '/api/deep' || u === '/api/deep/stop') return deepRoute(req, res, u);
    send(res, 404, { error: 'not found' });
  }

  /* Compare playlists (discussion #301): the logins the page read from a paste, checked one after another by this
     helper (plscan.js), with a pause between, so a provider never sees a burst.  One scan at a time; its logins are
     kept in memory only, and forgotten half an hour after it ends.
       POST /api/scan { items: [ plread items ] }   -> { id }
       GET  /api/scan?id=N[&keys=1]                 -> { done, items: [ { state: waiting|checking|done, r } ] }
     keys (the cleaned channel names, for the overlap) only when asked, once the scan is done: they are long. */
  var scans = {}, scanSeq = 0, SCAN_MAX = 20, SCAN_GAP = 1500, SCAN_KEEP = 1800000;
  // The two routes above: a scan started, or where one stands.
  function scanRoute(req, res) {
    if (req.method === 'GET') {
      var id = +((/[?&]id=(\d+)/.exec(req.url) || [])[1] || 0), job = scans[id], keys = /[?&]keys=1/.test(req.url);
      if (!job) return send(res, 404, { error: 'That check is over.  Scan again.' });
      return send(res, 200, { done: job.done, items: job.items.map(function (x) {
        var r = x.r && !keys ? Object.assign({}, x.r, { keys: undefined, nkeys: x.r.keys.length }) : x.r;
        return { state: x.state, r: r };
      }) });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    readJSON(req, function (err, j) {
      var list = j && Array.isArray(j.items) ? j.items.slice(0, SCAN_MAX) : null;
      if (err || !list || !list.length) return send(res, 400, { error: 'bad request' });
      for (var k in scans) if (!scans[k].done) return send(res, 409, { error: 'A check is already running.  Wait for it to finish.' });
      var id = ++scanSeq, job = scans[id] = { done: false, items: list.map(function (it) { return { it: it, state: 'waiting', r: null }; }) };
      log({ lv: 'info', event: 'compare playlists: checking', n: list.length });
      var i = 0;
      (function next() {
        if (i >= job.items.length) {
          job.done = true;
          job.items.forEach(function (x) { delete x.it; });                 // the logins aren't kept past the check
          setTimeout(function () { delete scans[id]; }, SCAN_KEEP);
          return log({ lv: 'info', event: 'compare playlists: done', n: job.items.length });
        }
        var x = job.items[i++]; x.state = 'checking';
        require('./plscan').scan(x.it, ownPort ? ownPort() : 0, function (e, r) {
          x.state = 'done'; x.r = r;
          setTimeout(next, SCAN_GAP);
        });
      })();
      send(res, 200, { id: id });
    });
  }

  var deeps = {}, deepSeq = 0, DEEP_KEEP = 6 * 3600000;
  /* Every channel of one list started, one at a time (pldeep.js): the optional check, behind the page's warning.
     One at a time, and not while a whole-list check runs.  The login is kept in memory until it ends; the result
     (the dead channels' ids and names) for six hours after.
       POST /api/deep { item }      -> { id }
       GET  /api/deep?id=N          -> { phase: list|first|wait|second|done, total, done, ok, fail, again, back,
                                         dead (when done), waiting, error, ends }
       POST /api/deep/stop { id }   -> { ok } */
  function deepRoute(req, res, u) {
    if (req.method === 'GET') {
      var job = deeps[+((/[?&]id=(\d+)/.exec(req.url) || [])[1] || 0)];
      if (!job) return send(res, 404, { error: 'That check is over.' });
      var out = {}; Object.keys(job).forEach(function (k) { if (k !== 'it' && k !== 'stop') out[k] = job[k]; });
      if (job.phase !== 'done') delete out.dead;
      return send(res, 200, out);
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    readJSON(req, function (err, j) {
      if (err || !j) return send(res, 400, { error: 'bad request' });
      if (u === '/api/deep/stop') { var s = deeps[+j.id]; if (s) s.stop = true; return send(res, 200, { ok: !!s }); }
      var it = j.item;
      if (!it || (it.kind !== 'xtream' && it.kind !== 'm3u')) return send(res, 400, { error: 'Only Xtream and M3U lists can be checked channel by channel.' });
      var k;
      for (k in scans) if (!scans[k].done) return send(res, 409, { error: 'A check is already running.  Wait for it to finish.' });
      for (k in deeps) if (deeps[k].phase !== 'done') return send(res, 409, { error: 'A channel-by-channel check is already running.  Stop it first.' });
      var id = ++deepSeq, job = deeps[id] = { phase: 'list' };
      log({ lv: 'info', event: 'compare playlists: every channel', kind: it.kind });
      require('./pldeep').run(it, ownPort ? ownPort() : 0, job);
      // Forgotten some hours after it ends (looked at once a minute).
      var t = setInterval(function () {
        if (job.phase !== 'done') return;
        if (!job.endedAt) { job.endedAt = Date.now(); log({ lv: 'info', event: 'compare playlists: every channel done', total: job.total, dead: (job.dead || []).length }); }
        if (Date.now() - job.endedAt > DEEP_KEEP) { clearInterval(t); delete deeps[id]; }
      }, 60000);
      send(res, 200, { id: id });
    });
  }

  /* Passwords are read off a TV across the room.  Characters that look alike count as the same, so
     typing 5 for S (or O for 0) still works, including for passwords made before the look-alikes
     were left out of new ones. */
  var LOOK = { O: '0', Q: '0', I: '1', L: '1', S: '5', Z: '2', B: '8', G: '6', V: 'U' };
  function fold(p) { return String(p || '').replace(/[\s-]/g, '').toUpperCase().replace(/[OQILSZBGV]/g, function (c) { return LOOK[c]; }); }
  /* One start at a time.  Two at once (TiviBro starting twice in a second, or the first screen and a
     resume together) used to listen twice: the second failed with "already in use" and forgot the
     first, which kept the port with nobody tracking it, so every later start failed the same way until
     the helper restarted (no QR code for the phone, the web editor never came back). */
  var starting = null;
  /* Starts the web editor's server on port with the password (another start waits for this one), or says it's running
     already. */
  function start(port, password, cb) {
    if (!/^[A-Z0-9]{6,16}$/i.test(String(password || '').replace(/-/g, ''))) return cb(new Error('password missing'));
    if (starting) { starting.push(function () { start(port, password, cb); }); return; }
    st.password = String(password);
    if (st.server && st.port === port) return cb(null, status());
    stop();
    starting = [];
    var srv = http.createServer(function (req, res) {
      try { lan(req, res); } catch (e) { log({ lv: 'error', event: 'editor request failed', e: e.message }); try { send(res, 500, { error: 'server error' }); } catch (x) {} }
    });
    function settled(e) {
      var later = starting; starting = null;
      if (e) cb(e); else cb(null, status());
      (later || []).forEach(function (f) { f(); });
    }
    srv.once('error', function (e) {
      log({ lv: 'error', event: 'editor listen failed', port: port, e: e.code || e.message });
      if (st.server === srv) st.server = null;
      try { srv.close(); } catch (x) {}
      settled(new Error(e.code === 'EADDRINUSE' ? 'Port ' + port + ' is already in use by another app on the TV.  Pick another port in Settings > Phone app and web editor.' : e.message));
    });
    srv.listen(port, '0.0.0.0', function () {
      st.server = srv; st.port = port;
      log({ lv: 'info', event: 'editor listening', port: port, ips: ips() });
      settled(null);
    });
  }
  function stop() {
    if (st.server) { try { st.server.close(); } catch (e) {} log({ lv: 'info', event: 'editor stopped' }); }
    st.server = null; st.port = 0; st.tokens = {}; st.seen = {};
    // Nothing from this session may reach the TV later: a TiviBro that restarts (switching playlist,
    // a restore) starts counting from zero and would otherwise apply a stale save to the wrong list.
    st.pending = null; st.appliedRev = st.pendingRev; st.commands = []; st.results = {}; st.seal = {}; st.progress = null; st.draft = null;
  }

  /* Changes or actions sent from here waiting 90 seconds while TiviBro hasn't looked for any (issue #50):
     the editor says so, instead of looking as if it worked. */
  function stuck() {
    var now = Date.now(), waiting = st.commands.some(function (c) { return now - c.at > 90000; }) || (st.pending && st.pending.rev > st.appliedRev && now - (st.pending.at || now) > 90000);
    return !!(waiting && now - (st.pollAt || 0) > 90000);
  }

  /* ---------- control from the app (localhost relay only) ---------- */
  function control(req, res, u) {
    st.tvSeen = Date.now();
    if (u === '/editor/status') return send(res, 200, status());
    if (u === '/editor/progress' && req.method === 'POST') {
      return readJSON(req, function (err, j) {
        if (err || !j) return send(res, 400, { error: 'bad progress' });
        st.progress = Object.assign({}, j, { at: Date.now() });
        send(res, 200, { ok: true });
      });
    }
    if (u === '/editor/stop' && req.method === 'POST') { stop(); return send(res, 200, status()); }
    if (u === '/editor/start' && req.method === 'POST') {
      return readJSON(req, function (err, j) {
        if (err || !j) return send(res, 400, { error: 'bad request' });
        var port = +j.port || 8787;
        if (port < 1024 || port > 65535 || port === 47810 || port === 47811) return send(res, 400, { error: 'Port ' + port + ' cannot be used.  Pick another port.' });
        start(port, j.password, function (e, s) { if (e) return send(res, 409, { error: e.message }); send(res, 200, s); });
      });
    }
    if (u === '/editor/snapshot' && req.method === 'POST' && /[?&]split=1(&|$)/.test(req.url)) {
      return readSplit(req, function (err, j, chans) {
        if (err || !j || typeof j !== 'object') return send(res, 400, { error: 'bad snapshot' });
        st.chanRev++; j.chanRev = st.chanRev; st.chanBuf = chans;
        relieve.soon('editor list');
        delete j.groups; delete j.channels; delete j.keepChannels;
        st.snapshot = j; st.snapRev++;
        if (j.appliedRev) st.appliedRev = Math.max(st.appliedRev, +j.appliedRev);
        send(res, 200, { ok: true, rev: st.snapRev });
      });
    }
    if (u === '/editor/snapshot' && req.method === 'POST') {
      return readJSON(req, function (err, j) {
        if (err || !j) return send(res, 400, { error: 'bad snapshot' });
        // The app sends the channel list only when it changed; otherwise it says keepChannels.
        if (j.keepChannels && (!st.snapshot || !st.chanBuf)) return send(res, 200, { ok: false, needChannels: true });
        if (j.keepChannels) j.chanRev = st.chanRev;
        else { st.chanRev++; j.chanRev = st.chanRev; st.chanBuf = channelsText(j); relieve.soon('editor list'); }
        delete j.groups; delete j.channels;
        delete j.keepChannels;
        st.snapshot = j; st.snapRev++;
        if (j.appliedRev) st.appliedRev = Math.max(st.appliedRev, +j.appliedRev);
        send(res, 200, { ok: true, rev: st.snapRev });
      });
    }
    if (u === '/editor/pending') {
      st.pollAt = Date.now();
      var since = +((/[?&]since=(\d+)/.exec(req.url) || [])[1] || 0), csince = +((/csince=(\d+)/.exec(req.url) || [])[1] || 0), dsince = +((/dsince=(\d+)/.exec(req.url) || [])[1] || 0);
      var cmds = st.commands.filter(function (c) { return c.id > csince; });
      // The app asks with the newest draft it has stored, which tells the browser it is safe on the TV.
      st.draftAck = Math.max(st.draftAck, Math.min(dsince, st.draftSeq));
      if (st.draft && st.draft.seq <= st.draftAck) st.draft = null;
      var draft = st.draft && st.draft.seq > dsince ? st.draft : undefined;
      if (st.pending && st.pending.rev > since) return send(res, 200, Object.assign({ commands: cmds, draft: draft }, st.pending));
      return send(res, 200, { rev: st.pendingRev, none: true, commands: cmds, draft: draft });
    }
    if (u === '/editor/result' && req.method === 'POST') {
      return readJSON(req, function (err, j) {
        if (err || !j || !j.id) return send(res, 400, { error: 'bad result' });
        var pass = st.seal[j.id]; delete st.seal[j.id];
        if (pass && j.ok && j.data) {
          // A backup: encrypt before the browser can fetch it.  The answer shows up once sealed.
          st.commands = st.commands.filter(function (c) { return c.id !== j.id; });
          send(res, 200, { ok: true });
          return seal(j.data, pass, function (e, env) {
            st.results[j.id] = e ? { ok: false, msg: 'Could not encrypt the backup: ' + e.message, data: null, at: Date.now() } : { ok: true, msg: String(j.msg || ''), data: env, at: Date.now() };
          });
        }
        if (pass && j.ok) j = { id: j.id, ok: false, msg: 'The TV sent no backup data.' };
        st.results[j.id] = { ok: !!j.ok, msg: String(j.msg || ''), data: j.data === undefined ? null : j.data, at: Date.now() };
        st.commands = st.commands.filter(function (c) { return c.id !== j.id; });
        var keys = Object.keys(st.results).map(Number).sort(function (a, b) { return a - b; });
        while (keys.length > 30) delete st.results[keys.shift()];
        send(res, 200, { ok: true });
      });
    }
    send(res, 404, { error: 'not found' });
  }

  /* A session for the TiviBro phone app (companion.js), which has already proved who it is: the same
     kind of token a password login gives, for the editor's address #t=TOKEN. */
  function grant(label) {
    if (!st.server) return '';
    var token = crypto.randomBytes(24).toString('hex');
    st.tokens[token] = Date.now();
    log({ lv: 'info', event: 'editor session for ' + String(label || 'the phone app').slice(0, 60) });
    return token;
  }

  return { control: control, start: start, stop: stop, status: status, grant: grant };
}

module.exports = { create: create, seal: seal, open: open_ };
