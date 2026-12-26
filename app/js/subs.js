/* Subtitles for movies and shows (discussion #19): find them on OpenSubtitles.com, move them earlier or
   later, and line one up with another that is already in time.
   - Find subtitles: a search filled in from what's playing (title, year, season and episode), which you
     can change (for a title the subtitle sites know by another name), in your subtitle languages.
     The helper asks OpenSubtitles (service/subtitles.js) with the viewer's own free API key; with a free
     account too, 20 downloads a day instead of 5.
   - Timing: + / - 0.1 s and 1 s, for subtitles a little early or late (any track whose lines can be read),
     and a frame rate fix (23.976, 24, 25 fps) for lines that drift further out of time as the film goes on.
   - Line up with another track: finds the shift (and a frame-rate difference, 23.976 / 24 / 25 fps)
     that best matches a subtitle already in time, like AutoSubSync does with a reference subtitle.
   - Drawing: TiviBro draws the lines itself (drawLines), exactly the ones whose time includes now, and
     hides the TV's own drawing of them, which could leave a line stuck on screen after its times moved.
   The key and login are kept in localStorage 'tivibro.subs', out of problem reports; backups carry them (always
   encrypted: webedit.js Backup). */
var Subs = (function () {
  'use strict';
  var KEY = 'tivibro.subs';
  // Croatian, Serbian and Bosnian (discussion #109): one Ex-Yu viewer reads all three, so each can be picked.
  var EXTRA = [['ea', 'Spanish (Latin America)'], ['pt-br', 'Portuguese (Brazil)'], ['zh-tw', 'Chinese (traditional)'], ['hr', 'Croatian'], ['sr', 'Serbian'], ['bs', 'Bosnian']];
  var state = read(), added = [], delay = 0, rate = 1, delayTimer = 0, lastFind = null, version = 0;

  function read() { try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
  function langs() {
    var l = Store.settings.subLangs;
    if (Array.isArray(l) && l.length) return l;
    var a = Store.settings.audioLang === 'orig' ? '' : Store.settings.audioLang;
    return [Store.settings.subsLang || a || 'en'];
  }
  function langList() { return U.LANGS.map(function (l) { return [l[0], l[1]]; }).concat(EXTRA); }
  function langName(code) { var l = langList().filter(function (x) { return x[0] === code; })[0]; return l ? l[1] : code; }

  /* ---------- the helper ---------- */
  function ask(route, body, ms) {
    if (!Net.port) return Promise.reject(new Error('The TiviBro helper is not running.  Close TiviBro and open it again.'));
    return new Promise(function (resolve, reject) {
      var done = false, timer = setTimeout(function () { if (!done) { done = true; reject(new Error('OpenSubtitles did not answer in time.')); } }, ms || 30000);
      Net.ctlFetch('http://127.0.0.1:' + Net.port + '/media/subs/' + route, { method: 'POST', cache: 'no-store', headers: ({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (done) return; done = true; clearTimeout(timer); if (j && j.error) reject(new Error(j.message || j.error)); else resolve(j); },
          function () { if (done) return; done = true; clearTimeout(timer); reject(new Error('Could not reach the helper.')); });
    });
  }
  // A login token lasts about a day; sign in again when it is older than 20 hours.
  function token() {
    if (!state.user || !state.pass) return Promise.resolve('');
    if (state.token && Date.now() - (state.tokenAt || 0) < 20 * 3600e3) return Promise.resolve(state.token);
    return ask('login', { key: state.key, user: state.user, pass: state.pass }).then(function (j) { state.token = j.token; state.tokenAt = Date.now(); state.allowed = j.allowed; save(); return j.token; },
      function (e) { Log.warn('subs', 'OpenSubtitles sign-in failed: ' + e.message); return ''; });
  }
  function setKey(k) {
    k = String(k || '').trim();
    if (k && !/^[A-Za-z0-9]{16,64}$/.test(k)) throw new Error('That does not look like an OpenSubtitles API key (letters and numbers, from your profile at opensubtitles.com).');
    state.key = k; state.token = ''; save();
  }
  function signIn(user, pass) {
    state.user = String(user || '').trim(); state.pass = String(pass || ''); state.token = ''; save();
    if (!state.user) { state.pass = ''; save(); return Promise.resolve(null); }
    return token().then(function (t) { if (!t) throw new Error('OpenSubtitles did not accept that username and password.'); return state.allowed; });
  }

  /* ---------- setting it up, step by step ----------
     For anyone, on the TV or from the phone app's Settings (the same menus come to the phone): an account,
     a key for TiviBro (what to tick on the form), paste it, a quick check that OpenSubtitles takes it, then
     an optional sign-in.  Coming back within half an hour carries on at the same step, so someone who left
     the menu open while making the key, or answered from the phone after a while, isn't sent back to the start. */
  var guideStep = 1, guideAt = 0;
  /* Settings > Subtitles > Set up OpenSubtitles: three steps (a free account, an API key, logging in), each a menu
     that comes back to where it was for 30 minutes. */
  function setup(step, after) {
    if (!step) step = Date.now() - guideAt < 1800000 ? guideStep : 1;
    guideStep = step; guideAt = Date.now();
    var go = function (n) { return function () { setup(n, after); }; }, again = go(step);
    if (step === 1) return UI.menu('Set up OpenSubtitles, step 1 of 3: a free account', [
      { label: 'On your phone or computer, open opensubtitles.com', sub: 'The .com site (not the old .org one).  Press Sign up, and confirm the email they send.', action: again },
      { label: 'I have an account', sub: 'Next: make a key for TiviBro', action: go(2) },
      { label: 'Not now', sub: 'Carry on later from Settings > Audio and subtitles' }
    ]);
    if (step === 2) return UI.menu('Set up OpenSubtitles, step 2 of 3: a key for TiviBro', [
      { label: 'Signed in, open opensubtitles.com/consumers', sub: 'It is also in your profile, under API consumers.  Press New consumer.', action: again },
      { label: 'Name: TiviBro.  Keep "Allow anonymous downloads" ticked', sub: '"Under dev" can be ticked too: it allows 100 downloads a day.  Press Save.', action: again },
      { label: 'I see my API key', sub: 'Next: paste it into TiviBro', action: go(3) },
      { label: 'Back', action: go(1) }
    ]);
    if (step === 3) return UI.prompt('Set up OpenSubtitles, step 3 of 3: paste the API key', '', function (k) {
      if (!String(k || '').trim()) return setup(2, after);
      try { setKey(k); } catch (e) { U.toast(e.message, 7000); return setup(3, after); }
      U.toast('Checking the key with OpenSubtitles…', 4000);
      ask('search', { key: state.key, token: '', query: 'the matrix', year: '1999', type: 'movie', langs: ['en'] }, 20000).then(function () {
        guideStep = 4; guideAt = Date.now(); setup(4, after);
      }, function (e) {
        if (/refused the API key/.test(e.message)) { setKey(''); U.toast('OpenSubtitles didn\'t take that key.  Copy it again (the long code under API key) and paste it once more.', 8000); return setup(3, after); }
        Log.warn('subs', 'Could not check the key: ' + e.message);
        setup(4, after);                                  // no answer just now: keep it, it's checked on the first search
      });
    }, 'The long code under "API key" on that page.  Typing it from the TiviBro phone app is easiest: Settings > Online services.', true, 'Save');
    guideStep = 1; guideAt = 0;
    UI.menu('OpenSubtitles is set up', [
      { label: 'Sign in for more downloads (optional)', sub: 'Without signing in: 5 a day (100 with "Under dev" ticked).  Signed in with your free account: 20.', action: function () {
        UI.prompt('OpenSubtitles username', state.user || '', function (u) {
          if (!u.trim()) { if (after) after(); return; }
          UI.prompt('Password for ' + u.trim(), '', function (p) {
            U.toast('Signing in…');
            signIn(u, p).then(function (n) { U.toast('Signed in' + (n ? ': ' + n + ' downloads a day' : ''), 5000); if (after) after(); }, function (e) { U.toast(e.message, 6000); if (after) after(); });
          }, 'Kept on this TV only, to sign in again each day.', true);
        }, 'The one you signed up with.');
      } },
      { label: 'Done', sub: 'Find subtitles is in Subtitles while a movie or episode plays', action: function () { if (after) after(); } }
    ]);
  }

  /** Test the saved key (and the sign-in, if any), as TMDB's Test does: a message saying what works. */
  function test() {
    if (!state.key) return Promise.reject(new Error('No OpenSubtitles key is saved yet.'));
    return ask('search', { key: state.key, token: '', query: 'the matrix', year: '1999', type: 'movie', langs: ['en'] }, 20000).then(function () {
      if (!state.user) return 'The OpenSubtitles key works.  Not signed in: 5 downloads a day (100 if the key is marked Under dev).';
      state.token = ''; save();
      return token().then(function (t) {
        return t ? 'The key works, and you are signed in as ' + state.user + (state.allowed ? ': ' + state.allowed + ' downloads a day.' : '.') : 'The key works, but OpenSubtitles did not accept the username and password.  Sign in again.';
      });
    }, function (e) {
      if (/refused the API key/.test(e.message)) throw new Error('OpenSubtitles refused this key.  Copy it again from opensubtitles.com/consumers and paste it once more.');
      throw new Error('Could not check the key just now: ' + e.message);
    });
  }

  /* ---------- what's playing ---------- */
  // "EN - The Matrix (1999) [4K]" -> "The Matrix"
  function clean(t) {
    return String(t || '').replace(/^\s*(\[[^\]]{1,8}\]|\|[^|]{1,8}\||[A-Z]{2,4}\s*[-:|]\s+)/, '')
      .replace(/[([]?\b(4k|uhd|fhd|hd|sd|1080p|720p|2160p|multi[- ]?subs?|hevc|x26[45])\b[)\]]?/ig, '').replace(/\s{2,}/g, ' ').trim()
      .replace(/\s*[([]\s*(19|20)\d\d\s*[)\]]\s*$/, '').replace(/[\s\-|:]+$/, '').trim();
  }
  // What to search OpenSubtitles for, from what is playing: movie or episode, its name, year, season and number, and its TMDB id when known.
  function guess(meta) {
    var it = meta && meta.item || {}, q = { type: 'movie', query: '', year: '', season: 0, episode: 0, tmdb: '' };
    /* An episode from My media: the show's name, its season and number (the search said "S1E2 Episode 2", which no
       subtitle site knows).  The name from the library, else from the file's ("Cunk on Cinema - S01E02 - ..."). */
    if (it.kind === 'episode' && it.showId && !it.ep) {
      var fm = /^(.*?)[\s._-]+\(?(?:19|20)?\d{0,2}\)?[\s._-]*S\d{1,2}E\d{1,3}/i.exec(String(it.file || ''));
      q.type = 'episode'; q.season = +it.season || 0; q.episode = +it.number || 0;
      q.query = clean((typeof Media !== 'undefined' && Media.showTitle && Media.showTitle(it.showId)) || (fm ? fm[1].replace(/[._]/g, ' ') : '') || String(meta.title || ''));
      // The show's TMDB id when My media knows it: OpenSubtitles finds a new show's episodes by id that its
      // name search misses (The Altruists, two days after it came out).
      q.tmdb = (typeof Media !== 'undefined' && Media.showTmdb && Media.showTmdb(it.showId)) || '';
      return q;
    }
    if (it.ep) { q.type = 'episode'; q.query = clean(String((meta.show && meta.show.name) || meta.title || '').split(/\s{3}/)[0]); q.season = +it.season || 0; q.episode = +it.num || 0; }
    else {
      q.query = clean(it.name || it.title || meta && meta.title); q.year = String(it.year || meta && meta.sub || '').slice(0, 4);
      var mid = /^tmdb:(\d+)$/.exec(String(it.metadata && it.metadata.id || it.tmdb_id || ''));      // a My media movie TMDB knows
      if (mid) q.tmdb = mid[1];
      else if (it.metadata && /^\d+$/.test(it.metadata.tmdb || '')) q.tmdb = it.metadata.tmdb;          // one matched on TheTVDB, with its TMDB link
    }
    if (!/^\d{4}$/.test(q.year)) { var y = /\b(19|20)\d\d\b/.exec(it.name || it.title || meta && meta.title || ''); q.year = y ? y[0] : ''; }
    return q;
  }

  /* ---------- subtitle files ---------- */
  function time(t) { var m = /(?:(\d+):)?(\d+):(\d+)[,.](\d{1,3})/.exec(t); if (!m) return NaN; return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +('0.' + (m[4] + '00').slice(0, 3)); }
  // SRT or WebVTT (and ASS dialogue lines) to [{ s, e, text }].
  function parse(text) {
    var out = [];
    text = String(text || '').replace(/\r\n?/g, '\n');
    if (/^\[Script Info\]/m.test(text)) {
      text.split('\n').forEach(function (l) {
        var m = /^Dialogue:\s*[^,]*,(\d+:\d\d:\d\d\.\d\d),(\d+:\d\d:\d\d\.\d\d),(?:[^,]*,){6}(.*)$/.exec(l);
        if (m) out.push({ s: time(m[1]), e: time(m[2]), text: top(m[3].replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').trim(), place('tags', m[3])) });
      });
    } else {
      text.split(/\n{2,}/).forEach(function (b) {
        var lines = b.split('\n'), i = 0;
        while (i < lines.length && lines[i].indexOf('-->') < 0) i++;
        if (i >= lines.length) return;
        var m = /([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(lines[i]);
        if (!m) return;
        var raw = lines.slice(i + 1).join('\n'), t = raw.replace(/\{\\[^}]*\}/g, '').replace(/<(?!\/?[ibu]>)[^>]+>/gi, '').trim();
        if (t) out.push({ s: time(m[1]), e: time(m[2]), text: top(t, place('tags', raw) || place('vtt', lines[i])) });
      });
    }
    return out.filter(function (c) { return isFinite(c.s) && isFinite(c.e) && c.e > c.s; }).sort(function (a, b) { return a.s - b.s; });
  }
  /* Lines the file puts at the top ({\an8}, line:0): marked for SubPlace (subplace.js), which draws them up there. */
  function place(kind, x) { return typeof SubPlace !== 'undefined' && (kind === 'tags' ? SubPlace.fromTags(x) : SubPlace.fromVtt(x)); }
  function top(text, on) { return on && typeof SubPlace !== 'undefined' ? SubPlace.mark(text, true) : text; }
  function video() { return document.getElementById('video'); }
  /* video.addTextTrack: its lines stay put when the player reconnects (a <track> element with no file can
     lose them).  Such a track can't be removed, so when the video ends it is switched off and left out
     of every list (gone()). */
  var dead = [];
  function addTrack(label, lang, cues, quiet) {
    var v = video(), tr = v.addTextTrack('subtitles', label, lang || '');
    if (!quiet) { for (var i = 0; i < v.textTracks.length; i++) if (v.textTracks[i] !== tr && v.textTracks[i].kind === 'subtitles') v.textTracks[i].mode = 'disabled'; }
    tr.mode = quiet ? 'hidden' : 'showing';
    cues.forEach(function (c) { try { var p = placed(c.s, c.e), q = typeof SubPlace !== 'undefined' ? SubPlace.cue(p.s, p.e, c.text) : new VTTCue(p.s, p.e, c.text); q._s0 = c.s; q._e0 = c.e; tr.addCue(q); } catch (e) {} });
    added.push(tr);
    version++;
    startDrawing();
    drawLines();
    return tr;
  }
  function gone(t) { return dead.indexOf(t) >= 0; }
  // A track made elsewhere whose video ended (the box's own player's subtitles, boxvideo.js): off, and left out from now on.
  function retire(t) { if (!t || gone(t)) return; try { t.mode = 'disabled'; } catch (e) {} dead.push(t); version++; }
  /* Subtitle files beside a My media video (service/sidecar.js; St Denis Medical's .srt that Plex showed and
     TiviBro didn't): q { source, path } for a movie or { source, handle } for an episode.  Each comes in as a
     track named for its language (and Forced or SDH), in the Subtitles menu, and one turns on as embedded
     tracks do (Settings > Audio and subtitles, or what you chose for this title or show last time). */
  var sideToken = 0;
  function post(route, body, ms) {
    if (!Net.port) return Promise.reject(new Error('no helper'));
    return Promise.race([Net.ctlFetch('http://127.0.0.1:' + Net.port + '/media/' + route, { method: 'POST', cache: 'no-store', headers: ({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) }).then(function (r) { return r.json(); }),
      new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms || 20000); })]);
  }
  /* Loads a movie's own subtitle files (beside it on the share or in the My media library), picking the one in your
     language first. */
  function sidecar(q) {
    var my = ++sideToken, v = video();
    if (!q || !q.source || (!q.path && !q.handle && !(q.subs && q.subs.length))) return Promise.resolve(0);
    return post(q.handle ? 'library/sidecar' : 'sidecar', q.handle ? { source: q.source, handle: q.handle } : { source: q.source, path: q.path || '', subs: q.subs || undefined }).then(function (r) {
      var list = (r && r.subs) || [], want = Store.settings.subsLang || langs()[0] || '';
      if (my !== sideToken || !list.length) return 0;
      // Your language first, then the rest; at most 6.
      list = list.slice().sort(function (a, b) { return ((b.lang === want) - (a.lang === want)) || ((a.forced || a.sdh) - (b.forced || b.sdh)); }).slice(0, 6);
      if (typeof Log !== 'undefined') Log.info('subs', 'Subtitle files beside it: ' + list.map(function (x) { return x.name; }).join(', '));
      var made = [];
      return list.reduce(function (p, x) {
        return p.then(function () {
          if (my !== sideToken || video() !== v) return;
          return post('sidecar/get', { source: q.source, path: x.path, lang: x.lang }, 30000).then(function (g) {
            var cues = g && g.text ? parse(g.text) : [];
            if (!cues.length || my !== sideToken) return;
            var label = (x.lang ? langName(x.lang) : shortName(x.name.replace(/\.[^.]+$/, ''), 30)) + (x.forced ? ' (forced)' : x.sdh ? ' (SDH)' : '');
            var tr = addTrack(label, x.lang, cues, true); tr._forced = !!x.forced; tr._sidecar = true; made.push(tr);
          }, function () {});
        });
      }, Promise.resolve()).then(function () {
        if (my !== sideToken || !made.length) return made.length;
        var vid = video(), on = made.filter(function (t) { return autoOn(t, vid); })[0];
        if (on) { for (var i = 0; i < vid.textTracks.length; i++) if (vid.textTracks[i] !== on && vid.textTracks[i].kind === 'subtitles') vid.textTracks[i].mode = 'disabled'; on.mode = 'showing'; }
        made.forEach(function (t) { if (t !== on) t.mode = 'disabled'; });
        if (typeof Log !== 'undefined') Log.info('subs', made.length + ' subtitle file' + (made.length === 1 ? '' : 's') + ' added' + (on ? ', "' + on.label + '" on' : ''));
        return made.length;
      });
    }, function () { return 0; });
  }
  function reset() {
    forget();
    keepTiming();
    subject = '';
    added.forEach(function (t) { try { t.mode = 'disabled'; } catch (e) {} dead.push(t); });
    added = []; delay = 0; rate = 1; clearInterval(delayTimer); delayTimer = 0; lined = {}; version++;
    startDrawing();
  }

  /* ---------- downloads kept for a while (discussion #19) ----------
     A movie stopped on a work night and finished at the weekend gets its subtitles back without another
     download (they count against OpenSubtitles' daily limit).  Downloads are kept per movie or episode,
     with the timing that was set, for Settings > Audio and subtitles > Keep downloaded subtitles (a week unless
     changed; Off keeps none).  At most 3 per title and about 1.5 MB in all, the oldest go first. */
  var KEPT = 'tivibro.subsKept', KEPT_CHARS = 1500000, subject = '';
  function keepDays() { var d = Store.settings.keepSubs; return d === 0 ? 0 : +d > 0 ? +d : 7; }
  function keptAll() {
    var o = null, days = keepDays(), old = Date.now() - days * 86400e3;
    try { o = JSON.parse(localStorage.getItem(KEPT) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') o = {};
    Object.keys(o).forEach(function (k) { if (!days || !o[k] || !(o[k].at > old)) delete o[k]; });
    return o;
  }
  function keptSave(o) {
    var keys = Object.keys(o).sort(function (a, b) { return o[a].at - o[b].at; }), text = JSON.stringify(o);
    while (keys.length && text.length > KEPT_CHARS) { delete o[keys.shift()]; text = JSON.stringify(o); }
    try { if (keys.length) localStorage.setItem(KEPT, text); else localStorage.removeItem(KEPT); } catch (e) {}
  }
  function keep(label, lang, cues) {
    if (!subject || !keepDays()) return;
    var o = keptAll(), r = o[subject] || { subs: [] };
    r.subs = r.subs.filter(function (x) { return x.label !== label; }).concat([{ label: label, lang: lang, c: cues.map(function (c) { return [c.s, c.e, c.text]; }) }]).slice(-3);
    r.at = Date.now(); r.delay = delay; r.rate = rate;
    o[subject] = r;
    keptSave(o);
  }
  function keepTiming() {
    if (!subject || !added.length || !keepDays()) return;
    var o = keptAll(), r = o[subject];
    if (!r) return;
    r.delay = delay; r.rate = rate; r.at = Date.now();
    keptSave(o);
  }
  /** A movie or episode starts: what was downloaded for it in the last days comes back, the last one on. */
  function restore(meta) {
    subject = meta && meta.id != null ? 'v:' + meta.id : '';
    if (!subject || !keepDays() || typeof document === 'undefined') return 0;
    var r = keptAll()[subject];
    if (!r || !r.subs || !r.subs.length) return 0;
    delay = +r.delay || 0; rate = +r.rate > 0 ? +r.rate : 1; timed();
    var v = video();
    if (v) v._subsChoice = true;
    r.subs.forEach(function (x) { addTrack(x.label, x.lang, x.c.map(function (c) { return { s: c[0], e: c[1], text: c[2] }; })); });
    var last = r.subs[r.subs.length - 1];
    Log.info('subs', 'Kept subtitles back: ' + r.subs.map(function (x) { return x.label; }).join(', '));
    U.toast(last.label + ' is on again, from last time.' + (delay || rate !== 1 ? '  With your timing.' : ''), 5000);
    return r.subs.length;
  }
  /** Settings: how many titles have subtitles kept now. */
  function forgetKept() { try { localStorage.removeItem(KEPT); } catch (e) {} }

  /* ---------- timing ---------- */
  function cuesOf(t) { var c = t && t.cues, out = []; for (var i = 0; c && i < c.length; i++) out.push(c[i]); return out; }
  // Every cue keeps its own time (_s0) and shows at that time plus the delay.  Tracks that are still
  // filling in (subtitles read from the file as it plays) get the delay as their lines arrive.
  /* A track that was lined up keeps that (by its name and language): subtitles read from a movie file
     come back as new lines, on a new track even, after a seek or reconnect (mkvsubs.js), and get the
     same scale and shift as they arrive (fresh()). */
  var lined = {};
  function trackKey(t) { return (t.label || '') + '|' + (t.language || ''); }
  /* Where a line shows: its own time, scaled for the frame rate fix, plus the delay.  A line moved
     before 0 still ends after it starts. */
  function placed(s0, e0) { var s = Math.max(0, s0 * rate + delay); return { s: s, e: Math.max(s + 0.05, e0 * rate + delay) }; }
  function fix(t) {
    var map = lined[trackKey(t)];
    cuesOf(t).forEach(function (c) {
      if (c._s0 == null) { c._s0 = map ? c.startTime * map.scale + map.off : c.startTime; c._e0 = map ? c.endTime * map.scale + map.off : c.endTime; }
      var p = placed(c._s0, c._e0);
      if (Math.abs(c.startTime - p.s) > 0.001 || Math.abs(c.endTime - p.e) > 0.001) {
        // End first when a line moves later, start first when it moves earlier: it never has its end before its start.
        try { if (p.s > c.startTime) { c.endTime = p.e; c.startTime = p.s; } else { c.startTime = p.s; c.endTime = p.e; } } catch (x) {}
        version++;
      }
    });
  }
  function applyDelay() {
    var v = video(), t = v && v.textTracks;
    for (var i = 0; t && i < t.length; i++) {
      if ((t[i].kind !== 'subtitles' && t[i].kind !== 'captions') || gone(t[i])) continue;
      fix(t[i]);
    }
    drawLines();
  }
  function fresh(t) { if (t && (delay || rate !== 1 || lined[trackKey(t)])) fix(t); }
  function timed() { clearInterval(delayTimer); delayTimer = delay || rate !== 1 || Object.keys(lined).length ? setInterval(applyDelay, 2000) : 0; }
  function setRate(r) { rate = r > 0.5 && r < 2 ? r : 1; applyDelay(); timed(); keepTiming(); return rate; }
  function shift(d) {
    delay = Math.round((delay + d) * 10) / 10;
    applyDelay();
    timed();
    keepTiming();
    return delay;
  }

  /* ---------- drawing the lines (discussion #19) ----------
     The TV drew subtitle lines itself, and a line whose times changed while it was on screen (Timing,
     Line up, or the frame rate fix, every 2 s while lines arrive) could stay there, with newer lines
     drawn over it until the subtitle was switched off and on.  Now TiviBro draws them: four times a
     second, exactly the lines whose start is at or before now and whose end is after it, and the TV's
     own drawing is hidden (video.subs-drawn::cue).  Subtitles read from a movie file have their own
     drawing (mkvsubs.js) and are left to it. */
  var shots = [], board = null, boardText = null, drawTimer = 0;
  // A track's lines as a plain list in start order, rebuilt when the track or its times change.
  function snapshot(t) {
    var c = t.cues, n = c ? c.length : 0, now = Date.now();
    for (var k = 0; k < shots.length; k++) {
      var h = shots[k];
      if (h.t !== t) continue;
      if (h.n === n && h.v === version && now - h.at < 2000) return h;
      shots.splice(k, 1); break;
    }
    var list = [], longest = 0;
    for (var i = 0; i < n; i++) {
      var s = c[i].startTime, e = c[i].endTime;
      if (!(e > s)) continue;                       // a line with its end before its start never shows
      list.push({ s: s, e: e, text: typeof SubPlace !== 'undefined' ? SubPlace.lineOf(c[i]) : c[i].text });
      if (e - s > longest) longest = e - s;
    }
    list.sort(function (a, b) { return a.s - b.s; });
    var shot = { t: t, n: n, v: version, at: now, list: list, longest: longest };
    shots.unshift(shot); shots.length = Math.min(shots.length, 8);
    return shot;
  }
  // The lines on screen at time t: every line that has started and not yet ended, nothing else.
  function linesAt(list, longest, t) {
    var lo = 0, hi = list.length, out = [];
    while (lo < hi) { var mid = (lo + hi) >> 1; if (list[mid].s <= t) lo = mid + 1; else hi = mid; }
    for (var i = lo - 1; i >= 0 && list[i].s > t - longest - 0.001; i--) if (list[i].e > t) out.unshift(list[i].text);
    return out;
  }
  /* The lines due now, from every subtitle track that's on, drawn over the picture in full screen (4 times a second,
     startDrawing): at the bottom, or at the top where the subtitle file says so (subplace.js). */
  function drawLines() {
    var v = video();
    if (!v || !v.textTracks || !v.parentNode) return;
    var stage = v.parentNode, full = !stage.classList || stage.classList.contains('full'), lines = [], drawing = false, t = (v.currentTime || 0) + (v._tbOffset || 0);   // converted sound: see player.js
    for (var i = 0; full && i < v.textTracks.length; i++) {
      var tr = v.textTracks[i];
      if (tr.kind !== 'subtitles' || tr.mode !== 'showing' || tr._tbMkv || gone(tr)) continue;
      drawing = true;
      var sh = snapshot(tr);
      lines = lines.concat(linesAt(sh.list, sh.longest, t));
    }
    if (v.classList) v.classList.toggle('subs-drawn', drawing);
    if (!board && !drawing) return;
    if (!board) { board = document.createElement('div'); board.className = 'subs-captions'; }
    if (board.parentNode !== stage) stage.appendChild(board);
    lines = lines.map(function (l) { return String(l).replace(/<\/?(?:b|i|u|font)(?:\s[^>]*)?>/gi, ''); });
    if (typeof SubPlace !== 'undefined') return SubPlace.show(board, lines);
    var text = lines.join('\n');
    if (text !== boardText) { if (U.lines) U.lines(board, text); else board.textContent = text; board.style.display = text ? '' : 'none'; boardText = text; }
  }
  /* Subtitles that turn themselves off (issue #86: on for a while, then gone, still on in the menu, back after
     picking another language and this one again).  The subtitle on is remembered while it shows; if none shows
     any more and nobody picked anything in the menu since (Off included), it is put back on.  Whatever turned it
     off (the TV's player, a track list changing under it), the viewer's choice wins. */
  var kept = { key: null, rev: null, told: 0 };
  function keyOf(t) { return (t.label || '') + '|' + (t.language || ''); }
  function keepOn(v) {
    var list = v.textTracks, on = null, subsList = [];
    for (var i = 0; list && i < list.length; i++) {
      var t = list[i];
      if (t.kind !== 'subtitles' || gone(t)) continue;
      subsList.push(t);
      if (t.mode === 'showing' && !on) on = t;
    }
    if (on) { kept.key = keyOf(on); kept.rev = v._subsRev || 0; return; }
    if (!kept.key || (v._subsRev || 0) !== kept.rev || (v._subsChoice && v._subsWantKey === '')) { if ((v._subsRev || 0) !== kept.rev) kept.key = null; return; }
    for (var j = 0; j < subsList.length; j++) if (keyOf(subsList[j]) === kept.key) {
      subsList[j].mode = 'showing';
      if (Date.now() - kept.told > 300000) { kept.told = Date.now(); if (typeof Log !== 'undefined') Log.warn('subs', 'The subtitle turned itself off; on again (' + (subsList[j].label || subsList[j].language || 'track') + ')'); }
      return;
    }
  }
  function forget() { kept.key = null; }
  function startDrawing() { if (!drawTimer && typeof document !== 'undefined') drawTimer = setInterval(function () { try { var v = video(); if (v && v.textTracks) keepOn(v); } catch (e) {} try { drawLines(); } catch (e) {} }, 250); }

  /* ---------- line up with a subtitle already in time ----------
     For each frame rate ratio, the shift (to 0.1 s) that makes the two tracks' lines overlap most. */
  function overlap(a, b, scale, off) {
    var i = 0, j = 0, sum = 0;
    while (i < a.length && j < b.length) {
      var s1 = a[i].s * scale + off, e1 = a[i].e * scale + off, s2 = b[j].s, e2 = b[j].e;
      var o = Math.min(e1, e2) - Math.max(s1, s2);
      if (o > 0) sum += o;
      if (e1 < e2) i++; else j++;
    }
    return sum;
  }
  function align(target, ref, total) {
    var a = target.map(function (c) { return { s: c.s, e: c.e }; }), b = ref.map(function (c) { return { s: c.s, e: c.e }; });
    if (a.length < 5 || b.length < 5) return null;
    var best = { score: -1, scale: 1, off: 0 }, scales = [1, 25 / 23.976, 23.976 / 25, 24 / 23.976, 23.976 / 24, 25 / 24, 24 / 25];
    scales.forEach(function (sc) {
      var coarse = { score: -1, off: 0 };
      // A near tie goes to the smaller shift: dialogue with a regular rhythm can line up a beat away too.
      var near = function (v, w, o1, o2) { return v > w * 1.02 || (v > w * 0.98 && Math.abs(o1) < Math.abs(o2)); };
      for (var off = -120; off <= 120; off += 0.5) { var v = overlap(a, b, sc, off); if (coarse.score < 0 || near(v, coarse.score, off, coarse.off)) coarse = { score: v, off: off }; }
      for (var f = coarse.off - 0.6; f <= coarse.off + 0.6; f += 0.05) { var w = overlap(a, b, sc, f); if (w > best.score) best = { score: w, scale: sc, off: Math.round(f * 100) / 100 }; }
    });
    if (typeof total === 'function') total = total(best);
    if (total === undefined) total = b.reduce(function (n, c) { return n + (c.e - c.s); }, 0);
    else best.score = Math.min(best.score, total);
    best.match = total ? best.score / total : 0;
    return best;
  }
  /* Lines up a subtitle track with another one (ref) that's known to be in time: finds the shift that matches their
     lines best and applies it. */
  function lineUp(target, ref) {
    var tc = cuesOf(target).map(function (c) { return { s: c._s0 != null ? c._s0 : c.startTime, e: c._e0 != null ? c._e0 : c.endTime, c: c }; });
    var rc = cuesOf(ref).map(function (c) { return { s: c.startTime, e: c.endTime }; });
    var r;
    if (target._embedded || ref._embedded) {
      // A track read from the file as it plays has lines only around where it was watched: score against
      // the reference's lines in the time both have lines for once the target is moved, not the whole
      // film's (the reference a little wider than the target, for the shift search).
      if (!tc.length || !rc.length) return null;
      var t0 = tc[0].s, t1 = tc[tc.length - 1].e;
      var rIn = rc.filter(function (x) { return x.e > Math.min(t0, t0 * 0.95) - 120 && x.s < Math.max(t1, t1 * 1.05) + 120; });
      r = align(tc, rIn, function (best) {
        var lo = Math.max(t0 * best.scale + best.off, rc[0].s), hi = Math.min(t1 * best.scale + best.off, rc[rc.length - 1].e);
        return rc.reduce(function (n, x) { return n + Math.max(0, Math.min(x.e, hi) - Math.max(x.s, lo)); }, 0);
      });
    } else r = align(tc, rc);
    if (!r) return null;
    r.moved = Math.round((r.off - delay) * 100) / 100;           // how far the lines move on screen
    // Shown at _s0 * rate + delay (placed()), which must land on s * scale + off.
    tc.forEach(function (x) { x.c._s0 = (x.s * r.scale + r.off - delay) / rate; x.c._e0 = (x.e * r.scale + r.off - delay) / rate; });
    // On top of an earlier line-up: a line that arrives later gets both.
    var was = lined[trackKey(target)] || { scale: 1, off: 0 };
    lined[trackKey(target)] = { scale: r.scale * was.scale / rate, off: (r.scale * was.off + r.off - delay) / rate };
    applyDelay();
    timed();
    return r;
  }

  /* ---------- the menus ---------- */
  function find(meta) {
    if (!state.key) {
      UI.menu('Find subtitles', [
        { label: 'Set up OpenSubtitles first', sub: 'Free, about two minutes, step by step: an account, a key for TiviBro, and you\'re done.', action: function () { setup(1, function () { find(meta); }); } },
        { label: 'Not now' }
      ]);
      return;
    }
    var q = lastFind && lastFind.id === meta.id ? lastFind.q : guess(meta);
    lastFind = { id: meta.id, q: q };
    var what = '"' + q.query + '"' + (q.type === 'episode' ? '  S' + U.pad(q.season || 0) + 'E' + U.pad(q.episode || 0) : q.year ? '  (' + q.year + ')' : '');
    /* What you change here is searched by name: the TMDB id stays out (issue: a revival such as Twin Peaks 2017 is a
       third season on TMDB but its own show, season 1, on OpenSubtitles, and the id kept finding nothing). */
    function byName() { q.tmdb = ''; }
    var yearRow = { label: 'Year…', sub: q.year || 'any', action: function () { UI.prompt('Year', q.year, function (v) { q.year = /^\d{4}$/.test(v.trim()) ? v.trim() : ''; byName(); find(meta); }, 'Leave empty for any year', false, 'OK'); } };
    UI.menu('Find subtitles', [
      { label: I18n.raw(I18n.t('Search for {x}', { x: what })), sub: langs().map(langName).join(', ') + (q.tmdb ? '  ·  ' + (typeof I18n !== 'undefined' ? I18n.t('by its TMDB id') : 'by its TMDB id') : ''), action: function () { search(meta, q); } },
      { label: 'Change the title…', sub: 'For a title the subtitle sites know by another name', action: function () { UI.prompt('Title to look for', q.query, function (v) { if (v.trim()) { q.query = v.trim(); byName(); } find(meta); }, 'Season and episode, or the year, are asked for next.', false, 'Next'); } },
      q.type === 'episode'
        ? { label: 'Season and episode…', sub: 'S' + U.pad(q.season || 0) + 'E' + U.pad(q.episode || 0), action: function () { UI.prompt('Season and episode', 'S' + U.pad(q.season || 0) + 'E' + U.pad(q.episode || 0), function (v) { var m = /s?(\d+)\D+e?(\d+)/i.exec(v); if (m) { q.season = +m[1]; q.episode = +m[2]; byName(); } find(meta); }, 'Like S01E04', false, 'OK'); } }
        : yearRow,
      // An episode's year too: a revival is often filed under its own year (Twin Peaks 2017).
      q.type === 'episode' ? yearRow : null,
      q.tmdb ? { label: 'Search by name instead', sub: 'When the TMDB id finds nothing, or the wrong show', action: function () { byName(); find(meta); } } : null,
      { label: 'Languages…', sub: langs().map(langName).join(', '), action: function () { langMenu(function () { find(meta); }); } }
    ].filter(Boolean));
  }
  /* The results by language (discussion #19), each under its heading and at most 25, best match first:
     the right year, season and episode, then a release name sharing the most words with what is playing
     ("1080p", "WEB", "BluRay", the group), then trusted uploaders, then downloads; machine translations last.
     Release names are cut in the middle so the downloads and frame rate under them always show. */
  function words(t) { return String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 1; }); }
  function score(x, q, mine) {
    var n = 0;
    if (q.type === 'episode' ? x.season === +q.season && x.episode === +q.episode : q.year && x.year === +q.year) n += 100;
    var seen = {};
    words(x.release).forEach(function (w) { if (mine[w] && !seen[w]) { seen[w] = 1; n += 10; } });
    if (x.trusted) n += 5;
    if (x.ai) n -= 1000;                                    // machine translations always last
    return n;
  }
  function shortName(t, n) { t = String(t || ''); n = n || 58; return t.length <= n ? t : t.slice(0, Math.ceil(n * 0.6)) + '…' + t.slice(t.length - Math.floor(n * 0.4) + 1); }
  function listed(r, meta, q) {
    var mine = {}, it = meta && meta.item || {}, order = langs(), by = {}, out = [];
    words([it.name, meta && meta.title, meta && meta.file, meta && meta.url && String(meta.url).split('?')[0].split('/').pop()].join(' ')).forEach(function (w) { mine[w] = 1; });
    words(q.query).forEach(function (w) { delete mine[w]; });       // the title is in every result
    r.forEach(function (x) { x.score = score(x, q, mine); (by[x.lang] || (by[x.lang] = [])).push(x); });
    var keys = Object.keys(by).sort(function (a, b) { var i = order.indexOf(a), j = order.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    keys.forEach(function (l) {
      var list = by[l].sort(function (a, b) { return b.score - a.score || b.downloads - a.downloads; }).slice(0, 25);
      if (keys.length > 1) out.push({ head: true, label: langName(l) + '  ·  ' + by[l].length });
      list.forEach(function (x) {
        var tags = [x.downloads.toLocaleString() + ' downloads'];
        if (x.fps) tags.push(x.fps + ' fps'); if (x.hi) tags.push('for the deaf and hard of hearing'); if (x.trusted) tags.push('trusted'); if (x.ai) tags.push('machine translated');
        out.push({ label: (keys.length > 1 ? '' : langName(x.lang) + '  ·  ') + shortName(x.release), sub: tags.join('  ·  '), stack: true, action: function () { fetchOne(x); } });
      });
    });
    return out;
  }
  function search(meta, q) {
    U.toast('Looking on OpenSubtitles…', 3000);
    token().then(function (tk) { return ask('search', { key: state.key, token: tk, query: q.query, year: q.year, season: q.season, episode: q.episode, type: q.type, tmdb: q.tmdb || '', langs: langs() }); })
      .then(function (j) {
        var r = j.results || [];
        // Nothing by the TMDB id: once more by name, year and season (a show filed under another id there).
        if (!r.length && q.tmdb && !q._again) { var by = {}; for (var k in q) by[k] = q[k]; by.tmdb = ''; by._again = true; return search(meta, by); }
        if (!r.length) { U.toast('Nothing found for "' + q.query + '".  Change the title or the languages.', 6000); return find(meta); }
        UI.menu(r.length + ' subtitles for "' + q.query + '"', listed(r, meta, q));
      }, function (e) { U.toast(e.message, 7000); });
  }
  function fetchOne(x) {
    U.toast('Downloading…', 3000);
    token().then(function (tk) { return ask('get', { key: state.key, token: tk, id: x.id, lang: x.lang || '' }); }).then(function (j) {
      var cues = parse(j.text);
      if (!cues.length) throw new Error('That file had no subtitles TiviBro can read.');
      addTrack(langName(x.lang) + ' (OpenSubtitles)', x.lang, cues);
      keep(langName(x.lang) + ' (OpenSubtitles)', x.lang, cues);
      Log.info('subs', 'OpenSubtitles: ' + cues.length + ' lines in ' + x.lang + ', ' + j.remaining + ' downloads left today');
      U.toast(langName(x.lang) + ' subtitles on.' + (j.remaining != null ? '  ' + j.remaining + ' downloads left today.' : '') + '  Out of time?  Subtitles > Timing.', 7000);
    }).catch(function (e) { U.toast(e.message, 7000); });
  }
  /* ---------- a subtitle file you pick (Load a subtitle file) ----------
     A .srt, .vtt, .ass or .ssa from a USB drive or a My media library (the player's Subtitles menu), or sent from the
     TiviBro phone app or the web editor: a track on what plays now, switched on, and kept like a download. */
  var LANG_IN_NAME = { en: 'en', eng: 'en', english: 'en', es: 'es', spa: 'es', spanish: 'es', fr: 'fr', fre: 'fr', french: 'fr', de: 'de', ger: 'de', german: 'de',
    it: 'it', ita: 'it', italian: 'it', pt: 'pt', por: 'pt', portuguese: 'pt', ptbr: 'pt-br', ru: 'ru', rus: 'ru', russian: 'ru', nl: 'nl', dut: 'nl', dutch: 'nl', fi: 'fi', fin: 'fi', finnish: 'fi' };
  function nameLang(name) {
    var w = String(name || '').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/pt[._-]br/g, 'ptbr').split(/[^a-z]+/);
    for (var i = w.length - 1; i >= 0 && i >= w.length - 3; i--) if (LANG_IN_NAME[w[i]]) return LANG_IN_NAME[w[i]];
    return '';
  }
  /* Something plays on the page's video element: its own source, or, on an Android TV or Fire TV box, the box's
     player behind it (BoxVideo.attached), where the element has no source and the lines still go on its tracks. */
  function hasPicture(v) { return !!(v.currentSrc || v.src || (typeof BoxVideo !== 'undefined' && BoxVideo.attached)); }
  // The text of one file as a track on what's playing: { label, lines }, or an error saying why not.
  function addText(name, text) {
    var v = video();
    if (!v || !hasPicture(v) || typeof Views === 'undefined' || !(Views.mode === 'vod' || Views.playing)) throw new Error('Nothing is playing on the TV.  Start the movie, episode or channel first.');
    var cues = parse(text);
    if (!cues.length) throw new Error('That file had no subtitles TiviBro can read.');
    var lang = nameLang(name), stem = String(name || 'Subtitles').replace(/^.*[\/\\]/, '').replace(/\.[^.]+$/, '');
    var label = (lang ? langName(lang) + '  ·  ' : '') + shortName(stem, 34);
    v._subsChoice = true;
    addTrack(label, lang, cues);
    keep(label, lang, cues);
    Log.info('subs', 'Subtitle file added: ' + cues.length + ' lines' + (lang ? ' in ' + lang : ''));
    return { label: label, lines: cues.length };
  }
  // From the phone app or the web editor: says on the TV what came, and where from.
  function fromAfar(name, text, who) {
    var r = addText(name, text);
    U.toast(I18n.t('Subtitles from {x} on: {y}.  Out of time?  Subtitles > Timing.', { x: who || I18n.t('your phone'), y: r.label }), 7000);
    return r;
  }
  /* The TV's own picker: the USB drives (rooted TVs, through the recording helper) and your My media libraries on a
     share or online folder, then their folders down to a subtitle file. */
  function pickFile() {
    var places = [];
    // On an Android box the drive is the box's own storage (or the card or drive it names).
    var box = (typeof Platform !== 'undefined' && !!Platform.box);
    if (typeof Record !== 'undefined' && Record.space) places.push({ label: box ? (Record.space.name ? I18n.raw(Record.space.name) : I18n.t('The box\'s storage')) : 'USB drive', sub: 'Its folders', action: function () { browseUsb(''); } });
    (typeof MediaStore !== 'undefined' ? MediaStore.sources() : []).filter(function (x) { return x.type === 'smb' || x.type === 'webdav' || x.type === 'dropbox' || x.type === 'gdrive'; })
      .forEach(function (x) { places.push({ label: I18n.raw(x.name || x.type), sub: 'My media library', action: function () { browseLib(x, '', []); } }); });
    if (!places.length) return UI.menu('Load a subtitle file', [{ label: box ? I18n.t('No storage or My media library to look in') : 'No USB drive or My media library to look in', sub: 'Send a file from the TiviBro phone app (the remote, next to what plays) or the web editor\'s Overview instead.' }]);
    UI.menu('Load a subtitle file', places);
  }
  // One folder's list: its subtitle files and folders, with a way back up (trail: the folders above).
  function folderMenu(title, entries, open, read, up) {
    var items = [];
    if (up) items.push({ label: '‹  Up a folder', action: up });
    entries.forEach(function (e) { items.push({ label: I18n.raw((e.dir ? '▸  ' : '') + e.name), sub: e.dir ? '' : 'subtitle file', action: function () { if (e.dir) open(e); else read(e); } }); });
    if (!entries.length) items.push({ label: 'No folders or subtitle files here' });
    UI.menu(I18n.raw(title), items);
  }
  function took(name, text) { try { var r = addText(name, text); U.toast(I18n.t('{x} on.  Out of time?  Subtitles > Timing.', { x: r.label }), 6000); } catch (e) { U.toast(e.message, 6000); } }
  function browseUsb(dir, trail) {
    trail = trail || [];
    Record.subs('browse', { path: dir }).then(function (j) {
      folderMenu(dir ? dir.split('/').pop() : I18n.t('USB drive'), j.entries || [], function (e) { browseUsb(e.path, trail.concat([dir])); },
        function (e) { Record.subs('get', { path: e.path, lang: nameLang(e.name) }).then(function (g) { took(e.name, g.text); }, function (er) { U.toast(er.message, 6000); }); },
        trail.length ? function () { browseUsb(trail[trail.length - 1], trail.slice(0, -1)); } : null);
    }, function (e) { U.toast(e.message, 6000); });
  }
  function browseLib(src, dir, trail) {
    post('sidecar/browse', { source: src, path: dir }, 30000).then(function (j) {
      folderMenu(dir ? String(dir).replace(/\/+$/, '').split('/').pop() : src.name || 'My media', (j && j.entries) || [], function (e) { browseLib(src, e.path, trail.concat([dir])); },
        function (e) { post('sidecar/get', { source: src, path: e.path, lang: nameLang(e.name) }, 30000).then(function (g) { if (g && g.text) took(e.name, g.text); else U.toast(I18n.t('Couldn\'t read {x}', { x: e.name }), 6000); }, function () { U.toast(I18n.t('Couldn\'t read {x}', { x: e.name }), 6000); }); },
        trail.length ? function () { browseLib(src, trail[trail.length - 1], trail.slice(0, -1)); } : null);
    }, function () { U.toast('The library didn\'t answer.', 6000); });
  }
  function langMenu(done) {
    var cur = langs().slice();
    function draw() {
      UI.menu('Subtitle languages', [{ label: 'Done', sub: cur.map(langName).join(', ') || 'none', action: function () { if (cur.length) { Store.settings.subLangs = cur; Store.saveSettings(); } if (done) done(); } }]
        .concat(langList().map(function (l) { var on = cur.indexOf(l[0]) >= 0; return { label: l[1], sub: on ? 'on' : '', action: function () { if (on) cur = cur.filter(function (c) { return c !== l[0]; }); else cur.push(l[0]); draw(); } }; })));
    }
    draw();
  }
  /* Frame rate fix: a subtitle made for a video at one frame rate, played with a copy at another (a
     25 fps European copy of a 23.976 fps film, say), drifts further out of time as the film goes on.
     Every line's time is scaled by subtitle fps / video fps. */
  var RATES = [[23.976, 25], [25, 23.976], [24, 25], [25, 24], [23.976, 24], [24, 23.976]];
  function rateName() {
    for (var i = 0; i < RATES.length; i++) if (Math.abs(RATES[i][0] / RATES[i][1] - rate) < 1e-6) return RATES[i][0] + ' to ' + RATES[i][1] + ' fps';
    return rate === 1 ? 'off' : 'fixed by Line up';
  }
  function timingSummary() {
    var d = delay ? (delay > 0 ? '+' : '') + delay.toFixed(1) + ' s' : '';
    return [d, rate !== 1 ? rateName() : ''].filter(Boolean).join(', ') || 'in time';
  }
  function rateMenu() {
    UI.menu('Frame rate fix: ' + rateName(), [{ label: 'Off', sub: rate === 1 ? 'on' : 'lines keep their own times', action: function () { setRate(1); timingMenu(); } }]
      .concat(RATES.map(function (r) {
        var k = r[0] / r[1], on = Math.abs(k - rate) < 1e-6;
        return { label: I18n.t('Subtitle for {x} fps, video at {y} fps', { x: r[0], y: r[1] }), sub: on ? 'on' : k < 1 ? 'lines come later and later' : 'lines come sooner and sooner', action: function () { setRate(k); timingMenu(); } };
      })).concat([{ label: 'Only some parts out of time?', sub: 'In time, then early or late, then in time again: that subtitle was made for another cut of the film.  Try another download.' }]));
  }
  function timingMenu() {
    var sign = function (d) { return (d > 0 ? '+' : '') + d.toFixed(1) + ' s'; };
    var step = function (d) { return function () { shift(d); timingMenu(); }; };
    UI.menu('Subtitle timing: ' + sign(delay) + (delay ? (delay > 0 ? ', later' : ', earlier') : ''), [
      { label: 'Later by 0.1 s', sub: 'subtitles come too soon', action: step(0.1) },
      { label: 'Earlier by 0.1 s', sub: 'subtitles come too late', action: step(-0.1) },
      { label: 'Later by 1 s', action: step(1) },
      { label: 'Earlier by 1 s', action: step(-1) },
      delay && { label: 'Back to 0', action: function () { shift(-delay); timingMenu(); } },
      { label: 'Frame rate…', sub: rate === 1 ? 'for lines that drift further out of time as the film goes on' : rateName(), action: rateMenu },
      { label: 'Done', current: true }
    ]);
  }
  function lineUpMenu(tracks) {
    var showing = tracks.filter(function (t) { return t.mode === 'showing'; })[0];
    if (!showing) { U.toast('Turn on the subtitle to fix first.'); return; }
    // A track that is off has no lines to read; "hidden" keeps it off the screen but readable.
    tracks.forEach(function (t) { if (t !== showing && t.mode === 'disabled') t.mode = 'hidden'; });
    // Tracks read from the file as it plays (MP4) are read only when picked (_embedLoad).
    var others = tracks.filter(function (t) { return t !== showing && (cuesOf(t).length || t._embedLoad); });
    if (!others.length) { U.toast('No other subtitle to line it up with.  Movies with built-in subtitles, or a second download, have one.', 7000); return; }
    UI.menu('Line up "' + (showing.label || 'this subtitle') + '" with…', others.map(function (t) {
      return { label: t.label || t.language || 'Track', sub: 'one that is already in time, any language', action: function () {
        U.toast('Lining up…', 2000);
        setTimeout(function () { lineUpNow(showing, t); }, 60);
      } };
    }));
  }
  function lineUpNow(showing, t) {
    if (t._embedLoad) {
      // Read the reference where the target has lines (and 30 s around), within Line up's ±120 s search
      // around now, then match.  Its reading stops once it settles.
      var tl = cuesOf(showing), now = ((video() || {}).currentTime || 0) + ((video() || {})._tbOffset || 0);
      var from = tl.length ? Math.max(tl[0].startTime - 30, now - 150) : now - 150;
      var to = tl.length ? Math.min(tl[tl.length - 1].endTime + 30, now + 180) : now + 180;
      U.toast('Lining up…', 20000);
      t._embedLoad(from, to, 20000).then(function () { match(showing, t); },
        function () { U.toast('That subtitle took too long to read.  Try again, or use Timing.', 6000); });
      return;
    }
    match(showing, t);
  }
  function match(showing, t) {
    {
      {
        var r = lineUp(showing, t);
        if (!r || r.match < 0.25) { U.toast('They don\'t match well enough to line up.  Try Timing instead.', 6000); return; }
        var fps = Math.abs(r.scale - 1) > 0.001 ? ', frame rate fixed' : '';
        U.toast('Lined up: ' + (r.moved > 0 ? r.moved.toFixed(2) + ' s later' : r.moved < 0 ? (-r.moved).toFixed(2) + ' s earlier' : 'already in time') + fps + ' (' + Math.round(r.match * 100) + '% match)', 7000);
      }
    }
  }

  // How a track's lines are shown, for readers that draw them (embedsubs.js): shown time = file time
  // * scale + off + delay (a Line up, the frame rate fix, then Timing; placed() and fix() do the same).
  function timingOf(t) {
    var map = t && lined[trackKey(t)];
    return { scale: (map ? map.scale : 1) * rate, off: (map ? map.off : 0) * rate, delay: delay };
  }
  // Whether a track that just appeared turns on by itself (Settings > Audio and subtitles): not once the viewer
  // chose in the Subtitles menu during this playback (Off included), and never a forced track.
  function autoOn(t, v) {
    var want = Store.settings.subsLang || '', memo = v && v._subsMemo;
    if (!t || t.kind !== 'subtitles' || t._forced || (v && v._subsChoice)) return false;
    // What you chose the last time you watched this movie or episode in TiviBro comes first: Off stays off,
    // a language comes back on (the same track's language, else its name).
    if (memo) return !!memo.on && (memo.lang ? U.lang(t.language || t.label) === memo.lang : !memo.label || String(t.label || '') === memo.label);
    return !!(Store.settings.autoSubs && (!want || U.lang(t.language || t.label) === want));
  }
  /* Subtitles remembered per movie and episode: on (and in which language) or off, as last chosen in the
     Subtitles menu while playing it.  The last 600, on this TV (localStorage). */
  var MEMO = 'tivibro.subsMemo';
  function memoAll() { try { var o = JSON.parse(localStorage.getItem(MEMO) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function memoKey(meta) { return meta ? String(meta.id || '') : ''; }
  /* The show an episode belongs to: what you chose for one episode carries to the next ones of the same show
     (an episode's own choice still wins).  A provider's show (meta.seriesKey, vod.js) or a My media show. */
  function showKey(meta) {
    if (!meta) return '';
    if (meta.seriesKey) return 'show:' + meta.seriesKey;
    var it = meta.item; return it && it.kind === 'episode' && it.showId ? 'show:mm:' + it.showId : '';
  }
  function memoFor(meta) { var all = memoAll(), k = memoKey(meta), m = k && all[k], sk = showKey(meta); if (!(m && typeof m === 'object') && sk) m = all[sk]; return m && typeof m === 'object' ? m : null; }
  function remember(meta, track) {
    var k = memoKey(meta); if (!k) return;
    var all = memoAll(), sk = showKey(meta);
    all[k] = track ? { on: true, lang: U.lang(track.language || track.label) || '', label: String(track.label || '').slice(0, 80), at: Date.now() } : { on: false, at: Date.now() };
    if (sk) all[sk] = all[k];
    var keys = Object.keys(all);
    if (keys.length > 600) keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); }).slice(0, keys.length - 600).forEach(function (x) { delete all[x]; });
    try { localStorage.setItem(MEMO, JSON.stringify(all)); } catch (e) {}
  }

  /* The audio track's language, chosen in the player's Audio track menu: for that movie or episode, and for the
     rest of its show.  It comes before Settings > Audio and subtitles > Audio language when the movie or episode plays. */
  var AMEMO = 'tivibro.audioMemo';
  function amemoAll() { try { var o = JSON.parse(localStorage.getItem(AMEMO) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function audioFor(meta) { var all = amemoAll(), k = memoKey(meta), sk = showKey(meta), m = (k && all[k]) || (sk && all[sk]); return m && m.lang || ''; }
  function rememberAudio(meta, track) {
    var k = memoKey(meta), lang = track ? U.lang(track.language || track.label) : ''; if (!k || !lang) return;
    var all = amemoAll(), sk = showKey(meta), v = { lang: lang, at: Date.now() };
    all[k] = v; if (sk) all[sk] = v;
    var keys = Object.keys(all);
    if (keys.length > 600) keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); }).slice(0, keys.length - 600).forEach(function (x) { delete all[x]; });
    try { localStorage.setItem(AMEMO, JSON.stringify(all)); } catch (e) {}
  }

  return { retire: retire, addText: addText, hasPicture: hasPicture, fromAfar: fromAfar, pickFile: pickFile, sidecar: sidecar, memoFor: memoFor, remember: remember, audioFor: audioFor, rememberAudio: rememberAudio, showKey: showKey, find: find, gone: gone, forget: forget, refresh: applyDelay, fresh: fresh, timingOf: timingOf, autoOn: autoOn, timingMenu: timingMenu, lineUpMenu: lineUpMenu, langMenu: langMenu, reset: reset, restore: restore, setup: setup, test: test, forgetKept: forgetKept, setKey: setKey, signIn: signIn, langs: langs, langName: langName,
    get delay() { return delay; }, get rate() { return rate; }, get timing() { return timingSummary(); }, setRate: setRate, draw: drawLines, get configured() { return !!state.key; }, get user() { return state.user || ''; }, get allowed() { return state.allowed || 0; },
    _test: { nameLang: nameLang, keepOn: keepOn, listed: listed, shortName: shortName, keep: keep, parse: parse, align: align, clean: clean, guess: guess, shift: shift, addTrack: addTrack, linesAt: linesAt, snapshot: snapshot, setRate: setRate, lineUp: lineUp, applyDelay: applyDelay } };
})();
