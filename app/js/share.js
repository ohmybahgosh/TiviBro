/* Your set-up shared between TVs and boxes, from the phone app (phone.js ask "share"): the phone asks one device for
   something and gives it to the others it has paired.  This device's part of each:
     list      its playlists, each with a key that finds the same playlist on another device (the same server and login,
               portal and MAC, or address)
     export    one playlist with everything you did to it: its login, groups, favorites, hidden channels, names, clean-up
               rules and guide matches (its edits), and its file when it was sent as one
     import    such a playlist added here (or put over the same one here, replace; without it a TV that has it says so
               and keeps its own), and TiviBro starts again with it
     login     a new login for the playlist with that key here (the provider moved, a new password): tested as in Settings
     remove    the playlist with that key deleted here
     guide     a guide source added to the playlist with that key here, or to the first playlist
     settings  some parts of Settings (Appearance, Playback...) given, or taken and TiviBro started again
   Logins only travel sealed (service/companion.js SEALED).  Chromium 53-compatible. */
var Share = (function () {
  'use strict';
  function S() { return Store.settings; }
  function M(s, v) { return typeof I18n !== 'undefined' && I18n.msg ? I18n.msg(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); }
  function fail(s, v) { var e = new Error(String(M(s, v))); e.key = s; e.vars = v; return e; }

  // A server's host without http:// and a plain :80, for keys: "http://Provider.com:80/" is "provider.com".
  function host(u) { return String(u || '').trim().replace(/^https?:\/\//i, '').split(/[\/?#]/)[0].toLowerCase().replace(/:80$/, ''); }
  /* What makes a playlist the same one on two devices: its kind and login.  A playlist sent as a file has another
     address on each device, so its name stands in for it. */
  function keyOf(p) {
    if (!p) return '';
    if (p.type === 'xtream' || p.type === 'tvh') return p.type + '|' + host(p.server) + '|' + String(p.user || '').toLowerCase();
    if (p.type === 'stalker') return 'stalker|' + host(p.portal) + '|' + String(p.mac || '').toUpperCase();
    if (Store.isFile(p.m3u)) return 'file|' + String(p.name || '').toLowerCase();
    return 'm3u|' + String(p.m3u || '').trim().replace(/^https?:\/\//i, '').toLowerCase();
  }
  function byKey(k) { return S().playlists.filter(function (p) { return keyOf(p) === k; }); }
  function byId(id) { return S().playlists.filter(function (p) { return p.id === id; })[0]; }
  function kindOf(p) { return p.type === 'xtream' ? 'Xtream Codes' : p.type === 'stalker' ? 'Stalker portal' : p.type === 'tvh' ? 'Tvheadend server' : Store.isFile(p.m3u) ? 'M3U playlist file' : 'M3U playlist'; }

  // This device's playlists for the phone: enough to show them and find them elsewhere (logins stay here).
  function list() {
    return { playlists: S().playlists.map(function (p) {
      return { id: p.id, name: p.name || '', kind: kindOf(p), host: host(p.server || p.portal || (Store.isFile(p.m3u) ? '' : p.m3u)), key: keyOf(p), active: p.id === S().active, off: !!p.off };
    }) };
  }

  /* One playlist as the other device will need it.  Its file (a playlist sent as one) is packed by the helper, as for a
     backup (webedit.js Backup), when it's there to ask. */
  function exportOne(a) {
    var p = byId(String(a.id || ''));
    if (!p) throw fail('That playlist no longer exists.');
    var out = { playlist: JSON.parse(JSON.stringify(p)), edits: null, key: keyOf(p) };
    try { out.edits = Store.fileEdits(p.id); } catch (e) {}
    if (!Store.isFile(p.m3u)) return Promise.resolve(out);
    var r = Store.fileCall('/live/file-pack', { u: p.m3u });
    if (!r) throw fail('This playlist is a file, and TiviBro\'s helper isn\'t running to send it.');
    return r.then(function (j) { if (!j || !j.gz) throw fail('This playlist\'s file couldn\'t be read.'); out.gz = j.gz; return out; });
  }

  /* A playlist from another device: added with a new id, its edits in place before TiviBro reads them, or put over the
     same playlist here (replace).  TiviBro starts again with it a moment later, as after a restore, so every part of
     the app reads it fresh. */
  function importOne(a) {
    var p = a.playlist;
    if (!p || typeof p !== 'object' || !/^(xtream|m3u|stalker|tvh)$/.test(String(p.type || 'xtream'))) throw fail('That isn\'t a playlist TiviBro can use.');
    p = JSON.parse(JSON.stringify(p));
    var same = byKey(keyOf(p))[0];
    if (same && !a.replace) return { have: 1, msg: M('Already has "{x}": left as it is.', { x: same.name || M('this playlist') }) };
    var unpack = a.gz && Store.isFile(p.m3u) ? Store.fileCall('/live/file-unpack', { u: p.m3u, gz: a.gz }) : null;
    if (a.gz && Store.isFile(p.m3u) && !unpack) throw fail('This playlist is a file, and TiviBro\'s helper isn\'t running to take it.');
    return Promise.resolve(unpack).then(function () {
      Store.freeze();
      var next = JSON.parse(JSON.stringify(S()));
      // Set up again: this device's own on or off stays as it was (the other device's doesn't come with it).
      if (same) { p.id = same.id; if (same.off) p.off = true; else delete p.off; next.playlists = next.playlists.map(function (x) { return x.id === same.id ? p : x; }); }
      else {
        p.id = 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
        delete p.off;
        next.playlists.push(p);
      }
      if (a.use || !next.active) next.active = p.id;
      if (a.edits && typeof a.edits === 'object') localStorage.setItem('tivibro.edits.' + p.id, JSON.stringify(a.edits));
      localStorage.setItem('tivibro.settings', JSON.stringify(next));
      Log.info('share', (same ? 'Playlist set up again from another device: ' : 'Playlist copied from another device: ') + (p.name || p.type) + '; TiviBro restarts');
      setTimeout(function () { location.reload(); }, 1500);
      return { msg: M(same ? '"{x}" set up again.  TiviBro is restarting.' : '"{x}" added.  TiviBro is restarting.', { x: p.name || M('Playlist') }), replaced: !!same };
    });
  }

  /* A new login for the playlist with this key (its old one), tested here as Settings does (webedit.js updatePlaylist).
     found 0 when this device doesn't have it. */
  function login(a) {
    var p = byKey(String(a.match || ''))[0];
    if (!p) return { found: 0, msg: '' };
    var f = a.fields || {};
    return WebEdit.run('updatePlaylist', { id: p.id, server: String(f.server || ''), user: String(f.user || ''), pass: String(f.pass || ''), m3u: String(f.m3u || ''),
      portal: String(f.portal || ''), mac: String(f.mac || ''), sn: String(f.sn || ''), id1: String(f.id1 || ''), id2: String(f.id2 || '') })
      .then(function (r) { return { found: 1, msg: r && r.msg || '' }; });
  }

  // The playlist with this key deleted here (not the only one: a TV needs one).
  function remove(a) {
    var p = byKey(String(a.match || ''))[0];
    if (!p) return { found: 0, msg: '' };
    return WebEdit.run('deletePlaylist', { id: p.id }).then(function (r) { return { found: 1, msg: r && r.msg || '' }; });
  }

  /* A guide source (XMLTV) added to the playlist with this key here, else to the first one, at the end of its list.
     The guide reads again when it's a playlist in use. */
  function guide(a) {
    var url = String(a.url || '').trim();
    if (!/^https?:\/\//i.test(url)) throw fail('Enter a full http:// or https:// address.');
    var p = (a.match && byKey(String(a.match))[0]) || byId(S().active) || S().playlists[0];
    if (!p) throw fail('This TV has no playlist yet.');
    if ((p.epgSources || []).some(function (x) { return x.url === url; })) return { msg: M('"{x}" already has that guide source.', { x: p.name || M('Playlist') }), had: 1 };
    p.epgSources = (p.epgSources || []).concat([{ url: url, offset: +a.offset || 0 }]);
    Store.upsertPlaylist(p);
    if (!p.off && typeof Epg !== 'undefined' && Epg.refresh && typeof Library !== 'undefined') try { Epg.refresh(Library, true); } catch (e) {}
    return { msg: M('Guide source added to "{x}".', { x: p.name || M('Playlist') }) };
  }

  /* The parts of Settings that can go to another device, each the settings it holds (from settings.js: what each
     section's rows change).  The remote's buttons only between devices of one kind (an LG TV's Magic Remote has
     buttons a box's remote doesn't), as with a backup; a box's own player settings mean nothing on a TV. */
  var PARTS = {
    look: ['theme', 'palette', 'accent', 'accentMode', 'accentHue', 'accentLight', 'focusStyle', 'textSize', 'screenEdge', 'overlay', 'burnin', 'clock', 'clockDate', 'showClock', 'clockFull', 'weather', 'weatherUnit',
      'showNumbers', 'numFont', 'logoPref', 'logoLib', 'logoStyle', 'osdTimeout', 'startTab', 'resumeLast', 'exitTwice', 'searchLive', 'searchMovies', 'searchShows', 'searchRows'],
    playback: ['buffer', 'custom', 'engine', 'format', 'network', 'memSafe', 'meter', 'meterPeek', 'hdrRoute', 'dv7', 'backups', 'blackSwitch', 'holdFrame', 'osdOnZap', 'zapSides', 'ovClose', 'osdLogo', 'osdField',
      'osdPoster', 'osdMedia', 'skip', 'ffStep', 'cuBlock', 'rewindLeft', 'seekPreviews', 'skipIntroMode', 'skipCreditsMode', 'skipOnline', 'idleStop', 'pipKeep', 'incognito'],
    audio: ['audioLang', 'audioFallback', 'audioSurround', 'autoSubs', 'subsLang', 'ccSize', 'subSize', 'subColor', 'subBack', 'subPos', 'subBright', 'subBold', 'subSdh', 'keepSubs', 'convertAudio', 'dialogBoost', 'nightMode', 'levelVolume'],
    guide: ['dimPast', 'guideLines', 'guideNames', 'guideOk', 'guideRows', 'guideSpan', 'guideTint', 'nowStyle', 'showCatchupMark', 'twoLineNames'],
    vod: ['vodHome', 'vodSort', 'vodSortReverse', 'vodTitles', 'vodNameSort', 'vodPosters', 'vodPosterSize', 'vodPosterCat', 'vodCatSort', 'vodCatWall', 'vodLangFolders', 'vodListAll', 'vodListCW', 'fromStart', 'guideMovies', 'guideSeries', 'trailerApp', 'noSpoilers'],
    notices: ['convNotice', 'guideNotice', 'holdNotices', 'mediaMatchNotice', 'mediaNewNotice', 'missedNotice', 'playNotice', 'provNotice', 'serverTips', 'slowAsk', 'sportsAlerts', 'sportsBar', 'subWarnDays',
      'syncNotice', 'watchNotice', 'remindAction', 'remindBefore', 'remindTimeout'],
    parental: ['pin', 'pinScope', 'pinStay'],
    remote: ['keymap', 'remoteKind', 'remoteProfile', 'qpOrder', 'qpHidden'],
    language: ['lang']
  };
  // The screensaver's own settings go with Appearance (every one starts "saver").
  function keysOf(part) { var k = (PARTS[part] || []).slice(); if (part === 'look') Object.keys(S()).forEach(function (x) { if (/^saver/.test(x)) k.push(x); }); return k; }
  function platform() { return typeof Platform !== 'undefined' && Platform.box ? 'android' : 'webos'; }

  // The parts asked for, as they are here: { platform, parts: { look: { theme: ..., ... } } }.
  function settingsOut(a) {
    var out = {};
    (a.parts || []).forEach(function (part) {
      if (!PARTS[part]) return;
      var o = {};
      keysOf(part).forEach(function (k) { if (S()[k] !== undefined) o[k] = JSON.parse(JSON.stringify(S()[k])); });
      out[part] = o;
    });
    return { platform: platform(), parts: out };
  }
  /* Parts from another device taken here (only the settings each part holds), then TiviBro starts again so all of it
     shows.  The remote's part is left out between an LG TV and a box. */
  function settingsIn(a) {
    var parts = a.parts || {}, n = 0, skipped = [];
    Store.freeze();
    var next = JSON.parse(JSON.stringify(S()));
    Object.keys(parts).forEach(function (part) {
      if (!PARTS[part] || !parts[part] || typeof parts[part] !== 'object') return;
      if (part === 'remote' && a.platform && a.platform !== platform()) { skipped.push(part); return; }
      var allowed = keysOf(part), from = parts[part];
      Object.keys(from).forEach(function (k) { if (allowed.indexOf(k) >= 0 || (part === 'look' && /^saver/.test(k))) { next[k] = from[k]; n++; } });
    });
    localStorage.setItem('tivibro.settings', JSON.stringify(next));
    Log.info('share', 'Settings from another device: ' + Object.keys(parts).join(', ') + ' (' + n + ' settings)' + (skipped.length ? '; the remote\'s buttons left as they are (another kind of device)' : '') + '; TiviBro restarts');
    setTimeout(function () { location.reload(); }, 1500);
    return { msg: M(skipped.length ? 'Settings copied (the remote\'s buttons stay as they are: it\'s another kind of device).  TiviBro is restarting.' : 'Settings copied.  TiviBro is restarting.'), n: n, skipped: skipped };
  }

  // The phone's ask: { op, ... } to the part above.
  function ask(a) {
    a = a || {};
    switch (a.op) {
      case 'list': return list();
      case 'export': return exportOne(a);
      case 'import': return importOne(a);
      case 'login': return login(a);
      case 'remove': return remove(a);
      case 'guide': return guide(a);
      case 'settings-out': return settingsOut(a);
      case 'settings-in': return settingsIn(a);
    }
    throw fail('Unknown request.');
  }
  return { ask: ask, keyOf: keyOf, PARTS: PARTS };
})();
