/* Big guides, read and kept by the helper instead of the app.
   webOS closes an app that passes roughly 500 MB, and a full XMLTV guide on top of a provider's can
   take more than that while it is parsed (a 64 MB iptv-epg.org file did on a 2 GB C2).  The helper is
   a separate process, so here the guide is streamed, trimmed to the playlist's channels and the
   time window, and written to the TV's storage.  The app then reads back only:
     titles   every programme's start, end and title (small: search, the watchlist and the grid),
     desc     one channel's descriptions when it shows them,
     meta     the guide's channel list, icons, name matches and how each source went.
   The matching is the same as the app's worker (epg.js workerMain): guide ids, names, and for the
   public guide pass (pubepg.js) call signs and names by country.  Keep the two in step.

   Routes (on the relay, 127.0.0.1 only):
     POST /guide/load            { pl, kind: 'main'|'pub', sig, msg }   starts a load (replaces one running)
     GET  /guide/status?pl&kind  progress, or what is stored
     GET  /guide/meta?pl&kind    GET /guide/titles?pl&kind    GET /guide/desc?pl&kind&id
     GET  /guide/find?pl&kind&q=["words"]&max   programmes whose description has one of the words
   Downloads go through the relay itself (msg.sources[].url are relay addresses with /unz/<id>), so
   custom User-Agents, unzipping, the DNS cache and the lenient parser all apply.
   Plain ES5 and callbacks for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
var StringDecoder = require('string_decoder').StringDecoder;
var Unzip = require('./unzip');
var PubEpg = (function () {
  try { return require('./editor/pubepg.js'); } catch (e) {}
  try { return require('../app/js/pubepg.js'); } catch (e2) {}            // the dev relay, from the repository
  return null;
})();

var NB = 32;                       // bucket files while parsing (programmes grouped by channel later)
var DESC_MAX = 1000;

// Same as Epg.norm in app/js/epg.js (tests compare them).
function norm(s) {
  // Accents off first ("TVCOM MACEIÓ" is the guide's "TVCom Maceio"): the letters outside a-z would go next.
  var t = String(s || '').toLowerCase().replace(/ß/g, 'ss');
  if (t.normalize) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /* Letters of other scripts stay (issue #370: "НТВ +4" and "ТНТ4" both came out as "4" and shared a guide;
     "CineMan Комедия" and "CineMan Ужасы" were both "cineman"): Greek, Cyrillic, Hebrew, Arabic, the Indian
     scripts, Thai, Hangul, kana and CJK.  A time shift "+4" says "plus4", so "ITV +1" is not "ITV1". */
  return t
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\+(?=\d)/g, 'plus')
    .replace(/\b(hd|fhd|uhd|4k|sd|hevc|h265|raw|east|west|backup|us|usa|uk|ca)\b/g, ' ')
    .replace(/[^a-z0-9\u0370-\u03ff\u0400-\u052f\u0590-\u05ff\u0600-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, '');
}
// Same as claimKey in app/js/epg.js.
/* Which guide channel a name key belongs to (issue #370).  A channel's first name takes a key as before (the first
   channel with it keeps it).  Its other names take only keys nobody has, and a key two channels both give as another
   name goes to neither: better no guide, to assign by hand, than another channel's programmes.  Returns whether id
   took it. */
function claimKey(matches, aliasBy, kx, id, alias) {
  var by = Object.prototype.hasOwnProperty.call(aliasBy, kx) ? aliasBy[kx] : null;
  if (!alias) {
    if (matches[kx] && by === null) return false;
    delete aliasBy[kx]; matches[kx] = id; return true;
  }
  if (by === null) {
    if (matches[kx]) return false;
    aliasBy[kx] = id; matches[kx] = id; return true;
  }
  if (by !== id) matches[kx] = false;
  return false;
}
// Same as unprefixed in app/js/epg.js: a name without its provider's prefix, the second key (issue #131).
function unprefixed(s) {
  var m = /^\s*[A-Z0-9][A-Z0-9+&._-]{0,7}\s*[:|]\s*(\S.*)$/.exec(String(s || ''));       // a short capitals tag, not "Mr. Bean: The Show"
  // "NBA: Game 1" and "NHL: Game 1" are not the same channel: an event's number alone is no name.
  return m && !/^(event|game|ppv|match|live|channel|ch|stream|feed)\W*\d*\W*$/i.test(m[1]) ? m[1] : '';
}
// Same as tagCountry in app/js/epg.js: the country in front of a name, lowercase, or ''.
function tagCountry(s) {
  var m = /^\s*([A-Z]{2})\s*[:|]/.exec(String(s || ''));
  return m ? m[1].toLowerCase() : '';
}
// Same as regional in app/js/epg.js.
/* A regional version's broadcaster ("NDR Fernsehen HH", "MDR Sachsen", "ORF 2 Wien", "BBC One Scotland"), as a
   third key: they share most of their programmes, so a guide with only one of them fills the others, tried only
   when the whole name and the name without its prefix find nothing (issue #131). */
function regional(s) {
  var u = String(unprefixed(s) || s || '');
  if (typeof u.normalize === 'function') u = u.normalize('NFD').replace(/[̀-ͯ]/g, '');
  var n = norm(u.replace(/ß/g, 'ss')), m = /^(ndr|mdr|br|swr|wdr|rbb|orf2|bbcone|bbctwo|bbc1|bbc2)(fernsehen|tv|television)?([a-z0-9]*)$/.exec(n);
  if (!m) return '';
  var b = m[1] === 'bbc1' ? 'bbcone' : m[1] === 'bbc2' ? 'bbctwo' : m[1], r = m[3];
  if (r && b.indexOf('bbc') !== 0 && !/^(hh|hamburg|mv|mecklenburgvorpommern|sh|schleswigholstein|nds|ni|niedersachsen|sachsen|sachsenanhalt|sa|thuringen|thueringen|th|nord|sud|sued|nordbayern|sudbayern|suedbayern|bw|badenwurttemberg|badenwuerttemberg|rp|rlp|rheinlandpfalz|koln|koeln|aachen|bielefeld|dortmund|duisburg|dusseldorf|duesseldorf|essen|munster|muenster|siegen|wuppertal|bonn|berlin|brandenburg|w|wien|n|noe|niederosterreich|niederoesterreich|b|burgenland|o|oo|oberosterreich|oberoesterreich|s|salzburg|t|tirol|v|vorarlberg|k|karnten|kaernten|st|stmk|steiermark)$/.test(r)) return '';
  return '^' + b;
}
/* A public guide whose times are hours off (epg.pw's US file, Nov 2026: every time 8 hours late, though marked
   +0000) is left out, so the next source fills those channels.  Titles that say their own time ("7 News at
   4:30am") give how far each start is from that time; in a country's guide most must come out at one of its
   time zones (a US channel: 4 to 10 hours before UTC).  Countries not listed aren't checked. */
var ZONES = { US: [-10, -4], CA: [-8, -3.5], MX: [-8, -5], GB: [0, 1], IE: [0, 1], AU: [8, 11], NZ: [12, 13], IN: [5.5, 5.5], PH: [8, 8], ZA: [2, 2] };
// Only a title that ends with its time ("7 News at 4:30am"): "Next game ... at 10:00PM EST" is about another time.
var SAID = /\b(?:at|@)\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s?m\.?\s*$/i;
// The hours between a programme's start (UTC) and the time its title says, 0 to 24, or -1 when it says none.
function saidGap(title, start) {
  var m = SAID.exec(title || '');
  if (!m || +m[1] < 1 || +m[1] > 12) return -1;
  var said = ((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)) * 60 + (+m[2] || 0), d = new Date(start), utc = d.getUTCHours() * 60 + d.getUTCMinutes();
  return (((utc - said) % 1440) + 1440) % 1440 / 60;
}
/* From a source's gaps: the hours it is off when most of its gaps fit none of the country's time zones (more than
   an hour from every one), else 0.  Too few titles say a time (under 20): 0, not judged. */
function hoursOff(gaps, cc) {
  var z = ZONES[cc === 'UK' ? 'GB' : cc];
  if (!z || gaps.length < 20) return 0;
  function fits(g) { for (var tz = z[0]; tz <= z[1]; tz += 0.5) { var want = ((-tz % 24) + 24) % 24, dd = Math.abs(g - want); if (Math.min(dd, 24 - dd) <= 1) return true; } return false; }
  var bad = gaps.filter(function (g) { return !fits(g); });
  if (bad.length < gaps.length * 0.6) return 0;
  var mid = ((z[0] + z[1]) / 2), want = ((-mid % 24) + 24) % 24, at = {};
  bad.forEach(function (g) { var k = Math.round(g); at[k] = (at[k] || 0) + 1; });
  var top = Object.keys(at).sort(function (a, b) { return at[b] - at[a]; })[0], off = +top - want;
  if (off > 12) off -= 24; if (off < -12) off += 24;
  return Math.round(off) || (off < 0 ? -1 : 1);
}

function ts(s) {
  var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/.exec(s || '');
  if (!m) return 0;
  var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  if (m[7]) { var sign = m[7][0] === '-' ? -1 : 1; t -= sign * ((+m[7].slice(1, 3)) * 60 + (+m[7].slice(3, 5))) * 60000; }
  return t;
}
function unesc(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, function (a, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&#(\d+);/g, function (a, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, '&');
}
/* What the guide says about a programme, in a few letters after its title in titles.tsv:
     its kind  m movie (with its year from <date>: "m2011"), s sports, n news, c kids, d documentary,
               from its <category>, for the guide's colours (Settings > Guide);
     !         <new/>: a new episode;
     ~S2 E5    its season and episode, from <episode-num> (onscreen, or xmltv_ns counted from 0), else from
               the start of <desc> ("S04 E07 …"),
     ^         a sports programme shown before (<previously-shown>, not <new/> or <live/>): a game's replay,
   "m2011", "s!~S1 E3", "s^" or "" (nothing to say).  app/js/epg.js progFlag() makes the same from the same XML
   (tests/unit/progflag.test.js) and readFlag() reads it back. */
var MOVIE_CAT = /<category[^>]*>\s*(?:(?:tv |feature )?(?:movies?|films?)|spielfilm|película|cine|kino)\s*<\/category>/i;
var KINDS = [
  ['s', /\b(sports?|football|soccer|basketball|baseball|hockey|tennis|golf|rugby|cricket|boxing|wrestling|mma|ufc|motorsports?|racing|nfl|nba|nhl|mlb|deportes?|f[uú]tbol|futebol|esportes?|calcio)\b/],
  ['n', /\b(news|noticias|not[ií]cias|noticiero|nachrichten|informativos?|current affairs|weather)\b/],
  ['c', /\b(children|childrens|child|kids|infantil|infantiles|animation|animated|cartoons?|jeunesse|kinder)\b/],
  ['d', /\b(documentar(?:y|ies)|documental|document[aá]rio|documentaire|dokumentation|nature|history|science)\b/]
];
function episodeOf(body) {
  var on = /<episode-num[^>]*system="onscreen"[^>]*>\s*([^<]*?)\s*<\/episode-num>/i.exec(body);
  if (on) {
    var se = /S\s*(\d{1,4})\s*[.:\-]?\s*E\s*(\d{1,5})/i.exec(on[1]);
    if (se) return 'S' + +se[1] + ' E' + +se[2];
    var eo = /^(?:E|Ep\.?\s*)?(\d{1,5})$/i.exec(on[1]);
    if (eo) return 'E' + +eo[1];
  }
  var ns = /<episode-num[^>]*system="xmltv_ns"[^>]*>\s*([^<]*?)\s*<\/episode-num>/i.exec(body);
  if (ns) {
    var p = ns[1].split('.'), sn = parseInt(p[0], 10), en = parseInt(p[1], 10);
    if (!isNaN(en)) return (isNaN(sn) ? '' : 'S' + (sn + 1) + ' ') + 'E' + (en + 1);
  }
  // No <episode-num>: some guides start the description with it ("S04 E07 Love That Lets Go Lilly finally…").
  var d = DESC_SE.exec(body);
  return d ? 'S' + +d[1] + ' E' + +d[2] : '';
}
/* A game whose two sides are only in the sub-title ("College Football", "Dartmouth at Princeton"):
   into the title, so it reads as the game and My teams finds it (app/js/epg.js has the same). */
var GAME_T = /football|basketball|hockey|baseball|soccer|\bncaa|\bnfl\b|\bnba\b|\bnhl\b|\bmlb\b|\bmls\b/i, GAME_SUB = /\s(?:at|vs\.?|v\.?|versus)\s|@/i;
function withSub(t, block) {
  if (!t || !GAME_T.test(t) || block.indexOf('<sub-title') < 0) return t;
  var st = /<sub-title[^>]*>([\s\S]*?)<\/sub-title>/.exec(block);
  st = st ? unesc(st[1]).replace(/\s+/g, ' ').trim() : '';
  if (!st || st.length > 80 || !GAME_SUB.test(' ' + st + ' ') || t.indexOf(st) >= 0) return t;
  var m = /^([\s\S]*?)(\s*\[[^\]]*\]\s*)?$/.exec(t);
  return m[1] + ': ' + st + (m[2] || '');
}
var DESC_SE = /<desc[^>]*>\s*(?:<!\[CDATA\[)?\s*S(\d{1,3})\s*[.:\-]?\s*E(\d{1,4})\b/i;
function movieFlag(body) {
  var k = '', y = null;
  if (MOVIE_CAT.test(body)) { k = 'm'; y = /<date[^>]*>\s*((?:19|20)\d\d)\s*<\/date>/.exec(body); }
  else {
    var cats = '', re = /<category[^>]*>([^<]*)<\/category>/gi, m;
    while ((m = re.exec(body))) cats += ' ' + m[1].toLowerCase();
    for (var i = 0; cats && i < KINDS.length; i++) if (KINDS[i][1].test(cats)) { k = KINDS[i][0]; break; }
  }
  var ep = episodeOf(body);
  return k + (y ? y[1] : '') + (/<new\s*\/?>/i.test(body) ? '!' : '') + (k === 's' && /<previously-shown\b/i.test(body) && !/<(?:new|live)\s*\/?>/i.test(body) ? '^' : '') + (ep ? '~' + ep : '');
}
/* A string kept past the piece of the file it came from, as a copy of its own.  A regex match is a slice that keeps
   the whole piece it was cut from alive (V8 sliced strings, 13 characters and longer): a few titles and channel ids
   kept from every piece held most of a big guide in memory (issues #448 and #471: the helper grew past 190 MB on a
   1 GB TV reading the provider's guide and a 125,000-programme source, and webOS closed TiviBro). */
function own(s) {
  s = String(s);
  return s.length < 13 ? s : Buffer.from(s, 'utf8').toString('utf8');   // Buffer.from on Node 0.12: compat.js
}
function flat(s) { return String(s || '').replace(/[\t\r\n]+/g, ' '); }

/* ---------- where the guide lives ---------- */
var ROOT = null;
function mkdir(d) { try { fs.mkdirSync(d); } catch (e) { if (e.code !== 'EEXIST') throw e; } }
function root() {
  if (ROOT) return ROOT;
  // With the rest of TiviBro's data (storage.js), which an update keeps: the helper's own folder is
  // replaced by every update, and the guide went with it.  /tmp is memory, so it comes last.
  var kept = null;
  try { var S = require('./storage'); if (!S.memory()) kept = S.sub('guide'); } catch (e) {}
  var tries = [process.env.TIVIBRO_GUIDE_DIR, kept, path.join(__dirname, 'guide-data'), path.join(os.tmpdir(), 'tivibro-guide')];
  for (var i = 0; i < tries.length; i++) {
    var d = tries[i];
    if (!d) continue;
    try { mkdir(d); var t = path.join(d, '.w'); fs.writeFileSync(t, '1'); fs.unlinkSync(t); ROOT = d; return d; } catch (e) {}
  }
  throw new Error('no place to keep the guide');
}
function rmdir(d) {
  try { fs.readdirSync(d).forEach(function (f) { try { fs.unlinkSync(path.join(d, f)); } catch (e) {} }); fs.rmdirSync(d); } catch (e) {}
}
function keyOf(pl, kind) { return String(pl || 'p').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) + '-' + (kind === 'pub' ? 'pub' : 'main'); }
function dirOf(k) { return path.join(root(), k); }
function readMeta(k) { try { return JSON.parse(fs.readFileSync(path.join(dirOf(k), 'meta.json'), 'utf8')); } catch (e) { return null; } }

/* ---------- one load ---------- */
var jobs = {}, descIdx = {}, idxUsed = {};
/* A guide's description index (channel id -> where its descriptions are in desc.json), read when a description is
   asked for.  It was kept for good: on a big list with several guides, a few MB of small objects in the helper's
   memory all day on 1 GB TVs (issue #244).  Let go 2 minutes after its last use; reading it again is quick. */
function loadIdx(k) {
  try { descIdx[k] = JSON.parse(fs.readFileSync(path.join(dirOf(k), 'desc.idx'), 'utf8')); } catch (e) { return null; }
  idxUsed[k] = Date.now();
  return descIdx[k];
}
setInterval(function () {
  var now = Date.now();
  Object.keys(descIdx).forEach(function (k) { if (now - (idxUsed[k] || 0) > 120000) { delete descIdx[k]; delete idxUsed[k]; } });
}, 60000).unref();
// What this keeps in memory now, for the helper's own record (service.js lagDoing).
function held() { return Object.keys(descIdx).length; }

/* Downloads and reads one playlist's guide sources in the background (body.msg.sources), into the helper's guide
   index for that playlist and kind.  A newer start for the same playlist cancels this one.  Progress is in jobs[k]
   for /guide/status. */
function start(body, log) {
  var k = keyOf(body.pl, body.kind), old = jobs[k];
  if (old && old.cancel) old.cancel();
  var d = body.msg || {}, pub = !!d.pub;
  var job = jobs[k] = { k: k, sig: body.sig, phase: 'download', src: 1, of: (d.sources || []).length, host: '', bytes: 0, total: 0, est: false, programmes: 0, channels: 0, started: Date.now() };
  var stopped = false, current = null;
  job.cancel = function () { stopped = true; if (current) { try { current.abort(); } catch (e) {} } };

  var tmp = path.join(root(), k + '.tmp');
  rmdir(tmp); mkdir(tmp);
  var buckets = [], waiting = 0, onDrained = null;
  function bucketStream(b) {
    var w = fs.createWriteStream(path.join(tmp, 'b' + b));
    w.full = false;
    w.on('drain', function () { if (!w.full) return; w.full = false; waiting--; if (!waiting && onDrained) { var f = onDrained; onDrained = null; f(); } });
    w.on('error', function (e) { fail(e); });
    return w;
  }
  for (var b = 0; b < NB; b++) buckets.push(bucketStream(b));

  // What to keep (as in the worker).
  var want = {}, names = d.names || {}, from = d.from, to = d.to, past = d.past || {}, recent = d.recent || from;
  (d.ids || []).forEach(function (i) { want[i] = 1; });
  var since = {};
  function sinceOf(id) { var v = since[id]; if (v === undefined) v = since[id] = past[id] ? Math.max(from, Date.now() - past[id] * 86400e3) : recent; return v; }
  var idx = {}, ids = [], firstSrc = [], count = [];
  var icons = {}, chans = [], matches = {}, aliasBy = {}, report = [], total = 0;
  var pk = d.pk || {}, best = {}, claimed = {}, pubMatch = {}, pubWant = {};
  (d.pubWant || []).forEach(function (i) { pubWant[i] = 1; });
  var keys = PubEpg ? PubEpg.keys : function () { return { keys: [], country: '' }; };

  function slot(id) { var i = idx[id]; if (i === undefined) { i = idx[id] = ids.length; ids.push(own(id)); count.push(0); firstSrc.push(-1); } return i; }
  /* The provider's guide comes first (as in the worker).  A channel it has is taken over by a later source
     only when that source's programmes agree with it (PubEpg.alike): rows from every source are written with
     their source's number, a few hours of each are kept here (look), and build() keeps one source's rows
     per channel (winner). */
  var winner = {}, look = {}, LOOK_FROM = Date.now() - 3 * 3600e3, LOOK_TO = Date.now() + 26 * 3600e3;
  function keepLook(ix, si, s, e, t) {
    // Only worth keeping when a later source may be compared with it: the provider's guide alone (issue #178's
    // TV) kept a day of every channel's programmes, over a million entries, for nothing.
    if (srcs.length < 2 || e <= LOOK_FROM || s >= LOOK_TO) return;
    var l = look[ix] || (look[ix] = {}), a = l[si] || (l[si] = []);
    if (a.length < 80) a.push({ s: s, e: e, t: own(t.slice(0, 80)) });
  }
  function judge(si) {
    var over = 0, kept = 0;
    for (var ix in look) {
      var l = look[ix];
      if (!l[si] || +firstSrc[ix] === si) continue;
      if (winner[ix] === undefined && srcs[firstSrc[ix]] && srcs[firstSrc[ix]].provider && PubEpg && PubEpg.alike && PubEpg.alike(l[firstSrc[ix]] || [], l[si], Date.now())) { winner[ix] = si; over++; }
      else kept++;
      delete l[si];
    }
    return { over: over, kept: kept };
  }

  /* Reads one guide source's XMLTV file as it downloads: its channels and programmes, matched to this playlist's
     channels, written into the guide index a piece at a time so a big file never sits in memory whole.  next() goes
     on to the following source. */
  function one(src, si, next) {
    var got = {}, buf = '', n = 0, inFile = 0, off = (+src.offset || 0) * 60000, P = src.pub, wantP = {}, gaps = [];
    var RE = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
    var CH = /<channel\b[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/channel>/g;
    /* Takes the complete channels and programmes out of what has come of the file so far (buf), keeps those for this
       playlist's channels and writes them to the guide index, and leaves the unfinished end for the next piece.
       final: the file has ended. */
    function eat(final) {
      CH.lastIndex = 0;
      var c, lastC = 0;
      while ((c = CH.exec(buf))) {
        lastC = CH.lastIndex;
        var id = own(unesc(c[1]));
        if (!id.trim()) continue;              // <channel id="">: no programme can point at it
        // Every name the guide gives the channel (issue #370: many list it under several), the first one shown.
        var dns = [], DN = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g, dm;
        while ((dm = DN.exec(c[2]))) { var dv = unesc(dm[1]).trim(); if (dv && dns.indexOf(dv) < 0) dns.push(dv); }
        var name = own(dns[0] || id);
        inFile++;                                  // how many channels this source has (its report says so)
        if (chans.length < 30000) chans.push([id, name]);
        if (P) {
          var pid = P.prefix + id;
          if (chans.length < 30000) chans.push([pid, name]);
          if (pubWant[pid]) wantP[id] = 1;
          var kk = keys(name, id), pc = kk.country === 'UK' ? 'GB' : kk.country;
          kk.keys.push(['id:' + id, 0]);
          for (var q = 0; q < kk.keys.length; q++) {
            var cs = pk[kk.keys[q][0]];
            if (!cs) continue;
            var r = kk.keys[q][1] * 10 + (pc && pc !== P.cc ? 5 : 0);
            for (var z = 0; z < cs.length; z++) {
              var ck = cs[z][0], bb = best[ck];
              if (claimed[ck] || (bb && bb.r <= r) || (cs[z][2] && cs[z][2] !== P.cc)) continue;
              best[ck] = { id: id, r: r }; wantP[id] = 1;
              if (!(pid in past) || past[pid] < cs[z][1]) past[pid] = cs[z][1];
            }
          }
          if (wantP[id] && !icons[pid]) { var pi = /<icon[^>]*src="([^"]+)"/.exec(c[2]); if (pi) icons[pid] = own(unesc(pi[1])); }
          continue;
        }
        for (var di = 0; di < (dns.length || 1); di++) {
          var dname = dns[di] || name, nk = norm(dname), un = unprefixed(dname), nks = [nk];
          if (un) { un = norm(un); if (un.length > 1 && un !== nk) { nks.push('~' + un); var gc = tagCountry(dname); if (gc) nks.push('~' + gc + ':' + un); } }
          var rgk = regional(dname); if (rgk) nks.push(rgk);
          for (var w = 0; w < nks.length; w++) {
            var kx = nks[w];
            if (!kx || names[kx] == null || !claimKey(matches, aliasBy, kx, id, di > 0)) continue;
            want[id] = 1; if (!(id in past) || past[id] < names[kx]) past[id] = names[kx];
          }
        }
        if (want[id] && !icons[id]) { var ic = /<icon[^>]*src="([^"]*)"/.exec(c[2]); if (ic) icons[id] = own(unesc(ic[1])); }
      }
      RE.lastIndex = 0;
      var m, last = lastC, full = false;
      while ((m = RE.exec(buf))) {
        last = RE.lastIndex;
        var a = m[1];
        var ch = /channel="([^"]*)"/.exec(a); ch = ch && unesc(ch[1]);
        if (!ch) continue;
        if (P) { if (!wantP[ch]) continue; ch = P.prefix + ch; } else if (!want[ch]) continue;
        var ix = idx[ch], alt = false;
        if (ix !== undefined && firstSrc[ix] !== -1 && firstSrc[ix] !== si) {     // a higher-priority source has it
          if (P || src.provider || !srcs[firstSrc[ix]].provider || winner[ix] !== undefined) continue;
          alt = true;                                                              // in its place, if they agree
        }
        var s = ts((/start="([^"]*)"/.exec(a) || [])[1]) + off, e = ts((/stop="([^"]*)"/.exec(a) || [])[1]) + off;
        if (!s || !e || e < sinceOf(ch) || s > to) continue;
        var t = /<title[^>]*>([\s\S]*?)<\/title>/.exec(m[2]);
        var de = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(m[2]);
        ix = slot(ch);
        if (!alt) { firstSrc[ix] = si; count[ix]++; got[ch] = 1; }
        var title = t ? withSub(unesc(t[1]), m[2]) : '';
        if (P && gaps.length < 2000) { var gp = saidGap(title, s); if (gp >= 0) gaps.push(gp); }
        if (!P && (alt || src.provider)) keepLook(ix, si, s, e, title);
        var bw = buckets[ix % NB];
        if (!bw.write(ix + '\t' + s + '\t' + e + '\t' + flat(title) + '\t' + flat(de ? unesc(de[1]).slice(0, DESC_MAX) : '') + '\t' + movieFlag(m[2]) + '\t' + si + '\n') && !bw.full) { bw.full = true; waiting++; }
        if (bw.full) full = true;
        n++; total++;
      }
      buf = final ? '' : buf.slice(last);
      if (buf.length > 4e6) buf = buf.slice(-1e6);
      return full;
    }
    var unz = src.unz || '', done = false;
    function finish(err) {
      if (done) return;
      done = true; current = null;
      if (err) { for (var lx in look) delete look[lx][si]; report.push({ url: src.label || src.url, ok: false, error: String(err && err.message || err), filled: settle() }); }
      else if (P && hoursOff(gaps, P.cc)) {
        // Its times are hours off: nothing claimed (best forgotten), so the next source fills these channels.
        var ho = hoursOff(gaps, P.cc);
        best = {};
        report.push({ url: src.label || src.url, ok: false, error: 'its times are hours off (about ' + Math.abs(ho) + ' ' + (ho > 0 ? 'late' : 'early') + '), left out', programmes: n, filled: 0 });
      }
      else {
        var x = unz && Unzip.progress(unz), bytes = x ? (x.total || x.raw) : job.bytes, jd = judge(si);
        // channels: its guide channels that matched one of yours (and so kept programmes); inFile: all it has.
        // over: channels the provider's guide has that this one took over; kept: ones it didn't (they disagree).
        report.push({ url: src.label || src.url, key: src.key, bytes: bytes, ok: true, programmes: n, channels: Object.keys(got).length + jd.over, inFile: inFile, filled: settle(), over: jd.over, kept: jd.kept });
      }
      next();
    }
    function settle() {
      if (!P) return undefined;
      var f = 0;
      for (var ck in best) { if (claimed[ck]) continue; var sid = P.prefix + best[ck].id, ix = idx[sid]; if (ix !== undefined && count[ix]) { pubMatch[ck] = sid; claimed[ck] = 1; f++; } }
      best = {};
      return f;
    }
    job.src = si + 1; job.host = src.host || ''; job.bytes = 0; job.total = 0; job.est = false;
    // Redirects are followed (the relay hands them back as relay addresses): iptv-epg.org answers
    // its files with a 302 to a tokenized address, and an unfollowed one read as an empty guide.
    var hops = 0;
    get(src.url);
    /* Where a redirect goes, as an address this http-only reader can open.  The relay usually hands redirects back
       as relay addresses already; one that points straight at an https:// address (issue #146's crash: Node's http
       module throws on it, which took the whole helper down) goes through the relay the first address used. */
    function relayed(from, to) {
      if (/^http:/i.test(to)) return to;
      var m = /^(http:\/\/(?:127\.0\.0\.1|localhost):\d+(?:\/ua\/[A-Za-z0-9_-]+)?)\/x\//.exec(from), p = /^https:/i.test(to) ? require('url').parse(to) : null;
      return m && p && p.host ? m[1] + '/x/https/' + p.host + (p.path || '/') : '';
    }
    /* Downloads one guide file for the helper's guide build, following redirects, unpacking gzip, and feeding it to
       the reader as it comes. */
    function get(url) {
    var req;
    try { req = current = http.get(url, onRes); } catch (e) { return finish(e); }   // never an uncaught throw: it ends the helper
    function onRes(res) {
      var code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (++hops > 5) return finish(new Error('too many redirects'));
        var to = relayed(url, require('url').resolve(url, res.headers.location));
        if (!to) return finish(new Error('redirected to an address the helper can\'t read'));
        return get(to);
      }
      if (code !== 200) { res.resume(); return finish(new Error('HTTP ' + code)); }
      var size = +(res.headers['x-raw-length'] || res.headers['content-length']) || 0, dec = new StringDecoder('utf8');
      job.est = !size && src.known > 0; job.total = job.est ? src.known : size;
      var tick = setInterval(function () {
        var x = unz && Unzip.progress(unz);
        if (x) { if (x.total) size = x.total; job.bytes = x.raw; }
        job.est = !size && src.known > 0; job.total = job.est ? Math.max(src.known, job.bytes) : size;
        job.programmes = total; job.channels = chans.length;
      }, 400);
      res.on('data', function (chunk) {
        if (stopped) return;
        if (!unz) job.bytes += chunk.length;
        buf += dec.write(chunk);
        if (buf.length > 512 * 1024 && eat(false) && waiting) {
          res.pause();
          onDrained = function () { if (!stopped) res.resume(); };
        }
      });
      res.on('end', function () { clearInterval(tick); if (stopped) return finish(new Error('stopped')); buf += dec.end(); eat(true); job.programmes = total; finish(); });
      res.on('error', function (e) { clearInterval(tick); finish(e); });
    }
    req.on('error', function (e) { finish(e); });
    req.setTimeout(120000, function () { try { req.abort(); } catch (e) {} finish(new Error('timed out')); });
    }
  }

  // Public pass: a file is only worth downloading while some channel it could match is still open.
  function worth(src) {
    if (!src.pub) return true;
    for (var key in pk) for (var j = 0; j < pk[key].length; j++) { var e = pk[key][j]; if (!claimed[e[0]] && (!e[2] || e[2] === src.pub.cc)) return true; }
    for (var w in pubWant) if (w.indexOf(src.pub.prefix) === 0) return true;
    return false;
  }

  var failed = false;
  function fail(e) {
    if (failed) return;
    failed = true; stopped = true;
    job.phase = 'error'; job.error = String(e && e.message || e); job.at = Date.now();
    buckets.forEach(function (w) { try { w.end(); } catch (x) {} });
    log({ lv: 'error', event: 'guide load failed', kind: k, e: job.error });
    letGo();
  }

  var srcs = d.sources || [], si = -1;
  function next() {
    if (stopped) return;
    si++;
    if (si >= srcs.length) return close();
    if (!worth(srcs[si])) { report.push({ url: srcs[si].label || srcs[si].url, ok: true, programmes: 0, channels: 0, filled: 0, skipped: true }); return next(); }
    one(srcs[si], si, next);
  }
  function close() {
    job.phase = 'save';
    var left = NB;
    buckets.forEach(function (w) { w.end(function () { if (!--left) build(); }); });
  }

  // Group each bucket's programmes by channel and write titles, descriptions and the index.
  function build() {
    if (stopped) return;
    var keep = null;
    if (pub) { keep = {}; var u; for (u in pubMatch) keep[pubMatch[u]] = 1; for (u in pubWant) keep[u] = 1; }
    var titles = fs.createWriteStream(path.join(tmp, 'titles.tsv')), descF = path.join(tmp, 'desc.json'), dIdx = {}, off = 0, kept = 0, b = 0;
    titles.on('error', fail);
    fs.writeFileSync(descF, '');
    /* Builds the guide index one bucket at a time: reads a bucket's programmes, sorts them by channel and time, and
       writes them out, then the next. */
    function bucket() {
      if (stopped) return;
      if (b >= NB) return titles.end(finishBuild);
      fs.readFile(path.join(tmp, 'b' + b), 'utf8', function (err, text) {
        if (err) return fail(err);
        var by = {}, lines = text.split('\n');
        text = null;
        for (var i = 0; i < lines.length; i++) {
          var l = lines[i]; if (!l) continue;
          var p = l.split('\t'), ix = +p[0], from = p[6] === undefined ? firstSrc[ix] : +p[6];
          if (from !== (winner[ix] !== undefined ? winner[ix] : firstSrc[ix])) continue;      // a source that didn't win this channel
          (by[ix] || (by[ix] = [])).push([+p[1], +p[2], p[3] || '', p[4] || '', p[5] || '']);
        }
        lines = null;
        var tOut = [], dOut = [];
        Object.keys(by).forEach(function (ixs) {
          var id = ids[+ixs], list = by[ixs];
          if (keep && !keep[id]) return;
          list.sort(function (x, y) { return x[0] - y[0]; });
          var sid = flat(id);
          for (var j = 0; j < list.length; j++) tOut.push(sid + '\t' + list[j][0] + '\t' + list[j][1] + '\t' + list[j][2] + (list[j][4] ? '\t' + list[j][4] : ''));
          var dj = JSON.stringify(list.map(function (x) { return x[3]; })), len = Buffer.byteLength(dj);
          dIdx[id] = [off, len]; off += len; dOut.push(dj);
          kept++;
        });
        by = null;
        fs.unlink(path.join(tmp, 'b' + b), function () {});
        fs.appendFile(descF, dOut.join(''), function (e2) {
          if (e2) return fail(e2);
          var ok = tOut.length ? titles.write(tOut.join('\n') + '\n') : true;
          b++;
          if (ok) setImmediate(bucket); else titles.once('drain', bucket);
        });
      });
    }
    /* Ends a guide build: keeps the old guide when every file failed, else puts the new index in place, notes how
       each source went, and tells the app. */
    function finishBuild() {
      if (stopped) return;
      // Every file failed (offline, a site down): keep the guide already stored rather than an empty one.
      if (report.length && report.every(function (x) { return !x.ok; })) {
        rmdir(tmp);
        job.phase = 'failed'; job.error = report[0].error; job.report = report; job.at = Date.now();
        log({ lv: 'warn', event: 'guide load failed, kept the stored one', kind: k, e: job.error });
        return letGo();
      }
      var meta = { sig: job.sig, at: Date.now(), extra: body.extra || null, report: report, matches: matches, icons: pub ? keepIcons(icons, keep) : icons, channels: chans, pubMatch: pubMatch,
        kept: kept, programmes: total, took: Date.now() - job.started };
      try {
        fs.writeFileSync(path.join(tmp, 'desc.idx'), JSON.stringify(dIdx));
        fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify(meta));
        var dir = dirOf(k), old = dir + '.old';
        rmdir(old);
        try { fs.renameSync(dir, old); } catch (e) {}
        fs.renameSync(tmp, dir);
        rmdir(old);
      } catch (e) { return fail(e); }
      delete descIdx[k];
      job.phase = 'done'; job.at = meta.at; job.programmes = total; job.channels = kept;
      log({ lv: 'info', event: 'guide stored', kind: k, channels: kept, programmes: total, ms: meta.took });
      letGo();
    }
    bucket();
  }
  function keepIcons(all, keep) { var o = {}; for (var i in all) if (keep[i]) o[i] = all[i]; return o; }
  /* A finished or failed load lets go of what it read with.  The job stays in jobs[] for status, and its cancel()
     kept this whole load's state alive with it: on issue #178's TV (57,000 channels, a full provider guide) the
     helper held over 400 MB after the guide was stored, on a TV with 1 GB for everything. */
  function letGo() {
    require('./relieve').soon('guide');
    job.cancel = function () { stopped = true; };
    look = {}; winner = {}; idx = {}; ids = []; firstSrc = []; count = []; since = {}; want = {};
    icons = {}; chans = []; matches = {}; aliasBy = {}; best = {}; claimed = {}; pubMatch = {}; pubWant = {}; pk = {}; names = {}; past = {};
    buckets = []; current = null; d = {}; body = { extra: null };
  }

  next();
  return job;
}

/* ---------- reading it back ---------- */
// What the app needs: a load in progress (job) and the guide stored now (stored), either or both.
function status(k) {
  var j = jobs[k], m = readMeta(k);
  var o = { phase: m ? 'stored' : 'none', stored: m ? { sig: m.sig, at: m.at, kept: m.kept, programmes: m.programmes } : null };
  if (j && j.phase !== 'done') {
    o.phase = j.phase;
    o.job = { sig: j.sig, src: j.src, of: j.of, host: j.host, bytes: j.bytes, total: j.total, est: j.est, programmes: j.programmes, channels: j.channels, started: j.started, at: j.at || 0, error: j.error || '', report: j.report || null };
  }
  return o;
}
function desc(k, id, cb) {
  var ix = descIdx[k]; if (ix) idxUsed[k] = Date.now();
  if (!ix) { ix = loadIdx(k); if (!ix) return cb(null, []); }
  var at = ix[id];
  if (!at) return cb(null, []);
  fs.open(path.join(dirOf(k), 'desc.json'), 'r', function (err, fd) {
    if (err) return cb(err);
    var b = new Buffer(at[1]);                                // eslint-disable-line no-buffer-constructor
    fs.read(fd, b, 0, at[1], at[0], function (e2) { fs.close(fd, function () {}); if (e2) return cb(e2); try { cb(null, JSON.parse(b.toString('utf8'))); } catch (e3) { cb(e3); } });
  });
}

/* One programme's description for each of several channels (the phone app's guide: what's on now on a
   page of channels), cut to `cut` characters: { id: text }.  [[id, i], ...], i the programme's place in that
   channel's list.  One file, read a channel at a time; at most 200 asked. */
function descs(k, want, cut, cb) {
  var ix = descIdx[k]; if (ix) idxUsed[k] = Date.now();
  if (!ix) { ix = loadIdx(k); if (!ix) return cb(null, {}); }
  var list = (want || []).filter(function (w) { return w && ix[w[0]] && +w[1] >= 0; }).slice(0, 200), out = {}, n = 0;
  if (!list.length) return cb(null, out);
  fs.open(path.join(dirOf(k), 'desc.json'), 'r', function (err, fd) {
    if (err) return cb(null, out);
    (function next() {
      if (n >= list.length) { fs.close(fd, function () {}); return cb(null, out); }
      var w = list[n++], at = ix[w[0]], b = new Buffer(at[1]);   // eslint-disable-line no-buffer-constructor
      fs.read(fd, b, 0, at[1], at[0], function (e2) {
        if (!e2) { try { var arr = JSON.parse(b.toString('utf8')), d = arr[+w[1]]; if (d) out[w[0]] = String(d).slice(0, cut); } catch (e3) {} }
        next();
      });
    })();
  });
}

/* Programmes whose description has one of the words (whole words, any case): [{ id, i, d }], i the
   programme's place in that channel's list (the same order as titles), d the description cut to 400
   characters.  For Search and My teams: a local station's "NFL Football" says the teams only there.
   Read in 4 MB steps, and only a channel whose descriptions match is parsed. */
function find(k, words, max, cb) {
  var ix = descIdx[k]; if (ix) idxUsed[k] = Date.now();
  if (!ix) { ix = loadIdx(k); if (!ix) return cb(null, []); }
  var terms = (words || []).map(function (w) { return String(w).trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); }).filter(function (w) { return w.length >= 2; }).slice(0, 400);
  if (!terms.length) return cb(null, []);
  var rx = new RegExp('(?:^|[^a-z0-9\u00c0-\uffff])(?:' + terms.join('|') + ')(?![a-z0-9\u00c0-\uffff])', 'i');
  var list = Object.keys(ix).map(function (id) { return [id, ix[id][0], ix[id][1]]; }).sort(function (a, b) { return a[1] - b[1]; });
  var out = [], n = 0, buf = null, at = 0, STEP = 4 << 20;
  fs.open(path.join(dirOf(k), 'desc.json'), 'r', function (err, fd) {
    if (err) return cb(null, []);
    function done(e) { fs.close(fd, function () {}); cb(e || null, out); }
    function next() {
      while (n < list.length && out.length < max) {
        var e = list[n];
        if (!buf || e[1] < at || e[1] + e[2] > at + buf.length) return fill(e);
        var raw = buf.toString('utf8', e[1] - at, e[1] - at + e[2]);
        n++;
        if (!rx.test(raw)) continue;
        var arr; try { arr = JSON.parse(raw); } catch (x) { continue; }
        for (var i = 0; i < arr.length && out.length < max; i++) if (arr[i] && rx.test(arr[i])) out.push({ id: e[0], i: i, d: String(arr[i]).slice(0, 400) });
      }
      done();
    }
    function fill(e) {
      var size = Math.max(STEP, e[2]);
      buf = new Buffer(size);                                 // eslint-disable-line no-buffer-constructor
      fs.read(fd, buf, 0, size, e[1], function (e2, got) {
        if (e2) return done(e2);
        if (got < size) buf = buf.slice(0, got);
        at = e[1];
        if (e[1] + e[2] > at + buf.length) { n++; buf = null; }   // cut short (file changed): skip it
        setImmediate(next);
      });
    }
    next();
  });
}

function send(res, code, body, type, h) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }, h || {}));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function query(url) {
  var q = {}, i = url.indexOf('?');
  if (i >= 0) url.slice(i + 1).split('&').forEach(function (p) { var kv = p.split('='); if (kv[0]) q[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' ')); });
  return q;
}
// The app's /guide/... requests.  allow: the relay's CORS headers.
function handle(req, res, allow, log) {
  var p = req.url.split('?')[0], q = query(req.url), k = keyOf(q.pl, q.kind);
  try {
    if (p === '/guide/load' && req.method === 'POST') {
      var chunks = [], size = 0;
      req.on('data', function (c) { size += c.length; if (size > 64e6) { req.destroy(); return; } chunks.push(c); });
      req.on('end', function () {
        var body;
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { return send(res, 400, { ok: false, error: 'bad request' }, null, allow); }
        try { start(body, log || function () {}); send(res, 200, { ok: true }, null, allow); }
        catch (e) { send(res, 500, { ok: false, error: e.message }, null, allow); }
      });
      return;
    }
    if (p === '/guide/status') return send(res, 200, status(k), null, allow);
    if (p === '/guide/cancel') { if (jobs[k] && jobs[k].cancel) jobs[k].cancel(); delete jobs[k]; return send(res, 200, { ok: true }, null, allow); }
    if (p === '/guide/meta' || p === '/guide/titles') {
      var f = path.join(dirOf(k), p === '/guide/meta' ? 'meta.json' : 'titles.tsv');
      fs.stat(f, function (err, st) {
        if (err) return send(res, 404, { ok: false, error: 'no guide stored' }, null, allow);
        res.writeHead(200, Object.assign({ 'Content-Type': p === '/guide/meta' ? 'application/json' : 'text/plain; charset=utf-8', 'Content-Length': st.size, 'Cache-Control': 'no-store' }, allow || {}));
        fs.createReadStream(f).pipe(res);
      });
      return;
    }
    if (p === '/guide/find') {
      var words; try { words = JSON.parse(q.q || '[]'); } catch (e) { words = []; }
      return find(k, Array.isArray(words) ? words : [], Math.min(+q.max || 500, 3000), function (err, list) { send(res, err ? 500 : 200, err ? { ok: false, error: err.message } : list, null, allow); });
    }
    if (p === '/guide/descs') {
      var want; try { want = JSON.parse(q.q || '[]'); } catch (e) { want = []; }
      return descs(k, Array.isArray(want) ? want : [], Math.min(Math.max(+q.cut || 300, 40), 1000), function (err, map) { send(res, 200, map, null, allow); });
    }
    if (p === '/guide/desc') return desc(k, q.id || '', function (err, list) { send(res, err ? 500 : 200, err ? { ok: false, error: err.message } : list, null, allow); });
    if (p === '/guide/drop') { if (jobs[k] && jobs[k].cancel) jobs[k].cancel(); delete jobs[k]; rmdir(dirOf(k)); delete descIdx[k]; return send(res, 200, { ok: true }, null, allow); }
  } catch (e) { return send(res, 500, { ok: false, error: e.message }, null, allow); }
  send(res, 404, { ok: false, error: 'unknown guide request' }, null, allow);
}

// The guides being read now, for what held the helper up (lag.js): which, its phase and how far.
function busy() {
  var out = [];
  Object.keys(jobs).forEach(function (k) { var j = jobs[k]; if (j && /download|save/.test(j.phase)) out.push({ k: k.replace(/^.*-/, ''), phase: j.phase, src: j.src + '/' + j.of, mb: Math.round((j.bytes || 0) / 1048576), programmes: j.programmes, s: Math.round((Date.now() - j.started) / 1000) }); });
  return out;
}
/* Guides taken off the storage from outside (usage.js, Settings > System > Storage): what's being loaded goes on, but
   nothing read from the folders that are gone is kept. */
function forgetAll() { descIdx = {}; }
// A guide load under way (any phase), for usage.js: its ".tmp" folder is in use.
function running() { return Object.keys(jobs).some(function (k) { return !!jobs[k]; }); }
module.exports = { held: held, forgetAll: forgetAll, running: running, busy: busy, saidGap: saidGap, hoursOff: hoursOff, movieFlag: movieFlag, withSub: withSub, handle: handle, norm: norm, unprefixed: unprefixed, tagCountry: tagCountry, regional: regional, claimKey: claimKey, start: start, status: status, keyOf: keyOf, root: root, find: find, descs: descs };
