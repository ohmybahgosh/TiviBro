/* Public guide fill-in: free XMLTV guides by country, for the channels that still have no guide
   after your own guide sources and the provider's.  Settings > Guide > Public guide fill-in.
   Two open projects, tried in this order:
     epg.pw          20 countries, lighter files, updated daily
     iptv-epg.org    70 countries, bigger and more complete, updated hourly (needs the helper)
   TiviBro hosts nothing and sends no logins: the TV downloads the files straight from them.  Only
   channels with no guide are looked up, matched by guide id, a local station's call sign, or name.
   Your guide sources and the provider's guide always come first; this only fills the gaps.
   keys() runs on the page and, as source, in the guide worker (epg.js). */
var PubEpg = (function () {
  'use strict';
  var PW = 'AU BR CA CN DE FR GB HK ID IN JP MY NZ PH RU SG TW US VN ZA'.split(' ');
  var IE = ('AL AR AM AU AT BY BE BO BA BR BG CA CL CO CR HR CW CZ DK DO SV FI FR GE DE GH GR GT HN HK HU IS IN ID IL IT JP LV LU MY MT MX ME ' +
    'NL NZ NI NG NO PA PY PE PL PT RO RU RS SG ZA ES SE CH TW TH TR UG GB US UY VE ZW').split(' ');
  // epgshare01's files per country (its index, 2026-11-07): mostly "<code>1", a few in several parts.
  var ES = {};
  ('AE AL AR AT AU BA BB BG CH CL CO CR CY CZ DE DK DO EC EG ES FI FR GR HK HR HU ID IE IL IT JM KE KR KZ LT LU LV MN MT MX MY NG NL NO NZ PA PE PK PL PT RS SE SG SK SV TH UA UY VN ZA').split(' ').forEach(function (c) { ES[c] = [c + '1']; });
  ES.GB = ['UK1']; ES.CA = ['CA2']; ES.BE = ['BE2']; ES.BR = ['BR1', 'BR2']; ES.IN = ['IN1', 'IN2', 'IN4']; ES.JP = ['JP1', 'JP2']; ES.PH = ['PH1', 'PH2']; ES.RO = ['RO1', 'RO2']; ES.SA = ['SA1', 'SA2']; ES.TR = ['TR1', 'TR3'];
  var SOURCES = [
    { id: 'epgpw', name: 'epg.pw', site: 'https://epg.pw', cc: PW, base: 'https://epg.pw/xmltv/', file: function (c, gz) { return 'epg_' + c + (gz ? '.xml.gz' : '.xml'); } },
    // No CORS headers: only reachable through the helper (or the dev relay).
    { id: 'iptvepg', name: 'iptv-epg.org', site: 'https://iptv-epg.org', cc: IE, helper: true, base: 'https://iptv-epg.org/files/', file: function (c) { return 'epg-' + c.toLowerCase() + '.xml.gz'; } },
    /* epgshare01, third: measured on a real playlist (2026-11-07) it filled 67 more channels the two above
       left without a guide (Greece 27, India 15, Portugal 14, Jamaica 7, Italy 4).  Some countries come in
       several files.  The US is left to the sports guides (its general file is one of them).  Helper only. */
    { id: 'epgshare01', name: 'epgshare01', site: 'https://epgshare01.online', cc: Object.keys(ES), helper: true, base: 'https://epgshare01.online/epgshare01/', files: function (c) { return ES[c].map(function (f) { return 'epg_ripper_' + f + '.xml.gz'; }); } }
  ];
  /* Free streaming-app channels (Pluto TV) carry the app's own channel id in their guide id
     ("US_5ca525b650be2571e3943c63"), and providers' guides for them are often empty.  i.mjh.nz publishes
     the apps' own guides under those ids, so these match exactly, by id, without guessing by name.
     Only downloaded when a playlist has such channels with no guide. */
  var BY_ID = [
    { id: 'mjhpluto', name: 'i.mjh.nz Pluto TV', site: 'https://i.mjh.nz', re: /^([A-Z]{2})_([0-9a-f]{24})$/i, base: 'https://i.mjh.nz/PlutoTV/',
      regions: { US: 'us', CA: 'ca', GB: 'gb', UK: 'gb', DE: 'de', FR: 'fr', ES: 'es', IT: 'it', BR: 'br', MX: 'mx', AR: 'ar', CL: 'cl', DK: 'dk', SE: 'se', NO: 'no' } },
    /* The same for Samsung TV Plus, Plex and The Roku Channel: their channels keep the app's own id as their guide
       id (same: the id is the guide's as it is), so a playlist built from those apps matches exactly.  Samsung's
       start with the country ("USBA370000104"); Plex's (two 24-character hex parts) and Roku's (32 hex) don't say
       one, so those use the one file for every country. */
    { id: 'mjhsamsung', name: 'i.mjh.nz Samsung TV Plus', site: 'https://i.mjh.nz', same: true, re: /^(?=([A-Z]{2}))(?=[A-Z0-9]*\d{4})([A-Z]{2}[A-Z0-9]{9,13})$/, base: 'https://i.mjh.nz/SamsungTVPlus/',
      regions: { US: 'us', CA: 'ca', GB: 'gb', DE: 'de', FR: 'fr', ES: 'es', IT: 'it', AT: 'at', CH: 'ch', IN: 'in', KR: 'kr' } },
    { id: 'mjhplex', name: 'i.mjh.nz Plex', site: 'https://i.mjh.nz', same: true, re: /^()([0-9a-f]{24}-[0-9a-f]{24})$/i, base: 'https://i.mjh.nz/Plex/', regions: { '': 'all' } },
    { id: 'mjhroku', name: 'i.mjh.nz Roku', site: 'https://i.mjh.nz', same: true, re: /^()([0-9a-f]{32})$/i, base: 'https://i.mjh.nz/Roku/', regions: { '': 'all' } }
  ];
  /* Sports guides (Settings > Guide > Sports guides): US sports networks and team channels, from two
     community projects.  Fetched by the helper only (big files, read as they come in, keeping only the
     channels matched), straight from them: TiviBro hosts nothing.  Unlike the rest of the fill-in they
     also stand in for a sports channel that has a guide, when theirs reaches further ahead (epg.js
     epgId): a provider's two days of Big Ten Network become six.
       EPGTalk US guide     Big Ten, SEC, ACC, ESPN, FS1, NFL Network, regional sports networks: about 6 days
       epgshare01 US2       the same networks again (and the Overflow channels): about 3 days
       EPGTalk Sports       one channel per team (NFL, NBA, NHL, MLB, NCAA): the next game, about 7 days */
  var SPORTS = [
    { id: 'epgtalkus', name: 'EPGTalk', site: 'https://epgtalk.com', helper: true, url: 'https://raw.githubusercontent.com/acidjesuz/EPGTalk/master/US_guide.xml.gz', file: 'US_guide.xml.gz' },
    { id: 'epgshare', name: 'epgshare01', site: 'https://epgshare01.online', helper: true, url: 'https://epgshare01.online/epgshare01/epg_ripper_US2.xml.gz', file: 'epg_ripper_US2.xml.gz' },
    { id: 'epgtalkteams', name: 'EPGTalk Sports', site: 'https://epgtalk.com', helper: true, fillOnly: true, url: 'https://raw.githubusercontent.com/acidjesuz/EPGTalk/master/Sports_guide.xml.gz', file: 'Sports_guide.xml.gz' }
  ];
  // A sports channel by its name or group: the networks, leagues and team channels ("NHL | Detroit Red Wings").
  var SPORTY = /\b(sports?|espn\w*|fs[12]|fox sports|big ?ten|btn|sec ?network|acc ?network|pac-?12|big 12|longhorn|cbs ?sports|nbc ?sports|golf|tennis|bein|tudn|nfl|nba|wnba|nhl|mlb|mls|ncaa[bfmw]?|nascar|ufc|wwe|redzone|marquee|altitude|nesn|msg|sny|yes network|bally|fanduel|monumental|root sports|spectrum sports|space city|tsn|sportsnet|dazn)\b/i;
  function isSports(name, group) { return SPORTY.test(name || '') || SPORTY.test(group || ''); }
  /* The networks and leagues the sports files actually carry (they're US guides), without the words any country's
     sports channels use ("Sport", "Golf", "Tennis"): a Polish list's Canal+ Sport made a 1 GB webOS 4 TV read all
     three big US files, and it closed while they loaded (issues #288 and #305). */
  var US_SPORTY = /\b(espn\w*|fs[12]|fox sports|big ?ten|btn|sec ?network|acc ?network|pac-?12|big 12|longhorn|cbs ?sports|nbc ?sports|tudn|nfl|nba|wnba|nhl|mlb|mls|ncaa[bfmw]?|nascar|redzone|marquee|altitude|nesn|msg|sny|yes network|bally|fanduel|monumental|root sports|spectrum sports|space city)\b/i;
  function isUsSports(name, group) { return US_SPORTY.test(name || '') || US_SPORTY.test(group || ''); }
  function sportsOn(p) { var x = (p && p.pubEpg) || {}; return x.sports !== false; }
  function sportsFiles() {
    var test = typeof Store !== 'undefined' && Store.settings && Store.settings.pubEpgBase;
    return SPORTS.map(function (s) { return { url: test ? String(test).replace(/\/?$/, '/') + s.id + '/' + s.file : s.url, cc: 'US', src: s.id, name: s.name, prefix: s.id + ':US/', sports: true }; });
  }
  /* May another guide stand in for a channel's own (the provider's)?  Only when they tell the same story:
     over the hours both cover (from two hours ago to a day ahead), most of the provider's programmes have
     one in the other guide at the same time with a similar title.  A guide that reaches more days ahead
     but has another channel's schedule, or the right one hours off, is not taken for that.
     It may when the provider has nothing from now on, nothing in those hours, or only a filler title
     ("ESPN" all day long).  base and alt: [{ s, e, t }], in any order.  Self-contained: the guide worker
     gets it as source text, and the helper (service/guide.js) requires this file. */
  function alike(base, alt, now) {
    now = now || Date.now();
    var H = 3600e3, from = now - 2 * H, to = now + 24 * H, STOP = /\b(new|live|hd|uhd|fhd|4k|the|a|an|at|vs|v|of|and|in|on|with|en|vivo|el|la|los|las|de|del|y)\b/g;
    function words(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9À-￿]+/g, ' ').replace(STOP, ' ').split(/\s+/).filter(function (w) { return w; }); }
    function same(x, y) {
      var a = words(x), b = words(y);
      if (!a.length || !b.length) return false;
      var ja = a.join(''), jb = b.join('');
      if (ja === jb || (Math.min(ja.length, jb.length) >= 4 && (ja.indexOf(jb) >= 0 || jb.indexOf(ja) >= 0))) return true;
      var set = {}, hit = 0, i;
      for (i = 0; i < a.length; i++) set[a[i]] = 1;
      for (i = 0; i < b.length; i++) if (set[b[i]] === 1) { hit++; set[b[i]] = 2; }
      return hit / Math.min(a.length, b.length) >= 0.6;
    }
    function inHours(l, lo, hi) { return (l || []).filter(function (p) { return p && p.e > lo && p.s < hi && p.e - p.s >= 5 * 60000; }).sort(function (x, y) { return x.s - y.s; }); }
    var b = base || [], a = alt || [], bEnd = 0, aEnd = 0, aStart = Infinity, i;
    for (i = 0; i < b.length; i++) if (b[i] && b[i].e > bEnd) bEnd = b[i].e;
    for (i = 0; i < a.length; i++) if (a[i]) { if (a[i].e > aEnd) aEnd = a[i].e; if (a[i].s < aStart) aStart = a[i].s; }
    if (bEnd <= now) return true;                                       // the provider has nothing from now on
    if (aEnd <= now) return false;
    var lo = Math.max(from, aStart), hi = Math.min(to, bEnd, aEnd);
    var bp = inHours(b, lo, hi);
    if (!bp.length) return hi > lo;                                     // nothing of the provider's in those hours
    var titles = {}, nt = 0;
    bp.forEach(function (p) { var k = words(p.t).join(' '); if (!titles[k]) { titles[k] = 1; nt++; } });
    if (bp.length >= 3 && nt <= 1) return true;                         // one title all day: a filler
    var ap = inHours(a, lo - H, hi + H), hit = 0;
    bp.forEach(function (p) {
      for (var j = 0; j < ap.length; j++) {
        var q = ap[j];
        if (q.s >= p.e) break;
        var ov = Math.min(p.e, q.e) - Math.max(p.s, q.s);
        if (ov >= Math.min(15 * 60000, 0.5 * Math.min(p.e - p.s, q.e - q.s)) && same(p.t, q.t)) { hit++; return; }
      }
    });
    return bp.length < 3 ? hit === bp.length : hit / bp.length >= 0.6;
  }

  // A sports network guide's id (the team guide only fills channels with none: a provider's own "Next game" listings read better).
  function isSportsId(id) { var m = /^(\w+):/.exec(id || ''); return !!(m && SPORTS.some(function (s) { return s.id === m[1] && !s.fillOnly; })); }

  // The id the app's own guide uses for a channel's guide id, or ''.
  function appId(epg) {
    for (var i = 0; i < BY_ID.length; i++) { var m = BY_ID[i].re.exec(epg || ''); if (m && BY_ID[i].regions[m[1].toUpperCase()]) return BY_ID[i].same ? m[2] : m[2].toLowerCase(); }
    return '';
  }
  // Files for the channels with no guide that one of those apps covers: a region with three or more.
  function appFiles(missing, gz) {
    if (!gz) return [];
    var test = typeof Store !== 'undefined' && Store.settings && Store.settings.pubEpgBase, out = [];
    BY_ID.forEach(function (s) {
      var by = {};
      missing.forEach(function (c) { var m = s.re.exec(c.epg || ''); if (m && s.regions[m[1].toUpperCase()]) { var r = s.regions[m[1].toUpperCase()]; by[r] = (by[r] || 0) + 1; } });
      Object.keys(by).forEach(function (r) {
        if (by[r] < 3) return;
        var cc = r === 'all' ? '' : r === 'gb' ? 'GB' : r.toUpperCase();
        // n: how many channels it would fill (a TV short of memory reads only the ones with the most, epg.js loadPub).
        out.push({ url: (test ? String(test).replace(/\/?$/, '/') + s.id + '/' : s.base) + r + '.xml.gz', cc: cc, src: s.id, name: s.name, prefix: s.id + ':' + (cc || 'ALL') + '/', n: by[r] });
      });
    });
    return out;
  }

  // Regions in playlists that are really several countries.
  var ALSO = { LAT: ['MX', 'AR', 'CO'], EXYU: ['RS', 'HR', 'BA'], NORDIC: ['SE', 'NO', 'DK'], CARIB: ['DO'], ARAB: [], AFRICA: ['ZA', 'NG'] };
  var AUTO_MAX = 4, MANUAL_MAX = 8, MIN_MISSING = 3;
  // Central American, Caribbean and South American countries as providers put them after a name in those regions' groups.
  var END_CODES = { PAN: 'PA', GTM: 'GT', GUA: 'GT', HND: 'HN', HON: 'HN', SLV: 'SV', NIC: 'NI', CRI: 'CR', DOM: 'DO', RD: 'DO', VEN: 'VE', COL: 'CO', ECU: 'EC',
    PER: 'PE', BOL: 'BO', CHL: 'CL', ARG: 'AR', URY: 'UY', URU: 'UY', PRY: 'PY', PAR: 'PY', MEX: 'MX', JAM: 'JM' };
  var END_CC = new RegExp('\\s[([]?(' + Object.keys(END_CODES).join('|') + ')[)\\]]?\\s*$');      // in capitals only: "Canal Par" is no Paraguay

  function code(c) { c = String(c || '').toUpperCase(); return c === 'UK' ? 'GB' : c; }
  function supported(c) { c = code(c); return SOURCES.some(function (s) { return s.cc.indexOf(c) >= 0; }); }
  function all() {
    var by = {};
    SOURCES.forEach(function (s) { s.cc.forEach(function (c) { by[c] = 1; }); });
    return Object.keys(by).sort(function (a, b) { return name(a).localeCompare(name(b)); });
  }
  var NAMES = { AL: 'Albania', AR: 'Argentina', AM: 'Armenia', AU: 'Australia', AT: 'Austria', BY: 'Belarus', BE: 'Belgium', BO: 'Bolivia', BA: 'Bosnia and Herzegovina', BR: 'Brazil',
    BG: 'Bulgaria', CA: 'Canada', CL: 'Chile', CN: 'China', CO: 'Colombia', CR: 'Costa Rica', HR: 'Croatia', CW: 'Curaçao', CZ: 'Czechia', DK: 'Denmark', DO: 'Dominican Republic',
    SV: 'El Salvador', FI: 'Finland', FR: 'France', GE: 'Georgia', DE: 'Germany', GH: 'Ghana', GR: 'Greece', GT: 'Guatemala', HN: 'Honduras', HK: 'Hong Kong', HU: 'Hungary',
    IS: 'Iceland', IN: 'India', ID: 'Indonesia', IL: 'Israel', IT: 'Italy', JP: 'Japan', LV: 'Latvia', LU: 'Luxembourg', MY: 'Malaysia', MT: 'Malta', MX: 'Mexico', ME: 'Montenegro',
    NL: 'Netherlands', NZ: 'New Zealand', NI: 'Nicaragua', NG: 'Nigeria', NO: 'Norway', PA: 'Panama', PY: 'Paraguay', PE: 'Peru', PH: 'Philippines', PL: 'Poland', PT: 'Portugal',
    RO: 'Romania', RU: 'Russia', RS: 'Serbia', SG: 'Singapore', ZA: 'South Africa', ES: 'Spain', SE: 'Sweden', CH: 'Switzerland', TW: 'Taiwan', TH: 'Thailand', TR: 'Turkey',
    UG: 'Uganda', UA: 'Ukraine', AE: 'United Arab Emirates', BB: 'Barbados', CY: 'Cyprus', EC: 'Ecuador', EG: 'Egypt', JM: 'Jamaica', KE: 'Kenya', KR: 'South Korea', KZ: 'Kazakhstan', LT: 'Lithuania', MN: 'Mongolia', PK: 'Pakistan', SA: 'Saudi Arabia', SK: 'Slovakia', GB: 'United Kingdom', US: 'United States', UY: 'Uruguay', VE: 'Venezuela', VN: 'Vietnam', ZW: 'Zimbabwe' };
  function name(c) { c = code(c); return NAMES[c] || c; }

  // Per-playlist settings: { on, cc: [codes] }.  Missing means on, countries picked automatically.
  function conf(p) {
    var x = (p && p.pubEpg) || {};
    return { on: x.on !== false, cc: Array.isArray(x.cc) ? x.cc.map(code).filter(supported) : [] };
  }
  function set(p, patch) {
    var x = p.pubEpg || (p.pubEpg = {});
    Object.keys(patch).forEach(function (k) { x[k] = patch[k]; });
  }

  /* Matching keys for one channel name (and guide id), lower rank first:
     cs:WOTV (a local station's call sign, :2 for a subchannel), n:<name> (|w for a West feed).
     "US - A&E Network West" and "A&E (West) US" both give n:aande|w.  country is a "XX - " prefix. */
  function keys(name, id) {
    var out = [], whole = String(name || '').replace(/&amp;/g, '&'), raw = whole, up = raw.toUpperCase(), country = '';
    var full = up, pre = /^\s*([A-Z0-9+]{1,10})\s*(?:-|:|\||»)\s+/.exec(up);
    if (pre) { country = pre[1]; raw = raw.slice(pre[0].length); up = raw.toUpperCase(); }
    var west = /\b(WEST|PACIFIC)\b/.test(up) ? '|w' : '';
    var NET = '(?:ABC|CBS|NBC|FOX|CW|PBS|MNT|MY|MYTV|TELEMUNDO|UNIVISION|UNIMAS|ION|METV|IND|COZI|COMET|GRIT|BOUNCE|LAFF|ANTENNA)';
    var m = /\(([KW][A-Z]{2,3})(?:(?:-(?:DT|LD|TV|CD)|DT)(\d)?)?\b/.exec(up) ||
      new RegExp('\\b' + NET + '\\s+(?:EAST\\s+|WEST\\s+|\\d+\\s+)?([KW][A-Z]{2,3})(?:(?:-(?:DT|LD|TV|CD)|DT)(\\d)?)?\\b').exec(up) ||
      /(?:^|\s)([KW][A-Z]{2,3})(?:-(?:DT|LD|CD)|DT)(\d)?\b/.exec(up) ||
      /* A call sign as the last word of a name that starts with a network: "ABC | DETROIT | WXYZ" and
         "CW | DETROIT 50 WKBD" (the channel number before it).  The network as a "CW |" prefix is not a country here. */
      new RegExp('^\\s*' + NET + '\\b.*(?:[|:\\u2013-]\\s*|\\s)([KW][A-Z]{2,3})(?:(?:-(?:DT|LD|TV|CD)|DT)(\\d)?)?\\s*$').exec(full);
    if (m && !/^(WEST|WWE|KIDS|WILD|WOW|WIRE|WAVE|WORK|KISS|WISE)$/.test(m[1])) out.push(['cs:' + m[1] + (m[2] && m[2] !== '1' ? ':' + m[2] : ''), 1]);
    // Letters of other scripts stay in the name (issue #370), as in epg.js norm().
    var s = raw.toLowerCase().replace(/ß/g, 'ss');
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');        // accents off: "Canal Uno Bogotá" is "bogota" in the guide
    s = s.replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
    var t = s.replace(/\b(hd|fhd|uhd|4k|sd|hevc|h265|raw|east|eastern|west|pacific|backup|us|usa|uk|ca|network|channel|tv|the)\b/g, ' ').replace(/[^a-z0-9\u0370-\u03ff\u0400-\u052f\u0590-\u05ff\u0600-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, '');
    // "USA Network" is all stop words: keep it whole.
    if (t.length < 2) t = s.replace(/\b(hd|fhd|uhd|4k|sd|east|eastern|west|pacific)\b/g, ' ').replace(/[^a-z0-9\u0370-\u03ff\u0400-\u052f\u0590-\u05ff\u0600-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, '');
    // "CNN - HD": what looked like a prefix was the name.
    if (t.length < 2 && pre) { country = ''; t = whole.toLowerCase().replace(/\b(hd|fhd|uhd|4k|sd|east|eastern|west|pacific)\b/g, ' ').replace(/[^a-z0-9\u0370-\u03ff\u0400-\u052f\u0590-\u05ff\u0600-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, ''); }
    if (t.length >= 2) out.push(['n:' + t + west, 2]);
    return { keys: out, country: country };
  }

  /* The country of each channel, for picking which files to download: its group's country, a
     country prefix on its name, or its guide id's ending ("CNN.us"). */
  function countryOf(ctx, c) {
    var g = ctx.groupCountry(c.g);
    // A region's channels that say their country at the end: "CAR | BTV PAN" is Panama's, "CAR | HCH TV HND" Honduras's.
    if (ALSO[g]) { var e = END_CC.exec(c.n || ''); if (e) return END_CODES[e[1].toUpperCase()]; }
    if (g) return g;
    var p = Tidy.ccNorm(Tidy.prefixOf(c.n));
    if (p) return p;
    var m = /\.([a-z]{2})(?:@[^.]*)?$/i.exec(c.epg || '');
    return m ? Tidy.ccNorm(m[1]) : '';
  }

  /* Which countries to download for these channels with no guide.  Your list when you made one;
     otherwise the countries most of them belong to (up to four), with the TV's own country for
     channels that have none (sports, events and the like). */
  function countriesFor(p, missing, data) {
    var cf = conf(p);
    if (cf.cc.length) return cf.cc.slice(0, MANUAL_MAX);
    var ctx = Tidy.make(data), by = {}, own = code(Tidy.ccOfLocale(navigator.language));
    function add(c, n) { c = code(c); if (supported(c)) by[c] = (by[c] || 0) + n; }
    missing.forEach(function (c) {
      var x = countryOf(ctx, c);
      if (!x) { if (own) add(own, 0.5); return; }
      if (ALSO[x]) ALSO[x].forEach(function (o) { add(o, 0.5); }); else add(x, 1);
    });
    return Object.keys(by).filter(function (c) { return by[c] >= MIN_MISSING; }).sort(function (a, b) { return by[b] - by[a]; }).slice(0, AUTO_MAX);
  }

  /* The files to try, lighter first: each country from each project that has it.  Without the
     helper, iptv-epg.org can't be reached (it sends no CORS headers), and a TV that can't unzip
     gets epg.pw's plain files. */
  function files(ccs, helper, gz) {
    // Tests point this at the mock provider (settings.pubEpgBase): <base><source id>/<file>.
    var test = typeof Store !== 'undefined' && Store.settings && Store.settings.pubEpgBase, out = [];
    function url(s, f) { return (test ? String(test).replace(/\/?$/, '/') + s.id + '/' : s.base) + f; }
    SOURCES.forEach(function (s) {
      if (s.helper && !helper) return;
      ccs.forEach(function (c) {
        if (s.cc.indexOf(c) < 0) return;
        (s.files ? s.files(c) : [s.file(c, gz !== false)]).forEach(function (f) { out.push({ url: url(s, f), cc: c, src: s.id, name: s.name, prefix: s.id + ':' + c + '/' }); });
      });
    });
    return out;
  }
  function sourceOf(id) { var m = /^(\w+):/.exec(id || ''); return m ? SOURCES.concat(BY_ID, SPORTS).filter(function (s) { return s.id === m[1]; })[0] || null : null; }

  return { SOURCES: SOURCES, BY_ID: BY_ID, SPORTS: SPORTS, isSports: isSports, isUsSports: isUsSports, sportsOn: sportsOn, sportsFiles: sportsFiles, isSportsId: isSportsId, alike: alike, appId: appId, appFiles: appFiles, conf: conf, set: set, keys: keys, countriesFor: countriesFor, countryOf: countryOf, files: files, supported: supported, all: all, name: name, code: code, sourceOf: sourceOf };
})();
if (typeof module !== 'undefined') module.exports = PubEpg;
