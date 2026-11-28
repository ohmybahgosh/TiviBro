/* Which files are videos, in one place for every library (folders, shares, WebDAV, DLNA, Dropbox, Google Drive),
   the subtitle finder and the media stream, with the type each is served as.  Besides MKV, MP4 and friends: the
   files LG's own player opens too, older rips and recordings (MPEG and DVD .vob, Windows Media, Flash, 3GP, Ogg,
   AVCHD .mts).  A DVD's menu and title pieces (VIDEO_TS.VOB, VTS_01_1.VOB) are left out: they are parts of a disc,
   not films. */
'use strict';
var TYPES = {
  mkv: 'video/x-matroska', mk3d: 'video/x-matroska', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime',
  avi: 'video/x-msvideo', divx: 'video/x-msvideo', webm: 'video/webm', ogv: 'video/ogg',
  ts: 'video/mp2t', m2ts: 'video/mp2t', mts: 'video/mp2t', m2t: 'video/mp2t',
  mpg: 'video/mpeg', mpeg: 'video/mpeg', vob: 'video/mpeg',
  wmv: 'video/x-ms-wmv', asf: 'video/x-ms-asf', flv: 'video/x-flv', '3gp': 'video/3gpp'
};
var EXT = /\.([A-Za-z0-9]{2,4})$/, DISC = /^(video_ts|vts_\d\d_\d)\.vob$/i;

// The extension of a video file name, lower case, or '' when it isn't one.
function ext(name) {
  var s = String(name || ''), m = EXT.exec(s), base = s.split(/[\\/]/).pop();
  if (!m || !TYPES[m[1].toLowerCase()] || DISC.test(base)) return '';
  return m[1].toLowerCase();
}
// Whether a file name is a video (a RegExp-like test, so it drops in where a /\.(mkv|...)$/i was).
var VIDEO = { test: function (name) { return !!ext(name); } };

module.exports = { VIDEO: VIDEO, TYPES: TYPES, ext: ext, type: function (e) { return TYPES[String(e || '').toLowerCase()] || ''; } };
