/* Program guide, built so the UI thread never parses anything large.

   Sources, per playlist (Settings > Guide > Guide sources):
   - The provider's guide, first: for Xtream either per-channel ("short", fast and light) or the
     full XMLTV file; for M3U the address inside the playlist.
   - Your XMLTV addresses, in priority order, each with its own time offset.  They fill the channels the
     provider's guide hasn't, and take over one it has only where their programmes agree with it
     (PubEpg.alike): a guide with more days but another channel's schedule doesn't win.
   XMLTV is streamed and parsed in a Web Worker, trimmed to a time window and to channels
   that exist in the playlist, then cached in IndexedDB.  Channels are linked to guide data
   by their guide id, by a manual assignment, or (optionally) by matching names.
   Xtream channels the XMLTV doesn't cover still get the per-channel guide.
   Channels still without a guide after all that are looked up in a free public guide (pubepg.js),
   in a second, separate pass, so your own guide is on screen first.

   Several playlists on (Library, Store): each playlist's own guide (its sources, its provider guide,
   its offsets and days) is loaded for its own channels, the first playlist's first, one after the
   other, into the same cache.  An id only another playlist's guide has is shared with every channel
   that names it.  An id two playlists' guides both have keeps the first playlist's programmes under
   the id itself; the other playlist's go under "<playlist id>|<guide id>" (alias), so each channel
   gets its own playlist's programmes.  idPl says which playlist's stored guide holds a key, for
   descriptions.  The per-channel provider
   guide asks the channel's own playlist.  The public fill-in is one pass over every channel still
   without a guide, with the first playlist's public guide settings. */
var Epg = (function () {
  'use strict';

  var cache = new Map();        // guide key -> { at, list:[{s,e,t,d}] }
  var listeners = [];
  var queue = [], inflight = 0, MAX = 3, TTL = 20 * 60 * 1000, EMPTY_MS = 5 * 60 * 1000;
  // When each playlist's guide was read (its id -> ms): the app's 5-minute look reads one again once it's older than that playlist's Guide refresh.
  var guideAt = {}, staleTried = 0;
  var xmlMode = false, xmlReady = false, icons = {}, matched = {}, chList = [], status = { at: 0, sources: [] };
  // Public guide fill-in: channel key -> guide id ("epgpw:US/464745"), its guide channels, how it went.
  var pubMatched = {}, pubList = [], pubStatus = null, pubForce = false, pubGen = 0, PUB_ID = /^\w+:[A-Z]{2}\//;
  var loading = null;
  // Live progress of a full guide download, for the TV chip and the web editor.
  var progress = { active: false }, progListeners = [];
  function setProgress(p) {
    progress = p;
    // For the next start if TiviBro closes during a load (Log.unclean).
    Log.state('guide', p.active ? (p.phase === 'save' ? 'saving the guide' : 'loading the guide from ' + (p.host || 'a guide source') + (p.of > 1 ? ' (' + p.src + ' of ' + p.of + ')' : '') +
      (p.total ? ', ' + Math.min(99, Math.floor(100 * p.bytes / p.total)) + '%' : p.bytes ? ', ' + mb(p.bytes) : '')) : '');
    for (var i = 0; i < progListeners.length; i++) { try { progListeners[i](p); } catch (e) {} }
    chip(p);
  }
  function hostOf(u) { var m = /^(?:https?:\/\/)?(?:[^@/]*@)?([^/:?#]+)/i.exec(u || ''); return m ? m[1] : 'guide'; }
  function mb(n) { return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'; }
  /* Settings > Guide > Guide loading notices (guideNotice): 'all' (the chip while it loads and "Guide loaded"),
     'problems' (only when it fails) or 'off'.  Errors are still in the guide's status and the log either way. */
  function noticeLevel() { var v = typeof Store !== 'undefined' && Store.settings && Store.settings.guideNotice; return v === 'off' || v === 'problems' ? v : 'all'; }
  function failToast(msg) { if (noticeLevel() !== 'off') U.toast(msg, 4000); }
  // Small corner chip on the TV while a big guide loads, so nothing looks frozen.
  function chip(p) {
    var el = document.getElementById('epgProg'); if (!el) return;
    var lv = noticeLevel(), bad = !p.active && (p.phase === 'error' || (p.message && p.phase === 'error'));
    if (lv === 'off' || (lv === 'problems' && !bad)) { clearTimeout(chip.t); el.className = 'epgprog hidden'; return; }
    if (!p.active) {
      var T = function (x, v) { return typeof I18n !== 'undefined' ? I18n.t(x, v) : x; };
      if (p.message) { el.textContent = T(p.message); el.className = 'epgprog' + (p.phase === 'error' ? ' bad' : p.phase === 'done' ? ' ok' : ''); }
      else if (p.phase === 'error') { el.textContent = T('Guide did not load: {x}', { x: p.error || 'error' }); el.className = 'epgprog bad'; }
      else if (p.phase === 'done') { el.textContent = T('Guide loaded'); el.className = 'epgprog ok'; }
      clearTimeout(chip.t); chip.t = setTimeout(function () { el.className = 'epgprog hidden'; }, 3500);
      return;
    }
    clearTimeout(chip.t);
    var pct = p.total ? Math.min(99, Math.floor(100 * p.bytes / p.total)) : -1;
    el.className = 'epgprog';
    var T2 = function (x) { return typeof I18n !== 'undefined' ? I18n.t(x) : x; };
    el.innerHTML = '<b>' + T2('Loading guide') + (p.of > 1 ? ' ' + p.src + '/' + p.of : '') + '</b> ' +
      (p.phase === 'save' ? T2('saving…') : pct >= 0 ? pct + '%' : mb(p.bytes || 0)) +
      '<i style="width:' + (pct >= 0 ? pct : 100) + '%"' + (pct < 0 ? ' class="indet"' : '') + '></i>';
  }

  /* What the guide says about a programme, as a few letters (the same as service/guide.js movieFlag, which
     the helper writes into titles.tsv): m movie with its year ("m2011"), s sports, n news, c kids,
     d documentary, ! new, ^ a game's replay (sports shown before), ~S2 E5 season and episode.  Made in the
     worker (injected as source) and read back into the programme by readFlag: mv, y, k, n, rp, ep. */
  function progFlag(body) {
    var k = '', y = null;
    if (/<category[^>]*>\s*(?:(?:tv |feature )?(?:movies?|films?)|spielfilm|película|cine|kino)\s*<\/category>/i.test(body)) { k = 'm'; y = /<date[^>]*>\s*((?:19|20)\d\d)\s*<\/date>/.exec(body); }
    else {
      var cats = '', re = /<category[^>]*>([^<]*)<\/category>/gi, m;
      while ((m = re.exec(body))) cats += ' ' + m[1].toLowerCase();
      if (cats) {
        if (/\b(sports?|football|soccer|basketball|baseball|hockey|tennis|golf|rugby|cricket|boxing|wrestling|mma|ufc|motorsports?|racing|nfl|nba|nhl|mlb|deportes?|f[uú]tbol|futebol|esportes?|calcio)\b/.test(cats)) k = 's';
        else if (/\b(news|noticias|not[ií]cias|noticiero|nachrichten|informativos?|current affairs|weather)\b/.test(cats)) k = 'n';
        else if (/\b(children|childrens|child|kids|infantil|infantiles|animation|animated|cartoons?|jeunesse|kinder)\b/.test(cats)) k = 'c';
        else if (/\b(documentar(?:y|ies)|documental|document[aá]rio|documentaire|dokumentation|nature|history|science)\b/.test(cats)) k = 'd';
      }
    }
    var ep = '', on = /<episode-num[^>]*system="onscreen"[^>]*>\s*([^<]*?)\s*<\/episode-num>/i.exec(body);
    if (on) {
      var se = /S\s*(\d{1,4})\s*[.:\-]?\s*E\s*(\d{1,5})/i.exec(on[1]), eo = /^(?:E|Ep\.?\s*)?(\d{1,5})$/i.exec(on[1]);
      ep = se ? 'S' + +se[1] + ' E' + +se[2] : eo ? 'E' + +eo[1] : '';
    }
    if (!ep) {
      var ns = /<episode-num[^>]*system="xmltv_ns"[^>]*>\s*([^<]*?)\s*<\/episode-num>/i.exec(body);
      if (ns) { var pp = ns[1].split('.'), sn = parseInt(pp[0], 10), en = parseInt(pp[1], 10); if (!isNaN(en)) ep = (isNaN(sn) ? '' : 'S' + (sn + 1) + ' ') + 'E' + (en + 1); }
    }
    // No <episode-num>: some guides start the description with it ("S04 E07 Love That Lets Go Lilly finally…").
    if (!ep) { var dse = /<desc[^>]*>\s*(?:<!\[CDATA\[)?\s*S(\d{1,3})\s*[.:\-]?\s*E(\d{1,4})\b/i.exec(body); if (dse) ep = 'S' + +dse[1] + ' E' + +dse[2]; }
    // ^: a sports programme shown before (<previously-shown>, not <new/> or <live/>): a replay of a game.
    return k + (y ? y[1] : '') + (/<new\s*\/?>/i.test(body) ? '!' : '') + (k === 's' && /<previously-shown\b/i.test(body) && !/<(?:new|live)\s*\/?>/i.test(body) ? '^' : '') + (ep ? '~' + ep : '');
  }
  function readFlag(f, pg) {
    var m = /^([mscnd]?)(\d{4})?(!?)(\^?)(?:~(.*))?$/.exec(f || '');
    if (!m) return pg;
    if (m[1] === 'm') pg.mv = 1; else if (m[1]) pg.k = m[1];
    if (m[2]) pg.y = m[2];
    if (m[3]) pg.n = 1;
    if (m[4]) pg.rp = 1;
    if (m[5]) pg.ep = m[5];
    return pg;
  }

  // Same normaliser in the page and in the worker (injected as source).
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

  /* A name without its provider's prefix ("PRIME: ZDFINFO", "DE| 3SAT", "PLAY+: ZDF INFO"): a second key for
     matching by name, tried only when the whole name finds nothing (issue #131).  A guide made for another
     playlist names the same channel with its own prefix. */
  function unprefixed(s) {
    var m = /^\s*[A-Z0-9][A-Z0-9+&._-]{0,7}\s*[:|]\s*(\S.*)$/.exec(String(s || ''));       // a short capitals tag, not "Mr. Bean: The Show"
    // "NBA: Game 1" and "NHL: Game 1" are not the same channel: an event's number alone is no name.
    return m && !/^(event|game|ppv|match|live|channel|ch|stream|feed)\W*\d*\W*$/i.test(m[1]) ? m[1] : '';
  }
  /* The country in front of a name ("DE: ...", "AR| ..."), lowercase, or ''.  A channel tagged with a country
     only matches a guide channel of that country by its name without the tag: "AR: TNT" is not "US: TNT". */
  function tagCountry(s) {
    var m = /^\s*([A-Z]{2})\s*[:|]/.exec(String(s || ''));
    return m ? m[1].toLowerCase() : '';
  }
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
  function nameKeys(s) {
    var a = norm(s), u = unprefixed(s), b = u ? norm(u) : '', cc = tagCountry(s), rg = regional(s);
    var out = b.length > 1 && b !== a ? [a, '~' + (cc ? cc + ':' : '') + b] : [a];
    if (rg) out.push(rg);
    return out;
  }
  /* ---------- matching a big list without freezing ----------
     Matching the guide to the channels goes through every channel, and on a 51,000-channel list that held the
     TV for 20 seconds after each start, the remote doing nothing.  These loops work in slices of SLICE_MS and
     let the TV breathe between them, as the guide file reader does; a newer guide load (matchGen) stops an
     older pass.  A short list still goes in one go. */
  var SLICE_MS = 30, SYNC_MAX = 3000, matchGen = 0, keyMemo = {}, nameMemo = {};
  // Calls fn(item, index) for each item, in order; resolves true when done, false when a newer pass began.
  // A throw in fn rejects (a short list too), so the guide load fails as before instead of waiting forever.
  function eachSliced(list, fn, gen) {
    var i = 0, n = list.length;
    if (n <= SYNC_MAX) {
      try { for (; i < n; i++) fn(list[i], i); } catch (e) { return Promise.reject(e); }
      return Promise.resolve(gen === matchGen);
    }
    return new Promise(function (done, fail) {
      function next() {
        if (gen !== matchGen) { done(false); return; }
        var stop = Date.now() + SLICE_MS;
        try {
          for (; i < n; i++) {
            fn(list[i], i);
            if (gen !== matchGen) { done(false); return; }
            if ((i & 63) === 63 && Date.now() > stop) { i++; break; }
          }
        } catch (e) { fail(e); return; }
        if (i < n) setTimeout(next, 0); else done(true);
      }
      next();
    });
  }
  // nameKeys, worked out once per name and pass (asking the guide and matching it both need every channel's).
  function nameKeysOf(s) {
    var k = String(s || '');
    return keyMemo.hasOwnProperty(k) ? keyMemo[k] : (keyMemo[k] = nameKeys(k));
  }
  function passReset() { keyMemo = {}; nameMemo = {}; }
  /* Whether nobody sees a channel, for any profile: its group hidden (and no copy in a shown group of yours, any
     profile's Favorites, a group it was added to or Recent), or the channel itself hidden.  The same rules as the channel
     lists (Library.shownAnywhere) without the Kids profile, so switching profile changes nothing here.  Such
     channels are matched by guide id only, never by name, and not looked up in the public guide.  The sets are
     built once per call; the test it returns is cheap per channel. */
  function hiddenTest() {
    var e = Store.edits || {}, s = Store.settings || {}, hg = e.hiddenGroups || {}, hc = e.hiddenChannels || {}, kept = {};
    if (s.showHidden) return function () { return false; };
    function keep(k) { kept[k] = 1; }
    (e.custom || []).forEach(function (g) { if (g && !hg[g.id]) (g.items || []).forEach(keep); });
    Object.keys(e).forEach(function (f) { if (f.indexOf('favs@') === 0 && Array.isArray(e[f]) && !hg.c_fav) e[f].forEach(keep); });
    // Recent shows the channels you watched, their group hidden or not (each profile its own).
    Object.keys(e).forEach(function (f) { if ((f === 'recent' || f.indexOf('recent@') === 0) && Array.isArray(e[f])) e[f].forEach(keep); });
    Object.keys(e.groupAdd || {}).forEach(function (g) { if (!hg[g]) e.groupAdd[g].forEach(keep); });
    var groups = !s.allHidden;
    // Radio stations on their own screen (Library.isRadio): no guide to look for, by name or in the public guide.
    var radio = !!(Library.radioApart && Library.radioApart());
    return function (ch) { return !!hc[ch.k] || (groups && !!hg[Library.homeOf(ch)] && !kept[ch.k]) || (radio && !!Library.isRadio(ch)); };
  }
  // The guide id a channel's name keys (its shown name's, then its own name's) find in a guide's name map, or ''.
  function byNameKeys(map, keysA, keysB) {
    var ks = keysA.concat(keysB);
    for (var i = 0; i < ks.length; i++) if (ks[i][0] !== '~' && ks[i][0] !== '^' && map[ks[i]]) return map[ks[i]];
    for (i = 0; i < ks.length; i++) if (ks[i][0] === '~' && map[ks[i]]) return map[ks[i]];
    for (i = 0; i < ks.length; i++) if (map[ks[i]]) return map[ks[i]];
    return '';
  }

  /* ---------- guide ids a provider got wrong ----------
     Some providers give one guide id to many unrelated channels: on a real list "actionplus.us" stood for 24 channels
     (BBC Two, NESN, a Pittsburgh ABC station...), "Dubai.ae" for 10 and "0" for 723, so each showed another channel's
     programmes.  An id 4 or more channels share is kept only for those whose name fits it (its letters, or a local
     station's call sign: "CITY NEWS TORONTO" fits citytvtoronto.ca, "CBS | BEAUMONT | KFDM" fits KFDM-DT.us_locals1);
     the others are matched by name, or by the public guide, as channels with no id.  An id of only zeros is none. */
  var doubt = {};
  function given(ch) { return doubt[ch.k] ? '' : ch.epg || ''; }
  // The letters of a guide id that say which channel it is: "KFDM-DT.us_locals1" -> "kfdm", "citytvtoronto.ca" -> "citytvtoronto".
  function stem(id) { return String(id).toLowerCase().replace(/(?:\.[a-z]{2}(?:_[a-z0-9]+)?|@[\w-]*)$/, '').replace(/-?dt\d?$/, '').replace(/[^a-z0-9]/g, ''); }
  function fits(ch, st) {
    var key = norm(String(unprefixed(ch.n) || ch.n).replace(/&/g, ' and ')), cs = /\b([KW][A-Z]{3})\b/.exec(String(ch.n || '').toUpperCase());
    if (cs && st.indexOf(cs[1].toLowerCase()) >= 0) return true;
    return key.length > 1 && (st.indexOf(key) >= 0 || key.indexOf(st) >= 0 || (key.length >= 4 && st.indexOf(key.slice(0, 4)) >= 0));
  }
  function doubts() {
    doubt = {};
    var by = {};
    Library.data.channels.forEach(function (ch) {
      if (!ch.epg) return;
      if (/^0+$/.test(ch.epg)) { doubt[ch.k] = 1; return; }
      var k = (ch.p || '') + '\n' + ch.epg; (by[k] || (by[k] = [])).push(ch);
    });
    var n = 0;
    Object.keys(by).forEach(function (k) {
      var list = by[k]; if (list.length < 4) return;
      var st = stem(list[0].epg);
      list.forEach(function (ch) { if (!st || !fits(ch, st)) { doubt[ch.k] = 1; n++; } });
    });
    if (n && typeof Log !== 'undefined') Log.info('epg', n + ' channels share a guide id with channels unlike them; matched by name instead');
  }

  function P() { return Store.playlist; }
  // The playlist a channel belongs to (several playlists on), else the first.
  function PL(ch) { return Store.plOf ? Store.plOf(ch) : P(); }
  var idPl = {};                // guide key -> the other playlist whose stored guide holds it (the first's are not listed)
  var alias = {};               // playlist id -> { guide id: its own key, where an earlier playlist has that id too }
  // The guide id as its playlist's own guide holds it (alias), or as it is.
  function own(ch, id) { var a = id && ch && ch.p && alias[ch.p]; return (a && a[id]) || id; }
  // A cache key back to the guide id its playlist's stored guide knows.
  function bare(key) { var w = idPl[key]; return w && key.indexOf(w + '|') === 0 ? key.slice(w.length + 1) : key; }
  // Does this guide id have anything from now on?  (Lists are in time order: the last one tells.)
  function live(id) { var x = cache.get(id), l = x && x.list; return !!(l && l.length && l[l.length - 1].e > Date.now()); }
  function epgId(ch) {
    var m = Store.edits.epgMap && Store.edits.epgMap[ch.k];
    /* A guide channel you picked comes first, unless it has nothing from now on and the public guide has
       the channel: 278 of 307 picks on a real playlist pointed at provider ids with no programmes, and the
       fill-in passed them over (missing()). */
    if (m && (PUB_ID.test(m) || !pubMatched[ch.k] || live(m))) return m;
    if (m) return pubMatched[ch.k];
    var id = own(ch, matched[ch.k] || given(ch));
    // Per-channel provider guide: an XMLTV source's listings that disagree with it give way to it (vote).
    if (id && votes[ch.k] && votes[ch.k][0] === 'p' && votes[ch.k][2] === id && shortAllowed(ch)) return '';
    // The public guide only stands in where your sources and the provider's have nothing (or nothing
    // from now on: a provider's Pluto TV entries can stop days early).
    if (pubMatched[ch.k] && !(id && live(id))) return pubMatched[ch.k];
    // A sports guide (Settings > Guide > Sports guides) stands in for a sports channel's own guide when it
    // reaches at least half a day further ahead, and only where the two agree on what's on: the provider's
    // two days of Big Ten Network become six, but a sports guide with another channel's games doesn't win.
    if (pubMatched[ch.k] && typeof PubEpg !== 'undefined' && PubEpg.isSportsId && PubEpg.isSportsId(pubMatched[ch.k]) && endOf(pubMatched[ch.k]) > endOf(id) + 12 * 3600e3 && agree(id, pubMatched[ch.k])) return pubMatched[ch.k];
    return id;
  }
  // Do two guide ids' lists agree (PubEpg.alike)?  Remembered while both lists stay the same ones.
  var agreed = {};
  function agree(id, other) {
    var a = cache.get(id), b = cache.get(other), k = id + '\n' + other, m = agreed[k];
    if (!a || !b) return !a;
    if (m && m.a === a.list && m.b === b.list && Date.now() - m.at < 3600e3) return m.v;
    var v = !PubEpg.alike || PubEpg.alike(a.list, b.list, Date.now());
    agreed[k] = { a: a.list, b: b.list, v: v, at: Date.now() };
    return v;
  }

  /* Xtream with the per-channel provider guide: an XMLTV source's channel is checked against the provider's own
     listings for it the first time it's shown (and again after a day).  Where they disagree the provider's
     are used.  votes: channel key -> ['x' (the source's) or 'p' (the provider's), when, the guide id], kept
     in localStorage so it's settled once, not every start. */
  var votes = (function () { try { return JSON.parse(localStorage.getItem('tivibro.guideVotes') || '{}') || {}; } catch (e) { return {}; } })(), voteSave = 0;
  function vote(ch, list) {
    var id = own(ch, matched[ch.k] || given(ch)), x = id && cache.get(id);
    if (!x || !list || !list.length || !(typeof PubEpg !== 'undefined' && PubEpg.alike)) return;
    if (id === ch.epg) tzCheck(ch, list, x.list);
    var v = PubEpg.alike(list, x.list, Date.now()) ? 'x' : 'p', was = votes[ch.k];
    votes[ch.k] = [v, Date.now(), id];
    if (!was || was[0] !== v) { if (v === 'p') Log.info('epg', Library.name(ch) + ': the guide source\'s listings differ from the provider\'s; using the provider\'s'); emit(ch.k); emit(id); }
    clearTimeout(voteSave);
    voteSave = setTimeout(function () {
      var ks = Object.keys(votes);
      if (ks.length > 4000) ks.sort(function (p, q) { return votes[p][1] - votes[q][1]; }).slice(0, ks.length - 4000).forEach(function (k) { delete votes[k]; });
      try { localStorage.setItem('tivibro.guideVotes', JSON.stringify(votes)); } catch (e) {}
    }, 1000);
  }
  /* The guide's time zone, worked out (discussion #36): an Xtream provider's full XMLTV file often has its times in
     the server's own zone but marked UTC, so every programme is hours off, while its per-channel listings carry true
     times (start_timestamp).  When a channel's two agree on titles but not on times, by the same whole quarter
     hours on two channels (or three programmes of one), the full guide is moved by that much: kept as the playlist's
     epgXmlFix (minutes), on top of its own time offset.  Settings > Guide > Fix the guide's time zone (on unless
     switched off).  Checked as the guide is browsed, with the votes below; a provider that fixes its file is
     followed back the same way. */
  var tzSeen = {};
  function tzNorm(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  // One channel's short guide (short) against the full guide's programmes for it (xml): a shift to note, or to apply.
  function tzCheck(ch, short, xml) {
    var p = PL(ch);
    if (!p || p.type !== 'xtream' || p.providerEpg !== 'xmltv' || p.epgTzAuto === false || !short.length || !xml.length) return;
    var ds = [];
    short.forEach(function (a) {
      var n = tzNorm(a.t); if (n.length < 3) return;
      xml.forEach(function (b) { if (tzNorm(b.t) === n && Math.abs(b.s - a.s) < 14 * 3600e3) ds.push(Math.round((b.s - a.s) / 60000)); });
    });
    if (!ds.length) return;
    // This channel's answer: one shift for all its matched programmes, else none.
    var d = ds[0];
    if (!ds.every(function (x) { return Math.abs(x - d) <= 1; })) return;
    var seen = tzSeen[p.id] || (tzSeen[p.id] = {});
    seen[ch.k] = { d: d, n: ds.length };
    var keys = Object.keys(seen), agree = keys.filter(function (k) { return Math.abs(seen[k].d - d) <= 1; });
    var sure = agree.length >= 2 || ds.length >= 3;
    if (!sure || keys.length !== agree.length) return;
    var q = Math.round(d / 15) * 15;
    if (Math.abs(d - q) > 1 || !q) return;                       // already right (0), or not a whole quarter hour
    p.epgXmlFix = (+p.epgXmlFix || 0) - q;
    Log.info('epg', 'The provider\'s full guide was ' + (q > 0 ? q + ' minutes ahead' : -q + ' minutes behind') + ' its per-channel times; corrected (' + p.epgXmlFix + ' min)');
    tzSeen[p.id] = {};
    Store.upsertPlaylist(p);
    if (typeof U !== 'undefined' && U.toast) U.toast(I18n.t('The guide\'s times were off by {x}; TiviBro corrected them.', { x: Math.floor(Math.abs(q) / 60) + ':' + U.pad(Math.abs(q) % 60) }), 7000);
    setTimeout(function () { init(Library, true); }, 500);
  }
  // Is this channel's XMLTV guide still to be checked against the provider's (no vote, an old one, another id)?
  function toVote(ch, id) {
    if (!shortAllowed(ch) || (Store.edits.epgMap && Store.edits.epgMap[ch.k]) || (pubMatched[ch.k] && id === pubMatched[ch.k])) return false;
    var w = votes[ch.k];
    return !w || w[2] !== id || Date.now() - w[1] > 86400e3;
  }
  function endOf(id) { var x = id && cache.get(id), l = x && x.list; return l && l.length ? l[l.length - 1].e : 0; }
  // Guide data for a channel lives under its XMLTV id when the XMLTV has it, otherwise under the channel key.
  function keyOf(ch) {
    if (xmlMode) { var id = epgId(ch); if (id && cache.has(id)) return id; }
    return ch.k;
  }
  function emit(k) { for (var i = 0; i < listeners.length; i++) listeners[i](k); }
  function shortAllowed(ch) { var p = ch ? PL(ch) : P(); return (p.type === 'xtream' || p.type === 'stalker') && p.providerEpg === 'short'; }

  /* ---------- Xtream short EPG ---------- */
  /* When the provider's per-channel guide keeps failing (a panel answering 502 for every channel), stop asking for
     a while instead of going through every channel in view: about a hundred failed requests in a few seconds on
     a TV that was already struggling, all in the log (issue #64).  Five failures in a row pause it for 2 minutes,
     then twice that each time it's still failing (at most 20 minutes); one answer starts it again at once. */
  var fails = 0, pausedTill = 0, pauseMs = 0, pauseTimer = null;
  /* A 429 ("Too many requests") pauses it at once: the provider is counting requests, and the guide's kept the
     channels themselves from starting (issue #418: every channel refused with 429 while zapping, the guide's
     requests in between). */
  function failed(e) {
    if (Date.now() < pausedTill) return;           // the requests still out when it paused: one pause is enough
    if (e && e.status === 429) fails = 5;
    if (++fails < 5) return;
    pauseMs = Math.min(pauseMs ? pauseMs * 2 : 120000, 20 * 60000);
    pausedTill = Date.now() + pauseMs; fails = 0;
    Log.warn('guide', (e && e.status === 429 ? 'The provider asks for fewer requests (429)' : 'The provider\'s per-channel guide keeps failing') + '; asking again in ' + Math.round(pauseMs / 60000) + ' min');
    clearTimeout(pauseTimer); pauseTimer = setTimeout(pump, pauseMs + 50);
  }
  function answered() { fails = 0; pauseMs = 0; pausedTill = 0; }
  function pump() {
    if (Date.now() < pausedTill) return;
    while (inflight < MAX && queue.length && Date.now() >= pausedTill) {
      var job = queue.pop();                        // LIFO: what you are looking at now wins
      if (Date.now() - job.t > 4000) { var j = cache.get(job.ch.k); if (j && j.pending) cache.delete(job.ch.k); continue; }
      inflight++;
      run(job.ch).then(done, done);
    }
  }
  function done() { inflight--; pump(); }
  function run(ch) {
    var k = ch.k, off = (+PL(ch).epgOffset || 0) * 60000;
    return U.getJSON(Source.shortEpgUrl(ch, 10), 12000).then(function (r) {
      var arr = (r && r.epg_listings) || [];
      var list = arr.map(function (p) {
        var s = +p.start_timestamp ? +p.start_timestamp * 1000 : Date.parse((p.start || '').replace(' ', 'T') + 'Z');
        var e = +p.stop_timestamp ? +p.stop_timestamp * 1000 : Date.parse((p.end || p.stop || '').replace(' ', 'T') + 'Z');
        return { s: s + off, e: e + off, t: U.b64utf8(p.title), d: U.b64utf8(p.description) };
      }).filter(function (p) { return p.e > p.s && isFinite(p.s); }).sort(function (a, b) { return a.s - b.s; });
      answered();
      // An empty answer counts as an answer: asked again in 5 minutes, not on every redraw (issue #346: one
      // channel's guide asked for every second or two while it played, which also pushed the player's lines out of the log).
      cache.set(k, { at: list.length ? Date.now() : Date.now() - TTL + EMPTY_MS, list: untangle(list) });
      if (xmlMode) vote(ch, list);
      emit(k);
    }).catch(function (e) { failed(e); cache.set(k, { at: Date.now() - TTL + 60000, list: [] }); });
  }

  /* A channel's past programmes straight from its provider (issue #260: a guide that only starts at the current time
     leaves catch-up with nothing to list, though the provider keeps the recordings).  Xtream's get_simple_data_table
     sends the channel's whole schedule, past days included, with has_archive on the recorded ones (used only when the
     provider marks any, as some send 0 on all).  Newest first, within the channel's archive days; [] when the
     provider has none, isn't Xtream, or doesn't answer. */
  function pastOf(ch) {
    var p = ch && PL(ch);
    if (!p || p.type !== 'xtream' || !ch.id || !(ch.arch > 0)) return Promise.resolve([]);
    var off = (+p.epgOffset || 0) * 60000, now = Date.now(), from = now - ch.arch * 86400e3;
    return U.getJSON(Source.api(p, 'get_simple_data_table', '&stream_id=' + encodeURIComponent(ch.id)), 20000).then(function (r) {
      var arr = (r && Array.isArray(r.epg_listings)) ? r.epg_listings : [];
      var marked = arr.some(function (x) { return +x.has_archive === 1; });
      return arr.filter(function (x) { return !marked || +x.has_archive === 1; }).map(function (x) {
        var s = +x.start_timestamp ? +x.start_timestamp * 1000 : Date.parse(String(x.start || '').replace(' ', 'T') + 'Z');
        var e = +x.stop_timestamp ? +x.stop_timestamp * 1000 : Date.parse(String(x.end || x.stop || '').replace(' ', 'T') + 'Z');
        return { s: s + off, e: e + off, t: U.b64utf8(x.title), d: U.b64utf8(x.description) };
      }).filter(function (x) { return isFinite(x.s) && x.e > x.s && x.e < now && x.s > from; }).sort(function (a, b) { return b.s - a.s; });
    }, function () { return []; });
  }

  /* Event channels (events.js): when the guide has nothing for a channel whose name carries the
     event and its time, the guide shows that event at its time instead. */
  // A guide list as shown: team channels' "Next game" blocks become the game (Events.games), once per list.
  var shaped = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function shape(list) {
    if (!list || !list.length || typeof Events === 'undefined' || !Events.games) return list;
    var hit = shaped && shaped.get(list);
    if (hit) return hit;
    var out = Events.games(list);
    if (shaped) shaped.set(list, out);
    return out;
  }
  function request(ch) {
    var list = shape(guideFor(ch));
    if (!(list && list.length)) { var ev = ch && typeof Events !== 'undefined' ? Events.of(ch) : null; if (ev) list = evProgs(ch, ev); }
    // My teams: one game reads the same on every channel showing it (teams.js).
    return list && list.length && typeof Teams !== 'undefined' && Teams.uniform ? Teams.uniform(ch, list) : list;
  }
  // An event channel's programmes, made once per name (the same list object, so My teams' one title holds).
  var evMade = {};
  function evProgs(ch, ev) {
    var k = ch.k + '|' + ev.raw + '|' + ev.start, hit = evMade[k];
    if (hit && Date.now() - hit.at < 600000) return hit.list;
    var l = Events.programmes(ev);
    evMade[k] = { at: Date.now(), list: l };
    var ks = Object.keys(evMade); if (ks.length > 2000) evMade = {};
    return l;
  }
  function guideFor(ch) {
    if (!ch) return null;
    if (xmlMode) {
      var id = epgId(ch);
      var x = id && cache.get(id);
      if (x) { if (toVote(ch, id)) ask(ch); return x.list; }
      if (!shortAllowed(ch)) return xmlReady ? [] : null;
    } else if (!shortAllowed(ch)) return [];
    var k = ch.k, hit = cache.get(k);
    if (hit && !hit.pending && Date.now() - hit.at < TTL) return hit.list;
    ask(ch);
    return hit ? hit.list : null;
  }
  // The per-channel provider guide for a channel, asked for (once at a time).
  function ask(ch) {
    var k = ch.k, hit = cache.get(k);
    if (hit && hit.pending) return;
    if (hit && Date.now() - hit.at < TTL) { if (xmlMode && hit.list.length) vote(ch, hit.list); return; }
    cache.set(k, { at: hit ? hit.at : 0, list: hit ? hit.list : [], pending: true });
    queue.push({ ch: ch, t: Date.now() });
    if (queue.length > 60) queue.splice(0, queue.length - 60);
    pump();
  }

  /* What is on now and next from what the guide already has, without asking for more (the phone
     app's channel list asks for every channel at once). */
  function peek(ch) {
    if (!ch) return null;
    var list = null;
    if (xmlMode) { var id = epgId(ch), x = id && cache.get(id); if (x) list = x.list; }
    if (!list) { var hit = cache.get(ch.k); if (hit) list = hit.list; }
    list = shape(list);
    if (!list || !list.length) { var ev = typeof Events !== 'undefined' ? Events.of(ch) : null; list = ev ? Events.programmes(ev) : null; }
    if (!list) return null;
    var t = Date.now();
    for (var i = 0; i < list.length; i++) {
      if (list[i].s <= t && list[i].e > t) return { now: list[i], next: after(list, i) };
      if (list[i].s > t && list[i].e > list[i].s) return { now: null, next: list[i] };
    }
    return null;
  }

  /* The programme after list[i], passing over empty ones: untangle() leaves a programme that started at the
     same time as another with no time of its own (a guide listing "CNN Special Program" and "Election Day in
     America" both at 9:00), kept in the list only so positions don't move. */
  function after(list, i) { for (var j = i + 1; j < list.length; j++) if (list[j].e > list[j].s) return list[j]; return null; }
  function nowNext(ch) {
    var list = request(ch);
    if (!list) return null;
    var t = Date.now(), now = null, next = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].s <= t && list[i].e > t) { now = list[i]; next = after(list, i); break; }
      if (list[i].s > t && list[i].e > list[i].s) { next = list[i]; break; }
    }
    return { now: now, next: next };
  }

  // The next [n] programmes after what's on now (the Channels screen's "later" lines): [] while the guide loads.
  function upcoming(ch, n) {
    var list = request(ch), t = Date.now(), out = [];
    if (!list) return out;
    for (var i = 0; i < list.length && out.length < n; i++) if (list[i].s > t && list[i].e > list[i].s) out.push(list[i]);
    return out;
  }

  /* ---------- XMLTV worker ---------- */
  function workerMain() {
    // norm() and pubKeys() arrive as self.norm and self.pubKeys (see work()): the release build
    // minifies this file, renaming functions and dropping comments, so nothing here may depend on
    // either; property names survive.
    function ts(s) {
      var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/.exec(s || '');
      if (!m) return 0;
      var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
      if (m[7]) { var sign = m[7][0] === '-' ? -1 : 1; t -= sign * ((+m[7].slice(1, 3)) * 60 + (+m[7].slice(3, 5))) * 60000; }
      return t;
    }
    /* A string kept past the piece of the file it came from, as a copy of its own: a regex match is a slice that keeps
       the whole piece alive (V8 sliced strings, 13 characters and longer), so the guide's titles and descriptions
       held the whole file in memory, markup and all, while the budget counted only their own length (as
       service/guide.js own(), which issues #448 and #471 found).  Joined to a space and cut again: a new string. */
    function own(s) { return s.length < 13 ? s : (' ' + s).slice(1); }
    function unesc(s) {
      return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, function (a, n) { return String.fromCharCode(parseInt(n, 16)); })
        .replace(/&#(\d+);/g, function (a, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, '&');
    }
    /* A game whose two sides are only in the sub-title ("College Football", "Dartmouth at Princeton"):
       into the title, so it reads as the game and My teams finds it (service/guide.js has the same). */
    var GAME_T = /football|basketball|hockey|baseball|soccer|\bncaa|\bnfl\b|\bnba\b|\bnhl\b|\bmlb\b|\bmls\b/i, GAME_SUB = /\s(?:at|vs\.?|v\.?|versus)\s|@/i;
    function withSub(t, block) {
      if (!t || !GAME_T.test(t) || block.indexOf('<sub-title') < 0) return t;
      var st = /<sub-title[^>]*>([\s\S]*?)<\/sub-title>/.exec(block);
      st = st ? unesc(st[1]).replace(/\s+/g, ' ').trim() : '';
      if (!st || st.length > 80 || !GAME_SUB.test(' ' + st + ' ') || t.indexOf(st) >= 0) return t;
      var m = /^([\s\S]*?)(\s*\[[^\]]*\]\s*)?$/.exec(t);
      return m[1] + ': ' + st + (m[2] || '');
    }
    self.onmessage = function (ev) {
      var d = ev.data, want = {}, names = d.names || {}, from = d.from, to = d.to, past = d.past || {}, recent = d.recent || from, descMax = d.descMax || 400;
      // Memory budget (characters held, roughly): past half, descriptions get short; near the end no new
      // channels are taken; at the end nothing more.  A huge extra guide used to run the TV out of memory.
      var budget = d.budget || 0, used = 0, left = {};
      d.ids.forEach(function (i) { want[i] = 1; });
      // Earliest programme end worth keeping for a guide id: its catch-up days, or the last few hours.
      var since = {};
      function sinceOf(id) { var v = since[id]; if (v === undefined) v = since[id] = past[id] ? Math.max(from, Date.now() - past[id] * 86400e3) : recent; return v; }
      var out = {}, icons = {}, chans = [], matches = {}, aliasBy = {}, report = [], total = 0, lastPost = 0;
      // The provider's guide comes first.  A channel it has (prov) is taken over by a later source only when
      // that source's programmes agree with it (self.alike: the same titles at the same times), not just
      // because it reaches more days ahead.  The first source that agrees takes it.
      var prov = {};
      // Public guide pass: pk maps matching keys to [channel key, past days] for the channels with no
      // guide.  Each guide channel's keys are looked up there; a channel takes its best-ranked match
      // within a source, and a channel matched by one source is not looked up in the next.
      var pk = d.pk || {}, best = {}, claimed = {}, pubMatch = {}, pubWant = {};
      (d.pubWant || []).forEach(function (i) { pubWant[i] = 1; });
      function tell(i, src, bytes, size, force) {
        var t = Date.now();
        if (!force && t - lastPost < 400) return;
        lastPost = t;
        // No size from the server: the size of the last full download of this guide, as an estimate.
        var est = !size && src.known > 0;
        self.postMessage({ progress: { src: i + 1, of: d.sources.length, host: src.host, bytes: bytes, total: est ? Math.max(src.known, bytes) : size, est: est, programmes: total, channels: chans.length } });
      }
      /* Reads one XMLTV guide source in the app (when the helper isn't used): its channels and programmes, matched to
         the playlist's channels, kept under the size limit for this TV.  i: the source's place in the list. */
      function one(src, i) {
        var got = {}, buf = '', n = 0, inFile = 0, off = (+src.offset || 0) * 60000, P = src.pub, wantP = {}, cand = {}, over = 0, kept = 0;
        var RE = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
        var CH = /<channel\b[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/channel>/g;
        // This source's programmes for channels the provider's guide has: in place of the provider's if they agree.
        function judge() {
          for (var ck in cand) {
            if (self.alike(out[ck], cand[ck], Date.now())) { out[ck] = cand[ck]; delete prov[ck]; got[ck] = 1; over++; }
            else { kept++; for (var q = 0; q < cand[ck].length; q++) used -= 60 + cand[ck][q].t.length + cand[ck][q].d.length; }
          }
          cand = {};
        }
        /* Takes the complete channels and programmes out of what has come of the file so far (buf), keeps those for
           the playlist's channels, and leaves the unfinished end for the next piece.  final: the file has ended. */
        function eat(final) {
          CH.lastIndex = 0;
          var c, lastC = 0;
          while ((c = CH.exec(buf))) {
            lastC = CH.lastIndex;
            var id = own(unesc(c[1]));
            if (!id.trim()) continue;            // <channel id="">: no programme can point at it
            // Every name the guide gives the channel (issue #370: many list it under several), the first one shown.
            var dns = [], DN = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g, dm;
            while ((dm = DN.exec(c[2]))) { var dv = unesc(dm[1]).trim(); if (dv && dns.indexOf(dv) < 0) dns.push(dv); }
            var name = own(dns[0] || id);
            inFile++;
            if (chans.length < 30000) chans.push([id, name]);
            if (P) {
              var pid = P.prefix + id;
              if (chans.length < 30000) chans.push([pid, name]);
              if (pubWant[pid]) wantP[id] = 1;
              var kk = self.pubKeys(name, id), pc = kk.country === 'UK' ? 'GB' : kk.country;
              kk.keys.push(['id:' + id, 0]);
              for (var q = 0; q < kk.keys.length; q++) {
                var cs = pk[kk.keys[q][0]];
                if (!cs) continue;
                var r = kk.keys[q][1] * 10 + (pc && pc !== P.cc ? 5 : 0);          // "PLUTO - CNN" loses to "US - CNN"
                for (var z = 0; z < cs.length; z++) {
                  var ck = cs[z][0], b = best[ck];
                  if (claimed[ck] || (b && b.r <= r) || (cs[z][2] && cs[z][2] !== P.cc)) continue;
                  best[ck] = { id: id, r: r }; wantP[id] = 1;
                  if (!(pid in past) || past[pid] < cs[z][1]) past[pid] = cs[z][1];
                }
              }
              if (wantP[id] && !icons[pid]) { var pi = /<icon[^>]*src="([^"]+)"/.exec(c[2]); if (pi) icons[pid] = own(unesc(pi[1])); }
              continue;
            }
            for (var di = 0; di < (dns.length || 1); di++) {
              var dname = dns[di] || name, nk = self.norm(dname), un = self.unprefixed(dname), nks = [nk];
              if (un) { un = self.norm(un); if (un.length > 1 && un !== nk) { nks.push('~' + un); var gc = self.tagCountry(dname); if (gc) nks.push('~' + gc + ':' + un); } }
              var rgk = self.regional(dname); if (rgk) nks.push(rgk);
              for (var w = 0; w < nks.length; w++) {
                var kx = nks[w];
                if (!kx || names[kx] == null || !self.claimKey(matches, aliasBy, kx, id, di > 0)) continue;
                want[id] = 1; if (!(id in past) || past[id] < names[kx]) past[id] = names[kx];
              }
            }
            if (want[id] && !icons[id]) { var ic = /<icon[^>]*src="([^"]*)"/.exec(c[2]); if (ic) icons[id] = own(unesc(ic[1])); }
          }
          RE.lastIndex = 0;
          var m, last = lastC;
          while ((m = RE.exec(buf))) {
            last = RE.lastIndex;
            var a = m[1];
            var ch = /channel="([^"]*)"/.exec(a); ch = ch && unesc(ch[1]);
            if (!ch) continue;
            if (P) { if (!wantP[ch]) continue; ch = P.prefix + ch; } else if (!want[ch]) continue;
            var alt = !!cand[ch];
            if (!alt && out[ch] && !got[ch]) {                            // a higher-priority source already has this channel
              if (P || src.provider || !prov[ch]) continue;
              alt = true; cand[ch] = [];
            }
            var s = ts((/start="([^"]*)"/.exec(a) || [])[1]) + off, e = ts((/stop="([^"]*)"/.exec(a) || [])[1]) + off;
            if (!s || !e || e < sinceOf(ch) || s > to) continue;
            var t = /<title[^>]*>([\s\S]*?)<\/title>/.exec(m[2]);
            var de = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(m[2]);
            if (budget && (used > budget || (!out[ch] && used > budget * 0.85))) { left[ch] = 1; continue; }
            var tt = t ? own(withSub(unesc(t[1]), m[2])) : '', dd = de ? own(unesc(de[1]).slice(0, budget && used > budget / 2 ? 100 : descMax)) : '';
            used += 60 + tt.length + dd.length;
            var pg = { s: s, e: e, t: tt, d: dd };
            var fl = self.progFlag(m[2]); if (fl) self.readFlag(fl, pg);
            if (alt) { cand[ch].push(pg); n++; total++; continue; }
            got[ch] = 1;
            if (src.provider) prov[ch] = 1;
            (out[ch] || (out[ch] = [])).push(pg);
            n++; total++;
          }
          buf = final ? '' : buf.slice(last);
          if (buf.length > 4e6) buf = buf.slice(-1e6);
        }
        var poll = 0, rd = null, seen = 0, done = 0;
        return fetch(src.url, { cache: 'no-store' }).then(function (r) {
          if (!r.ok) throw Object.assign(new Error(U.httpSays(r.status)), { status: r.status });
          var unzipped = !!r.headers.get('x-unzipped');                 // the helper did it
          var gz = !src.xfer && /\.gz($|\?)/.test(src.url);              // direct connection: unzip here
          // .xz (discussion #449): only the helper unpacks it (the TV's own xzcat); the browser can't.
          if (!src.xfer && /\.xz($|\?)/.test(src.url)) { try { r.body.cancel(); } catch (e) {} throw new Error('This TV can only read .xz guides through the network helper.  Set Settings > Playback > Connection to Automatic, or use the .xml or .xml.gz address.'); }
          if (gz && typeof DecompressionStream === 'undefined') { try { r.body.cancel(); } catch (e) {} throw new Error('This TV can only read .gz guides through the network helper.  Set Settings > Playback > Connection to Automatic, or use the plain .xml address.'); }
          var size = +(r.headers.get('x-raw-length') || r.headers.get('content-length')) || 0, bytes = 0, raw = r.body;
          // Unzipped by the helper: progress counts the zipped bytes it has downloaded, not the XML.
          if (unzipped) poll = setInterval(function () {
            fetch(src.xfer, { cache: 'no-store' }).then(function (x) { return x.json(); }).then(function (x) { if (x && x.raw) { if (x.total) size = x.total; seen = x.raw; tell(i, src, x.raw, size); } }, function () {});
          }, 500);
          // Count bytes as they arrive (before unzipping) so the TV and the editor can show real progress.
          try {
            if (!unzipped) raw = r.body.pipeThrough(new TransformStream({ transform: function (chunk, ctl) { bytes += chunk.length; tell(i, src, bytes, size); ctl.enqueue(chunk); } }));
          } catch (e) { raw = r.body; }
          tell(i, src, 0, size, true);
          var body = gz ? raw.pipeThrough(new DecompressionStream('gzip')) : raw;
          var reader = rd = body.getReader(), dec = new TextDecoder('utf-8');
          function step() {
            return reader.read().then(function (x) {
              if (x.done) {
                buf += dec.decode(); eat(true); done = unzipped ? size || seen : bytes;
                if (unzipped && size) tell(i, src, size, size, true);
                // A small file can finish before the helper's byte count was read: ask once more.
                if (unzipped && !size) return fetch(src.xfer, { cache: 'no-store' }).then(function (y) { return y.json(); }).then(function (y) { if (y && y.raw) done = y.total || y.raw; }, function () {});
                return;
              }
              if (raw === r.body && !unzipped) { bytes += x.value.length; tell(i, src, bytes, size); }
              buf += dec.decode(x.value, { stream: true });
              if (buf.length > 512 * 1024) eat(false);
              return step();
            });
          }
          return step();
        }).then(function () { if (poll) { clearInterval(poll); poll = 0; } judge(); report.push({ url: src.label || src.url, key: src.key, bytes: done, ok: true, programmes: n, channels: Object.keys(got).length, inFile: inFile, filled: settle(), over: over, kept: kept }); },
          function (e) { clearInterval(poll); if (rd) { try { rd.cancel(); } catch (x) {} }      // stop the download too
            cand = {};
            report.push({ url: src.label || src.url, ok: false, error: String(e && e.message || e), filled: settle() }); });
        // Public pass: fix this source's matches (only those with programmes count).
        function settle() {
          if (!P) return undefined;
          var f = 0;
          for (var ck in best) { if (claimed[ck]) continue; var sid = P.prefix + best[ck].id; if (out[sid]) { pubMatch[ck] = sid; claimed[ck] = 1; f++; } }
          best = {};
          return f;
        }
      }
      var chain = Promise.resolve();
      // Public pass: a file is only worth downloading while some channel it could match is still open.
      function worth(src) {
        if (!src.pub) return true;
        for (var key in pk) for (var j = 0; j < pk[key].length; j++) { var e = pk[key][j]; if (!claimed[e[0]] && (!e[2] || e[2] === src.pub.cc)) return true; }
        for (var w in pubWant) if (w.indexOf(src.pub.prefix) === 0) return true;
        return false;
      }
      d.sources.forEach(function (src, i) { chain = chain.then(function () { if (!worth(src)) { report.push({ url: src.label || src.url, ok: true, programmes: 0, channels: 0, filled: 0, skipped: true }); return; } return one(src, i); }); });
      chain.then(function () {
        if (d.pub) {
          // Programmes kept for guide channels that lost to a better match: not needed.
          var used = {}, u;
          for (u in pubMatch) used[pubMatch[u]] = 1;
          for (u in pubWant) used[u] = 1;
          for (u in out) if (!used[u]) { delete out[u]; delete icons[u]; }
        }
        for (var k in out) out[k].sort(function (a, b) { return a.s - b.s; });
        for (var lk in left) if (out[lk]) delete left[lk];
        self.postMessage({ map: out, icons: icons, channels: chans, matches: matches, report: report, pubMatch: pubMatch, trimmed: Object.keys(left).length });
      });
    };
  }

  function sources(p) {
    p = p || P();
    var list = (p.epgSources || []).filter(function (s) { return s && s.url; }).map(function (s) { return { url: s.url.trim(), offset: +s.offset || 0 }; });
    if (p.providerEpg === 'xmltv') {
      var part = p.id !== P().id && Library.partOf ? Library.partOf(p.id) : null;
      var prov = part ? part.epgUrl : Library.data.epgUrl;
      // First: your provider's guide is the one to go by; your sources fill what it lacks, and take over a
      // channel only where they agree with it (alike, in the worker and the helper).
      // The time zone fix found for its full guide (tzCheck) goes on top of your own offset.
      if (prov) list.unshift({ url: prov, offset: (+p.epgOffset || 0) + (p.epgTzAuto === false ? 0 : +p.epgXmlFix || 0), provider: true });
    }
    return list;
  }

  /* Guides sometimes have two programmes at once on a channel: an old schedule left in next to the new
     one (FX with National Treasure 10:00pm-1:00am and X-Men 10:25pm-12:55am, X-Men airing).  The later
     start is what airs, so the earlier one ends there.  Only ends move: descriptions the helper keeps
     are found by a programme's place in the list. */
  /* Tags some guides put in titles in tiny raised or small-capital letters: "General Hospital ᴺᵉʷ", "ᴸᶦᵛᵉ",
     "ɴᴇᴡ", "ᴴᴰ".  Shown as they are they read oddly, so they come off the title, and "New" becomes the
     programme's NEW mark (the badge in the details).  Only runs of two or more, so a lone ₂ in "CO₂" or the ʻ in
     "Hawaiʻi" stay. */
  function tidyTitles(list) {
    var TAG = /\s*[\u02b0-\u02b8\u02e0-\u02e4\u1d00-\u1d22\u1d2c-\u1d6a\u1d9c-\u1dbf\u2070-\u209f\u0274\u0280\u029f]{2,}/g,
      TAG_NEW = /[\u1d3a\u0274\u1d0e][\u1d49\u1d31\u1d07][\u02b7\u1d42\u1d21]/,
      // Community guides (EPGTalk): emoji in front ("🏈🎓 [NCAAF] College Football"), a league in brackets,
      // and "[NEW]" or "[LIVE]" at the end.
      EMO = /(?:\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff]|[\u2600-\u27bf])\ufe0f?/g,
      END = /\s*\[(new|live|premiere)\]\s*$/i, LEAD = /^\s*\[(?!(?:HD|SD|FHD|UHD|4K|CC|LIVE|NEW)\])([A-Z][A-Z0-9+&]{1,9})\]\s*/,
      MID = /\s*\[(?!(?:HD|SD|FHD|UHD|4K|CC|LIVE|NEW)\])([A-Z][A-Z0-9+&]{1,9})\]\s*(?=\S)/g,
      QUICK = /[\u02b0-\u02e4\u1d00-\u1dbf\u2070-\u209f\u0274\u0280\u029f\ud83c-\ud83e\u2600-\u27bf\[]/;
    for (var i = 0; i < list.length; i++) {
      var p = list[i], t = p.t;
      if (!t || !QUICK.test(t)) continue;
      var c = t;
      if (TAG.test(c)) { TAG.lastIndex = 0; if (TAG_NEW.test(c)) p.n = 1; c = c.replace(TAG, ''); }
      TAG.lastIndex = 0;
      var emo = EMO.test(c); EMO.lastIndex = 0;
      c = c.replace(EMO, ' ');
      var e = END.exec(c); if (e) { if (/new|premiere/i.test(e[1])) p.n = 1; c = c.slice(0, e.index); }
      // The league once, in front: EPGTalk also tags each team ("🏒 [NHL] Bruins at 🏒🐙 [NHL] Detroit Red
      // Wings"), so in such a title the other tags inside come off too.
      var lead = '';
      c = c.replace(LEAD, function (a, x) { lead = x; return ''; });
      if (lead || emo) c = c.replace(MID, function (a, x) { if (!lead) lead = x; return ' '; });
      if (lead) c = lead + ': ' + c.trim();
      c = c.replace(/\s{2,}/g, ' ').trim();
      p.t = c || t;
    }
  }
  function untangle(list) {
    if (list && list.length && typeof tidyTitles === 'function') tidyTitles(list);     // (tests take untangle out on its own)
    if (!list || list.length < 2) return list;
    for (var i = 1; i < list.length; i++) if (list[i].s < list[i - 1].s) { list.sort(function (a, b) { return a.s - b.s; }); break; }   // read in the app: no positions to keep
    for (var j = 0; j < list.length - 1; j++) { var a = list[j], b = list[j + 1]; if (a.e > b.s) a.e = Math.max(a.s, b.s); }
    return list;
  }
  /* Channels matched to a guide by name: in slices (eachSliced), only those someone sees (hiddenTest), into a new
     map the caller swaps in once it is through; null when a newer guide load began meanwhile. */
  var lastMatches = {}, lastEvents = {};  // each playlist's guide name map and event channels ('' the first playlist)
  var guides = '';                     // the guides matched so far this start, in order (sig|at;...)
  /* hit: the matching remembered from an earlier start with this very guide and nothing else changed (loadMatch);
     only event channels (their names come from the event, which moves on) and Recent's channels (Recent changes
     at every channel change, so it is no part of the fingerprint) are matched again then.  lh: the list's listHash,
     for the fingerprint, taken as the pass begins.  Resolves { out, print, still } (still: nothing the matching
     depends on changed meanwhile), or null when a newer guide load began. */
  function matchNames(c, pl, other, hit, gen, lh) {
    passReset();                                                       // names as they are now, not as at the request
    var out = {}, hidden = hiddenTest(), ev = [], evOn = typeof Events !== 'undefined', again = null, k, shown = shownState();
    var print = lh == null ? null : matchPrint(pl, lh);
    lastMatches[other] = c.matches || {};
    if (hit) {
      for (k in hit.matched) out[k] = hit.matched[k];
      again = recentKeys();
      (hit.events || []).forEach(function (x) { again[x] = 1; });
      for (k in again) delete out[k];
    }
    return eachSliced(Library.data.channels, function (ch) {
      if ((ch.p || '') !== other) return;
      if (again && !again[ch.k] && !(evOn && Events.shortNames(ch) && !hidden(ch) && Events.of(ch))) return;
      if (hidden(ch) || (given(ch) && cache.has(ch.epg))) return;
      if (evOn && Events.shortNames(ch) && Events.of(ch)) ev.push(ch.k);
      var id = byNameKeys(c.matches, nameKeysOf(nameOf(ch)), nameKeysOf(ch.n));
      if (id && !(doubt[ch.k] && id === ch.epg)) out[ch.k] = id;      // not back to the id it was doubted for
    }, gen).then(function (done) {
      passReset();
      if (!done) return null;
      lastEvents[other] = ev;
      lastShown = shown;                                               // what this pass saw: a change since is re-matched
      var still = shownState() === shown && (print == null || print === matchPrint(pl, lh));
      if (!still) shownChanged();
      return { out: out, print: print, still: still };
    });
  }

  /* A group or channel unhidden (Library.dirty, after any change of what is shown): its channels were left out of
     the name matching, so they are matched now against the guides already here, no download.  A name the guide
     was never asked for finds nothing yet; the next guide load asks for it (it counts as new then).  Once 1.5 s
     after the last change ("Restore all" is many), and only when who sees what really changed. */
  var lastShown = '', shownTimer = null;
  function shownChanged() {
    clearTimeout(shownTimer);
    shownTimer = setTimeout(rematchShown, 1500);
  }
  function rematchShown() {
    shownTimer = null;
    if (!xmlReady || !lastShown || !(Library.data && Library.data.channels)) return;
    var now = shownState();
    if (now === lastShown) return;
    lastShown = now;
    var hidden = hiddenTest(), add = {};
    return eachSliced(Library.data.channels, function (ch) {
      var m = lastMatches[ch.p || ''];
      if (!m || matched[ch.k] || hidden(ch) || (given(ch) && cache.has(ch.epg)) || !(ch.p ? PL(ch) : P()).nameMatch) return;
      var id = byNameKeys(m, nameKeysOf(nameOf(ch)), nameKeysOf(ch.n));
      if (id && !(doubt[ch.k] && id === ch.epg)) add[ch.k] = id;
    }, matchGen).then(function (done) {
      passReset();
      var n = 0;
      if (done) for (var k in add) { matched[k] = add[k]; n++; }
      if (n) emit(null);
    });
  }

  /* ---------- the matching remembered between starts ----------
     Matching the guide to the channels gives the same answer every start until the guide, the list or one of your
     edits changes, so it is kept (Store.bigSet, beside the stored guide) with a fingerprint of everything it
     depends on, and a start where nothing changed skips the pass.  Anything unsure means matching again. */
  var MATCH_V = 'm1';                  // a new matching rule: raise it, and every remembered match is redone
  // The channel list's content (not its load time: an unchanged reload keeps the match), in slices; null if stopped.
  function listHash(pid, gen) {
    var parts = [], cur = [], n = 0;
    return eachSliced(Library.data.channels, function (ch) {
      if ((ch.p || '') !== pid) return;
      cur.push(ch.k + '|' + ch.n + '|' + (ch.epg || '') + '|' + ch.g); n++;
      if (cur.length >= 2000) { parts.push(U.hash(cur.join('\n'))); cur = []; }
    }, gen).then(function (done) {
      if (!done) return null;
      if (cur.length) parts.push(U.hash(cur.join('\n')));
      return U.hash(parts.join('|')) + '.' + n;
    });
  }
  // Who sees what (hiddenTest's inputs): hidden groups and channels, merges, your groups, every profile's Favorites.
  function shownPrint() {
    var e = Store.edits || {}, s = Store.settings || {}, favs = {};
    Object.keys(e).forEach(function (f) { if (f.indexOf('favs@') === 0) favs[f] = e[f]; });
    var mine = (e.custom || []).map(function (g) { return [g.id, g.items]; });
    return U.hash(JSON.stringify([e.hiddenGroups || {}, e.hiddenChannels || {}, e.groupMerge || {}, mine, favs, e.groupAdd || {}, !!s.showHidden, !!s.allHidden]));
  }
  // The channels in Recent, every profile's (a map of keys).
  function recentKeys() {
    var e = Store.edits || {}, out = {};
    Object.keys(e).forEach(function (f) { if ((f === 'recent' || f.indexOf('recent@') === 0) && Array.isArray(e[f])) e[f].forEach(function (k) { out[k] = 1; }); });
    return out;
  }
  // Who sees what, Recent included: a change of it means channels to match (rematchShown).
  function shownState() { return shownPrint() + '.' + U.hash(Object.keys(recentKeys()).sort().join()); }
  // Everything a playlist's matching depends on besides the guide itself.  list: listHash.
  function matchPrint(pl, list) {
    var e = Store.edits || {};
    return U.hash(JSON.stringify([MATCH_V, list, !!pl.nameMatch, +pl.epgDays || 1, pl.names || null, pl.events || null, e.renames || {}, e.epgMap || {}])) + '.' + shownPrint();
  }
  // The remembered matching of playlist [id], or null (none, another format, or storage not answering).
  function loadMatch(id) {
    try {
      return Store.bigGet('epgmatch:' + id).then(function (m) { return m && m.v === MATCH_V && m.print ? m : null; }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  // Keeps it for the next start: { print, guide: '<sig>|<at>', matched, events, asked }.
  function saveMatch(id, entry) {
    entry.v = MATCH_V;
    try { Store.bigSet('epgmatch:' + id, entry).catch(function () {}); } catch (e) {}
  }
  /* A stored or just loaded guide, put to use.  pl: another playlist's guide, added beside the first playlist's
     (which starts everything afresh).  Its programmes are in at once; the name matching follows (matchNames).
     hit: a remembered matching (loadMatch) for this guide and list; lh: the list's listHash, to remember a new
     matching for the next start.  Resolves false when a newer guide load began meanwhile. */
  function ingest(c, pl, hit, lh, gen) {
    if (gen === undefined) gen = matchGen;
    if (gen !== matchGen) return Promise.resolve(false);              // a newer guide load began meanwhile
    var t = Date.now(), other = pl && pl.id !== P().id ? pl.id : '', k;
    guideAt[(pl || P()).id] = c.at || t;
    // The guides matched before this one count too: a channel with an id one of them has isn't matched by name.
    guides = (other ? guides + ';' : '') + c.sig + '|' + c.at;
    var gid = guides;
    if (hit && hit.guide !== gid) hit = null;                         // remembered beside other guides: match again
    // Kept for the next start: a copy (the matching in use changes on), and only when nothing changed during the pass.
    function keep(r) {
      if (hit || !r.still || r.print == null) return;
      var copy = {}; for (var mk in r.out) copy[mk] = r.out[mk];
      saveMatch(pl.id, { print: r.print, guide: gid, matched: copy, events: lastEvents[other] || [], asked: (prepared[pl.id] || {}).asked || [] });
    }
    if (other) {
      findMemo = {};
      var mine = alias[other] || (alias[other] = {});
      for (k in c.map) {
        var key = !cache.has(k) || idPl[k] === other ? k : other + '|' + k;
        if (key !== k) mine[k] = key;
        cache.set(key, { at: t + 1e12, list: untangle(c.map[k]) }); idPl[key] = other;
      }
      for (k in c.icons || {}) if (!icons[k]) icons[k] = c.icons[k];
      var seenId = {}; chList.forEach(function (x) { seenId[x[0]] = 1; });
      (c.channels || []).forEach(function (x) { if (!seenId[x[0]]) chList.push(x); });
      statusOf[other] = { at: c.at || 0, sources: c.report || [] };
      doubts();
      if (!(c.matches && pl.nameMatch)) return Promise.resolve(true);
      return matchNames(c, pl, other, hit, gen, lh).then(function (r) {
        if (!r) return false;
        keep(r);
        for (var mk in r.out) matched[mk] = r.out[mk];
        return true;
      });
    }
    cache.clear(); idPl = {}; alias = {};
    doubts();
    findMemo = {}; for (k in c.map) cache.set(k, { at: t + 1e12, list: untangle(c.map[k]) });   // XML data does not expire per row
    icons = c.icons || {};
    chList = c.channels || [];
    status = { at: c.at || 0, sources: c.report || [] };
    // Name matches arrive as normalised-name -> guide id; map them back onto channels (another playlist's are
    // matched by its own guide).
    if (!(c.matches && P().nameMatch)) { matched = {}; return Promise.resolve(true); }
    return matchNames(c, pl || P(), '', hit, gen, lh).then(function (r) {
      if (!r) return false;
      keep(r);
      matched = r.out;
      return true;
    });
  }

  // Guide files whose server sends no size: remember how big each was last time, for progress.
  function sizes() { try { return JSON.parse(localStorage.getItem('tivibro.guideSizes') || '{}') || {}; } catch (e) { return {}; } }
  function rememberSizes(report) {
    var m = sizes(), n = 0;
    (report || []).forEach(function (r) { if (r.ok && r.key && r.bytes > 0) { m[r.key] = r.bytes; n++; } });
    var keys = Object.keys(m); if (keys.length > 40) keys.slice(0, keys.length - 40).forEach(function (k) { delete m[k]; });
    if (n) try { localStorage.setItem('tivibro.guideSizes', JSON.stringify(m)); } catch (e) {}
  }
  /* Memory budget for one guide load, in characters held (see the worker).  2 GB TVs (most webOS 6
     and newer) get about 55 million, older ones less; safe mode (after the app closed during a load)
     halves it. */
  function budget(safe) {
    var t = typeof Store !== 'undefined' && Store.settings && +Store.settings.guideBudget;      // tests
    if (t) return safe ? Math.round(t / 2) : t;
    var mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 0, v = Caps.probe().webos;
    var b = mem >= 8 ? 250e6 : mem >= 4 ? 140e6 : v && v <= 5 ? 30e6 : 55e6;
    return safe ? Math.round(b / 2) : b;
  }
  /* Crash-loop guard.  A load that never finishes because the app was closed under it (out of
     memory) is noted before it starts and cleared when it ends.  On the next start the same guide
     loads in safe mode; after a second such close it is paused until "Reload guide now", instead of
     closing TiviBro on every start. */
  var RUN = 'tivibro.guideRun';
  function runGet(kind) { try { var m = JSON.parse(localStorage.getItem(RUN) || '{}') || {}; return m[kind] || null; } catch (e) { return null; } }
  function runSet(kind, v) {
    try { var m = JSON.parse(localStorage.getItem(RUN) || '{}') || {}; if (v) m[kind] = v; else delete m[kind]; localStorage.setItem(RUN, JSON.stringify(m)); } catch (e) {}
  }
  var paused = null;
  /* Before a guide load, after earlier loads were cut short: one cut short by TiviBro being closed or updated starts
     again as normal; on a TV short of memory, the source it closed on is left out, and more closes pause the guide.
     Returns whether to go on. */
  function guard(kind, sig, force) {
    var prev = runGet(kind), tries = prev && prev.sig === sig ? prev.tries || 0 : 0;
    if (force) tries = 0;
    /* A load cut short because TiviBro was closed or updated, not because it ran out of memory: start it
       again as before, not in the low-memory way, and it doesn't count toward pausing the guide. */
    var end = typeof Log !== 'undefined' ? Log.lastEnd : '';
    if (tries && (end === 'closed' || end === 'updated') && !(guard.seen || {})[kind]) {
      Log.info('epg', 'The last guide load was cut short when TiviBro was ' + (end === 'updated' ? 'updated' : 'closed') + '; loading it again');
      tries = 0;
    }
    (guard.seen = guard.seen || {})[kind] = true;
    /* A TV short of memory (1 GB, or TiviBro closed while playing lately) pauses after the first such close:
       the low-memory retry didn't help one with 19,000 channels, which closed four times in an hour (issue #112). */
    var short = tight();
    if (force) skipSet(null);                                         // Reload guide now: every source again
    /* That one source, not the whole guide: on a TV short of memory, the guide source TiviBro closed on is left
       out from then on and the others load (issues #114 and #115: a 63 s download among four sources).  Reload
       guide now tries it again. */
    if (tries >= 1 && short && kind === 'main' && prev.key) {
      var sk = skipGet(); sk[prev.key] = { host: prev.host || 'a guide source', at: Date.now() }; skipSet(sk);
      var left = 'TiviBro closed while loading the guide from ' + (prev.host || 'a guide source') + ', probably out of memory.  That source is left out on this TV for now, and the others load.  Remove it, or use Reload guide now to try it again.';
      Log.warn('epg', left); U.toast(left, 9000);
      tries = 0;
    } else if (tries >= 2 || (tries >= 1 && short)) {
      paused = { kind: kind, host: prev.host || '', at: Date.now() };
      var why = 'TiviBro closed ' + (tries >= 2 ? 'twice' : '') + ' while loading the ' + (kind === 'pub' ? 'public guide' : 'guide') + (prev.host ? ' (' + prev.host + ')' : '') + ', probably out of memory.  ' +
        (kind === 'pub' ? 'The public guide is paused: pick fewer countries for it, or turn it off, then use Look again now.' : 'Guide loading is paused: remove a big guide source, then use Reload guide now.');
      why = why.replace('closed  while', 'closed while');
      Log.warn('epg', why);
      setProgress({ active: false, phase: 'error', error: why, at: Date.now() });
      U.toast(why, 8000);
      return null;
    }
    if (tries === 1) Log.warn('epg', 'The last guide load did not finish (' + (prev.host || 'unknown source') + ').  Loading again with less memory.');
    runSet(kind, { sig: sig, tries: tries + 1, at: Date.now(), host: '' });
    return { safe: tries >= 1 || short, force: !!force, host: function (h, key) { var x = runGet(kind); if (x && (x.host !== h || x.key !== key)) { x.host = h; x.key = key || ''; runSet(kind, x); } }, done: function () { runSet(kind, null); } };
  }
  // Guide sources left out on this TV (by their address's hash): { key: { host, at } }.
  var SKIP = 'tivibro.guideSkip';
  function skipGet() { try { return JSON.parse(localStorage.getItem(SKIP) || '{}') || {}; } catch (e) { return {}; } }
  function skipSet(m) { try { if (m && Object.keys(m).length) localStorage.setItem(SKIP, JSON.stringify(m)); else localStorage.removeItem(SKIP); } catch (e) {} }
  /* ---------- big guides kept by the helper (service/guide.js) ----------
     With the network helper running, the helper downloads and reads XMLTV guides and keeps them on
     the TV's storage.  The app holds only each programme's times and title (the grid, search, the
     watchlist) and asks for a channel's descriptions when it shows them.  webOS closes an app at
     about 500 MB, which a big guide read in the app could pass (alpha 24 on a C2).  Without the
     helper, the worker above does it all in the app, within budget(). */
  var hOk = null, hMode = false, descWait = {}, descLRU = [], DESC_KEEP = 80;
  // pid: another playlist's stored guide (several playlists on); the first playlist's by default.
  function hUrl(what, kind, pid) { return 'http://127.0.0.1:' + Net.port + '/guide/' + what + '?pl=' + encodeURIComponent(pid || P().id) + '&kind=' + kind; }
  function useHelper() {
    // The helper's guide store works whatever Connection says: on Direct the app can't read most XMLTV links itself
    // (no CORS), but the helper is still running (discussion #60: "external EPG only works with the helper").
    if (!Net.port || (Store.settings && Store.settings.guideInApp)) return Promise.resolve(false);
    if (hOk !== null) return Promise.resolve(hOk);
    return fetch('http://127.0.0.1:' + Net.port + '/ping', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (j) { hOk = !!(j && j.guide); return hOk; }, function () { return false; });
  }
  function hStatus(kind, pid) { return fetch(hUrl('status', kind, pid), { cache: 'no-store' }).then(function (r) { return U.readJSON(r, 'The network helper'); }); }
  // A stored guide, shaped like the worker's result (times and titles, no descriptions).
  function hRead(kind, pid) {
    function get(what, json) { return fetch(hUrl(what, kind, pid), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('no stored guide'); return json ? r.json() : r.text(); }); }
    return Promise.all([get('meta', true), get('titles', false)]).then(function (x) {
      var meta = x[0], text = x[1], map = {}, seen = new Map(), i = 0, n = text.length;
      /* Read in slices of about 30 ms, letting the remote's presses through in between: the whole guide in one go
         held the TV up for most of a second at every start. */
      return new Promise(function (done) { (function slice() {
      var until = Date.now() + 30;
      while (i < n) {
        if (Date.now() > until) return setTimeout(slice, 0);
        var j = text.indexOf('\n', i); if (j < 0) j = n;
        var a = text.indexOf('\t', i), b = text.indexOf('\t', a + 1), c = text.indexOf('\t', b + 1);
        if (a > i && c > 0 && c < j) {
          var d = text.indexOf('\t', c + 1), te = d > 0 && d < j ? d : j;           // after the title, maybe the guide's movie flag ("m2011")
          var id = text.slice(i, a), t = text.slice(c + 1, te), one = seen.get(t);
          if (one === undefined) { seen.set(t, t); one = t; }              // a title repeated all week is kept once
          var pg = { s: +text.slice(a + 1, b), e: +text.slice(b + 1, c), t: one };
          if (te < j) readFlag(text.slice(te + 1, j), pg);
          (map[id] || (map[id] = [])).push(pg);
        }
        i = j + 1;
      }
      meta.map = map;
      if (meta.extra) for (var k in meta.extra) if (!(k in meta)) meta[k] = meta.extra[k];
      done(meta);
      })(); });
    });
  }
  // What the helper has stored: the full guide when its signature is sig, else just when it was made.
  function hCached(kind, sig, pid) {
    return hStatus(kind, pid).then(function (st) {
      var at = st.stored;
      if (!at) return null;
      if (at.sig !== sig) return { sig: at.sig, at: at.at };
      return hRead(kind, pid);
    }).catch(function () { return null; });
  }
  // Start a load in the helper (or follow the one already running for this guide) until it is stored.
  function hRun(kind, sig, msg, onProg, extra, pid) {
    var body = JSON.stringify({ pl: pid || P().id, kind: kind, sig: sig, msg: msg, extra: extra || null });
    return hStatus(kind, pid).catch(function () { return {}; }).then(function (st) {
      if (st.job && (st.phase === 'download' || st.phase === 'save') && st.job.sig === sig) return;   // the app restarted mid-load
      return fetch('http://127.0.0.1:' + Net.port + '/guide/load', { method: 'POST', body: body, headers: { 'Content-Type': 'application/json' } })
        .then(function (r) { return U.readJSON(r, 'The network helper'); }).then(function (j) { if (!j.ok) throw new Error(j.error || 'the helper could not load the guide'); });
    }).then(function () {
      return new Promise(function (resolve, reject) {
        var misses = 0;
        (function poll() {
          hStatus(kind, pid).then(function (st) {
            misses = 0;
            var jb = st.job || {};
            if (st.phase === 'download' || st.phase === 'save') { onProg(jb, st.phase); return setTimeout(poll, 600); }
            if (st.phase === 'stored' && st.stored && st.stored.sig === sig) {
              /* A TV short of memory: the old guide goes before the new one is read in, not after (both at once
                 was the biggest peak of a session, nearly three times the guide's own size).  It's only the last
                 seconds of a reload; while the helper downloads, the old guide is still shown. */
              if (typeof Player !== 'undefined' && Player.memSafe) {
                if (kind === 'main' && !pid) { cache.clear(); findMemo = {}; }
                else if (kind === 'pub') { pubKeys.forEach(function (k) { cache.delete(k); }); pubKeys = []; findMemo = {}; }
              }
              return resolve(hRead(kind, pid));
            }
            if (st.phase === 'failed') return resolve({ failed: jb.error || 'every guide file failed', report: jb.report || [], map: {}, icons: {}, channels: [], matches: {}, pubMatch: {} });
            reject(new Error(jb.error || 'the guide did not load'));
          }, function () { if (++misses > 8) reject(new Error('the network helper stopped')); else setTimeout(poll, 1000); });
        })();
      });
    });
  }
  /* A programme's description.  From the worker it is already there; from the helper it is asked for
     the first time a channel's description is shown (the grid's detail, the info panel), and the
     last DESC_KEEP channels keep theirs. */
  // A description that starts with the season and episode ("S04 E07 Love That…"): it's shown beside the
  // times already (p.ep, from the same words), so it comes off here.
  function seOff(d, p) { return p.ep && /^\s*S\d/i.test(d) ? d.replace(/^\s*S\d{1,3}\s*[.:\-]?\s*E\d{1,4}\b\s*[-:.|]?\s*/i, '') : d; }
  function desc(ch, p) {
    if (!p) return '';
    if (p.d != null || !hMode) return seOff(p.d || '', p);
    var id = ch && epgId(ch), x = id && cache.get(id);
    if (!x || descWait[id]) return '';
    descWait[id] = 1;
    fetch(hUrl('desc', PUB_ID.test(id) ? 'pub' : 'main', PUB_ID.test(id) ? '' : idPl[id]) + '&id=' + encodeURIComponent(bare(id)), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (arr) {
      var y = cache.get(id);
      if (y && y.list === x.list && Array.isArray(arr)) {
        for (var i = 0; i < x.list.length; i++) x.list[i].d = arr[i] || '';
        descLRU.push(id);
        while (descLRU.length > DESC_KEEP) { var old = cache.get(descLRU.shift()); if (old && old.list) old.list.forEach(function (q) { delete q.d; }); }
      }
      delete descWait[id];
      emit(id);
    }, function () { setTimeout(function () { delete descWait[id]; }, 30000); });
    return '';
  }

  /* A few lines of the description of one programme on each of many channels, for the phone app's guide
     (what's on now on a page of channels): one helper request per guide store, not one per channel, and only
     the programme asked about, cut to `cut` characters.  Kept on the programme as p.dx ('' for none), so a
     page asked for again costs nothing.  Resolves when they're in (or the helper didn't answer). */
  function snippets(items, cut) {
    cut = cut || 200;
    var F = cut > 400 ? 'dl' : 'dx';                     // a whole description (one programme opened) is kept apart from the guide's few lines
    var groups = {}, keys = [];
    (items || []).forEach(function (it) {
      var c = it.c, p = it.p;
      if (!p || p[F] != null) return;
      if (p.d != null || !hMode) { p[F] = seOff(p.d || '', p).slice(0, cut); return; }
      var id = c && epgId(c), x = id && cache.get(id);
      if (!x || !x.list) return;
      var i = x.list.indexOf(p);
      if (i < 0) for (var n = 0; n < x.list.length; n++) if (x.list[n].s === p.s && x.list[n].t === p.t) { i = n; break; }
      if (i < 0) return;
      if (x.list[i][F] != null) { p[F] = x.list[i][F]; return; }
      var pub = PUB_ID.test(id), kind = pub ? 'pub' : 'main', pid = pub ? '' : (idPl[id] || ''), gk = kind + '|' + pid;
      var g = groups[gk] || (groups[gk] = { kind: kind, pid: pid, want: [], back: [] });
      if (!groups[gk].n) { groups[gk].n = 1; keys.push(gk); }
      g.want.push([bare(id), i]); g.back.push({ id: bare(id), p: p, q: x.list[i] });
    });
    return Promise.all(keys.map(function (gk) {
      var g = groups[gk];
      return fetch(hUrl('descs', g.kind, g.pid) + '&cut=' + (cut + 40) + '&q=' + encodeURIComponent(JSON.stringify(g.want)), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (map) { g.back.forEach(function (b) { var d = map && map[b.id]; b.p[F] = b.q[F] = d ? seOff(String(d), b.p).slice(0, cut) : ''; }); }, function () {});
    }));
  }

  // Keep a source failure distinct from the outcome of the public-guide pass.
  // Only say we are using public guides once there are current matching listings,
  // including a saved guide when a fresh download is unnecessary or unavailable.
  function mainGuideFailure(notice, error, report) {
    if (notice.gen != null && notice.gen !== pubGen) return;            // a newer load took over
    notice.error = error; notice.report = report || [];
    var label = notice.provider ? 'Provider guide unavailable' : 'Guide sources unavailable';
    setProgress({ active: false, phase: notice.fallback ? 'fallback' : 'error', error: error, at: Date.now(),
      message: notice.fallback ? label + '; checking public guides…' : '', report: notice.report });
    if (!notice.fallback) failToast('Guide source failed: ' + error);
  }
  function finishGuideNotice(notice) {
    // Public guides paused after closes: guard()'s message is the one that matters, so it stays.
    if (!notice.error || !notice.fallback || paused) return;
    var available = Object.keys(pubMatched).some(function (k) { return live(pubMatched[k]); });
    var label = notice.provider ? 'Provider guide unavailable' : 'Guide sources unavailable';
    var reports = (pubStatus && pubStatus.sources || []).map(function (r) {
      return { host: r.host || r.name || 'public guide', ok: r.ok, programmes: r.programmes || 0, error: r.error || '' };
    });
    // The helper kept the guide it had: that one still works, so it isn't a failure.
    var msg = notice.kept ? (notice.provider ? 'Provider guide' : 'Guide sources') + ' could not update; using the saved guide' + (available ? ' and public guides.' : '.')
      : label + (available ? '; using public guides.' : '; public guides supplied no matching listings.');
    setProgress({ active: false, phase: available || notice.kept ? 'done' : 'error', error: notice.error, at: Date.now(),
      message: msg,
      channels: pubStatus && pubStatus.filled || 0, programmes: reports.reduce(function (a, r) { return a + r.programmes; }, 0),
      report: notice.report.concat(reports) });
  }

  /* Channels added to the list: the helper keeps programmes only for the guide ids (and, with name matching,
     the names) it was asked for, so a stored guide knows nothing of a channel added since.  What a guide was
     asked for is remembered as short hashes; a guide id or name in the list that wasn't asked for loads the
     guide again.  A channel added with an id already asked for (another copy of a channel) changes nothing,
     and neither does one taken away.
     Channels nobody sees (hiddenTest) are asked for by guide id only, so one you unhide shows its guide at once
     when it has an id; its name is asked for with the next guide load (it counts as new then).  Worked out in
     slices (eachSliced); null when a newer pass began. */
  function wantedSliced(pl, gen) {
    var mine = pl.id === P().id ? '' : pl.id, days = +pl.epgDays || 1, hidden = hiddenTest(), map = Store.edits.epgMap || {};
    var ids = {}, names = {};
    function keep(dst, k, c) { var p = c.arch ? Math.min(days, +c.arch || days) : 0; if (!(k in dst) || dst[k] < p) dst[k] = p; }
    return eachSliced(Library.data.channels, function (c) {
      if ((c.p || '') !== mine) return;
      var m = map[c.k];
      if (m) keep(ids, m, c);
      if (c.epg) keep(ids, c.epg, c);
      if (pl.nameMatch && !hidden(c)) {
        var n = nameOf(c), ks = nameKeysOf(n), kn = c.n !== n ? nameKeysOf(c.n) : [];
        for (var i = 0; i < ks.length; i++) keep(names, ks[i], c);
        for (i = 0; i < kn.length; i++) if (ks.indexOf(kn[i]) < 0) keep(names, kn[i], c);
      }
    }, gen).then(function (done) {
      if (!done) return null;
      delete names[''];
      return { ids: ids, names: names };
    });
  }
  // A channel's shown name (Library.name: renames, name rules, an event's short tag), read once per pass.
  function nameOf(c) { return nameMemo.hasOwnProperty(c.k) ? nameMemo[c.k] : (nameMemo[c.k] = Library.name(c)); }
  /* The latest guide request worked out per playlist id ({ w, asked }), for the load that follows it.  w is let go
     when that load is through (loadXml): on a big list it is a few MB. */
  var prepared = {};
  // Works out playlist p's guide request unless it is already (a remembered matching skips it): its entry, null if stopped.
  function needW(p, gen) {
    if (gen !== matchGen) return Promise.resolve(null);
    if (prepared[p.id] && prepared[p.id].w) return Promise.resolve(prepared[p.id]);
    return wantedSliced(p, gen).then(function (w) {
      if (!w) return null;
      return (prepared[p.id] = { w: w, asked: askedOf(w) });
    });
  }
  /* What a guide was asked for, to see what is new since.  Not the names without their prefix ("~", issue #131):
     alpha 178 added one for most channels, and counting them as new read a 57,000-channel playlist's whole guide
     again on the first start, on a 1 GB TV already short of memory (issue #133).  They are asked for with the
     next guide load anyway. */
  function askedOf(w) { return Object.keys(w.ids).concat(Object.keys(w.names).filter(function (n) { return n.charAt(0) !== '~' && n.charAt(0) !== '^'; }).map(function (n) { return 'n:' + n; })).map(U.hash); }
  function addedSince(a, now) {
    var had = {}, n = 0;
    a.forEach(function (h) { had[h] = 1; });
    now.forEach(function (h) { if (!had[h]) n++; });
    return n;
  }

  /* p: whose guide (the first playlist's when not given).  Another playlist's guide is added beside the
     first's (ingest), with its own crash guard ("main@<id>"). */
  var ADDED_WAIT = 3 * 3600e3;
  /* Loads the provider's and your own guide sources (XMLTV) for a playlist, through the helper when it's there (it
     keeps the guide), else in the app.  force: read them again now. */
  function loadXml(force, notice, p) {
    p = p || P();
    var first = p.id === P().id, srcs = sources(p), pid = first ? '' : p.id, gk = first ? 'main' : 'main@' + p.id;
    var ckey = 'epg:' + p.id, akey = 'epgAsked:' + p.id;
    var sig = U.hash(JSON.stringify(srcs) + '|' + p.epgDays + '|' + p.nameMatch), gen = matchGen, lh = null, hit = null;
    // Once through, read or not, the request goes (a new entry, so a load still using the old one keeps it); asked stays.
    function letGo() { var e = prepared[p.id]; if (gen === matchGen && e && e.w) prepared[p.id] = { w: null, asked: e.asked }; }
    return useHelper().then(function (h) {
      hMode = h;
      if (!h) return appCopy(ckey, sig, pid);
      Store.idbSet(ckey, null);                                        // the helper keeps it now
      return hCached('main', sig, pid);
    }).then(function (c) {
      return Store.idbGet(akey).then(function (a) { return [c, a]; }, function () { return [c, null]; });
    }).then(function (ca) {
      // The matching remembered from the last start, when nothing it depends on changed: then not even the guide
      // request needs working out (only if the guide is read again, needW).
      return listHash(pid, gen).then(function (h) {
        if (h === null) return null;                                   // a newer load began meanwhile
        lh = h;
        return loadMatch(p.id);
      }).then(function (m) {
        if (lh === null || gen !== matchGen) return null;              // (a newer load began while it was read)
        hit = m && m.print === matchPrint(p, lh) ? m : null;
        prepared[p.id] = hit ? { w: null, asked: hit.asked || [] } : null;   // never an older load's request
        if (hit) { Log.info('epg', 'Channels matched to the guide as at the last start: nothing they depend on changed'); return ca; }
        return needW(p, gen).then(function (ok) { return ok ? ca : null; });
      });
    }).then(function (ca) {
      if (!ca || gen !== matchGen) return;
      var c = ca[0], a = ca[1], asked = prepared[p.id].asked, added = 0;
      if (a && a.sig === sig && a.h) added = addedSince(a.h, asked);
      else if (c && c.sig === sig) Store.idbSet(akey, { sig: sig, h: asked });     // first time: the list as it is now
      var hours = +p.epgRefresh, age = c ? Date.now() - c.at : Infinity;
      /* Channels with guide ids the guide wasn't read for: read it again, but not more than every 3 hours.  A
         provider adding a few event channels every day would otherwise mean the whole guide again on most
         starts.  In between they wait for the next load. */
      if (added && age >= ADDED_WAIT) Log.info('epg', added + ' guide id' + (added === 1 ? '' : 's') + ' or name' + (added === 1 ? '' : 's') + ' new in the channel list since the guide loaded; loading it again');
      if (added && age < ADDED_WAIT) {
        if (!(loadXml.waitSaid || {})[p.id]) Log.info('epg', added + ' guide id' + (added === 1 ? '' : 's') + ' or name' + (added === 1 ? '' : 's') + ' new since the guide loaded ' + Math.round(age / 60000) + ' min ago; the guide is read again for them once it is 3 hours old');
        (loadXml.waitSaid = loadXml.waitSaid || {})[p.id] = true;
        added = 0;
      }
      var stale = !c || c.sig !== sig || added > 0 || (hours > 0 && age > hours * 3600e3) || (hours === -1 && !(loadXml.didStart || {})[p.id]);
      (loadXml.didStart = loadXml.didStart || {})[p.id] = true;
      if (!(c && c.sig === sig)) return decide();
      return ingest(c, p, hit, lh, gen).then(function (ok) { if (!ok) return; xmlReady = true; emit(null); return decide(); });
      /* After the stored guide is in (or there is none): read it again when it is stale or a reload was asked
         for, unless the helper is away or something plays on a small TV. */
      function decide() {
        if (!stale && !force) { runSet(gk, null); return; }     // a forced reload cut short: the cache is fine
        if (!force && helperGone()) {                                    // a big list on a 1 GB TV: not in the app's own memory
          if (!xmlReady) { xmlReady = true; emit(null); }
          waitHelper(); runSet(gk, null); return;
        }
        if (waitIdle(force, c, sig, hMode)) {
          if (!xmlReady) { xmlReady = true; emit(null); }                 // nothing to show yet: the guide isn't stuck loading
          holdBack('guide'); runSet(gk, null); return;
        }
        var g = guard(gk, sig, force); if (!g) return;
        paused = null;
        var asked = null;                                              // what this load asks for (a newer load may work out its own meanwhile)
        return needW(p, gen).then(function (e) { if (!e) return { stopped: true }; asked = e.asked; return work(srcs, null, g, sig, null, p, e.w); }).then(function (res) {
          g.done();
          if (res.stopped) return;                                     // a newer load began meanwhile
          if (res.failed) {                                              // the helper kept the guide it had
            notice.kept = Object.keys(matched).length > 0;               // and it still has listings
            mainGuideFailure(notice, res.failed, (res.report || []).map(function (r) {
              return { host: r.provider ? 'provider guide' : hostOf(r.url), ok: r.ok, error: r.error || res.failed };
            }));
            return;
          }
          if (res.trimmed) {
            Log.warn('epg', 'Guide trimmed to fit this TV\'s memory: ' + res.trimmed + ' guide channels left out' + (g.safe ? ' (safe mode)' : ''));
            U.toast('The guide was too big for this TV: ' + res.trimmed + ' channels left out.  A big extra guide source is the usual cause.', 7000);
          }
          setProgress(Object.assign({}, progress, { active: true, phase: 'save' }));
          res.at = res.at || Date.now(); res.sig = sig;
          Store.idbSet(akey, { sig: sig, h: asked });                            // what this guide was asked for
          var put = ingest(res, p, null, lh, gen);                                    // (its programmes tidied before they are stored)
          if (!hMode) Store.idbSet(ckey, res);
          return put.then(function (ok) {
            if (!ok) return;                                           // a newer load took over
            xmlReady = true;
            emit(null);
            rememberSizes(res.report);
            var bad = res.report.filter(function (r) { return !r.ok; });
            if (bad.length && bad.length === res.report.length) {
              mainGuideFailure(notice, bad[0].error, bad.map(function (r) {
                return { host: r.provider ? 'provider guide' : hostOf(r.url), ok: false, error: r.error };
              }));
              return;
            }
            if (bad.length) failToast('Guide source failed: ' + bad[0].error);
            var progs = res.report.reduce(function (a, r) { return a + (r.programmes || 0); }, 0);
            setProgress({ active: false, phase: 'done', error: bad.length ? bad[0].error : '',
              at: Date.now(), programmes: progs, channels: Object.keys(res.map || {}).length, took: Date.now() - (progress.started || Date.now()),
              report: res.report.map(function (r) { return { host: r.provider ? 'provider guide' : hostOf(r.url), key: r.key || '', ok: r.ok, programmes: r.programmes || 0, channels: r.channels || 0, inFile: r.inFile || 0, error: r.error || '' }; }) });
          });
        }, function (e) { g.done(); mainGuideFailure(notice, (e && e.message) || 'failed', []); throw e; });
      }
    }).then(function (r) { letGo(); return r; }, function (e) { letGo(); throw e; });
  }

  // pl: whose guide (several playlists on): only that playlist's channels are looked for; w: its request (needW).
  function work(srcs, pub, g, sig, extra, pl, w0) {
    pl = pl || P();
    if (!pub && !(g && g.force)) {
      var skip = skipGet(), keep = srcs.filter(function (s) { return !skip[U.hash(s.url)]; });
      if (keep.length < srcs.length) Log.info('epg', (srcs.length - keep.length) + ' guide source' + (srcs.length - keep.length === 1 ? '' : 's') + ' left out on this TV (TiviBro closed while loading ' + (srcs.length - keep.length === 1 ? 'it' : 'them') + ')');
      if (!keep.length) return Promise.resolve({ failed: 'the guide source TiviBro closed on is left out; use Reload guide now to try it again', map: {}, icons: {}, channels: [], matches: {}, pubMatch: {}, report: [] });
      srcs = keep;
    }
    var mine = pl.id === P().id ? '' : pl.id;
    // Past programmes are only reachable on catch-up channels, so only those keep past days
    // (up to their catch-up length); the rest keep the last few hours.  On big playlists, where
    // most channels have no catch-up, this saves a large share of the TV's memory.
    var days = +pl.epgDays || 1;
    var w = pub ? { ids: {}, names: {} } : w0, ids = w.ids, names = w.names;                   // (loadXml worked it out)
    var now = Date.now();
    var run = Date.now().toString(36);
    var msg = { sources: srcs.map(function (s, i) {
      // Through the helper, guides arrive already unzipped (.gz, gzip-encoded, or gzipped without saying so).  The helper
      // reads these addresses itself and only over http, so they go through its relay on Connection: Direct too (always):
      // an https guide failed there ("Protocol https: not supported") and the guide kept saving (discussion #36).
      var id = Net.port ? 'g' + run + i : '';
      var label = s.provider ? 'provider guide' : s.prefix ? s.name + ' ' + s.cc : s.url;
      return { url: Net.wrap(s.url, id ? { unzip: id, always: true } : null), xfer: id ? Net.xfer(id) : '', label: label, provider: !!s.provider, key: U.hash(s.url), known: sizes()[U.hash(s.url)] || 0, host: s.provider ? label : s.prefix ? 'public guide, ' + label : hostOf(s.url), offset: s.offset || 0,
        pub: s.prefix ? { prefix: s.prefix, cc: s.cc, name: s.name } : null };
    }),
      ids: Object.keys(ids), past: ids, names: names, from: now - days * 86400e3, recent: now - 3 * 3600e3, to: now + 2 * 86400e3,
      // webOS 4 and 5 TVs (2018 to 2020) have the least memory: shorter programme descriptions there.
      descMax: (function () { var v = Caps.probe().webos; return v && v <= 5 ? 250 : 400; })(), budget: budget(g && g.safe) * (mine ? 0.5 : 1) };      // another playlist's guide: half, beside the first's
    if (pub) { msg.pub = true; msg.pk = pub.pk; msg.pubWant = pub.want; }
    var keysFn = typeof PubEpg !== 'undefined' ? PubEpg.keys : function () { return { keys: [], country: '' }; };
    var alikeFn = typeof PubEpg !== 'undefined' && PubEpg.alike ? PubEpg.alike : function () { return false; };
    var code = 'self.norm = ' + norm.toString() + ';\nself.unprefixed = ' + unprefixed.toString() + ';\nself.tagCountry = ' + tagCountry.toString() + ';\nvar norm = self.norm, unprefixed = self.unprefixed;\nself.regional = ' + regional.toString() + ';\nself.claimKey = ' + claimKey.toString() + ';\nself.alike = ' + alikeFn.toString() + ';\nself.pubKeys = ' + keysFn.toString() + ';\nself.progFlag = ' + progFlag.toString() + ';\nself.readFlag = ' + readFlag.toString() + ';\n(' + workerMain.toString() + ')();';
    var started = Date.now();
    function keyAt(p) { var x = msg.sources[(p.src || 1) - 1]; return x ? x.key : ''; }
    function onProg(p) { p.active = true; p.phase = 'download'; p.started = started; if (g) g.host(p.host, keyAt(p)); setProgress(p); }
    var k0 = msg.sources[0] ? msg.sources[0].known : 0;
    setProgress({ active: true, phase: 'download', src: 1, of: srcs.length, host: msg.sources[0] ? msg.sources[0].host : '', bytes: 0, total: k0 || 0, est: !!k0, programmes: 0, channels: 0, started: started });
    if (hMode) {
      // The helper reads it: relay addresses with /unz/<id>, so it unzips and counts as for the app.
      msg.sources.forEach(function (s) { var m = /\/unz\/([A-Za-z0-9_-]+)\//.exec(s.url); s.unz = m ? m[1] : ''; });
      msg.to = now + 3 * 86400e3;                                      // storage is cheap there: a day more ahead
      // A TV short of memory keeps a day and a half ahead: most of a giant guide is days nobody opens, and every
      // programme kept is read into the app (issue #115).
      if (typeof Player !== 'undefined' && Player.memSafe) msg.to = now + 36 * 3600e3;
      return hRun(pub ? 'pub' : 'main', sig, msg, function (j, phase) {
        var x = { src: j.src || 1, of: j.of || srcs.length, host: j.host || '', bytes: j.bytes || 0, total: j.total || 0, est: !!j.est, programmes: j.programmes || 0, channels: j.channels || 0 };
        if (phase === 'save') { if (g) g.host(x.host, keyAt(x)); return setProgress(Object.assign(x, { active: true, phase: 'save', started: started })); }
        onProg(x);
      }, extra, pub ? '' : mine).catch(function (e) { var m = (e && e.message) || 'the guide did not load'; return { failed: m, map: {}, icons: {}, channels: [], matches: {}, pubMatch: {}, report: [{ ok: false, error: m }] }; });
    }
    return new Promise(function (res) {
      var w, url;
      try {
        url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        w = new Worker(url);
      } catch (e) {
        // No workers available: run the same parser on the page.  Slower, but the guide still loads.
        var self_ = { postMessage: function (d) { if (d.progress) onProg(d.progress); else res(d); } };
        new Function('self', code)(self_);
        return self_.onmessage({ data: msg });
      }
      w.onmessage = function (ev) { if (ev.data && ev.data.progress) return onProg(ev.data.progress); w.terminate(); URL.revokeObjectURL(url); res(ev.data); };
      w.onerror = function (e) { w.terminate(); res({ map: {}, icons: {}, channels: [], matches: {}, report: [{ ok: false, error: e.message || 'worker failed' }] }); };
      w.postMessage(msg);
    });
  }

  var statusOf = {};             // the other playlists' guide status, by playlist id
  /* On a TV short of memory (tight(): about 1 GB, or Memory-safe playback on), the guide is not read
     again by itself while something plays: reading it holds the guide twice for a while, on top of the video, and
     a TV in issue #61 closed TiviBro just after such a reload started during zapping.  The guide it has stays on
     screen; it is read again once nothing plays (or when asked: Settings, a forced reload). */
  var heldBack = null, pubKeys = [];         // pubKeys: the public guide's entries in the cache (ingestPub)
  /* Movies or Shows open counts too: a big catalogue is in memory there (issue #228: a 1 GB TV with 100,000 shows closed
     while the public guide was read behind Movies). */
  function holdOff() {
    var V = typeof Views !== 'undefined' ? Views : null;
    return tight() && !!V && (!!V.playing || V.tab === 'movies' || V.tab === 'shows');
  }
  /* A TV that is really short of memory: about 1 GB (or Memory-safe playback turned on in Settings).  Not the
     "closed while playing lately" kind of memory-safe playback, which holds less video for a few days: on a 2 GB TV
     that came after updates and a power cut, and the guide then waited for nothing to play (it never did) and
     loading it paused after one cut-short load, until Reload guide now. */
  function tight() {
    if (typeof Player === 'undefined') return false;
    var m = typeof Store !== 'undefined' && Store.settings && Store.settings.memSafe;
    return m === 'off' ? false : m === 'on' || !!(Player.lowMemory && Player.lowMemory());
  }
  /* Read again once held() is false (holdOff by default: once nothing plays).  The big list's public guide passes
     bigHold, so it comes in as soon as the guide is on screen. */
  function holdBack(what, held) {
    if (heldBack) return;
    held = held || holdOff;
    Log.info('epg', 'Reading the ' + what + ' again ' + (held === holdOff ? 'once nothing plays' : 'once the channel shows it isn\'t 4K') + ' (this TV is short of memory)');
    heldBack = setInterval(function () {
      if (held() || loading) return;
      clearInterval(heldBack); heldBack = null;
      Log.info('epg', 'Nothing playing: reading the guide again now');
      init(Library);
    }, held === holdOff ? 15000 : 3000);
  }
  /* Whether a load nobody asked for waits until nothing plays (holdOff: a TV short of memory, playing).  With a
     guide on screen it always waited.  Read in the app itself (h false: Network set to Direct, or a helper that
     can't keep guides), it waits even with no guide to show: the whole file is then parsed in the app's own
     memory, on top of the video, and a 1 GB TV closed TiviBro at 59% of such a load while playing (issue #93). */
  function waitIdle(force, c, sig, h) {
    if (force || !holdOff()) return false;
    return !!(c && c.sig === sig) || !h;
  }
  /* The network helper isn't running (stuck or not started) on a TV short of memory with a big list: a guide nobody
     asked for isn't read in the app instead.  The whole file would be parsed in the app's own memory, and a 1 GB TV
     with 57,600 channels closed TiviBro a minute after starting, every time the helper was stuck (issue #197).  The
     guide it has stays; it is read once the helper is back (Net.onRestart), or when asked (Settings, a reload). */
  var BIG_DIRECT = 20000, helperWait = false, BOOT = Date.now(), EARLY_MS = 120000;
  function bigOnShort() {
    var safe = tight() || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 1);
    return safe && (Library.count ? Library.count() : 0) > BIG_DIRECT;
  }
  /* Also on every TV in its first two minutes: the helper may still be starting.  Right after an update a C2's
     helper answered 12 s late; the provider's guide, read without it meanwhile, never loaded, and nothing read it
     again once the helper was there, so it had to be reloaded by hand after every update. */
  function helperGone() {
    if (Net.port || (Store.settings && Store.settings.guideInApp)) return false;
    return bigOnShort() || Date.now() - BOOT < EARLY_MS;
  }
  /* Waits for the helper before reading the guide: once it's back (Net.onRestart) the guide is read, or held while
     something plays on a TV short of memory.  Early in a session on any other TV, two minutes at most. */
  function waitHelper() {
    if (helperWait) return;
    helperWait = true;
    var big = bigOnShort();
    Log.info('epg', big ? 'The network helper isn\'t running: the guide is read once it is back (a TV short of memory)' : 'The network helper isn\'t running yet: the guide is read once it starts');
    // Not a big list on a TV short of memory: if the helper still isn't there two minutes in, read it in the app.
    if (!big) setTimeout(function () {
      if (!helperWait || Net.port) return;
      helperWait = false;
      Log.info('epg', 'The network helper didn\'t start: reading the guide without it');
      init(Library);
    }, Math.max(1000, EARLY_MS - (Date.now() - BOOT)));
    Net.onRestart(function () {
      if (!helperWait) return;
      helperWait = false; hOk = null;
      /* Something playing on a TV short of memory: read once nothing plays.  A 1 GB webOS 4 TV closed TiviBro about
         40 s after the helper came back while a channel played, every time (issue #286). */
      if (holdOff()) { holdBack('guide'); return; }
      Log.info('epg', 'The network helper is back: reading the guide now');
      init(Library);
    });
  }
  /* The guide read in the app (Network set to Direct): its saved copy, or else the one the helper stored while
     the network was on Automatic (reading that back is light), so switching to Direct doesn't leave the guide
     empty and read the whole file again at the next start (issue #93). */
  function appCopy(ckey, sig, pid) {
    return Store.idbGet(ckey).then(function (c) {
      if (c || !Net.port) return c;
      return hCached('main', sig, pid);
    });
  }
  /* Starts the guide for a channel list: clears what was kept, then loads the guide sources and the public guide for
     the playlists that are on. */
  function init(lib, force) {
    matchGen++; passReset();                                  // an older matching pass stops here
    cache.clear(); queue.length = 0; matched = {}; icons = {}; chList = []; status = { at: 0, sources: [] }; idPl = {}; alias = {}; statusOf = {};
    pubMatched = {}; pubList = []; pubStatus = null; pubGen++;
    var srcs = sources(), pub = pubOn(), gen = pubGen;
    // The other playlists that are on, with guide files of their own (several playlists on).
    var more = (Store.loaded ? Store.loaded() : []).slice(1).filter(function (p) { return sources(p).length > 0; });
    xmlMode = srcs.length > 0 || pub || more.length > 0; xmlReady = false;
    if (!xmlMode) { status.at = Date.now(); emit(null); return Promise.resolve(); }
    var first, notice = { gen: gen, fallback: pub, provider: srcs.length > 0 && srcs.every(function (s) { return !!s.provider; }) };
    if (srcs.length) first = loadXml(force, notice).catch(function () {});
    else { xmlReady = true; status.at = Date.now(); emit(null); first = Promise.resolve(); }
    // One after the other: two big guides at once could run a TV out of memory.
    more.forEach(function (p) {
      first = first.then(function () {
        if (gen !== pubGen) return;
        var note = { gen: gen, fallback: false, provider: sources(p).every(function (s) { return !!s.provider; }) };
        return loadXml(force, note, p).catch(function (e) { Log.warn('epg', 'The guide of ' + (p.name || 'another playlist') + ' did not load: ' + (e && e.message || e)); });
      });
    });
    loading = first.then(function () { return pub && gen === pubGen ? loadPub(gen).catch(function (e) { Log.warn('epg', 'Public guide failed: ' + (e && e.message || e)); }) : null; })
      .then(function () { if (gen === pubGen) finishGuideNotice(notice); loading = null; emit(null); });        // done: pages that say "loading now" redraw
    return loading;
  }

  /* ---------- public guide fill-in (pubepg.js) ---------- */
  // Several playlists on: each playlist's own Public guide fill-in switch decides for its channels;
  // the one pass uses the first playlist's countries and days.
  function pubOn() {
    if (typeof PubEpg === 'undefined' || !(Library.data && Library.data.channels.length)) return false;
    return (Store.loaded ? Store.loaded() : [P()]).some(function (p) { return PubEpg.conf(p).on; });
  }
  // The guide id you picked for a channel by hand (not a public guide one), else ''.
  function handId(ch) { var m = Store.edits.epgMap && Store.edits.epgMap[ch.k]; return m && !PUB_ID.test(m) ? m : ''; }
  /* Channels nothing else has a guide for, among those someone sees (hiddenTest: a hidden one is never looked up).
     Per-channel provider guides can't be checked ahead, so a channel the provider gives a guide id to counts as
     covered there.  In slices (eachSliced); null when a newer guide load began meanwhile. */
  function missingSliced(gen) {
    var map = Store.edits.epgMap || {}, ev = typeof Events !== 'undefined', first = PubEpg.conf(P()).on, hidden = hiddenTest(), out = [];
    function wants(ch) {
      if (hidden(ch)) return false;
      // A guide channel you picked: left alone while it has something from now on.
      if (map[ch.k] && !PUB_ID.test(map[ch.k]) && live(map[ch.k])) return false;
      if (Library.noGuide(ch)) return false;                    // no guide wanted
      if (ch.p && !PubEpg.conf(PL(ch)).on) return false;        // its playlist has public fill-in off
      if (!ch.p && !first) return false;
      var id = handId(ch) || own(ch, matched[ch.k] || given(ch));
      if (id && live(id)) return false;
      // Per-channel provider guides can't be checked ahead, except for app channels (Pluto TV), whose
      // own guide is the better one anyway.
      if (ch.epg && shortAllowed(ch) && !(PubEpg.appId && PubEpg.appId(ch.epg))) return false;
      if (ev && Events.of(ch)) return false;
      return true;
    }
    return eachSliced(Library.data.channels, function (ch) { if (wants(ch)) out.push(ch); }, gen).then(function (done) { return done ? out : null; });
  }
  /* Sports channels that have a guide of their own (missing() has the ones without), for the sports guides:
     on with the helper, its playlist's Sports guides switch on, not pointed at a guide by hand, not an
     event channel, not hidden from everyone.  At most 2,000 (a big sports playlist: your groups first, as pubPick).
     In slices; null when a newer guide load began meanwhile. */
  function sportsSliced(miss, gen) {
    if (gen !== matchGen) return Promise.resolve(null);
    if (!Net.active || !PubEpg.isSports) return Promise.resolve([]);
    var map = Store.edits.epgMap || {}, ev = typeof Events !== 'undefined', inMiss = {}, out = [], gs = {}, hidden = hiddenTest();
    miss.forEach(function (ch) { inMiss[ch.k] = 1; });
    return eachSliced(Library.data.channels, function (ch) {
      if (inMiss[ch.k] || hidden(ch) || (map[ch.k] && !PUB_ID.test(map[ch.k])) || Library.noGuide(ch)) return;
      if (!PubEpg.sportsOn(ch.p ? PL(ch) : P()) || (ev && Events.of(ch))) return;
      if (!(ch.g in gs)) gs[ch.g] = PubEpg.isSports('', Library.groupName(ch.g));       // once per group (big playlists)
      if (gs[ch.g] || PubEpg.isSports(ch.n, '')) out.push(ch);
    }, gen).then(function (done) { return !done ? null : out.length > 2000 ? pubPick(out).slice(0, 2000) : out; });
  }
  function ingestPub(c) {
    var t = Date.now();
    findMemo = {}; pubKeys = []; for (var k in c.map) { cache.set(k, { at: t + 1e12, list: untangle(c.map[k]) }); pubKeys.push(k); }
    for (var i in c.icons) if (!icons[i]) icons[i] = c.icons[i];
    pubMatched = c.pubMatch || {};
    pubList = c.channels || [];
    pubStatus = { at: c.at || 0, countries: c.countries || [], filled: Object.keys(pubMatched).length, asked: c.asked || 0, sources: c.report || [], took: c.took || 0 };
    pubYield(pubStatus.asked, pubStatus.filled);
  }
  /* How much the last public guide pass found for this playlist ({ asked, filled }), kept across starts: pubPick
     reads it before this start's stored copy is in.  With asked and filled given, keeps them. */
  function pubYield(asked, filled) {
    var all = {}, id = (P() || {}).id || 'p';
    try { all = JSON.parse(localStorage.getItem('tivibro.pubYield') || '{}') || {}; } catch (e) {}
    if (asked == null) return all[id] || null;
    all[id] = { asked: asked, filled: filled };
    try { localStorage.setItem('tivibro.pubYield', JSON.stringify(all)); } catch (e) {}
    return all[id];
  }
  // When to look again after every public guide file failed, per playlist (the helper keeps the guide).
  function pubRetry(id, at) {
    var m = {}; try { m = JSON.parse(localStorage.getItem('tivibro.pubRetry') || '{}') || {}; } catch (e) {}
    if (id === undefined) return m;
    if (at) m[id] = at; else delete m[id];
    try { localStorage.setItem('tivibro.pubRetry', JSON.stringify(m)); } catch (e) {}
    return m;
  }
  /* At most this many channels are looked for in the public guides.  Building the list of names to look
     for costs the app memory per channel, and on a 187,000-channel playlist it came on top of a reload
     and the TV closed TiviBro (issue #24).  Your own groups and Favorites, recent channels and shown
     groups come first. */
  var PUB_MAX = 30000, PUB_LOW = 5000;
  /* A pass over thousands of channels that found next to none (issues #473, #474: 166 of 30,000 on a 57,682-channel
     list, and the TV closed TiviBro right after the pass began, three times in an hour) looks for PUB_LOW next time:
     the channels it found first, then your own, so what it fills stays filled. */
  function pubCap() {
    var y = pubYield();
    return y && y.asked >= 10000 && y.filled < y.asked * 0.02 ? PUB_LOW : PUB_MAX;
  }
  function pubPick(miss) {
    var cap = pubCap();
    if (miss.length <= cap) return miss;
    var mine = {}, e = Store.edits, rank = function (c) { return pubMatched[c.k] ? 0 : mine[c.k] || (e.hiddenGroups && e.hiddenGroups[c.g] ? 3 : 2); };
    (e.recent || []).forEach(function (k) { mine[k] = 1; });
    if (Library.customGroups) Library.customGroups().forEach(function (g) { g.items.forEach(function (k) { mine[k] = 1; }); });
    var out = miss.map(function (c, i) { return { c: c, r: rank(c), i: i }; }).sort(function (a, b) { return a.r - b.r || a.i - b.i; }).slice(0, cap).map(function (x) { return x.c; });
    Log.info('epg', 'Public guide: ' + miss.length + ' channels have no guide; looking for the first ' + cap + (cap < PUB_MAX ? ' (the last pass found few)' : '') + ' (your groups, recent channels and shown groups first)');
    return out;
  }
  // Over 20,000 channels: a list big enough that the public guide is handled as on a TV short of memory.
  function bigList() { return (Library.count ? Library.count() : 0) > BIG_DIRECT; }
  /* Whether the public guide waits before anything of it is touched: 'helper' (the helper is away), 'playing', or ''.
     A big list on a TV short of memory gets nothing of it while something plays, not even its stored copy, and
     none of it in the app's own memory with the helper away.  Getting it ready (the channels with no guide, the
     stored copy read back) closed a 2 GB TV with 57,800 channels a second after it began, under a 4K channel,
     three times in a row (issues #210 to #212); a 1 GB TV with the helper stuck read epg.pw's US file in the app
     and closed at 99% (issue #209).  Look again now (force) still reads it. */
  function pubWait(force) {
    if (force) return '';
    /* The public fill-in is extra: on a TV short of memory it is never read in the app's own memory, whatever the
       list's size.  A 1 GB webOS 5 TV with 15,000 channels and the helper stuck read epg.pw's US file (149 MB) in
       the app and closed (issue #227). */
    var short = (typeof Player !== 'undefined' && !!Player.memSafe) || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 1);
    if (short && !Net.port && !(Store.settings && Store.settings.guideInApp)) return 'helper';
    if (!bigList()) return '';
    return helperGone() ? 'helper' : bigHold() ? 'playing' : '';
  }
  /* What the big list's public guide waits out: a 4K channel, or one that hasn't shown its picture yet (it may be
     4K).  The TV that closed was under a 4K channel (issues #210 to #212).  It used to wait while anything played,
     and with the last channel turned on at launch the guide stayed empty until loaded by hand (issue #217); then
     while fullscreen, which still left it empty until you went to the guide (alpha 241). */
  function bigHold() {
    if (!holdOff()) return false;
    var st = typeof Player !== 'undefined' && Player.stats, h = st ? parseInt(st.res, 10) || 0 : 0;
    // (A channel playing with no picture size, a radio station: nothing to wait for.)
    return h >= 2160 || (!h && !(st && st.state === 'playing'));
  }
  /* Loads the public guide for the channels the provider's guide leaves out: picks the country files those channels
     need, waits while the channel list reloads or something plays on a small TV, and matches them in.  gen: a newer
     call makes this one give up. */
  function loadPub(gen) {
    // Not while the channel list reloads: that is the TV's busiest moment (issue #24).
    var b = typeof Source !== 'undefined' && Source.busy ? Source.busy() : null;
    if (b) { Log.info('epg', 'Public guide: waiting for the channel list to finish reloading'); return b.then(function () { return gen === pubGen ? loadPub(gen) : null; }); }
    var big = bigList(), wait = pubWait(pubForce);
    if (wait === 'helper') { waitHelper(); runSet('pub', null); return Promise.resolve(); }
    if (wait === 'playing') { holdBack('public guide', bigHold); runSet('pub', null); return Promise.resolve(); }
    Log.state('pubguide', 'getting the public guide ready');
    var mg = matchGen;
    return missingSliced(mg).then(function (m) {
      if (!m) return null;                                             // a newer guide load began meanwhile
      var miss = pubPick(m);
      return sportsSliced(miss, mg).then(function (sport) { return sport ? pubFrom(gen, mg, big, miss, sport) : null; });
    });
  }
  /* The rest of loadPub, with the channels with no guide (miss) and the sports channels with one (sport) worked
     out: which files to read, whether the stored public guide still covers them, and the read itself. */
  function pubFrom(gen, mg, big, miss, sport) {
    var p = P(), map = Store.edits.epgMap || {};
    var ccs = PubEpg.countriesFor(p, miss, Library.data);
    var gz = !!Net.active || typeof DecompressionStream !== 'undefined';
    var apps = PubEpg.appFiles ? PubEpg.appFiles(miss.map(function (c) { var h = handId(c); return h ? { epg: h } : c; }), gz) : [];
    // Sports guides: the sports channels too, guide or not, from the sports files first (helper only: the
    // files are big, and only the helper reads them as they come in).
    /* The sports files only for a list with US networks or leagues in it (they're US guides): three of them, by
       name or group.  Other sports channels still match in them if the files are read anyway. */
    var us = sport.filter(function (ch) { return PubEpg.isUsSports(ch.n, Library.groupName(ch.g)); });
    var sfiles = sport.length >= 3 && us.length >= 3 ? PubEpg.sportsFiles() : [];
    if (sport.length >= 3 && !sfiles.length) Log.info('epg', 'Public guide: no US sports networks in this list, so the US sports guides are left out');
    if (!sfiles.length) sport = [];
    var cfiles = PubEpg.files(ccs, !!Net.active, gz);
    /* A TV short of memory reads at most 6 country files, the countries with the most channels with no guide
       first, and no sports files: 14 files at once closed a 1 GB TV again and again (issue #112). */
    /* A big list counts as short of memory here even with Memory-safe off: twelve files at once restarted a 2 GB TV
       with 57,800 channels twice (issue #210). */
    /* And on a TV with 2 GB or less: twelve files at once while a channel played closed a 2 GB A1 with 5,800 channels
       (issue #231).  The browser says 2 for 2 GB and less, 4 or 8 above. */
    var twoGB = navigator.deviceMemory > 0 && navigator.deviceMemory <= 2;
    /* A TV or box with 1 GB: three files at most.  Six still closed 1 GB TVs and a Fire TV Stick part way through
       (issues #564, #569: epgshare01's Italian file, 2 of 6, on a 1 GB webOS 6 TV with 25,000 channels). */
    var oneGB = navigator.deviceMemory > 0 && navigator.deviceMemory <= 1, most = oneGB ? 3 : 6;
    if (((typeof Player !== 'undefined' && Player.memSafe) || big || twoGB) && sfiles.length + cfiles.length > most) {
      sfiles = []; sport = [];
      if (cfiles.length > most) {
        Log.info('epg', 'Public guide: ' + cfiles.length + ' files is too many for this TV\'s memory; reading ' + most + ', for the countries with the most channels');
        cfiles = cfiles.map(function (f, i) { return { f: f, i: i }; }).sort(function (x, y) { return (ccs.indexOf(x.f.cc) - ccs.indexOf(y.f.cc)) || (x.i - y.i); }).slice(0, most).map(function (x) { return x.f; });
      }
    }
    /* The free apps' guides (Pluto TV, Samsung TV Plus, Plex, Roku: one per app and region) count too: a 1 GB Android
       box with 53,000 channels read 19 files, six countries and thirteen app guides, and closed five times in an hour
       (issue #289).  Short of memory: the two that fill the most channels. */
    var appsMost = oneGB ? 1 : 2;
    if (((typeof Player !== 'undefined' && Player.memSafe) || big || twoGB) && apps.length > appsMost) {
      Log.info('epg', 'Public guide: ' + apps.length + ' free-app guides is too many for this TV\'s memory; reading the ' + (appsMost === 1 ? 'one that fills' : appsMost + ' that fill') + ' the most channels');
      apps = apps.slice().sort(function (x, y) { return (y.n || 0) - (x.n || 0); }).slice(0, appsMost);
    }
    var files = sfiles.concat(cfiles, apps);
    miss = miss.concat(sport);
    var want = Object.keys(map).map(function (k) { return map[k]; }).filter(function (v) { return PUB_ID.test(v); });
    /* The stored public guide is still good when it read every file needed now (and they read fine).  The
       countries and app guides needed follow the channels with no guide, which change with every load of
       your own guide (one that failed, or loaded a moment later): with those in the signature the public
       guides (100 MB and a minute of the TV's time) were read again at almost every start. */
    // What you chose (the days kept, countries picked by hand, sports guides on or off) still makes it a new guide.
    // es4: read again once after the update that leaves out a guide whose times are hours off (epg.pw US, alpha 214).
    var ckey = 'epgpub:' + p.id, sig = U.hash(p.epgDays + '|' + PubEpg.conf(p).cc.join() + '|' + PubEpg.sportsOn(p) + '|es4');
    var labels = files.map(function (s) { return s.prefix ? s.name + ' ' + s.cc : s.url; });
    /* Every file needed now was tried last time.  One that failed counts as tried: it is tried again after the wait
       for failed files (below).  Counted as missing, it made a 1 GB TV read all six files again (four minutes) at
       every start, since epg.pw timed out each time (issue #228). */
    function covers(c) {
      var had = {}; (c.report || []).forEach(function (r) { had[r.url] = 1; });
      return labels.every(function (l) { return had[l]; });
    }
    return useHelper().then(function (h) {
      hMode = h;
      Log.state('pubguide', '');                                     // ready: the load itself says what it reads
      if (!h) return Store.idbGet(ckey);
      Store.idbSet(ckey, null);
      return hCached('pub', sig).then(function (c) { if (c) { var rt = pubRetry(); if (rt[p.id]) c.retry = rt[p.id]; } return c; });
    }).then(function (c) {
      if (gen !== pubGen) return;                                      // reloaded or switched off meanwhile
      if (c && c.sig === sig) { ingestPub(c); emit(null); }
      if (!files.length || !miss.length) {
        pubStatus = { at: Date.now(), countries: ccs, filled: 0, asked: miss.length, sources: [], none: !miss.length ? 'every channel has a guide' : 'no public guide for this playlist\'s countries' };
        emit(null);
        return;
      }
      // Free services: at most twice a day, however often your own guide reloads ("Reload guide now"
      // included; "Look again now" is the way to ask).  Sooner when the playlist gained channels with
      // no guide, a channel was pointed at a public guide channel, or a file failed (after an hour).
      var age = c ? Date.now() - c.at : Infinity, hours = +p.epgRefresh, every = hours === 0 ? Infinity : Math.max(12, hours > 0 ? hours : 12) * 3600e3;
      var need = want.some(function (w) { return !cache.has(w); });
      var failed = c && (c.report || []).some(function (r) { return !r.ok; });
      // A failed file: tried again after an hour, or six on a TV short of memory (the others are read again with it).
      var failWait = (typeof Player !== 'undefined' && Player.memSafe) || big ? 6 * 3600e3 : 3600e3;
      var stale = !c || c.sig !== sig || age > every || !covers(c) || miss.length > (c.asked || 0) + 20 || need || (failed && age > failWait) || (c.retry && Date.now() > c.retry);
      if (stale && c && c.sig === sig) Log.info('epg', 'Public guide: reading it again (' + (age > every ? 'due' : !covers(c) ? 'a guide file it hasn\'t read yet' : miss.length > (c.asked || 0) + 20 ? (miss.length - (c.asked || 0)) + ' more channels with no guide' : need ? 'a channel points at one of its channels' : failed ? 'a file failed last time' : 'asked to') + ')');
      var forced = pubForce;
      if (pubForce) { pubForce = false; stale = true; }
      if (!stale) { runSet('pub', null); return; }
      /* On a TV short of memory, a public guide nobody asked for waits until nothing plays, even the first time:
         a 1 GB TV closed TiviBro reading its first one while playing (issue #112). */
      if (!forced && holdOff()) { holdBack('public guide'); runSet('pub', null); return; }
      var pk = {}, days = +p.epgDays || 1, ctx = Tidy.make(Library.data);
      return eachSliced(miss, function (ch) {
        // A channel with a known country only matches in that country's guides ("Mega" in a Greek
        // group is not the US Mega TV).  Regions (Latino, Ex-Yu) match anywhere.
        var pd = ch.arch ? Math.min(days, +ch.arch || days) : 0, seen = {}, cc = PubEpg.code(PubEpg.countryOf(ctx, ch));
        if (!PubEpg.supported(cc)) cc = '';
        function add(k) { if (seen[k]) return; seen[k] = 1; (pk[k] || (pk[k] = [])).push([ch.k, pd, cc]); }
        PubEpg.keys(Library.name(ch)).keys.forEach(function (x) { add(x[0]); });
        PubEpg.keys(ch.n).keys.forEach(function (x) { add(x[0]); });
        if (given(ch)) add('id:' + ch.epg);
        var hid = handId(ch); if (hid) add('id:' + hid);
        var aid = PubEpg.appId ? PubEpg.appId(hid || ch.epg) : '';          // "US_5ca5…" is "5ca5…" in Pluto's own guide
        // With no country: the app's file may be for every country (Plex, Roku), and an app's id is exact anyway.
        if (aid && !seen['app:' + aid]) { seen['app:' + aid] = 1; (pk['id:' + aid] || (pk['id:' + aid] = [])).push([ch.k, pd, '']); }
      }, mg).then(function (done) {
        if (!done) return;                                             // a newer guide load began meanwhile
        var started = Date.now(), g = guard('pub', sig, forced); if (!g) return;
        return work(files, { pk: pk, want: want }, g, sig, { asked: miss.length, countries: ccs }).then(function (res) {
          g.done();
          rememberSizes(res.report);
          if (gen !== pubGen) {
            // Superseded (turned off, looked again): don't leave its download showing as still running.
            if (progress.active && /^public guide/.test(progress.host || '')) setProgress({ active: false, phase: 'done', at: Date.now(), programmes: 0, channels: 0 });
            return;
          }
          // Every file failed (offline, a site down): keep what the TV had rather than an empty result.
          if (c && c.sig === sig && res.report.length && res.report.every(function (r) { return !r.ok; })) {
            c.retry = Date.now() + 3600e3;                                  // try again in an hour
            if (hMode) pubRetry(p.id, c.retry); else Store.idbSet(ckey, c);
            Log.warn('epg', 'Public guide: every file failed (' + res.report[0].error + '), keeping the last one');
            return;
          }
          res.at = res.at || Date.now(); res.sig = sig; res.asked = miss.length; res.countries = ccs; res.took = Date.now() - started;
          res.report = res.report.map(function (r) { return { url: r.url, ok: r.ok, programmes: r.programmes || 0, filled: r.filled || 0, error: r.error || '', skipped: !!r.skipped }; });
          ingestPub(res);
          if (hMode) pubRetry(p.id, 0); else Store.idbSet(ckey, res);
          emit(null);
          var filled = Object.keys(res.pubMatch || {}).length;
          Log.info('epg', 'Public guide filled ' + filled + ' of ' + miss.length + ' channels with no guide (' + ccs.join(', ') + ', ' + Math.round(res.took / 1000) + ' s)');
          setProgress({ active: false, phase: res.report.every(function (r) { return !r.ok; }) ? 'error' : 'done', at: Date.now(), programmes: res.report.reduce(function (a, r) { return a + r.programmes; }, 0),
            channels: filled, took: res.took, report: res.report.map(function (r) { return { host: 'public guide, ' + r.url, ok: r.ok, programmes: r.programmes, channels: r.filled, error: r.error }; }) });
        });
      });
    });
  }

  /* Programmes whose title matches, for search and the watchlist.  q is text or a test function.
     Every match is gathered first (up to a safety cap) and then the useful ones kept: on now, the
     soonest to come, the latest replays.  Stopping at the first matches found would miss tonight's
     showing on a channel that happens to come late in the guide. */
  /* Programmes on between from and to on every guide channel the app holds: cb(guide key, programme).
     Lists are in start order, so each is entered by a binary search (Movies on now looks every few minutes). */
  function during(from, to, cb) {
    cache.forEach(function (v, k) {
      var l = v.list; if (!l || !l.length) return;
      var lo = 0, hi = l.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (l[mid].e <= from) lo = mid + 1; else hi = mid; }
      for (var i = lo; i < l.length && l[i].s < to; i++) if (l[i].e > from && l[i].e > l[i].s) cb(k, l[i]);
    });
  }
  /* Programmes whose title passes q (a function, or text to find): [{ key, p }], on now first, then coming, then
     gone.  from: leave out programmes that started more than a day before it (each list, in start order, entered
     by a binary search), for My teams, which looked through days of past programmes on every channel only to
     drop them.  A day back, so a long listing still on at from is kept. */
  /* Programmes whose title passes q (a function, or words), at most limit, on now first.  from: none ending more than a
     day before it; to: none starting after it (Sports looks only a day and a half ahead, not the guide's whole week). */
  function search(q, limit, from, to) {
    var test = typeof q === 'function' ? q : (function (s) { s = String(s).toLowerCase(); return function (t) { return t.toLowerCase().indexOf(s) >= 0; }; })(q);
    var out = [], CAP = 20000;
    cache.forEach(function (v, k) {
      var l = v.list;
      if (out.length >= CAP || !l) return;
      var lo = 0, hi = l.length;
      if (from) while (lo < hi) { var mid = (lo + hi) >> 1; if (l[mid].s < from - 864e5) lo = mid + 1; else hi = mid; }
      for (var i = lo; i < l.length; i++) { var p = l[i]; if (to && p.s > to) break; if (p.t && p.e > p.s && test(p.t)) out.push({ key: k, p: p }); }
    });
    var now = Date.now(), rank = function (x) { return x.p.s <= now && x.p.e > now ? 0 : x.p.s > now ? 1 : 2; };
    out.sort(function (a, b) { var d = rank(a) - rank(b); return d || (rank(a) === 2 ? b.p.s - a.p.s : a.p.s - b.p.s); });
    return out.slice(0, limit || 60);
  }

  /* Programmes whose description has one of the words (whole words): a promise of [{ key, p, d }].  Local
     stations often call a game "NFL Football" and name the teams only in the description.  Descriptions
     the app holds (the provider's per-channel guide, a guide read in the app) are looked at here; a guide
     the helper keeps is looked through by the helper (/guide/find), which sends back where they are. */
  var findMemo = {};
  /* Finds guide programmes whose description has all the words (for the watchlist's Look in descriptions and Search),
     at most max, kept for two minutes. */
  function findDesc(words, max) {
    words = (words || []).map(function (w) { return String(w).trim(); }).filter(function (w) { return w.length >= 2; });
    max = max || 500;
    if (!words.length) return Promise.resolve([]);
    var key = words.join('\n') + '|' + max, memo = findMemo[key];
    if (memo && Date.now() - memo.at < 120000) return memo.p;
    var rx = new RegExp('(^|[^a-z0-9\u00c0-\uffff])(' + words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); }).join('|') + ')(?![a-z0-9\u00c0-\uffff])', 'i');
    var out = [], have = new Map();
    function take(key, p, d) { if (!p || have.has(p) || out.length >= max) return; have.set(p, 1); out.push({ key: key, p: p, d: d }); }
    cache.forEach(function (v, k) {
      if (!v.list) return;
      for (var i = 0; i < v.list.length; i++) { var p = v.list[i]; if (p.d && rx.test(p.d)) take(k, p, p.d); }
    });
    // Each loaded playlist's stored guide, and the public one.
    var stores = [['main', ''], ['pub', '']].concat(Object.keys(statusOf).map(function (id) { return ['main', id]; }));
    var ask = !hMode ? Promise.resolve() : Promise.all(stores.map(function (st) {
      var kind = st[0];
      return fetch(hUrl('find', kind, st[1]) + '&max=' + max + '&q=' + encodeURIComponent(JSON.stringify(words)), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : []; }).then(function (arr) {
          (Array.isArray(arr) ? arr : []).forEach(function (x) {
            // Another playlist's stored guide: its id may be kept under its own key (alias).
            var key = st[1] ? (alias[st[1]] && alias[st[1]][x.id]) || (idPl[x.id] === st[1] ? x.id : '') : (idPl[x.id] ? '' : x.id);
            var c = key && cache.get(key); if (c && c.list && c.list[x.i]) take(key, c.list[x.i], x.d);
          });
        }, function () {});
    }));
    var pr = ask.then(function () { return out; });
    for (var mk in findMemo) if (Date.now() - findMemo[mk].at > 120000) delete findMemo[mk];
    findMemo[key] = { at: Date.now(), p: pr };
    return pr;
  }

  /* Manual assignment: point a channel at any guide channel from the loaded sources.  A guide channel the guide
     wasn't read for needs the guide read again, which takes a while: that waits until no other channel has been
     assigned for a moment, so going through many channels (Settings > Guide > Assign guide to channels without
     one) reads it once at the end, not once for each.  Returns true when the guide is read again for it. */
  var assignTimer = 0, assignPub = false, assignIds = [], ASSIGN_WAIT = 15000;
  function assign(ch, id) {
    var m = Store.edits.epgMap;
    if (id) m[ch.k] = id; else delete m[ch.k];
    Store.saveEdits();
    emit(null);
    if (!(id && !cache.has(id) && xmlMode)) return false;
    assignPub = assignPub || !PUB_ID.test(id);
    if (assignIds.indexOf(id) < 0) assignIds.push(id);
    clearTimeout(assignTimer);
    assignTimer = setTimeout(assignedLoad, ASSIGN_WAIT);
    return true;
  }
  /* Reads the guide again for the channels just assigned.  A guide load still running (often the one for the
     channel assigned before, #36) is let finish first, then only what it didn't bring is asked for: starting
     another load over it left the second channel without its guide until TiviBro started again. */
  function assignedLoad() {
    assignTimer = 0;
    if (loading) { loading.then(function () { if (!assignTimer) assignTimer = setTimeout(assignedLoad, 0); }); return; }
    var want = assignIds.filter(function (id) { return !cache.has(id); }), own = assignPub;
    assignIds = []; assignPub = false;
    if (!want.length) { emit(null); return; }
    U.toast(I18n.t('Loading guide for the channels you assigned'));
    init(Library, own);
  }

  /* Guide channels ranked by how well their name (or id) fits a channel's name, for picking one by hand without
     typing: the same name first, then one that starts or ends with it ("ESPN" and "ESPN HD"), then ones sharing
     words.  list is [[id, name]] (guideChannels); the best `limit`, as [{ id, name, score }]. */
  var STOP = /^(hd|fhd|uhd|4k|sd|hevc|raw|east|west|backup|tv|the|channel|us|usa|uk|ca|de|fr|es|it|nl|pl|pt|br|ar|in|au)$/;
  function words(s) {
    var t = String(s || '').toLowerCase();
    if (t.normalize) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return t.split(/[^a-z0-9]+/).filter(function (w) { return w && !STOP.test(w); });
  }
  function fit(a, aw, name) {
    var b = norm(name);
    if (!b || !a) return 0;
    if (a === b) return 100;
    // One name inside the other: at least 3 letters at the start ("FOX" in "FOX Sports 1"), or 4 and half the
    // longer one elsewhere, so "E!" is no match for every name with an e in it.
    var d = Math.abs(a.length - b.length), short = Math.min(a.length, b.length), long = Math.max(a.length, b.length);
    if (short >= 3 && (b.indexOf(a) === 0 || a.indexOf(b) === 0)) return Math.max(70, 90 - d * 2);
    if (short >= 4 && short * 2 >= long && (b.indexOf(a) >= 0 || a.indexOf(b) >= 0)) return Math.max(50, 70 - d * 2);
    var bw = words(name), shared = aw.filter(function (w) { return bw.indexOf(w) >= 0; }).length;
    return shared ? Math.round(45 * shared / Math.max(aw.length, bw.length)) : 0;
  }
  function rankGuide(name, list, limit) {
    var keys = [name, unprefixed(name)].filter(Boolean).map(function (n) { return { a: norm(n), w: words(n) }; }), out = [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i], best = 0, bare0 = String(x[0]).replace(/^\w+:[A-Z]{2}\//, '').replace(/\.[a-z]{2,3}$/i, '');
      for (var j = 0; j < keys.length; j++) best = Math.max(best, fit(keys[j].a, keys[j].w, x[1]), fit(keys[j].a, keys[j].w, bare0) - 5);
      if (best >= 20) out.push({ id: x[0], name: x[1], score: best });
    }
    out.sort(function (p, q) { return q.score - p.score || p.name.length - q.name.length; });
    return out.slice(0, limit || 40);
  }
  // What a guide channel has on now, from what the guide holds ('' when nothing is known).
  function nowOn(id) {
    var x = id && cache.get(id), l = x && x.list, t = Date.now();
    if (!l) return '';
    for (var i = 0; i < l.length; i++) if (l[i].s <= t && l[i].e > t) return l[i].t || '';
    return '';
  }

  return { _flag: { progFlag: progFlag, readFlag: readFlag }, shownChanged: shownChanged,
    untangle: untangle, pastOf: pastOf, pubPick: function (miss) { return pubPick(miss); }, init: init, request: request, nowNext: nowNext, upcoming: upcoming, search: search, during: during, findDesc: findDesc, keyOf: keyOf, epgId: epgId, assign: assign, rankGuide: rankGuide, nowOn: nowOn, norm: norm, desc: desc, snippets: snippets,
    get inHelper() { return hMode; },
    // A channel's guide id as its own playlist's guide names it (without an alias's playlist id).
    guideId: function (ch) { var id = epgId(ch); return id ? bare(id) : ''; },
    icon: function (id) { return icons[id] || ''; },
    guideChannels: function () { return pubList.length ? chList.concat(pubList) : chList; },
    // Where a channel's guide comes from when it's the public one: { name, site } or null.
    pubSource: function (ch) { var id = ch && epgId(ch); return id && PUB_ID.test(id) && typeof PubEpg !== 'undefined' ? PubEpg.sourceOf(id) : null; },
    get pubStatus() { return pubStatus; },
    get paused() { return paused; },
    pubAgain: function () { pubForce = true; return init(Library, false); },
    // Does this guide channel have any programmes (in the days loaded)?
    hasId: function (id) { var x = id && cache.get(id); return !!(x && x.list && x.list.length); },
    hasData: function (ch) { var id = epgId(ch); return !!(id && cache.has(id)) || !!(typeof Events !== 'undefined' && Events.of(ch)); },
    onUpdate: function (fn) { listeners.push(fn); },
    refresh: function (lib, force) { return init(lib || Library, force); },
    /* A playlist whose guide files are older than its own Guide refresh (Settings > Guide), for the app's 5-minute look:
       before, only the first playlist's counted, so a second playlist's guide (the first one an HDHomeRun with no
       guide file, issue #613) was read again only at the next start, and ran out in between. */
    stale: function (now) {
      now = now || Date.now();
      if (now - staleTried < 3600e3) return false;                    // a reload that failed is tried again an hour later, not every 5 minutes
      var due = (Store.loaded ? Store.loaded() : [P()]).some(function (p) {
        var h = +p.epgRefresh, at = guideAt[p.id];
        return h > 0 && at > 0 && sources(p).length > 0 && now - at > h * 3600e3;
      });
      if (due) staleTried = now;
      return due;
    },
    set _addedWait(ms) { ADDED_WAIT = ms; },
    get status() { return status; },
    // Another playlist's guide (several playlists on): when it loaded and how each file went.
    statusFor: function (id) { return statusOf[id] || null; },
    get loading() { return !!loading; },
    get progress() { return progress; },
    onProgress: function (fn) { progListeners.push(fn); },
    peek: peek,
    get xml() { return xmlMode; }
  };
})();
