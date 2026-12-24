/* Shared helpers.  Plain ES2018 so it runs on webOS 6 / Chromium 79 and up. */
var U = (function () {
  'use strict';

  var KEY = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, ESC: 27, BKSP: 8,
    CH_UP: 33, CH_DOWN: 34, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413, INFO: 457
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function debounce(fn, ms) {
    var t = 0;
    var d = function () {
      var a = arguments, s = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(s, a); }, ms);
    };
    d.cancel = function () { clearTimeout(t); };
    return d;
  }
  // The locale for dates in the language chosen (Settings > Language), else the TV's own.
  function loc() { return typeof I18n !== 'undefined' && I18n.lang() !== 'en' ? I18n.locale() : undefined; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  /* 12 or 24 hours (Settings > Appearance > Clock, discussion #71).  Automatic follows the TV's region:
     en-US is 7:30pm, en-GB, pl-PL and most others are 19:30. */
  var h24Memo = { k: '', v: false };
  function h24() {
    var c = typeof Store !== 'undefined' && Store.settings ? Store.settings.clock : '';
    if (c === '24') return true;
    if (c === '12') return false;
    var loc = '';
    try { loc = typeof I18n !== 'undefined' && I18n.detected ? String(I18n.detected().locale || '').replace('_', '-') : navigator.language; } catch (e) {}
    var lang = typeof I18n !== 'undefined' ? I18n.lang() : 'en', k = loc + '|' + lang;
    if (h24Memo.k === k) return h24Memo.v;
    var v = lang !== 'en';
    try {
      var o = new Intl.DateTimeFormat(loc || 'en-US', { hour: 'numeric' }).resolvedOptions();
      if (typeof o.hour12 === 'boolean') v = !o.hour12;
      else v = !/\s?[AaPp]\.?[Mm]\.?/.test(new Date(2020, 0, 1, 15).toLocaleTimeString(loc || 'en-US'));
    } catch (e) {}
    h24Memo = { k: k, v: v };
    return v;
  }
  // A running time in hours and minutes: "92 min" or 92 is "1 h 32 min"; under an hour stays "45 min".
  function runtime(v) {
    var n = typeof v === 'number' ? v : parseInt(String(v || ''), 10);
    if (!(n > 0)) return typeof v === 'string' ? v : '';
    return n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + n % 60 + ' min' : '') : n + ' min';
  }
  function hhmm(ts) {
    var d = new Date(ts);
    var h = d.getHours(), m = d.getMinutes();
    if (h24()) return h + ':' + pad(m);
    var ampm = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return h + ':' + pad(m) + ampm;
  }
  /* A date the way the TV writes dates (its region's locale): "Sat, Nov 21" in the US, "Sat 21 Nov" in the UK.
     weekday false: "Nov 21". */
  function tvLocale() {
    try { var l = typeof I18n !== 'undefined' && I18n.detected ? String(I18n.detected().locale || '').replace('_', '-') : ''; return l || navigator.language || 'en-US'; } catch (e) { return 'en-US'; }
  }
  function dateShort(ts, weekday) {
    var o = { month: 'short', day: 'numeric' }; if (weekday !== false) o.weekday = 'short';
    try { return new Date(ts).toLocaleDateString(tvLocale(), o); } catch (e) { return new Date(ts).toDateString().slice(0, 10); }
  }
  // "Today", "Tomorrow" or the weekday, for programme times in lists.
  function day(ts) {
    var d = new Date(ts), t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    var n = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - y) / 86400e3 + 0.5);
    var tr = typeof I18n !== 'undefined' ? I18n.t : function (x) { return x; }, loc = typeof I18n !== 'undefined' && I18n.lang() !== 'en' ? I18n.locale() : undefined;
    return n === 0 ? tr('Today') : n === 1 ? tr('Tomorrow') : n === -1 ? tr('Yesterday') : d.toLocaleDateString(loc, { weekday: 'short', month: n > 6 || n < -6 ? 'short' : undefined, day: n > 6 || n < -6 ? 'numeric' : undefined });
  }
  /* Languages for audio and subtitle choices.  Streams name tracks every way ("eng", "en-US",
     "English", "ENG 5.1"), so lang() reads any of them as a two-letter code. */
  var LANGS = [['en', 'English', 'eng'], ['es', 'Spanish', 'spa', 'español', 'espanol', 'castellano', 'latino'], ['fr', 'French', 'fra', 'fre', 'français', 'francais'],
    ['de', 'German', 'deu', 'ger', 'deutsch'], ['pt', 'Portuguese', 'por', 'português', 'portugues'], ['it', 'Italian', 'ita', 'italiano'], ['nl', 'Dutch', 'nld', 'dut', 'nederlands'],
    ['pl', 'Polish', 'pol', 'polski'], ['ar', 'Arabic', 'ara', 'عربي'], ['tr', 'Turkish', 'tur', 'türkçe', 'turkce'], ['hi', 'Hindi', 'hin'], ['ru', 'Russian', 'rus', 'русский'],
    ['el', 'Greek', 'ell', 'gre'], ['sv', 'Swedish', 'swe', 'svenska'], ['fi', 'Finnish', 'fin', 'suomi'], ['ro', 'Romanian', 'ron', 'rum'], ['uk', 'Ukrainian', 'ukr'], ['he', 'Hebrew', 'heb'],
    ['ja', 'Japanese', 'jpn'], ['ko', 'Korean', 'kor'], ['zh', 'Chinese', 'zho', 'chi', 'mandarin', 'cantonese']];
  function lang(s) {
    s = String(s || '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
    if (!s) return '';
    var head = s.split(/[- (.,|/]/)[0];
    for (var i = 0; i < LANGS.length; i++) {
      var L = LANGS[i];
      if (head === L[0]) return L[0];
      for (var j = 1; j < L.length; j++) { var w = L[j].toLowerCase(); if (head === w || (w.length > 3 && s.indexOf(w) >= 0)) return L[0]; }
    }
    return '';
  }
  // Small, fast string hash for stable keys (FNV-1a).
  function hash(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return h.toString(36);
  }
  // Xtream returns EPG titles base64 encoded UTF-8.
  function b64utf8(s) {
    if (!s) return '';
    try {
      var bin = atob(s), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) { return s; }
  }

  // fetch with a hard timeout, detailed error types and logging.
  //   err.kind: 'timeout' | 'network' (unreachable, DNS, or blocked by CORS) | 'http' | 'parse'
  //   err.status, err.body (first 300 chars), err.via ('helper' | 'direct'), err.ms
  var reqId = 0;
  /* Every web request the app makes: through the helper when it's on (or straight to the server), with a timeout, the
     provider's headers and readable errors, and it notes failures for Provider status. */
  function request(url, opts) {
    opts = opts || {};
    var id = ++reqId, t0 = Date.now();
    // always: through the helper whenever it runs, even on Connection: Direct (updates, discussion #60).
    /* A busy helper (Net.busy, issue #229) answers nothing: a login or a list through it timed out twice (30 s) and
       the playlist failed to load, though the provider answered the TV directly.  Asked directly meanwhile. */
    var busy = typeof Net !== 'undefined' && Net.busy && !opts.always;
    var real = typeof Net !== 'undefined' && !busy ? Net.wrap(url, opts.always ? { always: true } : undefined) : url;
    if (busy && Net.wrap(url) !== url && typeof Log !== 'undefined') Log.info('http', '#' + id + ' the network helper is busy: asked directly');
    var via = real !== url ? 'helper' : 'direct';
    var tag = '#' + id + ' ' + (opts.label || 'GET');
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); }, opts.timeout || 20000);
    if (typeof Log !== 'undefined') Log.debug('http', tag + ' -> ' + url + ' (' + via + ')');
    function fail(kind, msg, extra) {
      var e = new Error(msg);
      e.kind = kind; e.via = via; e.ms = Date.now() - t0;
      if (extra) for (var k in extra) e[k] = extra[k];
      // Is it the provider?  (provstatus.js: the status code, or what went wrong on the way.)
      if (typeof ProvStatus !== 'undefined') ProvStatus.note(url, false, e.status && kind === 'http' ? e.status : kind === 'parse' && /web page/.test(msg) ? 'html' : kind === 'timeout' ? 'timeout' : ((/E[A-Z]{3,}[A-Z_]*/.exec(msg) || [])[0] || ''), opts.label === 'guide' ? 'guide' : 'api');
      if (typeof Log !== 'undefined') Log.warn('http', tag + ' FAILED ' + kind + ' after ' + e.ms + 'ms via ' + via + ': ' + msg + '  url=' + url + (e.body ? '  body=' + JSON.stringify(e.body.slice(0, 200)) : ''));
      throw e;
    }
    var p = fetch(real, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .catch(function (err) {
        if (timedOut || (err && err.name === 'AbortError')) fail('timeout', 'No answer within ' + Math.round((opts.timeout || 20000) / 1000) + 's');
        // fetch() rejects with TypeError for DNS failure, refused connection, TLS failure and CORS
        // blocks alike; the browser deliberately hides which.  Through the helper, CORS is ruled out.
        fail('network', via === 'helper' ? 'The helper could not be reached' : 'Unreachable, or blocked by webOS because the server does not allow app requests (CORS)', { cause: err && err.message });
      })
      .then(function (r) {
        return r.text().then(function (txt) { return { r: r, txt: txt }; }, function (e) {
          fail(timedOut ? 'timeout' : 'network', 'Connection dropped while downloading (' + (e && e.message) + ')');
        });
      })
      .then(function (x) {
        var r = x.r, txt = x.txt, ms = Date.now() - t0;
        var ct = r.headers.get('content-type') || '';
        if (!r.ok) {
          // The helper answers 502 with the real reason (DNS, refused, TLS, timeout).
          var why = via === 'helper' && r.status === 502 && /^relay error:/.test(txt) ? txt.replace(/^relay error:\s*/, 'helper: ') : 'HTTP ' + r.status + ' ' + (r.statusText || '');
          fail('http', why, { status: r.status, body: txt.slice(0, 300), ctype: ct });
        }
        if (typeof Log !== 'undefined') Log.debug('http', tag + ' <- ' + r.status + ' ' + ct + ' ' + txt.length + ' bytes in ' + ms + 'ms');
        if (typeof ProvStatus !== 'undefined' && !/^\s*</.test(txt)) ProvStatus.note(url, true);
        if (opts.text) return txt;
        try { return JSON.parse(txt); }
        catch (e) {
          var looksHtml = /^\s*</.test(txt);
          fail('parse', looksHtml ? 'The server answered with a web page instead of data (wrong address, or blocked by a firewall or Cloudflare)'
            : txt.trim() === '' ? 'The server answered with an empty response (often a wrong username or password on Xtream panels)'
            : 'The server answered with something that is not JSON', { status: r.status, body: txt.slice(0, 300), ctype: ct });
        }
      })
      .finally(function () { clearTimeout(timer); });
    return { promise: p, abort: function () { if (ctl) ctl.abort(); } };
  }
  /* An HTTP status in plain words, for messages people read (who: 'helper' for TiviBro's network helper,
     'report' for the report service, anything else for the provider's server). */
  function httpSays(status, who) {
    var n = +status || 0;
    if (who === 'helper') {
      if (n === 403) return 'The network helper refused this request.  Close TiviBro and open it again; if it keeps happening, send a report from Settings > System.';
      if (n === 404) return 'The network helper doesn\'t know this request (HTTP 404).  Update TiviBro, then try again.';
      if (n === 413) return 'That was too big for the network helper to take.';
      if (n >= 500) return 'The network helper had a problem (HTTP ' + n + ').  Try again; if it keeps happening, send a report.';
      return 'The network helper answered with an error (HTTP ' + n + ').';
    }
    var w = who === 'report' ? 'The report service' : 'The server';
    if (n === 401 || n === 403) return w + ' refused access (HTTP ' + n + ').';
    if (n === 404) return w + ' has nothing at that address (HTTP 404).';
    if (n === 429) return w + ' says there were too many requests (HTTP 429).  Wait a minute and try again.';
    if (n === 502 || n === 503 || n === 504) return w + ' is down or too busy right now (HTTP ' + n + ').  Try again later.';
    if (n >= 500) return w + ' had a problem (HTTP ' + n + ').  Try again later.';
    return w + ' answered with an error (HTTP ' + n + ').';
  }
  /* A JSON answer read as text first, so an empty or web-page answer says what it was, not the browser's
     "Unexpected token < in JSON at position 0" (which said nothing to whoever saw it). */
  function readJSON(r, what) {
    return r.text().then(function (t) {
      try { return JSON.parse(t); }
      catch (e) {
        var w = what || 'The server';
        throw Object.assign(new Error(!t.trim() ? w + ' sent an empty answer (HTTP ' + r.status + ').'
          : /^\s*</.test(t) ? w + ' sent a web page instead of data (HTTP ' + r.status + ').  A firewall, proxy or sign-in page may be in the way.'
          : w + ' sent something TiviBro could not read (HTTP ' + r.status + ').'), { kind: 'parse', status: r.status });
      }
    });
  }
  function getJSON(url, timeout, label, always) { return request(url, { timeout: timeout, label: label, always: !!always }).promise; }
  function getText(url, timeout, label) { return request(url, { timeout: timeout, text: true, label: label }).promise; }

  // Messages (the toast): its timer, and the undo a message may offer (toast's o.undo).
  var toastT = 0, undoFn = null, undoUntil = 0;
  var WARN_RE = /\b(couldn'?t|can'?t|cannot|failed|fails|didn'?t|doesn'?t|isn'?t|won'?t|not |no longer|error|refused|unavailable|wrong|too many|offline)/i;
  var OK_RE = /^(added|saved|recording|recorded|restored|done|copied|sent|installed|learned|moved|renamed|connected|paired|downloaded|deleted|removed|cleared|turned on|buttons set|set for|reminder set)\b/i;
  var TOAST_ICON = { ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>' };
  function toastKind(msg, o) {
    if (o && TOAST_ICON[o.kind]) return o.kind;
    var m = String(msg || '');
    return WARN_RE.test(m) ? 'warn' : OK_RE.test(m) ? 'ok' : 'info';
  }
  /* A message: One look everywhere: an icon for the kind of message, the words, and a line along the bottom that runs out
     as the message goes.  [o]: {kind: 'ok' | 'info' | 'warn', undo: fn, big: true, title: words}.  big: a larger card
     in the middle of the screen, its title on a line of its own above the words (the provider's trouble: a small
     line at the bottom was hard to read from the sofa).  tag: a name toastHide(tag) can take it away by.  Without a kind it's guessed from the
     English words (a failure warns, something done is ok).  With undo, and a remote with colour buttons, Yellow
     undoes it while the message shows (ui.js asks undoNow before the screen's own Yellow).  act: the words beside
     Yellow when undo does something else than undo (fromstart.js: Watch from the start). */
  function toast(msg, ms, o) {
    var t = $('toast'); if (!t) return;
    ms = ms || 2600;
    var kind = toastKind(msg, o), text = typeof I18n !== 'undefined' ? I18n.t(msg) : msg;
    t.className = 'toast t-' + kind + (o && o.big ? ' t-big' : ''); t.innerHTML = '';
    t.setAttribute('data-tag', (o && o.tag) || '');
    var ic = document.createElement('span'); ic.className = 't-ic';
    ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + TOAST_ICON[kind] + '</svg>';
    var tx = document.createElement('span'); tx.className = 't-tx';
    if (o && o.title) { var hb = document.createElement('b'); hb.className = 't-title'; hb.textContent = o.title; tx.appendChild(hb); }
    tx.appendChild(document.createTextNode(text));
    t.appendChild(ic); t.appendChild(tx);
    undoFn = o && typeof o.undo === 'function' ? o.undo : null; undoUntil = undoFn ? Date.now() + ms : 0;
    if (undoFn && typeof Keymap !== 'undefined' && Keymap.colors && Keymap.colors()) {
      var u = document.createElement('span'); u.className = 't-undo';
      u.innerHTML = '<b class="k-yellow"></b>'; var act = (o && o.act) || 'Undo'; u.appendChild(document.createTextNode(typeof I18n !== 'undefined' ? I18n.t(act) : act));
      t.appendChild(u);
    }
    // The line runs out in the time the message shows (restarted for each message: a new element).
    var line = document.createElement('i'); line.className = 't-line'; line.style.animationDuration = ms + 'ms';
    t.appendChild(line);
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.add('hidden'); undoFn = null; }, ms);
  }
  // Takes away the message showing now when it is the one called [tag] (nothing else's): true when it did.
  function toastHide(tag) {
    var t = $('toast');
    if (!t || !tag || t.getAttribute('data-tag') !== tag || t.classList.contains('hidden')) return false;
    clearTimeout(toastT); t.classList.add('hidden'); t.setAttribute('data-tag', ''); undoFn = null;
    return true;
  }
  // Yellow while a message with undo shows: undo it (true: the press is used up).
  function undoNow() {
    if (!undoFn || Date.now() > undoUntil) { undoFn = null; return false; }
    var f = undoFn; undoFn = null; clearTimeout(toastT);
    var t = $('toast'); if (t) t.classList.add('hidden');
    f();
    return true;
  }

  /* A notice nobody asked for just now (the watchlist setting a reminder, say).  While a movie or episode
     plays full screen it waits, so nothing covers the subtitles (discussion #35), and shows once you're back:
     "While you watched: …".  Settings > Reminders and watchlist > Hold notices during movies (on unless switched off). */
  var held = [], heldT = 0;
  function watching() {
    return typeof Views !== 'undefined' && Views.full && Views.mode === 'vod' &&
      !(typeof Store !== 'undefined' && Store.settings && Store.settings.holdNotices === false);
  }
  function notice(msg, ms) {
    if (!watching()) { toast(msg, ms); return false; }
    held.push(msg);
    if (!heldT) heldT = setInterval(function () {
      if (watching() || !held.length) return;
      var first = held[0], more = held.length - 1;
      held = []; clearInterval(heldT); heldT = 0;
      toast('While you watched: ' + first + (more ? '  And ' + more + ' more.' : ''), 9000);
    }, 2000);
    return true;
  }

  // Run fn in idle time so big data jobs never block a keypress.
  var idle = window.requestIdleCallback || function (fn) { return setTimeout(function () { fn({ timeRemaining: function () { return 8; } }); }, 1); };

    // Describes a secret without revealing it, so a log photo can show a typo:
  // "10 chars: letters, digits" or "11 chars: letters, digits, SPACE, ends with space".
  function secretShape(v) {
    v = String(v || '');
    if (!v) return 'empty';
    var k = [];
    if (/[a-z]/.test(v)) k.push('lower'); if (/[A-Z]/.test(v)) k.push('upper'); if (/[0-9]/.test(v)) k.push('digits');
    if (/[^A-Za-z0-9\s]/.test(v)) k.push('symbols'); if (/\s/.test(v)) k.push('SPACE'); if (/[^\x20-\x7e]/.test(v)) k.push('NON-ASCII');
    var e = /^\s/.test(v) ? ', starts with space' : ''; e += /\s$/.test(v) ? ', ends with space' : '';
    return v.length + ' chars: ' + k.join(', ') + e;
  }
  // Colours: an accent from hue (0-359) and lightness (%), and which text colour reads on it.
  function hsl(h, l, sat) {
    var S = (sat == null ? 85 : sat) / 100, L = l / 100, a = S * Math.min(L, 1 - L);
    var f = function (n) { var k = (n + h / 30) % 12, c = L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return ('0' + Math.round(c * 255).toString(16)).slice(-2); };
    return '#' + f(0) + f(8) + f(4);
  }
  function luminance(hex) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0.5;
    var x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    var ch = [0, 2, 4].map(function (i) { var c = parseInt(x.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }
  /* How well text reads on a background, the way the eye sees it: APCA's lightness contrast (0.0.98G), about
     -108 to 106, negative for light text on dark.  Unlike the WCAG ratio it doesn't call black on a strong red
     the better choice: it is, by the ratio, yet white reads far better there from the sofa. */
  function apcaY(hex) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0.2;
    var x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    var c = [0, 2, 4].map(function (i) { return Math.pow(parseInt(x.substr(i, 2), 16) / 255, 2.4); });
    var y = 0.2126729 * c[0] + 0.7151522 * c[1] + 0.072175 * c[2];
    return y < 0.022 ? y + Math.pow(0.022 - y, 1.414) : y;
  }
  function apca(text, bg) {
    var t = apcaY(text), b = apcaY(bg), s;
    if (Math.abs(b - t) < 0.0005) return 0;
    if (b > t) { s = (Math.pow(b, 0.56) - Math.pow(t, 0.57)) * 1.14; return s < 0.1 ? 0 : (s - 0.027) * 100; }
    s = (Math.pow(b, 0.65) - Math.pow(t, 0.62)) * 1.14; return s > -0.1 ? 0 : (s + 0.027) * 100;
  }
  /* The text colour on an accent: white where it reads clearly better (APCA, by 10 or more: a strong red or blue),
     else dark (yellows, greens, pastels and oranges, where the two come out about even). */
  function onColor(hex) {
    return Math.abs(apca('#ffffff', hex)) >= Math.abs(apca('#0b0e1a', hex)) + 10 ? { fg: '#ffffff', dim: 'rgba(255,255,255,.9)' } : { fg: '#0b0e1a', dim: 'rgba(11,14,26,.82)' };
  }
  function mix(a, b, t) {
    var h = function (x) { x = x.replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); return [0, 2, 4].map(function (i) { return parseInt(x.substr(i, 2), 16); }); };
    var A = h(a), B = h(b);
    return '#' + A.map(function (v, i) { return ('0' + Math.round(v + (B[i] - v) * t).toString(16)).slice(-2); }).join('');
  }
  /* Subtitle lines into a caption box: one span per line (so a background box hugs each line), newlines kept
     between them, so textContent reads as the text itself. */
  function lines(el, text) {
    text = String(text || '');
    if (typeof Store !== 'undefined' && Store.settings && Store.settings.subSdh) text = sdh(text);
    if (typeof document === 'undefined' || !el.appendChild || !document.createTextNode) { el.textContent = text; return; }
    el.textContent = '';
    text.split('\n').forEach(function (l, i) {
      if (i) el.appendChild(document.createTextNode('\n'));
      if (l) { var sp = document.createElement('span'); sp.textContent = l; el.appendChild(sp); }
    });
  }
  /* Hearing-impaired notes out of a subtitle (Settings > Audio and subtitles > Leave out sound notes, discussion
     #100): [door slams] and (music) go, and a speaker's name in capitals before a line ("JOHN: Hi" -> "Hi").  A
     line left with nothing (or only a dash) goes too. */
  function sdh(text) {
    return String(text || '').split('\n').map(function (l) {
      return l.replace(/\[[^\]]*\]|\([^)]*\)/g, '').replace(/^(\s*-?\s*)[A-Z][A-Z0-9 .'&-]{0,30}:\s+/, '$1').replace(/\s{2,}/g, ' ').trim();
    }).filter(function (l) { return l && !/^[-–—\s]*$/.test(l); }).join('\n');
  }
  /* Watched: played this far (Settings > Movies and shows > Count as watched at; 90% at first, as Plex), or into its
     last minute.  Movies and shows from the provider, My media and recordings all use it. */
  function watchedFrac() { var p = typeof Store !== 'undefined' && Store.settings ? +Store.settings.watchedAt : 0; return (p >= 50 && p <= 100 ? p : 90) / 100; }
  function isWatchedAt(pos, dur) { return dur > 0 && (pos >= dur * watchedFrac() || pos > dur - 60); }
  /* TheTVDB's terms: whoever sees details that came from TheTVDB sees "Metadata provided by TheTVDB" with its address
     (thetvdb.com/api-information).  A line for a details screen, or null when these details aren't TheTVDB's. */
  function tvdbCredit(md) {
    if (!md || !(md.provider === 'TheTVDB' || /^tvdb:/.test(String(md.id || '')))) return null;
    return el('div', 'tvdb-credit', (typeof I18n !== 'undefined' ? I18n.t('Metadata provided by TheTVDB') : 'Metadata provided by TheTVDB') + '  ·  thetvdb.com');
  }
  return {
    watchedFrac: watchedFrac, isWatchedAt: isWatchedAt, tvdbCredit: tvdbCredit,
    lines: lines, sdh: sdh, notice: notice, hsl: hsl, luminance: luminance, apca: apca, onColor: onColor, mix: mix,
    runtime: runtime, secretShape: secretShape, KEY: KEY, $: $, el: el, clamp: clamp, debounce: debounce, hhmm: hhmm, day: day, dateShort: dateShort, tvLocale: tvLocale, LANGS: LANGS, lang: lang, hash: hash,
    b64utf8: b64utf8, request: request, readJSON: readJSON, httpSays: httpSays, getJSON: getJSON, getText: getText, toast: toast, toastHide: toastHide, undoNow: undoNow, idle: idle, pad: pad, loc: loc };
})();
