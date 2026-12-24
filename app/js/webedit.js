/* Edit on a phone or computer.
   Starts the web editor inside the network helper (service/editor.js) on the TV's network
   address, protected by a random password shown on the TV.  While it runs, the app:
   - sends the helper a snapshot of the channel list, guide matching and the user's edits
     (no provider login or stream links; playlists show their host name only), and again
     whenever something changes on the TV;
   - checks every 2 seconds for edits saved in the browser and applies them;
   - runs actions the browser asks for (add or change playlists, guide sources, backup,
     restore) and reports back.
   It is off at every app start; the user switches it on in Settings when needed.  A page
   reload while it runs (restore does that) picks the running editor back up. */
var WebEdit = (function () {
  'use strict';
  // fn in the language the phone or the web editor asked in (I18n.within), the TV's when it didn't say.
  function inLang(code, fn) { return typeof I18n !== 'undefined' && I18n.within ? I18n.within(code, fn) : fn(); }
  // That language's dictionary loaded first (I18n.need: the TV loads only the ones in use).
  function need(code) { return typeof I18n !== 'undefined' && I18n.need ? I18n.need(code) : Promise.resolve(); }
  /* Messages and errors for the editor and the phone: English here, put in the asker's language as they are
     sent (I18n.msg and I18n.say), since most come after some waiting.  MN picks one or many by n. */
  function M(s, v) { return typeof I18n !== 'undefined' && I18n.msg ? I18n.msg(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); }
  function MN(n, one, many, v) { return M(n === 1 ? one : many, Object.assign({ n: n }, v)); }
  function MJ() { return typeof I18n !== 'undefined' && I18n.join ? I18n.join.apply(null, arguments) : [].slice.call(arguments).join(''); }
  function fail(s, v) { var e = new Error(String(M(s, v))); e.key = s; e.vars = v; return e; }
  function sayIn(m, code) { return typeof I18n !== 'undefined' && I18n.say ? I18n.say(m, code) : m && m.message ? m.message : m; }
  var on = false, timer = 0, appliedRev = 0, lastCmd = 0, lastDraft = 0, lastSig = '', status = null, busy = false, onStatus = null;
  var FIELDS = ['hiddenGroups', 'hiddenChannels', 'renames', 'logos', 'groupRenames', 'custom', 'groupOrder', 'epgMap', 'groupAdd', 'groupRemove', 'groupSort', 'chanOrder', 'watchlist', 'toolSkip', 'guideSkip', 'noGuide', 'groupMerge'];
  var SORTS = ['provider', 'az', 'za', 'number', 'custom', 'event'];
  var SNAP_AUTO = 15, SNAP_NAMED = 30;
  /* Ports for the editor.  High ones (one per ten thousand) for networks that block the common ones,
     and a random high port that stays the same until you ask for a new one, so a saved address or
     bookmark keeps working.  The helper's own ports (47810, 47811) are never used. */
  var PORTS = [8787, 8080, 8000, 9090, 18787, 28787, 38787, 48787, 58787, 61787];
  var RESERVED = [47810, 47811];
  function randomPort() {
    var b = new Uint16Array(1), p;
    do { (window.crypto || window.msCrypto).getRandomValues(b); p = 10000 + b[0] % 55000; } while (RESERVED.indexOf(p) >= 0 || PORTS.indexOf(p) >= 0);
    return p;
  }

  function base() { return Net.port ? 'http://127.0.0.1:' + Net.port : ''; }
  function call(path, body, text) {
    if (!base()) return Promise.reject(fail('The network helper is not running, so the editor cannot start.  See Settings, System.'));
    var post = body || text;
    var asked = Net.ctlFetch(base() + path, { method: post ? 'POST' : 'GET', cache: 'no-store', headers: (post ? { 'Content-Type': 'application/json' } : {}), body: text || (body ? JSON.stringify(body) : undefined) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || U.httpSays(r.status, 'helper')); return j; }); });
    /* Never wait for ever (issue #50): a request caught by the screensaver or the TV dozing could stay
       unanswered, and the editor stopped picking up anything sent from the phone or computer until it
       was switched off and on. */
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('the helper did not answer ' + path.split('?')[0] + ' in time')); }, post ? 60000 : 20000);
      asked.then(function (j) { clearTimeout(t); resolve(j); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  // 8 characters that can't be misread from across the room (no 0/O, 1/I/L, 2/Z, 5/S, 6/G, 8/B, U/V),
  // shown as XXXX-XXXX.
  function generate() {
    var A = 'ACDEFHJKMNPQRTWXY3479', b = new Uint8Array(8), out = '';
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 8; i++) out += A[b[i] % A.length];
    return out.slice(0, 4) + '-' + out.slice(4);
  }
  function password() {
    var s = Store.settings;
    if (!s.editorPass) { s.editorPass = generate(); Store.saveSettings(); }
    return s.editorPass;
  }
  function port() {
    var s = Store.settings;
    if (s.editorPort === 'random') {
      var r = +s.editorPortRandom;
      if (!(r >= 10000 && r <= 65000) || RESERVED.indexOf(r) >= 0) { s.editorPortRandom = randomPort(); Store.saveSettings(); }
      return +s.editorPortRandom;
    }
    var p = +s.editorPort;
    return PORTS.indexOf(p) >= 0 ? p : 8787;
  }
  function newRandomPort() { var s = Store.settings; s.editorPort = 'random'; s.editorPortRandom = randomPort(); Store.saveSettings(); return s.editorPortRandom; }
  // A playlist's server, as the editor shows it (a playlist sent as a file has none: it's kept on the TV).
  function host(u) { if (/^tivibro-file:/.test(u || '')) return 'a file on this TV'; var m = /^(?:https?:\/\/)?([^/:?#]+)/i.exec(u || ''); return m ? m[1] : ''; }

  /* The first playlist's name rules, with the other playlists' that are on in pl (several playlists on;
     the editor's Names page edits each, writeEdits puts each back with its own playlist). */
  function namesOut(p) {
    var ids = Library.otherIds ? Library.otherIds() : [];
    if (!ids.length) return p.names || null;
    var out = JSON.parse(JSON.stringify(p.names || Names.defaults())); out.pl = {};
    ids.forEach(function (id) { var q = Store.byId(id); if (q) out.pl[id] = q.names || Names.defaults(); });
    return out;
  }
  function editsOf() {
    var e = Store.edits, out = {};
    FIELDS.forEach(function (f) { out[f] = e[f] || (f === 'custom' || f === 'groupOrder' || f === 'watchlist' ? [] : {}); });
    return out;
  }
  /* Has anything the editor shows changed?  Checked every two seconds, so it compares counters, not the
     edits themselves (megabytes with a huge playlist, issue #14). */
  function sig() { try { return JSON.stringify(draftInfo) + Store.playlist.id + ':' + Store.editsRev + JSON.stringify(namesOut(Store.playlist)) + JSON.stringify(playlists()) + (Library.data ? Library.data.channels.length : 0) + ':' + (Epg.status && Epg.status.at) + ':' + (Epg.pubStatus && Epg.pubStatus.at); } catch (e) { return String(Date.now()); } }

  // Playlists as the browser sees them: no username, password or full addresses.
  function fileOf(u) { var m = /^[a-z]+:\/\/[^/]+\/(?:[^?#]*\/)?([^/?#]+)/i.exec(String(u || '')); return m && !/[=@]/.test(m[1]) ? decodeURIComponent(m[1]).slice(0, 60) : ''; }
  // Clean-up rules as the editor sent them, kept only in their known shape (plrules.js); null for none.
  function cleanRules(r) {
    if (!r || typeof r !== 'object') return null;
    var out = {};
    if (Array.isArray(r.cc)) { var cc = r.cc.filter(function (x) { return typeof x === 'string' && /^[A-Za-z]{2,3}$/.test(x); }).map(function (x) { return x.toUpperCase(); }).slice(0, 80); if (cc.length) out.cc = cc; }
    ['noCc', 'adult', 'dividers', 'dupes', 'radio', 'failing', 'empty'].forEach(function (k) { if (r[k] === true) out[k] = true; });
    return PlRules.any(out) ? out : null;
  }
  function playlists() {
    var s = Store.settings;
    return s.playlists.map(function (p) {
      return { id: p.id, name: p.name || (p.type === 'm3u' ? 'M3U playlist' : p.type === 'stalker' ? 'Stalker portal' : p.type === 'tvh' ? 'Tvheadend' : 'Xtream'), type: p.type, host: host(p.type === 'm3u' ? p.m3u : p.type === 'stalker' ? p.portal : p.server),
        active: p.id === s.active, off: !!p.off, ua: p.ua || '', plRefresh: p.plRefresh, epgRefresh: p.epgRefresh, providerEpg: p.providerEpg,
        // Never the address itself (it can hold a login): the host, the file name, and a fingerprint the
        // editor matches against its list of free guides.
        exp: p.exp || 0,
        rules: p.rules || null,                        // its clean-up rules (plrules.js)
        file: Store.isFile(p.m3u) ? p.m3u : '',      // sent as a file: its address on the TV, for Add another file
        epgSources: (p.epgSources || []).map(function (x) { return { host: host(x.url), file: fileOf(x.url), id: U.hash(String(x.url).trim()), offset: x.offset || 0 }; }) };
    });
  }
  /* The channel list part of the snapshot, as JSON, made again only when the channels or their guide
     change: with a huge playlist it is most of the work, and edits alone don't change it (issue #14).  Once an hour
     too, for which channels have guide data now.  It was once a minute: with 57,000 channels and the editor saving
     every half minute, each save rebuilt 12 MB of text and sent it all again (issues #244, #245). */
  var chanJson = { key: null, data: null, json: '' }, sentChans = null, noSplit = false;
  function channelsJson(d, gc) {
    var key = [Store.playlist.id, d.channels.length, d.groups.length, Math.floor(Date.now() / 3600000), Epg.status && Epg.status.at, Epg.pubStatus && Epg.pubStatus.at, gc.length].join(':');
    if (chanJson.data === d && chanJson.key === key) return chanJson.json;
    var json = JSON.stringify({
      // Several playlists on: the other playlists' groups say whose they are (pl, the playlist's name).
      groups: d.groups.map(function (g) { return g.p ? { id: g.id, name: g.name, pl: Library.plName(g), p: g.p } : { id: g.id, name: g.name }; }),
      channels: d.channels.map(function (c) { var x = { k: c.k, n: c.n, g: c.g, num: c.num, logo: c.logo || '', arch: c.arch || 0, epg: (Epg.guideId ? Epg.guideId(c) : Epg.epgId(c)) || '', has: !!Epg.hasData(c) }; if (c.p) x.p = c.p; return x; })
    });
    chanJson = { key: key, data: d, json: json };
    return json;
  }
  /* What the web editor and phone get of this TV's channels: the channel list as text, groups, edits, guide channels
     and settings. */
  function snapshot() {
    var d = Library.data, p = Store.playlist;
    if (!d) return null;
    var gc = (Epg.guideChannels && Epg.guideChannels()) || [];
    return {
      _channels: channelsJson(d, gc),
      setup: !Store.settings.playlists.length,
      tz: d.tz || '',     // fresh TV: the editor offers restore or add a playlist
      playlist: { id: p.id, name: p.name || 'Playlist', type: p.type },
      playlists: playlists(),
      guide: { channels: gc.slice(0, 30000).map(function (x) { return [x[0], x[1], Epg.hasId && Epg.hasId(x[0]) ? 1 : 0]; }), mode: p.providerEpg, sources: (p.epgSources || []).length, xml: !!Epg.xml, loading: !!Epg.loading, status: Epg.status ? { at: Epg.status.at,
          // Each source's own count (discussion: "show what each one matched"): by the key the editor knows it by.
          sources: (Epg.status.sources || []).map(function (r) { return { key: r.key || '', url: r.provider ? '' : String(r.url || '').slice(0, 300), ok: !!r.ok, programmes: r.programmes || 0, channels: r.channels || 0, inFile: r.inFile || 0, over: r.over || 0, kept: r.kept || 0, skipped: !!r.skipped, error: String(r.error || '').slice(0, 200) }; }) } : null, nameMatch: !!p.nameMatch,
        pub: (function () { var cf = PubEpg.conf(p), ps = Epg.pubStatus; return { on: cf.on, cc: cf.cc, helper: !!Net.active, all: PubEpg.all().map(function (c) { return [c, PubEpg.name(c)]; }),
          status: ps ? { at: ps.at, countries: ps.countries, filled: ps.filled, asked: ps.asked, took: ps.took, none: ps.none || '', sources: ps.sources } : null }; })() },
      gz: Net.canUnzip,
      lastBackup: Store.settings.lastBackup || 0,
      edits: editsOf(),
      // What a playlist's clean-up rules hid (PlRules), so the editor can say why.  Read only: not edits it sends back.
      ruleHid: { c: Store.edits.ruleHid || {}, g: Store.edits.ruleHidG || {} },
      names: namesOut(p),
      drafts: draftInfo,
      appliedRev: appliedRev
    };
  }
  /* Sends the editor (through the helper) what the TV has now: the edits and settings it shows, and the channel list
     only when that changed since the helper last got it.  force: send even when nothing seems to have changed.
     One at a time: two at the start (the editor starting and its first look for changes) both sent the whole
     channel list, since neither knew the other had (seen on a Shield with 9,902 channels).  A push asked for while
     one is on its way waits for it, and then finds the list already sent. */
  var inFlight = null;
  function push(force) {
    var run = function () { return pushOnce(force); };
    var p = inFlight ? inFlight.then(run, run) : run();
    inFlight = p;
    var clear = function () { if (inFlight === p) inFlight = null; };
    p.then(clear, clear);
    return p;
  }
  // One push (push() above keeps them in line): the snapshot, with the channel list only when the helper lacks it.
  function pushOnce(force) {
    var s = sig();
    if (!force && s === lastSig) return Promise.resolve();
    var snap = snapshot(); if (!snap) return Promise.resolve();
    lastSig = s;
    // The cached channel list is spliced in as text: { "groups": [...], "channels": [...], ...the rest }.
    // Unchanged since the helper last got it: just say so, instead of megabytes again.
    var ch = snap._channels; delete snap._channels;
    var keep = sentChans === ch;
    if (keep) snap.keepChannels = true;
    var rest = JSON.stringify(snap);
    /* The channel list goes after the rest, on its own line (split): the helper keeps its bytes as they are instead of
       reading 57,000 channels into objects and writing them back on every save (issues #244, #245).  A helper from
       before this answers "bad snapshot": then the old way, one JSON object, for as long as this helper runs. */
    var split = !keep && !noSplit;
    var body = keep ? rest : split ? rest + '\n' + ch : ch.slice(0, -1) + (rest.length > 2 ? ',' + rest.slice(1) : '}');
    return call('/editor/snapshot' + (split ? '?split=1' : ''), null, body).then(function (r) {
      if (r && r.needChannels) { sentChans = null; lastSig = ''; return pushOnce(true); }      // the helper restarted
      sentChans = ch; if (!keep) Log.debug('webedit', 'Sent the channel list to the editor (' + Library.data.channels.length + ' channels)'); })
      .catch(function (e) {
        lastSig = ''; sentChans = null;
        if (split && /bad snapshot/.test(e.message)) { noSplit = true; Log.info('webedit', 'This network helper takes the channel list the old way'); return pushOnce(true); }
        Log.warn('webedit', 'Could not send the channel list to the editor: ' + e.message);
      });
  }

  /* ---------- browser edits ---------- */
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function strs(a) { return Array.isArray(a) ? a.filter(function (k) { return typeof k === 'string'; }) : []; }
  /* Several playlists on: what a sender (the editor, a draft, a restore point) holds covers the first
     playlist and the other playlists in its names.pl (namesOut), the ones in use when it was made.
     blend() takes the sender's entries for those, keeps today's entries of any playlist in use that it
     didn't cover (turned on since: its edits are not touched), and drops entries of a playlist that is
     off now (its own file holds its edits; it gets them back when it is turned on).  No names at all
     (an old restore point): the sender's maps as they are, as before. */
  function coverOf(names) {
    if (!obj(names)) return null;
    var c = { '': 1 };
    if (obj(names.pl)) Object.keys(names.pl).forEach(function (id) { c[id] = 1; });
    return c;
  }
  function offKey(k) { var i = typeof k === 'string' ? k.indexOf(':') : -1; return i > 0 && !!Store.byId(k.slice(0, i)) && !Store.ownerOf(k); }
  var ROUTED = ['hiddenGroups', 'hiddenChannels', 'renames', 'logos', 'groupRenames', 'groupOrder', 'groupAdd', 'groupRemove', 'noGuide', 'chanOrder', 'groupSort', 'epgMap', 'groupMerge'];
  function blend(f, mine, cover, cur) {
    if (!cover || !Store.attached.length && !Object.keys(cover).some(function (x) { return x; })) return mine;
    var keep = function (k) { return !cover[Store.ownerOf(k)]; };
    if (Array.isArray(mine)) {
      return (Array.isArray(cur) ? cur.filter(keep) : []).concat(mine.filter(function (k) { return !offKey(k) && !keep(k); }));
    }
    var out = {}, k;
    if (obj(cur)) for (k in cur) if (keep(k)) out[k] = cur[k];
    for (k in mine) if (!offKey(k) && !keep(k)) out[k] = mine[k];
    return out;
  }
  /* Three-way merge, as the editor's (service/editor/index.html merge3): b what the sender started from
     (the TV's state when it last read it), m what it sends, t the TV's state now.  What the sender changed
     wins where it changed it; everything else stays as the TV has it now, so a channel hidden with the
     remote (or from the phone) a moment before a save from the editor stays hidden.  Lists merge their
     additions and removals; lists of groups merge by id. */
  function sameJ(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  /* A three-way merge of edits: b the base both started from, m mine, t theirs.  Keeps what either changed, and for
     lists and objects merges them item by item. */
  function merge3(b, m, t) {
    if (sameJ(m, b)) return clone(t);
    if (sameJ(t, b) || t == null) return clone(m);
    if (m == null) return b == null ? clone(t) : null;
    if (Array.isArray(m) && Array.isArray(t)) {
      var bb = Array.isArray(b) ? b : [];
      var idOf = function (x) { return x && typeof x === 'object' ? (x.id != null ? 'i' + x.id : x.q != null ? 'q' + x.q : null) : typeof x === 'string' || typeof x === 'number' ? 's' + x : null; };
      if (m.concat(t, bb).some(function (x) { return idOf(x) == null; })) return clone(m);
      var B = {}, M = {}, T = {}, out = [], seen = {};
      bb.forEach(function (x) { B[idOf(x)] = x; }); m.forEach(function (x) { M[idOf(x)] = x; }); t.forEach(function (x) { T[idOf(x)] = x; });
      var take = function (k) {
        if (seen[k]) return; seen[k] = 1;
        var inB = k in B, inM = k in M, inT = k in T;
        if (inB && (!inM || !inT)) return;                   // removed by the sender or on the TV
        var v = inM && inT ? (typeof M[k] === 'object' ? merge3(B[k], M[k], T[k]) : M[k]) : inM ? M[k] : T[k];
        if (v != null) out.push(clone(v));
      };
      m.forEach(function (x) { take(idOf(x)); });             // the sender's order, then what only the TV has
      t.forEach(function (x) { take(idOf(x)); });
      return out;
    }
    if (obj(m) && obj(t)) {
      var o = {}, bo = obj(b) ? b : {}, ks = {};
      Object.keys(bo).concat(Object.keys(m), Object.keys(t)).forEach(function (k) { ks[k] = 1; });
      Object.keys(ks).forEach(function (k) {
        var v = sameJ(m[k], bo[k]) ? t[k] : sameJ(t[k], bo[k]) ? m[k] : merge3(bo[k], m[k], t[k]);
        if (v !== undefined && v !== null) o[k] = clone(v);
      });
      return o;
    }
    return clone(m);
  }
  // A save that says what it started from (base, nbase): only its own changes go on top of the TV's state now.
  function onTop(ed, names, base, nbase) {
    var out = { ed: ed, names: names };
    if (obj(base)) {
      var cur = editsOf(), m = {};
      Object.keys(ed).forEach(function (f) { m[f] = FIELDS.indexOf(f) >= 0 && base[f] !== undefined ? merge3(base[f], ed[f], cur[f]) : ed[f]; });
      out.ed = m;
    }
    if (obj(nbase) && obj(names)) out.names = merge3(nbase, names, namesOut(Store.playlist));
    return out;
  }
  /* Applies channel edits saved in the web editor or the phone (hidden groups and channels, names, your groups,
     favorites, numbers, guide picks) onto this TV's own, and reloads the guide when it changed. */
  function writeEdits(ed, names, base, nbase) {
    if (base || nbase) { var mo = onTop(ed, names, base, nbase); ed = mo.ed; names = mo.names; }
    var e = Store.edits, p = Store.playlist, guideChanged = false, cover = coverOf(names), was = {};
    ROUTED.forEach(function (f) { was[f] = e[f]; });            // today's, for blend
    ['hiddenGroups', 'hiddenChannels', 'renames', 'groupRenames'].forEach(function (f) { if (obj(ed[f])) e[f] = ed[f]; });
    // Logos of your own: only links and small pictures (Library.logoOk), the rest left out.
    if (obj(ed.logos)) { e.logos = {}; Object.keys(ed.logos).forEach(function (k) { var v = Library.logoOk(ed.logos[k]); if (v && k.length < 300) e.logos[k] = v; }); }
    if (Array.isArray(ed.custom)) e.custom = ed.custom.filter(function (g) { return g && typeof g.id === 'string' && g.id.indexOf('c_') === 0 && Array.isArray(g.items); })
      .map(function (g) { var o = { id: g.id, name: String(g.name || 'Group').slice(0, 80), items: strs(g.items) }; if (typeof g.orig === 'string') o.orig = g.orig.slice(0, 80); return o; });
    if (Array.isArray(ed.groupOrder)) e.groupOrder = strs(ed.groupOrder);
    if (obj(ed.groupAdd)) { e.groupAdd = {}; Object.keys(ed.groupAdd).forEach(function (g) { var l = strs(ed.groupAdd[g]); if (l.length) e.groupAdd[g] = l; }); }
    if (obj(ed.groupRemove)) { e.groupRemove = {}; Object.keys(ed.groupRemove).forEach(function (g) { if (obj(ed.groupRemove[g]) && Object.keys(ed.groupRemove[g]).length) e.groupRemove[g] = ed.groupRemove[g]; }); }
    if (Array.isArray(ed.watchlist)) {
      e.watchlist = ed.watchlist.filter(function (w) { return w && typeof w.q === 'string' && w.q.trim().length >= 2; }).slice(0, 100)
        .map(function (w) {
          // A word's own options (descriptions too, Favorites only) stay as the TV set them when the editor leaves them out.
          var q = w.q.replace(/\s+/g, ' ').trim().slice(0, 60), was = (e.watchlist || []).filter(function (x) { return x && x.q === q; })[0] || {}, out = { q: q, at: +w.at || Date.now() };
          if ('d' in w ? w.d : was.d) out.d = 1;
          if ('fav' in w ? w.fav : was.fav) out.fav = 1;
          return out;
        });
      var words = {}; e.watchlist.forEach(function (w) { words[w.q] = 1; });
      var had = (e.reminders || []).length;
      e.reminders = (e.reminders || []).filter(function (r) { return !r.w || words[r.w] || /^team:/.test(r.w); });
      // A word taken off takes its reminders: the TV's alerts and the phone's notifications are told at once.
      var dropped = e.reminders.length < had;
      setTimeout(function () { Watch.scan(false); if (dropped && typeof Remind !== 'undefined' && Remind.sync) Remind.sync(true); }, 500);
    }
    // Smart clean-up steps you chose to skip: { country: 1, dupes: 1, ... }.
    if (obj(ed.toolSkip)) { e.toolSkip = {}; Object.keys(ed.toolSkip).forEach(function (k) { if (/^[a-z]{2,12}$/.test(k) && ed.toolSkip[k]) e.toolSkip[k] = 1; }); }
    if (obj(ed.guideSkip)) { e.guideSkip = {}; Object.keys(ed.guideSkip).forEach(function (k) { if (/^[a-z]{2,12}$/.test(k) && ed.guideSkip[k]) e.guideSkip[k] = 1; }); }
    // Channels you don't want a guide for: out of guide matching, and the TV doesn't say "No guide information".
    if (obj(ed.noGuide)) { e.noGuide = {}; Object.keys(ed.noGuide).forEach(function (k) { if (ed.noGuide[k] && k.length < 200) e.noGuide[k] = 1; }); }
    if (obj(ed.chanOrder)) { e.chanOrder = {}; Object.keys(ed.chanOrder).forEach(function (g) { var l = strs(ed.chanOrder[g]); if (l.length) e.chanOrder[g] = l; }); }
    // Merged groups: { provider group: the provider group it shows in } (library.js mergedInto).
    if (obj(ed.groupMerge)) { e.groupMerge = {}; Object.keys(ed.groupMerge).forEach(function (g) { var t = ed.groupMerge[g]; if (typeof t === 'string' && t && t !== g && g.length < 300 && t.length < 300) e.groupMerge[g] = t; }); }
    if (obj(ed.groupSort)) { e.groupSort = {}; Object.keys(ed.groupSort).forEach(function (g) { if (SORTS.indexOf(ed.groupSort[g]) >= 0) e.groupSort[g] = ed.groupSort[g]; }); }
    if (obj(ed.epgMap)) { var em = blend('epgMap', ed.epgMap, cover, was.epgMap); if (JSON.stringify(em) !== JSON.stringify(e.epgMap || {})) { e.epgMap = em; guideChanged = true; } }
    // Each playlist's channel and group entries: only the playlists the sender covered (blend).
    ROUTED.forEach(function (f) { if (f !== 'epgMap' && ed[f] != null && e[f] != null && e[f] !== was[f]) e[f] = blend(f, e[f], cover, was[f]); });
    if (obj(names)) {
      var more = obj(names.pl) ? names.pl : null, own = {};
      Object.keys(names).forEach(function (k) { if (k !== 'pl') own[k] = names[k]; });
      p.names = own; Store.upsertPlaylist(p);
      // Several playlists on: each other playlist's rules go back to it (only one in use now).
      if (more) Object.keys(more).forEach(function (id) { var q = Store.byId(id); if (q && !q.off && obj(more[id]) && id !== p.id) { q.names = more[id]; Store.upsertPlaylist(q); } });
      Names.invalidate();
    }
    Store.saveEdits();
    Library.dirty();
    Views.refreshLists(true);
    if (guideChanged) Epg.refresh(Library, false);
  }
  // A moment for everything else (the remote, the phone app) between big steps (issue #14).
  function breathe(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 30); }); }
  function apply(j) {
    // A Kids profile in use (profiles.js): the lists don't change until a grown-up's profile is back.
    if (typeof Profiles !== 'undefined' && Profiles.kids()) { if (!apply.kidSaid) { apply.kidSaid = true; Log.info('webedit', 'Changes from the web editor wait: a Kids profile is in use'); } return Promise.resolve(); }
    return snap('auto', 'Before changes sent from the computer').catch(function () {}).then(breathe).then(function () {
      writeEdits(j.edits || {}, j.names, j.base, j.nbase);
      return breathe();
    }).then(function () {
      markSent(j.edits || {});
      appliedRev = j.rev;
      Log.info('webedit', 'Applied changes from the web editor (save ' + j.rev + ')');
      if (Store.settings.syncNotice !== false) U.toast('Changes from the computer applied');   // Settings > Phone app and web editor
      return breathe();
    }).then(function () { return push(true); });
  }

  /* ---------- draft history (IndexedDB, per playlist) ----------
     The browser autosaves unsent work a few seconds after each change.  The newest automatic
     version keeps being updated until it is 3 minutes old or 20 changes further along; then a
     new one starts.  Versions you name, and the ones made before sending or discarding, are kept
     apart.  Each version holds only the edits (not the channel list), and the history is capped
     at 8 MB per playlist, oldest automatic versions first. */
  var DRAFT_ROLL_MS = 3 * 60000, DRAFT_ROLL_CHANGES = 20, DRAFT_AUTO = 40, DRAFT_KEEP = 25, DRAFT_BYTES = 8 * 1048576;
  var draftInfo = null, draftQ = Promise.resolve();
  // An index per playlist (small) and each version's edits under its own key, so an autosave
  // writes one version, not the whole history.
  function draftKey(id) { return 'drafts:' + (id || Store.playlist.id); }
  function stateKey(id, rid) { return 'draft:' + (id || Store.playlist.id) + ':' + rid; }
  function drafts(id) { return Store.bigGet(draftKey(id)).then(function (l) { return Array.isArray(l) ? l : []; }, function () { return []; }); }
  function bytes(l) { return l.reduce(function (n, x) { return n + (x.size || 0); }, 0); }
  function editsHash(E) { return U.hash(JSON.stringify(FIELDS.map(function (f) { return E && E[f] != null ? E[f] : null; }))); }
  function summarize(l) {
    var t = l[0];
    draftInfo = { count: l.length, bytes: bytes(l), latest: t ? { id: t.id, at: t.at, changes: t.changes, label: t.label, kind: t.kind, sent: !!t.sent } : null };
    return draftInfo;
  }
  function pruneDrafts(l) {
    var autos = 0, kept = 0;
    l = l.filter(function (x) { return x.kind === 'auto' ? ++autos <= DRAFT_AUTO : ++kept <= DRAFT_KEEP; });
    for (var i = l.length - 1; bytes(l) > DRAFT_BYTES && l.length > 3 && i > 0; i--) if (l[i].kind === 'auto') l.splice(i, 1);
    while (bytes(l) > DRAFT_BYTES && l.length > 3) l.pop();
    return l;
  }
  // Keeps the web editor's draft for a playlist (its state and when), the newest first, one save at a time.
  function saveDraft(d) {
    var id = d.playlist && Store.settings.playlists.some(function (p) { return p.id === d.playlist; }) ? d.playlist : Store.playlist.id;
    draftQ = draftQ.then(function () {
      return drafts(id).then(function (l) {
        var top = l[0], at = d.at || Date.now(), h = U.hash(d.state), eh = '';
        try { eh = editsHash(JSON.parse(d.state).E); } catch (e) {}
        var rec = { id: 'd' + at.toString(36) + Math.floor(Math.random() * 1296).toString(36), at: at, kind: d.kind || 'auto', name: d.name || '', label: d.label || '', changes: +d.changes || 0, size: d.state.length, h: h, eh: eh };
        if (top && top.h === h && rec.kind === 'auto') return;                              // nothing new
        var rolling = top && top.kind === 'auto' && rec.kind === 'auto' && !top.sent && at - (top.started || top.at) < DRAFT_ROLL_MS && Math.abs(rec.changes - (top.startChanges || 0)) < DRAFT_ROLL_CHANGES;
        if (rolling) { rec.id = top.id; rec.started = top.started || top.at; rec.startChanges = top.startChanges || 0; l[0] = rec; }
        else { rec.started = at; rec.startChanges = rec.changes; l.unshift(rec); }
        var kept = pruneDrafts(l.slice()), gone = l.filter(function (x) { return kept.indexOf(x) < 0; });
        return Store.bigSet(stateKey(id, rec.id), d.state).then(function (ok) {
          if (!ok) throw new Error('the TV storage is full');
          return Store.bigSet(draftKey(id), kept);
        }).then(function () {
          gone.forEach(function (x) { Store.bigSet(stateKey(id, x.id), null); });
          if (id === Store.playlist.id) summarize(kept);
        });
      });
    }).catch(function (e) { Log.warn('webedit', 'Could not keep a draft: ' + (e && e.message)); });
    return draftQ;
  }
  // When a save reaches the TV, the newest version that holds exactly it is marked as sent.
  function markSent(edits) {
    var eh = editsHash(edits);
    draftQ = draftQ.then(function () {
      return drafts().then(function (l) {
        var x = l.filter(function (y) { return y.eh === eh; })[0];
        if (x && !x.sent) { x.sent = true; return Store.bigSet(draftKey(), l).then(function () { summarize(l); }); }
      });
    }).catch(function () {});
  }
  function loadDraftInfo() { return drafts().then(summarize); }

  /* ---------- restore points (IndexedDB, per playlist) ---------- */
  function snapKey() { return 'snaps:' + Store.playlist.id; }
  function snaps() { return Store.bigGet(snapKey()).then(function (l) { return Array.isArray(l) ? l : []; }, function () { return []; }); }
  function snap(kind, name) {
    return snaps().then(function (l) {
      // Several playlists on: the point covers every playlist in use now (names.pl), and says which.
      var cur = { edits: editsOf(), names: namesOut(Store.playlist) };
      // Skip an automatic point when nothing changed since the newest one.
      if (kind === 'auto' && l[0] && JSON.stringify(l[0].data) === JSON.stringify(cur)) return l[0];
      var s = { id: 's' + Date.now().toString(36), at: Date.now(), kind: kind, name: String(name || 'Restore point').slice(0, 80), data: JSON.parse(JSON.stringify(cur)), pls: Store.loaded().map(function (q) { return q.name || 'Playlist'; }),
        stats: { hiddenGroups: Object.keys(cur.edits.hiddenGroups).length, hiddenChannels: Object.keys(cur.edits.hiddenChannels).length, groups: cur.edits.custom.length, renames: Object.keys(cur.edits.renames).length } };
      l.unshift(s);
      var autos = 0, named = 0;
      l = l.filter(function (x) { return x.kind === 'auto' ? ++autos <= SNAP_AUTO : ++named <= SNAP_NAMED; });
      return Store.bigSet(snapKey(), l).then(function () { return s; });
    });
  }
  function snapList() { return snaps().then(function (l) { return l.map(function (x) { return { id: x.id, at: x.at, kind: x.kind, name: x.name, stats: x.stats, pls: x.pls || [] }; }); }); }

  /* ---------- browser actions ---------- */
  function find(id) { return Store.settings.playlists.filter(function (p) { return p.id === id; })[0]; }
  function clean(v) { return typeof v === 'string' ? v.trim() : ''; }
  // A Stalker device id as typed (usually 64 hex digits): no spaces, at most 128 characters; '' when it isn't one.
  function devId(v) { v = clean(v); return /^[^\s]{1,128}$/.test(v) ? v : ''; }
  /* The login for a share from the web editor: typed, or (saved: a library's id) the one saved with a
     library on that server, which the page never sees.  name0: the server's name found on the network. */
  function smbEditorLogin(a, at) {
    var l = { server: at.server, share: clean(a.share), user: clean(a.user), pass: String(a.pass || ''), domain: clean(a.domain), name: clean(a.name0) };
    var kept = a.saved ? Media.smbLoginOf(a.saved) : null;
    if (a.saved && !kept) throw fail('That library is gone from the TV.');
    if (kept) { l.user = kept.user; l.pass = kept.pass; l.domain = kept.domain; }
    return l;
  }
  function loadAndSave(p) {
    return Source.load(p).then(function (data) {
      var f = data && data.fixed;
      if (f) ['server', 'user', 'pass', 'm3u'].forEach(function (k) { p[k] = f[k]; });
      if (data && data.exp) p.exp = data.exp;            // the subscription's end, shown with the playlist (issue #13)
      Store.upsertPlaylist(p);
      return Store.bigSet('playlist:' + p.id, data).then(function () { return data; });
    });
  }
  function mediaSource(a) {
    var s = MediaStore.source(clean(a.id));
    if (!s) throw fail('That media source no longer exists.');
    return s;
  }
  var RUN = {
    /* Settings, the same pages the TV and the phone app show (Settings.phone): the sections, one page (sec and the
       rows followed into it), and a change (toggle, choice, cycle, action, or the answer to a question it asked). */
    // Settings in the editor's language (a.lang, sent by editors that are translated), else the TV's.
    setSections: function (a) { return inLang(a.lang, function () { return { msg: '', data: Settings.phone.sections() }; }); },
    setFind: function (a) { return inLang(a.lang, function () { return { msg: '', data: Settings.phone.find(String(a.q || '').slice(0, 80)) }; }); },
    setPage: function (a) { return Settings.phone.ready().then(function () { return Settings.phone.settled(function () { return inLang(a.lang, function () { return { msg: '', data: Settings.phone.page(String(a.sec || ''), Array.isArray(a.path) ? a.path.map(Number) : []) }; }); }); }); },
    setChange: function (a) {
      var path = Array.isArray(a.path) ? a.path.map(Number) : [];
      return Settings.phone.ready().then(function () { return inLang(a.lang, function () { return Settings.phone.change(String(a.sec || ''), path, +a.i, String(a.op || ''), a); }); }).then(function (r) { return { msg: r.msg || '', data: { page: r.page, dialog: r.dialog || null } }; });
    },
    mediaPreferences: function (a) {
      var KEYS = ['language', 'sort', 'showSort', 'sortReverse', 'showSortReverse', 'favoritesInLists', 'shelfOrder', 'shelfOff', 'sourceFilter', 'checkEvery', 'pageTrailer', 'topServices'];
      // The preferences, with the shelves named in the asker's language (after a token check inLang is over).
      function saved() {
        var data = KEYS.some(function (k) { return a[k] != null; }) ? Media.updatePreferences(a) : MediaStore.preferences();
        data.shelves = (Media.shelfList ? Media.shelfList() : []).map(function (x) { x.name = inLang(a.lang, function () { return typeof I18n !== 'undefined' ? I18n.t(x.name) : x.name; }); return x; });
        Settings.live();
        return { msg: M('My media preferences saved.'), data: data };
      }
      if (a.clearTmdbToken || (typeof a.tmdbToken === 'string' && a.tmdbToken.trim())) return Media.setTmdbToken(a.clearTmdbToken ? '' : a.tmdbToken).then(saved);
      return saved();
    },
    mediaSourceMode:function(a){var s=mediaSource(a);return Media.changeSourceMode(s.id,clean(a.mode)).then(function(r){if(r.error)throw new Error(r.message);return {msg:M('Source content updated.')};});},
    mediaLibrary:function (a) { return Media.request('library/query',a,30000).then(function (r) { if(r.error)throw new Error(r.message);return {data:r}; }); },
    mediaLibraryDetail:function (a) { return Media.request('library/detail',a,30000).then(function (r) { if(r.error)throw new Error(r.message);return {data:r}; }); },
    mediaLibraryEdit:function (a) { return Media.request('library/edit',a,30000).then(function (r) { if(r.error)throw new Error(r.message);if(a.operation==='setWatched'&&!a.watched&&Media.watchedReset)Media.watchedReset(a.handle,r.revision);return {msg:'Library updated.',data:r}; }); },
    mediaTokenTest: function () { return Media.testTmdbToken().then(function (m) { return { msg: m }; }); },
    mediaList: function () {
      return MediaStore.load().then(function () { return { msg: M('Media sources'), data: MediaStore.publicSources().map(function (s) { var st = Media.libraryStats ? Media.libraryStats(s.id) : null; return { id: s.id, type: s.type, name: s.name, root: s.type === 'dropbox' || s.type === 'gdrive' || s.type === 'smb' ? s.root || '' : undefined, account: s.type === 'gdrive' ? s.account || '' : undefined, count: s.count,contentMode:s.contentMode||'movies',episodeFiles:s.episodeFiles||0,
        unmatched: st ? st.unmatched.length : 0, shows: st ? st.shows : 0, unmatchedShows: st ? st.unmatchedShows : 0, excluded: MediaStore.excludedMovies ? MediaStore.excludedMovies(s.id).length : 0, fourK: st ? st.fourK : 0, scanning: st ? st.scanning : false, homeOff: st ? st.homeOff : false }; }) }; });
    },
    // A library's name and Show on Home; its unmatched movies; Fix match (search, then save the pick).
    mediaSourceUpdate: function (a) { var s = mediaSource(a), next = {}; if (typeof a.name === 'string') next.name = clean(a.name); if (typeof a.homeOff === 'boolean') next.homeOff = a.homeOff; MediaStore.sourceUpdate(s.id, next); Media.refresh(); Settings.live(); return { msg: M('Library saved.') }; },
    mediaUnmatched: function (a) { var s = mediaSource(a); return { data: Media.libraryStats(s.id).unmatched.slice(0, 500).map(function (m) { return { id: m.id, title: m.title || '', year: m.year || '', file: m.file || m.path || '' }; }) }; },
    mediaMatchSearch: function (a) { return Media.searchDetails(clean(a.title)).then(function (l) { return { data: l }; }); },
    mediaMatchSave: function (a) { return Media.applyDetails(clean(a.movie), clean(a.tmdb)).then(function () { return { msg: M('Match saved.') }; }); },
    /* Exclude an unmatched movie from My media, or include one back (Media.excludeMovie): { movie, on }.  And a
       library's excluded movies. */
    mediaExclude: function (a) {
      var id = clean(a.movie), m = MediaStore.movies(null).concat(MediaStore.excludedMovies(null)).filter(function (x) { return x.id === id; })[0];
      if (!m) throw fail('That movie is no longer in My media.  Rescan on the TV.');
      if (a.on === false) Media.includeMovie(m); else Media.excludeMovie(m);
      Settings.live();
      return { msg: a.on === false ? M('Back in My media: {x}', { x: m.title || m.file || '' }) : M('Excluded from My media: {x}', { x: m.title || m.file || '' }) };
    },
    mediaExcluded: function (a) { var s = mediaSource(a); return { data: MediaStore.excludedMovies(s.id).slice(0, 500).map(function (m) { return { id: m.id, title: m.title || '', year: m.year || '', file: m.file || m.path || '' }; }) }; },
    mediaLibraryDetails: function (a) { var s = mediaSource(a); Media.libraryDetails(s.id); return { msg: M('Fetching details for {x} on the TV.', { x: s.name }) }; },
    /* Trakt (app/js/trakt.js): the sign-in code, switches, lists added like Radarr and Sonarr take them. */
    trakt: function (a) {
      if (typeof Trakt === 'undefined') throw fail('This TiviBro has no Trakt yet.');
      var op = String(a.op || 'status'), kind = /^(both|movies|shows)$/.test(a.kind) ? a.kind : 'auto';
      function status(m) { var c = Trakt.pendingCode(); return { msg: m || '', data: { connected: Trakt.connected(), user: Trakt.user(), describe: Trakt.describe(), code: c ? { user: c.user, url: c.url } : null, settings: Trakt.settings(),
        lists: Trakt.lists().map(function (l) { return { id: l.id, name: l.name, kind: l.kind, on: l.on !== false, count: Trakt.itemsOf(l.id).length, src: l.src }; }), charts: Trakt.CHARTS.map(function (c) { return [c[0], c[1], c[2], Trakt.hasChart(c[0], c[1])]; }), has: { history: Trakt.has({ type: 'history' }), watchlist: Trakt.has({ type: 'watchlist' }), recMovies: Trakt.has({ type: 'recommended', of: 'movies' }), recShows: Trakt.has({ type: 'recommended', of: 'shows' }) } } }; }
      function after(p, m) { return Promise.resolve(p).then(function () { Settings.live(); return status(m); }); }
      if (op === 'status') return status();
      if (op === 'connect') { var asked = new Promise(function (ok, no) { Trakt.connect(function () { ok(); }).then(function () { Settings.live(); }, function (e) { no(e); }); }); return asked.then(function () { return status(); }); }
      if (op === 'cancel') { Trakt.cancel(); return status(); }
      if (op === 'disconnect') { Trakt.disconnect(); return status('Trakt disconnected from this TV.'); }
      if (op === 'sync') return Trakt.syncNow(true).then(function () { return status('Synced with Trakt.'); });
      if (op === 'settings') { Trakt.setSettings({ watchedOut: a.watchedOut, historyIn: a.historyIn }); return status('Saved.'); }
      if (op === 'update') { var patch = {}; if (typeof a.on === 'boolean') patch.on = a.on; if (/^(both|movies|shows)$/.test(a.kind)) patch.kind = a.kind; if (clean(a.name)) patch.name = clean(a.name).slice(0, 80); Trakt.update(String(a.id), patch); return after(0, 'Saved.'); }
      if (op === 'remove') { Trakt.remove(String(a.id)); return after(0, 'List removed from My media.'); }
      if (op === 'addTyped') return Trakt.addTyped(clean(a.input), kind).then(function (x) { return after(0, x.message); });
      if (op === 'search') return Trakt.search(clean(a.q), true).then(function (l) { return { data: l }; });
      if (op === 'browse') return Trakt.browse(a.which === 'trending' ? 'trending' : 'popular', true).then(function (l) { return { data: l }; });
      if (op === 'addFound') return Trakt.addFound({ user: clean(a.user), slug: clean(a.slug), name: clean(a.name) || clean(a.slug) }, kind).then(function (x) { return after(0, x.message); });
      if (op === 'addChart') return after(Trakt.addChart(String(a.chart), String(a.of)), 'Chart added to My media.');
      if (op === 'addHistory') return after(Trakt.addHistory(), 'Recently watched is on My media.');
      if (op === 'addWatchlist') return after(Trakt.addWatchlist(), 'Your watchlist is on My media.');
      if (op === 'addRecommended') return after(Trakt.addRecommended(a.of === 'shows' ? 'shows' : 'movies'), 'Recommendations added to My media.');
      throw new Error('Unknown Trakt request.');
    },
    mediaAdd: function (a) {
      return Media.addAddress(clean(a.address), clean(a.user), clean(a.pass)).then(function (r) {
        if (r.error) throw (r.message ? new Error(r.message) : fail('Could not add that media source.'));
        return { msg: MJ(MN(r.movies || 0, 'Media source added: {n} movie.', 'Media source added: {n} movies.'), Media.leftOut ? Media.leftOut(r.skipped) : '') };
      });
    },
    /* A Windows or network share (SMB) from the web editor: the server and login with each ask (shares,
       folders), then the folder picked.  The login is never sent back to the page. */
    // The libraries on a server whose login can be used again (never the password).
    mediaSmbSaved: function (a) { return Promise.resolve({ msg: '', data: Media.smbSaved(clean(a.server), clean(a.name)) }); },
    // A share's or WebDAV folder's new login, checked with the server first.
    mediaLogin: function (a) {
      return Media.setLogin(clean(a.id), clean(a.user), String(a.pass || ''), clean(a.domain)).then(function (r) { if (r.error) throw new Error(r.message); return { msg: r.msg }; });
    },
    mediaSmbDiscover: function () {
      return Media.smbDiscover().then(function (list) { return { msg: '', data: list.map(function (x) { return { name: x.name, server: x.server }; }) }; });
    },
    mediaSmbShares: function (a) {
      var at = Media.smbAddress(clean(a.server));
      if (!at) return Promise.reject(fail('Enter the server\'s name or IP address, like NAS or 192.168.1.20.'));
      return Media.smbShares(smbEditorLogin(a, at)).then(function (r) { if (r.error) throw new Error(r.message); return { msg: '', data: r.shares || [] }; });
    },
    mediaSmbFolders: function (a) {
      var at = Media.smbAddress(clean(a.server));
      if (!at) return Promise.reject(fail('Enter the server\'s name or IP address.'));
      return Media.smbFolders(smbEditorLogin(a, at), clean(a.path) || '/').then(function (r) { if (r.error) throw new Error(r.message); return { msg: '', data: r.folders || [] }; });
    },
    mediaSmbAdd: function (a) {
      var at = Media.smbAddress(clean(a.server));
      if (!at) return Promise.reject(fail('Enter the server\'s name or IP address.'));
      var l = smbEditorLogin(a, at); l.folder = clean(a.folder) || '/';
      return Media.addSmb(l, clean(a.name)).then(function (r) {
        if (r.error) throw (r.message ? new Error(r.message) : fail('Could not add that share.'));
        return { msg: MJ(M('Share added: {x} and {y}.', { x: MN(r.movies || 0, '{n} movie', '{n} movies'), y: MN(r.episodes || 0, '{n} episode', '{n} episodes') }), Media.leftOut ? Media.leftOut(r.skipped) : '') };
      });
    },
    /* Google Drive from the web editor: the service account's key with each ask, then the folder picked.
       The key is never sent back to the page. */
    mediaGdrivePlaces: function (a) {
      return Media.gdrivePlaces(a.key).then(function (r) { if (r.error) throw new Error(r.message); return { msg: M('Signed in as {x}', { x: r.account }), data: { account: r.account, places: r.places || [] } }; });
    },
    mediaGdriveFolders: function (a) {
      return Media.gdriveFolders(a.key, clean(a.parent), clean(a.driveId)).then(function (r) { if (r.error) throw new Error(r.message); return { msg: '', data: r.folders || [] }; });
    },
    mediaGdriveAdd: function (a) {
      return Media.addGdrive(a.key, clean(a.root), clean(a.driveId), clean(a.where), clean(a.name)).then(function (r) {
        if (r.error) throw (r.message ? new Error(r.message) : fail('Could not add that folder.'));
        return { msg: MJ(M('Google Drive added: {x} and {y}.', { x: MN(r.movies || 0, '{n} movie', '{n} movies'), y: MN(r.episodes || 0, '{n} episode', '{n} episodes') }), Media.leftOut ? Media.leftOut(r.skipped) : '') };
      });
    },
    mediaRemove: function (a) {
      var s = mediaSource(a);
      return MediaStore.load().then(function () { MediaStore.removeSource(s.id); if (Media.signOut) Media.signOut(s); return Media.request('library/source',{sourceId:s.id,action:'remove'},30000).then(function(r){if(r.error)throw new Error(r.message);Media.refresh();return {msg:'Media source removed.  Your files stay where they are.'};}); });
    },
    mediaRescan: function (a) {
      var s = mediaSource(a);
      return Media.rescan(s.id).then(function (r) {
        if (r.error) throw (r.message ? new Error(r.message) : fail('Could not read that media source.'));
        return { msg: MJ((r.note || r.text || MN(r.count, '{n} movie found.', '{n} movies found.')), Media.leftOut ? Media.leftOut(r.skipped) : '') };
      });
    },
    /* Reminders waiting to go off (the Watchlist and reminders page): the list, cancelling one, or all. */
    reminders: function (a) {
      var op = String(a.op || 'list');
      if (op === 'cancel') Remind.cancel(String(a.k), +a.s);
      if (op === 'clear') Remind.clear();
      return { msg: op === 'cancel' ? M('Reminder cancelled') : op === 'clear' ? M('All reminders cancelled') : '', data: Remind.list() };
    },
    /* A channel's own volume from the editor (or the phone app's editor), as Hold OK > Volume… on the TV:
       { k } asks, { k, db } sets it (0 to -12 dB).  The channel by its key as the TV has it now. */
    chanVolume: function (a) {
      var c = Library.find(String(a.k || ''));
      if (!c) throw fail('That channel isn\'t in the lists the TV has open now.');
      if (a.db != null) Player.setChannelVolume(c, +a.db);
      return { msg: a.db != null ? M('Saved.') : '', data: { db: Player.channelVolume(c), steps: Player.VOLUMES } };
    },
    report: function () { return Diag.report().then(function (r) { return { msg: 'ok', data: r }; }); },
    // The editor sent a report through the relay: the TV follows it from now on (app/js/reports.js).
    reported: function (a) {
      var n = +a.number;
      if (!(n > 0) || !/^https:\/\/github\.com\//.test(String(a.url || ''))) throw fail('That is not a report.');
      Reports.add({ number: n, url: String(a.url), key: /^[0-9a-f]{32}$/.test(a.key || '') ? a.key : '' }, clean(a.title));
      return { msg: 'ok' };
    },
    /* A playlist's clean-up rules (plrules.js), from the web editor: saved with it and run at once on its lists, so
       the counts the editor showed are what the TV hides.  No rules: the ones it had take their hides back. */
    setRules: function (a) {
      var p = find(a.id); if (!p) throw fail('That playlist no longer exists.');
      var r = cleanRules(a.rules);
      if (r) p.rules = r; else delete p.rules;
      Store.upsertPlaylist(p);
      var res = null;
      if (!p.off) { var d = Library.dataOf(p.id); if (d && d.groups) res = PlRules.apply(p, d, true); }
      Library.dirty(); Views.refreshLists(true);
      activity(r ? 'Clean-up rules saved for ' + (p.name || 'a playlist') + '.' : 'Clean-up rules turned off for ' + (p.name || 'a playlist') + '.', 'ok');
      return { msg: !res ? M('Saved.') : MJ(M('Saved.'), '  ', M('{x} hidden, {y} shown again.', { x: res.hid, y: res.shown })) };
    },
    /* A new M3U of one playlist as the TV shows it (m3uout.js), for the editor to save as a file.  own: your groups
       too.  It holds the login, so it only goes to the phone or computer that asked. */
    exportM3u: function (a) {
      var r = M3uOut.make(clean(a.id), a.own !== false);
      Log.info('app', 'Saved an M3U of ' + r.name + ': ' + r.entries + ' entries, ' + r.channels + ' channels in ' + r.groups + ' groups' + (r.skipped ? ', ' + r.skipped + ' portal channels left out' : ''));
      return { msg: MN(r.channels, 'M3U ready: {n} channel.', 'M3U ready: {n} channels.'), data: { text: r.text, name: r.name, channels: r.channels, groups: r.groups, skipped: r.skipped } };
    },
    addPlaylist: function (a) {
      // from 'box': a file picked on this box (boxapp.js), not sent from a phone or computer.
      activity(a.from === 'box' ? 'Loading the channels from the playlist file…' : 'Your phone or computer sent a playlist.  Checking the login and loading the channels…');
      var stk = a.type === 'stalker', tvh = a.type === 'tvh', xc = !stk && !tvh && a.type !== 'm3u';
      var p = stk ? { id: '', name: clean(a.name), type: 'stalker', portal: clean(a.portal), mac: Source.stalkerMac(a.mac), sn: clean(a.sn) }
        // A Tvheadend server (discussion #509): its address and a user; its guide is its own (providerEpg xmltv).
        : tvh ? { id: '', name: clean(a.name), type: 'tvh', server: clean(a.server), user: clean(a.user), pass: clean(a.pass), providerEpg: 'xmltv' }
        : { id: '', name: clean(a.name), type: xc ? 'xtream' : 'm3u', server: clean(a.server), user: clean(a.user), pass: clean(a.pass), m3u: clean(a.m3u) };
      if (tvh && !p.server) throw fail('Enter the Tvheadend server\'s address, like 192.168.1.20.');
      if (stk && !(/^https?:\/\//i.test(p.portal) && p.mac)) throw fail('Enter the portal address (starting with http) and the MAC address, like 00:1A:79:12:34:56.');
      if (stk && !p.sn) delete p.sn;
      // Device ids a portal may check besides the MAC (discussion #248); none: made from the MAC (service/stalker.js login).
      if (stk) ['id1', 'id2'].forEach(function (k) { var v = devId(a[k]); if (v) p[k] = v; });
      if (stk && /^MAG\d{3}$/.test(clean(a.model))) p.model = clean(a.model);    // Box model; none: Automatic (discussion #248)
      if (xc && !(p.server && p.user && p.pass) && !Source.credsFromLink(p.server)) throw fail('Enter the server, username and password.');
      if (!xc && !stk && !tvh && !p.m3u) throw fail('Enter the playlist address.');
      if (!p.name) p.name = xc ? (p.user || 'Xtream') : stk ? 'Stalker portal' : tvh ? 'Tvheadend' : 'M3U playlist';
      if (clean(a.epg)) p.epgSources = [{ url: clean(a.epg), offset: 0 }];
      if (cleanRules(a.rules)) p.rules = cleanRules(a.rules);              // Compare playlists' clean-up, run as it loads
      // Compare playlists' every-channel check: the dead ones, marked as not playing lately when it first loads (DeadList.seed).
      if (Array.isArray(a.dead) && a.dead.length) p.deadSeed = { ids: a.dead.slice(0, 5000).map(function (x) { return String(x).slice(0, 2000); }) };
      p.id = 'p' + Date.now().toString(36) + (a.n ? String(+a.n || 0) : '');
      /* Added switched off (Compare playlists, discussion #301): the editor's check already read it, so it is kept
         with its login and not loaded until it is turned on. */
      if (a.off && Store.settings.playlists.length) {
        p.off = true;
        Store.upsertPlaylist(p); App.playlistsChanged();
        activity('Added ' + p.name + ', switched off.', 'ok');
        return Promise.resolve({ msg: M('Added "{x}", switched off.', { x: p.name }) });
      }
      return loadAndSave(p).catch(function (e) { Store.forgetFile(p.m3u); throw e; }).then(function (data) {   // a file sent for it isn't kept
        if (!a.use && Store.settings.playlists.length === 1) { a.use = true; App.tourNext(); }   // first playlist on a fresh TV: then the set-up tour
        var vod = data.vodSkipped ? MJ('  ', M('Left out {n} movies and series episodes: a list this big keeps its live channels.', { n: data.vodSkipped.toLocaleString() })) : '';
        activity('Added ' + p.name + ': ' + data.channels.length.toLocaleString() + ' channels.' + vod + (a.use ? '  Opening the guide…' : ''), 'ok');
        if (a.use) App.switchPlaylist(p.id);
        else App.playlistsChanged();          // it is on: its channels join the lists, under its name
        return { msg: MJ(MN(data.channels.length, 'Added "{x}" with {n} channel.', 'Added "{x}" with {n} channels.', { x: p.name }), a.use ? MJ('  ', M('The TV switched to it.')) : '', vod) };
      });
    },
    updatePlaylist: function (a) {
      var p = find(a.id); if (!p) throw fail('That playlist no longer exists.');
      if (clean(a.name)) p.name = clean(a.name);
      if (typeof a.ua === 'string') p.ua = a.ua.trim();
      if (a.plRefresh != null) p.plRefresh = +a.plRefresh;
      if (a.epgRefresh != null) p.epgRefresh = +a.epgRefresh;
      var login = p.type === 'm3u' ? clean(a.m3u) : p.type === 'stalker' ? (clean(a.portal) || clean(a.mac) || clean(a.sn) || devId(a.id1) || devId(a.id2)) : (clean(a.server) || clean(a.user) || clean(a.pass));
      if (!login) { Store.upsertPlaylist(p); return Promise.resolve({ msg: M('Saved "{x}"', { x: p.name }) }); }
      var test = JSON.parse(JSON.stringify(p));
      if (p.type === 'm3u') test.m3u = clean(a.m3u);
      else if (p.type === 'stalker') {
        if (clean(a.portal)) test.portal = clean(a.portal);
        if (clean(a.mac)) { test.mac = Source.stalkerMac(a.mac); if (!test.mac) throw fail('That is not a MAC address: like 00:1A:79:12:34:56.'); }
        if (clean(a.sn)) test.sn = clean(a.sn);
        ['id1', 'id2'].forEach(function (k) { if (devId(a[k])) test[k] = devId(a[k]); });
      }
      else { if (clean(a.server)) test.server = clean(a.server); if (clean(a.user)) test.user = clean(a.user); if (clean(a.pass)) test.pass = clean(a.pass); }
      /* A playlist file sent again (Edit > Replace it with a file, or Add another file to it, discussion #246): the
         new file is kept only if it loads, and the old one is let go once the playlist uses the new one. */
      var was = p.m3u, file = Store.isFile(test.m3u);
      return loadAndSave(test).catch(function (e) { if (test.m3u !== was) Store.forgetFile(test.m3u); throw e; }).then(function (data) {
        Object.assign(p, test);
        if (was !== p.m3u) Store.forgetFile(was);
        if (p.id === Store.settings.active) App.switchPlaylist(p.id);
        else if (Library.otherIds().indexOf(p.id) >= 0) App.reopenOther(p.id);
        if (file && +a.added > 0) return { msg: MJ(MN(+a.added, 'Added {n} channel from the file.', 'Added {n} channels from the file.'), '  ', MN(data.channels.length, 'The playlist has {n} channel now.', 'The playlist has {n} channels now.')) };
        if (file) return { msg: MN(data.channels.length, 'The new file works: {n} channel.  Saved.', 'The new file works: {n} channels.  Saved.') };
        return { msg: MN(data.channels.length, 'New login works: {n} channel.  Saved.', 'New login works: {n} channels.  Saved.') };
      });
    },
    deletePlaylist: function (a) {
      var p = find(a.id); if (!p) throw fail('That playlist no longer exists.');
      if (Store.settings.playlists.length < 2) throw fail('This is the only playlist.  Add another one first.');
      var wasActive = p.id === Store.settings.active;
      Store.removePlaylist(p.id);
      if (wasActive) App.switchPlaylist(Store.settings.active); else App.playlistsChanged();
      return { msg: M('Deleted "{x}"', { x: p.name || M('playlist') }) };
    },
    // Off instead of deleted: kept with its login and edits, left out until it is turned on again.
    playlistOff: function (a) {
      var p = find(a.id); if (!p) throw fail('That playlist no longer exists.');
      if (a.off === false) { delete p.off; Store.upsertPlaylist(p); App.playlistsChanged(); return { msg: M('"{x}" is on again', { x: p.name || M('Playlist') }) }; }
      var next = Store.settings.playlists.filter(function (x) { return x.id !== p.id && !x.off; })[0];
      if (!next) throw fail('This is the only playlist that is on.  Turn another one on, or add one, first.');
      p.off = true; Store.upsertPlaylist(p);
      if (p.id === Store.settings.active) { App.switchPlaylist(next.id); return { msg: M('"{x}" is off.  The TV now uses "{y}".', { x: p.name || M('Playlist'), y: next.name || M('the next playlist') }) }; }
      App.playlistsChanged();
      return { msg: M('"{x}" is off', { x: p.name || M('Playlist') }) };
    },
    usePlaylist: function (a) {
      var p = find(a.id); if (!p) throw fail('That playlist no longer exists.');
      if (p.off) { delete p.off; Store.upsertPlaylist(p); }
      App.switchPlaylist(p.id);
      // Several playlists on: they are all in use, and this one is now the first.
      return { msg: Store.others().length ? M('"{x}" is now the first playlist', { x: p.name }) : M('The TV is now using "{x}"', { x: p.name }) };
    },
    refreshPlaylist: function () { return App.refresh(true).then(function () { return { msg: MN(Library.count(), 'Channel list reloaded: {n} channel', 'Channel list reloaded: {n} channels') }; }); },
    addEpgSource: function (a) {
      var p = Store.playlist, url = clean(a.url);
      if (!/^https?:\/\//i.test(url)) throw fail('Enter a full http:// or https:// address.');
      if ((p.epgSources || []).some(function (x) { return x.url === url; })) throw fail('That guide source is already in the list.');
      p.epgSources = (p.epgSources || []).concat([{ url: url, offset: +a.offset || 0 }]);
      Store.upsertPlaylist(p);
      return bgGuide(M('Guide source added.'));
    },
    removeEpgSource: function (a) {
      var p = Store.playlist, i = +a.index;
      if (!p.epgSources || !p.epgSources[i]) throw fail('That guide source no longer exists.');
      p.epgSources.splice(i, 1); Store.upsertPlaylist(p);
      return bgGuide(M('Guide source removed.'));
    },
    moveEpgSource: function (a) {
      var p = Store.playlist, i = +a.index, j = i + (+a.dir || 0), l = p.epgSources || [];
      if (!l[i] || !l[j]) throw fail('Cannot move that guide source.');
      var t = l[i]; l[i] = l[j]; l[j] = t; Store.upsertPlaylist(p);
      return bgGuide(M('Guide sources reordered.'));
    },
    setProviderGuide: function (a) {
      var p = Store.playlist; if (['short', 'xmltv', 'off'].indexOf(a.mode) < 0) throw new Error('bad mode');
      p.providerEpg = a.mode; Store.upsertPlaylist(p);
      return bgGuide({ short: M('Provider guide set to per channel.'), xmltv: M('Provider guide set to the full XMLTV file.'), off: M('Provider guide switched off.') }[a.mode]);
    },
    reloadGuide: function () { return bgGuide(M('Reloading the guide.')); },
    setPublicGuide: function (a) {
      var p = Store.playlist, patch = {};
      if (typeof a.on === 'boolean') patch.on = a.on;
      if (Array.isArray(a.cc)) patch.cc = a.cc.map(PubEpg.code).filter(PubEpg.supported).slice(0, 8);
      PubEpg.set(p, patch); Store.upsertPlaylist(p);
      if (a.again) Epg.pubAgain(); else Epg.refresh(Library, false);
      lastSig = '';
      var cf = PubEpg.conf(p);
      return { msg: !cf.on ? M('Public guide fill-in is off.') : a.again ? M('Looking in the public guides again.') : cf.cc.length ? M('Public guide fill-in is on for {x}.', { x: cf.cc.map(PubEpg.name).join(', ') }) : M('Public guide fill-in is on, countries picked automatically.') };
    },
    testEpgSource: function (a) {
      var url = clean(a.url);
      if (!/^https?:\/\//i.test(url)) throw fail('Enter a full http:// or https:// address.');
      var t0 = Date.now();
      // Through the helper the guide arrives unzipped, whatever its compression.
      var viaHelper = Net.active;
      // A server that accepts the connection and then goes silent can leave read() pending
      // forever on some TVs' older browser engines.  race() is what actually guarantees giving
      // up -- cancel()/abort() are only best-effort cleanup, since some TVs' 2016-era Streams
      // implementation may not honor either on a pending read.
      var IDLE_MS = 20000, ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, rd = null, idle, giveUp, timedOut = false;
      function hangUp() {
        timedOut = true;
        if (ctl) { try { ctl.abort(); } catch (e) {} } else if (rd) { try { rd.cancel(); } catch (e) {} }
        if (giveUp) giveUp(fail('No data for {n} s.  Check the address and that the server is reachable.', { n: IDLE_MS / 1000 }));
      }
      function race(p) {
        clearTimeout(idle);
        var waited = new Promise(function (_, rej) { giveUp = rej; idle = setTimeout(hangUp, IDLE_MS); });
        return Promise.race([p, waited]);
      }
      var size = 0, gz = false, noGzMsg = null;
      return race(fetch(Net.wrap(url, viaHelper ? { unzip: 't' + Date.now().toString(36) } : null), Object.assign({ cache: 'no-store' }, ctl ? { signal: ctl.signal } : null))).then(function (r) {
        if (!r.ok) throw fail('The server answered {n}.  Check the address.', { n: r.status });
        var how = r.headers.get('x-unzipped') || '';
        size = +(r.headers.get('x-raw-length') || r.headers.get('content-length')) || 0; gz = !!how || /\.gz($|\?)/.test(url);
        if (!viaHelper && gz && typeof DecompressionStream === 'undefined') { clearTimeout(idle); try { r.body.cancel(); } catch (e) {} noGzMsg = true; return ''; }
        var body = !viaHelper && gz ? r.body.pipeThrough(new DecompressionStream('gzip')) : r.body, dec = new TextDecoder(), txt = '';
        rd = body.getReader();
        function step() {
          return race(rd.read()).then(function (x) {
            if (x.done) { if (timedOut) throw fail('No data for {n} s.  Check the address and that the server is reachable.', { n: IDLE_MS / 1000 }); return txt; }
            txt += dec.decode(x.value, { stream: true });
            if (txt.length > 400000) { try { rd.cancel(); } catch (e) {} return txt; }
            return step();
          });
        }
        return step();
      }).then(function (txt) {
        clearTimeout(idle);
        if (noGzMsg) return { msg: M('Reachable, but this TV can only unzip .gz guides through the network helper.  Set Settings > Playback > Connection to Automatic, or use the plain .xml address.'), data: { ok: true, size: size, gz: true, noGz: true } };
        if (!/<tv[\s>]/.test(txt) && !/<channel\b/.test(txt)) throw fail('That address does not return an XMLTV guide.');
        var ch = (txt.match(/<channel\b/g) || []).length, ms = Date.now() - t0;
        return { msg: size ? M(gz ? 'Works.  {x} MB zipped, answered in {y} s.' : 'Works.  {x} MB, answered in {y} s.', { x: (size / 1048576).toFixed(1), y: (ms / 1000).toFixed(1) }) : M('Works.  Answered in {y} s.', { y: (ms / 1000).toFixed(1) }), data: { ok: true, size: size, gz: gz, channelsSeen: ch } };
      }, function (e) {
        clearTimeout(idle);
        throw timedOut ? fail('No data for {n} s.  Check the address and that the server is reachable.', { n: IDLE_MS / 1000 }) : e;
      });
    },
    listDrafts: function () {
      return draftQ.then(function () { return drafts(); }).then(function (l) {
        summarize(l);
        return { msg: MN(l.length, '{n} draft version', '{n} draft versions'), data: { bytes: bytes(l), list: l.map(function (x) { return { id: x.id, at: x.at, started: x.started, kind: x.kind, name: x.name, label: x.label, changes: x.changes, size: x.size, sent: !!x.sent }; }) } };
      });
    },
    getDraft: function (a) {
      return draftQ.then(function () { return drafts(); }).then(function (l) {
        var x = l.filter(function (y) { return y.id === a.id; })[0];
        if (!x) throw fail('That draft version no longer exists.');
        return Store.bigGet(stateKey(null, x.id)).then(function (state) {
          if (typeof state !== 'string') throw fail('That draft version could not be read.');
          return { msg: M('Draft version'), data: { id: x.id, at: x.at, state: state, changes: x.changes, label: x.label } };
        });
      });
    },
    deleteDraft: function (a) {
      draftQ = draftQ.then(function () { return drafts(); }).then(function (l) {
        l = l.filter(function (x) { return x.id !== a.id; });
        return Store.bigSet(draftKey(), l).then(function () { Store.bigSet(stateKey(null, a.id), null); summarize(l); });
      });
      return draftQ.then(function () { return { msg: M('Draft version deleted') }; });
    },
    // A subtitle file from the web editor's Overview (its text, read in the browser): a track on what plays now.
    subFile: function (a) {
      var text = String(a.text || '');
      if (!text.trim()) throw fail('That file is empty.');
      if (text.length > 3 * 1048576) throw fail('That file is too big for subtitles (3 MB at most).');
      var r = Subs.fromAfar(String(a.name || 'Subtitles.srt').slice(0, 200), text, I18n.t('the web editor'));
      return { msg: 'On the TV: ' + r.label + ', ' + r.lines + ' lines' };
    },
    listSnaps: function () { return snapList().then(function (l) { return { msg: MN(l.length, '{n} restore point', '{n} restore points'), data: l }; }); },
    makeSnap: function (a) { return snap('named', clean(a.name) || 'Restore point').then(function (s) { return { msg: M('Restore point "{x}" saved on the TV', { x: s.name }), data: { id: s.id } }; }); },
    deleteSnap: function (a) {
      return snaps().then(function (l) { var n = l.filter(function (x) { return x.id !== a.id; }); return Store.bigSet(snapKey(), n).then(function () { return { msg: M('Restore point deleted') }; }); });
    },
    restoreSnap: function (a) {
      return snaps().then(function (l) {
        var s = l.filter(function (x) { return x.id === a.id; })[0];
        if (!s) throw fail('That restore point no longer exists.');
        return snap('auto', 'Before restoring "' + s.name + '"').then(function () {
          writeEdits(s.data.edits || {}, s.data.names);
          Log.info('webedit', 'Restored "' + s.name + '" from ' + new Date(s.at).toISOString() + (s.pls && s.pls.length > 1 ? ' (' + s.pls.length + ' playlists)' : ''));
          U.toast(I18n.t('Restored "{x}"', { x: s.name }));
          // A playlist the point covers that is off now keeps its own edits (blend).
          var cov = coverOf(s.data.names), off = cov ? Object.keys(cov).filter(function (id) { var q = id && Store.byId(id); return q && q.off; }).map(function (id) { return Store.byId(id).name || 'a playlist'; }) : [];
          return push(true).then(function () { return { msg: MJ(M('Restored "{x}".  The TV is using it now.', { x: s.name }), off.length ? '  ' : '', !off.length ? '' : off.length > 1 ? M('{x} are off, so their part was not restored.', { x: off.join(', ') }) : M('{x} is off, so its part was not restored.', { x: off[0] })) }; });
        });
      });
    },
    // The editor's checklist ticks "Download a backup" from this (any phone or computer, any time).
    backup: function () {
      return Backup.create().then(function (b) {
        Store.settings.lastBackup = Date.now(); Store.saveSettings(); lastSig = '';
        // Playlist files too big for it (or unreadable): said, so they can be sent again after a restore.
        var left = b.filesLeft ? MJ('  ', M('Not in it: the file of {x}.  Keep that file to send it again after restoring.', { x: b.filesLeft.join(', ') })) : '';
        return { msg: MJ(M('Backup ready'), left), data: b };
      });
    },
    restore: function (a) {
      activity('Restoring your backup…');
      return Backup.restore(a.data).then(function (info) {
        activity('Backup restored: ' + info.playlists + ' playlist' + (info.playlists === 1 ? '' : 's') + '.  TiviBro is restarting…', 'ok');
        setTimeout(function () { location.reload(); }, 1500);
        return { msg: MN(info.playlists, 'Restored {n} playlist.  The TV is restarting TiviBro.', 'Restored {n} playlists.  The TV is restarting TiviBro.') };
      });
    }
  };
  // Guide loads can take minutes.  Start them and answer right away; progress reaches the
  // browser on its own (see sendProgress), so the editor never sits on a silent spinner.
  function bgGuide(m) {
    Epg.refresh(Library, true).catch(function (e) { Log.warn('webedit', 'Guide load failed: ' + (e && e.message)); }).then(function () { lastSig = ''; });
    return { msg: Epg.xml ? M('{x}  Loading the guide now.', { x: m }) : m, data: { loading: Epg.xml } };
  }
  var progT = 0, progLast = 0;
  function sendProgress(p, force) {
    if (!on) return;
    clearTimeout(progT);
    var wait = force || !p.active ? 0 : Math.max(0, 900 - (Date.now() - progLast));
    progT = setTimeout(function () { progLast = Date.now(); call('/editor/progress', p).catch(function () {}); }, wait);
  }
  if (typeof Epg !== 'undefined' && Epg.onProgress) Epg.onProgress(function (p) { sendProgress(p); });

  /* Runs the commands the web editor or phone sent (add a playlist, restore and the rest), one after the other, each
     once. */
  function runCommands(cmds) {
    var chain = Promise.resolve();
    (cmds || []).forEach(function (c) {
      if (c.id <= lastCmd) return;
      lastCmd = c.id;
      chain = chain.then(function () {
        Log.info('webedit', 'Running "' + c.type + '" from the web editor');
        Log.state('editor', 'running "' + c.type + '" from the web editor');
        var fn = RUN[c.type], seen = Log.lines().length, lang = (c.args || {}).lang;
        // In the editor's language (args.lang): what the action builds right away (its message, a Settings page).
        return Promise.resolve().then(function () { if (!fn) throw new Error('Unknown action ' + c.type); return need(lang); })
          .then(function () { return inLang(lang, function () { return fn(c.args || {}); }); })
          .then(function (r) { return call('/editor/result', { id: c.id, ok: true, msg: sayIn(r && r.msg, lang), data: r && r.data }); },
            function (e) {
              Log.warn('webedit', '"' + c.type + '" failed: ' + (e && e.message));
              if (c.type === 'addPlaylist' || c.type === 'restore') activity(I18n.t('That didn\'t work: {x}  Fix it on your phone or computer and send it again.', { x: String((e && e.message) || 'it failed').replace(/([^.!?])$/, '$1.') }), 'err');
              // Adding a playlist: what the TV tried, for the "What the TV tried" box (issue #87).
              var tried = c.type === 'addPlaylist' ? triedLog(seen) : null;
              return call('/editor/result', { id: c.id, ok: false, msg: (e && sayIn(e, lang)) || 'failed', data: tried ? { log: tried } : undefined }); })
          .then(function () { lastSig = ''; Log.state('editor', ''); });
      });
    });
    return chain;
  }

  // The log lines about logging in and loading since a command started: masked, the last 20.
  function triedLog(from) {
    var l = Log.lines().slice(from).filter(function (x) { return /^\S+\s+(?:WARN|ERROR|debug)?\s*(?:xc|m3u|http|stalker|app|net|source)\b/.test(x.replace(/^\s+/, '')); });
    return l.slice(-20).map(function (x) { return Log.redact ? Log.redact(x) : x; });
  }
  var busyAt = 0;
  /* Looks that failed in a row (the network helper stopped, issue #153: one every 2 seconds for hours, each in the
     log): wait longer after each, up to a minute, and say so in the log the first time and then every 20th. */
  var fails = 0, quietUntil = 0;
  function failed(e) {
    fails++;
    quietUntil = Date.now() + Math.min(60000, 2000 * Math.pow(2, Math.min(fails, 5)));
    if (fails === 1 || fails % 20 === 0) Log.warn('webedit', 'Editor check failed' + (fails > 1 ? ' (' + fails + ' times in a row)' : '') + ': ' + e.message);
  }
  /* Every 2 seconds while the editor is on: brings in what the editor sent (a draft, its edits, commands from the
     page), pushes the TV's own changes out, and reads whether the editor still runs and who has it open. */
  function tick() {
    if (Date.now() < quietUntil) return;
    // Something in the last look still hasn't finished after 3 minutes (a stored draft or backup that
    // never answered): look again rather than stop for good (issue #50).
    if (busy && Date.now() - busyAt > 180000) { Log.warn('webedit', 'The last look at the editor never finished; looking again'); busy = false; }
    if (!on || busy) return;
    busy = true; busyAt = Date.now();
    call('/editor/pending?since=' + appliedRev + '&csince=' + lastCmd + '&dsince=' + lastDraft).then(function (j) {
      var next = j.draft && j.draft.seq > lastDraft ? saveDraft(j.draft).then(function () { lastDraft = j.draft.seq; }) : Promise.resolve();
      next = next.then(function () { return !j.none && j.rev > appliedRev ? apply(j) : null; });
      return next.then(function () { return runCommands(j.commands); }).then(function () { return push(false); });
    }).then(function () { return call('/editor/status'); }).then(function (s) {
      var before = status && status.clients;
      status = s;
      if (!s.running && on) { on = false; clearInterval(timer); U.toast(I18n.t('The web editor stopped')); }
      if (onStatus && (before !== s.clients || !s.running)) onStatus(s);
      if (fails) { Log.info('webedit', 'Editor checks work again after ' + fails + ' failed'); fails = 0; quietUntil = 0; }
    }).catch(failed)
      .then(function () { busy = false; });
  }

  function begin(s) {
    status = s; on = true; lastSig = ''; sentChans = null;
    lastDraft = Math.max(lastDraft, s.draftAck || 0);
    if (Epg.progress && Epg.progress.phase) sendProgress(Epg.progress, true);
    clearInterval(timer); timer = setInterval(tick, 2000);
    // Something hidden, renamed or moved on the TV (or from the phone): to the editor in half a second, not
    // at the next look, so a page open there brings it in before its own changes go out.
    var seenRev = Store.editsRev;
    clearInterval(begin.fast); begin.fast = setInterval(function () {
      if (!on) { clearInterval(begin.fast); return; }
      if (busy || Store.editsRev === seenRev) return;
      seenRev = Store.editsRev; busy = true; busyAt = Date.now();
      push(false).then(function () { busy = false; }, function () { busy = false; });
    }, 500);
    return loadDraftInfo().catch(function () {}).then(function () { return push(true); }).then(function () { return s; });
  }
  // One start at a time: the first screen, the phone app and a resume can all ask at once.
  var starting = null;
  function start() {
    if (starting) return starting;
    starting = call('/editor/start', { port: port(), password: password() }).then(function (s) {
      starting = null;
      Log.info('webedit', 'Web editor on port ' + s.port + ' at ' + (s.ips || []).join(', '));
      // Saves from an earlier editor session are not ours to apply.
      appliedRev = Math.max(appliedRev, s.pendingRev || 0);
      return begin(s);
    }, function (e) { starting = null; Log.warn('webedit', 'Web editor could not start: ' + e.message); throw e; });
    return starting;
  }
  /* After a reload (restore restarts the page), carry on if the helper still runs the editor.  With Keep it on
     (Settings > Phone app and web editor, editorKeep, #365) it starts again by itself when TiviBro starts, after an
     update too, with the same password. */
  function resume() {
    if (!base()) return;
    call('/editor/status').then(function (s) {
      if (!s.running) { if (Store.settings.editorKeep) start().catch(function () {}); return; }
      appliedRev = s.appliedRev || s.pendingRev || 0;
      return call('/editor/pending?since=0&csince=0').then(function (j) { (j.commands || []).forEach(function (c) { lastCmd = Math.max(lastCmd, c.id); }); }).then(function () {
        Log.info('webedit', 'Web editor still running on port ' + s.port + '; picked it back up');
        return begin(s);
      });
    }).catch(function () {});
  }
  function stop() {
    on = false; clearInterval(timer);
    return call('/editor/stop', {}).then(function (s) { status = s; Log.info('webedit', 'Web editor stopped'); return s; }, function () { status = null; });
  }
  function restart() { return on ? stop().then(start) : Promise.resolve(status); }
  function newPassword() { Store.settings.editorPass = generate(); Store.saveSettings(); return restart(); }

  /* The QR code and address for a phone or computer (first screen, setup from a computer, the set-up
     tour).  The code opens the editor already signed in, on page (Smart clean-up: 'tools'; empty for
     the start page, which on a fresh TV is the welcome page for adding a playlist or restoring). */
  /* What the phone or computer just asked the TV to do, shown on every QR code screen, so whoever is
     in front of the TV sees it working (or why it didn't) without looking at the phone (issue #8). */
  var act = null, banner = null;
  function activity(text, kind) {
    act = text ? { text: text, kind: kind || 'busy', at: Date.now() } : null;
    if (onStatus) try { onStatus(status); } catch (e) {}
    showBanner();
  }
  /* A big banner along the bottom of the screen, readable from across the room on a small TV, while a
     QR code screen is up (the first screen and the set-up form, Set up from a phone or computer, Edit on phone). */
  function showBanner() {
    if (!banner) { banner = U.el('div', 'join-banner hidden'); banner.setAttribute('role', 'status'); document.body.appendChild(banner);
      // Someone using the TV's remote has moved on: the banner stops covering the screen (a busy one stays).
      var away = function () { if (act && act.kind !== 'busy' && banner.className.indexOf('hidden') < 0) { act = null; showBanner(); } };
      document.addEventListener('keydown', away, true); document.addEventListener('mousedown', away, true); }
    // The first screen (welcome.js) counts too: a phone or computer may already be setting the TV up from there.
    var qr = [].slice.call(document.querySelectorAll('.join-qr, .welcome-list')).some(function (q) { return q.offsetParent !== null; });
    var on = act && qr && Date.now() - act.at < 10 * 60000;
    banner.className = 'join-banner ' + (on ? act.kind : 'hidden');
    if (on && banner.textContent !== act.text) banner.textContent = act.text;
    clearTimeout(showBanner.t);
    if (on) showBanner.t = setTimeout(showBanner, 1000);      // goes away by itself when the QR screen does
  }
  function drawJoin(qr, txt, page, s, waiting, connected) {
    qr.innerHTML = ''; txt.innerHTML = '';
    var addrs = status && status.ips && status.ips.length ? status.ips.map(function (ip) { return 'http://' + ip + ':' + status.port; }) : [];
    if (!addrs.length) { txt.appendChild(U.el('div', 'msg err', I18n.t('No network address found.  Check that the TV is connected to your network.'))); return; }
    try {
      var q = qrcode(0, 'M'); q.addData(addrs[0] + '/#k=' + password() + (page ? '/' + page : '')); q.make();
      qr.innerHTML = q.createSvgTag({ cellSize: 9, margin: 2, scalable: true });
    } catch (e) { Log.warn('webedit', 'QR code: ' + e.message); }
    txt.appendChild(U.el('div', 'remote-l', I18n.t('Address')));
    addrs.forEach(function (a) { txt.appendChild(U.el('div', 'remote-v', a.replace(/^http:\/\//, ''))); });
    txt.appendChild(U.el('div', 'remote-l', I18n.t('Password')));
    txt.appendChild(U.el('div', 'remote-v', password()));
    txt.appendChild(U.el('div', 'remote-s', s && s.clients ? connected : waiting));
    setTimeout(showBanner, 0);
  }

  /* "Edit on a phone or computer" from anywhere (side menu, hold OK on a group, a remote button):
     starts the editor if it is off and shows its QR code.  It keeps running after Done. */
  function showJoin(page, after, opts) {
    opts = opts || {};
    Parental.gate('settings', null, function () {
      var body = U.el('div', 'edit-join'), qr = U.el('div', 'join-qr'), txt = U.el('div', 'join-txt'), wasOn = on;
      body.appendChild(qr); body.appendChild(txt);
      txt.appendChild(U.el('div', 'remote-s', I18n.t('Starting the editor…')));
      var lead = U.el('p', 'edit-join-lead', opts.lead || (I18n.t('Scan the code with your phone\'s camera, or open the address on a computer on the same network.  Rename, hide, sort and clean up with a real keyboard; changes show up here as you send them.') + (/alpha|beta/i.test(TIVIBRO_VERSION) ? '  ' + I18n.t('Pairing the TiviBro app is different: Settings > Phone app and web editor > Pair the TiviBro app.') : '')));
      var wrap = U.el('div'); wrap.appendChild(lead); wrap.appendChild(body);
      function show(s) { if (!wrap.parentNode) return; drawJoin(qr, txt, page || '', s, I18n.t('Waiting for a phone or computer…'), I18n.t('Connected.  The editor keeps running until you turn it off or close TiviBro.')); }
      // keepOn: the screen underneath needs the editor (the first screen's own QR code), so no Turn off.
      var btns = [{ label: I18n.t('Done') }];
      if (!opts.keepOn) btns.push({ label: I18n.t('Turn the editor off'), action: function () { stop().then(function () { U.toast(I18n.t('Web editor is off')); if (after) after(); }); } });
      UI.panel(opts.title || I18n.t('Web editor in a browser'), wrap, btns);
      var prev = onStatus;
      UI.onClose = function () { if (onStatus === show) onStatus = prev; if (after) after(); };
      onStatus = show;
      (on ? Promise.resolve(status) : start()).then(function (s) { show(s); if (!wasOn) Log.info('webedit', 'Started from the shortcut'); }, function (e) { txt.innerHTML = ''; txt.appendChild(U.el('div', 'msg err', e.message)); });
    });
  }

  var exports = {
    showJoin: showJoin,
    drawJoin: drawJoin,
    start: start, stop: stop, restart: restart, resume: resume, newPassword: newPassword, password: password, port: port, PORTS: PORTS, newRandomPort: newRandomPort,
    snap: function (name) { return snap('named', name); },
    get on() { return on; }, get status() { return status; },
    set onStatus(fn) { onStatus = fn; },
    addresses: function () { return status && status.ips && status.ips.length ? status.ips.map(function (ip) { return 'http://' + ip + ':' + status.port; }) : []; },
    // The phone app runs the same actions (adding a playlist from a shared link), with the same banner.
    run: function (type, args) {
      var seen = Log.lines().length;
      return Promise.resolve().then(function () { if (!RUN[type]) throw new Error('Unknown action ' + type); return RUN[type](args || {}); })
        .then(function (r) { return { msg: r && r.msg }; }, function (e) {
          // The phone app's Add a playlist: what the TV tried, like the web editor's (issue #87).
          if (type === 'addPlaylist' && e && typeof e === 'object') e.tried = triedLog(seen);
          if (type === 'addPlaylist' || type === 'restore') activity(I18n.t('That didn\'t work: {x}  Fix it on your phone and send it again.', { x: String((e && e.message) || 'it failed').replace(/([^.!?])$/, '$1.') }), 'err');
          throw e;
        });
    },
    // The same, with the data too (the phone app's restore points and reminders).
    runData: function (type, args) { return Promise.resolve().then(function () { if (!RUN[type]) throw new Error('Unknown action ' + type); return RUN[type](args || {}); }); },
    _testEpgSource: function (a) { return RUN.testEpgSource(a); }   // test hook only
  };
  return exports;

})();

/* Backup and restore of everything TiviBro keeps: settings, every playlist (with its login),
   and each playlist's groups, favorites, hidden items, renames and guide assignments, the playlists sent as
   files (gzipped, up to FILES_MAX in all), and the accounts and services kept apart from the settings (ACCOUNTS:
   My media's libraries with their logins, Google Drive and Dropbox among them, Trakt, the TMDB token, where each
   movie stopped and what was watched; the Plex and Jellyfin sign-ins; OpenSubtitles).  Every way a backup leaves
   the TV is encrypted (the web editor's passphrase, a USB drive's, the phone app's own store), and a backup moves to
   another TV or box as a whole: users expect a full restore.  Channel lists and the guide are not included; they
   reload from the provider, and My media's library is found again by a scan. */
var Backup = (function () {
  'use strict';
  var KEEP_LOCAL = ['editorPass', 'editorPort', 'editorPortRandom', 'keyAliases', 'lastBackup', 'sawPointer', 'sawInfo', 'sawColors', 'sawKeys'];   // belong to this TV, not the backup
  /* Kept in localStorage under their own keys, out of the settings so problem reports (which carry the settings)
     never hold these logins: mediastore.js, plex.js, jellyfin.js, subs.js.  Each restored whole, but for the
     Plex and Jellyfin client id (cid), which names this TV or box to the server and stays its own. */
  var ACCOUNTS = ['tivibro.media', 'tivibro.plex', 'tivibro.jellyfin', 'tivibro.subs',
    // ...and the choices kept beside them: Plex's and Jellyfin's views (plexkit.js), My media's sort and section,
    // the sound and subtitle picked for each title (subs.js).
    'tivibro.plexView', 'tivibro.jellyfinView', 'tivibro.gridSort', 'tivibro.mediaSection', 'tivibro.audioMemo', 'tivibro.subsMemo'],
    OWN_ID = { 'tivibro.plex': 'cid', 'tivibro.jellyfin': 'cid' };
  /* Settings of the device itself, kept as they are here when the backup comes from the other kind of device (an LG
     TV's backup on an Android box, or the other way): the remote's (a Magic Remote's buttons, colour buttons above
     all, aren't on a box's remote; keyAliases, the learned buttons, is this device's always: KEEP_LOCAL), and the
     box's own player's, which an LG TV doesn't have. */
  var REMOTE = ['keymap', 'remoteKind', 'remoteProfile', 'boxPlayer', 'boxMatchRate', 'boxRate', 'boxRateWait', 'boxDecoder', 'boxTunnel', 'boxPass', 'boxStereo', 'boxBuffer', 'bootOpen'];
  function platform() { return typeof Platform !== 'undefined' && Platform.android ? 'android' : 'webos'; }
  var FILE = /^tivibro-file:[a-f0-9]{16}$/;   // a playlist sent as a file (Store.isFile)
  var FILES_MAX = 12 * 1024 * 1024;   // gzipped and in base64: a sealed backup must still fit the restore's 25 MB

  /* The playlists sent as files (service/m3ufiles.js), packed by the helper: { files: { address: gzip base64 },
     left: names of the playlists whose file didn't fit or couldn't be read }.  Nothing when the helper is away. */
  function packFiles(pls) {
    var out = { files: {}, left: [] }, size = 0;
    var list = pls.filter(function (p) { return FILE.test(p.m3u || ''); });
    return list.reduce(function (chain, p) {
      return chain.then(function () {
        if (out.files[p.m3u]) return;
        var r = Store.fileCall('/live/file-pack', { u: p.m3u });
        if (!r) { out.left.push(p.name || 'Playlist'); return; }
        return r.then(function (j) {
          if (!j || !j.gz || size + j.gz.length > FILES_MAX) { out.left.push(p.name || 'Playlist'); return; }
          size += j.gz.length; out.files[p.m3u] = j.gz;
        }, function () { out.left.push(p.name || 'Playlist'); });
      });
    }, Promise.resolve()).then(function () { return out; });
  }
  // A backup's playlist files put back on this TV under their own addresses, before its settings are used.
  function unpackFiles(files) {
    return Promise.all(Object.keys(files || {}).map(function (u) {
      var r = FILE.test(u) && Store.fileCall('/live/file-unpack', { u: u, gz: files[u] });
      if (!r) return null;
      return r.then(function (j) { if (j && j.error) Log.warn('backup', 'Playlist file not put back: ' + j.error); }, function () { Log.warn('backup', 'Playlist file not put back'); });
    }));
  }

  // Everything needed to rebuild this setup on a fresh TV: settings, every playlist with its login,
  // each playlist's edits, and each playlist's restore points.  The helper encrypts it before it
  // leaves the TV (service/editor.js), so logins never cross the network in the clear.
  function create() {
    var s = JSON.parse(JSON.stringify(Store.settings)), edits = {}, snaps = {};
    // Each playlist's edits as its own file holds them (several playlists on: Store keeps them merged).
    s.playlists.forEach(function (p) {
      try { edits[p.id] = Store.fileEdits(p.id); } catch (e) { edits[p.id] = null; }
    });
    KEEP_LOCAL.forEach(function (k) { delete s[k]; });
    return Promise.all(s.playlists.map(function (p) {
      return Store.bigGet('snaps:' + p.id).then(function (l) { if (Array.isArray(l) && l.length) snaps[p.id] = l; }, function () {});
    })).then(function () { return packFiles(s.playlists); }).then(function (f) {
      var b = { app: 'TiviBro', kind: 'backup', format: 2, version: TIVIBRO_VERSION, platform: platform(), created: new Date().toISOString(), settings: s, edits: edits, snaps: snaps, accounts: accounts() };
      if (Object.keys(f.files).length) b.files = f.files;
      if (f.left.length) { b.filesLeft = f.left; Log.warn('backup', f.left.length + ' playlist file(s) left out of the backup'); }
      // Recording rules, the network share and recordings still to come: the helper keeps them, not the settings.
      if (typeof Record === 'undefined' || !Record.backupPart) return b;
      return Record.backupPart().then(function (r) {
        if (r && ((r.rules && r.rules.length) || r.target || (r.upcoming && r.upcoming.length))) b.recording = r;
        return b;
      });
    });
  }
  // ACCOUNTS as they are on this TV: { key: the stored text }, those that hold anything.
  function accounts() {
    var out = {};
    ACCOUNTS.forEach(function (k) { try { var v = localStorage.getItem(k); if (v && v !== '{}' && v !== 'null') out[k] = v; } catch (e) {} });
    return out;
  }
  /* The backup's accounts in place of this TV's (a backup without them, from before, leaves this TV's alone).  The
     client id that names this TV to Plex or Jellyfin stays this TV's (OWN_ID); without one here, a new one is made. */
  function restoreAccounts(a) {
    var n = 0;
    ACCOUNTS.forEach(function (k) {
      var v = a && a[k];
      if (typeof v !== 'string' || !v) return;
      var own = OWN_ID[k];
      if (own) {
        try {
          var o = JSON.parse(v), mine = (JSON.parse(localStorage.getItem(k) || 'null') || {})[own];
          if (mine) o[own] = mine; else delete o[own];
          v = JSON.stringify(o);
        } catch (e) { return; }
      }
      try { localStorage.setItem(k, v); n++; } catch (e) { Log.warn('backup', 'Could not restore ' + k + ': ' + e.message); }
    });
    return n;
  }
  function check(b) {
    if (!b || b.app !== 'TiviBro' || b.kind !== 'backup') throw new Error('This is not a TiviBro backup file.');
    if (!b.settings || !Array.isArray(b.settings.playlists)) throw new Error('The backup has no playlists.');
    return b;
  }
  function restore(b) {
    check(b);
    return unpackFiles(b.files).then(function () { return restoreSettings(b); });
  }
  // The backup's settings, edits and restore points in place of this TV's (TiviBro restarts after).
  function restoreSettings(b) {
    Store.freeze();
    var cur = Store.settings, next = JSON.parse(JSON.stringify(b.settings));
    KEEP_LOCAL.forEach(function (k) { if (cur[k] != null) next[k] = cur[k]; });
    // A backup from the other kind of device (one without a platform is an LG TV's): this device's remote stays.
    var other = (b.platform || 'webos') !== platform();
    if (other) REMOTE.forEach(function (k) { if (cur[k] !== undefined) next[k] = cur[k]; else delete next[k]; });
    if (!next.playlists.some(function (p) { return p.id === next.active; })) next.active = next.playlists[0] ? next.playlists[0].id : '';
    // Old edits for playlists that are not in the backup are left alone; the backup's replace the rest.
    Object.keys(b.edits || {}).forEach(function (id) { if (b.edits[id]) localStorage.setItem('tivibro.edits.' + id, JSON.stringify(b.edits[id])); });
    localStorage.setItem('tivibro.settings', JSON.stringify(next));
    var acc = restoreAccounts(b.accounts);
    Log.info('backup', 'Restored a backup from ' + b.created + ' with ' + next.playlists.length + ' playlist(s)' + (other ? ' (from ' + (b.platform || 'webos') + ': this device\'s remote and player settings kept)' : '') + (acc ? ' and ' + acc + ' account and service record(s) (My media, Plex, Jellyfin, OpenSubtitles and their choices)' : ''));
    var snaps = b.snaps || {};
    // The backup's recording rules, share and recordings to come, to the helper (a backup from before has none).
    var rec = b.recording && typeof Record !== 'undefined' && Record.restorePart
      ? Record.restorePart(b.recording).catch(function (e) { Log.warn('backup', 'Recording rules not put back: ' + e.message); }) : null;
    return Promise.all(Object.keys(snaps).map(function (id) { return Array.isArray(snaps[id]) ? Store.bigSet('snaps:' + id, snaps[id]).catch(function () {}) : null; }).concat([rec]))
      .then(function () { return { playlists: next.playlists.length, accounts: acc }; });
  }
  return { create: create, restore: restore, check: check };
})();
