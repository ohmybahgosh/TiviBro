/* Channel logos kept on the TV (discussion #248).  Many playlists put their logos on one free image host (imgur, for
   example), which answers a TV asking for hundreds of them with "too many requests" (HTTP 429), again at every start:
   logos stayed blank however long the app ran.  Each image the helper relays is kept here once it loads (up to
   300 KB each), and asked for again from here: a logo that loaded once stays, and the host is asked only for logos
   older than three days, or never seen.  When the host says no (429, an error), an older copy still answers.

   Kept where the helper keeps its files (storage.js sub): 30 MB at most on kept storage (a USB drive, the TV's own
   storage), 6 MB in memory; the oldest go first.  Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var FRESH = 3 * 86400e3, ITEM_MAX = 300 * 1024;
var dir = null, max = 0, writes = 0;

// The folder, made on first use; null when the helper has nowhere to keep files.
function folder() {
  if (dir !== null) return dir || null;
  try {
    // Not in the helper's own folder (an update replaces it; and where tests run).
    var st = require('./storage'), inf = st.info();
    if (!inf.kept && !inf.memory) { dir = ''; return null; }
    dir = st.sub('logo-cache');
    max = inf.memory ? 6 * 1024 * 1024 : 30 * 1024 * 1024;
  } catch (e) { dir = ''; }
  return dir || null;
}
function keyOf(url) { return crypto.createHash('sha1').update(String(url)).digest('hex'); }

/* A kept image: cb(null) when there is none, else cb({ type, data, age }) (age in ms).  fresh(): it's young enough to
   answer without asking the host. */
function get(url, cb) {
  var d = folder();
  if (!d) return cb(null);
  var f = path.join(d, keyOf(url));
  fs.readFile(f + '.json', 'utf8', function (e, meta) {
    if (e) return cb(null);
    var m; try { m = JSON.parse(meta); } catch (x) { return cb(null); }
    fs.readFile(f, function (e2, data) {
      if (e2 || !data.length) return cb(null);
      cb({ type: m.type || 'image/png', data: data, age: Math.max(0, Date.now() - (m.at || 0)) });
    });
  });
}
function fresh(item) { return !!item && item.age < FRESH; }

// Keeps an image that loaded (image/* only, not too big), then trims the folder now and then.
function put(url, type, data) {
  var d = folder();
  if (!d || !/^image\//i.test(String(type || '')) || !data || !data.length || data.length > ITEM_MAX) return;
  var f = path.join(d, keyOf(url));
  fs.writeFile(f, data, function (e) {
    if (e) return;
    fs.writeFile(f + '.json', JSON.stringify({ type: type, at: Date.now() }), function () {});
    if (++writes % 40 === 1) trim();
  });
}

// Keeps the folder under its size: the images not stored again for longest go first.
function trim() {
  var d = folder();
  if (!d) return;
  fs.readdir(d, function (e, names) {
    if (e) return;
    var items = [], total = 0;
    names.forEach(function (n) {
      if (/\.json$/.test(n)) return;
      try { var s = fs.statSync(path.join(d, n)); items.push({ n: n, t: s.mtime.getTime(), b: s.size }); total += s.size; } catch (x) {}
    });
    if (total <= max) return;
    items.sort(function (a, b) { return a.t - b.t; });
    for (var i = 0; i < items.length && total > max * 0.8; i++) {
      try { fs.unlinkSync(path.join(d, items[i].n)); fs.unlinkSync(path.join(d, items[i].n + '.json')); } catch (x) {}
      total -= items[i].b;
    }
  });
}

module.exports = { get: get, put: put, fresh: fresh, trim: trim, ITEM_MAX: ITEM_MAX, _reset: function (d, m) { dir = d; max = m; writes = 0; } };
