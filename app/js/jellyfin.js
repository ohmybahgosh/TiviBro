/* Jellyfin: its servers, signing in to each, its libraries and users, and calls to it.  The same interface as Plex
   (plex.js), so the Plex tab's screens draw it too (plexkit.js makes them once for each): the helper
   (service/jellyfin.js) answers their Plex-shaped calls from the Jellyfin server.  Unlike Plex there's no account
   over the servers: each server keeps its own sign-in (a token and the user), found on the network or typed, and
   signed in to with Quick Connect (a code approved in a Jellyfin app) or a name and password.  Kept on this TV only
   (localStorage 'tivibro.jellyfin', out of logs; in backups, which are encrypted: webedit.js Backup).  Nothing shows in the menu, the phone app or the web
   editor until a server and a library are added in Settings > Jellyfin (Jellyfin.added()).  Chromium 53-compatible. */
var Jellyfin = (function () {
  'use strict';
  var KEY = 'tivibro.jellyfin', CODE_POLL = 2000;
  var state = read(), pending = null, polling = 0, listeners = [], doorKeys = {};

  // What's kept, each server's home-network mark worked out again (servers added before homeNet knew home names).
  function read() {
    var j; try { j = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { j = {}; }
    (j.servers || []).forEach(function (s) { if (s && s.base) s.local = homeNet(s.base); });
    return j;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
  function T(s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); }
  function note(lv, m) { if (typeof Log !== 'undefined' && Log[lv]) Log[lv]('jellyfin', m); }
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); if (typeof Settings !== 'undefined' && Settings.live) Settings.live(); }
  function onChange(f) { listeners.push(f); }
  // This TV's own device id, made once (Jellyfin lists the TV under Devices by it).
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
  /* On the home network: played as the file is, with no far server's cushion and read-ahead (player.js padConverted,
     spoolFar).  A private address, or a name only a home network has: one word ("nas", "jellyfin"), or ending in
     .local, .lan, .home, .home.arpa or .internal.  A server named that way waited for a far server's 8 s cushion. */
  function homeNet(base) {
    var host = String(base || '').replace(/^https?:\/\//i, '').split('/')[0].replace(/:\d+$/, '').toLowerCase();
    return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:|\[?fe80:)/.test(host) ||
      /^[a-z0-9-]+$/.test(host) || /\.(local|lan|home|home\.arpa|internal)$/.test(host);
  }
  /* One helper call.  A refused sign-in (error 'login') on a server signs out of that server here. */
  function req(q, ms) {
    q.cid = cid(); q.name = tvName();
    return Media.request('jellyfin', q, ms || 25000).then(function (r) {
      if (r && r.error) {
        var e = new Error(message(r.error)); e.kind = r.error;
        if (r.error === 'login' && q.token) servers().forEach(function (s) { if (s.token === q.token) { note('warn', 'A Jellyfin server refused the sign-in: signed out of it'); s.token = ''; save(); changed(); } });
        throw e;
      }
      return r || {};
    });
  }
  function message(kind) {
    return kind === 'login' ? T('Jellyfin signed this TV out.  Sign in again in Settings > Jellyfin.') : kind === 'unreachable' ? T('The Jellyfin server did not answer.  Is it on, and is the address right?') :
      kind === 'password' ? T('That name or password isn\'t right.') : kind === 'noquick' ? T('Quick Connect is off on this server.  Turn it on in its Dashboard, or sign in with a name and password.') :
      kind === 'expired' ? T('The code ran out.  Try again.') : T('Jellyfin said no to that.');
  }

  /* ---------- Servers: found or typed, each with its own sign-in ---------- */
  function servers() { return state.servers || []; }
  function chosen() { var ids = state.chosen || []; return servers().filter(function (s) { return ids.indexOf(s.id) >= 0 && s.token; }); }
  function server(id) { for (var i = 0; i < servers().length; i++) if (servers()[i].id === id) return servers()[i]; return null; }
  function signedIn() { return servers().some(function (s) { return !!s.token; }); }
  function user() { var s = chosen()[0] || servers().filter(function (x) { return x.token; })[0]; return (s && s.user) || {}; }
  function added() { return chosen().some(function (s) { return libs(s.id).length > 0; }); }
  // Servers on the home network (Jellyfin answers the helper's UDP call on port 7359).
  function find() { return req({ op: 'find' }, 8000).then(function (r) { return r.servers || []; }); }
  /* A server by its address ("192.168.1.20:8096", "https://jellyfin.example.org"): asked who it is, then kept. */
  function addServer(address) {
    var base = String(address || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) base = 'http://' + base;
    if (!/:\d+$/.test(base.replace(/^https?:\/\//i, '').split('/')[0]) && /^http:/i.test(base)) base += ':8096';
    return req({ op: 'info', base: base }, 10000).then(function (r) {
      var s = server(r.id);
      if (!s) { s = { id: r.id, name: r.name, base: base }; state.servers = servers().concat([s]); }
      s.base = base; s.name = r.name; s.version = r.version; s.local = homeNet(base); save(); changed();
      return s;
    });
  }
  function removeServer(id) { state.servers = servers().filter(function (s) { return s.id !== id; }); state.chosen = (state.chosen || []).filter(function (x) { return x !== id; }); if (state.libs) delete state.libs[id]; doorKeys = {}; save(); changed(); }
  function signedInTo(s, r) {
    s.token = r.token; s.user = r.user; s.owned = true; doorKeys = {};
    if ((state.chosen || []).indexOf(s.id) < 0) state.chosen = (state.chosen || []).concat([s.id]);
    save(); note('info', 'Signed in to a Jellyfin server'); changed();
    return s.user.name;
  }
  /* Quick Connect: a code shown on the TV, approved in any Jellyfin app where you're signed in (its Settings > Quick
     Connect).  Checked every 2 s; draw() is called when the code is shown so Settings can say it. */
  function connect(id, draw) {
    cancel();
    var run = ++polling, s = server(id);
    if (!s) return Promise.reject(new Error(T('That Jellyfin server is gone.')));
    return req({ op: 'qc', base: s.base }).then(function (c) {
      if (run !== polling) throw new Error('Stopped.');
      pending = { code: c.code, server: s.name, url: s.base }; if (draw) draw();
      return (function wait() {
        return new Promise(function (ok) { setTimeout(ok, CODE_POLL); }).then(function () {
          if (run !== polling) throw new Error('Stopped.');
          return req({ op: 'qcpoll', base: s.base, secret: c.secret }).then(function (r) { return r.token ? signedInTo(s, r) : wait(); }, function (e) { if (e.kind === 'unreachable') return wait(); throw e; });
        });
      })();
    }).then(function (u) { pending = null; return u; }, function (e) { if (run === polling) pending = null; throw e; });
  }
  function login(id, name, pw) {
    var s = server(id);
    if (!s) return Promise.reject(new Error(T('That Jellyfin server is gone.')));
    return req({ op: 'login', base: s.base, user: name, pw: pw }).then(function (r) { return signedInTo(s, r); });
  }
  /* Offered to everyone since it was finished (it was behind this switch while being built, alphas 254 to 258).
     Kept so a TV or a test that still calls Jellyfin.preview(true) does no harm. */
  function preview() { return true; }
  function pendingCode() { return pending; }
  function cancel() { polling++; pending = null; }
  // Signing out of one server, or of all of them (Plex's signOut): the servers stay, without their sign-in.
  function signOut(quiet, id) {
    servers().forEach(function (s) { if (!id || s.id === id) { s.token = ''; s.user = null; } });
    doorKeys = {}; save();
    if (!quiet) note('info', 'Signed out of Jellyfin');
    changed();
  }
  function loadServers() { return Promise.resolve(servers()); }
  function choose(id, on) { var ids = (state.chosen || []).filter(function (x) { return x !== id; }); if (on) ids.push(id); state.chosen = ids; save(); changed(); }
  function reach(id) { var s = server(id); return s && s.token ? Promise.resolve(s) : Promise.reject(new Error(T('Sign in to that Jellyfin server in Settings > Jellyfin.'))); }

  /* A call to a server, in Plex's words (GET unless said): the helper asks Jellyfin and answers as Plex would. */
  function call(id, path, method) {
    return reach(id).then(function (s) { return req({ op: method || 'get', base: s.base, token: s.token, uid: s.user && s.user.id, path: path }); }).then(function (r) { return r.data || {}; }, function (e) {
      // In the log by what failed, never the server's name or address: the path without its query.
      note('warn', 'Jellyfin call failed: ' + (method || 'get').toUpperCase() + ' ' + String(path).split('?')[0] + ' (' + (e.kind || e.message || 'error') + ')');
      if (e.kind === 'unreachable') { var s = server(id); e.message = T('{x} didn\'t answer.  Is it on and online?', { x: s ? s.name : 'Jellyfin' }); }
      throw e;
    });
  }
  /* A door for pictures and video (service/jellyfin.js /jf/<key>/): the token stays in the helper. */
  if (typeof Net !== 'undefined' && Net.onRestart) Net.onRestart(function () { doorKeys = {}; });
  function door(id) {
    if (doorKeys[id]) return doorKeys[id];
    doorKeys[id] = reach(id).then(function (s) { return req({ op: 'door', base: s.base, token: s.token }); }).then(function (r) { return r.key; }, function (e) { doorKeys[id] = null; throw e; });
    return doorKeys[id];
  }

  /* ---------- Libraries ---------- */
  function sections(id) {
    return call(id, '/library/sections').then(function (j) {
      return (((j && j.MediaContainer) || {}).Directory || []).map(function (d) { return { key: String(d.key), title: d.title, type: d.type, server: id }; });
    });
  }
  function libs(id) { return (state.libs && state.libs[id]) || []; }
  function setLib(id, key, on) { var l = libs(id).filter(function (k) { return k !== key; }); if (on) l.push(key); state.libs = state.libs || {}; state.libs[id] = l; save(); changed(); }
  function shownLibraries() { return state.libInfo || []; }
  function rememberLibraries(list) { state.libInfo = list; save(); }

  /* ---------- Users (Plex Home's place): the first picked server's users, each with their own password ---------- */
  function homeUsers() { var s = chosen()[0]; if (!s) return Promise.resolve([]); return req({ op: 'users', base: s.base, token: s.token }).then(function (r) { return r.users || []; }); }
  // Signing in as another user of that server (their password, or none): their own marks and what they may see.
  function switchUser(uuid, pw) {
    var s = chosen()[0]; if (!s) return Promise.reject(new Error(T('Sign in to a Jellyfin server first.')));
    return homeUsers().then(function (list) {
      var u = list.filter(function (x) { return x.uuid === uuid; })[0];
      if (!u) throw new Error(T('That user is gone from the server.'));
      return req({ op: 'login', base: s.base, user: u.name, pw: pw || '' });
    }).then(function (r) { return signedInTo(s, r); });
  }
  /* TiviBro profiles: each profile watches as its own user on each server (as with Plex Home). */
  function useProfile(from, to) {
    var m = state.byProfile || (state.byProfile = {}), keep = {};
    servers().forEach(function (s) { if (s.token) keep[s.id] = { token: s.token, user: s.user }; });
    m[from || ''] = keep;
    var n = m[to || ''];
    if (n) servers().forEach(function (s) { if (n[s.id] && n[s.id].token) { s.token = n[s.id].token; s.user = n[s.id].user; } });
    doorKeys = {}; save(); changed();
  }
  function forgetProfile(id) { if (state.byProfile && state.byProfile[id]) { delete state.byProfile[id]; save(); } }
  function userFor(id, uuid, pw) {
    var s = chosen()[0]; if (!s) return Promise.reject(new Error(T('Sign in to a Jellyfin server first.')));
    return homeUsers().then(function (list) {
      var u = list.filter(function (x) { return x.uuid === uuid; })[0];
      if (!u) throw new Error(T('That user is gone from the server.'));
      return req({ op: 'login', base: s.base, user: u.name, pw: pw || '' }).then(function (r) {
        var m = state.byProfile || (state.byProfile = {}); (m[id || ''] = m[id || ''] || {})[s.id] = { token: r.token, user: r.user }; save();
        return r.user.name;
      });
    });
  }
  function userOf(id) { var n = state.byProfile && state.byProfile[id || ''], s = chosen()[0]; return (n && s && n[s.id] && n[s.id].user && n[s.id].user.name) || ''; }
  // No Watchlist on Jellyfin: the row and its menu entries stay away (plextop.js asks).
  function watchlist() { return Promise.resolve([]); }
  function watch() { return Promise.reject(new Error(T('Jellyfin has no Watchlist.'))); }

  /* ---------- Settings > Jellyfin: this TV's own choices, the same as Settings > Plex's (plex.js PREFS) ---------- */
  var PREFS = { posterSize: 'large', rowOrder: [], homeQuality: 0, awayQuality: 0, direct: true, topMixed: true, topServices: [], hiddenRows: {}, watchRow: false, stillAfter: 3, theme: true, pageTrailer: 'off', autoQuality: false };
  function prefs() { var p = state.prefs || {}, out = {}; for (var k in PREFS) out[k] = JSON.parse(JSON.stringify(p[k] == null ? PREFS[k] : p[k])); return out; }
  function setPref(k, v) { state.prefs = state.prefs || {}; state.prefs[k] = v; save(); }
  function describe() {
    if (!signedIn()) return pending ? T('Waiting for the Quick Connect code') : T('Not signed in');
    var n = chosen().length;
    return (user().name || '') + ' · ' + (n === 1 ? chosen()[0].name : T('{n} servers', { n: n }));
  }
  /* For Report a problem (diag.js): signed in or not, how many servers and libraries, never a name or an address. */
  function diag() {
    if (!signedIn()) return 'not signed in';
    var p = prefs();
    return 'signed in; ' + servers().length + ' server(s), ' + chosen().length + ' picked: ' + chosen().map(function (s, i) { return 'server ' + (i + 1) + ' (Jellyfin ' + (s.version || '?') + ', ' + libs(s.id).length + ' libraries)'; }).join('; ') +
      '; quality home ' + Plex.qualityName(p.homeQuality) + ', away ' + Plex.qualityName(p.awayQuality) + ', files as they are ' + (p.direct ? 'on' : 'off');
  }
  function secrets() {
    var out = [];
    servers().forEach(function (s) {
      if (s.name && String(s.name).length >= 3) out.push([String(s.name), '<jellyfin server>']);
      var h = /^[a-z]+:\/\/([^\/:]+)/i.exec(String(s.base || '')); if (h) out.push([h[1], '<jellyfin server>']);
      if (s.token) out.push([s.token, '***']);
    });
    Object.keys(state.byProfile || {}).forEach(function (p) { Object.keys(state.byProfile[p] || {}).forEach(function (k) { var t = state.byProfile[p][k].token; if (t) out.push([t, '***']); }); });
    return out;
  }

  return {
    kind: 'jellyfin', preview: preview, diag: diag, secrets: secrets,
    QUALITY: Plex.QUALITY, qualityName: Plex.qualityName, qualityOf: Plex.qualityOf,
    signedIn: signedIn, added: added, user: user, describe: describe, onChange: onChange,
    find: find, addServer: addServer, removeServer: removeServer, connect: connect, login: login, cancel: cancel, pendingCode: pendingCode, signOut: signOut,
    homeNet: homeNet, servers: servers, chosen: chosen, server: server, loadServers: loadServers, choose: choose, reach: reach, call: call, door: door,
    sections: sections, libs: libs, setLib: setLib, shownLibraries: shownLibraries, rememberLibraries: rememberLibraries,
    homeUsers: homeUsers, switchUser: switchUser, useProfile: useProfile, forgetProfile: forgetProfile, userFor: userFor, userOf: userOf, prefs: prefs, setPref: setPref,
    /* The shared views (plexview.js, plexpage.js) ask the account for these as they do Plex: Jellyfin has no editions
       (issues #440 and #444: the posters stopped drawing with "Plex.editionTag is not a function"). */
    spoiler: Plex.spoiler, epPic: Plex.epPic, edition: Plex.edition, editionTag: Plex.editionTag, watchlist: watchlist, watch: watch,
    _test: { state: function () { return state; }, reset: function (s) { state = s || {}; } }
  };
})();
