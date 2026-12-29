/* Recording live channels to a USB drive (the recording plan, discussion #94).
   The helper does it, not the app: it reads the channel through its own relay (the same address the player uses,
   so the playlist's User-Agent, headers and a Stalker portal's links all apply) and writes what arrives straight
   to a file, without decoding.  A few MB of memory and almost no CPU, and it carries on with TiviBro closed or in
   another app, as long as the TV is on and the helper runs (webOS wakes it every 5 minutes).

   - MPEG-TS: the bytes as they come, into "<title> <date>.ts".  A dropped connection is asked for again and the
     recording carries on in the same file.  A file stops at 3.9 GB and the next part starts (FAT32 drives).
   - HLS: its playlist is followed (the best quality of a master playlist), and each new piece is added to the
     file in order: .ts pieces as one .ts, fMP4 pieces after their init segment as one .mp4.  Encrypted
     playlists are refused (not yet).
   Drives: what webOS mounted under /tmp/usb/<disk>/<partition> (gid 5000, group-writable).  The helper runs in
   webOS's developer-mode jail, and that jail leaves USB drives out (its "mountusbdir" line is commented out in
   /etc/jail_native_devmode.conf; entering the jail's mount namespace from outside fails too), so the helper sees no
   drive.  On a rooted TV the recording agent does the work instead: this same file run as root outside the jail
   (record-agent.js), started through the Homebrew Channel's root exec, on 127.0.0.1:47820.  The helper hands it
   every /record/ request.  Without root, recording to USB isn't possible from a developer-mode app.  TV storage is
   never used: about 1 GB free, 15 to 30 minutes of HD, and it is webOS's too.
   The list of recordings (scheduled, recording, done, failed) is kept in the helper's storage (storage.js).

   Routes (on the relay, with TiviBro's secret like /kv/):
     GET  /record/drives                      -> { drives: [{ dir, name, freeMB }] }
     GET  /record/agent-cmd                   -> { cmd }: the page starts the agent with it when webOS refuses the helper
     GET  /record/list                        -> { recs: [...], drive, drives (when more than one), pick }
     POST /record/drive    { name }   the USB partition to use ('' for the first)
     POST /record/start    { url, title, channel, end, drive? }        -> { id }   (now, until end)
     POST /record/schedule { url, title, channel, start, end, drive? } -> { id }
     POST /record/download { url, kind, title, year, ep, ext, from, meta } -> { id }   (a provider's movie or episode, below)
     GET  /record/format                      -> { drives: [{ name, disk, sizeMB, fs, label }], job }   (formatting, below)
     POST /record/format   { name, fs, label } -> the job (erases the drive: one partition, exfat | ntfs | vfat)
     POST /record/stop     { id }    (a scheduled one is cancelled; a download too, its file deleted)
     POST /record/retry    { id, dest } (a download that failed or was cancelled, from the start: it waits its turn)
     POST /record/delete   { id }    (its files too)
     POST /record/convert  { id }    (to one .mp4, or .mkv, with the details inside; progress in its conv)
     GET  /record/file/<id>[?part=n]  the recording, with Range, for the player
     /record/ts/...                           live pause (timeshift.js)
   Plain ES5 and callbacks for Node 0.12 (webOS 4). */
'use strict';
var Dav = require('./recdav'), Rsmb = require('./recsmb'), Fmt = require('./fmttools');
var http = require('http'), cp = require('child_process'), fs = require('fs'), path = require('path'), URL_ = require('url'), TS = require('./timeshift'), Feed = require('./feed');

var ROOTS = process.env.TIVIBRO_USB_DIR ? [process.env.TIVIBRO_USB_DIR] : ['/tmp/usb'];
var AGENT = process.env.TIVIBRO_REC_AGENT === '1', AGENT_PORT = +(process.env.TIVIBRO_REC_AGENT_PORT || 47820);
var agentNoUntil = 0, lcall = null, agentSaid = '', agentStarting = null, agentCtl = '';
function setCall(f) { lcall = f; }
/* The agent's secret: kept in the helper's storage, so an agent still running from an earlier helper is the same. */
function agentKey() {
  if (agentCtl) return agentCtl;
  var f = ''; try { f = path.join(require('./storage').sub('rec'), 'agent.key'); agentCtl = fs.readFileSync(f, 'utf8').trim(); } catch (e) {}
  if (!/^[0-9a-f]{32}$/.test(agentCtl)) { agentCtl = require('crypto').randomBytes(16).toString('hex'); try { fs.writeFileSync(f, agentCtl); } catch (e) {} }
  return agentCtl;
}
var FOLDER = 'TiviBro Recordings', PART_MAX = +(process.env.TIVIBRO_REC_PART_MAX || 3900 * 1024 * 1024);
var TICK_MS = +(process.env.TIVIBRO_REC_TICK_MS || 15000), BODY_MAX = 64 * 1024;
// On a WebDAV share a part is one upload: a new one every 10 minutes, so a dropped connection loses little.
var DAV_PART_MS = +(process.env.TIVIBRO_REC_DAV_PART_MS || 600000);
// How far behind the writing a growing part on a Windows share is offered to the player (see serveFile).
var SMB_BEHIND = +(process.env.TIVIBRO_REC_SMB_BEHIND || 2 * 1024 * 1024);

var state = null, run = {}, logf = function () {}, timer = null, listFile = '';

function send(res, ALLOW, code, obj) {
  var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(code, h); res.end(JSON.stringify(obj));
}
function note(lv, event, more) { var o = { lv: lv, event: event }; for (var k in more || {}) o[k] = more[k]; logf(o); }

/* ---------- the list ---------- */
function load() {
  if (state) return state;
  state = { recs: [] };
  if (process.env.TIVIBRO_REC_LIST) listFile = process.env.TIVIBRO_REC_LIST;          // the agent: never the helper's storage (root would lock the helper out of it)
  else { try { listFile = path.join(require('./storage').sub('rec'), 'recordings.json'); } catch (e) { listFile = ''; } }
  try { var j = JSON.parse(fs.readFileSync(listFile, 'utf8')); if (j && Array.isArray(j.recs)) state = j; } catch (e) {}
  // Recording when the helper stopped (webOS closed it, the TV turned off): carries on if its time isn't over.
  state.recs.forEach(function (r) {
    if (r.status === 'recording') r.status = r.end > Date.now() ? 'scheduled' : 'done';
    r.uploading = false; r.tidying = false;
    // Converting when it stopped: the half-made file goes, the recording is as it was.
    if (r.conv && r.conv.running) { try { if (r.conv.tmp) fs.unlinkSync(r.conv.tmp); } catch (e) {} r.conv = { error: 'stopped before it finished (the TV turned off?)', at: Date.now() }; }
  });
  return state;
}
var saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    if (!listFile) return;
    // 0600: a share's login is in it.
    fs.writeFile(listFile + '.tmp', JSON.stringify(state), { mode: 384 }, function (e) { if (!e) { try { fs.chmodSync(listFile + '.tmp', 384); } catch (x) {} fs.rename(listFile + '.tmp', listFile, function () {}); } });
    needed();
  }, 300);
}
/* The agent says until when it's needed (the end of the last recording scheduled or running), in a small file the
   helper can read (TIVIBRO_REC_NEEDED, in the helper's storage): the helper starts it again if it stopped (a crash,
   webOS ending it) while a recording is still due.  Readable by everyone, so root's file doesn't lock the helper out. */
function needed() {
  var f = process.env.TIVIBRO_REC_NEEDED; if (!AGENT || !f) return;
  var until = 0; (state && state.recs || []).forEach(function (r) { if ((r.status === 'scheduled' || r.status === 'recording') && r.end > until) until = r.end; });
  try { fs.writeFileSync(f, JSON.stringify({ until: until, at: Date.now() })); fs.chmodSync(f, 420); } catch (e) {}
}
// The end of the last recording scheduled or running (0 when none): an Android box starts its helper at power-on
// while one is still due (service/android.js boot.json, android/tv BootReceiver).
function dueUntil() {
  var until = 0; (load().recs || []).forEach(function (r) { if ((r.status === 'scheduled' || r.status === 'recording') && r.end > until) until = r.end; });
  return until;
}
/* For an Android box's wake-ups (service/android.js boot.json, android/tv RecWake): when the next scheduled
   recording starts (0 when none) and whether one is recording now. */
function dueNext() {
  var now = Date.now(), next = 0, recording = false;
  (load().recs || []).forEach(function (r) {
    if (r.status === 'recording') recording = true;
    if (r.status === 'scheduled' && r.end > now && (!next || r.start < next)) next = r.start;
  });
  return { next: next, recording: recording };
}
// A path for the root shell line that starts the agent, in single quotes (a space or $ in it stays text).
function shq(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
function neededFile() { try { return path.join(require('./storage').sub('rec'), 'needed.json'); } catch (e) { return ''; } }
// In the helper: once a minute, the agent is started again when a recording still needs it and it isn't answering.
var watchT = null;
function watchAgent() {
  if (AGENT || !lcall || watchT) return;
  watchT = setInterval(function () {
    var n = null; try { n = JSON.parse(fs.readFileSync(neededFile(), 'utf8')); } catch (e) { return; }
    if (!n || !(n.until > Date.now())) return;
    agentUp(function (up) { if (!up) { note('warn', 'recording agent not answering with a recording due: starting it again'); ensureAgent(function () {}); } });
  }, +(process.env.TIVIBRO_REC_WATCH_MS || 60000));
  if (watchT.unref) watchT.unref();
}
/* ---------- the network share: WebDAV (recdav.js) or Windows / Samba (recsmb.js) ---------- */
// A part on the share is "dav:<path under the share's address>" (either kind); a USB part is a file path.
function isDavPath(f) { return String(f || '').indexOf('dav:') === 0; }
function isDav(r) { return !!(r && r.parts && r.parts.length ? isDavPath(r.parts[0]) : r && r.davAddr); }
function relOf(f) { return String(f).slice(4); }
function target() { var t = load().target; return t && (t.type === 'webdav' || t.type === 'smb') && t.address ? t : null; }
// The module that talks to a share: recsmb.js for smb://, recdav.js for WebDAV.  Both take the same calls.
function Net(t) { return t && (t.type === 'smb' || /^smb:/.test(String(t.address || ''))) ? Rsmb : Dav; }
// The share a recording is on: today's login when it's the same address, else the address alone.
function davFor(r) { var t = target(); return t && t.address === r.davAddr ? t : { type: /^smb:/.test(String(r.davAddr || '')) ? 'smb' : 'webdav', address: r.davAddr }; }
/* The share's free room, for the Recordings screen and Settings: asked in the background (a Windows share answers;
   WebDAV has no simple way, so -1), at most every 2 minutes, and given with the next list. */
var room = { address: '', freeMB: -1, at: 0 };
function shareRoom(t) {
  if (!t || !Net(t).free || (room.address === t.address && Date.now() - room.at < 120000)) return;
  room.at = Date.now();
  Net(t).free(t, function (mb) { room = { address: t.address, freeMB: mb, at: Date.now() }; });
}
// Live pause on the share as well (on unless turned off with the target: { pause: false }).
function pauseToShare() { var t = target(); return !!t && t.pause !== false; }
function byId(id) { var hit = null; load().recs.forEach(function (r) { if (r.id === id) hit = r; }); return hit; }
/* How long it is to watch: the time it was recording, less the time a dropped connection took to come back. */
function lengthOf(r) {
  if (!r.startedAt) return 0;
  var to = r.status === 'recording' ? Date.now() : (r.endedAt || Math.min(r.end, Date.now()));
  var down = (r.down || 0) + (r.status === 'recording' && run[r.id] && run[r.id].downSince ? Date.now() - run[r.id].downSince : 0);
  return Math.max(0, Math.round((to - r.startedAt - down) / 1000));
}
function pub(r) {
  return { id: r.id, title: r.title, channel: r.channel, start: r.start, end: r.end, status: r.status, bytes: r.bytes || 0, parts: (r.parts || []).length,
    kind: r.kind || '', error: r.error || '', drive: r.driveName || '', startedAt: r.startedAt || 0, gaps: r.gaps || 0, dur: lengthOf(r), endedAt: r.endedAt || 0, logo: r.logo || '', key: r.key || '', desc: r.desc || '', ep: r.ep || '', year: r.year || '', meta: r.meta || null,
    rule: r.rule || '', epk: r.epk || '', dl: r.dl ? r.dlKind || 'movie' : '', total: r.total || 0, rate: r.dl && r.status === 'recording' && run[r.id] ? r.rate || 0 : 0, waiting: !!(r.dl && r.status === 'recording' && !run[r.id]),
    where: isDav(r) ? 'share' : r.parts && r.parts.length ? 'usb' : '', net: isDav(r) && /^smb:/.test(String(r.davAddr || '')) ? 'smb' : '', conv: r.conv ? { running: !!r.conv.running, pct: r.conv.pct || 0, done: r.conv.done || '', error: r.conv.error || '' } : null, folder: r.parts && r.parts[0] ? path.dirname(r.parts[0]).split(FOLDER).pop().replace(/^\//, '') : '' };
}
/* The drive's room (df, in the background: storage.js dfOf): free and total MB, -1 until df has answered.  Never
   waited for: a df that hung froze the whole helper (issue #296). */
function space(dir) {
  var x = require('./storage').dfOf(dir);
  return { dir: dir, freeMB: x.freeMB, totalMB: x.totalMB };
}
var LOW_MB = 500;
/* No USB drive: live pause can still use a little of the TV's own storage (a 10-minute pause at most, and only
   while it has room to spare: webOS needs it, and the always-on rewind buffer never goes there, to spare the flash).
   The helper's own folder (or the agent's, as root), with 700 MB free at least (a C2 has about 1 GB); 400 MB is always left. */
var TV_ROOM_MB = +(process.env.TIVIBRO_TS_TV_ROOM_MB || 700);
function tvRoom() {
  var d = '';
  try { d = AGENT ? path.join('/media/developer/.tivibro-rec', 'pause') : require('./storage').sub('pause'); if (AGENT) { try { fs.mkdirSync(d); } catch (e) {} } } catch (e) { return ''; }
  var sp = space(d);
  return sp.freeMB < 0 || sp.freeMB >= TV_ROOM_MB ? d : '';
}
// A drive's write error, said the way a person would.
function driveError(e) {
  if (e && e.code === 'ENOSPC') return 'the USB drive is full';
  if (e && /^(ENOENT|EIO|EROFS|ENODEV|ENXIO)$/.test(e.code)) return 'the USB drive was unplugged or stopped working';
  return 'the drive refused it: ' + (e && e.message || e);
}

/* ---------- drives ---------- */
var seen = [];      // what drives() looked at and why it was left out, for /record/drives and the log
// media: a box's shared Movies folder, where Android lets an app write only video files (a test file named as one).
function writable(d, media) { try { var t = path.join(d, media ? '.tivibro-w.ts' : '.tivibro-w'); fs.writeFileSync(t, '1'); fs.unlinkSync(t); return true; } catch (e) { seen.push(d + ': ' + e.code); return false; } }
// The USB partitions webOS mounted that TiviBro can write to: [{ dir, name, freeMB }], the one picked first.
function drives() {
  var out = [];
  seen = [];
  /* An Android box (service/android.js): the app names the places it may write, its own folder on the box's storage
     and on each USB drive or SD card, and the shared Movies folder where Android lets it (TIVIBRO_DRIVES,
     [{ dir, name, media }]), as webOS's mounts are named below.  media: video files only (no live pause there). */
  var given = null; try { if (process.env.TIVIBRO_DRIVES) given = JSON.parse(process.env.TIVIBRO_DRIVES); } catch (e) { given = null; }
  if (given) given.forEach(function (g) {
    if (!g || !g.dir || out.some(function (o) { return o.name === g.name; })) return;
    try { fs.mkdirSync(g.dir, { recursive: true }); } catch (e) {}
    if (writable(g.dir, g.media)) out.push({ dir: g.dir, name: String(g.name || g.dir), freeMB: require('./storage')._freeMB(g.dir), media: !!g.media });
  });
  if (!given) ROOTS.forEach(function (USB) {
    var disks = []; try { disks = fs.readdirSync(USB); } catch (e) { return; }
    disks.forEach(function (d) {
      var parts = []; try { parts = fs.readdirSync(path.join(USB, d)); } catch (e) {}
      parts.forEach(function (p) {
        var dir = path.join(USB, d, p);
        try { if (!fs.statSync(dir).isDirectory()) return; } catch (e) { return; }
        if (out.some(function (o) { return o.name === p; })) return;      // the same drive seen twice (/tmp/usb and /tmp/tvusb)
        if (writable(dir)) out.push({ dir: dir, name: p, freeMB: require('./storage')._freeMB(dir), model: modelOf(dir) });
      });
    });
  });
  /* The partition chosen in Settings > Recording > USB drive (discussion #199: a drive with a small first
     partition) first, so recordings and live pause go there; the rest as webOS mounted them. */
  var pick = load().drive || '';
  if (pick) out.sort(function (a, b) { return (a.name === pick ? 0 : 1) - (b.name === pick ? 0 : 1); });
  return out;
}
function folderOn(drive) {
  var dir = path.join(drive, FOLDER);
  try { fs.mkdirSync(dir); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  return dir;
}
// A file name from the title and the time: "Hockey Night 2026-11-18 19.30.ts" (no characters FAT/exFAT refuse).
function nameFor(r, ext, n) {
  var d = new Date(r.startedAt || Date.now()), p = function (x) { return (x < 10 ? '0' : '') + x; };
  var t = String(r.title || r.channel || 'Recording').replace(/[\\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Recording';
  return t + ' ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + (n > 1 ? ' part ' + n : '') + '.' + ext;
}

/* ---------- fetching through the relay ---------- */
/* A request through the relay, following redirects.  What it returns stops whichever request is current: most
   providers answer a channel with a redirect to a signed link, and stopping only the first request left the
   redirected one streaming with nobody reading it (a pause given up kept an account connection busy for
   minutes, until the relay gave up reconnecting it, and pushed accounts over their connection limit). */
// more: extra request headers (a download's Range), kept through redirects.
function get(u, cb, h, more) {
  h = h || { req: null, dead: false, abort: function () { this.dead = true; try { if (this.req) this.req.abort(); } catch (e) {} } };
  if (h.dead) return h;
  var o = URL_.parse(u), hd = { 'User-Agent': 'TiviBro recorder', 'Connection': 'close' };
  for (var k in more || {}) hd[k] = more[k];
  var req = h.req = http.get({ hostname: o.hostname, port: o.port, path: o.path, headers: hd }, function (res) {
    if (h.dead) { res.resume(); req.abort(); return; }
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return get(URL_.resolve(u, res.headers.location), cb, h, more); }
    cb(null, res, u);
  });
  req.on('error', function (e) { if (!h.dead) cb(e); });
  req.setTimeout(20000, function () { req.abort(); });
  return h;
}
function getText(u, cb) {
  get(u, function (e, res, at) {
    if (e) return cb(e);
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode)); }
    var chunks = [], n = 0;
    res.on('data', function (c) { n += c.length; if (n < 4 * 1024 * 1024) chunks.push(c); });
    res.on('end', function () { cb(null, Buffer.concat(chunks).toString('utf8'), at); });
    res.on('error', cb);
  });
}
// A playlist by its type, or by its name when the type says nothing useful (a .m3u8 that answers video/mp2t is a stream).
function isPlaylist(res, u) { var ct = res.headers['content-type'] || ''; return /mpegurl/i.test(ct) || (/\.m3u8(\?|$)/i.test(u) && !/^video\/|octet-stream/i.test(ct)); }

Feed.setup({ get: get, getText: getText, fetchAll: function (u, cb) { fetchAll(u, cb); }, isPlaylist: isPlaylist, log: function (o) { logf(o); } });

/* ---------- writing ---------- */
function openPart(r, R) {
  if (R.dav) return openDavPart(r, R);
  if (R.out) { try { R.out.end(); } catch (e) {} }
  var n = (r.parts || []).length + 1, file = path.join(R.dir, nameFor(r, r.kind === 'mp4' ? 'mp4' : 'ts', n));
  r.parts = (r.parts || []).concat([file]);
  R.out = fs.createWriteStream(file, { flags: 'a' }); R.partBytes = 0;
  R.out.on('error', function (e) { fail(r, driveError(e)); });
  if (R.init) { R.out.write(R.init); R.partBytes += R.init.length; }
  save();
}
function openDavPart(r, R) {
  if (R.out) { var old = R.out; old.end(function (e) { if (e) note('warn', 'recording: a part on the share didn\'t finish', { title: r.title, e: e.message }); }); }
  var n = (r.parts || []).length + 1, rel = FOLDER + '/' + nameFor(r, r.kind === 'mp4' ? 'mp4' : 'ts', n), at = r.parts.length;
  r.parts = (r.parts || []).concat(['dav:' + rel]); r.psize = (r.psize || []).concat([0]);
  var w = Net(R.dav).upload(R.dav, rel, function (e) {
    // The connection to the share dropped: a gap, and the next data starts a new part.
    if (R.out === w) R.out = null;
    if (R.stopped) return;
    r.gaps = (r.gaps || 0) + 1;
    note('warn', 'recording: the share stopped taking it, a new part', { title: r.title, e: e.message, part: at + 1 });
    // What the share kept of it (what was on its way when it dropped is lost): the size the player is told.
    setTimeout(function () { Net(R.dav).size(R.dav, rel, function (n) { if (n >= 0 && r.psize && n < r.psize[at]) { r.bytes -= r.psize[at] - n; r.psize[at] = n; save(); } }); }, 2000);
  });
  R.out = w; R.partBytes = 0; R.partAt = Date.now();
  if (R.init) { w.write(R.init); R.partBytes += R.init.length; r.psize[at] += R.init.length; }
  save();
}
function write(r, R, buf) {
  if (R.dav) {
    if (R.stopped) return true;
    if (!R.out || (Date.now() - R.partAt > DAV_PART_MS && R.partBytes > 0)) openPart(r, R);
    R.partBytes += buf.length; r.bytes = (r.bytes || 0) + buf.length; r.psize[r.psize.length - 1] += buf.length;
    return R.out.write(buf);
  }
  if (!R.out || R.stopped) return true;
  if (R.partBytes + buf.length > PART_MAX && R.partBytes > 0) openPart(r, R);
  R.partBytes += buf.length; r.bytes = (r.bytes || 0) + buf.length; R.fails = 0;
  return R.out.write(buf);
}

/* ---------- a recording ---------- */
/* What arrives on the channel's feed (feed.js: one connection to the provider per channel, shared with live pause
   of the same channel), written as it comes. */
function begin(r) {
  if (run[r.id]) return;
  var drive = r.drive, all = drives(), tg = target();
  if (!drive || !all.some(function (d) { return d.dir === drive; })) drive = all.length ? all[0].dir : '';
  // To the share: when it's asked for (Settings > Recording > Record to), or when there's no USB drive.
  if (tg && (r.dest === 'share' || !drive) && !(r.parts || []).length || r.davAddr && tg && tg.address === r.davAddr) return beginDav(r, tg);
  if (!drive) return fail(r, 'no USB drive TiviBro can write to');
  var sp = space(drive);
  if (sp.freeMB >= 0 && sp.freeMB < LOW_MB) return fail(r, 'the USB drive is full');
  var fdir; try { fdir = folderOn(drive); } catch (e) { return fail(r, driveError(e)); }
  var R = run[r.id] = { dir: fdir, out: null, stopped: false, init: null };
  r.driveName = path.basename(drive); r.status = 'recording'; r.startedAt = r.startedAt || Date.now();
  note('info', 'recording started', { title: r.title, drive: r.driveName });
  R.feed = Feed.open(r.key || r.url, r.url, r.alt, feedOf(r, R));
  if (R.feed.shared) note('info', 'recording: sharing the channel\'s connection', { title: r.title });
  R.endT = setTimeout(function () { if (run[r.id] === R) finish(r); }, Math.max(0, r.end - Date.now()));
  save();
}
function feedOf(r, R) {
  return {
    kind: function (k) { if (!r.bytes) r.kind = k; },
    init: function (b) { R.init = b; },
    data: function (c) { if (R.stopped) return; if (!R.out) openPart(r, R); write(r, R, c); },
    piece: function (pc) { if (R.stopped) return; if (!pc.buf) { r.gaps = (r.gaps || 0) + 1; return; } if (!R.out) openPart(r, R); write(r, R, pc.buf); },
    down: function (why) {
      r.gaps = (r.gaps || 0) + 1;
      if (!R.downSince) R.downSince = Date.now();
      if (r.gaps === 1 || r.gaps % 10 === 0) note('warn', 'recording reconnecting', { title: r.title, e: why, gaps: r.gaps });
    },
    up: function () { back(r, R); },
    fatal: function (why) { fail(r, why); },
    ended: function () { finish(r); }
  };
}
function beginDav(r, tg) {
  var R = run[r.id] = { dav: tg, dir: FOLDER, out: null, stopped: false, init: null };
  r.davAddr = tg.address; r.driveName = tg.name || 'network share'; r.status = 'recording'; r.startedAt = r.startedAt || Date.now();
  note('info', 'recording started', { title: r.title, to: 'share' });
  Net(tg).mkdirs(tg, FOLDER, function (e) {
    if (e) note('warn', 'recording: the share\'s folder', { e: e.message });
    if (R.stopped) return;
    R.feed = Feed.open(r.key || r.url, r.url, r.alt, feedOf(r, R));
    R.endT = setTimeout(function () { if (run[r.id] === R) finish(r); }, Math.max(0, r.end - Date.now()));
  });
  save();
}
// Connected again: the time it was down doesn't count in its length.
function back(r, R) { if (R.downSince) { r.down = (r.down || 0) + (Date.now() - R.downSince); R.downSince = 0; } }

function fetchAll(u, cb) {
  get(u, function (e, res) {
    if (e) return cb(e);
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode)); }
    var chunks = [];
    res.on('data', function (c) { chunks.push(c); });
    res.on('end', function () { cb(null, Buffer.concat(chunks)); });
    res.on('error', cb);
  });
}
function halt(r) {
  var R = run[r.id]; if (!R) return;
  R.stopped = true; clearTimeout(R.endT);
  try { if (R.feed) R.feed.close(); } catch (e) {}
  try { if (R.req) R.req.abort(); } catch (e) {}           // a download's request
  clearTimeout(R.again);
  // On the share, the last part's upload finishes first; filing it waits for that (tidy).
  if (R.dav && R.out) { r.uploading = true; try { R.out.end(function () { r.uploading = false; save(); tidy(r); }); } catch (e) { r.uploading = false; } }
  else { try { if (R.out) R.out.end(); } catch (e) {} }
  delete run[r.id];
}
function finish(r) {
  var R0 = run[r.id]; if (R0) back(r, R0);
  r.endedAt = Date.now();
  halt(r);
  r.status = r.bytes > 0 ? 'done' : 'failed';
  if (!r.bytes && !r.error) r.error = 'nothing arrived from the provider';
  note('info', 'recording ' + r.status, { title: r.title, mb: Math.round((r.bytes || 0) / 1048576), gaps: r.gaps || 0 });
  save(); tidy(r); keepOnly(r);
  if (r.dl) setTimeout(dlNext, 0);                 // the next waiting download starts
}
function fail(r, why) {
  if (r.dl) return dlFail(r, why);
  if (!r.endedAt && r.startedAt) r.endedAt = Date.now();
  halt(r);
  r.status = r.bytes > 0 ? 'done' : 'failed'; r.error = why;
  note('warn', 'recording failed', { title: r.title, e: why });
  save(); tidy(r); keepOnly(r);
}
/* ---------- recording rules (app/js/recrules.js) ----------
   Kept here with the recordings, so the phone and the web editor see them and they outlive the app's storage.  The app
   reads the guide and schedules what a rule matches (a series by its title; a time on chosen days); here they're only
   stored, and a rule's "keep the last N" is applied as each of its recordings finishes. */
function cleanRule(q) {
  var r = q && typeof q === 'object' ? q : {}, kind = r.kind === 'time' ? 'time' : r.kind === 'series' ? 'series' : '';
  if (!kind) return null;
  var out = { id: /^[a-z0-9]{1,40}$/i.test(String(r.id || '')) ? String(r.id) : 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kind: kind, title: String(r.title || '').slice(0, 200), key: String(r.key || '').slice(0, 200), channel: String(r.channel || '').slice(0, 200),
    keep: Math.max(0, Math.min(50, +r.keep || 0)), created: +r.created || Date.now() };
  if (kind === 'series') {
    out.any = !!r.any; out.newOnly = !!r.newOnly; if (!out.title) return null;
    // Kept by a Tvheadend server as its autorec (app/js/recrules.js): the playlist and the autorec's uuid.
    if (r.tvh && /^[a-z0-9]{1,40}$/i.test(String(r.tvh.pl || '')) && /^[a-f0-9]{32}$/i.test(String(r.tvh.uuid || ''))) out.tvh = { pl: String(r.tvh.pl), uuid: String(r.tvh.uuid) };
  }
  else {
    out.start = +r.start || 0; out.dur = Math.max(60000, Math.min(12 * 3600e3, +r.dur || 0));
    out.days = (Array.isArray(r.days) ? r.days : []).map(Number).filter(function (d, i, l) { return d >= 0 && d <= 6 && l.indexOf(d) === i; }).sort();
    if (!out.start || !out.key) return null;
  }
  return out;
}
// A rule's recordings past its "keep the last N": the oldest finished ones go (never one being watched or converted).
function keepOnly(r) {
  var rule = r.rule && (load().rules || []).filter(function (x) { return x.id === r.rule; })[0];
  if (!rule || !rule.keep) return;
  var mine = load().recs.filter(function (x) { return x.rule === rule.id && x.status === 'done'; }).sort(function (a, b) { return b.start - a.start; });
  mine.slice(rule.keep).forEach(function (old) {
    if ((watched[old.id] && watched[old.id].n > 0) || (old.conv && old.conv.running)) return;
    note('info', 'recording rule: an older one goes (keep ' + rule.keep + ')', { title: old.title });
    drop(old);
  });
}

/* ---------- for Plex, Jellyfin, Kodi and Infuse (discussion #94) ---------- */
/* A finished recording is moved where a media server finds it, under names it reads, with what TMDB knows beside it:
     TiviBro Recordings/TV/<Show>/<Show> - s01e02.ts          (the guide's episode number)
     TiviBro Recordings/TV/<Show>/<Show> - 2026-11-20 10.00.ts (no number: Plex's date-based episodes)
     TiviBro Recordings/Movies/<Title> (Year)/<Title> (Year).ts (TMDB says it's a movie)
   A recording in parts gets " - pt1", " - pt2" (Plex plays them as one).  Beside it: a .nfo with the title, plot,
   year, genre, rating and channel (Jellyfin, Emby, Kodi, Infuse; Plex with an agent), and the poster as poster.jpg
   in its folder (all of them, Plex too).  Done when it finishes and again when TMDB's details arrive.  So a "TV" and a
   "Movies" library on the drive's folder is all a media server needs. */
function clean(s) { return String(s || '').replace(/[\\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80); }
function metaOf(r) { return r.meta && !r.meta.miss ? r.meta : null; }
function epOf(r) { var m = /S(\d{1,3})\s*E(\d{1,4})/i.exec(r.ep || ''); return m ? { s: +m[1], e: +m[2] } : null; }
// TMDB's answer is a movie unless it says show (its shows carry kind "show"; movies none).
function isMovie(r) { if (r.dlKind) return r.dlKind === 'movie'; var m = metaOf(r); return !!m && !r.ep && !/show|season|episode|tv/i.test(m.kind || ''); }   // a download says what it is
function pad2(x) { return (x < 10 ? '0' : '') + x; }
function libPlace(r) {
  var m = metaOf(r), d = new Date(r.airedAt || r.startedAt || r.start || Date.now());
  var date = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  if (isMovie(r)) {
    m = m || { year: r.year };
    var t = clean(m.title || r.title) || 'Recording', y = /^\d{4}$/.test(String(m.year || '')) ? ' (' + m.year + ')' : '';
    return { dir: ['Movies', t + y], base: t + y, movie: true };
  }
  var show = clean(r.title) || clean(r.channel) || 'Recording', ep = epOf(r);
  return { dir: ['TV', show], show: show, base: show + ' - ' + (ep ? 's' + pad2(ep.s) + 'e' + pad2(ep.e) : date + ' ' + pad2(d.getHours()) + '.' + pad2(d.getMinutes())), ep: ep };
}
function mkdirp(d) { if (fs.existsSync(d)) return; mkdirp(path.dirname(d)); fs.mkdirSync(d); }
// The recordings folder a part sits in: what's above "TiviBro Recordings".
function rootOf(f) { var i = f.lastIndexOf(path.sep + FOLDER + path.sep); return i < 0 ? '' : f.slice(0, i + FOLDER.length + 1); }
// Empty folders a move or delete left (TV/<Show>, Movies/<Title>), never the recordings folder itself.
function prune(dir, root) {
  while (root && dir.length > root.length && dir.indexOf(root) === 0) {
    try { var left = fs.readdirSync(dir).filter(function (n) { return n !== '.DS_Store'; }); if (left.length) return; fs.rmdirSync(dir); } catch (e) { return; }
    dir = path.dirname(dir);
  }
}
function xml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function nfo(r, pl) {
  var m = metaOf(r) || {}, d = new Date(r.startedAt || r.start || Date.now());
  var aired = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()), plot = m.plot || r.desc || '';
  var tag = function (k, v) { return v || v === 0 ? '  <' + k + '>' + xml(v) + '</' + k + '>\n' : ''; };
  var body = pl.movie
    ? tag('title', m.title || r.title) + tag('year', m.year) + tag('plot', plot) + tag('genre', m.genre) + tag('rating', m.rating) + tag('runtime', m.runtime) + tag('studio', r.channel) + tag('dateadded', aired)
    : tag('title', pl.ep ? r.title + ' ' + (r.ep || '') : r.title + ' ' + aired) + tag('showtitle', r.title) + (pl.ep ? tag('season', pl.ep.s) + tag('episode', pl.ep.e) : '') + tag('plot', r.desc || plot) + tag('aired', aired) + tag('genre', m.genre) + tag('studio', r.channel);
  var root = pl.movie ? 'movie' : 'episodedetails';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<!-- ' + (r.dl ? 'Downloaded by TiviBro from ' : 'Recorded by TiviBro from ') + xml(r.channel) + ' -->\n<' + root + '>\n' + body + '</' + root + '>\n';
}
function fetchTo(u, file, cb) {
  var done = false, end = function (e) { if (done) return; done = true; if (e) { try { fs.unlinkSync(file + '.tmp'); } catch (x) {} } cb(e); };
  var req = require('https').get(u, function (res) {
    if (res.statusCode !== 200) { res.resume(); return end(new Error('HTTP ' + res.statusCode)); }
    var out = fs.createWriteStream(file + '.tmp'), n = 0;
    res.on('data', function (c) { n += c.length; if (n > 4 * 1024 * 1024) { req.abort(); out.end(); end(new Error('too big')); } });
    res.pipe(out);
    out.on('finish', function () { if (done) return; fs.rename(file + '.tmp', file, end); });
    out.on('error', end);
  });
  req.on('error', end); req.setTimeout(20000, function () { req.abort(); end(new Error('timeout')); });
}
function sides(r) { return (r.side || []).slice(); }
// Moves the parts (and anything beside them) and writes the details.  Only for a finished one, not while it converts.
function tidy(r) {
  if (r.status !== 'done' || !(r.parts || []).length || (r.conv && r.conv.running) || process.env.TIVIBRO_REC_TIDY === '0') return;
  if (isDav(r)) return tidyDav(r);
  var pl = libPlace(r), m = metaOf(r), key = JSON.stringify([pl.dir, pl.base, m && m.poster, m && m.plot, (r.parts || []).length]);
  if (r.tidied === key) return;
  var root = rootOf(r.parts[0]); if (!root) return;
  var dir = path.join.apply(path, [root].concat(pl.dir)), many = r.parts.length > 1, ext = path.extname(r.parts[0]) || '.ts';
  try { mkdirp(dir); } catch (e) { return note('warn', 'recording: could not make its folder', { title: r.title, e: e.code || e.message }); }
  var olds = r.parts.map(function (f) { return path.dirname(f); }).concat(sides(r).map(function (f) { return path.dirname(f); }));
  // Its files beside it before: gone (written again below).
  sides(r).forEach(function (f) { try { fs.unlinkSync(f); } catch (e) {} });
  r.side = [];
  // A name taken by another recording (the same film twice): " (2)".
  var base = pl.base, n = 2, taken = function (b) { return r.parts.some(function (f, i) { var t = path.join(dir, b + (many ? ' - pt' + (i + 1) : '') + ext); return t !== f && fs.existsSync(t); }); };
  while (taken(base) && n < 50) base = pl.base + ' (' + n++ + ')';
  r.parts = r.parts.map(function (f, i) {
    var to = path.join(dir, base + (many ? ' - pt' + (i + 1) : '') + ext);
    if (to === f) return f;
    try { fs.renameSync(f, to); return to; } catch (e) { note('warn', 'recording: could not move it', { title: r.title, e: e.code || e.message }); return f; }
  });
  olds.forEach(function (d) { if (d !== dir) prune(d, root); });
  var nf = path.join(dir, base + '.nfo');
  try { fs.writeFileSync(nf, nfo(r, pl)); r.side.push(nf); } catch (e) {}
  r.tidied = key; save();
  // The poster, larger than the list's (w500): the folder's poster.jpg, kept if one is there (a show's earlier episode).
  if (m && m.poster) {
    var pf = path.join(dir, 'poster.jpg');
    if (fs.existsSync(pf)) { if (pl.movie) r.side.push(pf); return; }
    fetchTo(String(m.poster).replace(/\/t\/p\/w\d+\//, '/t/p/w500/'), pf, function (e) {
      if (e) return note('warn', 'recording: poster not saved', { title: r.title, e: e.message });
      if (pl.movie) { r.side.push(pf); save(); }
    });
  }
}

/* The same on the share: folders made (MKCOL), the parts moved (MOVE), the .nfo and the poster put beside them.
   One at a time per recording; a step that fails leaves it where it is, and it's tried again next time. */
// A folder on the share left with nothing (or only its poster.jpg) goes, and its parent the same way, up to the recordings folder.
function davPrune(t, d) {
  if (!d || d === FOLDER || d.indexOf(FOLDER + '/') !== 0) return;
  Net(t).names(t, d, function (l) {
    if (!l) return;
    var gone = function () { Net(t).del(t, d, function (e) { if (!e) davPrune(t, path.dirname(d)); }); };
    if (!l.length) return gone();
    if (l.length === 1 && l[0] === 'poster.jpg') Net(t).del(t, d + '/poster.jpg', function (e) { if (!e) gone(); });
  });
}
/* Files a recording on a WebDAV share like a library (Movies or TV folders, with its poster and .nfo), once per
   change. */
function tidyDav(r) {
  if (r.tidying || r.uploading) return;
  var pl = libPlace(r), m = metaOf(r), key = JSON.stringify([pl.dir, pl.base, m && m.poster, m && m.plot, r.parts.length]);
  if (r.tidied === key) return;
  var t = davFor(r), dir = FOLDER + '/' + pl.dir.join('/'), many = r.parts.length > 1, ext = path.extname(relOf(r.parts[0])) || '.ts';
  r.tidying = true;
  var stop = function (e) { r.tidying = false; if (e) note('warn', 'recording: filing on the share', { title: r.title, e: e.message }); save(); };
  Net(t).mkdirs(t, dir, function (e) {
    if (e) return stop(e);
    var olds = r.parts.map(function (f) { return path.dirname(relOf(f)); }), i = 0;
    (function each() {
      if (i >= r.parts.length) return after();
      var from = relOf(r.parts[i]), to = dir + '/' + pl.base + (many ? ' - pt' + (i + 1) : '') + ext, at = i++;
      if (from === to) return each();
      Net(t).move(t, from, to, function (e2) { if (e2) return stop(e2); r.parts[at] = 'dav:' + to; each(); });
    })();
    function after() {
      (r.side || []).forEach(function (f) { if (isDavPath(f)) Net(t).del(t, relOf(f), function () {}); });
      r.side = [];
      var nf = dir + '/' + pl.base + '.nfo';
      Net(t).put(t, nf, nfo(r, pl), 'text/xml', function (e3) {
        if (!e3) r.side.push('dav:' + nf);
        // The folder it left (the top one, or another show's), when it's empty now: gone.
        olds.forEach(function (d) { if (d !== dir) davPrune(t, d); });
        r.tidied = key;
        if (!(m && m.poster)) return stop();
        var tmp = path.join(require('os').tmpdir(), 'tivibro-poster-' + r.id + '.jpg');
        fetchTo(String(m.poster).replace(/\/t\/p\/w\d+\//, '/t/p/w500/'), tmp, function (e4) {
          if (e4) { try { fs.unlinkSync(tmp); } catch (x) {} return stop(); }
          var buf = null; try { buf = fs.readFileSync(tmp); } catch (x) {} try { fs.unlinkSync(tmp); } catch (x) {}
          if (!buf) return stop();
          Net(t).put(t, dir + '/poster.jpg', buf, 'image/jpeg', function (e5) { if (!e5 && pl.movie) r.side.push('dav:' + dir + '/poster.jpg'); stop(); });
        });
      });
    }
  });
}

/* ---------- Convert to MP4 (or MKV) ---------- */
/* On a finished recording, from the Recordings screen: ffmpeg copies it (no re-encoding: a few minutes of disk work,
   little CPU) into one .mp4 with TMDB's details inside (title, plot, year, genre, show, season and episode, channel),
   which Plex, Infuse and Apple TV apps read.  When MP4 can't hold the channel's sound or picture, MKV instead, with
   the poster inside too.  The new file replaces the parts only once it's whole, and plays in TiviBro like before.
   Needs as much free room as the recording on the drive while it runs. */
var conv = {}, watched = {};
// Watched now, or in the last half minute (a player asks for the next piece every few seconds).
function inUse(id) { var w = watched[id]; return !!w && (w.n > 0 || Date.now() - w.at < +(process.env.TIVIBRO_REC_INUSE_MS || 30000)); }
function tagsFor(r, mkv) {
  var m = metaOf(r) || {}, pl = libPlace(r), d = new Date(r.startedAt || r.start || Date.now()), t = [];
  var add = function (k, v) { if (v || v === 0) t.push('-metadata', k + '=' + String(v).slice(0, 1000)); };
  add('title', pl.movie ? (m.title || r.title) : pl.ep ? r.title + ' ' + r.ep : r.title + ' ' + d.toDateString());
  add('date', m.year || d.getFullYear()); add('genre', m.genre); add('comment', (r.dl ? 'Downloaded by TiviBro from ' : 'Recorded by TiviBro from ') + r.channel);
  add('description', String(m.plot || r.desc || '').slice(0, 250)); add('synopsis', m.plot || r.desc);
  if (!pl.movie) { add('show', r.title); add('network', r.channel); if (pl.ep) { add('season_number', pl.ep.s); add('episode_sort', pl.ep.e); add('episode_id', r.ep); } }
  if (!mkv) add('media_type', pl.movie ? 9 : 10);
  return t;
}
/* cover: for an MP4, a small MKV holding the poster (coverMkv), whose picture becomes the MP4's cover art (Apple's
   apps and Plex show it); nv: how many pictures the recording has, so the cover is the one after them. */
// A file's length in seconds from ffmpeg's description of it ("Duration: 01:52:33.12"), 0 when it doesn't say.
function dur(info) { var m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(String(info || '')); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; }
function convArgs(r, tmp, mkv, poster, hevc, fromFile, cover, nv) {
  var a = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-fflags', '+genpts+discardcorrupt'];
  // A file ffmpeg reads itself: its progress (out_time) on stderr, for the percentage (the parts piped in count bytes).
  if (fromFile) a = a.concat(['-progress', 'pipe:2', '-nostats']);
  a = a.concat(fromFile ? ['-i', fromFile] : ['-f', 'mpegts', '-i', 'pipe:0']);
  if (!mkv && cover) a = a.concat(['-i', cover]);
  a = a.concat(['-map', '0:v?', '-map', '0:a?']);
  if (!mkv && cover) a = a.concat(['-map', '1:v:0']);
  a = a.concat(['-c', 'copy', '-sn', '-dn', '-avoid_negative_ts', 'make_zero']).concat(tagsFor(r, mkv));
  if (mkv) { if (poster) a = a.concat(['-attach', poster, '-metadata:s:t', 'mimetype=image/jpeg', '-metadata:s:t', 'filename=cover.jpg']); a.push('-f', 'matroska'); }
  else {
    if (hevc) a.push('-tag:v:0', 'hvc1');
    if (cover) a.push('-disposition:v:' + (nv || 0), 'attached_pic');
    a.push('-movflags', '+faststart', '-f', 'mp4');
  }
  return a.concat(['-y', tmp]);
}
/* Whether this converter reads JPEG (its mjpeg decoder), asked once in the background: cb(yes).  Never waited for
   with the helper stopped (issue #296: a child process the helper waited on froze it for good). */
var coverOk = {};
function canCover(bin, cb) {
  if (bin in coverOk) return cb(coverOk[bin]);
  var done = false, end = function (yes) { if (done) return; done = true; coverOk[bin] = yes; cb(yes); };
  try {
    cp.execFile(bin, ['-hide_banner', '-decoders'], { timeout: 10000, killSignal: 'SIGKILL', maxBuffer: 4 * 1048576 }, function (e, out) { end(!e && /\smjpeg\s/.test(String(out || ''))); });
  } catch (e) { end(false); }
  setTimeout(function () { end(false); }, 12000);
}
// The poster in a small MKV (an attachment, which ffmpeg reads back as a cover picture: no image reader needed in our build).
function coverArgs(src, poster, out) { return ['-hide_banner', '-nostdin', '-loglevel', 'error', '-i', src, '-t', '0.1', '-map', '0:a:0', '-c', 'copy', '-attach', poster, '-metadata:s:t', 'mimetype=image/jpeg', '-metadata:s:t', 'filename=cover.jpg', '-f', 'matroska', '-y', out]; }
/* Converts a finished recording or download to MP4 with the converter (ffmpeg) in the background, joining its parts
   and keeping the sound as it is.  Returns why it can't, or '' when it started. */
function convert(r) {
  if (r.status !== 'done' || !(r.parts || []).length) return 'only a finished recording';
  if (isDav(r)) return 'a recording on a network share can\'t be converted on the TV (it would have to come down and go back up)';
  if (r.conv && r.conv.running) return '';
  if (r.dl ? r.conv && r.conv.done : r.kind === 'mkv' || (r.kind === 'mp4' && r.conv && r.conv.done)) return 'it\'s converted already';
  if (r.dl && r.status !== 'done') return 'only a finished download';
  if (r.kind === 'mp4' && r.parts.length > 1) return 'a recording in parts from an MP4 channel can\'t be joined';
  var Ff = require('./ffmpeg'), bin = Ff.binary();
  if (!bin) return 'TiviBro\'s converter isn\'t on this TV yet (it unpacks a minute after the start)';
  var dir = path.dirname(r.parts[0]), sp = space(dir);
  if (sp.freeMB >= 0 && sp.freeMB < (r.bytes || 0) / 1048576 + LOW_MB) return 'not enough room on the drive: it needs ' + Math.ceil((r.bytes || 0) / 1073741824 * 10) / 10 + ' GB free while it converts';
  var pl = libPlace(r), base = path.basename(r.parts[0], path.extname(r.parts[0])).replace(/ - pt1$/, '');
  var poster = path.join(dir, 'poster.jpg'); if (!fs.existsSync(poster)) poster = '';
  r.conv = { running: true, pct: 0, at: Date.now() }; save();
  note('info', 'recording: converting', { title: r.title, mb: Math.round((r.bytes || 0) / 1048576) });
  // Is the picture HEVC?  Apple's players want it marked hvc1 in an MP4.
  var probe = cp.spawn(bin, ['-hide_banner', '-nostdin', '-i', r.parts[0]], { stdio: ['ignore', 'ignore', 'pipe'] }), info = '';
  var pt = setTimeout(function () { try { probe.kill(); } catch (e) {} }, 20000);
  probe.stderr.on('data', function (d) { if (info.length < 20000) info += d; });
  probe.on('error', function () {});
  var cover = '', nv = 0;
  probe.on('close', function () {
    clearTimeout(pt);
    nv = (info.match(/Stream #0:\d+[^\n]*: Video: (?![^\n]*attached pic)/g) || []).length;
    var hevc = /Video: hevc/.test(info);
    if (!poster) return attempt(false, hevc);
    // The cover needs ffmpeg to read the JPEG's size (its mjpeg decoder): our TV builds up to tb5 don't have it.
    canCover(bin, function (yes) {
      if (!yes) return attempt(false, hevc);
      var cv = path.join(dir, '.' + base + '.cover.mkv'), cpp;
      try { cpp = cp.spawn(bin, coverArgs(r.parts[0], poster, cv), { stdio: ['ignore', 'ignore', 'ignore'] }); } catch (e) { return attempt(false, hevc); }
      var ct = setTimeout(function () { try { cpp.kill(); } catch (e) {} }, 20000);
      cpp.on('error', function () {});
      cpp.on('close', function (code) { clearTimeout(ct); if (code === 0 && fs.existsSync(cv)) cover = cv; attempt(false, hevc); });
    });
  });
  function dropCover() { if (cover) { try { fs.unlinkSync(cover); } catch (e) {} cover = ''; } }
  /* Runs the converter once for a recording (MP4, or MKV when MP4 can't hold its sound or picture), and tries again
     the other way when the first fails. */
  function attempt(mkv, hevc) {
    if (!byId(r.id)) return dropCover();
    var ext = mkv ? '.mkv' : '.mp4', tmp = path.join(dir, '.' + base + '.part' + ext), err = '', withCover = !mkv && !!cover;
    r.conv.tmp = tmp; r.conv.as = mkv ? 'mkv' : 'mp4';
    var fromFile = r.kind === 'mp4' || (r.dl && r.kind !== 'ts') ? r.parts[0] : '';   // a downloaded file is read as it is
    var p; try { p = cp.spawn('nice', ['-n', '10', bin].concat(convArgs(r, tmp, mkv, poster, hevc, fromFile, withCover ? cover : '', nv)), { stdio: [fromFile ? 'ignore' : 'pipe', 'ignore', 'pipe'] }); }
    catch (e) { return end('the converter didn\'t start: ' + e.message); }
    conv[r.id] = p;
    /* stderr: the errors, and for a file read by ffmpeg itself its progress lines (key=value, -progress), which give
       the percentage against the length the probe read (ich0x: three downloads said 0% for 20 minutes while they
       converted, since only piped parts counted). */
    var len = dur(info), prog = '';
    p.stderr.on('data', function (d) {
      var text = prog + String(d), lines = text.split('\n');
      prog = lines.pop();
      lines.forEach(function (l) {
        var m = /^out_time_(?:us|ms)=(\d+)/.exec(l);
        if (m) { if (len > 0) r.conv.pct = Math.max(r.conv.pct || 0, Math.min(99, Math.floor(+m[1] / 1e6 / len * 100))); return; }
        if (/^[a-z_]+=/.test(l)) return;                 // the other progress lines
        if (err.length < 4000) err += l + '\n';
      });
    });
    p.on('error', function (e) { err += e.message; });
    var total = r.bytes || 1, sent = 0;
    if (!fromFile) {
      var files = r.parts.slice();
      p.stdin.on('error', function () {});
      (function next() {
        var f = files.shift(); if (!f) return p.stdin.end();
        var rs = fs.createReadStream(f);
        rs.on('data', function (c) { sent += c.length; var pc = Math.min(99, Math.floor(sent * 100 / total)); if (pc !== r.conv.pct) { r.conv.pct = pc; } });
        rs.on('error', function () { p.stdin.end(); });
        rs.on('end', next);
        rs.pipe(p.stdin, { end: false });
      })();
    }
    p.on('close', function (code) {
      delete conv[r.id];
      if (!byId(r.id) || r.conv.cancelled) { try { fs.unlinkSync(tmp); } catch (e) {} return dropCover(); }
      var size = 0; try { size = fs.statSync(tmp).size; } catch (e) {}
      if (code !== 0 || size < 1024) {
        try { fs.unlinkSync(tmp); } catch (e) {}
        var why = err.trim().split('\n').pop().slice(0, 200) || 'ffmpeg stopped (' + code + ')';
        // The cover may be what it refused: MP4 again without it, then MKV.
        if (withCover) { note('info', 'recording: MP4 with its cover didn\'t work, without it', { title: r.title, e: why }); dropCover(); return attempt(false, hevc); }
        if (!mkv) { note('info', 'recording: MP4 didn\'t take it, MKV instead', { title: r.title, e: why }); return attempt(true, hevc); }
        dropCover();
        return end('it couldn\'t be converted: ' + why);
      }
      // Someone is watching it: the swap waits until they stop (the TV's player would get the new file mid-way).
      if (inUse(r.id)) { r.conv.pct = 99; r.conv.waiting = true; return setTimeout(function () { p.emit('close', 0); }, 5000); }
      dropCover();
      var final = path.join(dir, base + ext), n = 2;
      while (fs.existsSync(final) && r.parts.indexOf(final) < 0 && n < 50) final = path.join(dir, base + ' (' + n++ + ')' + ext);
      var olds = r.parts.slice();
      // The new file first, then the old parts: a failure in between leaves both, never neither.
      try { if (olds.indexOf(final) >= 0) fs.unlinkSync(final); fs.renameSync(tmp, final); } catch (e) { try { fs.unlinkSync(tmp); } catch (x) {} return end('the new file couldn\'t be put in place: ' + (e.code || e.message)); }
      olds.forEach(function (f) { if (f !== final) { try { fs.unlinkSync(f); } catch (e) {} } });
      r.parts = [final]; r.kind = mkv ? 'mkv' : 'mp4'; r.bytes = size;
      r.conv = { done: r.kind, at: Date.now() };
      // tidy's names follow the new extension.
      r.tidied = ''; save(); tidy(r);
      note('info', 'recording converted', { title: r.title, as: r.kind, mb: Math.round(size / 1048576) });
    });
  }
  function end(why) { r.conv = { error: why, at: Date.now() }; save(); note('warn', 'recording: convert failed', { title: r.title, e: why }); }
  return '';
}

/* ---------- downloads: a provider's movie or episode to the USB drive or a network share (discussion #94) ----------
   Kept in the list with the recordings (r.dl), so the Recordings screen, the phone and Convert to MP4 work the same.
   The file as the provider has it (MKV, MP4, AVI...), in one piece, written as it arrives through the relay.  A
   dropped connection, or the helper starting again, picks up where it stopped (an HTTP Range from the bytes on the
   drive), up to DL_TRIES in a row.  Filed like a recording when done: Movies/<Title (Year)>/ or TV/<Show>/, with its
   .nfo and poster.
   On a network share (Settings > Recording > Network share; where recordings go, or no USB drive): uploaded as it
   comes (recdav.js, recsmb.js).  A Windows share picks up where the share's copy ends; WebDAV can't add to a file,
   so there a dropped connection starts it over. */
var DL_TRIES = 8, DL_WAIT = +(process.env.TIVIBRO_DL_WAIT_MS || 5000);
/* One download at a time (discussion #36: a whole season started at once and the TV answered the remote slowly).  The
   rest wait in the list, oldest first, and start as each one ends (dlNext). */
var DL_AT_ONCE = +(process.env.TIVIBRO_DL_AT_ONCE || 1);
function dlActive() { return load().recs.filter(function (r) { return r.dl && r.status === 'recording' && run[r.id]; }).length; }
// Starts the oldest waiting downloads while fewer than DL_AT_ONCE run.
function dlNext() {
  var waiting = load().recs.filter(function (r) { return r.dl && r.status === 'recording' && !run[r.id]; }).sort(function (a, b) { return a.start - b.start; });
  while (waiting.length && dlActive() < DL_AT_ONCE) beginDl(waiting.shift());
}
function addDownload(q) {
  var now = Date.now(), ext = String(q.ext || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp4';
  /* kind: 'movie', 'episode', or 'programme' (a catch-up programme saved to Recordings: filed by its channel's show
     and the time it was on, airedAt, like a recording). */
  var dk = q.kind === 'episode' || q.kind === 'programme' ? q.kind : 'movie';
  var r = { id: newId(), dl: true, dlKind: dk, url: String(q.url), kind: ext, title: String(q.title || 'Download').slice(0, 200),
    ep: String(q.ep || '').slice(0, 40), year: /^\d{4}$/.test(String(q.year || '')) ? String(q.year) : '', channel: String(q.from || '').slice(0, 200), desc: String(q.desc || '').slice(0, 1500),
    logo: String(q.logo || '').slice(0, 500), meta: cleanMeta(q.meta), start: now, end: now + 365 * 86400000, status: 'recording', drive: q.drive ? String(q.drive) : '',
    dest: q.dest === 'share' ? 'share' : '', bytes: 0, parts: [] };
  if (dk === 'programme') { r.airedAt = +q.aired > 0 ? +q.aired : 0; r.key = String(q.key || '').slice(0, 200); }
  load().recs.push(r); save();
  dlNext();
  return r;
}
function beginDl(r) {
  if (run[r.id]) return;
  var drive = r.drive, all = drives(), tg = target();
  // To the share: asked for (Record to: Network share) or no USB drive; once begun there, it carries on there.
  if (r.parts.length ? isDav(r) : tg && (r.dest === 'share' || !all.length)) return beginDlShare(r, tg);
  if (r.parts.length) drive = all.filter(function (d) { return r.parts[0].indexOf(d.dir + path.sep) === 0; }).map(function (d) { return d.dir; })[0] || '';
  else if (!drive || !all.some(function (d) { return d.dir === drive; })) drive = all.length ? all[0].dir : '';
  if (!drive) return fail(r, r.parts.length ? 'the USB drive it was going to is gone' : 'no USB drive TiviBro can write to');
  var sp = space(drive);
  if (sp.freeMB >= 0 && sp.freeMB < LOW_MB) return fail(r, 'the USB drive is full');
  var fdir; try { fdir = folderOn(drive); } catch (e) { return fail(r, driveError(e)); }
  var R = run[r.id] = { dir: fdir, out: null, stopped: false, init: null, tries: 0, media: all.some(function (d) { return d.dir === drive && d.media; }) };
  r.driveName = path.basename(drive); r.status = 'recording'; r.startedAt = r.startedAt || Date.now();
  note('info', 'download started', { title: r.title, drive: r.driveName, from: r.bytes ? Math.round(r.bytes / 1048576) + ' MB' : 'the start' });
  dlGo(r, R);
}
// The same on the network share: its folder made first, then from what the share has of it.
function beginDlShare(r, tg) {
  if (!tg || r.davAddr && tg.address !== r.davAddr) return fail(r, 'the network share it was going to isn\'t chosen any more');
  var R = run[r.id] = { dav: tg, dir: FOLDER, out: null, stopped: false, init: null, tries: 0 };
  r.davAddr = tg.address; r.driveName = tg.name || 'network share'; r.status = 'recording'; r.startedAt = r.startedAt || Date.now();
  note('info', 'download started', { title: r.title, to: 'share', from: r.bytes ? Math.round(r.bytes / 1048576) + ' MB' : 'the start' });
  Net(tg).mkdirs(tg, FOLDER, function (e) {
    if (R.stopped) return;
    if (e) return dlRetry(r, R, 'the share: ' + e.message);
    dlGo(r, R);
  });
  save();
}
/* How much of it is kept, then cb(): the file's size on the drive; on a Windows share what the share has (what was on
   its way when the connection dropped can be lost); on WebDAV nothing (it starts over, a PUT can't add). */
function dlHave(r, R, cb) {
  if (!R.dav) { try { r.bytes = r.parts.length ? fs.statSync(r.parts[0]).size : 0; } catch (e) { r.bytes = 0; } return cb(); }
  if (!r.parts.length || Net(R.dav) !== Rsmb) { r.bytes = 0; return cb(); }
  Net(R.dav).size(R.dav, relOf(r.parts[0]), function (n) { r.bytes = n > 0 ? n : 0; cb(); });
}
/* The file it writes into, opened to add to what's there.  On a box's shared Movies folder Android takes only
   video files, so the unfinished file there ends in the video's own extension (".<id>.part.mkv"), as on a share
   (a media server there sees it as a video and leaves it alone while it's hidden). */
function dlOut(r, R) {
  if (R.out) return;
  if (R.dav) {
    if (!r.parts.length) r.parts = ['dav:' + FOLDER + '/.' + r.id + '.part.' + r.kind];
    var my = R.att;
    R.out = Net(R.dav).upload(R.dav, relOf(r.parts[0]), function (e) { if (my === R.att) dlRetry(r, R, 'the share: ' + (e && e.message || 'stopped')); }, r.bytes || 0);
    return;
  }
  if (!r.parts.length) r.parts = [path.join(R.dir, '.' + r.id + (R.media ? '.part.' + r.kind : '.' + r.kind + '.part'))];
  // A 1 MB buffer: the provider's pieces reach the drive in fewer, bigger writes (a USB stick takes small ones slowly).
  R.out = fs.createWriteStream(r.parts[0], { flags: 'a', highWaterMark: 1 << 20 }); R.partBytes = r.bytes || 0;
  R.out.on('error', function (e) { fail(r, e.code === 'EFBIG' ? 'the drive is FAT32, which holds files up to 4 GB: format it as exFAT or NTFS' : driveError(e)); });
}
/* One request, from the bytes already on the drive.  A server that ignores the Range starts the file over. */
function dlGo(r, R) {
  if (R.stopped) return;
  dlHave(r, R, function () { if (!R.stopped) dlFrom(r, R); });
}
// The request itself, from r.bytes.
function dlFrom(r, R) {
  if (r.total && r.bytes >= r.total) return dlDone(r, R);
  var from = r.bytes, my = R.att = (R.att || 0) + 1;      // this try: anything from an earlier one is ignored
  var again = function (why) { if (my === R.att) dlRetry(r, R, why); };
  R.req = get(r.url, function (e, res) {
    if (R.stopped || my !== R.att) { if (res) res.resume(); return; }
    if (e) return again(e.message);
    if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); return res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 429 && res.statusCode !== 408 ? fail(r, 'the provider answered ' + res.statusCode) : again('HTTP ' + res.statusCode); }
    // A web page or an error in JSON instead of the video (issue #339: a saved copy even the converter couldn't read).
    if (/^\s*(text\/html|application\/json)/i.test(res.headers['content-type'] || '')) { R.att++; res.resume(); return fail(r, 'the provider sent a web page, not the video'); }
    var size = +res.headers['content-length'] || 0, cr = /\/(\d+)\s*$/.exec(res.headers['content-range'] || '');
    if (res.statusCode === 200 && from > 0) {
      // The provider sent it from the start: the file starts over.
      note('info', 'download: the provider started it over (no resume there)', { title: r.title });
      try { if (R.out) (R.out.abort || R.out.end).call(R.out); } catch (x) {} R.out = null;
      if (!R.dav) { try { fs.truncateSync(r.parts[0], 0); } catch (x) {} }      // a share's copy is written again from 0
      r.bytes = 0;
    }
    r.total = cr ? +cr[1] : res.statusCode === 200 ? size : (r.total || 0);
    dlOut(r, R); R.tries = 0; save();
    var looked = from > 0;
    res.on('data', function (c) {
      if (R.stopped || my !== R.att) return;
      // The same said by its first bytes, when the provider calls a page a video: no video starts with < or {.
      if (!looked) { looked = true; if (/^\s*[<{]/.test(c.slice(0, 64).toString('latin1'))) { R.att++; try { res.destroy(); } catch (x) {} return fail(r, 'the provider sent a web page, not the video'); } }
      r.bytes += c.length;
      dlRate(r, R);
      if (!R.out.write(c)) { res.pause(); (R.out.drain ? R.out.drain.bind(R.out) : R.out.once.bind(R.out, 'drain'))(function () { res.resume(); }); }
    });
    var cut = false;
    res.on('aborted', function () { cut = true; again('the connection was cut'); });
    res.on('end', function () {
      if (R.stopped || cut || my !== R.att) return;
      // Without a size from the provider, an end is the end; with one, short of it is a dropped connection.
      if (r.total && r.bytes < r.total) return again('the connection ended early');
      R.att++; R.out.end(function (e3) {
        R.out = null;
        if (e3 && R.dav) return dlRetry(r, R, 'the share: ' + e3.message);      // the share didn't keep the end
        dlDone(r, R);
      });
    });
    res.on('error', function (e2) { again(e2.message); });
  }, null, from > 0 ? { Range: 'bytes=' + from + '-' } : null);
}
/* How fast it comes (issue #331, "very slow downloads": the provider, the network or the drive?): bytes a second over
   the last 5 seconds or more, in r.rate for the Recordings screen and noted in the log once a minute. */
function dlRate(r, R) {
  var now = Date.now();
  if (!R.rateAt) { R.rateAt = now; R.rateBytes = r.bytes; return; }
  if (now - R.rateAt < 5000) return;
  r.rate = Math.round((r.bytes - R.rateBytes) * 1000 / (now - R.rateAt));
  R.rateAt = now; R.rateBytes = r.bytes;
  if (!R.rateSaid || now - R.rateSaid > 60000) { R.rateSaid = now; note('info', 'download speed', { title: r.title, kbps: Math.round(r.rate * 8 / 1000), mb: Math.round(r.bytes / 1048576) }); }
}
function dlRetry(r, R, why) {
  if (R.stopped) return;
  R.att++;                                                  // the try that failed is done with
  if (++R.tries > DL_TRIES) return fail(r, 'the download kept stopping (' + why + ')');
  if (R.tries === 1 || R.tries % 4 === 0) note('warn', 'download: picking it up again', { title: r.title, e: why, tries: R.tries });
  try { if (R.req) R.req.abort(); } catch (e) {}
  var later = function () { if (!R.stopped) R.again = setTimeout(function () { dlGo(r, R); }, DL_WAIT * R.tries); };
  // On a share what came so far is finished there first, so the next try carries on from what the share kept.
  var w = R.out; R.out = null;
  if (w && R.dav) { var once = false; return w.end(function () { if (!once) { once = true; later(); } }); }
  try { if (w) w.end(); } catch (e) {}
  later();
}
// Finished: the file gets its real name (tidy files it in Movies or TV).
function dlDone(r, R) {
  var name = clean(r.title + (r.ep ? ' ' + r.ep : '')) + '.' + r.kind;
  if (R.dav) {
    r.psize = [r.bytes];                                                      // its size there, for playing it back
    var to2 = FOLDER + '/' + name, t = R.dav;
    if (relOf(r.parts[0]) === to2) return finish(r);
    return Net(t).move(t, relOf(r.parts[0]), to2, function (e) {
      if (e) note('warn', 'download: could not rename it on the share', { title: r.title, e: e.message }); else r.parts = ['dav:' + to2];
      finish(r);
    });
  }
  var to = path.join(R.dir, name);
  try { if (r.parts[0] !== to) { fs.renameSync(r.parts[0], to); r.parts = [to]; } } catch (e) { note('warn', 'download: could not rename it', { title: r.title, e: e.code || e.message }); }
  finish(r);
}
// A download that couldn't finish: failed, and what came of it deleted (half a film isn't kept or filed).
function dlFail(r, why) {
  dlDrop(r);
  r.status = 'failed'; r.error = why; r.endedAt = Date.now(); save();
  note('warn', 'download failed', { title: r.title, e: why });
  setTimeout(dlNext, 0);
}
// Its request and upload stopped, its files deleted (on the drive or the share).
function dlDrop(r) {
  var R = run[r.id];
  if (R && R.out && R.out.abort) { try { R.out.abort(); } catch (e) {} R.out = null; }      // a share's upload: dropped, not finished
  halt(r);
  (r.parts || []).forEach(function (f) {
    if (isDavPath(f)) { var t = davFor(r); return Net(t).del(t, relOf(f), function () {}); }
    try { fs.unlinkSync(f); } catch (e) {}
  });
  r.parts = []; r.bytes = 0;
}
// Stopped by hand: nothing half done is kept.
function dlCancel(r) {
  dlDrop(r);
  r.status = 'cancelled'; r.endedAt = Date.now(); save();
  note('info', 'download cancelled', { title: r.title });
  setTimeout(dlNext, 0);
}

/* ---------- formatting a USB drive (Settings > Recording > Format a USB drive) ----------
   As root only (the recording agent on a rooted TV): the drive's own disk is unmounted everywhere webOS mounted it
   (the TV and every app jail keep a copy; LG's own format, luna pdm/format, ran mkfs while those still held it and
   failed on a C2, leaving the drive unmounted), its start zeroed, given one partition, and formatted.  Then it's
   "plugged in again" by the kernel's own events (replug), so webOS mounts it; if that doesn't take, the app says to
   unplug it and plug it back in.  Never an internal disk: only
   /dev/sd[a-z] that the kernel says is removable or sits on USB.  Refused while anything records, downloads or
   pauses.  Plain child processes in the background (never waited on: issue #296). */
var FMT = { exfat: { type: '7', mk: ['mkfs.exfat', '-L'] }, ntfs: { type: '7', mk: ['mkntfs', '-Q', '-F', '-L'] }, vfat: { type: 'c', mk: ['mkfs.vfat', '-F', '32', '-n'] } };
var fmtJob = null;
// A program by name, where webOS keeps it (the agent's PATH can be short).
function bin(n) { var dirs = ['/usr/sbin', '/sbin', '/usr/bin', '/bin']; for (var i = 0; i < dirs.length; i++) { var f = path.join(dirs[i], n); if (fs.existsSync(f)) return f; } return ''; }
function mounts() { try { return fs.readFileSync('/proc/mounts', 'utf8').split('\n').map(function (l) { var p = l.split(' '); return { dev: p[0], at: (p[1] || '').replace(/\\040/g, ' '), fs: p[2] }; }); } catch (e) { return []; } }
// The USB disk a drive (a mounted partition) is on: { disk: 'sda', dev, fs, sizeMB }, or null for anything else.
function diskOf(dir) {
  var m = mounts().filter(function (x) { return x.at === dir; })[0];
  var d = m && /^\/dev\/(sd[a-z])(\d*)$/.exec(m.dev);
  if (!d) return null;
  var sys = '/sys/block/' + d[1], usb = false, removable = false;
  try { usb = /\/usb\d*\//.test(fs.realpathSync(sys)); } catch (e) {}
  try { removable = fs.readFileSync(sys + '/removable', 'utf8').trim() === '1'; } catch (e) {}
  if (!usb && !removable) return null;
  var size = 0; try { size = Math.round(+fs.readFileSync(sys + '/size', 'utf8') * 512 / 1048576); } catch (e) {}
  return { disk: d[1], dev: m.dev, fs: m.fs, sizeMB: size };
}
/* What a USB drive is called by its maker and its size ("SanDisk Ultra, 58 GB"), so drives aren't only sda1 and sdb1
   (discussion #36: several drives plugged in looked alike).  Read from the kernel's files, never a program. */
function modelOf(dir) {
  var k = diskOf(dir); if (!k) return '';
  var rd = function (f) { try { return fs.readFileSync('/sys/block/' + k.disk + '/device/' + f, 'utf8').replace(/\s+/g, ' ').trim(); } catch (e) { return ''; } };
  var v = rd('vendor'), m = rd('model'), name = (v && m.toLowerCase().indexOf(v.toLowerCase()) !== 0 ? v + ' ' : '') + m;
  var gb = k.sizeMB ? (k.sizeMB >= 1024 ? Math.round(k.sizeMB / 1024) + ' GB' : k.sizeMB + ' MB') : '';
  return [name.slice(0, 40), gb].filter(Boolean).join(', ');
}
function cleanLabel(l) { return String(l || 'TIVIBRO').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 11) || 'TIVIBRO'; }
// One step: cb(null) or cb(message), with what the program said.
// cb(null, what it printed) or cb(message).
function step(args, input, cb) {
  var p, out = '', done = false, end = function (e) { if (!done) { done = true; cb(e, out); } };
  try { p = cp.spawn(args[0], args.slice(1), { stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { return end(e.message); }
  var t = setTimeout(function () { try { p.kill('SIGKILL'); } catch (e) {} end(path.basename(args[0]) + ' took too long'); }, 10 * 60000);
  p.stdout.on('data', function (d) { if (out.length < 4000) out += d; });
  p.stderr.on('data', function (d) { if (out.length < 4000) out += d; });
  p.on('error', function (e) { clearTimeout(t); end(e.message); });
  p.on('close', function (code) { clearTimeout(t); end(code === 0 ? null : path.basename(args[0]) + ': ' + (out.trim().split('\n').pop() || 'stopped (' + code + ')').slice(0, 200)); });
  if (input) p.stdin.end(input); else p.stdin.end();
}
/* webOS's eject of the USB device a drive is on (luna pdm: its deviceNum from the drive's mount).  cb(ejected). */
function pdmEject(lsend, dir, cb) {
  step([lsend, '-n', '1', '-w', '15000', 'luna://com.webos.service.pdm/getAttachedStorageDeviceList', '{"subscribe":false}'], null, function (e, out) {
    var num = null;
    try { (JSON.parse(out).storageDeviceList || []).forEach(function (dv) { (dv.storageDriveList || []).forEach(function (x) { if (x.mountName === dir) num = dv.deviceNum; }); }); } catch (x) {}
    if (num == null) return cb(false);
    step([lsend, '-n', '1', '-w', '30000', 'luna://com.webos.service.pdm/eject', JSON.stringify({ deviceNum: num })], null, function (e2, out2) { cb(!e2 && /"returnValue":\s*true/.test(out2 || '')); });
  });
}
/* The drive "plugged in again" without touching it: the kernel's own remove and add events for its USB device, then
   for the disk and its partition, which webOS's device manager takes as a new drive and mounts (on a C2 it ignored
   add events alone).  It asks "browse the files?" as for any drive plugged in.  cb(mounted), after up to 20 s. */
function replug(disk, part, cb) {
  var usb = '';
  try { var r = fs.realpathSync('/sys/block/' + disk + '/device').split('/'); for (var i = r.length - 1; i >= 0; i--) if (/^\d+-[\d.]+$/.test(r[i])) { usb = r.slice(0, i + 1).join('/'); break; } } catch (e) {}
  var ev = function (f, what) { try { fs.writeFileSync(f, what); } catch (e) {} };
  var mounted = function () { return mounts().some(function (m) { return m.dev === part; }); };
  if (usb) ev(usb + '/uevent', 'remove');
  setTimeout(function () {
    if (usb) ev(usb + '/uevent', 'add');
    setTimeout(function () {
      ev('/sys/block/' + disk + '/uevent', 'add'); ev('/sys/block/' + disk + '/' + path.basename(part) + '/uevent', 'add');
      var n = 0; (function look() { if (mounted()) return cb(true); if (++n > 40) return cb(false); setTimeout(look, 500); })();
    }, 2000);
  }, 2000);
}
// The job (or { error }): checks first, then the steps one after another in the background (fmtJob says where).
function formatDrive(q) {
  if (fmtJob && fmtJob.status === 'running') return { error: 'A drive is being formatted already.' };
  if (!AGENT || (process.getuid && process.getuid() !== 0)) return { error: 'Formatting needs a rooted TV (the Homebrew Channel).' };
  var f = FMT[q.fs]; if (!f) return { error: 'Pick exFAT, NTFS or FAT32.' };
  var d = drives().filter(function (x) { return x.name === q.name; })[0];
  if (!d) return { error: 'That drive isn\'t plugged in any more.' };
  var dk = diskOf(d.dir); if (!dk) return { error: 'TiviBro only formats USB drives, and this isn\'t one.' };
  if (Object.keys(run).length || Object.keys(TS._sessions || {}).length) return { error: 'Something is recording, downloading or paused on a drive.  Stop it first.' };
  var need = ['umount', 'dd', 'luna-send'].filter(function (n) { return !bin(n); });
  // sfdisk and the file system's mkfs: the TV's own, else TiviBro's (fmttools.js); missing ones are said below.
  var lacking = ['sfdisk', f.mk[0]].filter(function (n) { return !bin(n) && Fmt.carried().indexOf(n) < 0; });
  if (need.length || lacking.length) return { error: 'This TV doesn\'t have ' + need.concat(lacking).join(', ') + ', which formatting needs.' };
  var dev = '/dev/' + dk.disk, part = dev + '1', label = cleanLabel(q.label), big = dk.sizeMB > 2 * 1024 * 1024;
  fmtJob = { status: 'running', name: d.name, disk: dk.disk, fs: q.fs, label: label, step: 'prepare', at: Date.now() };
  note('info', 'formatting a USB drive', { drive: d.name, disk: dk.disk, sizeMB: dk.sizeMB, from: dk.fs, to: q.fs });
  var lsend = bin('luna-send'), tool = {};
  var steps = [
    // The partitioning and formatting programs found (or TiviBro's unpacked) before anything is touched.
    { what: 'prepare', fn: function (cb) {
      Fmt.tools(['sfdisk', f.mk[0]], function (missing, paths) {
        if (missing.length) return cb('This TV doesn\'t have ' + missing.join(', ') + ', which formatting needs.');
        tool = paths; note('info', 'formatting tools', { sfdisk: paths.sfdisk, mkfs: paths[f.mk[0]] }); cb();
      });
    } },
    // webOS's own eject first (PDM: every copy unmounted cleanly, and it knows the drive was let go of, so plugging it
    // back in below brings no "unplug USB storage safely" warning).
    { what: 'unmount', fn: function (cb) { pdmEject(lsend, d.dir, function () { cb(); }); } },
    // Whatever is still mounted (the eject failed, or an older webOS), the deepest first; lazily, so an app's copy lets go.
    { what: 'unmount', fn: function (cb) {
      var ats = mounts().filter(function (m) { return m.dev.indexOf(dev) === 0; }).map(function (m) { return m.at; }).sort(function (a, b) { return b.length - a.length; });
      (function one() { var a = ats.shift(); if (!a) return cb(); step([bin('umount'), '-l', a], null, function () { one(); }); })();
    } },
    /* The old partition table and file system signatures cleared by zeroing the drive's first 8 MB.  Not wipefs: it
       also reads the drive's last sectors, and a cheap stick on a C2 dropped off the USB bus right there. */
    { what: 'wipe', args: [bin('dd'), 'if=/dev/zero', 'of=' + dev, 'bs=1048576', 'count=8', 'conv=fsync'] },
    // One partition over the whole drive: MBR up to 2 TB, GPT past it (Microsoft basic data either way).
    { what: 'partition', argsFn: function () { return [tool.sfdisk, '-q', dev]; }, input: big ? 'label: gpt\nstart=2048, type=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7\n' : 'label: dos\nstart=2048, type=' + f.type + '\n' },
    { what: 'wait', wait: part },
    { what: 'format', argsFn: function () { return [tool[f.mk[0]]].concat(f.mk.slice(1)).concat([label, part]); } },
    // As if it were plugged in again, so webOS mounts it: done when it's mounted, else the app says to replug it.
    { what: 'mount', fn: function (cb) { replug(dk.disk, part, function (ok) { fmtJob.mounted = ok; cb(); }); } }
  ];
  (function next() {
    var s = steps.shift();
    if (!s) {
      fmtJob.status = 'done'; fmtJob.step = ''; fmtJob.endedAt = Date.now();
      // What TiviBro had on it is gone: its recordings and downloads leave the list.
      state.recs = state.recs.filter(function (r) { return !(r.parts || []).some(function (x) { return x.indexOf(d.dir + path.sep) === 0; }); }); save();
      return note('info', 'USB drive formatted', { drive: d.name, as: q.fs, ms: Date.now() - fmtJob.at });
    }
    fmtJob.step = s.what;
    if (s.wait) { var n = 0; return (function look() { if (fs.existsSync(s.wait)) return next(); if (++n > 40) return stop('the new partition didn\'t show up'); setTimeout(look, 250); })(); }
    if (s.fn) return s.fn(function (e) { if (e) return stop(e); next(); });
    step(s.argsFn ? s.argsFn() : s.args, s.input, function (e) { if (e) return stop(e); next(); });
  })();
  /* A failed step past the unmount left the drive let go of: it vanished from TiviBro and webOS until the TV was
     restarted (discussion #36, an exFAT format that failed and then dropped the drive).  It's plugged in again the
     same way as after a format, so it comes back as it is now (maybe unreadable, then the app can format it again). */
  function stop(why) {
    var was = fmtJob.step;
    fmtJob.status = 'failed'; fmtJob.error = why; fmtJob.endedAt = Date.now();
    note('warn', 'formatting a USB drive failed', { drive: d.name, step: was, e: why });
    if (was === 'prepare') return;
    replug(dk.disk, part, function (ok) { fmtJob.mounted = ok; note('info', 'USB drive plugged in again after the failure', { drive: d.name, mounted: ok }); });
  }
  return fmtJob;
}

/* Why a recording that was due passed by with nothing running, in plain words (the app translates them).  On an Android
   box it's a force stop (Force stop in Settings, or an app that closes other apps): Android then cancels the alarm that
   wakes TiviBro for a recording, and nothing of it runs until it's opened (closing it from Recents is fine; tested on a
   Shield, issue #358).  On a TV, the TV was unplugged or fully off, or webOS stopped TiviBro. */
var MISSED_BOX = 'TiviBro was fully stopped at that time (Force stop, or an app that closes other apps), and Android doesn\'t let a fully stopped app record.  Closing TiviBro from Recents is fine.';
var MISSED_TV = 'TiviBro wasn\'t running on the TV at that time (the TV was unplugged or fully off, or webOS stopped TiviBro).';
function missedWhy() { return process.platform === 'android' || process.env.TIVIBRO_DRIVES != null ? MISSED_BOX : MISSED_TV; }

/* ---------- the clock: scheduled ones start, recording ones end ---------- */
function tick() {
  var now = Date.now();
  load().recs.forEach(function (r) {
    if (r.status === 'scheduled' && r.start <= now && r.end > now) begin(r);
    else if (r.status === 'scheduled' && r.end <= now) { r.status = 'missed'; r.error = missedWhy(); save(); }
    else if (r.status === 'recording' && r.end <= now && !r.dl) finish(r);
    else if (r.status === 'recording' && !run[r.id] && !r.dl) begin(r);
  });
  dlNext();
}
function start(opts) {
  logf = opts && opts.log || logf;
  load();
  // Pause buffers an earlier run left (TiviBro or the agent stopped with one open): cleared, they can't be resumed.
  try { drives().forEach(function (d) { TS.clearAll(path.join(d.dir, FOLDER)); }); if (!AGENT) TS.clearAll(require('./storage').sub('pause')); } catch (e) {}
  watchAgent();
  if (!timer) { timer = setInterval(tick, TICK_MS); if (timer.unref) timer.unref(); }
  setTimeout(tick, 500);
}

/* ---------- routes ---------- */
// A request's JSON body, at most BODY_MAX (or max: a backup's recording part, /record/restore).
function body(req, cb, max) {
  var b = '', over = false;
  req.on('data', function (c) { if (over) return; b += c; if (b.length > (max || BODY_MAX)) over = true; });
  req.on('end', function () { if (over) return cb(new Error('too large')); try { cb(null, JSON.parse(b || '{}')); } catch (e) { cb(e); } });
}
function cleanMeta(m) {
  if (!m || typeof m !== 'object') return null;
  if (m.miss) return { miss: true, at: Date.now() };
  var out = {}, url = function (u) { u = String(u || ''); return /^https:\/\/[^\s"']{1,500}$/.test(u) ? u : ''; };
  ['title', 'year', 'genre', 'runtime', 'rating', 'kind'].forEach(function (k) { if (m[k] != null) out[k] = String(m[k]).slice(0, 120); });
  out.plot = String(m.plot || '').slice(0, 1200);
  ['poster', 'backdrop', 'backdropHd', 'logo'].forEach(function (k) { var u = url(m[k]); if (u) out[k] = u; });
  out.at = Date.now();
  return out;
}
function newId() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function okUrl(u) { return /^http:\/\/127\.0\.0\.1:\d+\//.test(String(u || '')); }     // the relay only: no recording of arbitrary addresses
function add(q, scheduled) {
  var now = Date.now(), r = { id: newId(), url: String(q.url), alt: okUrl(q.alt) && q.alt !== q.url ? String(q.alt) : '', key: String(q.key || '').slice(0, 200), desc: String(q.desc || '').slice(0, 1500), ep: String(q.ep || '').slice(0, 40), logo: String(q.logo || '').slice(0, 500), title: String(q.title || q.channel || 'Recording').slice(0, 200), channel: String(q.channel || '').slice(0, 200),
    start: scheduled ? +q.start : now, end: +q.end, status: 'scheduled', drive: q.drive ? String(q.drive) : '', dest: q.dest === 'share' ? 'share' : '', bytes: 0, parts: [],
    // From a recording rule (app/js/recrules.js): the rule's id, and the episode it is (for "new episodes only").
    rule: /^[a-z0-9]{1,40}$/i.test(String(q.rule || '')) ? String(q.rule) : '', epk: String(q.epk || '').slice(0, 200) };
  load().recs.push(r); save();
  if (!scheduled || r.start <= now) begin(r);
  return r;
}
/* The recording as one file, its parts end to end (a recording split at 3.9 GB plays through), with Range.
   ?part=n serves one part alone. */
function serveFile(req, res, ALLOW, r, part) {
  var all = (r.parts || []).slice();
  /* On a WebDAV share, the part being sent now can't be read back yet (servers keep an upload aside until it's whole):
     while it records, what's there is the parts already up, up to one part (10 minutes) behind.  A Windows share
     writes into the file as it goes, so the part being written plays too, all but its last couple of MB (still on
     their way in tivibro-smb and the pipe to it). */
  var growing = r.status === 'recording' && run[r.id] && run[r.id].dav, grows = growing && Net(run[r.id].dav) === Rsmb;
  if (growing && !grows) all = all.slice(0, -1);
  var files = part != null && !isNaN(part) ? [all[part]].filter(Boolean) : all;
  if (!files.length) return send(res, ALLOW, 404, { error: 'no such part' });
  var sizes = [], size = 0;
  var onShare = isDavPath(files[0]), base0 = part != null && !isNaN(part) ? +part : 0;
  for (var i = 0; i < files.length; i++) {
    // On the share: the sizes counted while it was sent (the part being sent now is still growing).
    if (onShare) {
      var ps = +(r.psize || [])[base0 + i] || 0;
      if (grows && base0 + i === all.length - 1) ps = Math.max(0, ps - SMB_BEHIND);
      sizes.push(ps); size += ps; continue;
    }
    try { var sz = fs.statSync(files[i]).size; sizes.push(sz); size += sz; } catch (e) { return send(res, ALLOW, 404, { error: 'a file is gone (the drive unplugged?)' }); }
  }
  if (!size) return send(res, ALLOW, 404, { error: 'nothing recorded yet' });
  var m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || ''), s = 0, en = size - 1, code = 200;
  if (m) { s = m[1] ? +m[1] : Math.max(0, size - +m[2]); en = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; code = 206; }
  if (s > en || s >= size) { res.writeHead(416, { 'Content-Range': 'bytes */' + size }); return res.end(); }
  var h = { 'Content-Type': r.kind === 'mp4' ? 'video/mp4' : r.kind === 'mkv' ? 'video/x-matroska' : 'video/mp2t', 'Accept-Ranges': 'bytes', 'Content-Length': en - s + 1 };
  // Being watched: a finished conversion waits until it isn't (convert, below), so the player never gets the new file
  // in the middle of the old one.
  var w = watched[r.id] = watched[r.id] || { n: 0, at: 0 }; w.n++; w.at = Date.now();
  var left = false; function gone() { if (left) return; left = true; w.n--; w.at = Date.now(); }
  res.on('close', gone); res.on('finish', gone);
  if (code === 206) h['Content-Range'] = 'bytes ' + s + '-' + en + '/' + size;
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(code, h);
  if (req.method === 'HEAD') return res.end();
  // Each part's share of the range, in turn.
  var at = 0, jobs = [];
  for (var j = 0; j < files.length; j++) {
    var a = Math.max(s, at), b = Math.min(en, at + sizes[j] - 1);
    if (a <= b) jobs.push({ f: files[j], start: a - at, end: b - at });
    at += sizes[j];
  }
  (function next() {
    var jb = jobs.shift();
    if (!jb) return res.end();
    if (isDavPath(jb.f)) {
      var gr = Net(davFor(r)).get(davFor(r), relOf(jb.f), jb.start, jb.end, function (e, sr) {
        if (e || !sr || sr.statusCode >= 300) { if (sr) sr.resume(); return res.end(); }
        sr.on('error', function () { res.end(); });
        sr.on('end', next);
        sr.pipe(res, { end: false });
      });
      res.on('close', function () { try { gr.abort(); } catch (e) {} });
      return;
    }
    var rs = fs.createReadStream(jb.f, { start: jb.start, end: jb.end });
    rs.on('error', function () { res.end(); });
    rs.on('end', next);
    rs.pipe(res, { end: false });
  })();
}
/* ---------- the agent (rooted TVs) ---------- */
/* Raised whenever record-agent.js or what it runs changes in a way an old agent would miss (2: it keeps the helper up
   for the phone app; 3: recordings filed for media servers, Convert to MP4; 4: recording to a WebDAV share; 5: to a Windows share, and live pause there; 6: subtitle files on a USB drive; 7: a pause's redirected connection closed when it stops; 8: the USB partition to use, POST /record/drive).  The version can't tell: every alpha is 0.6.0 to the helper. */
var AGENT_REV = 11;   // 9: downloads and formatting; 10: TiviBro's own formatting tools; 11: a series rule kept by a Tvheadend server (rule.tvh)
function agentUp(cb) {
  var r = http.get({ hostname: '127.0.0.1', port: AGENT_PORT, path: '/record/ping', headers: { 'X-TiviBro-Ctl': agentKey() } }, function (res) {
    var b = ''; res.on('data', function (d) { b += d; });
    res.on('end', function () { var j = {}; try { j = JSON.parse(b); } catch (e) {} cb(res.statusCode === 200, res.statusCode, j); });
  });
  r.on('error', function () { cb(false); }); r.setTimeout(1500, function () { r.abort(); });
}
var agentRenewed = false;
/* Makes sure the recording agent runs (it records on its own while TiviBro is closed): starts it, or replaces one
   from an older TiviBro once it isn't busy. */
function ensureAgent(cb) {
  agentUp(function (up, code, j) {
    /* An agent from an older TiviBro (it keeps running through an update): replaced, once it isn't recording or
       buffering, so its fixes (the helper watchdog) take effect.  code 403 below stops it first. */
    if (up && j && (+j.rev || 1) < AGENT_REV && !j.busy && !agentRenewed) { agentRenewed = true; note('info', 'recording agent is an older one (' + (+j.rev || 1) + '): starting this one'); up = false; code = 403; }
    if (up) return cb(true);
    if (!lcall) return cb(false);
    // No Homebrew Channel (a TV that isn't rooted): not asked again for 10 minutes.
    if (agentNoUntil > Date.now()) return cb(false);
    if (agentStarting) return agentStarting.push(cb);
    agentStarting = [cb];
    var done = function (ok) { var l = agentStarting || []; agentStarting = null; l.forEach(function (f) { f(ok); }); };
    lcall('luna://org.webosbrew.hbchannel.service/exec', { command: agentCmd(code === 403) }, function (r) {
      var ok0 = r && r.returnValue !== false, tries = 0;
      // webOS 26 refuses the Homebrew Channel's exec to the helper (issue #587): the page asks for it instead (GET /record/agent-cmd).
      agentDenied = !ok0 && /Denied method call/i.test(r && r.errorText || '');
      if (!ok0) { agentNoUntil = Date.now() + 600000; var s0 = 'not possible: ' + (r && (r.errorText || r.stderrString) || 'no Homebrew Channel'); if (s0 !== agentSaid) { agentSaid = s0; note('warn', 'recording agent ' + s0); } return done(false); }
      (function wait() {
        agentUp(function (up) {
          if (up) { if (agentSaid !== 'up') { agentSaid = 'up'; note('info', 'recording agent started (root, for USB drives)'); } return done(true); }
          if (++tries > 10) { agentSaid = 'did not start'; note('warn', 'recording agent did not start'); return done(false); }
          setTimeout(wait, 300);
        });
      })();
    });
  });
}
/* The shell line that starts the agent as root (through the Homebrew Channel's exec): one with another secret (its key
   file was lost) is stopped first when replace is set, then ours runs in the background. */
var agentDenied = false;
function agentCmd(replace) {
  var pidf = '/media/developer/.tivibro-rec/agent.pid';
  return (replace ? 'kill $(cat ' + pidf + ') 2>/dev/null; sleep 1; ' : '') + 'TIVIBRO_REC_CTL=' + agentKey() + ' TIVIBRO_REC_NEEDED=' + shq(neededFile()) + ' nohup /usr/bin/node ' + shq(path.join(__dirname, 'record-agent.js')) + ' >/dev/null 2>&1 &';
}
// The request as it came, to the agent, and its answer back.
function toAgent(req, res, ALLOW) {
  var h = {}; for (var k in req.headers) h[k] = req.headers[k];
  h['x-tivibro-ctl'] = agentKey();
  var up = http.request({ hostname: '127.0.0.1', port: AGENT_PORT, path: req.url, method: req.method, headers: h }, function (ar) {
    var oh = {}; for (var k2 in ar.headers) oh[k2] = ar.headers[k2];
    for (var k3 in ALLOW) oh[k3] = ALLOW[k3];
    res.writeHead(ar.statusCode, oh); ar.pipe(res);
  });
  up.on('error', function (e) { send(res, ALLOW, 502, { error: 'the recording agent didn\'t answer: ' + e.message }); });
  req.pipe(up);
}
function handle(req, res, ALLOW, log) {
  if (log) logf = log;
  /* In the helper (jailed): its own drives when it sees any (a test, or a webOS that shares them), else the agent on a
     rooted TV, else the answer that there's no drive.  Formatting is the agent's even when the helper sees the drive:
     it needs root (issue #587: a rooted C5 on webOS 26 shows its USB drive to apps, and Format said the TV wasn't rooted). */
  var asRoot = /^\/record\/format(?:\?|$)/.test(req.url || '') && !!process.getuid && process.getuid() !== 0;
  if (!AGENT && lcall && (asRoot || !drives().length)) {
    req.pause();
    return ensureAgent(function (ok) {
      if (ok) return toAgent(req, res, ALLOW);            // pipe() resumes it
      handleHere(req, res, ALLOW); req.resume();
    });
  }
  handleHere(req, res, ALLOW);
}
/* The recording routes (/record/...) on this helper: schedule, list, play back, convert, download, delete, rules and
   formatting a USB drive, answered here (handle passes requests on to the recording agent when it runs). */
function handleHere(req, res, ALLOW) {
  var u = URL_.parse(req.url, true), p = u.pathname;
  // rev: what the agent does (AGENT_REV), so a helper from a newer TiviBro restarts an old agent; busy: not while it records or buffers.
  if (req.method === 'GET' && p === '/record/ping') return send(res, ALLOW, 200, { ok: true, agent: AGENT, rev: AGENT_REV,
    busy: load().recs.some(function (r) { return r.status === 'recording'; }) || Object.keys(TS._sessions).some(function (k) { return !TS._sessions[k].stopped; }) });
  // The USB drives that can be formatted (as root, on USB), with their size and what they are now, and the last job.
  if (req.method === 'GET' && p === '/record/format') {
    var can = AGENT && !(process.getuid && process.getuid() !== 0);
    return send(res, ALLOW, 200, { can: can, agent: AGENT, agentDenied: !AGENT && agentDenied, job: fmtJob, drives: can ? drives().map(function (x) { var k = diskOf(x.dir); return k ? { name: x.name, model: x.model || '', disk: k.disk, sizeMB: k.sizeMB, fs: k.fs } : null; }).filter(Boolean) : [] });
  }
  // The line the page runs through the Homebrew Channel when the helper may not (agentDenied): it starts the agent.
  if (req.method === 'GET' && p === '/record/agent-cmd') return AGENT ? send(res, ALLOW, 404, { error: 'this is the agent' }) : send(res, ALLOW, 200, { cmd: agentCmd(false) });
  if (req.method === 'GET' && p === '/record/drives') { var dv = drives(); return send(res, ALLOW, 200, { agentDenied: !AGENT && agentDenied, drives: dv, skipped: seen, uid: process.getuid ? process.getuid() : null, gids: process.getgroups ? process.getgroups() : null }); }
  if (req.method === 'GET' && p === '/record/list') {
    tick();
    var dl = drives(), sp0 = dl.length ? space(dl[0].dir) : null;
    var tg0 = target(); shareRoom(tg0);
    return send(res, ALLOW, 200, { agentDenied: !AGENT && agentDenied, target: tg0 ? { type: tg0.type, name: tg0.name || '', host: tg0.type === 'smb' ? String(tg0.host || tg0.server || '') : (Dav.base(tg0) || { u: {} }).u.hostname || '', user: tg0.user || '', pause: tg0.pause !== false, freeMB: tg0.address === room.address ? room.freeMB : -1 } : null, recs: load().recs.map(pub), rules: load().rules || [], drive: sp0 ? { name: dl[0].name, freeMB: sp0.freeMB, totalMB: sp0.totalMB, low: sp0.freeMB >= 0 && sp0.freeMB < LOW_MB } : null, drives: dl.length > 1 ? dl.map(function (d) { return { name: d.name, model: d.model || '', freeMB: d.freeMB }; }) : undefined, pick: load().drive || '',
      pauseHere: !dl.length && (!!tvRoom() || !!(pauseToShare() && tg0)), pauseShare: !dl.length && !!(pauseToShare() && tg0) });
  }
  var fm = /^\/record\/file\/([A-Za-z0-9]+)(?:\/[^\/]*)?$/.exec(p);       // "/rec.ts" after the id tells the player what it is
  if (fm && (req.method === 'GET' || req.method === 'HEAD')) { var fr = byId(fm[1]); return fr ? serveFile(req, res, ALLOW, fr, u.query.part != null ? +u.query.part : null) : send(res, ALLOW, 404, { error: 'no such recording' }); }
  if (p.indexOf('/record/ts/') === 0 && req.method !== 'POST') { if (TS.route(req, res, ALLOW, p, u.query, send) !== null) return; return send(res, ALLOW, 404, { error: 'no such route' }); }
  /* What a TiviBro backup carries of recording (app/js/webedit.js Backup): the rules, the network share with its login
     (the backup is sealed before it leaves the TV), and the single recordings still to come.  A rule's recordings
     aren't: the rule schedules them again from the guide. */
  if (req.method === 'GET' && p === '/record/backup') {
    var bst = load(), nowB = Date.now();
    var ups = bst.recs.filter(function (x) { return x.status === 'scheduled' && x.start > nowB && !x.rule; }).slice(0, 200).map(function (x) {
      return { url: x.url, alt: x.alt, key: x.key, desc: x.desc, ep: x.ep, logo: x.logo, title: x.title, channel: x.channel, start: x.start, end: x.end, dest: x.dest };
    });
    return send(res, ALLOW, 200, { rules: bst.rules || [], target: bst.target || null, upcoming: ups });
  }
  if (req.method !== 'POST') return send(res, ALLOW, 404, { error: 'no such route' });
  body(req, function (e, q) {
    if (e) return send(res, ALLOW, 400, { error: 'bad request' });
    // Live pause (timeshift.js): a buffer on the drive the player plays from.
    if (p.indexOf('/record/ts/') === 0) {
      TS.setup({ feed: Feed, freeMB: function (d) { return require('./storage')._freeMB(d); }, log: logf });
      if (p === '/record/ts/start') {
        if (!okUrl(q.url)) return send(res, ALLOW, 400, { error: 'not a relayed address' });
        // Where the pause goes: a USB drive; else the network share chosen for recordings (hours, any TV); else a
        // short one in the TV's own storage.
        // A box's shared Movies folder takes only video files: pause goes to one of its other places.
        var dv = drives().filter(function (d) { return !d.media; }), tgp = !dv.length && pauseToShare() ? target() : null;
        var small = !dv.length && !tgp, where = dv.length ? folderOn(dv[0].dir) : tgp ? FOLDER : tvRoom();
        if (!where) return send(res, ALLOW, 409, { error: 'Plug in a USB drive to pause live TV.', code: 'nodrive' });
        var tsr = TS.post(p, q, where, small, tgp ? { t: tgp, M: Net(tgp) } : null);
        return send(res, ALLOW, tsr.error && !tsr.id ? 500 : 200, tsr);
      }
      var tr = TS.post(p, q);
      return tr ? send(res, ALLOW, tr.gone ? 404 : 200, tr) : send(res, ALLOW, 404, { error: 'no such route' });
    }
    /* Where to record without a USB drive (Settings > Recording > Record to): a WebDAV share or a Windows / Samba
       share, its login kept here (the list file is 0600).  { type: 'webdav', address, user, pass, name, check },
       { type: 'smb', server, host, share, folder, user, pass, domain, name, check } or { type: '' } to stop.
       A login left out for the same share keeps the one saved (the app never gets it back to send again). */
    // The USB partition to record to, by its name (empty: the first one webOS mounted).
    if (p === '/record/drive') {
      var nm = typeof q.name === 'string' ? q.name.slice(0, 200) : '';
      if (nm && !drives().some(function (d) { return d.name === nm; })) return send(res, ALLOW, 404, { error: 'That drive isn\'t plugged in.' });
      load().drive = nm; save();
      note('info', 'recording: USB drive chosen', { drive: nm || 'the first' });
      return send(res, ALLOW, 200, { ok: true, drives: drives() });
    }
    if (p === '/record/target') {
      if (!q.type) { load().target = null; save(); return send(res, ALLOW, 200, { ok: true, target: null }); }
      var was = load().target || {}, tg;
      if (q.type === 'smb') {
        tg = { type: 'smb', server: String(q.server || '').trim().slice(0, 260), host: String(q.host || '').trim().slice(0, 260), share: String(q.share || '').trim().slice(0, 80), folder: String(q.folder || '/').slice(0, 500),
          user: String(q.user || '').slice(0, 200), pass: String(q.pass || '').slice(0, 200), domain: String(q.domain || '').slice(0, 100), name: String(q.name || '').slice(0, 80) };
        if (!Rsmb.base(tg)) return send(res, ALLOW, 400, { error: 'Enter the server and the share.' });
        tg.address = Rsmb.addressOf(tg);
        if (q.keepLogin && was.address === tg.address) { tg.user = was.user || ''; tg.pass = was.pass || ''; tg.domain = was.domain || ''; }
      } else {
        if (q.type !== 'webdav' || !Dav.base(q)) return send(res, ALLOW, 400, { error: 'Enter the share\'s WebDAV address (http:// or https://).' });
        tg = { type: 'webdav', address: String(q.address).slice(0, 500), user: String(q.user || '').slice(0, 200), pass: String(q.pass || '').slice(0, 200), name: String(q.name || '').slice(0, 80) };
        if (q.keepLogin && was.address === tg.address) { tg.user = was.user || ''; tg.pass = was.pass || ''; }
      }
      tg.pause = q.pause === false || q.pause === 'false' ? false : was.address === tg.address && was.pause === false && q.pause == null ? false : true;
      var keep = function () { load().target = tg; save(); send(res, ALLOW, 200, { ok: true, target: { type: tg.type, name: tg.name } }); };
      if (!q.check) return keep();
      return Net(tg).check(tg, FOLDER, function (e) { if (e) return send(res, ALLOW, 502, { error: 'Couldn\'t write to the share: ' + e.message }); note('info', 'recording: network share set', { name: tg.name }); keep(); });
    }
    /* Subtitle files on a USB drive, for Load a subtitle file in the player's Subtitles (subs.js): a folder's folders
       and subtitle files, { path } empty for the drives themselves, then one file's text (3 MB at most, its
       codepage worked out as for OpenSubtitles).  Only inside a drive TiviBro can see. */
    if (p === '/record/subs/browse' || p === '/record/subs/get') {
      var dvs = drives(), want = q.path ? path.resolve('/', String(q.path)) : '';
      var inside = want && dvs.some(function (d) { return want === d.dir || want.indexOf(d.dir + '/') === 0; });
      if (p === '/record/subs/browse') {
        if (!want) return send(res, ALLOW, 200, { entries: dvs.map(function (d) { return { name: d.name, dir: true, path: d.dir }; }) });
        if (!inside) return send(res, ALLOW, 404, { error: 'not on a USB drive' });
        var names = []; try { names = fs.readdirSync(want); } catch (e) { return send(res, ALLOW, 404, { error: 'that folder is gone' }); }
        var entries = [];
        names.forEach(function (n) {
          if (n.charAt(0) === '.') return;
          var full = path.join(want, n), st; try { st = fs.statSync(full); } catch (e) { return; }
          if (st.isDirectory() || /\.(srt|vtt|ass|ssa)$/i.test(n)) entries.push({ name: n, dir: st.isDirectory(), path: full });
        });
        return send(res, ALLOW, 200, { entries: entries.slice(0, 500) });
      }
      if (!inside || !/\.(srt|vtt|ass|ssa)$/i.test(want)) return send(res, ALLOW, 400, { error: 'not a subtitle file on a USB drive' });
      var buf; try { var fd = fs.openSync(want, 'r'), b = new Buffer(Math.min(fs.fstatSync(fd).size, 3 * 1048576)); fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); buf = b; }
      catch (e) { return send(res, ALLOW, 404, { error: 'couldn\'t read it' }); }
      return send(res, ALLOW, 200, { text: require('./subtitles')._test.decode(buf, String(q.lang || '')) });
    }
    // Live pause on the share on or off, keeping the share and its login as they are.
    if (p === '/record/target/pause') {
      var tp = load().target; if (!tp) return send(res, ALLOW, 404, { error: 'no network share chosen' });
      tp.pause = !!q.on; save(); return send(res, ALLOW, 200, { ok: true, pause: tp.pause });
    }
    if (p === '/record/format') { var fj = formatDrive(q); return fj.error ? send(res, ALLOW, 409, fj) : send(res, ALLOW, 200, fj); }
    if (p === '/record/download') {
      if (!okUrl(q.url)) return send(res, ALLOW, 400, { error: 'not a relayed address' });
      if (!drives().length && !target()) return send(res, ALLOW, 409, { error: 'Plug in a USB drive, or choose a network share in Settings > Recording, to download to.', code: 'nodrive' });
      return send(res, ALLOW, 200, pub(addDownload(q)));
    }
    if (p === '/record/start' || p === '/record/schedule') {
      if (!okUrl(q.url)) return send(res, ALLOW, 400, { error: 'not a relayed address' });
      if (!(+q.end > Date.now())) return send(res, ALLOW, 400, { error: 'it ends in the past' });
      if (p === '/record/schedule' && !(+q.start > 0)) return send(res, ALLOW, 400, { error: 'no start time' });
      if (!drives().length && !target()) return send(res, ALLOW, 409, { error: 'Plug in a USB drive, or choose a network share in Settings > Recording, to record to.', code: 'nodrive' });
      return send(res, ALLOW, 200, pub(add(q, p === '/record/schedule')));
    }
    /* Recording rules: { op: 'save', rule, reset } adds or changes one; { op: 'delete', id, cancel } removes it.
       cancel, and reset (a rule changed, so the app schedules again): its recordings still to come go from the list
       (they hold no files).  Answers with every rule. */
    /* A backup's recording part put back (GET /record/backup made it): its rules in place of these, its share if it had
       one, and its recordings still to come that aren't here yet (the same channel and start). */
    if (p === '/record/restore') {
      var rst = load(), nowR = Date.now(), got = { rules: 0, upcoming: 0, target: false };
      if (Array.isArray(q.rules)) { rst.rules = q.rules.map(cleanRule).filter(Boolean).slice(0, 100); got.rules = rst.rules.length; }
      var bt = q.target;
      if (bt && (bt.type === 'smb' ? Rsmb.base(bt) : bt.type === 'webdav' && Dav.base(bt))) {
        rst.target = bt.type === 'smb'
          ? { type: 'smb', server: String(bt.server || ''), host: String(bt.host || ''), share: String(bt.share || ''), folder: String(bt.folder || '/'), user: String(bt.user || ''), pass: String(bt.pass || ''), domain: String(bt.domain || ''), name: String(bt.name || ''), pause: bt.pause !== false }
          : { type: 'webdav', address: String(bt.address), user: String(bt.user || ''), pass: String(bt.pass || ''), name: String(bt.name || ''), pause: bt.pause !== false };
        if (rst.target.type === 'smb') rst.target.address = Rsmb.addressOf(rst.target);
        got.target = true;
      }
      save();
      // The relay's port here (the one the app asked on), in place of the backed-up device's.
      var hp = /^127\.0\.0\.1:(\d+)$/.exec(String(req.headers.host || '')), here = function (v) { return hp && okUrl(v) ? String(v).replace(/^(http:\/\/127\.0\.0\.1:)\d+/, '$1' + hp[1]) : v; };
      (Array.isArray(q.upcoming) ? q.upcoming : []).slice(0, 200).forEach(function (x) {
        if (x) { x.url = here(x.url); if (x.alt) x.alt = here(x.alt); }
        if (!x || !okUrl(x.url) || !(+x.start > nowR) || !(+x.end > +x.start)) return;
        if (rst.recs.some(function (y) { return y.key === String(x.key || '') && y.start === +x.start; })) return;
        add(x, true); got.upcoming++;
      });
      note('info', 'recording: restored from a backup', got);
      got.ok = true; return send(res, ALLOW, 200, got);
    }
    if (p === '/record/rule') {
      var st0 = load(); st0.rules = st0.rules || [];
      var unplan = function (id) { st0.recs = st0.recs.filter(function (x) { return !(x.rule === id && x.status === 'scheduled'); }); };
      if (q.op === 'save') {
        var nr = cleanRule(q.rule); if (!nr) return send(res, ALLOW, 400, { error: 'not a recording rule' });
        if (!st0.rules.some(function (x) { return x.id === nr.id; }) && st0.rules.length >= 100) return send(res, ALLOW, 409, { error: 'That\'s 100 rules already.' });
        st0.rules = st0.rules.filter(function (x) { return x.id !== nr.id; }).concat([nr]);
        if (q.reset) unplan(nr.id);
        note('info', 'recording rule saved', { kind: nr.kind, title: nr.title });
      } else if (q.op === 'delete') {
        var rid = String(q.id || '');
        st0.rules = st0.rules.filter(function (x) { return x.id !== rid; });
        if (q.cancel) unplan(rid);
        note('info', 'recording rule removed');
      } else return send(res, ALLOW, 400, { error: 'bad op' });
      save();
      return send(res, ALLOW, 200, { ok: true, rules: st0.rules });
    }
    var r = byId(String(q.id || ''));
    if (!r) return send(res, ALLOW, 404, { error: 'no such recording' });
    /* A download that didn't finish, again (discussion #36): from the start, onto the drive or share chosen now (its
       old drive may be gone), in its turn after the ones already waiting. */
    if (p === '/record/retry') {
      if (!r.dl || r.status === 'recording' || r.status === 'done') return send(res, ALLOW, 409, { error: 'only a download that didn\'t finish can be tried again' });
      if (!drives().length && !target()) return send(res, ALLOW, 409, { error: 'Plug in a USB drive, or choose a network share in Settings > Recording, to download to.', code: 'nodrive' });
      dlDrop(r);
      r.status = 'recording'; r.error = ''; r.endedAt = 0; r.startedAt = 0; r.total = 0; r.rate = 0; r.drive = q.drive ? String(q.drive) : ''; r.dest = q.dest === 'share' ? 'share' : ''; r.davAddr = ''; r.start = Date.now();
      save(); note('info', 'download tried again', { title: r.title }); dlNext();
      return send(res, ALLOW, 200, pub(r));
    }
    if (p === '/record/stop') {
      if (r.dl && r.status === 'recording') { dlCancel(r); return send(res, ALLOW, 200, pub(r)); }
      if (r.status === 'scheduled') { r.status = 'cancelled'; save(); }
      else if (r.status === 'recording') { r.end = Date.now(); finish(r); }
      return send(res, ALLOW, 200, pub(r));
    }
    // What TMDB knows about it (the app asks, with your token): poster, backdrop, plot, year, genre, rating.
    if (p === '/record/meta') { r.meta = cleanMeta(q.meta); save(); tidy(r); return send(res, ALLOW, 200, pub(r)); }
    if (p === '/record/convert') { var cw = convert(r); return cw ? send(res, ALLOW, 409, { error: cw }) : send(res, ALLOW, 200, pub(r)); }
    if (p === '/record/delete') { drop(r); return send(res, ALLOW, 200, { ok: true }); }
    send(res, ALLOW, 404, { error: 'no such route' });
  }, p === '/record/restore' ? 512 * 1024 : 0);
}

/* A recording and its files gone (Delete, or a rule's "keep the last N"): on the share, or the drive with the folders
   it leaves empty (a show's poster.jpg alone counts as nothing). */
function drop(r) {
  // A download still on its way to the share: its upload dropped, so it doesn't land after its file is deleted.
  var R0 = run[r.id]; if (r.dl && R0 && R0.out && R0.out.abort) { try { R0.out.abort(); } catch (e) {} R0.out = null; }
  halt(r);
  if (isDav(r)) {
    var dt = davFor(r), ddir = {};
    (r.parts || []).concat(sides(r)).forEach(function (f) { if (!isDavPath(f)) return; ddir[path.dirname(relOf(f))] = 1; Net(dt).del(dt, relOf(f), function () {}); });
    setTimeout(function () { Object.keys(ddir).forEach(function (d) { davPrune(dt, d); }); }, 1500);
  } else {
    if (conv[r.id]) { r.conv.cancelled = true; try { conv[r.id].kill('SIGKILL'); } catch (x) {} }
    if (r.conv && r.conv.tmp) { try { fs.unlinkSync(r.conv.tmp); } catch (x) {} }
    var droot = r.parts && r.parts[0] ? rootOf(r.parts[0]) : '', ddirs = {};
    (r.parts || []).concat(sides(r)).forEach(function (f) { ddirs[path.dirname(f)] = 1; try { fs.unlinkSync(f); } catch (x) {} });
    Object.keys(ddirs).forEach(function (d) { try { var l = fs.readdirSync(d); if (l.length === 1 && l[0] === 'poster.jpg') fs.unlinkSync(path.join(d, 'poster.jpg')); } catch (x) {} prune(d, droot); });
  }
  state.recs = state.recs.filter(function (x) { return x !== r; }); save();
}

module.exports = { handle: handle, start: start, drives: drives, dueUntil: dueUntil, dueNext: dueNext, setCall: setCall, _tick: tick, _reset: function () { TS._stopAll(); Object.keys(run).forEach(function (k) { halt(byId(k) || { id: k }); }); state = null; }, _nameFor: nameFor, _libPlace: libPlace, _tidy: tidy, _convArgs: convArgs, _keepOnly: keepOnly, _dur: dur };
