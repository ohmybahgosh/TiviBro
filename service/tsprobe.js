/* A look at a live MPEG-TS channel's timing as it passes through the helper, for the log (issue #346: some HEVC
   channels leave a hole in the picture about every ten seconds on TiviBro's own player, never on the TV's).  It only
   reads the packets going by, never changes them: which streams there are, and for the picture and the sound the
   jumps in their timestamps, packets lost on the way (continuity counter), the provider's own discontinuity marks
   and how far apart the keyframes are.  A line goes to the helper's log 30 s into a channel and once more a
   minute later, so a report from the TV says what the stream itself does at each hole.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';

var PKT = 188, FIRST_MS = 30000, EVERY_MS = 60000, LINES = 2;
// stream_type -> name: the pictures and sounds TiviBro meets.
var VIDEO = { 0x1b: 'h264', 0x24: 'hevc', 0x02: 'mpeg2', 0x10: 'mpeg4' };
var AUDIO = { 0x0f: 'aac', 0x11: 'latm', 0x81: 'ac3', 0x87: 'eac3', 0x03: 'mp3', 0x04: 'mp3', 0x06: 'private' };

/* A 33-bit timestamp from its 5 bytes, in seconds (no 32-bit bit operations on the top bits). */
function ts90(b, i) {
  var hi = (b[i] >> 1) & 7, lo = (b[i + 1] * 4194304) + ((b[i + 2] >> 1) * 32768) + (b[i + 3] * 128) + (b[i + 4] >> 1);
  return (hi * 1073741824 + lo) / 90000;
}

/* One stream's numbers since the last line: its timestamps' jumps, lost packets, marks and keyframes. */
function track(kind, name) {
  return { kind: kind, name: name, cc: -1, last: -1, base: -1, pes: 0, gaps: [], back: 0, backs: [], lost: 0, disc: 0, keys: [], noPts: 0 };
}

/* Watches one channel's packets; log(entry) receives the lines.  id: what names the channel in the log (its stream
   number, never the address). */
function TsProbe(id, log) {
  this.id = id; this.log = log; this.t0 = Date.now(); this.next = this.t0 + FIRST_MS; this.lines = 0;
  this.carry = null; this.pmt = -1; this.pids = {}; this.done = false;
}

/* Reads a chunk of aligned packets (what tssync.js passes on); whatever is left over waits for the next chunk. */
TsProbe.prototype.push = function (chunk) {
  if (this.done) return;
  var b = this.carry ? Buffer.concat([this.carry, chunk]) : chunk, i = 0;
  for (; i + PKT <= b.length; i += PKT) if (b[i] === 0x47) this.packet(b, i);
  this.carry = i < b.length ? b.slice(i) : null;
  if (Date.now() >= this.next) this.say();
};

/* One packet: the tables that say which streams there are, then the streams' own packets. */
TsProbe.prototype.packet = function (b, i) {
  var pid = ((b[i + 1] & 0x1f) << 8) | b[i + 2], pusi = b[i + 1] & 0x40, afc = (b[i + 3] >> 4) & 3, cc = b[i + 3] & 15;
  var p = i + 4, disc = false, rai = false;
  if (afc & 2) { var al = b[i + 4]; if (al > 0) { disc = !!(b[i + 5] & 0x80); rai = !!(b[i + 5] & 0x40); } p += 1 + al; }
  if (!(afc & 1) || p >= i + PKT) { if (this.pids[pid] && disc) this.pids[pid].disc++; return; }
  if (pid === 0 && pusi) return this.pat(b, p + 1 + b[p], i + PKT);
  if (pid === this.pmt && pusi) return this.table(b, p + 1 + b[p], i + PKT);
  var s = this.pids[pid];
  if (!s) return;
  // A packet missing on the way: the counter skips (one repeat is allowed, as the standard says).
  if (s.cc >= 0 && cc !== ((s.cc + 1) & 15) && cc !== s.cc && !disc) s.lost++;
  s.cc = cc;
  if (disc) s.disc++;
  if (rai && s.kind === 'v') s.keyNext = true;
  if (pusi) this.pes(s, b, p, i + PKT);
  else if (s.scan) this.hevcMore(s, b, p, i + PKT);
};

// The PAT: where the first programme's table (PMT) is.
TsProbe.prototype.pat = function (b, p, end) {
  if (p + 12 > end) return;
  var len = ((b[p + 1] & 0x0f) << 8) | b[p + 2];
  for (var q = p + 8; q + 4 <= Math.min(p + 3 + len - 4, end); q += 4) {
    var prog = (b[q] << 8) | b[q + 1];
    if (prog !== 0) { this.pmt = ((b[q + 2] & 0x1f) << 8) | b[q + 3]; return; }
  }
};

// The PMT: each stream's kind and number, the first picture and the first sound kept.
TsProbe.prototype.table = function (b, p, end) {
  if (p + 12 > end) return;
  var len = ((b[p + 1] & 0x0f) << 8) | b[p + 2], info = ((b[p + 10] & 0x0f) << 8) | b[p + 11];
  var q = p + 12 + info, stop = Math.min(p + 3 + len - 4, end), haveV = false, haveA = false, k;
  for (k in this.pids) { if (this.pids[k].kind === 'v') haveV = true; else haveA = true; }
  for (; q + 5 <= stop; ) {
    var type = b[q], pid = ((b[q + 1] & 0x1f) << 8) | b[q + 2], el = ((b[q + 3] & 0x0f) << 8) | b[q + 4];
    if (!this.pids[pid]) {
      if (VIDEO[type] && !haveV) { this.pids[pid] = track('v', VIDEO[type]); haveV = true; }
      else if (AUDIO[type] && !haveA) { this.pids[pid] = track('a', AUDIO[type]); haveA = true; }
    }
    q += 5 + el;
  }
};

/* The start of a picture or sound packet (PES): its timestamp (DTS for the picture when there is one), checked
   against the one before.  A picture more than 0.3 s on from the last, or a sound more than 0.5 s on, is a gap;
   going back at all (the sound: by more than 10 ms), a jump back (the browser's player drops pictures up to the next keyframe after one,
   which would leave a hole where the TV's own player plays on).  Both are listed as where+size in seconds. */
TsProbe.prototype.pes = function (s, b, p, end) {
  if (b[p] !== 0 || b[p + 1] !== 0 || b[p + 2] !== 1) return;
  var flags = b[p + 7] >> 6;
  if (!(flags & 2)) { s.noPts++; return; }
  var t = (flags === 3 && s.kind === 'v') ? ts90(b, p + 14) : ts90(b, p + 9);
  if (s.base < 0) s.base = t;
  if (s.keyNext) { s.keys.push(t); s.keyNext = false; }
  if (s.name === 'hevc') this.hevc(s, b, p, end, flags === 3 ? ts90(b, p + 9) : t, flags === 3 ? ts90(b, p + 9) - t : 0);
  if (s.last >= 0) {
    var d = t - s.last;
    if (d > (s.kind === 'v' ? 0.3 : 0.5) && d < 3600) { s.gaps.n = (s.gaps.n || s.gaps.length) + 1; if (s.gaps.length < 5) s.gaps.push((s.last - s.base).toFixed(2) + '+' + d.toFixed(2)); }
    else if (d < (s.kind === 'v' ? 0 : -0.01) && d > -3600) { s.back++; if (s.backs.length < 5) s.backs.push((s.last - s.base).toFixed(2) + d.toFixed(2)); }
  }
  s.last = t;
  s.pes++;
};

/* HEVC pictures (issue #346: holes just before every keyframe in the browser's player, never in the TV's own): which
   kind of keyframe the channel sends (IDR, or CRA: an "open GOP", whose leading pictures are decoded after the keyframe
   but shown before it), how many leading pictures follow each one and how far before the keyframe they're shown, and
   how far pictures are reordered (PTS minus DTS).  Read from the first packet of each picture: its first slice's NAL
   unit type. */
TsProbe.prototype.hevc = function (s, b, p, end, pts, reorder) {
  var h = s.h || (s.h = { idr: 0, cra: 0, irapPts: -1, lead: 0, leadMax: 0, spanMax: 0, reorder: 0, other: 0 });
  if (reorder > h.reorder && reorder < 10) h.reorder = reorder;
  s.scan = { pts: pts, tail: null, left: 40 };         // up to 40 packets (7 KB): a keyframe's parameter sets and SEI come first
  this.hevcMore(s, b, p + 9 + b[p + 8], end);
};
// Looks for the picture's first slice in this packet's payload (with the last bytes of the one before, for a start
// code split between packets); when found, the picture is counted (hevcPic).
TsProbe.prototype.hevcMore = function (s, b, p, end) {
  var sc = s.scan;
  if (!sc || p >= end) return;
  var buf = sc.tail ? Buffer.concat([sc.tail, b.slice(p, end)]) : b.slice(p, end);
  for (var q = 0; q + 3 < buf.length; q++) {
    if (buf[q] !== 0 || buf[q + 1] !== 0 || buf[q + 2] !== 1) continue;
    var nt = (buf[q + 3] >> 1) & 63;
    if (nt < 32) { s.scan = null; return this.hevcPic(s.h, nt, sc.pts); }
  }
  sc.tail = buf.slice(Math.max(0, buf.length - 3));
  if (--sc.left <= 0) s.scan = null;
};
// One picture of type nt: a keyframe, a leading picture of the last one, or another picture.
TsProbe.prototype.hevcPic = function (h, nt, pts) {
  if (nt >= 16 && nt <= 21) {                   // a keyframe (IRAP): 19 and 20 IDR, 21 CRA, 16 to 18 BLA
    if (nt === 19 || nt === 20) h.idr++; else if (nt === 21) h.cra++; else h.other++;
    h.irapPts = pts; h.lead = 0; h.inLead = true;
    return;
  }
  if (h.inLead && nt >= 6 && nt <= 9) {         // RADL (6, 7) and RASL (8, 9): leading pictures, shown before the keyframe
    h.lead++;
    if (h.lead > h.leadMax) h.leadMax = h.lead;
    var span = h.irapPts - pts;
    if (span > h.spanMax && span < 10) h.spanMax = span;
    return;
  }
  h.inLead = false;
};

/* The log line, and the numbers started over for the next one.  Per track (v for the picture, a for the sound): the
   codec, how many packets and what went wrong; vg/ag the gaps and vb/ab the steps back, as where+size.  The report
   shows each field up to 120 characters, so five of each at most. */
TsProbe.prototype.say = function () {
  var e = { lv: 'info', event: 'stream timing', ch: this.id, secs: Math.round((Date.now() - this.t0) / 1000) }, k, s, any = false;
  for (k in this.pids) {
    s = this.pids[k]; any = true;
    var key = s.keys.length > 1 ? ((s.keys[s.keys.length - 1] - s.keys[0]) / (s.keys.length - 1)).toFixed(1) : '';
    e[s.kind] = s.name + ' ' + s.pes + ' pes, ' + (s.gaps.n || s.gaps.length) + ' gaps, ' + s.back + ' back, ' + s.lost + ' lost' +
      (s.disc ? ', ' + s.disc + ' marked' : '') + (s.noPts ? ', ' + s.noPts + ' without time' : '') + (key ? ', keyframe every ' + key + 's' : '');
    if (s.gaps.length) e[s.kind + 'g'] = s.gaps.join(' ');
    if (s.backs.length) e[s.kind + 'b'] = s.backs.join(' ');
    if (s.h) {
      var h = s.h;
      e.vk = 'keyframes ' + (h.cra ? h.cra + ' CRA (open GOP)' : '') + (h.cra && h.idr ? ', ' : '') + (h.idr ? h.idr + ' IDR' : '') + (h.other ? ', ' + h.other + ' other' : '') +
        (h.leadMax ? ', up to ' + h.leadMax + ' leading pictures shown up to ' + h.spanMax.toFixed(2) + 's before one' : ', no leading pictures') + ', reordered up to ' + h.reorder.toFixed(2) + 's';
      s.h = { idr: 0, cra: 0, irapPts: -1, lead: 0, leadMax: 0, spanMax: 0, reorder: 0, other: 0 };
    }
    s.gaps = []; s.back = 0; s.backs = []; s.lost = 0; s.disc = 0; s.keys = []; s.noPts = 0; s.pes = 0;
  }
  if (any && this.log) { try { this.log(e); } catch (x) {} }
  this.next = Date.now() + EVERY_MS;
  if (++this.lines >= LINES || !any) this.done = true;
};

module.exports = { TsProbe: TsProbe, _ts90: ts90 };
