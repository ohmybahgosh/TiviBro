/* The channel library: provider data plus the user's edits.
   Provider data is never mutated; hiding, renaming and custom groups are overlays
   stored by stable key, so a playlist refresh keeps every edit.

   Several playlists at once: set(d) takes the first playlist's data, setOther(id, d) each other
   playlist that is on.  The others' channel keys and group ids get "<playlist id>:" in front and
   their channels and groups carry the id (c.p, g.p); the first playlist's stay exactly as they come,
   so its edits, PlayMemo, reminders and the rest never notice (Store explains how edits are kept per
   playlist).  `data` is all of them in one list, the first playlist first.  With only one playlist on,
   `data` is that playlist's data itself, as before.  groups(true) adds a heading row ({ head: true })
   before each playlist's groups when more than one is on.  Each playlist's channels use its own name
   rules ("hide channels with nothing on" included) and event settings (Events), and get numbers after
   the playlists before it (merged), so number keys always reach one channel. */
var Library = (function () {
  'use strict';

  var data = { groups: [], channels: [] };
  var byKey = new Map();
  var byGroup = {};               // groupId -> its channels in playlist order (so a group doesn't scan them all)
  function inGroup(g) { return byGroup[g] || []; }
  var groupCache = new Map();     // groupId -> channel array (built on demand)
  var groupNames = {};
  var ALL = 'all', RECENT = 'recent', FAV = 'c_fav', EVENTS = 'events', NEW = 'new', TEAMS = 'teams', MOVIES = 'moviesnow';

  function E() { return Store.edits; }
  function S() { return Store.settings; }

  /* Guide ids that point nowhere useful (issue: a provider's passes all say "0", one sports id given to 24
     different channels).  A placeholder id is dropped; an id shared by many channels with different names
     is kept only by the channel it names ("AandENetwork.us" stays on A&E, not on Cheddar News).  Those
     channels then get their guide by name, or the public guide. */
  var FAKE_ID = /^\s*(?:0+|-+|n\/?a|none|null|undefined|nil|false|no ?epg|epg)\s*$/i;
  function core(n) {
    var s = String(n || '').toLowerCase();
    for (var i = 0; i < 3; i++) s = s.replace(/^[^|]{1,12}\|\s*/, '');
    return s.replace(/&/g, 'and').replace(/\+/g, 'plus').replace(/\b(east|west|hd|fhd|uhd|4k|sd|us|usa|tv)\b/g, '').replace(/[^a-z]+/g, '');
  }
  /* Clears guide ids that are placeholders, or that one name shares across unrelated channels, so they don't take
     another channel's guide. */
  function fixIds(chans) {
    var by = {}, fixed = 0, i, c;
    for (i = 0; i < chans.length; i++) {
      c = chans[i];
      if (!c.epg) continue;
      if (FAKE_ID.test(c.epg)) { c.epg = ''; fixed++; continue; }
      (by[c.epg] || (by[c.epg] = [])).push(c);
    }
    Object.keys(by).forEach(function (id) {
      var l = by[id];
      if (l.length < 4) return;
      var cores = {}; l.forEach(function (x) { cores[core(x.n)] = 1; });
      if (Object.keys(cores).length < 3) return;                 // "ESPN+ 01" to "ESPN+ 20": one channel family, one guide
      var ic = id.split('.')[0].toLowerCase().replace(/[^a-z]+/g, '');
      l.forEach(function (x) {
        var cc = core(x.n);
        if (cc.length >= 3 && ic.length >= 3 && (ic.indexOf(cc) >= 0 || cc.indexOf(ic) >= 0)) return;
        x.epg = ''; fixed++;
      });
    });
    if (fixed && typeof Log !== 'undefined') Log.info('library', 'Ignored ' + fixed + ' guide ids that were placeholders or shared by unrelated channels');
  }

  /* ---------- several playlists ---------- */
  var main = null, others = [];          // the first playlist's data; [{ id, d }] for the others, in settings order
  function setOther(id, d) {
    var pre = id + ':', i;
    if (!d.prefixed) {
      for (i = 0; i < d.groups.length; i++) { d.groups[i].id = pre + d.groups[i].id; d.groups[i].p = id; }
      // pn: the provider's own number (or its place in the list), for its number here (see merged).
      for (i = 0; i < d.channels.length; i++) { var c = d.channels[i]; c.k = pre + c.k; c.g = pre + c.g; c.p = id; c.pn = +c.num || i + 1; }
      d.prefixed = id;
    }
    var pl = Store.byId(id);
    if (pl && d.exp && pl.exp !== d.exp) { pl.exp = d.exp; Store.saveSettings(); }
    if (pl && typeof DeadList !== 'undefined' && pl.deadSeed) DeadList.seed(pl, d);   // Compare playlists' channel check, once
    if (pl && typeof PlRules !== 'undefined') PlRules.apply(pl, d);      // its clean-up rules, every time it loads
    others = others.filter(function (x) { return x.id !== id; }).concat([{ id: id, d: d }]);
    var order = {}; Store.settings.playlists.forEach(function (p, n) { order[p.id] = n; });
    others.sort(function (a, b) { return (order[a.id] || 0) - (order[b.id] || 0); });
    if (main) set(main);
  }
  function dropOther(id) {
    var had = others.some(function (x) { return x.id === id; });
    others = others.filter(function (x) { return x.id !== id; });
    if (had && main) set(main);
    return had;
  }
  function clearOthers() { others = []; }
  /* How many streams at once a playlist's login allows, when its provider says so (Xtream Codes' max_connections in
     the account details): 0 when not known.  A login that allows one can't play two things at once, so TiviBro
     opens no second stream for it (seek previews, a second Multiview box) and says so when it's refused. */
  function maxConn(id) { var d = partOf(id || ''); return d && +d.maxConn || 0; }
  // One playlist's own data (its at, exp, maxConn, epgUrl, tz...): the first's for '' or its id.
  function partOf(id) {
    if (!id || (main && id === Store.settings.active)) return main;
    for (var i = 0; i < others.length; i++) if (others[i].id === id) return others[i].d;
    return null;
  }
  /* The first playlist's list with the other playlists that are on merged in: their groups after its own, channels
     kept apart by playlist. */
  function merged(d) {
    if (!others.length) return d;
    var out = {}, k;
    for (k in d) out[k] = d[k];
    out.groups = d.groups.slice(); out.channels = d.channels.slice();
    var added = {}, a = d.added || {};
    for (k in a) added[k] = a[k];
    others.forEach(function (x) {
      out.groups = out.groups.concat(x.d.groups); out.channels = out.channels.concat(x.d.channels);
      var b = x.d.added || {};
      for (var q in b) added[x.id + ':' + q] = b[q];
    });
    out.added = added;
    /* Channel numbers stay unique: the first playlist keeps its own, and each other playlist's start at
       the next thousand after the highest number before it (its channel 1 is 2001 after a first
       playlist that ends at 1523).  Number keys always reach one channel. */
    var top = d.channels.length, j;
    for (j = 0; j < d.channels.length; j++) if (+d.channels[j].num > top) top = +d.channels[j].num;
    others.forEach(function (x) {
      var base = Math.ceil((top + 1) / 1000) * 1000, hi = 0, ch = x.d.channels;
      for (var q = 0; q < ch.length; q++) { ch[q].num = base + ch[q].pn; if (ch[q].pn > hi) hi = ch[q].pn; }
      top = base + hi;
    });
    return out;
  }
  // The playlist a channel or group id belongs to ('' = the first one).
  function plOfKey(k) { return Store.ownerOf ? Store.ownerOf(k) : ''; }
  function multi() { return others.length > 0; }
  /* The first playlist's channels and groups as the lists show them (the content filter applied), for
     what works on one playlist (the set-up tour).  With one playlist on, `data` itself. */
  var firstMemo = null;
  // One playlist's channels and groups as the lists show them ('' or the first playlist's id: the first).
  function dataOf(id) {
    if (id === (Store.settings && Store.settings.active)) id = '';
    if (!others.length && !id) return data;
    if (firstMemo && firstMemo.of === data && firstMemo.id === id) return firstMemo.d;
    var d = {}, k;
    for (k in data) d[k] = data[k];
    d.groups = data.groups.filter(function (g) { return (g.p || '') === id; });
    d.channels = data.channels.filter(function (c) { return (c.p || '') === id; });
    if (id) { var part = partOf(id); if (part) ['epgUrl', 'at', 'exp', 'tz', 'maxConn', 'sig'].forEach(function (f) { d[f] = part[f]; }); }
    firstMemo = { of: data, id: id, d: d };
    return d;
  }

  // The edits that hold channel keys (carryEdits).
  var CHAN_MAPS = /^(hiddenChannels|ruleHid|ruleKeep|renames|logos|watch|blockedChannels|epgMap|noGuide|display|streamFmt|engineFor|volumeFor|recentAt|watchDay|versionLinks)(@|$)/;
  var CHAN_LISTS = /^(recent|recentPin|favs)(@|$)/, GROUP_HELD = /^(groupAdd|chanOrder|groupRemove)(@|$)/;
  /* After a reload, your edits on a channel whose key is gone move to its new key (issue #342: the provider gave its
     channels new ids when it added some, and hand-picked guide links and your own groups' channels were lost).  A
     key moves only to the one channel that is new in this list, with the same name in a group of the same name.
     Only the fields that hold channel keys change: an Xtream group's id looks like a channel's ('x' and a number).
     Returns how many channels moved. */
  function carryEdits(before, now) {
    var had = {}, gOld = {}, gNew = {}, fresh = {}, here = {}, map = {}, n = 0, i, c, k;
    (before.groups || []).forEach(function (g) { gOld[g.id] = g.name; });
    (now.groups || []).forEach(function (g) { gNew[g.id] = g.name; });
    for (i = 0; i < before.channels.length; i++) had[before.channels[i].k] = before.channels[i];
    for (i = 0; i < now.channels.length; i++) {
      c = now.channels[i]; here[c.k] = 1;
      if (had[c.k]) continue;
      var nk = nameKey(c.n, gNew[c.g]);
      fresh[nk] = fresh[nk] ? -1 : c.k;               // -1: two new channels alike, so neither is sure
    }
    for (k in had) {
      if (here[k]) continue;
      var to = fresh[nameKey(had[k].n, gOld[had[k].g])];
      if (to && to !== -1) { map[k] = to; n++; }
    }
    if (!n) return 0;
    var E0 = Store.edits, one = function (x) { return typeof x === 'string' && map[x] ? map[x] : x; };
    var keys = function (o) { var out = {}; for (var x in o) out[one(x)] = o[x]; return out; };
    Object.keys(E0).forEach(function (f) {
      var v = E0[f];
      if (!v || typeof v !== 'object') { if (/^last(@|$)/.test(f)) E0[f] = one(v); return; }
      if (CHAN_MAPS.test(f)) { v = keys(v); if (/^versionLinks/.test(f)) for (var x in v) if (Array.isArray(v[x])) v[x] = v[x].map(one); E0[f] = v; }
      else if (CHAN_LISTS.test(f) && Array.isArray(v)) E0[f] = v.map(one);
      else if (GROUP_HELD.test(f)) for (var g in v) v[g] = Array.isArray(v[g]) ? v[g].map(one) : v[g] && typeof v[g] === 'object' ? keys(v[g]) : v[g];
      else if (f === 'custom' && Array.isArray(v)) v.forEach(function (cg) { if (cg && Array.isArray(cg.items)) cg.items = cg.items.map(one); });
      else if (f === 'reminders' && Array.isArray(v)) v.forEach(function (r) { if (r) r.k = one(r.k); });
    });
    Store.saveEdits();
    Log.info('library', 'Edits on ' + n + ' channels moved to their new ids after the reload (the provider changed them)');
    return n;
  }
  function nameKey(name, group) { return String(name || '').toLowerCase().replace(/\s+/g, ' ').trim() + '|' + String(group || '').toLowerCase().trim(); }

  /* The content filter (filter.js) takes its channels and groups out here, so nothing past this point
     ever sees them.  raw keeps the whole list for when the filter changes. */
  var raw = null;
  /* Sets the channel library from a loaded list: the clean-up rules, other playlists merged in, your edits, then the
     groups and channels for every screen. */
  function set(d) {
    // The first playlist's clean-up rules, every time it loads (plrules.js), before anything shows its lists.
    if (typeof DeadList !== 'undefined' && Store.playlist && Store.playlist.deadSeed) DeadList.seed(Store.playlist, d);   // Compare playlists' channel check, once
    if (typeof PlRules !== 'undefined' && Store.playlist) PlRules.apply(Store.playlist, d);
    main = d;
    d = merged(d);
    if (raw && raw !== d) carryEdits(raw, d);
    raw = d;
    fixIds(d.channels);
    if (typeof Filter !== 'undefined') d = Filter.apply(d);
    data = d;
    byKey = new Map();
    byGroup = {};
    groupNames = {};
    for (var i = 0; i < d.channels.length; i++) {
      var c = d.channels[i];
      if (!c.num) c.num = i + 1;
      byKey.set(c.k, c);
      (byGroup[c.g] || (byGroup[c.g] = [])).push(c);
    }
    d.groups.forEach(function (g) { groupNames[g.id] = g.name; });
    radioIndex(d);
    // Remember when the subscription ends with the playlist, so every playlist can show it (issue #13).
    var pl = typeof Store !== 'undefined' && Store.playlist;
    if (pl && pl.id && main.exp && pl.exp !== main.exp) { pl.exp = main.exp; Store.saveSettings(); }
    trackNewGroups(raw.groups);
    Names.invalidate();
    versionIndex = null;
    growable = null;
    dirty();
  }
  // Number keys: can more digits still lead to a channel?  "12" can't when there is no 120-129 or
  // longer number starting 12, so the remote can switch at once instead of waiting for a digit.
  var growable = null;
  function numberCanGrow(prefix) {
    if (!growable) {
      growable = {};
      for (var i = 0; i < data.channels.length; i++) {
        var s = String(data.channels[i].num || '');
        for (var j = 1; j < s.length; j++) growable[s.slice(0, j)] = 1;
      }
    }
    return !!growable[String(prefix)];
  }
  // Groups the provider adds later can arrive hidden (Settings > Channels and groups > Groups your provider adds later),
  // so a tidy "hide all, show a few" setup stays tidy after refreshes.
  function trackNewGroups(groups) {
    try {
      var e = E(), ids = groups.map(function (g) { return g.id; });
      if (e.knownGroups && e.knownGroups.length && S().newGroups === 'hide') {
        // Per playlist: one seen here for the first time has nothing known yet, and hides nothing.
        var known = {}; e.knownGroups.forEach(function (id) { known[plOfKey(id)] = 1; });
        var added = ids.filter(function (id) { return known[plOfKey(id)] && e.knownGroups.indexOf(id) < 0; });
        added.forEach(function (id) { e.hiddenGroups[id] = 1; });
        if (added.length) Log.info('library', added.length + ' new group(s) from the provider were hidden (setting: hide newly added groups)');
      }
      e.knownGroups = ids;
      Store.saveEdits();
    } catch (err) { Log.warn('library', 'Could not track new groups: ' + err.message); }
  }
  // Something shown changed: every cache of what is shown goes, and the guide matches channels you unhid (Epg).
  function dirty() {
    groupCache.clear(); tvCache.clear(); radioCache.clear(); radioList = null; evCache = null; newCache = null; inShown = null; kidKeys = null; mixCache = {}; offMemo = {};
    if (typeof Teams !== 'undefined') Teams.dirty();
    if (typeof Epg !== 'undefined' && Epg.shownChanged) Epg.shownChanged();
  }

  /* ---------- Radio stations (discussion #621) ----------
     A radio station is a channel the playlist marks as one (plshape.js: radio="true", or a web radio stream such as
     an Icecast .mp3), or any channel in a group whose name says radio ("Radio", "UK | RADIO", "Rádios"; not
     "Radio-Canada", a TV channel).  While they have a screen of their own (Settings > Channels and groups > Radio
     stations in their own screen, radioApart, on unless switched off), they leave every channel list, the guide and
     All channels, and the Radio screen (radio.js) lists them: radioGroups() and radioChannels(gid). */
  var RADIO_RE = /\b(?:radio|radios|rádio|rádios|rádió|radyo|радио)\b(?!-)/i;
  var RADIO_FAV = 'radio:fav', RADIO_RECENT = 'radio:recent', RADIO_ALL = 'radio:all';
  var radioG = {}, radioN = 0, radioList = null;
  var tvCache = new Map(), radioCache = new Map();
  // Which groups are radio groups, and how many stations there are, worked out once per load.
  function radioIndex(d) {
    radioG = {}; radioN = 0;
    d.groups.forEach(function (g) {
      var cs = byGroup[g.id] || [];
      if (RADIO_RE.test(g.name || '') || (cs.length && cs.every(function (c) { return c.radio; }))) radioG[g.id] = 1;
    });
    for (var i = 0; i < d.channels.length; i++) if (d.channels[i].radio || radioG[d.channels[i].g]) radioN++;
  }
  function isRadio(c) { return !!c && !!(c.radio || radioG[c.g] || radioG[homeOf(c)]); }
  function radioApart() { return radioN > 0 && S().radioApart !== false; }
  // The Radio screen's groups: Favorites and Recent (the stations among them), All stations, then each group with stations.
  function radioGroups() {
    if (!radioApart()) return [];
    var out = [], real = [];
    groups(false, true).forEach(function (g) {
      if (g.head || isVirtual(g.id) || isCustom(g.id)) return;
      var n = radioChannels(g.id).length;
      if (n) real.push({ id: g.id, name: g.name, count: n, hidden: g.hidden });
    });
    var fav = radioChannels(RADIO_FAV).length, rec = radioChannels(RADIO_RECENT).length;
    if (fav) out.push({ id: RADIO_FAV, name: T('Favorites'), count: fav });
    if (rec) out.push({ id: RADIO_RECENT, name: T('Recent'), count: rec });
    if (real.length > 1) out.push({ id: RADIO_ALL, name: T('All stations'), count: radioChannels(RADIO_ALL).length });
    return out.concat(real);
  }
  // The stations of one of radioGroups(), in the order shown.
  function radioChannels(gid) {
    // Kept until the group's own list changes (Recent changes with every channel watched, without dirty()).
    var base = gid === RADIO_FAV ? baseChannels(FAV) : gid === RADIO_RECENT ? baseChannels(RECENT) : gid === RADIO_ALL ? null : baseChannels(gid);
    var hit = radioCache.get(gid);
    if (hit && hit.of === base) return hit.list;
    var list;
    if (base) list = base.filter(isRadio);
    else {
      if (!radioList) {
        var seen = {}; radioList = [];
        groups(false, true).forEach(function (g) {
          if (g.head || isVirtual(g.id) || isCustom(g.id)) return;
          radioChannels(g.id).forEach(function (c) { if (!seen[c.k]) { seen[c.k] = 1; radioList.push(c); } });
        });
      }
      list = radioList;
    }
    radioCache.set(gid, { of: base, list: list });
    return list;
  }
  // A group of the Radio screen: its own (Favorites, Recent, All stations), or a provider group's.
  function isRadioGroup(gid) { return gid === RADIO_FAV || gid === RADIO_RECENT || gid === RADIO_ALL || !!radioG[gid]; }

  /* A Kids profile (profiles.js): only the groups picked for it, its own Favorites and Recent, and All channels made of
     those.  Everything else (the provider's other groups, Events by time, Recently added, other playlists' headings)
     is left out of the lists, the guide and Search, and a channel outside them doesn't play (parental.js). */
  var kidKeys = null;
  function kidsAllow() { return typeof Profiles !== 'undefined' && Profiles.allow ? Profiles.allow() : null; }
  function kidGroup(id, a) { return !!(a.groups[id] || (mergedInto(id) && a.groups[mergedInto(id)])); }
  // The channels of the picked groups (their own, and those copied or moved into them), worked out once per change.
  function kidKeySet(a) {
    if (kidKeys) return kidKeys;
    var e = E(), out = {};
    data.channels.forEach(function (c) { if (kidGroup(homeOf(c), a)) out[c.k] = 1; });
    (e.custom || []).forEach(function (g) { if (a.groups[g.id]) g.items.forEach(function (k) { out[k] = 1; }); });
    if (e.groupAdd) Object.keys(e.groupAdd).forEach(function (g) { if (kidGroup(g, a)) e.groupAdd[g].forEach(function (k) { out[k] = 1; }); });
    if (e.groupRemove) Object.keys(e.groupRemove).forEach(function (g) { if (kidGroup(g, a)) Object.keys(e.groupRemove[g]).forEach(function (k) { if (homeOf(byKey.get(k) || {}) === g) delete out[k]; }); });
    return (kidKeys = out);
  }
  // May the profile in use see channel c?
  function kidOk(c) { var a = kidsAllow(); return !a || !!(c && kidKeySet(a)[c.k]); }

  /* ---------- mixing playlists (Settings > Playlists and accounts > a playlist > Mix into the first playlist) ----------
     With several playlists on, each other playlist's channels join the first playlist's All channels,
     Favorites and your groups, My teams, Events by time, Movies on now, Recently added and Search, unless that
     playlist's switch for it is off (playlist.mix[what] === false; on when not set, as before these switches).
     Off only leaves them out: a channel already in one of your groups stays there, out of sight, and is back
     when the switch is on again.  Its own groups, under its heading, are always shown. */
  var MIX = ['all', 'groups', 'teams', 'events', 'movies', 'added', 'search'];
  var mixCache = {}, mixRev = 0;
  function mixOffIds(what) {
    var off = null;
    for (var i = 0; i < others.length; i++) {
      var pl = Store.byId && Store.byId(others[i].id);
      if (pl && pl.mix && pl.mix[what] === false) (off || (off = {}))[others[i].id] = 1;
    }
    return off;
  }
  // Is this channel in `what`?  The first playlist's always are.
  var offMemo = {};                     // what -> the playlists left out of it (or null), until the lists change
  function mixed(c, what) {
    if (!c || !c.p) return true;
    var off = offMemo.hasOwnProperty(what) ? offMemo[what] : (offMemo[what] = mixOffIds(what));
    return !(off && off[c.p]);
  }
  // Every channel `what` looks through: all of them unless a playlist is left out of it (kept until the
  // lists change, so nothing is filtered twice).
  function mixList(what) {
    if (!others.length) return data.channels;
    var hit = mixCache[what];
    if (hit && hit.of === data.channels) return hit.list;
    var off = mixOffIds(what);
    var list = off ? data.channels.filter(function (c) { return !c.p || !off[c.p]; }) : data.channels;
    mixCache[what] = { of: data.channels, list: list };
    return list;
  }
  // A switch changed: everything built from the lists is built again.
  function mixChanged() { mixRev++; dirty(); if (typeof Movies !== 'undefined' && Movies.poke) Movies.poke(); }

  /* ---------- other versions of a channel ----------
     The same channel in another quality, group or copy ("ESPN FHD", "ESPN HD", "US| ESPN (Backup)"),
     used when one stops working.  Matched on the provider's name with quality and format tags
     removed, keeping the country and East/West feed apart, so "UK: Sky News" never stands in for a
     US channel.  Hidden copies count: they are often exactly the spares people hid. */
  var versionIndex = null;
  var V_TAGS = /\b(8k|4k|uhd|fhd|qhd|full ?hd|hd|sd|hq|lq|hevc|h\.?26[45]|hdr(10)?\+?|dolby ?vision|dv|raw|backup|alt|alternative|bk|vip|2160p?|1080[pi]?|720p?|576[pi]?|480p?|50 ?fps|60 ?fps)\b/g;
  var V_FEED = /\b(east|west|pacific|mountain|central)\b|\((e|w)\)/i;
  var V_COUNTRY = /^\s*[\[(]\s*([a-z]{2,3})\s*[\])]\s*|^\s*([a-z]{2,3})\s*[:|]\s*/i;
  var V_QUAL = [[/\b(8k|4k|uhd|2160p?)\b/i, 4], [/\b(fhd|1080[pi]?|full ?hd)\b/i, 3], [/\b(hd|720p?)\b/i, 2], [/\b(sd|480p?|576[pi]?|lq)\b/i, 1]];
  function versionKey(c) {
    if (c._vk != null) return c._vk;
    return (c._vk = makeVersionKey(c));
  }
  function makeVersionKey(c) {
    var n = String(c.n || ''), m = V_COUNTRY.exec(n), country = '';
    if (m) { country = (m[1] || m[2]).toUpperCase(); n = n.slice(m[0].length); }
    else { var gm = V_COUNTRY.exec(groupNames[c.g] || ''); if (gm) country = (gm[1] || gm[2]).toUpperCase(); }
    var f = V_FEED.exec(n), feed = f ? (f[1] || f[2]).charAt(0).toLowerCase() : '';
    var base = n.toLowerCase().replace(V_FEED, ' ').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(V_TAGS, ' ').replace(/[^a-z0-9\u00c0-\uffff]+/g, '');
    return base.length < 2 ? '' : country + '|' + base + '|' + feed;
  }
  function quality(n) { for (var i = 0; i < V_QUAL.length; i++) if (V_QUAL[i][0].test(n)) return V_QUAL[i][1]; return 2.5; }
  // Steadiest first: Full HD, HD, unmarked, then 4K (the most bandwidth), then SD.
  var Q_ORDER = { 3: 5, 2: 4, 2.5: 3, 4: 2, 1: 1 };
  function versions(c) {
    if (!c) return [];
    if (!versionIndex) {
      versionIndex = new Map();
      for (var i = 0; i < data.channels.length; i++) {
        var x = data.channels[i], k = versionKey(x); if (!k) continue;
        var a = versionIndex.get(k); if (a) a.push(x); else versionIndex.set(k, [x]);
      }
    }
    var list = versionIndex.get(versionKey(c)) || [], e = E();
    // Linked by hand (hold OK > Link another version…, discussion #60): names the matching misses.
    var man = (e.versionLinks && e.versionLinks[c.k] || []).map(function (k) { return byKey.get(k); }).filter(Boolean);
    if (man.length) { var have = {}; list.forEach(function (x) { have[x.k] = 1; }); list = list.concat(man.filter(function (x) { return !have[x.k]; })); }
    return list.filter(function (x) { return x.k !== c.k && !e.blockedChannels[x.k] && !e.blockedGroups[x.g]; })
      .sort(function (a, b) {
        return (Q_ORDER[quality(b.n)] - Q_ORDER[quality(a.n)]) || ((a.g === c.g ? 0 : 1) - (b.g === c.g ? 0 : 1)) ||
          ((e.hiddenChannels[a.k] ? 1 : 0) - (e.hiddenChannels[b.k] ? 1 : 0)) || ((+a.num || 0) - (+b.num || 0));
      });
  }
  /* Other versions linked by hand: both ways, and to the ones already linked (a set). */
  function linkVersion(a, b, on) {
    var e = E(), m = e.versionLinks || (e.versionLinks = {});
    if (on) {
      var set = {}; [a, b].forEach(function (k) { set[k] = 1; (m[k] || []).forEach(function (x) { set[x] = 1; }); });
      var all = Object.keys(set);
      all.forEach(function (k) { m[k] = all.filter(function (x) { return x !== k; }); });
    } else {
      [[a, b], [b, a]].forEach(function (p) { if (m[p[0]]) { m[p[0]] = m[p[0]].filter(function (x) { return x !== p[1]; }); if (!m[p[0]].length) delete m[p[0]]; } });
    }
    Store.saveEdits();
  }
  function linkedVersion(a, b) { var l = E().versionLinks && E().versionLinks[a]; return !!(l && l.indexOf(b) >= 0); }
  // Channels to link: names with every word of q, best first (same playlist and group), at most 60.
  function findChannels(q, not) {
    var words = String(q || '').toLowerCase().replace(/[\s|:;,.()\[\]_\/\\-]+/g, ' ').trim().split(' ').filter(Boolean);
    if (!words.length) return [];
    var out = [];
    for (var i = 0; i < data.channels.length && out.length < 400; i++) {
      var x = data.channels[i]; if (not && not[x.k]) continue;
      var n = (name(x) + ' ' + x.n).toLowerCase();
      if (words.every(function (w) { return n.indexOf(w) >= 0; })) out.push(x);
    }
    return out.slice(0, 60);
  }
  function qualityLabel(c) { return { 4: '4K', 3: 'FHD', 2: 'HD', 1: 'SD' }[quality(c.n)] || ''; }
  // The quality tag lists show next to a name, only where the same channel is there more than once.
  function versionTag(c) { return versions(c).length ? qualityLabel(c) : ''; }

  // Nothing on: the name says so (Off Air, an empty slot) or names an event that is long over.
  function idle(c) { return Names.idle(c.n) || (typeof Events !== 'undefined' && Events.ended(c)); }
  // "Hide channels with nothing on" is a name rule, so each playlist has its own (several playlists on).
  function hideIdleOf(c) { return c && c.p ? !!namesOf(c.p).hideIdle : Names.hideIdle(); }
  function anyHideIdle() {
    if (Names.hideIdle()) return true;
    for (var i = 0; i < others.length; i++) if (namesOf(others[i].id).hideIdle) return true;
    return false;
  }
  function name(c) {
    if (!c) return '';
    if (E().renames[c.k]) return E().renames[c.k];
    // Event channels: the short tag ("PPV 03", "NCAAB 001"); the event itself is in the guide.
    var ev = Events.shortNames(c) ? Events.of(c) : null;
    if (ev) return ev.short || ev.title;
    if (c.p) return Names.cleanWith(namesOf(c.p), c.n) || '';       // another playlist's: its own name rules
    return Names.clean(c.n) || '';
  }
  // Another playlist's name rules (Settings > Playlists and accounts > the playlist > Channel and group names).
  function namesOf(id) { var p = Store.byId && Store.byId(id); return (p && p.names) || Names.defaults(); }
  function cleanGroupOf(gid, n) { var w = gid ? plOfKey(gid) : ''; return w ? Names.cleanGroupWith(namesOf(w), n) : cleanGroup(n); }
  /* Events by time: every shown event channel whose event is on now or in the next two weeks, soonest first.
     Kept for a few minutes, since it reads every channel name. */
  var evCache = null;
  function eventList() {
    var now = Date.now();
    if (evCache && now - evCache.at < 300000) return evCache.list;
    var e = E(), showHidden = S().showHidden, out = [], first = Events.groupOn(), firstIdle = Names.hideIdle(), evOff = mixOffIds('events');
    // Several playlists on: each playlist's own Events by time and "hide channels with nothing on".
    if (Events.groupOnAny ? Events.groupOnAny() : first) data.channels.forEach(function (c) {
      if (c.p ? (evOff && evOff[c.p]) || !Events.groupOn(c) : !first) return;
      if (!showHidden && (e.hiddenChannels[c.k] || e.hiddenGroups[homeOf(c)])) return;
      if ((c.p ? hideIdleOf(c) : firstIdle) && Names.idle(c.n)) return;
      var ev = Events.of(c);
      if (ev && ev.end > now && ev.start < now + 14 * 86400e3) out.push({ c: c, s: ev.start });
    });
    out.sort(function (a, b) { return a.s - b.s || a.c.num - b.c.num; });
    evCache = { at: now, list: out.map(function (x) { return x.c; }) };
    return evCache.list;
  }
  /* Recently added: channels that were not in the playlist the last time it loaded (app.js keeps
     data.added = { key: first seen } across reloads).  Newest first, for Settings > Channels and groups > Recently added channels. */
  function newDays() { var d = S().newDays; return d == null ? 7 : +d || 0; }
  function isNew(c) { var a = data.added, d = newDays(); return !!(d && a && c && a[c.k] && Date.now() - a[c.k] < d * 86400e3); }
  var newCache = null;
  function newList() {
    var a = data.added, d = newDays();
    if (!a || !d) return [];
    if (newCache) return newCache;
    var e = E(), showHidden = S().showHidden, since = Date.now() - d * 86400e3, out = [], adOff = mixOffIds('added');
    Object.keys(a).forEach(function (k) {
      if (a[k] < since) return;
      var c = byKey.get(k);
      if (!c || (adOff && c.p && adOff[c.p]) || (!showHidden && (e.hiddenChannels[k] || e.hiddenGroups[homeOf(c)]))) return;
      out.push(c);
    });
    out.sort(function (x, y) { return a[y.k] - a[x.k] || x.num - y.num; });
    return (newCache = out);
  }
  /* Is a channel anywhere in the lists?  Not hidden itself, and its provider group shown, or it is in one
     of your groups (or copied into a provider group) that is shown: the local station you put in "Local
     channels" while its provider group is hidden.  For Search and My teams. */
  var inShown = null;
  function shownAnywhere(c) {
    var e = E();
    if (!kidOk(c)) return false;
    if (!c || (!S().showHidden && e.hiddenChannels[c.k])) return false;
    if (S().showHidden || !e.hiddenGroups[homeOf(c)]) return true;
    if (!inShown) {
      inShown = {};
      e.custom.forEach(function (g) { if (!e.hiddenGroups[g.id]) g.items.forEach(function (k) { inShown[k] = 1; }); });
      if (e.groupAdd) Object.keys(e.groupAdd).forEach(function (g) { if (!e.hiddenGroups[g]) e.groupAdd[g].forEach(function (k) { inShown[k] = 1; }); });
    }
    return !!inShown[c.k];
  }
  function isVirtual(gid) { return gid === ALL || gid === RECENT || gid === EVENTS || gid === NEW || gid === TEAMS || gid === MOVIES; }
  function isCustom(gid) { return gid && gid.indexOf('c_') === 0; }
  function custom(gid) { return E().custom.filter(function (g) { return g.id === gid; })[0]; }
  /* Merged groups (Hold OK on a group > Merge groups into this, or the web editor): E().groupMerge maps a
     provider group to the provider group it is shown in.  Its channels join that one, it leaves the group
     list, and it comes back when split.  One level only, within one playlist; a target that's gone (the
     provider dropped it) leaves its groups as they were. */
  function mergedInto(gid) {
    var m = E().groupMerge, t = m && gid && m[gid];
    return t && t !== gid && groupNames[t] != null && !m[t] ? t : null;
  }
  function homeOf(c) { return mergedInto(c.g) || c.g; }
  function mergedFrom(gid) {
    var m = E().groupMerge || {}, out = [];
    data.groups.forEach(function (g) { if (m[g.id] === gid && mergedInto(g.id) === gid) out.push(g.id); });
    return out;
  }
  function mergeGroups(target, ids) {
    var e = E(); if (!e.groupMerge) e.groupMerge = {};
    var n = 0;
    ids.forEach(function (id) {
      if (!id || id === target || isCustom(id) || isVirtual(id) || groupNames[id] == null) return;
      // Groups merged into the one being merged come along to the new target.
      Object.keys(e.groupMerge).forEach(function (s2) { if (e.groupMerge[s2] === id) e.groupMerge[s2] = target; });
      e.groupMerge[id] = target; n++;
    });
    delete e.groupMerge[target];
    commit();
    return n;
  }
  function splitGroup(target) { var e = E(), m = e.groupMerge || {}; Object.keys(m).forEach(function (s2) { if (m[s2] === target) delete m[s2]; }); commit(); }
  function cleanGroup(n) { return Names.cleanGroup(n); }
  // TiviBro's own groups in the language chosen (app/js/i18n.js); yours and the provider's as they are.
  var T = function (x) { return typeof I18n !== 'undefined' ? I18n.t(x) : x; };
  function groupName(gid) {
    if (gid === ALL) return T('All channels');
    if (gid === RECENT) return T('Recent');
    if (gid === NEW) return T('Recently added');
    if (gid === EVENTS) return T('Events by time');
    if (gid === TEAMS) return T('My teams');
    if (gid === MOVIES) return T('Movies on now');
    if (gid === RADIO_FAV) return T('Favorites');
    if (gid === RADIO_RECENT) return T('Recent');
    if (gid === RADIO_ALL) return T('All stations');
    if (gid === FAV && custom(gid) && custom(gid).name === 'Favorites') return T('Favorites');
    var c = custom(gid);
    if (!c && mergedInto(gid)) return groupName(mergedInto(gid));
    return c ? c.name : (E().groupRenames && E().groupRenames[gid]) || cleanGroupOf(gid, groupNames[gid] || '');
  }

  // Groups in display order: custom groups, All channels, then provider groups (each playlist's
  // together, the first playlist's first).  heads: a heading row before each playlist's groups, for
  // the group columns, when more than one playlist is on.
  function groups(heads, withRadio) {
    var e = E(), s = S(), showHidden = s.showHidden, out = [], apart = !withRadio && radioApart();
    var customs = [], gOff = others.length ? mixOffIds('groups') : null;
    // A playlist left out of Favorites and your groups: its channels in them aren't counted (they're kept, unseen).
    var shownIn = function (g) { return gOff ? g.items.filter(function (k) { var c = byKey.get(k); return !c || !c.p || !gOff[c.p]; }).length : g.items.length; };
    e.custom.forEach(function (g) {
      if (showHidden || !e.hiddenGroups[g.id]) customs.push({ id: g.id, name: g.id === FAV && g.name === 'Favorites' ? T('Favorites') : g.name, custom: true, hidden: !!e.hiddenGroups[g.id], count: shownIn(g), blocked: !!e.blockedGroups[g.id] });
    });
    if (s.showFav === false) customs = customs.filter(function (g) { return g.id !== FAV; });
    if (s.favFirst) out = out.concat(customs);
    /* My teams (app/js/teams.js) and Movies on now (app/js/movies.js): near the top while something is on.
       Empty (between games, nothing starting soon) they move down under your groups and All channels,
       still there to open (My teams says when the next game is), but not in the way of the groups above. */
    var later = [];
    if (typeof Teams !== 'undefined' && Teams.groupOn()) { var tn = Teams.list().length; (tn ? out : later).push({ id: TEAMS, name: T('My teams'), count: tn }); }
    if (typeof Movies !== 'undefined' && Movies.groupOn()) { var mn = Movies.list().length; (mn ? out : later).push({ id: MOVIES, name: T('Movies on now'), count: mn }); }
    if (s.showRecent && (e.recent.length || recentPins().length)) out.push({ id: RECENT, name: T('Recent'), count: recentKeys().length });
    var fresh = newList().length;
    if (fresh) out.push({ id: NEW, name: T('Recently added'), count: fresh });
    var evs = (Events.groupOnAny ? Events.groupOnAny() : Events.groupOn()) ? eventList().length : 0;
    if (evs) out.push({ id: EVENTS, name: T('Events by time'), count: evs });
    if (!s.favFirst) out = out.concat(customs);
    if (s.showAll) out.push({ id: ALL, name: T('All channels'), count: mixList('all').length });
    out = out.concat(later);
    var prov = data.groups.slice();
    if (s.sortGroups === 'name') prov.sort(function (a, b) { return cleanGroup(a.name).localeCompare(cleanGroup(b.name)); });
    if (e.groupOrder && e.groupOrder.length) {
      var pos = {};
      e.groupOrder.forEach(function (id, i) { pos[id] = i; });
      prov.sort(function (a, b) { return (pos[a.id] != null ? pos[a.id] : 1e6) - (pos[b.id] != null ? pos[b.id] : 1e6); });
    }
    if (others.length) {
      // Each playlist's groups together, in the order the playlists are loaded (a stable sort).
      var rank = { '': 0 }; others.forEach(function (x, n) { rank[x.id] = n + 1; });
      prov = prov.map(function (g, n) { return { g: g, n: n, r: rank[g.p || ''] || 0 }; })
        .sort(function (a, b) { return a.r - b.r || a.n - b.n; }).map(function (x) { return x.g; });
    }
    var section = null;
    prov.forEach(function (g) {
      if (mergedInto(g.id)) return;                 // shown inside the group it was merged into
      if (apart && radioG[g.id]) return;           // on the Radio screen instead
      var hid = !!e.hiddenGroups[g.id];
      if (!(showHidden || !hid)) return;
      if (heads && others.length && (g.p || '') !== section) {
        section = g.p || '';
        var pl = section ? Store.byId(section) : Store.playlist;
        out.push({ id: '@' + (section || (pl && pl.id) || 'first'), head: true, p: section, name: (pl && pl.name) || 'Playlist' });
      }
      out.push({ id: g.id, name: (e.groupRenames && e.groupRenames[g.id]) || (g.p ? cleanGroupOf(g.id, g.name) : cleanGroup(g.name)), hidden: hid, blocked: !!e.blockedGroups[g.id], p: g.p || '' });
    });
    var ka = kidsAllow();
    if (ka) out = out.filter(function (g) { return g.id === FAV || g.id === RECENT || g.id === ALL || (!g.head && !isVirtual(g.id) && !!ka.groups[g.id]); })
      .map(function (g) { return g.id === ALL ? { id: ALL, name: g.name, count: channels(ALL).length } : g; });
    return out;
  }

  // Every real group (yours, then the provider's in display order), hidden or not, for Manage groups.
  function allGroups() {
    var e = E(), keep = S().showHidden;
    S().showHidden = true;
    try { return groups(false, true).filter(function (g) { return !isVirtual(g.id); }); }
    finally { S().showHidden = keep; }
  }

  /* withHidden: every channel of the group, hidden ones too (Show or hide channels…).  With radio stations on their
     own screen, they're left out of every group here (Favorites and Recent too); radioChannels lists them. */
  function channels(gid, withHidden) {
    if (isRadioGroup(gid) && radioApart() && !withHidden) return radioChannels(gid);
    var list = baseChannels(gid, withHidden);
    if (!radioApart() || withHidden) return list;
    var hit = tvCache.get(gid);
    if (hit && hit.of === list) return hit.list;
    var tv = list.filter(function (c) { return !isRadio(c); });
    if (tv.length === list.length) tv = list;
    if (list.evAt) tv.evAt = list.evAt;
    tvCache.set(gid, { of: list, list: tv });
    return tv;
  }
  // A group's channels, radio stations and all.
  function baseChannels(gid, withHidden) {
    if (gid === EVENTS) return eventList();
    if (gid === NEW) return newList();
    if (gid === TEAMS) return typeof Teams !== 'undefined' ? Teams.list() : [];
    if (gid === MOVIES) return typeof Movies !== 'undefined' ? Movies.channels() : [];
    if (!isCustom(gid) && mergedInto(gid)) return baseChannels(mergedInto(gid), withHidden);
    var hit = !withHidden && groupCache.get(gid);
    // A group sorted by next event is worked out again after 5 minutes (events start and end), like Events by time.
    if (hit && !(hit.evAt && Date.now() - hit.evAt > 300000)) return hit;
    var e = E(), showHidden = withHidden || S().showHidden, list;
    var sortable = false;
    if (gid === RECENT) {
      list = recentKeys().map(function (k) { return byKey.get(k); }).filter(Boolean);
    } else if (isCustom(gid)) {
      var g = custom(gid);
      var gOff = mixOffIds('groups');
      list = g ? g.items.map(function (k) { return byKey.get(k); }).filter(function (c) { return c && (!gOff || !c.p || !gOff[c.p]); }) : [];
    } else if (gid === ALL) {
      sortable = true;
      list = mixList('all');
      // "All" also skips channels whose whole group is hidden.
      if (!showHidden && !S().allHidden) list = list.filter(function (c) { return !e.hiddenGroups[homeOf(c)]; });
    } else {
      sortable = true;
      // Provider group, minus channels taken out of it, plus channels copied or moved into it.
      var out = (e.groupRemove && e.groupRemove[gid]) || {}, add = (e.groupAdd && e.groupAdd[gid]) || [];
      list = inGroup(gid).filter(function (c) { return !out[c.k]; });
      // Groups merged into it: their channels after its own, in the order the groups are listed.
      mergedFrom(gid).forEach(function (src) { var o2 = (e.groupRemove && e.groupRemove[src]) || {}; list = list.concat(inGroup(src).filter(function (c) { return !out[c.k] && !o2[c.k]; })); });
      if (add.length) {
        var seen = {}; list.forEach(function (c) { seen[c.k] = 1; });
        add.forEach(function (k) { var c = byKey.get(k); if (c && !seen[k] && !out[k]) { list.push(c); seen[k] = 1; } });
      }
    }
    if (!showHidden) list = list.filter(function (c) { return !e.hiddenChannels[c.k]; });
    if (kidsAllow()) list = list.filter(kidOk);
    // Hide channels with nothing on (Settings > Channel and group names): judged on the name the provider sends
    // now, so a channel comes back by itself once an event is named on it.  Favorites keep theirs.
    if (!showHidden && gid !== FAV && anyHideIdle()) list = list.filter(function (c) { return !(hideIdleOf(c) && idle(c)); });
    // Your own order for a provider group (moved on the TV or dragged in the web editor): the
    // channels you placed first, in your order, then any the provider added since, in its order.
    var own = e.groupSort && e.groupSort[gid];
    if (own === 'custom' && !isCustom(gid) && gid !== ALL && e.chanOrder && e.chanOrder[gid]) {
      var pos = {}; e.chanOrder[gid].forEach(function (k, i) { pos[k] = i; });
      list = list.map(function (c, i) { return { c: c, i: i }; })
        .sort(function (x, y) { var a = pos[x.c.k], b = pos[y.c.k]; return (a != null ? a : 1e9 + x.i) - (b != null ? b : 1e9 + y.i); })
        .map(function (x) { return x.c; });
    }
    var mode = own ? { az: 'name', za: 'za', number: 'number', provider: 'playlist', custom: 'playlist', event: 'event' }[own] || 'playlist' : S().sortChannels;
    if ((sortable || own) && mode !== 'playlist') {
      list = list.slice();
      if (mode === 'number') list.sort(function (a, b) { return a.num - b.num; });
      else if (mode === 'name') list.sort(function (a, b) { return name(a).localeCompare(name(b), undefined, { numeric: true }); });
      else if (mode === 'za') list.sort(function (a, b) { return name(b).localeCompare(name(a), undefined, { numeric: true }); });
      else if (mode === 'watch') list.sort(function (a, b) { return (e.watch[b.k] || 0) - (e.watch[a.k] || 0); });
      else if (mode === 'event') { list = byEvent(list); list.evAt = Date.now(); }
    }
    if (!withHidden) groupCache.set(gid, list);
    return list;
  }

  /* Next event first, a group's own sort (merged MLB, NFL, NCAA or PPV groups, where most channels are off air): what's
     on now first, then what starts soonest, then channels with no guide at all, and last the ones with nothing coming
     (only "No event today" in the guide, an event long over, or a name that says so).  An event comes from the
     channel's name (Events.of), else from its guide: the first real programme that hasn't ended, not the "Starts …"
     or "Next game …" lines TiviBro fills in around a game (up: 1), nor a placeholder like "No event today". */
  var NOTHING = /^\s*(no (live )?(event|game|programm?e|program|stream|broadcast)s?\b|off ?air|offline|stream offline|to be announced|tba|tbd|coming soon|closed)/i;
  function nextEvent(c, now) {
    var ev = typeof Events !== 'undefined' ? Events.of(c) : null;
    if (ev) return ev.end > now ? { s: ev.start, e: ev.end } : null;
    var list = typeof Epg !== 'undefined' && Epg.request ? Epg.request(c) : null;
    if (!list || !list.length) return undefined;                // no guide: unknown
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p.e <= now || p.up || NOTHING.test(p.t || '') || (typeof Names !== 'undefined' && Names.idle && Names.idle(p.t || ''))) continue;
      return { s: p.s, e: p.e };
    }
    return null;
  }
  function byEvent(list) {
    var now = Date.now();
    return list.map(function (c, i) {
      var nx = nextEvent(c, now), r = 2, t = 0;
      if (nx) { r = nx.s <= now ? 0 : 1; t = nx.s; }
      else if (nx === null || (typeof Names !== 'undefined' && Names.idle && Names.idle(c.n))) r = 3;
      return { c: c, r: r, t: t, i: i };
    }).sort(function (a, b) { return a.r - b.r || a.t - b.t || a.i - b.i; }).map(function (x) { return x.c; });
  }
  // A group's own channel order (Hold OK on a group > Sort channels): provider, event, az, za or number; '' for the setting's.
  function setSort(gid, mode) {
    var e = E(); if (!e.groupSort) e.groupSort = {};
    if (mode) e.groupSort[gid] = mode; else delete e.groupSort[gid];
    commit();
  }
  function sortOf(gid) { var e = E(); return (e.groupSort && e.groupSort[gid]) || ''; }

  /* ---------- edits ---------- */
  function commit() { dirty(); Store.saveEdits(); }

  // Many at once, one save: { key: true (hide) | false (show) }.
  function hideChannels(changes) { var h = E().hiddenChannels; Object.keys(changes).forEach(function (k) { if (changes[k]) h[k] = 1; else delete h[k]; }); commit(); }
  function isHidden(k) { return !!E().hiddenChannels[k]; }
  function hideChannel(k, on) { if (on) E().hiddenChannels[k] = 1; else delete E().hiddenChannels[k]; commit(); }
  function hideGroup(id, on) { if (on) E().hiddenGroups[id] = 1; else delete E().hiddenGroups[id]; commit(); }
  // Bulk version: one save for any number of groups.
  function hideGroups(ids, on) { var h = E().hiddenGroups; ids.forEach(function (id) { if (on) h[id] = 1; else delete h[id]; }); commit(); }
  function renameChannel(k, n) { if (n && n.trim()) E().renames[k] = n.trim(); else delete E().renames[k]; commit(); }
  /* A channel's logo of your own (discussion #248: channels no logo collection has): a link to a picture, or a small
     picture sent from the phone or the web editor as a data: address.  '' or nothing goes back to the provider's. */
  var LOGO_LINK = 2048, LOGO_DATA = 90000;
  function logoOk(u) {
    u = rawLink(u);
    if (/^https?:\/\/[^\s"'<>]+$/i.test(u) && u.length <= LOGO_LINK) return u;
    if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(u) && u.length <= LOGO_DATA) return u;
    return '';
  }
  /* A link to a picture's page on GitHub ("github.com/<owner>/<repo>/blob/<branch>/<path>", what the browser shows
     when you open a logo there) made the link to the picture itself, which is what loads (discussion #248). */
  function rawLink(u) {
    u = String(u || '').trim();
    var m = /^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/(?:blob|raw)\/(.+?)(?:\?raw=true)?$/i.exec(u);
    return m ? 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3] : u;
  }
  function customLogo(k) { var l = E().logos; return (l && l[k]) || ''; }
  function setLogo(k, u) {
    var e = E(), v = logoOk(u);
    if (!e.logos || typeof e.logos !== 'object') e.logos = {};
    if (String(u || '').trim() && !v) throw new Error('That isn\'t a picture TiviBro can use: a link starting with http:// or https://, or a PNG, JPEG, WebP or GIF picture under 64 KB.');
    if (v) e.logos[k] = v; else delete e.logos[k];
    commit();
    return v;
  }

  function createGroup(n) {
    var g = { id: 'c_' + Date.now().toString(36), name: (n || 'New group').trim(), items: [] };
    E().custom.push(g);
    commit();
    return g;
  }
  function renameGroup(id, n) { var g = custom(id); if (g && n && n.trim()) { g.name = n.trim(); commit(); } }
  // A provider group's own name, as the provider (and the name clean-up) has it: what a rename of your own replaces.
  function providerName(gid) { return isCustom(gid) ? '' : cleanGroupOf(gid, groupNames[gid] || ''); }
  // A provider group's name of your own (Settings > Rename groups, Merge groups' new group); empty goes back to the provider's.
  function setGroupName(id, n) {
    if (isCustom(id)) return renameGroup(id, n);
    var e = E(); if (!e.groupRenames) e.groupRenames = {};
    if (n && n.trim()) e.groupRenames[id] = n.trim(); else delete e.groupRenames[id];
    commit();
  }
  function deleteGroup(id) {
    E().custom = E().custom.filter(function (g) { return g.id !== id; });
    delete E().hiddenGroups[id];
    commit();
  }
  // Copy, never move: the channel stays in its provider group too.
  function offToast(c) {
    var pl = Store.byId(c.p);
    var msg = '"{x}" isn\'t mixed into Favorites and your groups.  Settings > Playlists and accounts > {x} > Mix into the first playlist.', v = { x: (pl && pl.name) || 'Playlist' };
    if (typeof U !== 'undefined' && U.toast) U.toast(typeof I18n !== 'undefined' ? I18n.t(msg, v) : msg.replace(/\{x\}/g, v.x), 7000);
  }
  function copyTo(gid, keys) {
    var g = custom(gid); if (!g) return 0;
    var left = keys.filter(function (k) { var c = byKey.get(k); return !c || canGroup(c); });
    if (left.length < keys.length) { offToast(byKey.get(keys.filter(function (k) { return left.indexOf(k) < 0; })[0])); keys = left; }
    var have = {}, added = 0;
    g.items.forEach(function (k) { have[k] = 1; });
    keys.forEach(function (k) { if (!have[k]) { g.items.push(k); have[k] = 1; added++; } });
    commit();
    return added;
  }
  function removeFrom(gid, k) { var g = custom(gid); if (g) { g.items = g.items.filter(function (x) { return x !== k; }); commit(); } }
  /* Channels into any real group from the TV, as the web editor does (rogerinho131: "a sports channel the provider
     put in Movies, moved to its Sports"): one of yours (copyTo), or a provider's (kept in edits.groupAdd, and taken
     off its groupRemove if it had been moved out of it before).  from: the group they're moved out of (yours: off its
     list; a provider's: edits.groupRemove), none for a copy.  How many came in that weren't there. */
  function placeIn(gid, keys, from) {
    if (!gid || isVirtual(gid) || gid === from) return 0;
    var e = E(), added = 0;
    if (isCustom(gid)) added = copyTo(gid, keys);
    else {
      keys = keys.filter(function (k) { var c = byKey.get(k); return c && canGroup(c); });
      var add = (e.groupAdd || (e.groupAdd = {}))[gid] || (e.groupAdd[gid] = []), out = e.groupRemove && e.groupRemove[gid];
      keys.forEach(function (k) {
        var c = byKey.get(k), native = c && homeOf(c) === gid;
        if (out && out[k]) { delete out[k]; added++; }
        else if (!native && add.indexOf(k) < 0) { add.push(k); added++; }
      });
      if (out && !Object.keys(out).length) delete e.groupRemove[gid];
      if (!add.length) delete e.groupAdd[gid];
    }
    if (from && !isVirtual(from)) keys.forEach(function (k) { takeOut(from, k); });
    commit();
    return added;
  }
  // A channel out of a group: off your group's list, or out of a provider's (groupRemove; groupAdd if it came in).
  function takeOut(gid, k) {
    var e = E();
    if (isCustom(gid)) { var g = custom(gid); if (g) g.items = g.items.filter(function (x) { return x !== k; }); return; }
    var add = e.groupAdd && e.groupAdd[gid];
    if (add && add.indexOf(k) >= 0) { e.groupAdd[gid] = add.filter(function (x) { return x !== k; }); if (!e.groupAdd[gid].length) delete e.groupAdd[gid]; }
    var c = byKey.get(k);
    if (c && homeOf(c) !== gid) return;            // it was only there as a copy: nothing more to take out
    (e.groupRemove || (e.groupRemove = {}));
    (e.groupRemove[gid] || (e.groupRemove[gid] = {}))[k] = 1;
  }
  // Move a channel up or down inside a group (dir -1 / +1, or more for a page).  Your own groups keep
  // their item list; a provider group gets "Your order" (chanOrder), starting from how it shows now.
  function canReorder(gid) { return !!gid && !isVirtual(gid); }
  /* Moves a channel up or down in its group (one of your own, or a group you've put in your own order), keeping
     hidden channels in their place. */
  function moveInGroup(gid, k, dir) {
    var g = custom(gid), e = E();
    if (!canReorder(gid)) return false;
    // Start from the full group as it shows now, hidden channels included, so they keep their place.
    var keep = S().showHidden; S().showHidden = true; groupCache.delete(gid);
    var now; try { now = channels(gid).map(function (c) { return c.k; }); } finally { S().showHidden = keep; groupCache.delete(gid); }
    var a = now.indexOf(k), b = Math.max(0, Math.min(now.length - 1, a + dir));
    if (a < 0 || a === b) return false;
    now.splice(a, 1); now.splice(b, 0, k);
    if (g) {
      // Your group: its item list becomes what you see (a sort it had becomes your order), plus
      // any channels the playlist no longer has, kept at the end in case they come back.
      var shown = {}; now.forEach(function (x) { shown[x] = 1; });
      g.items = now.concat(g.items.filter(function (x) { return !shown[x]; }));
      if (e.groupSort && e.groupSort[gid]) delete e.groupSort[gid];
      commit();
      return true;
    }
    if (!e.chanOrder) e.chanOrder = {};
    e.chanOrder[gid] = now;
    if (!e.groupSort) e.groupSort = {};
    e.groupSort[gid] = 'custom';
    commit();
    return true;
  }
  // Back to the provider's order (or the sort chosen for all groups).
  function resetOrder(gid) { var e = E(); if (e.chanOrder) delete e.chanOrder[gid]; if (e.groupSort && e.groupSort[gid] === 'custom') delete e.groupSort[gid]; commit(); }
  function hasOwnOrder(gid) { var e = E(); return !isCustom(gid) && !!(e.groupSort && e.groupSort[gid] === 'custom' && e.chanOrder && e.chanOrder[gid]); }
  /* A group one place up (dir -1) or down (+1): your own groups among your own, a provider's among the groups of its
     playlist (kept in edits.groupOrder, which then wins over the name or playlist order). */
  function moveGroup(id, dir) {
    var e = E();
    if (isCustom(id)) {
      var i = e.custom.findIndex(function (g) { return g.id === id; }), j = i + dir;
      if (i < 0 || j < 0 || j >= e.custom.length) return;
      var t = e.custom[i]; e.custom[i] = e.custom[j]; e.custom[j] = t;
    } else {
      // Only among its own playlist's groups: each playlist's groups show together.
      var mine = plOfKey(id), same = function (x) { return plOfKey(x) === mine; };
      // No order of your own yet: the one shown (sorted by name, say), so a move goes from what you see.
      var all = (e.groupOrder && e.groupOrder.length) ? e.groupOrder.slice() : allGroups().filter(function (g) { return !isCustom(g.id); }).map(function (g) { return g.id; });
      var order = all.filter(same);
      data.groups.forEach(function (g) { if (same(g.id) && order.indexOf(g.id) < 0) order.push(g.id); });
      var a = order.indexOf(id), b = a + dir;
      if (a < 0 || b < 0 || b >= order.length) return;
      order[a] = order[b]; order[b] = id;
      e.groupOrder = all.filter(function (x) { return !same(x); }).concat(order);
    }
    commit();
  }

  function isFav(k) { var g = custom(FAV); return !!(g && g.items.indexOf(k) >= 0); }
  /* Can this channel go into Favorites or one of your groups?  Not one of another playlist whose
     "Favorites and your groups" switch is off. */
  function canGroup(c) { return mixed(c, 'groups'); }
  function toggleFav(k) {
    var c0 = byKey.get(k);
    if (c0 && !isFav(k) && !canGroup(c0)) { offToast(c0); return null; }    // null: nothing changed (callers say nothing more)
    var g = custom(FAV);
    if (!g) { g = { id: FAV, name: 'Favorites', items: [] }; E().custom.unshift(g); }
    var on = g.items.indexOf(k) < 0;
    if (on) g.items.push(k); else g.items = g.items.filter(function (x) { return x !== k; });
    commit();
    return on;
  }
  function touchRecent(k) {
    if (Store.incognito && Store.incognito()) return;     // incognito: Recent stays as it was
    var r = E().recent.filter(function (x) { return x !== k; });
    r.unshift(k);
    var e = E(), keep = r.slice(0, S().recentCount || 20), at = e.recentAt || (e.recentAt = {}), was = {};
    at[k] = Date.now();
    keep.forEach(function (x) { was[x] = 1; });
    Object.keys(at).forEach(function (x) { if (!was[x]) delete at[x]; });      // only the channels still in Recent
    e.recent = keep;
    groupCache.delete(RECENT);
    Store.saveEdits();
  }
  /* ---------- Recent: pins, when each was watched, time this week, and what the list shows ----------
     recentPin: up to three channels that always lead Recent (the strip while watching and the Recent group),
     pinned or unpinned with Hold OK.  recentAt: when each recent channel was last watched.  watchDay: seconds
     watched per channel per day (a day is its number since 1970, local time), the last 7 days only, for "this
     week" and Most watched.  All three are per profile, as Recent is (store.js PERSON). */
  var PIN_MAX = 3, recentMode = 'all';
  function recentPins() { var p = E().recentPin; return Array.isArray(p) ? p : []; }
  function dayNo(t) { var d = new Date(t); return Math.floor((t - d.getTimezoneOffset() * 60000) / 864e5); }
  function weekSecs(k) {
    var m = (E().watchDay || {})[k], from = dayNo(Date.now()) - 6, n = 0;
    if (m) Object.keys(m).forEach(function (d) { if (+d >= from) n += m[d]; });
    return n;
  }
  // The Recent group's channel keys, pinned first, by what it shows now (setRecentMode).
  function recentKeys() {
    var e = E(), pins = recentPins(), at = e.recentAt || {}, now = Date.now();
    var rest = e.recent.filter(function (k) { return pins.indexOf(k) < 0; });
    if (recentMode === 'today') { var d0 = new Date(); d0.setHours(0, 0, 0, 0); rest = rest.filter(function (k) { return (at[k] || 0) >= d0.getTime(); }); }
    else if (recentMode === 'week') rest = rest.filter(function (k) { return (at[k] || 0) >= now - 7 * 864e5; });
    else if (recentMode === 'most') rest = rest.filter(function (k) { return weekSecs(k) > 0; }).sort(function (a, b) { return weekSecs(b) - weekSecs(a); });
    return pins.concat(rest);
  }
  // 'all', 'today', 'week' or 'most' (Most watched this week): what the Recent group shows.  Not saved.
  function setRecentMode(m) { recentMode = ['today', 'week', 'most'].indexOf(m) >= 0 ? m : 'all'; groupCache.delete(RECENT); }
  function pinRecent(k, on) {
    var pins = recentPins().filter(function (x) { return x !== k; });
    if (on) { if (pins.length >= PIN_MAX) return false; pins.push(k); }
    E().recentPin = pins; groupCache.delete(RECENT); Store.saveEdits();
    return true;
  }
  function dropRecent(k) {
    var e = E();
    e.recent = e.recent.filter(function (x) { return x !== k; });
    e.recentPin = recentPins().filter(function (x) { return x !== k; });
    if (e.recentAt) delete e.recentAt[k];
    groupCache.delete(RECENT); Store.saveEdits();
  }
  function clearRecent() { var e = E(); e.recent = []; e.recentAt = {}; groupCache.delete(RECENT); Store.saveEdits(); }
  // What Recent says about a channel: { at: last watched (ms, 0 if not known), week: seconds this week, pinned }.
  function recentInfo(k) { return { at: (E().recentAt || {})[k] || 0, week: weekSecs(k), pinned: recentPins().indexOf(k) >= 0 }; }
  // Watch time is counted every few seconds but written at most once a minute.
  var watchSaved = 0;
  function addWatch(k, sec) {
    var e = E();
    e.watch[k] = (e.watch[k] || 0) + sec;
    // Today's share too, and days older than a week go.
    var wd = e.watchDay || (e.watchDay = {}), m = wd[k] || (wd[k] = {}), d = dayNo(Date.now());
    m[d] = (m[d] || 0) + sec;
    Object.keys(m).forEach(function (x) { if (+x < d - 6) delete m[x]; });
    if (Date.now() - watchSaved > 60000) { watchSaved = Date.now(); Object.keys(wd).forEach(function (x) { if (!Object.keys(wd[x]).some(function (y) { return +y >= d - 6; })) delete wd[x]; }); Store.saveEdits(); }
  }
  function isBlocked(c) { var e = E(); return !!(c && (e.blockedChannels[c.k] || e.blockedGroups[c.g])); }
  function block(kind, id, on) { var m = kind === 'group' ? E().blockedGroups : E().blockedChannels; if (on) m[id] = 1; else delete m[id]; commit(); }

  function hiddenItems() {
    var e = E(), gs = [], cs = [];
    Object.keys(e.hiddenGroups).forEach(function (id) { var n = groupName(id); if (n) gs.push({ id: id, name: n }); });
    Object.keys(e.hiddenChannels).forEach(function (k) { var c = byKey.get(k); if (c) cs.push(c); });
    return { groups: gs, channels: cs };
  }

  // The filter changed: the same playlist again, through it.
  function refilter() { if (main) set(main); }
  function find(k) { return byKey.get(k); }
  // A channel you said needs no guide (the web editor's Ignore, Hold OK > No guide for this channel).
  function noGuide(c) { var n = E().noGuide; return !!(c && n && n[c.k]); }
  function setNoGuide(k, on) { var e = E(); if (!e.noGuide) e.noGuide = {}; if (on) e.noGuide[k] = 1; else delete e.noGuide[k]; Store.saveEdits(); }
  function count() { return data.channels.length; }
  // A playlist's name for a channel or group, when more than one playlist is on ('' otherwise).
  function plName(x) {
    if (!others.length || !x) return '';
    var pl = x.p ? Store.byId(x.p) : Store.playlist;
    return (pl && pl.name) || 'Playlist';
  }
  function sample(n) {
    // A spread of real names for the cleanup preview.
    var out = [], ch = data.channels, step = Math.max(1, Math.floor(ch.length / n));
    for (var i = 0; i < ch.length && out.length < n; i += step) out.push(ch[i]);
    return out;
  }

  return {
    kidOk: kidOk, hideChannels: hideChannels, isHidden: isHidden, refilter: refilter, get raw() { return raw; }, idle: idle, ALL: ALL, RECENT: RECENT, FAV: FAV, EVENTS: EVENTS, NEW: NEW, TEAMS: TEAMS, MOVIES: MOVIES, set: set, isNew: isNew, isVirtual: isVirtual, canReorder: canReorder, resetOrder: resetOrder, hasOwnOrder: hasOwnOrder, isFav: isFav, toggleFav: toggleFav, touchRecent: touchRecent, addWatch: addWatch, recentPins: recentPins, pinRecent: pinRecent, dropRecent: dropRecent, clearRecent: clearRecent, recentInfo: recentInfo, setRecentMode: setRecentMode, get recentMode() { return recentMode; }, PIN_MAX: PIN_MAX,
    isRadio: isRadio, radioApart: radioApart, radioGroups: radioGroups, radioChannels: radioChannels, isRadioGroup: isRadioGroup, RADIO_FAV: RADIO_FAV, RADIO_RECENT: RADIO_RECENT, RADIO_ALL: RADIO_ALL, get radioCount() { return radioN; },
    shownAnywhere: shownAnywhere, isBlocked: isBlocked, block: block, get data() { return data; }, dirty: dirty, name: name, groups: groups, channels: channels, groupName: groupName,
    noGuide: noGuide, setNoGuide: setNoGuide, isCustom: isCustom, customGroups: function () { return E().custom; }, find: find, count: count, sample: sample,
    hideChannel: hideChannel, hideGroup: hideGroup, renameChannel: renameChannel, customLogo: customLogo, setLogo: setLogo, logoOk: logoOk,
    createGroup: createGroup, renameGroup: renameGroup, setGroupName: setGroupName, setSort: setSort, sortOf: sortOf, providerName: providerName, deleteGroup: deleteGroup,
    copyTo: copyTo, removeFrom: removeFrom, placeIn: placeIn, moveInGroup: moveInGroup, moveGroup: moveGroup,
    dataOf: dataOf, setOther: setOther, MIX: MIX, mixed: mixed, mixList: mixList, mixChanged: mixChanged, canGroup: canGroup, get mixRev() { return mixRev; }, dropOther: dropOther, clearOthers: clearOthers, partOf: partOf, maxConn: maxConn, get main() { return main; }, get multi() { return multi(); }, plName: plName,
    otherIds: function () { return others.map(function (x) { return x.id; }); },
    hiddenItems: hiddenItems, allGroups: allGroups, mergedInto: mergedInto, mergedFrom: mergedFrom, mergeGroups: mergeGroups, splitGroup: splitGroup, homeOf: homeOf, versions: versions, versionKey: versionKey, linkVersion: linkVersion, linkedVersion: linkedVersion, findChannels: findChannels, numberCanGrow: numberCanGrow, qualityLabel: qualityLabel, versionTag: versionTag, hideGroups: hideGroups, get epgUrl() { return data.epgUrl; }, get type() { return Store.playlist.type; }
  };
})();
