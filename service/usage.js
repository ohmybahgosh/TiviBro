/* What TiviBro keeps on the TV's storage, and clearing what it no longer needs (Settings > System > Storage).
   Issue from rogerinho131 (Dec 1): a playlist with a big movie catalogue took space that never came back after the
   playlist was deleted.  Deleting one now drops its lists and guides (app/js/store.js removePlaylist); this finds
   what older versions left, and lets the viewer clear the kept pictures and guides, which come back by themselves.

   Routes (with TiviBro's secret, proxy.js):
     GET  /storage/usage?keep=<playlist ids, comma>   { where, freeMB, areas: [{ id, mb }], leftovers: { mb, n } }
     POST /storage/clear?what=leftovers|kept&keep=...  clears, then answers as /storage/usage
   keep: the playlists TiviBro has now.  Anything else's lists and guides are leftovers, as is a converter spool
   left by a helper that stopped mid-conversion (one running now is never touched).
   "kept": the pictures kept for Plex and every guide (read again at the next load).
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs'), path = require('path'), URL_ = require('url');

// The areas, by their folder under the storage base, in the order Settings lists them.
var AREAS = ['guide', 'kv', 'vod', 'media-v3', 'plexpics', 'convert', 'saver', 'bin'];
// Lists kept per playlist in the kv store: "<prefix>~<playlist id>[~more].json" (kv.js fileOf: ":" is "~").
var PER_PLAYLIST = ['playlist', 'vodbrowse', 'snaps', 'drafts', 'draft'];

function storage() { return require('./storage'); }
function base() { try { var S = storage(); return S.memory() ? '' : S.base(); } catch (e) { return ''; } }
// Bytes under p (files, and folders down to a few levels), never following links.
function size(p, depth) {
  var st; try { st = fs.lstatSync(p); } catch (e) { return 0; }
  if (st.isSymbolicLink()) return 0;
  if (!st.isDirectory()) return st.size;
  if ((depth || 0) > 4) return 0;
  var n = 0; try { fs.readdirSync(p).forEach(function (f) { n += size(path.join(p, f), (depth || 0) + 1); }); } catch (e) {}
  return n;
}
function mb(bytes) { return Math.round(bytes / 1048576 * 10) / 10; }
function rmrf(p) {
  var st; try { st = fs.lstatSync(p); } catch (e) { return; }
  if (st.isDirectory() && !st.isSymbolicLink()) { try { fs.readdirSync(p).forEach(function (f) { rmrf(path.join(p, f)); }); } catch (e) {} try { fs.rmdirSync(p); } catch (e) {} }
  else try { fs.unlinkSync(p); } catch (e) {}
}
function list(d) { try { return fs.readdirSync(d); } catch (e) { return []; } }
function idOk(s) { return String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }

/* What belongs to playlists that are gone, and a spool nobody reads.  keep: the ids TiviBro has (cleaned the way the
   folders' names are).  With no ids at all nothing counts as gone: a TiviBro that hasn't said can't lose its lists. */
function leftovers(keep) {
  var B = base(), out = [];
  if (!B || !keep.length) return out;
  var has = {}; keep.forEach(function (k) { has[idOk(k)] = 1; });
  // Guides: "<id>-main" and "<id>-pub" (guide.js keyOf).
  // A ".tmp" folder is a load under way; with none running, one an earlier helper never finished.
  var G = null; try { G = require('./guide'); } catch (e) {}
  var loading = !G || (G.running ? G.running() : true);
  list(path.join(B, 'guide')).forEach(function (n) {
    var m = /^(.+)-(main|pub)(\.tmp)?$/.exec(n);
    if (m && (m[3] ? !loading : !has[m[1]])) out.push(path.join(B, 'guide', n));
  });
  // The kv store's lists for a playlist.
  list(path.join(B, 'kv')).forEach(function (n) {
    var m = /^([a-z]+)~([A-Za-z0-9_-]+)(?:~[^.]*)?\.json$/.exec(n);
    if (m && PER_PLAYLIST.indexOf(m[1]) >= 0 && !has[idOk(m[2])]) out.push(path.join(B, 'kv', n));
  });
  // The helper's movie and show lists: "<id>-movie.json" (vod.js fileOf).
  list(path.join(B, 'vod')).forEach(function (n) { var m = /^(.+)-(movie|series|m3u)\.json$/.exec(n); if (m && !has[m[1]]) out.push(path.join(B, 'vod', n)); });
  // A converter spool with no conversion running: a helper that stopped mid-way left it.
  var C = null; try { C = require('./convert'); } catch (e) {}
  if (!(C && C.session && !C.session.stopped)) list(path.join(B, 'convert')).forEach(function (n) { if (/^s[0-9a-f]+-\d+\.part$/.test(n)) out.push(path.join(B, 'convert', n)); });
  return out;
}
// Where it is, how much room is left, each area's size and the leftovers'.
function usage(keep) {
  var B = base(), info = {}; try { info = storage().info() || {}; } catch (e) {}
  if (!B) return { where: info.where || 'none', freeMB: -1, areas: [], leftovers: { mb: 0, n: 0 } };
  var areas = AREAS.map(function (id) { return { id: id, mb: mb(size(path.join(B, id))) }; }).filter(function (a) { return a.mb > 0; });
  var left = leftovers(keep), lb = 0; left.forEach(function (p) { lb += size(p); });
  return { where: info.where || '', freeMB: info.freeMB != null ? info.freeMB : -1, areas: areas, leftovers: { mb: mb(lb), n: left.length } };
}
// Clear: what: 'leftovers', or 'kept' (pictures kept for Plex and every guide).  Answers what was freed, in MB.
function clear(what, keep, log) {
  var B = base(), gone = [];
  if (!B) return 0;
  if (what === 'leftovers') gone = leftovers(keep);
  else if (what === 'kept') {
    list(path.join(B, 'plexpics')).forEach(function (n) { gone.push(path.join(B, 'plexpics', n)); });
    list(path.join(B, 'guide')).forEach(function (n) { if (/-(main|pub)$/.test(n)) gone.push(path.join(B, 'guide', n)); });
  }
  var freed = 0;
  gone.forEach(function (p) { freed += size(p); rmrf(p); });
  if (log) log({ lv: 'info', event: 'storage cleared', what: what, items: gone.length, mb: mb(freed) });
  // A guide taken away under the guide module: it forgets what it knew of it (descriptions index, jobs).
  try { require('./guide').forgetAll(); } catch (e) {}
  return mb(freed);
}

function handle(req, res, ALLOW, log) {
  var u = URL_.parse(req.url, true), keep = String(u.query.keep || '').split(',').map(idOk).filter(Boolean);
  function send(code, obj) { var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }; for (var k in ALLOW) h[k] = ALLOW[k]; res.writeHead(code, h); res.end(JSON.stringify(obj)); }
  if (u.pathname === '/storage/usage' && req.method === 'GET') return send(200, usage(keep));
  if (u.pathname === '/storage/clear' && req.method === 'POST') {
    var what = String(u.query.what || '');
    if (what !== 'leftovers' && what !== 'kept') return send(400, { error: 'what: leftovers or kept' });
    var freed = clear(what, keep, log), r = usage(keep); r.freed = freed;
    return send(200, r);
  }
  send(404, { error: 'unknown storage request' });
}

module.exports = { handle: handle, usage: usage, clear: clear, _leftovers: leftovers };
