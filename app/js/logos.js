/* Channel logos from open logo projects, for channels the provider and the guide have no logo for
   (or, if you like, for every channel, so they all match).  Settings > Appearance > Logo library.
   TiviBro hosts no logo images.  It downloads a small index (tivibro.app/logos/, built by
   scripts/logos/build-index.js) for the countries in your playlist, matches each channel by its guide
   id, its cleaned name and country, or a local station's call sign, and loads the logo from where its
   project keeps it:
     "Cleaned up"      worldwide-tv-logos, each channel's own logo made transparent and trimmed, its white version
                       for dark screens (the default; falls back to the set, then the original)
     "Cleaned up, in colour"  the same logos in their own colours (the project publishes both: name.png for
                       light screens, name.white.png for dark ones), for a light theme or a colourful guide
     "Matching set"    tv-logo/tv-logos, one style for dark screens (falls back to cleaned up, then the original)
     "Original logos"  iptv-org/database, each channel's own logo (falls back to cleaned up, then the set)
   The index is looked at once a day, and a country's list is fetched again when the index is newer (at most weekly otherwise). */
var Logos = (function () {
  'use strict';
  var BASE = 'https://tivibro.app/logos/', WEEK = 7 * 86400e3, DAY = 86400e3;     // the index (2 KB) daily, the country lists when it changes
  var index = null, lists = {}, memo = new Map(), ctx = null, localGroups = {}, order = [], loading = null, gen = 0, status = { state: 'off', countries: [], entries: 0, at: 0, error: '' };
  // Regions in a playlist that the index keeps under several countries.
  var ALSO = { LAT: ['MX', 'AR', 'CO', 'ES', 'CL', 'PE'], ARAB: ['AE', 'SA', 'EG', 'QA'], EXYU: ['RS', 'HR', 'BA', 'SI', 'MK'], NORDIC: ['SE', 'NO', 'DK', 'FI'], CARIB: ['JM', 'TT', 'DO', 'PR'] };

  function S() { return Store.settings; }
  function mode() { return S().logoLib || 'off'; }                 // off | fill | all
  var STYLES = ['clean', 'colour', 'set', 'original'];
  /* The logo style.  The default (cleaned up, white for dark screens) turns to the colour versions under a light
     theme (body.pal-light), where white logos would vanish. */
  function style() {
    var v = S().logoStyle;
    if (STYLES.indexOf(v) > 0) return v;
    return typeof document !== 'undefined' && document.body && document.body.classList.contains('pal-light') ? 'colour' : 'clean';
  }
  function base() { var b = S().logoBase || BASE; return /\/$/.test(b) ? b : b + '/'; }
  function cc(code) { code = String(code || '').toUpperCase(); return code === 'GB' ? 'UK' : code; }

  /* stamp: the index's date for a country's list, so a list kept from an older index (one without Worldwide TV Logos,
     before alpha 202) is fetched again the day the index changes, not up to a week later.  Without it, Cleaned up
     showed the Matching set's logos for every channel on a TV that had the library on before. */
  function cached(name, maxAge, stamp) {
    // Kept by the helper with the playlists (Store.bigGet/bigSet), not in the browser's small storage.
    return Store.bigGet('logos:' + name).catch(function () { return null; }).then(function (x) {
      if (x && x.base === base() && Date.now() - x.at < maxAge && (stamp == null || x.stamp === stamp)) return x.data;
      return U.getJSON(base() + name + '.json', 30000, 'logos ' + name).then(function (data) {
        Store.bigSet('logos:' + name, { at: Date.now(), base: base(), data: data, stamp: stamp });
        return data;
      }, function (e) { if (x && x.data) return x.data; throw e; });   // offline: last week's copy beats nothing
    });
  }

  // The countries a playlist needs: those its groups and names belong to, those in its guide ids
  // ("CNN.us"), the TV's own, and international channels.
  function wanted(data) {
    var by = {}, add = function (c, n) { c = cc(c); if (c) by[c] = (by[c] || 0) + n; };
    ctx = Tidy.make(data);
    localGroups = {}; ctx.locals().groups.forEach(function (g) { localGroups[g.id] = 1; });
    ctx.countries().forEach(function (x) { add(x.p, x.chans); (ALSO[x.p] || []).forEach(function (o) { add(o, x.chans / 2); }); });
    data.channels.forEach(function (c) { var m = /\.([a-z]{2})(?:@[^.]*)?$/i.exec(c.epg || ''); if (m) add(m[1], 1); });
    add(Tidy.ccOfLocale(navigator.language), 50);
    var list = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).slice(0, 12);
    if (list.indexOf('INT') < 0) list.push('INT');
    return list;
  }

  function prepare(code, raw) {
    var keys = new Map(), ids = new Map();
    (raw.e || []).forEach(function (e) { keys.set(e[0], e); if (e[1]) ids.set(e[1].toLowerCase(), e); });
    (raw.x || []).forEach(function (x) { var e = raw.e[x[1]]; if (e && !keys.has(x[0])) keys.set(x[0], e); });
    return { keys: keys, ids: ids };
  }

  // Loads the logo library for the countries the channel list needs, and matches channels without a logo.
  function load(data) {
    var my = ++gen;
    memo.clear(); lists = {}; order = [];
    if (mode() === 'off' || !data || !data.channels || !data.channels.length) { status = { state: 'off', countries: [], entries: 0, at: 0, error: '' }; return Promise.resolve(); }
    status = { state: 'loading', countries: [], entries: 0, at: 0, error: '' };
    var want = wanted(data);
    loading = cached('index', DAY).then(function (ix) {
      if (my !== gen) return;
      index = ix;
      var have = want.filter(function (c) { return ix.countries && ix.countries[c]; });
      return Promise.all(have.map(function (c) { return cached(c, WEEK, ix.at || '').then(function (raw) { return [c, raw]; }, function () { return null; }); })).then(function (got) {
        if (my !== gen) return;
        var n = 0;
        got.forEach(function (x) { if (!x) return; lists[x[0]] = prepare(x[0], x[1]); order.push(x[0]); n += lists[x[0]].keys.size; });
        memo.clear();
        status = { state: 'ready', countries: order.slice(), entries: n, at: Date.now(), error: '' };
        Log.info('logos', 'Logo library ready: ' + order.join(', ') + ' (' + n + ' names)');
        if (typeof Views !== 'undefined' && Views.logosChanged) Views.logosChanged();
      });
    }).catch(function (e) {
      if (my !== gen) return;
      status = { state: 'error', countries: [], entries: 0, at: 0, error: e.message || String(e) };
      Log.warn('logos', 'Logo library not available: ' + status.error);
    });
    return loading;
  }

  /* A key in a country's list at most one letter off (two for long names: 14 letters and up), the same first three
     letters: a provider's spelling a little off.  The list's keys by their first three letters, made once. */
  function near(code, key) {
    var l = lists[code]; if (!l) return null;
    if (!l.pre) { l.pre = new Map(); l.keys.forEach(function (e, k) { var b = k.slice(0, 3), a = l.pre.get(b); if (a) a.push(k); else l.pre.set(b, [k]); }); }
    var cand = l.pre.get(key.slice(0, 3)) || [], max = key.length >= 14 ? 2 : 1, best = null, bd = max + 1;
    for (var i = 0; i < cand.length; i++) {
      var k = cand[i]; if (Math.abs(k.length - key.length) > max) continue;
      var d = dist(k, key, max); if (d < bd) { bd = d; best = k; }
    }
    return best ? l.keys.get(best) : null;
  }
  // Edit distance between a and b, stopping once it's past max (then max + 1).
  function dist(a, b, max) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var low = i;
      for (j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); if (cur[j] < low) low = cur[j]; }
      if (low > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function inList(code, key) { var l = lists[code]; return l && key ? l.keys.get(key) : null; }
  // Look a channel up: guide id, then its name in its own country, then the playlist's countries,
  // then a local station's call sign or network.
  function find(c) {
    if (!order.length) return null;
    if (typeof Events !== 'undefined' && Events.of && Events.of(c)) return null;   // "NCAAB 001 | A @ B" is a game, not a channel
    var m = /^(.+?)\.([a-z]{2})(?:@[^.]*)?$/i.exec(c.epg || ''), e;
    if (m) { var l = lists[cc(m[2])]; e = l && l.ids.get((m[1] + '.' + m[2]).toLowerCase()); if (e) return e; }
    var clean = Tidy.cleanDefault(c.n), p = Tidy.prep(clean), key = Tidy.logoKey(clean), tries = null;
    if (key && key.length >= 2 && !/^\d+$/.test(key)) {
      var seen = {};
      tries = [cc(p.country), ctx ? ctx.groupCountry(c.g) : ''].concat(ALSO[ctx ? ctx.groupCountry(c.g) : ''] || [], order).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; });
      seen = {};
      for (var i = 0; i < tries.length; i++) {
        var code = tries[i]; if (!code || seen[code]) continue; seen[code] = 1;
        if ((e = inList(code, key))) return e;
      }
    }
    // Not found as written: without a country word at the end ("EURONEWS CANADA"), then a name a letter or two off
    // ("ONE AMERICAN NEWS NETWORK" for One America News Network), in its own countries only (the first three tried:
    // its name's, its group's and that region's), since it reads many names (discussion #248).
    if (key && key.length >= 6 && tries) {
      var bare = key.replace(/(canada|usa|us|uk|india|international|intl|europe|latam)$/, '');
      for (var j = 0; bare !== key && bare.length >= 5 && j < tries.length; j++) if (tries[j] && (e = inList(tries[j], bare))) return e;
      for (var f = 0; key.length >= 8 && f < Math.min(3, tries.length); f++) if (tries[f] && (e = near(tries[f], key))) return e;
    }
    // Local stations, only in the provider's local groups: "Global Desk" elsewhere is not the Global network.
    var loc = localGroups[c.g] ? Tidy.parseLocal(c.n) : null;
    if (loc) {
      var call = loc.call ? loc.call.toLowerCase().replace(/[-\s]?(tv|dt|ld|cd|lp)$/, '') : '';
      if (call && ((e = inList('US', call)) || (e = inList('CA', call)))) return e;
      var net = Tidy.prep(loc.net).c;
      if ((e = inList('US', net)) || (e = inList('CA', net))) return e;
    }
    return null;
  }
  function match(c) {
    if (!c || !order.length) return null;
    if (memo.has(c.k)) return memo.get(c.k);
    var e = find(c) || null;
    memo.set(c.k, e);
    return e;
  }
  // The logo for an index entry in a style, the other sources standing in when its own has none.
  function urlOf(e, st) {
    if (!e) return '';
    var set = e[3] && index ? index.tvlogos + e[3] : '', orig = e[2] || '', clean = e[4] && index && index.wtl ? index.wtl + e[4] : '';
    st = st || style();
    // The colour version is the white one's name without ".white" (the index keeps the white one where there is one).
    if (st === 'colour') return clean.replace(/\.white\.png$/, '.png') || orig || set;
    return st === 'set' ? set || clean || orig : st === 'original' ? orig || clean || set : clean || set || orig;
  }
  function url(c) { return mode() === 'off' ? '' : urlOf(match(c)); }
  /* Every logo the library has for a channel, the chosen style's first, then the other projects': where one doesn't
     load (an original logo's link that is gone, discussion #248), the rows try the next (Views.logoOf). */
  function urls(c) {
    var e = mode() === 'off' ? null : match(c), out = [];
    if (e) [style()].concat(STYLES).forEach(function (st) { var u = urlOf(e, st); if (u && out.indexOf(u) < 0) out.push(u); });
    return out;
  }

  /* A few of these channels the library knows, for the preview of each style in Settings: the ones whose logo
     differs most between the styles first (and has one in every style), so the difference shows. */
  function samples(channels, n) {
    var scored = [];
    for (var i = 0; i < channels.length && scored.length < 400; i++) {
      var e = match(channels[i]); if (!e) continue;
      var urls = STYLES.map(function (st) { return urlOf(e, st); }), seen = {};
      urls.forEach(function (u) { if (u) seen[u] = 1; });
      scored.push({ c: channels[i], d: Object.keys(seen).length + (e[2] && e[3] && e[4] ? 1 : 0), i: i });
    }
    scored.sort(function (x, y) { return y.d - x.d || x.i - y.i; });
    return scored.slice(0, n).map(function (x) { return x.c; });
  }
  // How many of these channels the library has a logo for, and how many of those had none before.
  function coverage(channels, own) {
    var n = 0, filled = 0;
    channels.forEach(function (c) { if (match(c)) { n++; if (!own(c)) filled++; } });
    return { found: n, filled: filled, total: channels.length };
  }

  return { load: load, url: url, urls: urls, match: match, urlOf: urlOf, coverage: coverage, mode: mode, style: style, samples: samples, STYLES: STYLES,
    get status() { return status; }, get loading() { return loading; }, get ready() { return status.state === 'ready'; }, BASE: BASE };
})();
