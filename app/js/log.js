/* Logging.  Everything that can go wrong on the way to a picture is written here:
   helper start-up, every provider request (status, time, size, error type), login
   details, player engine choices and failures, guide loading.
   - Kept in memory (last 800 lines) and saved (last 300) so a previous session can be read
     after a restart.
   - Shown in Settings > System (and from the setup screen), and mirrored to the
     console for `ares-inspect`.
   - Credentials are masked before anything is stored or shown. */
var TIVIBRO_VERSION = '0.6.0';
var Log = (function () {
  'use strict';
  var buf = [], MAX = 800, KEEP = 300, saved = [], nDebug = 0;
  var seq = 0;           // lines kept this session so far: each line in buf has its number (n), for since()
  var verbose = localStorage.getItem('tivibro.logVerbose') === '1';
  /* Detailed logging turned on by TiviBro itself for a few days (autoVerbose: a 1 GB TV that closed while playing, or
     whose helper froze), so the report sent after the next close has every request and buffer event (#235, #238).
     { until, why, off }: off when the viewer turned it off meanwhile, which stands until it runs out. */
  var auto = null;
  try { auto = JSON.parse(localStorage.getItem('tivibro.logAuto') || 'null'); } catch (e) {}
  function autoOn() { return !!(auto && !auto.off && auto.until > Date.now()); }
  function detailed() { return verbose || autoOn(); }
  function saveAuto() { try { localStorage.setItem('tivibro.logAuto', JSON.stringify(auto)); } catch (e) {} }
  var session = Date.now().toString(36);

  /* Hosts whose links are signed (My media: the file server a WebDAV service sends a movie to): the whole
     path and query of their links is the secret, so only the host is kept.  Learned as links are resolved.
     Dropbox's temporary links (any *.dropboxusercontent.com) always count, and stay first in the list. */
  var signed = ['dropboxusercontent.com'];
  function hideLinksFrom(host) {
    host = String(host || '').toLowerCase().replace(/[^a-z0-9.:-]/g, '');
    if (host && signed.indexOf(host) < 0) { signed.push(host); if (signed.length > 50) signed.splice(1, 1); }
  }
  function esc(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // Mask credentials in URLs and messages.
  function redact(s) {
    s = String(s == null ? '' : s);
    signed.forEach(function (h) { s = s.replace(new RegExp('(' + esc(h) + ')[/?][^\\s"\'<>\\\\]*', 'gi'), '$1/***'); });
    return s
      // A link inside a link, percent-encoded (the helper's cmd=ffmpeg%20http%3A%2F%2F...%3Fmac%3D...): read as
      // it is first, so its MAC, tokens and logins are masked too (issue #91).
      .replace(/(?:[A-Za-z0-9._~!*'()+-]|%[0-9A-Fa-f]{2})*%3[Aa]%2[Ff]%2[Ff](?:[A-Za-z0-9._~!*'()+-]|%[0-9A-Fa-f]{2})*/g, function (m) { try { return decodeURIComponent(m); } catch (e) { return m; } })
      // A Stalker portal's server, when its link carries the MAC or a play token.
      .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)([^\/\s"'<>]+)(\/[^\s"'<>]*?[?&](?:mac|play_token)=)/gi, function (m, a, h, b) { return /^(localhost|127\.)/.test(h) ? m : a + '<provider>' + b; })
      .replace(/\/media-stream\/[a-f0-9]{48}/gi, '/media-stream/***')
      .replace(/([?&](?:sig|signature|token|auth|key|expires|hash|md5|stb|tvh|play_token|stream_token|mac|sn|serial|device_id2?)=)[^&\s"']*/gi, '$1***')
      /* A login or token as a part of a link's path (http://server/iptv/LFHEHUY57267Z8/204/index.m3u8, issues #169 and
         #170): a part of 10 or more letters and digits mixed (base64's = and + too: issue #243's signed path; @ too, as in a CDN's session token /bpk-token/2aa@k3x…/), no dot,
         is masked.  A channel number, a file name
         (index.m3u8, 1795496553000.ts) or a word stays. */
      .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\/\s"'<>]+)(\/[^\s"'<>?#]*)/gi, function (m, a, path) { return a + path.replace(/\/(?=[^\/]*[0-9])(?=[^\/]*[A-Za-z])[A-Za-z0-9@_=+-]{10,}(?=\/|$)/g, '/***'); })
      .replace(/\b([0-9A-F]{2}[:-]){5}[0-9A-F]{2}\b/gi, function (m) { return m.slice(0, 8) + ':**:**:**'; })     // a box's MAC (Stalker portals)
      .replace(/((?:password|pass|pwd|api_key|access_token)=)[^&\s"']*/gi, '$1***')
      // Tokens in headers and JSON: "Bearer …", a JWT (TMDB's read token is one), and named fields.
      .replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]{8,}=*/gi, '$1***')
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, 'eyJ***')
      .replace(/("(?:credential|token|access_token|refresh_token|password|pass|secret|api_key)"\s*:\s*")[^"]{4,}(")/gi, '$1***$2')
      .replace(/(username=)([^&\s"']{0,2})[^&\s"']*/gi, '$1$2***')
      .replace(/("ctl"\s*:\s*")[0-9a-f]{8,}(")/gi, '$1***$2')             // the helper's control key (issue #26)
      .replace(/\/(live|movie|series|timeshift)\/([^/\s]{0,2})[^/\s]*\/[^/\s]+\//gi, '/$1/$2***/***/')
      /* The short Xtream link many M3U lists use, http://server/user/pass/12345.ts, with no /live/ in
         front (issue #25): the two parts before the channel number are the login. */
      .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\/\s"'<>]+)\/([^\/\s"'<>?#]{0,2})[^\/\s"'<>?#]*\/[^\/\s"'<>?#]+\/(\d+(?:\.[a-z0-9]{2,5})?)(?=[\s"'<>?#]|$)/gi, '$1/$2***/***/$3');
  }
  function fmt(d) {
    if (d == null) return '';
    if (d instanceof Error) return d.name + ': ' + d.message + (d.kind ? ' [' + d.kind + ']' : '');
    if (typeof d === 'object') { try { return JSON.stringify(d); } catch (e) { return String(d); } }
    return String(d);
  }

  function persistNow() { try { localStorage.setItem('tivibro.log', JSON.stringify(saved.concat(buf).slice(-KEEP))); } catch (e) {} }
  /* Kept at most 1.5 s after a line comes (not 1.5 s after the last one: a start that logs a line every second or so
     kept pushing it back, so a TV that closed 15 to 45 s after starting left a log that stopped at its first second,
     issues #140 to #167, and nobody could see what it was doing). */
  var persistT = null;
  function persist() { if (!persistT) persistT = setTimeout(function () { persistT = null; persistNow(); }, 1500); }

  /* Did TiviBro close on its own?  webOS ends an app that runs out of memory without a word, so no
     error is ever logged.  A marker in storage says the app is open and what it is doing (state():
     loading the guide from where, playing what) and how much memory it uses, updated as that
     changes and every 15 s; going to the background or exiting marks it closed.  If the next start
     finds it still open, the last session ended unexpectedly, and the marker says while doing what. */
  var MARK = 'tivibro.alive', doing = {}, lastMark = 0, started = Date.now(), prevRun = null, unclean = null, bootAt = 0, settled = false;
  try { prevRun = JSON.parse(localStorage.getItem(MARK) || 'null'); } catch (e) {}
  /* Memory the page uses, in MB, or 0 when the browser won't say.  Without precise memory info Chromium
     answers a fixed placeholder (used and total both 10,000,000 bytes) instead of the real figure: on
     webOS 22 every report said "using 10 MB" (issues #24, #25).  That counts as not knowing. */
  function heapMB() {
    try {
      var m = performance.memory;
      if (!m || !m.usedJSHeapSize || (m.usedJSHeapSize === m.totalJSHeapSize && m.usedJSHeapSize % 1000000 === 0)) return 0;
      return Math.round(m.usedJSHeapSize / 1048576);
    } catch (e) { return 0; }
  }
  /* Leaving through the TV's own "exit the app?" question (webOS 6 and later, Back from the home screen): the
     TV closes TiviBro if you say yes, without TiviBro hearing about it, and that read as a crash next time
     (issue #62).  So from asking until you press a button again (No, or anything else), it counts as closing. */
  var leaving = 0;
  function mark(open) {
    lastMark = Date.now();
    if (leaving && Date.now() - leaving < 10 * 60000) open = false;
    try { localStorage.setItem(MARK, JSON.stringify({ s: session, v: TIVIBRO_VERSION, t0: started, t: lastMark, open: open !== false, doing: doing, heap: heapMB(), boot: bootAt })); } catch (e) {}
  }
  function state(key, text) {
    text = text ? redact(String(text)).slice(0, 160) : '';
    if ((doing[key] || '') === text) return;
    if (text) doing[key] = text; else delete doing[key];
    if (Date.now() - lastMark > 2000 || !text) mark(); else { clearTimeout(state.t); state.t = setTimeout(mark, 2000); }
  }
  function describe(run) {
    var d = run.doing || {}, what = Object.keys(d).map(function (k) { return d[k]; }).join('; ');
    return (what ? 'while ' + what : 'doing nothing in particular') + (run.heap ? ', using ' + run.heap + ' MB' : '') +
      ', ' + Math.round((run.t - run.t0) / 1000) + ' s after TiviBro started (' + (run.v || '?') + ')';
  }

  /* Development log sink: when a log receiver answers on 127.0.0.1:47812 (scripts/logsink.js,
     started by `npm run sim` / `npm run serve`), every line, including debug lines and key
     presses, is also written to logs/latest.log on the computer.  On a TV nothing listens
     there, so after one refused connection at start-up this stays off. */
  var SINK = 'http://127.0.0.1:47812', sinkOn = false, sinkQ = [];
  function sinkSend() {
    if (!sinkOn || !sinkQ.length) return;
    var body = sinkQ.join('\n'); sinkQ = [];
    fetch(SINK + '/log', { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain' } }).catch(function () {});
  }
  function sinkStart() {
    var ctl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 1000);
    fetch(SINK + '/ping', { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.json(); }).then(function (j) {
      clearTimeout(to);
      if (!j || !j.tivibroSink) return;
      sinkOn = true;
      sinkQ.unshift('==== TiviBro ' + TIVIBRO_VERSION + ' session ' + session + '  ' + new Date().toString() + '  ' + navigator.userAgent);
      buf.forEach(function (e) { sinkQ.push(line(e)); });
      setInterval(sinkSend, 1000);
      window.addEventListener('beforeunload', sinkSend);
      add('info', 'log', 'Writing log to the development log file');
    }).catch(function () { clearTimeout(to); });
  }

  /* One line into the log: masked, to the development sink when one listens, into the buffer (debug lines only with
     detailed logging), and saved for the next session (warnings and errors at once). */
  function add(lv, cat, msg, data) {
    if (lv === 'debug' && !detailed() && !sinkOn) return;
    var e = { t: Date.now(), lv: lv, c: cat, m: redact(msg + (data != null ? '  ' + fmt(data) : '')).slice(0, 1200), s: session };
    if (sinkOn) sinkQ.push(line(e));
    if (lv === 'debug' && !detailed()) return;      // sink-only: keep the on-screen log readable
    e.n = ++seq;
    buf.push(e);
    if (lv === 'debug') nDebug++;
    /* Full: the oldest line goes, but detailed logging's lines may fill at most half, so they don't push out the
       player's own lines (issue #346: requests every second or two left a report with no player lines at all). */
    if (nDebug > MAX / 2) { for (var k = 0; k < buf.length && buf[k].lv !== 'debug'; k++) {} if (k < buf.length) { buf.splice(k, 1); nDebug--; } }
    while (buf.length > MAX) { if (buf[0].lv === 'debug') nDebug--; buf.shift(); }
    if (window.console) (lv === 'error' ? console.error : lv === 'warn' ? console.warn : console.log)('[tivibro:' + cat + '] ' + e.m);
    // Warnings and errors are saved at once: the app may be closed a moment later.
    if (lv === 'warn' || lv === 'error') persistNow(); else if (lv !== 'debug') persist();
  }

  // Previous sessions, read once at start.
  try { saved = (JSON.parse(localStorage.getItem('tivibro.log') || '[]') || []).filter(function (x) { return x && x.t; }); } catch (e) { saved = []; }
  /* The last session was still open when it ended.  Before calling that a crash, rule out the TV
     going off or restarting, and an update (settle(), once the helper has said when the TV started and
     whether it went to standby).  Then say so in this session's log (reports carry it) and keep a
     short history, so several in a row show up as a loop. */
  function settle(sys) {
    if (settled) return unclean;
    settled = true;
    if (sys && sys.bootAt) bootAt = sys.bootAt;
    mark(!document.hidden);
    var run = prevRun;
    if (!run || !run.open || run.s === session) return null;
    var why = '';
    if (run.v && run.v !== TIVIBRO_VERSION) why = 'TiviBro was updated';
    // On an Android box the app's install time says it (a test build keeps its version).
    else if (typeof Platform !== 'undefined' && Platform.updatedAt && Platform.updatedAt() > (run.t || 0)) why = 'TiviBro was updated';
    // Android closes the app when "Install unknown apps" is turned on for it, asked for by an update.
    else if (typeof Platform !== 'undefined' && Platform.permAskedAt && Platform.permAskedAt() > (run.t || 0) - 30000) why = 'Android closed it to let it install the update';
    else if (sys && run.boot && Math.abs(sys.bootAt - run.boot) > 120000) why = 'the TV restarted';
    else if (sys && (sys.power || []).some(function (p) { return p.t >= (run.t || 0) - 20000; })) why = 'the TV was turned off';
    if (why) { add('info', 'app', 'The last session ended when ' + why + ', ' + describe(run)); return null; }
    /* Without the helper there is no telling whether the TV went off (issue #82: the helper didn't start, and
       the session before ended five hours earlier).  A long gap then is most likely the TV switched off at
       the wall or losing power; a close that interrupts someone gets TiviBro opened again soon. */
    if (!sys && run.t && Date.now() - run.t > 45 * 60000) {
      add('info', 'app', 'The last session ended without TiviBro closing, ' + describe(run) + ' (' + Math.round((Date.now() - run.t) / 60000) + ' min ago).  TiviBro could not check whether the TV was turned off, so this is not counted as a crash.');
      return null;
    }
    var hist = []; try { hist = JSON.parse(localStorage.getItem('tivibro.crashes') || '[]') || []; } catch (e) {}
    hist = hist.filter(function (t) { return Date.now() - t < 3600e3; }); hist.push(run.t || Date.now());
    try { localStorage.setItem('tivibro.crashes', JSON.stringify(hist.slice(-10))); } catch (e) {}
    unclean = { s: run.s, at: run.t, up: run.t0 ? run.t - run.t0 : 0, text: describe(run), doing: run.doing || {}, heap: run.heap || 0, recent: hist.length, checked: !!sys };
    add('error', 'app', 'TiviBro closed unexpectedly last time, ' + unclean.text + (hist.length > 1 ? '.  ' + hist.length + ' times in the last hour.' : '.'));
    return unclean;
  }
  mark(true);
  setInterval(function () { if (!document.hidden) mark(true); }, 15000);
  document.addEventListener('visibilitychange', function () { mark(!document.hidden); persistNow(); });
  window.addEventListener('pagehide', function () { mark(false); persistNow(); });

  window.addEventListener('error', function (ev) {
    // "Script error." with no file or line: the browser hides an error from a worker (the TS player's
    // demuxer runs in one) or another origin.  It says nothing, it doesn't stop TiviBro, and it isn't
    // worth a "TiviBro hit an error" report (issue #37: one came from a channel switch that played fine).
    if (/^Script error\.?$/.test(ev.message || '') && !ev.filename && !ev.lineno) { add('warn', 'app', 'An error inside a playback library (the TV hides its details); TiviBro carried on'); return; }
    /* The HLS or DASH player setting the length of a stream it was already closing, as a reconnect opened the next
       one (issue #391: "Failed to set the 'duration' property on 'MediaSource'", and the channel played on).  Inside
       the library, nothing of TiviBro's stopped: not worth a "TiviBro hit an error" report. */
    if (/InvalidStateError/.test(ev.message || '') && /MediaSource|SourceBuffer/.test(ev.message || '') && /(hls|dash|mpegts)[^/]*\.js$/i.test(ev.filename || '')) {
      add('warn', 'app', 'The video player changed a stream it was closing; TiviBro carried on'); return;
    }
    add('error', 'app', 'Uncaught: ' + (ev.message || 'error') + ' at ' + (ev.filename || '').split('/').pop() + ':' + ev.lineno);
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    /* The MPEG-TS player's own reading, still finishing after the player was closed (it lets go of its event
       sender first): "Cannot read properties of null (reading 'emit')", after a movie that couldn't play (issue #118);
       "Cannot read property 'emit' of null" on the older Chromium of webOS 4 to 6 (issue #181).
       Nothing of TiviBro's stopped, so it isn't an error worth a report. */
    var msg = String(r && r.message || r || ''), stack = String(r && r.stack || '');
    if (/null \(reading 'emit'\)|property 'emit' of null|null is not an object \(evaluating '[^']*\.emit'\)/.test(msg) && (!stack || /mpegts|vendor/i.test(stack) || !/\/js\/(?!vendor)/.test(stack))) { add('warn', 'app', 'The MPEG-TS player finished reading after it was closed; TiviBro carried on'); return; }
    /* The DASH player handing its keys to the video while the last channel's keys were still being handed over, when
       channels with protected video are flicked through quickly: "InvalidStateError: Another request is in progress"
       (issue #402, the next channel played).  Inside the library, nothing of TiviBro's stopped. */
    if (/Another request is in progress/.test(msg) && !/\/js\/(?!vendor)/.test(stack)) { add('warn', 'app', 'The video player was still setting up the last channel\'s protected video; TiviBro carried on'); return; }
    /* The DASH player closing the last channel's key session after the box had already let it go: "Failed to execute
       'close' on 'MediaKeySession': The session is not callable" (issue #515, a protected channel on an Android TV
       box).  Inside the library, nothing of TiviBro's stopped. */
    if (/MediaKeySession/.test(msg) && /not callable|already closed/i.test(msg) && !/\/js\/(?!vendor)/.test(stack)) { add('warn', 'app', 'The video player closed the last channel\'s protected video late; TiviBro carried on'); return; }
    /* A read that failed with the network: "TypeError: Failed to fetch" with no TiviBro file in its stack (the MPEG-TS
       player's reading of a provider that was down, on webOS 4's Chromium 53 with no stack at all; issue #478).  The
       player's own net error is logged beside it and handled; kept as a warning, not sent as "TiviBro hit an error". */
    if (/^(TypeError: )?Failed to fetch$/.test(fmt(r)) && !/\/js\/(?!vendor)/.test(stack)) { add('warn', 'app', 'A stream\'s read failed on the network after the player moved on; TiviBro carried on'); return; }
    // Where it came from (the first file and line of its stack), so a report tells a library's from TiviBro's (issue #387).
    var at = (/(?:at |@)[^\n]*?([\w.\-]+\.js):(\d+)/.exec(stack) || []);
    add('error', 'app', 'Unhandled promise rejection: ' + fmt(r) + (at[1] ? ' at ' + at[1] + ':' + at[2] : ''));
  });

  function line(e) {
    var d = new Date(e.t);
    return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds()) + '  ' +
      (e.lv === 'error' ? 'ERROR ' : e.lv === 'warn' ? 'WARN  ' : e.lv === 'debug' ? 'debug ' : '      ') + e.c + '  ' + e.m;
  }

  setTimeout(sinkStart, 0);

  return {
    heapMB: heapMB,
    get sinking() { return sinkOn; },
    debug: function (c, m, d) { add('debug', c, m, d); },
    info: function (c, m, d) { add('info', c, m, d); },
    warn: function (c, m, d) { add('warn', c, m, d); },
    error: function (c, m, d) { add('error', c, m, d); },
    redact: redact, hideLinksFrom: hideLinksFrom,
    // This session first-class; earlier sessions available on request.
    lines: function (withPrevious) {
      var all = (withPrevious ? saved : []).concat(buf), out = [], last = null;
      all.forEach(function (e) {
        if (e.s !== last) { out.push('──── session started ' + new Date(e.t).toLocaleString() + ' ────'); last = e.s; }
        out.push(line(e));
      });
      return out;
    },
    /* This session's lines after line [n] (a number from an earlier since() or from seq), for the phone app's log
       that follows along as it's written: { seq, lines, gap }.  gap: some were dropped from memory before they were
       asked for (more than MAX came in between), so the caller should read the whole log again. */
    since: function (n) {
      n = Math.max(0, +n || 0);
      var out = buf.filter(function (e) { return e.n > n; });
      return { seq: seq, lines: out.map(line), gap: n < seq && (!out.length || out[0].n > n + 1) };
    },
    get seq() { return seq; },
    doing: function () { return Object.assign({}, doing); },   // what TiviBro is busy with now (state()), for a report's area
    clear: function () { buf = []; saved = []; nDebug = 0; try { localStorage.removeItem('tivibro.log'); } catch (e) {} },
    get verbose() { return detailed(); },
    // The viewer's choice: off also ends TiviBro's own few days (kept off until they run out).
    set verbose(v) { verbose = !!v; localStorage.setItem('tivibro.logVerbose', v ? '1' : '0'); if (!v && autoOn()) { auto.off = true; saveAuto(); } },
    /* On by TiviBro itself for days, saying why; not again while the viewer's "off" stands.  Each new reason moves
       the end out. */
    autoVerbose: function (days, why) {
      if (verbose || (auto && auto.off && auto.until > Date.now())) return;
      var was = autoOn();
      auto = { until: Date.now() + days * 86400e3, why: String(why || '') }; saveAuto();
      if (!was) add('info', 'log', 'Detailed logging on by itself for ' + days + ' days: ' + auto.why);
    },
    // How Detailed logging came to be on, for the report: 'on', 'on by itself until <date> (<why>)', or 'off'.
    get verboseWhy() { return verbose ? 'on' : autoOn() ? 'on by itself until ' + new Date(auto.until).toISOString().slice(0, 10) + ' (' + auto.why + ')' : 'off'; },
    get count() { return buf.length; },
    // What the app is doing, kept for the next start if TiviBro closes unexpectedly: state('guide', 'loading ...'), state('guide', '') when done.
    state: state,
    // Closing on purpose (Back twice, the update installer): not a crash.
    closing: function (asked) { if (asked) leaving = Date.now(); mark(false); persistNow(); },
    // A button pressed after the TV asked about exiting: still here (the answer was no).
    stillHere: function () { if (leaving) { leaving = 0; mark(!document.hidden); } },
    // The last session ended unexpectedly: { text, doing, heap, at, recent (how many in the last hour) } or null.
    get unclean() { return unclean; },
    /* How the last session ended, known at once: 'closed' (left, or put in the background), 'updated'
       (another version), 'open' (still open when it ended: a crash, or the TV going off) or '' (no last session). */
    get lastEnd() { return !prevRun || prevRun.s === session ? '' : !prevRun.open ? 'closed' : prevRun.v && prevRun.v !== TIVIBRO_VERSION ? 'updated' : 'open'; },
    // Decide about the last session once the helper answered (sys: its /ping sys, or null without it).
    settle: settle,
    // The last earlier session's uncaught error, if it had one: { s: session, m: message }.
    get lastCrash() { var last = saved.length ? saved[saved.length - 1].s : null, hit = null; saved.forEach(function (e) { if (e.s === last && e.lv === 'error' && /^(Uncaught|Unhandled)/.test(e.m)) hit = e; }); return hit; }
  };
})();
