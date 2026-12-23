/* The YouTube apps installed on the TV, for Settings > Movies and shows > Trailers open in (app/js/ytapp.js).
   A web app may not ask webOS for the list of apps (listApps answers "Denied method call"), so the page never saw
   a homebrew YouTube app such as Bolli YouTube, and Automatic only tried LG's (discussion #500).  The helper reads
   the apps' own appinfo.json files instead: homebrew and developer apps, the store's, and the built-in ones.
   Only each app's id and title leave this file.  In developer mode's jail the other apps' folders may not be readable
   (the C2 listed none), so the app also tries the YouTube apps it knows by id (app/js/ytapp.js KNOWN). */
'use strict';

var fs = require('fs'), path = require('path');
var DIRS = ['/media/developer/apps/usr/palm/applications', '/media/cryptofs/apps/usr/palm/applications', '/usr/palm/applications'];
var MAX_INFO = 64 * 1024;                  // an appinfo.json bigger than this isn't read
var FRESH = 5 * 60000;                     // kept 5 minutes: reading every app's file takes about 0.2 s on a TV
var kept = null, keptAt = 0;

// One app's id and title from its appinfo.json, or null when it can't be read or isn't an app.
function info(dir, name) {
  try {
    var file = path.join(dir, name, 'appinfo.json');
    if (fs.statSync(file).size > MAX_INFO) return null;
    var j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!j || typeof j.id !== 'string' || !j.id) return null;
    return { id: j.id.slice(0, 200), title: String(j.title || j.id).slice(0, 200), visible: j.visible !== false };
  } catch (e) { return null; }
}

/* The installed apps whose id or title says YouTube, each once (the first folder wins), hidden ones left out.
   dirs: the folders to look in (tests pass their own). */
function list(dirs) {
  var seen = {}, out = [];
  (dirs || DIRS).forEach(function (dir) {
    var names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return; }
    names.forEach(function (name) {
      var a = info(dir, name);
      if (!a || seen[a.id] || !a.visible || !/youtube/i.test(a.id + ' ' + a.title)) return;
      seen[a.id] = true;
      out.push({ id: a.id, title: a.title });
    });
  });
  return out;
}

// GET /apps/youtube (behind the secret): { apps: [{ id, title }] }.
function handle(res, cors) {
  if (!kept || Date.now() - keptAt > FRESH) { kept = list(); keptAt = Date.now(); }
  res.writeHead(200, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors || {}));
  res.end(JSON.stringify({ apps: kept }));
}

module.exports = { list: list, handle: handle, DIRS: DIRS };
