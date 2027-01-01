/* Converting sound the TV can't play (DTS on 2020 to 2022 LG TVs, Dolby TrueHD, surround FLAC) to
   Dolby Digital (AC-3), with the bundled ffmpeg (ffmpeg.js).  Video is copied, never decoded.

   Routes (proxy.js):
     GET  /convert/key                 (TiviBro's secret) { key }: the key the app puts in conversion links
     GET  /convert/probe?u=<url>[&ua=] (TiviBro's secret) what the file holds: audio tracks (codec,
                                       channels, language, default), video codec, duration.  Kept per url.
     GET  /convert/<key>/movie.mkv?u=<url>&t=<seconds>&a=<audio track>[&ua=<agent>][&in=pipe]
     GET  /convert/<key>/movie.ts?...  the converted stream, for the TV's own player (MKV) or the
                                       built-in player (MPEG-TS, live channels).  No Content-Length, not
                                       byte-seekable: a seek is a new request with another t.
   The <video> element can't send TiviBro's secret, so conversion links carry a key instead: random per
   helper start and handed only to TiviBro (over the secret-protected /convert/key).  Other apps on the
   TV or the network can't use the converter without it.

   How ffmpeg reads the movie: through the helper's own relay (http://127.0.0.1:<port>/ua/.../x/...), so
   the playlist's User-Agent, redirects, odd provider replies and certificates are handled exactly as for
   every other stream, and ffmpeg itself only ever talks plain http to this TV.  Range requests pass
   through, so a seek doesn't download the movie up to that point.  &in=pipe instead has the helper
   fetch the movie itself and feed it to ffmpeg's stdin (no seeking in the source: kept for servers that
   refuse Range).  A movie link that is already the helper's (My media) is read as it is.

   One conversion at a time: a new one stops the last (TERM, then KILL after 2 s).  ffmpeg runs under
   "nice -n 10" when the TV has nice, so the TV stays responsive.  Its output goes through a spool on the
   TV's storage that the player can come back to (Session, below).
   Plain ES5 and callbacks for Node 0.12 (webOS 4). */
'use strict';
var cp = require('child_process'), fs = require('fs'), crypto = require('crypto'), http = require('http'), https = require('https'), URL_ = require('url');
var Ffmpeg = require('./ffmpeg');

var KEY = crypto.randomBytes(16).toString('hex');
var PLAYABLE = { ac3: 1, eac3: 1, aac: 1, mp3: 1, mp2: 1 };   // copied as they are, never re-encoded

/* ---------- reading ffmpeg's description of a file ----------
   "ffmpeg -hide_banner -i <url>" exits with an error (no output given) after printing the streams:
     Duration: 01:52:03.20, start: 0.000000, bitrate: 21000 kb/s
     Stream #0:1(eng): Audio: dts (DTS-HD MA), 48000 Hz, 7.1, s32p (24 bit) (default)
       Metadata:
         title           : English DTS-HD MA 7.1
   Newer ffmpeg puts the container id in brackets: Stream #0:1[0x2](eng): Audio: truehd (mlpa / ...) */
var LAYOUTS = { mono: 1, stereo: 2, '2.1': 3, '3.0': 3, '3.0(back)': 3, '4.0': 4, quad: 4, 'quad(side)': 4, '3.1': 4, '4.1': 5, '5.0': 5, '5.0(side)': 5,
  '5.1': 6, '5.1(side)': 6, '6.0': 6, '6.0(front)': 6, hexagonal: 6, '6.1': 7, '6.1(back)': 7, '6.1(front)': 7, '7.0': 7, '7.0(front)': 7, '7.1': 8, '7.1(wide)': 8, '7.1(wide-side)': 8, '7.1(top)': 8, octagonal: 8 };
function channelsOf(rest) {
  var parts = rest.split(',').map(function (x) { return x.trim(); });
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (LAYOUTS[p]) return LAYOUTS[p];
    var n = /^(\d+) channels?/.exec(p); if (n) return +n[1];
    var l = /^(\d+\.\d)(\(|$)/.exec(p); if (l && LAYOUTS[l[1]]) return LAYOUTS[l[1]];
  }
  return 0;
}
function seconds(hms) { var m = /(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(hms || ''); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; }
// Formats whose packets can come without times (ffmpeg's names: mpeg is MPEG-PS, asf is Windows Media).
function needsPts(info) { return !!(info && /^(mpeg|avi|asf)(,|$)/.test(info.format || '')); }
/* Reads ffprobe's text into the format, length, bit rate, video codec, each audio track and whether it has subtitles
   or Dolby Vision. */
function parseProbe(text) {
  var out = { format: '', duration: 0, kbps: 0, video: '', audio: [], subs: 0, dv: 0 };
  var lines = String(text || '').split(/\r?\n/), last = null, input = false;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    var inp = /^Input #0, ([^,]+(?:,[^,\s]+)*), from/.exec(line);
    if (inp) { out.format = inp[1]; input = true; continue; }
    if (/^(Output|Input #[1-9])/.test(line)) input = false;
    if (!input) continue;
    var d = /^\s+Duration: (\d+:\d+:\d+(?:\.\d+)?|N\/A)/.exec(line);
    if (d) { out.duration = d[1] === 'N/A' ? 0 : seconds(d[1]); var br = /bitrate: (\d+) kb\/s/.exec(line); if (br) out.kbps = +br[1]; continue; }
    var s = /^\s+Stream #0:(\d+)(?:\[0x[0-9a-fA-F]+\])?(?:\(([A-Za-z]{2,3})\))?[^:]*: (Video|Audio|Subtitle|Data|Attachment): ([A-Za-z0-9_]+)(.*)$/.exec(line);
    if (s) {
      last = null;
      if (s[3] === 'Video' && !out.video && !/attached pic/.test(s[5])) {
        out.video = s[4].toLowerCase();
        var wh = /\b(\d{3,5})x(\d{3,5})\b/.exec(s[5]); if (wh) { out.w = +wh[1]; out.h = +wh[2]; }
        // "h264 (High 10) (avc1 / 0x31637661), yuv420p10le(tv, progressive)": the profile and pixel format, since
        // TVs decode H.264 in 8-bit 4:2:0 only (a refused H.264 file, issues #502/#503).
        var vp = /^\s*\(([^)/]*)\)/.exec(s[5]); if (vp) out.vprofile = vp[1].trim().slice(0, 40);
        var pf = /, ((?:yuv|yuvj|gbr|nv|p0)[0-9a-z]*)/.exec(s[5]); if (pf) out.pix = pf[1];
      }
      else if (s[3] === 'Audio') {
        var rest = s[5], prof = /^\s*\(([^)]*)\)/.exec(rest);
        var hz = /, (\d{4,6}) Hz/.exec(rest);
        last = { index: out.audio.length, stream: +s[1], codec: s[4].toLowerCase(), profile: prof && !/\//.test(prof[1]) ? prof[1] : '', channels: channelsOf(rest), rate: hz ? +hz[1] : 0,
          lang: s[2] && s[2] !== 'und' ? s[2].toLowerCase() : '', def: /\(default\)/.test(rest), title: '' };
        out.audio.push(last);
      } else if (s[3] === 'Subtitle') out.subs++;
      continue;
    }
    // "DOVI configuration record: version: 1.0, profile: 7, level: 6, rpu flag: 1, el flag: 1, ..." (the video's side data)
    var dv = /DOVI configuration record:.*\bprofile: (\d+)/.exec(line);
    if (dv && !out.dv) { out.dv = +dv[1]; continue; }
    var t = /^\s+title\s*: (.*)$/.exec(line);
    if (t && last && !last.title) last.title = t[1].trim().slice(0, 80);
  }
  // A file with no track marked default plays its first.
  if (out.audio.length && !out.audio.some(function (x) { return x.def; })) out.audio[0].def = true;
  return out;
}

/* ---------- the arguments ---------- */
/* What the chosen track becomes: copied when the TV plays it already, otherwise AC-3.  ffmpeg's E-AC-3
   encoder can't make 7.1 (it quietly drops channels), so 7.1 is mixed down to 5.1 AC-3. */
/* aac: the app asked for AAC instead (&ao=aac): a TV whose built-in player stopped playing Dolby Digital (an LG C2,
   Dec 2, with DTS Restore Plus on: the picture decoded, the clock never moved), so Dolby Digital isn't copied either. */
/* stereo: the app asked for two channels (&st=1): a phone listening to a box (android/tv ListenTap), whose Shield
   failed to decode the converter's 5.1 AAC while the sound was decoded on the box. */
function audioArgs(track, aac, stereo) {
  var codec = track && track.codec || '', rate = track && track.rate || 0;
  // Above 48 kHz (AAC at 96 kHz on a live channel): the TV can't decode it, and AC-3 has no such rate.
  var hi = rate > 48000, ar = hi ? ['-ar', '48000'] : [], note = hi ? ', ' + Math.round(rate / 1000) + ' kHz to 48 kHz' : '';
  var many = (track && track.channels || 6) > 2;
  if (PLAYABLE[codec] && !hi && !(aac && (codec === 'ac3' || codec === 'eac3')) && !(stereo && many)) return { args: ['-c:a', 'copy'], out: codec + ' (copied)' };
  var ch = track && track.channels || 6, c = aac ? 'aac' : 'ac3', big = aac ? '384k' : '640k', small = aac ? '192k' : '224k';
  if (stereo && ch > 2) return { args: ['-c:a', c, '-b:a', small, '-ac', '2'].concat(ar), out: c + ' ' + small + ' stereo (mixed down from ' + ch + ' channels)' + note };
  if (ch > 6) return { args: ['-c:a', c, '-b:a', big, '-ac', '6'].concat(ar), out: c + ' ' + big + ' 5.1 (mixed down from ' + ch + ' channels)' + note };
  if (ch <= 2) return { args: ['-c:a', c, '-b:a', small].concat(ar), out: c + ' ' + small + ' ' + (ch === 1 ? 'mono' : 'stereo') + note };
  return { args: ['-c:a', c, '-b:a', big].concat(ar), out: c + ' ' + big + ' ' + ch + ' channels' + note };
}
/* Dialogue boost and night mode (app/js/dialog.js, from ffmpeg-7.1-tb6): the sound folded to stereo (a surround
   track's centre goes to both sides), what both speakers share lifted over what differs (pan), the low rumble
   and boom trimmed, the voice band around 2.8 kHz brought forward, then a compressor and a limiter so nothing
   clips.  High is the chain tried on a C2 against the plain sound (Nov 25: "perfect"); Low is a gentler one.
   Night mode compresses harder, for loud scenes with the volume low.  '' when neither is on. */
var BOOST = {
  // Low, Dec 5: +5 dB in the voice band was hard to hear on a Shield and a C2; +7 with a little less boom.
  low: 'pan=stereo|c0=0.75*c0+0.25*c1|c1=0.25*c0+0.75*c1,highpass=f=110,equalizer=f=250:t=q:w=1:g=-3,equalizer=f=2800:t=q:w=0.9:g=7',
  high: 'pan=stereo|c0=0.65*c0+0.35*c1|c1=0.35*c0+0.65*c1,highpass=f=120,equalizer=f=250:t=q:w=1:g=-4,equalizer=f=2800:t=q:w=0.9:g=9'
};
function fxChain(boost, night, even) {
  var b = BOOST[boost] ? boost : '';
  if (!b && !night && !even) return '';
  var f = ['aresample=48000', 'aformat=channel_layouts=stereo'];
  if (b) f.push(BOOST[b]);
  /* Even out the volume (ffmpeg-7.1-tb8's dynaudnorm): the gain follows the loudness over about 5 seconds (frames
     of 250 ms, a window of 21), at most 10x for quiet parts, peaks kept under 0.9.  Before the compressor, which
     then only smooths what's left. */
  if (even) f.push('dynaudnorm=f=250:g=21:m=10:p=0.9');
  f.push(night ? 'acompressor=threshold=0.05:ratio=6:attack=5:release=300:makeup=3' : 'acompressor=threshold=0.1:ratio=3:attack=5:release=200:makeup=2');
  f.push('alimiter=limit=0.9');
  return f.join(',');
}
// o: { input, pipe, t, a, fmt, track, fx, aac, pace, genpts, live }
function args(o) {
  var a = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-stats', '-stats_period', '5'];
  var t = o.t > 0 ? String(Math.round(o.t * 1000) / 1000) : '';
  if (!o.pipe) a.push('-protocol_whitelist', 'http,tcp');
  // Before -i: ffmpeg asks the server for that part (Range).  -noaccurate_seek: the sound starts at the
  // same keyframe as the picture (the picture can only start on one), not up to a few seconds after it.
  if (t && !o.pipe) a.push('-noaccurate_seek', '-ss', t);
  /* A file (not a live channel): read it at twice its own pace after a 30 s head start, not as fast as the TV can.
     Unpaced, an episode converted at 8x for minutes and the whole TV turned sluggish while it did. */
  if (o.pace) a.push('-readrate', '2', '-readrate_initial_burst', '30');
  // MPEG-PS (.vob, .mpg), AVI and Windows Media leave some packets without times, which Matroska refuses.
  if (o.genpts) a.push('-fflags', '+genpts');
  /* A live channel (o.live): a shorter look before converting (2 s, 2 MB; ffmpeg's own is 5 s), so zapping with
     dialogue boost waits less.  A live MPEG-TS shows its picture and sound well within that. */
  if (o.live) a.push('-probesize', '2000000', '-analyzeduration', '2000000');
  a.push('-i', o.pipe ? 'pipe:0' : o.input);
  if (t && o.pipe) a.push('-ss', t);                  // from a pipe: read and drop up to t
  // Movies keep their own times (a seek to 1:00:00 starts the stream at 1:00:00, see app/js/player.js).
  // Live channels start at zero.  A movie as MPEG-TS from a seek keeps them too (mpegts_copyts below), so the
  // helper can tell where its picture really starts (firstPts).
  if (o.fmt !== 'ts') a.push('-copyts', '-start_at_zero');
  else if (t && !o.pipe) a.push('-copyts');
  a.push('-map', '0:v:0?', '-map', '0:a:' + (o.a | 0), '-c:v', 'copy');
  /* Dolby Vision profile 7 (UHD Blu-ray remuxes), which LG's player shows only as its HDR10 base: as profile 8.1,
     which it shows in Dolby Vision.  The enhancement layer goes and the RPU is rewritten (dovi_rpu's p81,
     TiviBro's patch: scripts/ffmpeg/patches/dovi-rpu-p81.patch).  The picture is the base layer's, as dovi_tool's
     "convert --discard" makes it; nothing is decoded. */
  if (o.p81) a.push('-bsf:v', 'dovi_rpu=p81=1');
  /* A Dolby Vision film cropped from 16:9 (3600x2160 for 1.66:1, 3840x1604 for 2.39:1) whose metadata still
     marks the disc's bars (L5): the TV drew bands over the picture.  Cleared, as p81 does for profile 7
     (ffmpeg-7.1-tb8's crop). */
  else if (o.dvCrop) a.push('-bsf:v', 'dovi_rpu=crop=1');
  // Dialogue boost or night mode: the chosen sound through fxChain, out as stereo Dolby Digital (the TV plays it), or AAC (o.aac).
  a = a.concat(o.fx ? ['-af', o.fx, '-c:a', o.aac ? 'aac' : 'ac3', '-b:a', o.aac ? '192k' : '224k', '-ac', '2'] : audioArgs(o.track, o.aac, o.stereo).args);
  a.push('-sn', '-dn', '-max_muxing_queue_size', '1024');
  if (o.fmt === 'ts' && t && !o.pipe) a.push('-mpegts_copyts', '1');
  if (o.fmt === 'ts') a.push('-f', 'mpegts', 'pipe:1');
  // Not "-live 1": LG's player takes a live-marked MKV for a live stream, fills a few seconds and stops
  // reading (tested on a C2: a live MKV starved every 10 s, the same file without it played through).
  else a.push('-f', 'matroska', 'pipe:1');
  return a;
}

/* Where a converted movie's picture really starts (issue: Plex subtitles out of step with dialogue boost).  The
   picture can only start on a keyframe, so a seek to t starts up to several seconds before t (-noaccurate_seek
   keeps the sound with it), and the player's clock counts from there.  With the movie's own times kept in the
   MPEG-TS (-copyts, -mpegts_copyts), the first video PES header's PTS says where: seconds, once found, into
   st.first.  st: { buf, seen }, for chunks as ffmpeg writes them; it gives up after 4 MB. */
function firstPts(st, chunk) {
  if (st.first != null || st.seen > 4194304) return;
  st.seen += chunk.length;
  var b = st.buf ? Buffer.concat([st.buf, chunk]) : chunk, i = 0;
  while (i < b.length && b[i] !== 0x47) i++;
  for (; i + 188 <= b.length; i += 188) {
    if (b[i] !== 0x47) { while (i < b.length && b[i] !== 0x47) i++; i -= 188; continue; }
    if (!(b[i + 1] & 0x40)) continue;                          // not the start of a PES packet
    var afc = (b[i + 3] >> 4) & 3, o = i + 4;
    if (afc === 2) continue;                                   // no payload
    if (afc === 3) o += 1 + b[i + 4];
    if (o + 14 > i + 188 || b[o] !== 0 || b[o + 1] !== 0 || b[o + 2] !== 1) continue;
    if (b[o + 3] < 0xE0 || b[o + 3] > 0xEF || !(b[o + 7] & 0x80)) continue;   // a video stream, with a PTS
    var p = o + 9, pts = ((b[p] >> 1) & 7) * 1073741824 + b[p + 1] * 4194304 + (b[p + 2] >> 1) * 32768 + b[p + 3] * 128 + (b[p + 4] >> 1);
    st.first = pts / 90000; st.buf = null;
    return;
  }
  st.buf = b.slice(i);                                         // a packet cut between chunks
}

/* ---------- running ffmpeg ---------- */
var NICE = null;
function nice() {
  if (NICE !== null) return NICE;
  NICE = '';
  ['/usr/bin/nice', '/bin/nice'].forEach(function (p) { if (!NICE) { try { fs.accessSync(p, fs.X_OK || 1); NICE = p; } catch (e) {} } });
  return NICE;
}
function spawn(bin, list) {
  var n = nice();
  return n ? cp.spawn(n, ['-n', '10', bin].concat(list), { stdio: ['pipe', 'pipe', 'pipe'] }) : cp.spawn(bin, list, { stdio: ['pipe', 'pipe', 'pipe'] });
}
function stopProc(p) {
  if (!p || p.exitCode !== null && p.exitCode !== undefined || p._tbKilled) return;
  p._tbKilled = true;
  try { p.kill('SIGTERM'); } catch (e) {}
  var k = setTimeout(function () { try { p.kill('SIGKILL'); } catch (e) {} }, 2000);
  p.on('exit', function () { clearTimeout(k); });
}

/* ---------- probing ---------- */
var probes = {}, probeOrder = [];
/* Probes still reading, by key: the app stops one it gave up on (/convert/probe-stop), so a login that allows one
   connection has it free for the player (issue #388: the check went on reading for 10 s while the TV's player was
   refused). */
var running = {};
function remember(k, v) {
  if (!probes[k]) probeOrder.push(k);
  probes[k] = v;
  while (probeOrder.length > 50) delete probes[probeOrder.shift()];
}
/* Can this converter turn profile 7 into 8.1 (ffmpeg-7.1-tb3 and later), and clear a cropped picture's bars
   (CROP, tb8)?  Asked once. */
var P81 = null, CROP = false;
function canP81(cb) {
  if (P81 !== null) return cb(P81);
  var bin = Ffmpeg.binary(); if (!bin) return cb(false);
  var out = '', p;
  try { p = cp.spawn(bin, ['-hide_banner', '-h', 'bsf=dovi_rpu'], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return cb(false); }
  p.stdout.on('data', function (d) { if (out.length < 20000) out += d; });
  p.on('error', function () { cb(false); });
  p.on('close', function () { P81 = /\bp81\b/.test(out); CROP = /\bcrop\b/.test(out); cb(P81); });
}
// A picture cropped from 16:9 (wider or narrower), as the probe read its size.
function cropped(r) { return !!(r && r.w > 0 && r.h > 0 && Math.abs(r.h * 16 - r.w * 9) > 16); }
// Asks the converter what a stream holds (format, length, video, each audio track), kept per stream.
function probe(input, key, cb) {
  if (probes[key]) return cb(null, probes[key], true);
  var bin = Ffmpeg.binary();
  if (!bin) return cb(new Error('no converter'));
  var p, err = '', done = false;
  try { p = cp.spawn(bin, ['-hide_banner', '-nostdin', '-protocol_whitelist', 'http,tcp', '-probesize', '5000000', '-analyzeduration', '5000000', '-i', input], { stdio: ['ignore', 'ignore', 'pipe'] }); }
  catch (e) { return cb(e); }
  var timer = setTimeout(function () { stopProc(p); }, 20000);
  /* Only the newest probe is wanted (the app asks for the channel it's on): others still reading, for channels zapped
     past, are stopped, so a quick zap doesn't leave a ffmpeg reading for each (issue #435). */
  Object.keys(running).forEach(function (k) { if (k !== key) { stopProc(running[k]); delete running[k]; } });
  running[key] = p;
  p.on('close', function () { if (running[key] === p) delete running[key]; });
  p.stderr.on('data', function (d) { if (err.length < 200000) err += d; });
  p.on('error', function (e) { if (!done) { done = true; clearTimeout(timer); cb(e); } });
  p.on('close', function () {
    if (done) return; done = true; clearTimeout(timer);
    var r = parseProbe(err);
    if (!r.audio.length && !r.video) {
      var why = (err.split('\n').filter(function (l) { return /error|failed|refused|not found|denied|Invalid/i.test(l); }).pop() || 'nothing readable').trim().slice(0, 200);
      return cb(new Error('could not read the file: ' + why));
    }
    remember(key, r);
    // Profile 7: whether it can be played as 8.1 here (the stream asks for it with &dv=81).
    if (r.dv === 7) return canP81(function (ok) { r.p81 = ok; r.dvCrop = cropped(r) && CROP; cb(null, r, false); });
    // Any Dolby Vision cropped from 16:9: whether its bars can be cleared here (the app then sends it through).
    if (r.dv) return canP81(function () { r.dvCrop = cropped(r) && CROP; cb(null, r, false); });
    cb(null, r, false);
  });
}

/* ---------- where ffmpeg reads from ---------- */
function b64url(s) { return Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function inputFor(u, ua, port) {
  if (!/^https?:\/\/[^\s]+$/i.test(u || '')) return null;
  var p = URL_.parse(u);
  if (!p.host) return null;
  if ((p.hostname === '127.0.0.1' || p.hostname === 'localhost') && +(p.port || 80) === +port) return u;   // already the helper's
  return 'http://127.0.0.1:' + port + (ua ? '/ua/' + b64url(ua) : '') + '/x/' + p.protocol.replace(':', '') + '/' + p.host + (p.path || '/');
}
function query(url) {
  var q = {}, s = url.split('?')[1] || '';
  s.split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='), k = i < 0 ? kv : kv.slice(0, i); try { q[k] = decodeURIComponent((i < 0 ? '' : kv.slice(i + 1)).replace(/\+/g, ' ')); } catch (e) {} });
  return q;
}
function sameText(a, b) {
  var x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// &in=pipe: the helper reads the movie itself and hands it to ffmpeg.
function feed(u, ua, stdin, onErr, left) {
  var p = URL_.parse(u), lib = p.protocol === 'https:' ? https : http;
  var req = lib.request({ hostname: p.hostname, port: p.port, path: p.path, method: 'GET', rejectUnauthorized: false, agent: false,
    headers: { 'User-Agent': ua || 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0 Safari/537.36', Accept: '*/*' } }, function (r) {
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && left > 0) { r.resume(); req2 = feed(URL_.resolve(u, r.headers.location), ua, stdin, onErr, left - 1); return; }
    if (r.statusCode >= 400) { r.resume(); return onErr(new Error('the provider answered ' + r.statusCode)); }
    r.on('error', onErr);
    r.pipe(stdin);
  });
  var req2 = null;
  req.on('error', onErr);
  req.end();
  return { abort: function () { try { req.abort(); } catch (e) {} if (req2) req2.abort(); } };
}

/* ---------- the routes ---------- */
var current = null, stats = { started: 0, failed: 0 };
function send(res, ALLOW, code, obj) {
  var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  for (var x in ALLOW) h[x] = ALLOW[x];
  res.writeHead(code, h);
  res.end(JSON.stringify(obj));
}
// Behind TiviBro's secret (proxy.js checks it): the key, and probes.
function control(req, res, ALLOW, log, port, redact) {
  var route = req.url.split('?')[0], q = query(req.url);
  if (route === '/convert/key') return send(res, ALLOW, 200, { key: KEY });
  // Where the running conversion's picture starts in the movie (firstPts), and the time it was asked to start from.
  if (route === '/convert/first') return send(res, ALLOW, 200, current ? { from: current.t, first: current.pts ? current.pts.first : null } : { from: null, first: null });
  if (route === '/convert/probe-stop') {
    var k = q.u + '|' + (q.ua || ''), rp = running[k];
    if (rp) { stopProc(rp); delete running[k]; log({ lv: 'info', event: 'convert probe stopped', u: redact(q.u) }); }
    return send(res, ALLOW, 200, { stopped: !!rp });
  }
  if (route === '/convert/probe') {
    var input = inputFor(q.u, q.ua, port);
    if (!input) return send(res, ALLOW, 400, { error: 'not a web address' });
    var t0 = Date.now();
    return probe(input, q.u + '|' + (q.ua || ''), function (e, r, cached) {
      if (e) { log({ lv: 'warn', event: 'convert probe failed', u: redact(q.u), e: e.message }); return send(res, ALLOW, e.message === 'no converter' ? 409 : 502, { error: e.message }); }
      if (!cached) log({ lv: 'info', event: 'convert probe', u: redact(q.u), ms: Date.now() - t0, video: r.video + (r.vprofile ? ' ' + r.vprofile : '') + (r.pix ? ' ' + r.pix : ''), audio: r.audio.map(function (x) { return x.codec + ' ' + x.channels + 'ch' + (x.lang ? ' ' + x.lang : ''); }).join(', ') });
      send(res, ALLOW, 200, r);
    });
  }
  send(res, ALLOW, 404, { error: 'unknown convert route' });
}

function isStream(url) { return /^\/convert\/[a-f0-9]{32}\/movie\.(mkv|ts)(\?|$)/.test(url); }
/* ---------- the converted stream ----------
   LG's own player reads a movie in long pulls and, once its buffer is full, hangs up and later asks again
   from where it got to (Range: bytes=N-).  So a conversion is a session that outlives one request: ffmpeg's
   output goes into a spool on the TV's big storage (Storage.sub('convert'), 16 MB pieces), and every
   request is answered from the spool, from whatever byte it asks for, waiting for bytes not converted
   yet.  ffmpeg pauses when it is far ahead of the player (AHEAD, 160 MB: about 20 seconds of a 4K remux.  It was
   384 MB, and filling that at 4x speed kept the helper busy relaying the source for the first 40 seconds, so
   the player itself got its bytes too slowly and ran dry: Dune, part way in), and pieces far behind it are deleted
   (BEHIND), so a long movie never fills the storage.  A session ends when another starts, or a minute
   after the player last hung up.  The same link (movie, start, track) joins the running session.
   Without storage (the helper only has memory) the output is piped straight to one request, as before. */
var SEG = 16 * 1048576, AHEAD = 160 * 1048576, BEHIND = 128 * 1048576, IDLE_MS = 60000, WAIT_MS = 30000;
/* A live channel nobody reads any more stops after 8 s, not a minute: its ffmpeg kept reading the channel, and on a
   Tvheadend server with one tuner the next channel got 502 for that minute (issue #630).  A player reconnecting
   sooner still joins; later, a live channel starts again at live anyway. */
var LIVE_IDLE_MS = 8000;
/* How much a session keeps, by time and by room (Dec 1: 300 MB is a lot on a 1 GB TV with 700 MB free).  The
   bytes above are the most: a 4K remux keeps them (about 20 s ahead, 17 behind), a 1080p movie at 8 Mbps only 30 s
   ahead and 20 behind of its own rate, and all of it at most a quarter of the room left on the storage.  Ahead never
   goes under 10 seconds or two pieces, which keeps the player fed, and behind under four pieces (one when the room
   is that short).  The rate is the probe's, or for a live channel
   measured once ten seconds have been converted (until then the most). */
var AHEAD_S = 30, BEHIND_S = 20, MIN_AHEAD_S = 10, ROOM_SHARE = 0.25;
/* mse: a movie for TiviBro's own player (MPEG-TS), which never comes back for bytes it has played (a seek starts a new
   conversion), so when room is short behind gives way first, down to one piece, and ahead keeps the rest: on a C2 with
   460 MB free a far Plex server's 18 Mbps 4K movie had 18 s ahead and as much behind, and ran dry on every slow
   stretch.  LG's own player (MKV) can ask again for bytes it had, so there both shrink alike. */
function spoolLimits(rate, freeB, mse) {
  var ahead = AHEAD, behind = BEHIND;
  /* Behind keeps at least four pieces (64 MB): LG's player can come back for bytes it already had (after a pause,
     or its own buffer), and a byte gone from the spool answers 416, which the app doesn't recover from in place. */
  if (rate > 0) { ahead = Math.min(AHEAD, rate * AHEAD_S); behind = Math.min(BEHIND, Math.max(4 * SEG, rate * BEHIND_S)); }
  var floor = Math.max(2 * SEG, rate > 0 ? rate * MIN_AHEAD_S : 2 * SEG);
  if (freeB > 0) {
    var room = freeB * ROOM_SHARE - 2 * SEG;                // the piece being written and the one being read
    if (mse && ahead + behind > room) behind = Math.max(SEG, Math.min(behind, room - ahead));
    if (ahead + behind > room) { var k = Math.max(0, room) / (ahead + behind); ahead *= k; behind *= k; }
  }
  // However little room: one piece behind the furthest read, so a second reader just behind it isn't cut off.
  return { ahead: Math.round(Math.max(ahead, Math.min(floor, AHEAD))), behind: Math.round(Math.max(Math.min(SEG, BEHIND), behind)) };
}
var session = null;

function spoolDir() { try { var Storage = require('./storage'); if (Storage.memory()) return ''; return Storage.sub('convert'); } catch (e) { return ''; } }
function clearSpool(dir) { try { fs.readdirSync(dir).forEach(function (n) { if (/^s[0-9a-f]+-\d+\.part$/.test(n)) try { fs.unlinkSync(require('path').join(dir, n)); } catch (e) {} }); } catch (e) {} }
/* At the helper's start nothing is converting: a spool left by a helper that stopped mid-conversion (webOS stops it
   on a TV short of memory) would otherwise hold up to 300 MB until the next conversion. */
setTimeout(function () { var d = spoolDir(); if (d && !session) clearSpool(d); }, 0);

/* A converter session: one movie being converted, its spool on the drive, how far it has written, and the readers
   waiting for more of it. */
function Session(o) {
  var S = this, path = require('path');
  S.key = o.key; S.id = crypto.randomBytes(4).toString('hex'); S.dir = o.dir; S.p = o.p; S.at = Date.now();
  S.written = 0; S.floor = 0; S.done = false; S.failed = ''; S.readers = []; S.waiters = []; S.maxRead = 0; S.idle = null; S.stopped = '';
  S.est = o.est || 0; S.bytes = 0; S.speed = ''; S.dv = !!o.dv; S.file = !!o.file;
  S.freeB = o.freeB || 0; S.mse = !!o.mse && S.file; S.lim = spoolLimits(o.rate || 0, S.freeB, S.mse);
  // The stream's rate became known (a live channel, measured): the limits follow it.
  S.rate = function (bps) { S.lim = spoolLimits(bps, S.freeB, S.mse); };
  S.seg = function (n) { return path.join(S.dir, 's' + S.id + '-' + n + '.part'); };
  var fd = null, segN = -1, paused = false;
  function open(n) { if (fd !== null) { try { fs.closeSync(fd); } catch (e) {} } segN = n; fd = fs.openSync(S.seg(n), 'w'); }
  function wake() { var w = S.waiters; S.waiters = []; w.forEach(function (f) { try { f(); } catch (e) {} }); }
  S.wait = function (f) { S.waiters.push(f); };
  function writeChunk(buf, off, cb) {
    if (off >= buf.length || S.stopped) return cb(null);
    var n = Math.floor(S.written / SEG);
    try { if (n !== segN) open(n); } catch (e) { return cb(e); }
    var room = SEG - (S.written % SEG), len = Math.min(room, buf.length - off);
    fs.write(fd, buf, off, len, null, function (e, wrote) {
      if (S.stopped) return cb(null);
      if (e) return cb(e);
      S.written += wrote; S.bytes = S.written; wake();
      writeChunk(buf, off + wrote, cb);
    });
  }
  S.ahead = function () { return S.written - S.maxRead > S.lim.ahead; };
  S.check = function () {
    // Far ahead of the player: wait.  Pieces far behind it: gone.
    if (paused && !S.ahead()) { paused = false; S.p.stdout.resume(); }
    var keep = Math.floor(Math.max(0, S.maxRead - S.lim.behind) / SEG);
    while (S.floor / SEG < keep && S.floor + SEG <= S.written) { try { fs.unlinkSync(S.seg(S.floor / SEG)); } catch (e) {} S.floor += SEG; }
  };
  S.p.stdout.on('data', function (d) {
    if (S.stopped) return;
    S.p.stdout.pause();
    writeChunk(d, 0, function (e) {
      if (S.stopped) return;
      if (e) { S.failed = e.code === 'ENOSPC' ? 'the TV is out of storage' : 'could not write the spool: ' + (e.code || e.message); o.log({ lv: 'error', event: 'convert spool failed', e: S.failed }); S.stop(S.failed); return; }
      if (S.ahead()) paused = true; else S.p.stdout.resume();
    });
  });
  S.p.stdout.on('end', function () { setTimeout(function () { S.done = true; if (fd !== null) { try { fs.closeSync(fd); } catch (e) {} fd = null; } wake(); }, 0); });
  S.stop = function (why) {
    if (S.stopped) return;
    S.stopped = why || 'stopped';
    clearTimeout(S.idle);
    stopProc(S.p);
    S.readers.slice().forEach(function (r) { try { r.end(); } catch (e) {} });
    S.done = true; wake();
    if (fd !== null) { try { fs.closeSync(fd); } catch (e) {} fd = null; }
    for (var n = S.floor / SEG; n * SEG <= S.written; n++) { try { fs.unlinkSync(S.seg(n)); } catch (e) {} }
    if (session === S) session = null;
    if (current === S) current = null;
  };
  // Total size for Content-Range: exact once ffmpeg is done, else a generous guess.
  S.total = function () { return S.done && !S.stopped ? S.written : Math.max(S.est, S.written + 64 * 1048576); };
}

/* A Dolby Vision movie as MKV needs a length: LG's player (C2, webOS 10) shows its picture black, sound only,
   when the answer has no Content-Length (Nov 28: the same conversion played in Dolby Vision once a length came
   with it, even a guessed one larger than the stream).  So a Dolby Vision conversion answers with the guessed
   total (the spool's S.total, with room to spare), a range with just its bytes, and the stream ends where
   ffmpeg's output does.  Other conversions are left as they were.  null: no length to give. */
function dvLength(S, from, end) {
  if (!S || !S.dv || !S.est) return null;
  var tot = S.total();
  if (end != null) return { code: 206, h: { 'Content-Range': 'bytes ' + from + '-' + end + '/' + tot, 'Content-Length': end - from + 1 } };
  if (from > 0) return { code: 206, h: { 'Content-Range': 'bytes ' + from + '-' + (tot - 1) + '/' + tot, 'Content-Length': tot - from } };
  return { code: 200, h: { 'Content-Length': tot } };
}
// Serve bytes from `start` (to `end` when given) of session S into res, waiting for bytes not converted yet.
function serveFrom(S, req, res, start, log, end) {
  var pos = start, closed = false, reading = false, rs = null;
  S.readers.push(res);
  clearTimeout(S.idle);
  function done() {
    if (closed) return; closed = true;
    /* The piece being read lets go of its file: a player that hung up mid-piece left it waiting for 'drain' for
       ever, its file open, so the piece's space stayed taken after it was deleted (Nov 30: 39 pieces, 624 MB, an
       episode's spool out of storage every 90 seconds). */
    if (rs) { try { rs.destroy(); } catch (e) {} rs = null; }
    S.readers = S.readers.filter(function (r) { return r !== res; });
    /* A movie or episode waits five times as long: TiviBro's player stops reading once its picture buffer is full
       (about two and a half minutes ahead on an LG C2) and asks for the next bytes when it drops to 30 seconds.
       Stopped after one minute, that next request found nothing (416): the player ran dry and started the
       conversion again, about every five minutes of a Plex episode with dialogue boost.  Paused this far ahead, ffmpeg
       costs nothing while it waits. */
    S.lastRead = Date.now();
    if (!S.readers.length && !S.stopped) S.idle = setTimeout(function () { S.stop('the player went away'); }, S.file ? IDLE_MS * 5 : Math.min(IDLE_MS, LIVE_IDLE_MS));
  }
  res.on('close', done); req.on('close', done); res.on('finish', done);
  // The next bytes: from the spool's pieces as far as written (and `end`), then waits for ffmpeg's next ones.
  function pump() {
    if (closed || reading) return;
    if (pos < S.floor) { done(); try { res.destroy(); } catch (e) {} return; }
    if (end != null && pos > end) { try { res.end(); } catch (e) {} return done(); }
    if (pos >= S.written) {
      /* A Dolby Vision answer has a guessed length larger than the movie: ended early, the TV player calls it an
         error and drops what it has buffered (the last 20 seconds).  So it stays open after the last byte; the
         player ends the movie when its picture reaches the end (player.js convAtEnd), and hangs up. */
      if (S.done && S.dv && end == null && !S.stopped) return S.wait(function () {});
      if (S.done) { try { res.end(); } catch (e) {} return done(); }
      var t = setTimeout(function () { if (!closed && pos >= S.written && !S.done) { log({ lv: 'warn', event: 'convert stalled', at_mb: Math.round(pos / 1048576) }); try { res.end(); } catch (e) {} done(); } }, WAIT_MS);
      return S.wait(function () { clearTimeout(t); pump(); });
    }
    var n = Math.floor(pos / SEG), last = Math.min(S.written, (n + 1) * SEG, end != null ? end + 1 : Infinity) - 1;
    reading = true;
    var one = rs = fs.createReadStream(S.seg(n), { start: pos - n * SEG, end: last - n * SEG });
    one.on('data', function (d) {
      pos += d.length; if (pos > S.maxRead) { S.maxRead = pos; S.check(); }
      if (!res.write(d)) { one.pause(); res.once('drain', function () { one.resume(); }); }
    });
    one.on('error', function () { reading = false; done(); try { res.destroy(); } catch (e) {} });
    one.on('end', function () { reading = false; if (rs === one) rs = null; pump(); });
  }
  pump();
}

/* /convert/<key>/movie.mkv|ts: plays a movie through the converter (ffmpeg) with its sound turned into one the TV
   plays, from time t, written to a spool so the TV's player can seek in it (or piped when asked). */
function stream(req, res, ALLOW, log, port, redact) {
  var m = /^\/convert\/([a-f0-9]{32})\/movie\.(mkv|ts)/.exec(req.url);
  if (!m || !sameText(m[1], KEY)) { res.writeHead(403, ALLOW); return res.end(); }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, ALLOW); return res.end(); }
  var fmt = m[2], q = query(req.url), t = Math.max(0, +q.t || 0), a = Math.max(0, Math.min(63, +q.a | 0)), pipe = q['in'] === 'pipe';
  if (!/^https?:\/\//i.test(q.u || '')) { res.writeHead(400, ALLOW); return res.end('not a web address'); }
  var rg = /bytes=(\d+)-(\d*)/.exec(req.headers.range || ''), from = rg ? +rg[1] : 0, upTo = rg && rg[2] !== '' ? +rg[2] : null;
  var dir = pipe ? '' : spoolDir();
  var h = Object.assign({ 'Content-Type': fmt === 'ts' ? 'video/mp2t' : 'video/x-matroska', 'Cache-Control': 'no-store', 'Accept-Ranges': dir ? 'bytes' : 'none' }, ALLOW);
  // &b=low|high, &n=1, &l=1: dialogue boost, night mode and even volume (fxChain).
  var fx = fxChain(q.b, q.n === '1', q.l === '1');
  var aac = q.ao === 'aac';                          // the sound as AAC (audioArgs)
  var stereo = q.st === '1';                         // two channels only (audioArgs)
  var key = [fmt, q.u, q.ua || '', t, a, q.c || '', q.dv || '', fx, aac ? 'aac' : '', stereo ? 'st' : ''].join('|');
  var S = session && session.key === key && !session.stopped ? session : null;
  log({ lv: 'info', event: 'convert request', range: req.headers.range || undefined, joins: S ? Math.round(S.written / 1048576) + ' MB converted' : undefined, method: req.method === 'HEAD' ? 'HEAD' : undefined });
  if (req.method === 'HEAD') { res.writeHead(200, h); return res.end(); }

  /* The start again of a session whose first bytes are gone (a live channel converting for a while, or a movie
     far in): TiviBro restarted after closing and asks for the beginning, which the spool no longer has.  That
     answered 416, and the channel played without its sound converted (issue #198).  A fresh conversion instead. */
  /* A movie's player that was reading far into the conversion a moment ago asking for byte 0 isn't starting over: it
     lost its place (mpegts resuming before its range had any bytes, Dec 22).  Starting again would begin at the
     movie's first time, not where it plays, and it ran dry.  Refused instead, so the player reconnects from where it
     is.  A player that left long ago, or one at the start, still gets a fresh conversion below. */
  if (S && dir && S.file && from === 0 && S.maxRead > 64 * 1048576 && (S.readers.length || Date.now() - (S.lastRead || 0) < 30000)) {
    log({ lv: 'warn', event: 'convert refused', why: 'byte 0 asked mid-movie (the player lost its place)', read_mb: Math.round(S.maxRead / 1048576) });
    res.writeHead(416, Object.assign({ 'Content-Range': 'bytes */' + S.written }, ALLOW)); return res.end();
  }
  if (S && dir && from === 0 && S.floor > 0 && req.method !== 'HEAD') {
    log({ lv: 'info', event: 'convert restart', why: 'the start was asked for again', had_mb: Math.round(S.written / 1048576) });
    S.stop('asked for from the start again'); S = null;
  }
  /* A live channel asked for from the start again, with nobody reading it (TiviBro closed and opened again within a
     minute, or the player reconnecting): the start of the spool is the past.  It played from where it was left, 15
     then 35 seconds behind live (issue #226).  A fresh conversion, at live.  (A second opener while one reads, or
     one in its first seconds, still joins.) */
  if (S && dir && !S.file && from === 0 && !S.readers.length && Date.now() - S.at > 8000) {
    log({ lv: 'info', event: 'convert restart', why: 'a live channel asked for again: live, not where it was left', had_mb: Math.round(S.written / 1048576) });
    S.stop('asked for again, live'); S = null;
  }
  // A later byte of the running conversion: from the spool.
  if (S && dir) {
    if (from < S.floor || (S.done && !S.stopped && from >= S.written)) { res.writeHead(416, Object.assign({ 'Content-Range': 'bytes */' + S.written }, ALLOW)); return res.end(); }
    var dl = dvLength(S, from, upTo);
    if (dl) { res.writeHead(dl.code, Object.assign({}, h, dl.h)); return serveFrom(S, req, res, from, log, upTo); }
    if (rg && from > 0) { var tot = S.total(); res.writeHead(206, Object.assign({ 'Content-Range': 'bytes ' + from + '-' + (tot - 1) + '/' + tot }, h)); }
    else res.writeHead(200, h);
    return serveFrom(S, req, res, from, log);
  }
  if (from > 0) { res.writeHead(416, Object.assign({ 'Content-Range': 'bytes */*' }, ALLOW)); return res.end(); }

  var bin = Ffmpeg.binary();
  if (!bin) { res.writeHead(409, ALLOW); return res.end('no converter'); }
  var input = pipe ? 'pipe:0' : inputFor(q.u, q.ua, port);
  if (!input) { res.writeHead(400, ALLOW); return res.end('not a web address'); }

  /* One at a time: this one replaces whatever was converting, and starts once that one's ffmpeg has gone (issue
     #435: zapping through four channels in 30 s with dialogue boost on had a new converter starting while the last
     was still closing, on a TV short of memory, and webOS closed TiviBro). */
  var before = [session && session.p, current && current.p];
  if (session) session.stop('replaced by a new conversion');
  if (current) current.stop('replaced by a new conversion');
  var gone = false;
  req.on('close', function () { gone = true; });
  afterExit(before, 1500, function () {
    if (gone) return log({ lv: 'info', event: 'convert not started', why: 'the player hung up while the last one closed' });
    begin();
  });
  /* The conversion itself: ffmpeg started with the arguments for this track and these effects, its output written to
     the spool (or piped), and the player's answer from it. */
  function begin() {
  if (dir) clearSpool(dir);
  // What the track is: from the probe, else as the app says (&c=dts&ch=6), else taken as 5.1 to convert.
  var info = probes[q.u + '|' + (q.ua || '')], track = info && info.audio[a];
  if (!track && /^[a-z0-9_]{1,20}$/i.test(q.c || '')) track = { codec: q.c.toLowerCase(), channels: Math.max(0, Math.min(16, +q.ch | 0)), rate: Math.max(0, Math.min(384000, +q.sr | 0)) };
  // &dv=81: the app wants profile 7 as 8.1 (a TV with Dolby Vision); only when the file is profile 7 and this converter can.
  var p81 = q.dv === '81' && !!(info && info.dv === 7 && P81);
  // A cropped Dolby Vision film going to the TV's player (MKV): its bars cleared, whatever brought it here.
  var dvCrop = !p81 && fmt === 'mkv' && !!(info && info.dvCrop);
  var list = args({ input: input, pipe: pipe, t: t, a: a, fmt: fmt, track: track, p81: p81, dvCrop: dvCrop, fx: fx, aac: aac, stereo: stereo, pace: !!(info && info.duration > 0), genpts: needsPts(info), live: fmt === 'ts' && !t && !pipe && !(info && info.duration > 0) });
  if (fx) log({ lv: 'info', event: 'convert dialogue boost', boost: q.b || '', night: q.n === '1', even: q.l === '1' });
  if (p81) log({ lv: 'info', event: 'convert dolby vision 7 to 8.1' });
  if (dvCrop) log({ lv: 'info', event: 'convert dolby vision bars cleared', size: info.w + 'x' + info.h });
  var p;
  try { p = spawn(bin, list); } catch (e) { res.writeHead(500, ALLOW); return res.end('could not start the converter'); }
  stats.started++;
  var choice = audioArgs(track, aac, stereo);
  // The guess at the size: the source's rate over what is left of it, with room to spare.
  var est = info && info.duration && info.kbps ? Math.round(Math.max(1, info.duration - t) * info.kbps * 125 * 1.25) + 64 * 1048576 : 0;
  var me;
  if (dir) {
    // The room left, as storage.js last measured it (df at most every 10 minutes: no wait for it here).
    var freeB = 0; try { var fm = require('./storage').info().freeMB; if (fm > 0) freeB = fm * 1048576; } catch (e) {}
    me = new Session({ key: key, dir: dir, p: p, est: est, log: log, dv: fmt === 'mkv' && !!(info && info.dv), file: !!(info && info.duration > 0) || q.f === '1',
      rate: info && info.kbps ? info.kbps * 125 : 0, freeB: freeB, mse: fmt === 'ts' && q.ow === '1' });
    log({ lv: 'info', event: 'convert spool', ahead_mb: Math.round(me.lim.ahead / 1048576), behind_mb: Math.round(me.lim.behind / 1048576), free_mb: Math.round(freeB / 1048576) });
    session = me;
  } else {
    me = { p: p, at: Date.now(), bytes: 0, speed: '', stopped: '' };
    me.stop = function (why) { if (!me.stopped) me.stopped = why; stopProc(p); if (current === me) current = null; try { res.end(); } catch (e) {} };
  }
  me.feeder = null; me.t = t;
  current = me;
  // A movie as MPEG-TS from a seek: where its picture starts (firstPts), read from the output as it goes past.
  if (fmt === 'ts' && t && !pipe) {
    me.pts = { buf: null, seen: 0, first: null };
    var onPts = function (d) { firstPts(me.pts, d); if (me.pts.first != null || me.pts.seen > 4194304) { p.stdout.removeListener('data', onPts); if (me.pts.first != null) log({ lv: 'info', event: 'convert picture starts', from_s: t, at_s: Math.round(me.pts.first * 1000) / 1000 }); } };
    p.stdout.on('data', onPts);
  }
  log({ lv: 'info', event: 'convert start', u: redact(q.u), from_s: t, a: a, fmt: fmt, from: track ? track.codec + ' ' + track.channels + 'ch' : 'not probed', to: fx ? (aac ? 'aac 192k' : 'ac3 224k') + ' stereo (sound effects)' : choice.out, nice: !!nice(), pipe: pipe, spool: !!dir, pid: p.pid });
  var errTail = '', lastLog = Date.now();
  p.stderr.on('data', function (d) {
    var s = String(d), sp = /speed=\s*([\d.]+)x/.exec(s.split(/\r|\n/).filter(function (l) { return /speed=/.test(l); }).pop() || '');
    if (sp) {
      me.speed = sp[1];
      // No rate from the probe (a live channel): bytes out over the media time converted, once ten seconds are in.
      var tm = /time=\s*(\d+):(\d+):([\d.]+)/.exec(s), secs = tm ? +tm[1] * 3600 + +tm[2] * 60 + +tm[3] : 0;
      if (me.rate && !me.rated && !(info && info.kbps) && secs >= 10 && me.bytes > 0) { me.rated = true; me.rate(me.bytes / secs); log({ lv: 'info', event: 'convert spool', rate_mbps: Math.round(me.bytes / secs / 125000), ahead_mb: Math.round(me.lim.ahead / 1048576), behind_mb: Math.round(me.lim.behind / 1048576) }); }
      if (Date.now() - lastLog > 30000) { lastLog = Date.now(); log({ lv: 'info', event: 'convert speed', speed: me.speed + 'x', mb: Math.round(me.bytes / 1048576) }); }
    }
    errTail = (errTail + s.replace(/[^\n]*speed=[^\r\n]*[\r\n]?/g, '')).slice(-1500);
  });
  p.on('error', function (e) { me.stopped = me.stopped || 'could not start: ' + (e.code || e.message); try { res.destroy(); } catch (x) {} });
  p.stdin.on('error', function () {});
  if (pipe) me.feeder = feed(q.u, q.ua, p.stdin, function (e) { log({ lv: 'warn', event: 'convert input failed', e: e.message }); stopProc(p); }, 5);
  p.on('exit', function (code, sig) {
    if (me.feeder) me.feeder.abort();
    var ok = !me.stopped && code === 0, rec = { lv: ok || me.stopped ? 'info' : 'error', event: ok ? 'convert done' : me.stopped ? 'convert stopped' : 'convert failed',
      why: me.stopped || undefined, code: code, signal: sig || undefined, s: Math.round((Date.now() - me.at) / 1000), mb: Math.round(me.bytes / 1048576 * 10) / 10, speed: me.speed ? me.speed + 'x' : undefined };
    if (!ok && !me.stopped) { stats.failed++; rec.e = errTail.trim().split('\n').slice(-3).join(' | ').slice(0, 500); }
    // Killed by the system for a call it doesn't allow (SIGSYS): it will be every time on this box (Ffmpeg.blocked).
    if (!ok && !me.stopped && sig === 'SIGSYS') Ffmpeg.blocked('this box\'s system stops the audio converter (SIGSYS)');
    if (!dir && current === me) current = null;
    log(rec);
  });
  var dl0 = dvLength(dir ? me : null, 0, null);
  if (dl0) { log({ lv: 'info', event: 'convert dolby vision length', mb: Math.round(dl0.h['Content-Length'] / 1048576) }); res.writeHead(200, Object.assign({}, h, dl0.h)); }
  else res.writeHead(200, h);
  if (dir) return serveFrom(me, req, res, 0, log);
  p.stdout.on('data', function (d) { me.bytes += d.length; });
  p.stdout.pipe(res);                                 // backpressure: a slow player pauses ffmpeg
  // The player hung up (seek, stop, another movie): stop converting at once.
  res.on('close', function () { if (!me.stopped && !res.finished) me.stop('the player closed the connection'); });
  req.on('close', function () { if (!me.stopped && !res.finished) me.stop('the player closed the connection'); });
  }
}

// Whether a child process is still running.
function alive(p) { return !!p && (p.exitCode === null || p.exitCode === undefined) && !p.signalCode; }
/* Calls cb once these processes have exited, or after ms (those still running then are killed outright). */
function afterExit(procs, ms, cb) {
  var left = procs.filter(alive), called = false;
  if (!left.length) return cb();
  function go() { if (called) return; called = true; clearTimeout(t); left.forEach(function (p) { if (alive(p)) { try { p.kill('SIGKILL'); } catch (e) {} } }); cb(); }
  var t = setTimeout(go, ms);
  left.forEach(function (p) { p.once('exit', function () { if (!left.some(alive)) go(); }); });
}

function busy() { return current ? { pid: current.p.pid, since: current.at, speed: current.speed, bytes: current.bytes } : null; }
// Tests: the spool's sizes.
function _limits(rate, freeB, mse) { return spoolLimits(rate, freeB, mse); }
function _sizes(seg, ahead, behind, idle, wait) { SEG = seg; AHEAD = ahead; BEHIND = behind; if (idle) IDLE_MS = idle; if (wait) WAIT_MS = wait; }

/* Another live channel asked for while a live conversion nobody reads is still running (its idle wait): that one
   stops now, so a server with one tuner lets it go (issue #630).  keep: text of the new channel's address; a
   conversion of that same channel (its own ffmpeg asking) is left alone. */
function dropIdleLive(keep, log) {
  var S = session;
  if (!S || S.stopped || S.file || S.readers.length || (keep && S.key.indexOf(keep) >= 0)) return false;
  if (log) log({ lv: 'info', event: 'convert stopped', why: 'another live channel asked for' });
  S.stop('another live channel asked for');
  return true;
}

module.exports = { dropIdleLive: dropIdleLive, firstPts: firstPts, parseProbe: parseProbe, args: args, _cropped: cropped, _needsPts: needsPts, audioArgs: audioArgs, fxChain: fxChain, inputFor: inputFor, isStream: isStream, stream: stream, control: control,
  busy: busy, stats: stats, _sizes: _sizes, _afterExit: afterExit, _limits: _limits, _dvLength: dvLength, get session() { return session; }, get key() { return KEY; }, _forget: function () { probes = {}; probeOrder = []; } };
