/* M3U playlists sent as a file (discussion #246: "upload an M3U file without having to put in credentials", as Smart
   IPTV does): from the web editor's Add a playlist or the phone app's.  The file is kept here, in TiviBro's storage
   (playlists/<id>.m3u), and the playlist's address is "tivibro-file:<id>": the helper reads it from here when the
   playlist loads (live.js), the same way as one from the web.  Nothing about it leaves the TV.
   save(text, cb(err, { ref, channels })), read(ref, cb(err, text)), remove(ref).  Only M3U text, at most 40 MB. */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var Storage = require('./storage');

var MAX = 40 * 1024 * 1024;
var REF = /^tivibro-file:([a-f0-9]{16})$/;

function dir() { return Storage.sub('playlists'); }
// The file behind a "tivibro-file:<id>" address, or '' for anything else.
function fileOf(ref) { var m = REF.exec(String(ref || '')); return m ? path.join(dir(), m[1] + '.m3u') : ''; }
function isRef(ref) { return REF.test(String(ref || '')); }
// How many channels and titles it lists (its #EXTINF lines), for the answer.
function count(text) { var n = 0, i = -1; while ((i = text.indexOf('#EXTINF', i + 1)) >= 0) n++; return n; }

/* Keeps a playlist file's text.  Refused: empty, over 40 MB, or not an M3U playlist (no #EXTM3U or #EXTINF line). */
function save(text, cb) {
  text = String(text || '');
  if (!text.trim()) return cb(new Error('That file is empty.'));
  if (Buffer.byteLength(text, 'utf8') > MAX) return cb(new Error('That file is too big for a playlist (40 MB at most).'));
  if (text.indexOf('#EXTM3U') < 0 && text.indexOf('#EXTINF') < 0) return cb(new Error('That isn\'t an M3U playlist: it has no #EXTM3U or #EXTINF line.'));
  var id = crypto.randomBytes(8).toString('hex'), f = path.join(dir(), id + '.m3u');
  fs.writeFile(f, text, 'utf8', function (e) {
    if (e) return cb(new Error('The TV couldn\'t keep the file: ' + e.message));
    cb(null, { ref: 'tivibro-file:' + id, channels: count(text) });
  });
}
function read(ref, cb) {
  var f = fileOf(ref);
  if (!f) return cb(new Error('not a playlist file'));
  fs.readFile(f, 'utf8', function (e, t) { cb(e ? new Error('The playlist file is no longer on this TV.  Add it again.') : null, t, t ? Buffer.byteLength(t) : 0); });
}
// The playlist was removed: its file goes too.
function remove(ref) { var f = fileOf(ref); if (f) fs.unlink(f, function () {}); }

module.exports = { save: save, read: read, remove: remove, isRef: isRef, MAX: MAX };
