/* An update the Homebrew Channel can't download itself (discussion #248: on one provider's network its installer
   timed out connecting to GitHub's download server, every try, while the helper reached the same server in 80 ms,
   since every request the helper makes goes through the DNS chosen in TiviBro, dns.js).  The helper downloads the
   IPK instead, checks it against the checksum from the signed manifest, and serves it on this TV for the Homebrew
   Channel to install from (app/js/update.js installs from here when the direct download fails).

     POST /update/fetch?url=<release IPK>&sha=<sha256>   (with TiviBro's secret)  start: { state, percent }
     GET  /update/status                                 (with TiviBro's secret)  { state: none|getting|ready|failed, percent, error }
     GET  /update/file/tivibro-update.ipk                the checked file, for the Homebrew Channel (no secret: it can't send one)

   Only this project's own releases over HTTPS, and only a file whose SHA-256 matched is ever served.  The file is
   kept in TiviBro's storage and deleted the next time a download starts or an hour after it was made.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs'), path = require('path');
var Ffmpeg = require('./ffmpeg'), Storage = require('./storage');

var NAME = 'tivibro-update.ipk', MAX = 64 * 1024 * 1024, KEEP_MS = 3600e3;
var RELEASES = 'https://github.com/ohmybahgosh/TiviBro/releases/download/';
var st = { state: 'none', percent: 0, error: '', at: 0 }, cfg = { dir: null, releases: RELEASES };

function dir() { return cfg.dir || Storage.sub('update'); }
function file() { return path.join(dir(), NAME); }
function drop() { try { fs.unlinkSync(file()); } catch (e) {} try { fs.unlinkSync(file() + '.part'); } catch (e) {} }

// Starts the download of [url] (a release IPK of this project), checked against [sha]; status() follows it.
function fetch(url, sha, log) {
  if (st.state === 'getting') return;
  if (String(url).indexOf(cfg.releases) !== 0 || !/^[0-9a-f]{64}$/.test(String(sha))) { st = { state: 'failed', percent: 0, error: 'not one of TiviBro\'s releases', at: Date.now() }; return; }
  drop();
  st = { state: 'getting', percent: 0, error: '', at: Date.now() };
  var part = file() + '.part';
  Ffmpeg.download(url, part, MAX, function (got, total) { if (total) st.percent = Math.floor(got * 100 / total); }, function (e) {
    if (e) return end(e);
    Ffmpeg.sha256(part, function (e2, h) {
      if (e2 || h !== sha) return end(e2 || new Error('the download didn\'t match its checksum'));
      try { fs.renameSync(part, file()); } catch (e3) { return end(e3); }
      end(null);
    });
  });
  function end(e) {
    if (e) drop();
    st = { state: e ? 'failed' : 'ready', percent: e ? 0 : 100, error: e ? e.message : '', at: Date.now() };
    if (log) log({ lv: e ? 'warn' : 'info', event: e ? 'update download through the helper failed' : 'update downloaded through the helper', e: e ? e.message : undefined });
  }
}

// Where the download stands; a file older than an hour is let go.
function status() {
  if (st.state === 'ready' && Date.now() - st.at > KEEP_MS) { drop(); st = { state: 'none', percent: 0, error: '', at: 0 }; }
  return { state: st.state, percent: st.percent, error: st.error };
}

// The checked file for the Homebrew Channel's installer, only while it is ready.
function serve(req, res, ALLOW) {
  var f = file();
  fs.stat(f, function (e, s) {
    if (e || !s.isFile() || status().state !== 'ready') { res.writeHead(404, ALLOW); return res.end(); }
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-store' }, ALLOW));
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).on('error', function () { res.end(); }).pipe(res);
  });
}

/* The routes (proxy.js): the file without the secret, fetch and status behind it. */
function handle(req, res, ALLOW, log) {
  var u = req.url.split('?')[0];
  if (u === '/update/file/' + NAME) return serve(req, res, ALLOW);
  var reply = function (code, o) { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, ALLOW)); res.end(JSON.stringify(o)); };
  var q = {}; (req.url.split('?')[1] || '').split('&').forEach(function (p) { var i = p.indexOf('='); if (i > 0) { try { q[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); } catch (e) {} } });
  if (u === '/update/fetch' && req.method === 'POST') { fetch(q.url, q.sha, log); return reply(200, status()); }
  if (u === '/update/status') return reply(200, status());
  reply(404, { error: 'not found' });
}

module.exports = { handle: handle, fetch: fetch, status: status, NAME: NAME, _config: function (o) { for (var k in o) cfg[k] = o[k]; } };
