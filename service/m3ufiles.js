/* M3U playlists sent as a file (discussion #246: "upload an M3U file without having to put in credentials", as Smart
   IPTV does): from the web editor's Add a playlist or the phone app's.  The file is kept here, in TiviBro's storage
   (playlists/<id>.m3u), and the playlist's address is "tivibro-file:<id>": the helper reads it from here when the
   playlist loads (live.js), the same way as one from the web.  Nothing about it leaves the TV.
   save(text, cb(err, { ref, channels, added }), opts), read(ref, cb(err, text)), remove(ref).  Only M3U text, at most
   40 MB.  opts.add: another file's channels added to the playlist with that address (a new file; the playlist then
   points at it and the old one is let go).  pack/unpack: a file for a backup (gzip, base64) and back.  tidy: files no
   playlist uses, sent more than a day ago, are let go. */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
var Storage = require('./storage');

var MAX = 40 * 1024 * 1024;
var REF = /^tivibro-file:([a-f0-9]{16})$/;
var DAY = 24 * 3600 * 1000;

function dir() { return Storage.sub('playlists'); }
// The file behind a "tivibro-file:<id>" address, or '' for anything else.
function fileOf(ref) { var m = REF.exec(String(ref || '')); return m ? path.join(dir(), m[1] + '.m3u') : ''; }
function isRef(ref) { return REF.test(String(ref || '')); }
// How many channels and titles it lists (its #EXTINF lines), for the answer.
function count(text) { var n = 0, i = -1; while ((i = text.indexOf('#EXTINF', i + 1)) >= 0) n++; return n; }

// Is it M3U text at all: an #EXTM3U or #EXTINF line.
function isM3u(text) { return text.indexOf('#EXTM3U') >= 0 || text.indexOf('#EXTINF') >= 0; }

/* The stream addresses a playlist lists: every line that isn't empty and isn't a # line. */
function urls(text) {
  var seen = {};
  text.split(/\r?\n/).forEach(function (l) { l = l.trim(); if (l && l.charAt(0) !== '#') seen[l] = 1; });
  return seen;
}

/* Another file's channels after a playlist's own: each entry (its #EXTINF line, the # lines with it and its address)
   unless the playlist already has that address.  The other file's #EXTM3U line is left out (the first one's guide
   address stays).  Answers { text, added }. */
function combine(mine, more) {
  var have = urls(mine), out = [], entry = [], added = 0;
  more.split(/\r?\n/).forEach(function (l) {
    var t = l.trim();
    if (!t || /^#EXTM3U/i.test(t)) return;
    entry.push(l);
    if (t.charAt(0) === '#') return;
    if (!have[t]) { have[t] = 1; out.push(entry.join('\n')); added++; }
    entry = [];
  });
  return { text: mine.replace(/\s*$/, '') + (out.length ? '\n' + out.join('\n') + '\n' : '\n'), added: added };
}

// Writes a file's text under a new id and answers its address.
function keep(text, cb, extra) {
  var id = crypto.randomBytes(8).toString('hex'), f = path.join(dir(), id + '.m3u');
  fs.writeFile(f, text, 'utf8', function (e) {
    if (e) return cb(new Error('The TV couldn\'t keep the file: ' + e.message));
    var r = { ref: 'tivibro-file:' + id, channels: count(text) };
    for (var k in extra || {}) r[k] = extra[k];
    cb(null, r);
  });
}

/* Keeps a playlist file's text.  Refused: empty, over 40 MB, or not an M3U playlist (no #EXTM3U or #EXTINF line).
   opts.add (a "tivibro-file:" address): the file's channels go after that playlist's own, as a new file, and
   added says how many were new.  The old file stays until the playlist has switched (the app lets it go). */
function save(text, cb, opts) {
  text = String(text || '');
  if (!text.trim()) return cb(new Error('That file is empty.'));
  if (Buffer.byteLength(text, 'utf8') > MAX) return cb(new Error('That file is too big for a playlist (40 MB at most).'));
  if (!isM3u(text)) return cb(new Error('That isn\'t an M3U playlist: it has no #EXTM3U or #EXTINF line.'));
  var add = opts && opts.add;
  if (!add) return keep(text, cb);
  read(add, function (e, mine) {
    if (e) return cb(e);
    var c = combine(mine, text);
    if (!c.added) return cb(new Error('Every channel in that file is already in this playlist.'));
    if (Buffer.byteLength(c.text, 'utf8') > MAX) return cb(new Error('Together they are too big for a playlist (40 MB at most).'));
    keep(c.text, cb, { added: c.added });
  });
}
function read(ref, cb) {
  var f = fileOf(ref);
  if (!f) return cb(new Error('not a playlist file'));
  fs.readFile(f, 'utf8', function (e, t) { cb(e ? new Error('The playlist file is no longer on this TV.  Send it again: Edit the playlist in the phone app or the web editor.') : null, t, t ? Buffer.byteLength(t) : 0); });
}
// The playlist was removed: its file goes too.
function remove(ref) { var f = fileOf(ref); if (f) fs.unlink(f, function () {}); }

// A file for a backup: its text gzipped, as base64 (an M3U file shrinks to about a tenth).
function pack(ref, cb) {
  var f = fileOf(ref);
  if (!f) return cb(new Error('not a playlist file'));
  fs.readFile(f, function (e, b) {
    if (e) return cb(new Error('The playlist file is no longer on this TV.'));
    zlib.gzip(b, function (e2, z) { cb(e2 || null, z ? z.toString('base64') : ''); });
  });
}

// A file from a backup put back under its own address, so the restored playlist finds it.
function unpack(ref, b64, cb) {
  var f = fileOf(ref);
  if (!f) return cb(new Error('not a playlist file'));
  zlib.gunzip(Buffer.from(String(b64 || ''), 'base64'), function (e, b) {
    if (e) return cb(new Error('The backup\'s copy of the playlist file is damaged.'));
    if (b.length > MAX || !isM3u(b.toString('utf8'))) return cb(new Error('The backup\'s copy isn\'t an M3U playlist.'));
    fs.writeFile(f, b, function (e2) { cb(e2 ? new Error('The TV couldn\'t keep the file: ' + e2.message) : null); });
  });
}

/* Files no playlist uses (keep: the addresses the playlists have), sent more than a day ago: a file sent for a
   playlist that was never added, or one replaced while the app was away.  cb(removed count). */
function tidy(keepRefs, cb) {
  var keepIds = {};
  (keepRefs || []).forEach(function (r) { var m = REF.exec(String(r || '')); if (m) keepIds[m[1]] = 1; });
  fs.readdir(dir(), function (e, names) {
    var gone = 0, left = (names || []).length;
    if (e || !left) return cb && cb(0);
    names.forEach(function (n) {
      var m = /^([a-f0-9]{16})\.m3u$/.exec(n), f = path.join(dir(), n);
      function done() { if (--left === 0 && cb) cb(gone); }
      if (!m || keepIds[m[1]]) return done();
      fs.stat(f, function (e2, st) {
        if (e2 || Date.now() - st.mtime.getTime() < DAY) return done();
        fs.unlink(f, function (e3) { if (!e3) gone++; done(); });
      });
    });
  });
}

module.exports = { save: save, read: read, remove: remove, isRef: isRef, pack: pack, unpack: unpack, tidy: tidy, combine: combine, MAX: MAX };
