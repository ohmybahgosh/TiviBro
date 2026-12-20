/* Plex: sign in with a code (plex.tv/link), pick servers and libraries, and talk to them.  Calls go through the
   helper (service/plex.js); the sign-in is kept here (localStorage 'tivibro.plex', out of logs and problem reports,
   in backups, which are always encrypted: webedit.js Backup).  Nothing Plex shows in the menu, the phone app or the web editor until a server and a
   library are added in Settings > Plex (Plex.added()).  The Plex tab, its rows and playing come from plexview.js.
   Chromium 53-compatible. */
var Plex = (function () {
  'use strict';
  var KEY = 'tivibro.plex', CODE_POLL = 2000;
  var state = read(), pending = null, polling = 0, listeners = [], picking = {};

  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
  function T(s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); }
  function note(lv, m) { if (typeof Log !== 'undefined' && Log[lv]) Log[lv]('plex', m); }
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); if (typeof Settings !== 'undefined' && Settings.live) Settings.live(); }
  function onChange(f) { listeners.push(f); }

  /* This TV's own Plex client id: made once, kept with the sign-in (Plex lists the TV as a device by it). */
  function cid() {
    if (!state.cid) { state.cid = 'tivibro-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); save(); }
    return state.cid;
  }
  /* The name the server shows this player by: one you set, else "TiviBro on" the box's own name (its device name, as
     phones see it) or "TiviBro on LG TV". */
  function tvName() {
    var s = typeof Store !== 'undefined' && Store.settings;
    if (s && s.deviceName) return s.deviceName;
    if (typeof Platform !== 'undefined' && Platform.box) {
      var n = (typeof Phone !== 'undefined' && Phone.status && Phone.status.name) || (typeof Platform !== 'undefined' && Platform.device && Platform.device().model) || 'Android TV';
      return 'TiviBro on ' + n;
    }
    return 'TiviBro on LG TV';
  }

  /* One helper call.  A refused sign-in (error 'login') signs out of plex.tv here, so Settings asks again. */
  function req(q, ms) {
    q.cid = cid(); q.name = tvName();
    return Media.request('plex', q, ms || 25000).then(function (r) {
      if (r && r.error) {
        var e = new Error(message(r.error)); e.kind = r.error;
        // A refused sign-in signs out, except on the Watchlist (Plex's catalogue refuses some Plex Home people).
        if (r.error === 'login' && !q.soft && q.token && q.token === state.token) { note('warn', 'Plex refused the sign-in: signed out'); signOut(true); }
        throw e;
      }
      return r || {};
    });
  }
  function message(kind) {
    return kind === 'login' ? 'Plex signed this TV out.  Sign in again in Settings > Plex.' : kind === 'unreachable' ? 'Plex did not answer.  Check the TV\'s internet connection.' :
      kind === 'pin' ? 'That PIN isn\'t right.' : 'Plex said no to that.';
  }

  function signedIn() { return !!state.token; }
  function user() { return state.user || {}; }
  /* In the menu, the phone app and the web editor only once there's something to show. */
  function added() { return signedIn() && chosen().some(function (s) { return (state.libs && state.libs[s.id] || []).length > 0; }); }

  /* ---------- Signing in: the plex.tv/link code ---------- */
  function pendingCode() { return pending; }
  /* Asks plex.tv for a code and checks every 2 s until it's entered (a new code when one runs out).  draw() is
     called when the code changes so Settings shows it. */
  function connect(draw) {
    cancel();
    var run = ++polling;
    function fresh() {
      return req({ op: 'pin' }).then(function (p) { if (run !== polling) return; pending = { id: p.id, code: p.code, expires: p.expires, url: 'https://plex.tv/link' }; if (draw) draw(); return wait(); });
    }
    function wait() {
      return new Promise(function (ok) { setTimeout(ok, CODE_POLL); }).then(function () {
        if (run !== polling) throw new Error('Stopped.');
        if (Date.now() > pending.expires) return fresh();
        return req({ op: 'poll', id: pending.id }).then(function (r) { return r.token ? signedInWith(r.token) : wait(); }, function (e) { if (e.kind === 'unreachable') return wait(); throw e; });
      });
    }
    return fresh().then(function (u) { pending = null; return u; }, function (e) { if (run === polling) pending = null; throw e; });
  }
  function cancel() { polling++; pending = null; }
  // Signed in: who it is, then the servers (the first owned one that's on is picked for a start).
  function signedInWith(token) {
    state.token = token; save();
    return req({ op: 'user', token: token }).then(function (r) {
      state.user = r.user; save(); note('info', 'Signed in to Plex' + (r.user.pass ? ' (Plex Pass)' : ''));
      return loadServers().then(function () { changed(); return r.user.name; });
    });
  }
  /* Signing out forgets the sign-in, the servers and the libraries; Plex leaves the menu again. */
  function signOut(quiet) {
    var keep = state.cid, kept = state.prefs; state = { cid: keep, prefs: kept }; picking = {}; doorKeys = {}; save();
    if (!quiet) note('info', 'Signed out of Plex');
    changed();
  }

  /* ---------- Servers ---------- */
  function servers() { return state.servers || []; }
  function chosen() { var ids = state.chosen || []; return servers().filter(function (s) { return ids.indexOf(s.id) >= 0; }); }
  function server(id) { for (var i = 0; i < servers().length; i++) if (servers()[i].id === id) return servers()[i]; return null; }
  /* The servers this account can use, kept with how each was last reached.  A first sign-in picks the owned ones. */
  function loadServers() {
    return req({ op: 'servers', token: state.token }).then(function (r) {
      var old = {}; servers().forEach(function (s) { old[s.id] = s; });
      state.servers = r.servers.map(function (s) { var o = old[s.id]; if (o && o.uri) { s.uri = o.uri; s.local = o.local; s.relay = o.relay; } return s; });
      if (!state.chosen) state.chosen = r.servers.filter(function (s) { return s.owned; }).map(function (s) { return s.id; });
      save(); return state.servers;
    });
  }
  function choose(id, on) {
    var ids = (state.chosen || []).filter(function (x) { return x !== id; });
    if (on) ids.push(id);
    state.chosen = ids; save(); changed();
  }
  /* A server's address that answers now: the one that worked last time, checked again only when a call fails
     (reach(id, true)), else the first of its connections that answers (local first, relay last). */
  function reach(id, again) {
    var s = server(id); if (!s) return Promise.reject(new Error('That Plex server is gone from your account.'));
    if (s.uri && !again) return Promise.resolve(s);
    if (picking[id]) return picking[id];
    picking[id] = req({ op: 'pick', server: s }, 30000).then(function (r) {
      picking[id] = null; s.uri = r.uri; s.local = r.local; s.relay = r.relay; save(); return s;
    }, function (e) { picking[id] = null; throw e; });
    return picking[id];
  }
  /* A server that didn't answer even after its connections were looked for again rests for a minute: calls in that
     time fail at once, without asking the network (issue #311: with the server off, the Top 10 lookups made about
     100 calls in 12 seconds, each looking for another way to it and logging two lines).  Said once when it starts. */
  var DOWN_MS = 60000, downUntil = {};
  function downErr(id) { var s = server(id), e = new Error(T('{x} didn\'t answer.  Is it on and online?', { x: s ? s.name : 'Plex' })); e.kind = 'unreachable'; e.resting = true; return e; }
  /* A call to a server (GET unless said).  One failure tries the server's connections again, once; still nothing,
     and the message names the server (it's off, asleep or offline, not the TV).  A call that ran out of time counts
     as a failure too (issue #240: a friend's server's libraries timed out every time; the connection kept from before
     was never looked for again, as only "unreachable" did that). */
  function call(id, path, method) {
    function go(s) { return req({ op: method || 'get', base: s.uri, path: path, token: s.token }); }
    if (downUntil[id] > Date.now()) return Promise.reject(downErr(id));
    return reach(id).then(go).catch(function (e) {
      if (e.kind !== 'unreachable' && !timedOut(e)) throw e;
      if (downUntil[id] > Date.now()) throw downErr(id);       // another call found it down meanwhile
      note('info', 'Plex: looking for another way to the server after ' + (e.kind || 'a request that ran out of time') + ' (' + how(server(id)) + ')');
      return reach(id, true).then(go);
    }).then(function (r) { delete downUntil[id]; return r.data || {}; }, function (e) {
      if (e.resting) throw e;
      if (e.kind === 'unreachable' || timedOut(e)) {
        if (!(downUntil[id] > Date.now())) note('warn', 'Plex: the server didn\'t answer on any of its connections; calls to it rest for a minute (' + how(server(id)) + ')');
        downUntil[id] = Date.now() + DOWN_MS;
      }
      // In the log (and so a report) by what failed, never the server's name or address: the path without its query,
      // and which kind of connection it went by.
      note('warn', 'Plex call failed: ' + (method || 'get').toUpperCase() + ' ' + String(path).split('?')[0] + ' (' + (e.kind || e.message || 'error') + '; ' + how(server(id)) + ')');
      if (e.kind === 'unreachable') { var s = server(id); e.message = T('{x} didn\'t answer.  Is it on and online?', { x: s ? s.name : 'Plex' }); }
      throw e;
    });
  }
  /* A door for pictures and video (service/plex.js): a random key in the link stands for the server and its token,
     since the TV's img and video tags can't send it.  One a server, asked for once. */
  var doorKeys = {};
  // A helper started again has none of the doors: new ones are asked for (Nov 30: 404s on an episode until a reload).
  if (typeof Net !== 'undefined' && Net.onRestart) Net.onRestart(function () { doorKeys = {}; });
  function door(id) {
    if (doorKeys[id]) return doorKeys[id];
    doorKeys[id] = reach(id).then(function (s) { return req({ op: 'door', base: s.uri, token: s.token }); }).then(function (r) { return r.key; }, function (e) { doorKeys[id] = null; throw e; });
    return doorKeys[id];
  }
  function container(j) { return (j && j.MediaContainer) || {}; }
  // A request the TV stopped waiting for (media.js ask), not an answer from the server.
  function timedOut(e) { return /timed out/i.test(String(e && e.message || '')); }
  // The kind of connection a server is reached by, for the log: on this network, over the internet, or Plex's relay.
  function how(s) { return !s || !s.uri ? 'no connection yet' : s.relay ? 'Plex relay' : s.local ? 'local network' : 'internet'; }

  /* ---------- Libraries ---------- */
  /* A server's movie and TV libraries (music and photos aren't shown in TiviBro). */
  function sections(id) {
    return call(id, '/library/sections').then(function (j) {
      return (container(j).Directory || []).filter(function (d) { return d.type === 'movie' || d.type === 'show'; })
        .map(function (d) { return { key: String(d.key), title: d.title, type: d.type, server: id }; });
    });
  }
  function libs(id) { return (state.libs && state.libs[id]) || []; }
  function setLib(id, key, on) {
    var l = libs(id).filter(function (k) { return k !== key; });
    if (on) l.push(key);
    state.libs = state.libs || {}; state.libs[id] = l; save(); changed();
  }
  /* The libraries shown, with their titles as last read (Settings keeps them with the choice). */
  function shownLibraries() { return state.libInfo || []; }
  function rememberLibraries(list) { state.libInfo = list; save(); }

  /* ---------- Plex Home ---------- */
  function homeUsers() { return req({ op: 'home', token: state.token }).then(function (r) { return r.users; }); }
  /* Signing in as another Plex Home person: their own token, so their watched marks and limits apply. */
  function switchUser(uuid, pin) {
    var account = state.accountToken || state.token;
    return req({ op: 'switch', token: account, uuid: uuid, pin: pin }).then(function (r) {
      state.accountToken = account; state.token = r.token; save();
      return req({ op: 'user', token: r.token }).then(function (u) { state.user = u.user; picking = {}; doorKeys = {}; save(); return loadServers(); }).then(function () { changed(); return user().name; });
    });
  }

  /* ---------- TiviBro profiles (profiles.js) ----------
     Each profile watches as its own Plex Home user: switching profile brings back the Plex user it last watched as
     (picked in Settings > Profiles, or switched to in Settings > Plex while in it).  One never set keeps the one in use.
     The tokens stay with the Plex sign-in, like the one in use. */
  function useProfile(from, to) {
    if (!state.token) return;
    var m = state.byProfile || (state.byProfile = {}), n = m[to || ''];
    m[from || ''] = { token: state.token, user: state.user };
    if (!n || !n.token || n.token === state.token) { save(); return; }
    state.token = n.token; state.user = n.user; picking = {}; doorKeys = {}; save();
    loadServers().then(changed, changed);
  }
  function forgetProfile(id) { if (state.byProfile && state.byProfile[id]) { delete state.byProfile[id]; save(); } }
  // The Plex Home person profile [id] watches as (not the profile in use: that's switchUser), with their PIN.
  function userFor(id, uuid, pin) {
    var account = state.accountToken || state.token;
    return req({ op: 'switch', token: account, uuid: uuid, pin: pin }).then(function (r) {
      return req({ op: 'user', token: r.token }).then(function (u) {
        state.accountToken = account;
        (state.byProfile || (state.byProfile = {}))[id || ''] = { token: r.token, user: u.user };
        save();
        return (u.user && u.user.name) || '';
      });
    });
  }
  // The Plex person profile [id] watches as, by name ('' when it follows whoever is in use).
  function userOf(id) { var n = state.byProfile && state.byProfile[id || '']; return (n && n.user && n.user.name) || ''; }

  /* ---------- Watchlist (plex.tv's, the same in every Plex app) ---------- */
  function watchlist() { return req({ op: 'watchlist', token: state.token, act: 'list', soft: true }).then(function (r) { return r.items || []; }); }
  /* A title on or off the Watchlist, by its plex:// guid (its catalogue key is the guid's last part). */
  function watch(guid, on) {
    var key = /^plex:\/\/(movie|show|season|episode)\/([0-9a-f]{24})$/.exec(String(guid || ''));
    if (!key) return Promise.reject(new Error('Plex doesn\'t know this one well enough for the Watchlist.'));
    return req({ op: 'watchlist', token: state.token, act: on ? 'add' : 'remove', key: key[2], soft: true });
  }

  /* ---------- Settings > Plex: this TV's own choices (kept with the sign-in, kept on sign-out) ---------- */
  /* homeQuality and awayQuality: the most the server sends when it converts, in kbps (0: Original, as the file is).
     Original away too: a server elsewhere on a fast line converted a 4K Dolby Vision movie down to 8 Mbps, losing
     Dolby Vision and stuttering while the server worked.
     direct: play a file as it is when the TV can (off: always the server's converter, for files that stutter).
     autoQuality: a far server that keeps running dry steps the quality down by itself (plexpage.js stalled).  Off by default: the quality picked stays. */
  /* topMixed: the "Streaming Top 10s you have" row; topServices: a "Top 10 on X" row each (plextop.js).
     hiddenRows: home rows turned off in Arrange home shelves, by title (Plex's own order otherwise).
     rowOrder: Home's rows in your order, by title (Arrange home shelves); empty is Plex's own.
     posterSize: large, medium or small posters on the Plex tab (Settings > Plex > Browsing).
     watchRow: the Watchlist row on Home (plextop.js).
     stillAfter: Up next asks "Still watching?" instead of counting down after this many episodes in a row (0: never).
     theme: a show's theme music plays on its page (and its seasons' and episodes').
     spoilers: (before) Plex's own Hide spoilers, now the shared noSpoilers (see spoiler()).
     pageTrailer: a movie's trailer plays behind its page: 'off', 'quiet' (no sound) or 'sound'. */
  var PREFS = { posterSize: 'large', rowOrder: [], homeQuality: 0, awayQuality: 0, direct: true, topMixed: true, topServices: [], hiddenRows: {}, watchRow: true, stillAfter: 3, theme: true, pageTrailer: 'off', autoQuality: false };
  // With Hide spoilers on: an episode not watched yet (nor started), whose own picture and summary stay hidden.
  // Hide spoilers is one setting for everything now (Settings, in Movies and shows, My media and Plex: Store's noSpoilers).
  function spoiler(m) { return !!(typeof Store !== 'undefined' && Store.settings && Store.settings.noSpoilers) && !!m && m.type === 'episode' && !(m.viewCount > 0) && !m.viewOffset; }
  // Plex's own Hide spoilers from before, carried over once.
  if (state.prefs && state.prefs.spoilers && typeof Store !== 'undefined' && Store.settings) { Store.settings.noSpoilers = true; delete state.prefs.spoilers; save(); Store.saveSettings(); }
  // With Hide spoilers on, an unwatched episode's picture: the show's backdrop instead of its own ('' otherwise).
  /* A movie's edition as the server names it (editionTitle: "Director's Cut", "IMAX", "Extended"), or '' (the badge
     on its poster and page, as Plex's own apps show it). */
  function edition(m) { return m && m.type !== 'episode' && m.type !== 'show' && m.type !== 'season' ? String(m.editionTitle || '').trim() : ''; }
  // The badge on a poster for a title's edition, or ''.
  function editionTag(m) { var e = edition(m); return e ? '<span class="media-edition">' + String(e).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }) + '</span>' : ''; }
  function epPic(m) { return spoiler(m) ? m.grandparentArt || m.art || m.grandparentThumb || '' : ''; }
  // A copy each time (lists and maps too), so a change is kept only through setPref.
  function prefs() { var p = state.prefs || {}, out = {}; for (var k in PREFS) out[k] = JSON.parse(JSON.stringify(p[k] == null ? PREFS[k] : p[k])); return out; }
  function setPref(k, v) { state.prefs = state.prefs || {}; state.prefs[k] = v; save(); }

  /* Settings and the phone: one line on where things stand. */
  function describe() {
    if (!signedIn()) return pending ? 'Waiting for the code at plex.tv/link' : 'Not signed in';
    var n = chosen().length;
    return user().name + (user().pass ? ' · Plex Pass' : '') + ' · ' + (n === 1 ? chosen()[0].name : n + ' servers');
  }

  /* The qualities the server can convert to, as Plex's own apps offer them: the most it sends each second (kbps; 0:
     Original, the file as it is) and the picture size that goes with it, with a few words for people who don't
     know what Mbps means.  Used while watching (Options > Plex > Quality) and in Settings > Plex. */
  var QUALITY = [
    { b: 0, res: '', sub: 'As the file is: the best picture.  Needs internet fast enough for the file when the server is away.' },
    { b: 40000, res: '4K', w: 3840, h: 2160, sub: 'Close to a 4K file.  For fast internet.' },
    { b: 30000, res: '4K', w: 3840, h: 2160, sub: '4K, a little softer.  For fast internet.' },
    { b: 20000, res: '1080p', w: 1920, h: 1080, sub: 'Full HD, as sharp as it gets.' },
    { b: 12000, res: '1080p', w: 1920, h: 1080, sub: 'Full HD, very good.  Fine on most home internet.' },
    { b: 8000, res: '1080p', w: 1920, h: 1080, sub: 'Full HD, good.  Plays smoothly on most internet.' },
    { b: 4000, res: '720p', w: 1280, h: 720, sub: 'HD.  For slower internet, or when the picture keeps stopping to load.' },
    { b: 2000, res: '720p', w: 1280, h: 720, sub: 'HD, softer.  For slow internet.' },
    { b: 1500, res: '480p', w: 720, h: 480, sub: 'A small picture.  For very slow internet.' },
    { b: 720, res: '480p', w: 720, h: 480, sub: 'The smallest.  When nothing else plays smoothly.' }
  ];
  // "20 Mbps  ·  1080p", or "Original".
  function qualityName(b) {
    var q = QUALITY.filter(function (x) { return x.b === b; })[0];
    if (!b) return T('Original');
    return T('{x} Mbps', { x: b / 1000 }) + (q ? '  ·  ' + q.res : '');
  }
  function qualityOf(b) { return QUALITY.filter(function (x) { return x.b === b; })[0] || null; }

  /* ---------- For Report a problem (diag.js) ---------- */
  /* What a report says about Plex: signed in or not, Plex Pass, each server picked by how it's reached (never its
     name or address), the libraries, the settings that change playing. */
  function diag() {
    if (!signedIn()) return 'not signed in';
    var p = prefs();
    return 'signed in' + (user().pass ? ', Plex Pass' : '') + (user().home ? ', Plex Home' : '') + '; ' + servers().length + ' server(s), ' + chosen().length + ' picked: ' +
      chosen().map(function (s, i) { return 'server ' + (i + 1) + ' (' + (s.owned ? 'own' : 'shared') + ', ' + (!s.uri ? 'not reached yet' : s.relay ? 'relay' : s.local ? 'home network' : 'internet') + ', ' + libs(s.id).length + ' libraries)'; }).join('; ') +
      '; quality home ' + qualityName(p.homeQuality) + ', away ' + qualityName(p.awayQuality) + ', files as they are ' + (p.direct ? 'on' : 'off');
  }
  /* What a report takes out: each server's name and addresses, and every token (the account's and the servers'). */
  function secrets() {
    var out = [];
    servers().forEach(function (s) {
      if (s.name && String(s.name).length >= 3) out.push([String(s.name), '<plex server>']);
      [s.uri].concat((s.connections || []).map(function (c) { return c.uri; })).forEach(function (u) { var h = /^[a-z]+:\/\/([^\/:]+)/i.exec(String(u || '')); if (h) out.push([h[1], '<plex server>']); });
      if (s.token) out.push([s.token, '***']);
    });
    [state.token, state.accountToken].forEach(function (t) { if (t) out.push([t, '***']); });
    return out;
  }

  return {
    diag: diag, secrets: secrets,
    QUALITY: QUALITY, qualityName: qualityName, qualityOf: qualityOf,
    signedIn: signedIn, added: added, user: user, describe: describe, onChange: onChange,
    connect: connect, cancel: cancel, pendingCode: pendingCode, signOut: signOut,
    servers: servers, chosen: chosen, server: server, loadServers: loadServers, choose: choose, reach: reach, call: call, door: door,
    sections: sections, libs: libs, setLib: setLib, shownLibraries: shownLibraries, rememberLibraries: rememberLibraries,
    homeUsers: homeUsers, switchUser: switchUser, useProfile: useProfile, forgetProfile: forgetProfile, userFor: userFor, userOf: userOf, prefs: prefs, setPref: setPref, spoiler: spoiler, epPic: epPic, edition: edition, editionTag: editionTag, watchlist: watchlist, watch: watch,
    _test: { state: function () { return state; }, reset: function (s) { state = s || {}; }, wake: function () { downUntil = {}; } }
  };
})();
