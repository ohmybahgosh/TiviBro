/* My media: what the TV remembers about the viewer's own movies.  Sources and where each movie stopped
   stay in localStorage under their own key, and the library in the helper's persistent storage (IndexedDB in a browser), so all of it belongs to the TV
   rather than a playlist.  Keeping them out of the settings also keeps source logins out of problem reports,
   which carry the settings; backups carry them, encrypted (webedit.js Backup ACCOUNTS).  Like playlist logins, they are stored unencrypted.

   A scan that fails, stops early or finds nothing never takes movies away: a disk that is unplugged or
   still being indexed shouldn't empty the list.  Signed links are never kept, they expire. */
var MediaStore = (function () {
  'use strict';
  var KEY = 'tivibro.media', LIB = 'media:lib', MAX_SOURCES = 8;
  var state = read(), lib = [], saving = null, reading = null, revision = 0, migrationChecked = false, migrationError = null;

  function read() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && Array.isArray(o.sources) && o.resume && typeof o.resume === 'object') { delete o.removedSources; return o; }   // (test builds saved removed sources' logins)
    } catch (e) {}
    return { sources: [], resume: {} };
  }
  /* The language details come in (Metadata language): 'auto', unless one is chosen, is TiviBro's own.  Spain's Spanish
     is the only Spanish asked for, so both are 'es'. */
  function langs() { return (typeof I18n !== 'undefined' && I18n.langs ? I18n.langs() : [{ code: 'en', name: 'English' }]).filter(function (l) { return l.code !== 'es-ES'; }); }
  function language() {
    var set = (state.preferences || {}).language;
    if (set && set !== 'auto') return set;
    var own = typeof I18n !== 'undefined' && I18n.own ? I18n.own() : 'en';
    return own === 'es-ES' ? 'es' : own;
  }
  /* My media's preferences: next (when given) changes only what it holds and is checked first; the answer is all of
     them, with their defaults. */
  function preferences(next) {
    var p = state.preferences || (state.preferences = {}), changed = false;
    if (next && next.language && (/^(auto|en|nl|de|fr|es|it)$/.test(next.language) || langs().some(function (l) { return l.code === next.language; }))) { p.language = next.language; changed = true; }
    if (next && /^(name|release|added|rating|runtime)$/.test(next.sort)) { p.sort = next.sort; changed = true; }
    if (next && [0, 15, 60, 360].indexOf(next.checkEvery) >= 0) { p.checkEvery = next.checkEvery; changed = true; }
    if (next && /^(name|release|added|rating)$/.test(next.showSort)) { p.showSort = next.showSort; changed = true; }
    if (next && typeof next.sortReverse === 'boolean') { p.sortReverse = next.sortReverse; changed = true; }
    if (next && typeof next.showSortReverse === 'boolean') { p.showSortReverse = next.showSortReverse; changed = true; }
    // My media's shelves (Red > Arrange shelves): their order and which are off, and which source to show ('' all).
    if (next && Array.isArray(next.shelfOrder)) { p.shelfOrder = next.shelfOrder.filter(function (k) { return /^[a-z][a-z:-]{0,39}$/.test(k); }).slice(0, 40); changed = true; }
    if (next && next.shelfOff && typeof next.shelfOff === 'object') { var off = {}; Object.keys(next.shelfOff).slice(0, 40).forEach(function (k) { if (/^[a-z][a-z:-]{0,39}$/.test(k)) off[k] = !!next.shelfOff[k]; }); p.shelfOff = off; changed = true; }
    if (next && typeof next.sourceFilter === 'string' && (!next.sourceFilter || source(next.sourceFilter))) { p.sourceFilter = next.sourceFilter; changed = true; }
    if (next && typeof next.favoritesInLists === 'boolean') { p.favoritesInLists = next.favoritesInLists; changed = true; }
    // A movie's trailer behind its page (media-moviepage.js): off, without sound or with sound.
    if (next && /^(off|quiet|sound)$/.test(next.pageTrailer)) { p.pageTrailer = next.pageTrailer; changed = true; }
    // The streaming services with a Top 10 row of their own on Home (their FlixPatrol names: "Netflix", "Max").
    if (next && Array.isArray(next.topServices)) { p.topServices = next.topServices.filter(function (x) { return typeof x === 'string' && x.length < 60; }).slice(0, 20); changed = true; }
    if (changed) save();
    return { pageTrailer: p.pageTrailer || 'off', topServices: p.topServices || [], checkEvery: p.checkEvery != null ? p.checkEvery : 15, language: language(), languageSet: p.language || 'auto', sort: p.sort || 'name', showSort: p.showSort || 'name', sortReverse: !!p.sortReverse, showSortReverse: !!p.showSortReverse, shelfOrder: (p.shelfOrder || []).slice(), shelfOff: p.shelfOff || {}, sourceFilter: p.sourceFilter || '', favoritesInLists: p.favoritesInLists !== false, tmdbConfigured: !!state.tmdbToken };
  }
  /* Trakt (app/js/trakt.js): the sign-in (tokens, kept like the TMDB token: out of logs, in encrypted
     backups), who it is, what to sync, and the lists shown as shelves. */
  function trakt() { return state.trakt || {}; }
  function setTrakt(next) {
    var t = state.trakt || (state.trakt = {});
    Object.keys(next || {}).forEach(function (k) { if (next[k] === null) delete t[k]; else t[k] = next[k]; });
    if (!save()) throw new Error('The TV could not save the Trakt settings.  Check its available storage.');
    return t;
  }
  function setTmdbToken(value) {
    value = String(value || '').trim();
    if (value && !/^[A-Za-z0-9._-]{24,2048}$/.test(value)) throw new Error('Enter a valid TMDB API key or API Read Access Token.');
    var before = state.tmdbToken; state.tmdbToken = value;
    if (!save()) { state.tmdbToken = before; throw new Error('The TV could not save the token.  Check its available storage.'); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
  /* Writes to the helper stay ordered, and later loads wait for the newest one.  At most one write runs
     and one waits: a change made while a write is waiting rides along with it, and the copy of the library
     is taken when the write starts, not when it is asked for.  (Copying the whole library for every movie
     whose details arrived, while each 1 MB write was still going, piled up copies of a 1,600-movie Dropbox
     library until webOS closed TiviBro for using 950 MB.) */
  var queued = null;
  function saveLib() {
    revision++;
    if (queued) return queued;
    function write() {
      queued = null;
      var snapshot = lib.map(function (m) { var out = {}; Object.keys(m).forEach(function (k) { out[k] = m[k]; }); return out; });
      return Store.bigSet(LIB, snapshot);
    }
    var job = saving ? saving.then(write, write) : write();
    if (saving) queued = job;
    saving = job;
    job.then(function () { if (saving === job) saving = null; }, function () { if (saving === job) saving = null; });
    return job;
  }
  /* The way a library sorts by title: without "The", "A" or "An" in front, and numbers by their value
     ("Canyon 2" before "Canyon 10"), as Plex does.  Kept per title (sorting 2,000 movies asks thousands of times). */
  var keys = {}, keyCount = 0;
  function sortKey(m) {
    var t = String(m.metadata && m.metadata.title || m.title || ''), k = keys[t];
    if (k === undefined) {
      k = t.toLowerCase().replace(/^[^a-z0-9]+(?=[a-z0-9])/, '').replace(/^(the|a|an)\s+(?=\S)/, '').replace(/^[^a-z0-9]+(?=[a-z0-9])/, '').replace(/\d+/g, function (n) { n = n.replace(/^0+(?=\d)/, ''); return '000000000'.slice(n.length) + n; });
      if (++keyCount > 20000) { keys = {}; keyCount = 1; }
      keys[t] = k;
    }
    return k + ' ' + (m.year || '');
  }
  function byTitle(a, b) { var x = sortKey(a), y = sortKey(b); return x < y ? -1 : x > y ? 1 : 0; }
  function source(id) { return state.sources.filter(function (s) { return s.id === id; })[0] || null; }

  function addSource(s) {
    if (s.type === 'dlna') {
      var same = state.sources.filter(function (x) { return x.type === 'dlna' && x.control === s.control; })[0];
      if (same) { same.name = s.name || same.name; save(); return same.id; }
    }
    if (state.sources.length >= MAX_SOURCES) throw new Error('You can add up to ' + MAX_SOURCES + ' sources.  Remove one first.');
    // A new id, never one already in use (two sources added in the same millisecond could match before).
    var id; do { id = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); } while (source(id));
    var row = { id: id, type: s.type, name: s.name, control: s.control, address: s.address, user: s.user, pass: s.pass, contentMode: s.contentMode || 'automatic' };
    // Dropbox: its folder, the account it was signed in with (display only) and the refresh token, a secret like pass.
    if (s.type === 'dropbox') { row.root = s.root || ''; row.account = s.account || ''; row.refresh = s.refresh; }
    // Google Drive: the folder's id, its shared drive's, where it is in words, the service account's email (display only) and its key, a secret like pass.
    if (s.type === 'gdrive') { row.root = s.root; row.driveId = s.driveId || ''; row.where = s.where || ''; row.account = s.account || ''; row.key = s.key; }
    // A Windows or network share (SMB): the server, the share, the folder in it, where in words, and the domain.
    if (s.type === 'smb') { row.server = s.server; row.host = s.host || ''; row.share = s.share; row.folder = s.folder || '/'; row.where = s.where || ''; row.domain = s.domain || ''; }
    state.sources.push(row);
    save(); menu();
    return id;
  }
  /* A share's server answers at a new address now (service/smb.js): saved there, and where it is in words
     follows when it named the address. */
  function smbMoved(id, server) {
    var s = source(id); if (!s || s.type !== 'smb' || !server || s.server === server) return;
    var was = '\\\\' + s.server.replace(/:\d+$/, '') + '\\';
    if (s.where && s.where.indexOf(was) === 0) s.where = '\\\\' + server.replace(/:\d+$/, '') + '\\' + s.where.slice(was.length);
    s.server = server; save();
  }
  /* A source's login changed (Change login): user, password and domain.  Only for logins the viewer typed
     (SMB and WebDAV). */
  function setLogin(id, user, pass, domain) {
    var s = source(id); if (!s || (s.type !== 'smb' && s.type !== 'webdav')) return false;
    s.user = String(user || ''); s.pass = String(pass || ''); if (s.type === 'smb') s.domain = String(domain || '');
    save(); return true;
  }
  // The My media tab shows in the menu only while there is a source (views.js buildTabs).
  function menu() { if (typeof Views !== 'undefined' && Views.buildTabs) setTimeout(function () { Views.buildTabs(); }, 0); }
  function removeSource(id) {
    // Kept in memory only, for Undo right after: a removed source's login is never saved.  Not a Dropbox
    // one: removing it signs it out of Dropbox (Media.signOut), so it could not come back.
    var removed = source(id); if (removed && removed.type !== 'dropbox') undoable[id] = removed;
    state.sources = state.sources.filter(function (s) { return s.id !== id; });
    lib = lib.filter(function (m) { return m.src !== id; });
    save(); saveLib(); menu();
  }
  var undoable = {};
  function restoreSource(id) { var s = undoable[id]; if (!s || state.sources.length >= MAX_SOURCES) return false; state.sources.push(s); delete undoable[id]; save(); menu(); return true; }
  /* Google Drive keys already on this TV, one per service account: a new library can use one without the
     .json file again.  Only the TV reads the key; screens, the web editor and the phone get the email. */
  function gdriveKeys() {
    var seen = {}, out = [];
    state.sources.forEach(function (s) { if (s.type === 'gdrive' && s.key && s.account && !seen[s.account]) { seen[s.account] = 1; out.push({ account: s.account, key: s.key }); } });
    return out;
  }
  // For screens and the web editor: no logins (no pass, no Dropbox refresh token).
  function publicSources() {
    return state.sources.map(function (s) {
      var out = { id: s.id, type: s.type, name: s.name, address: s.address || '', contentMode:s.contentMode||'movies',episodeFiles:state.sourceStats&&state.sourceStats[s.id]?state.sourceStats[s.id].episodeFiles:0, count: lib.filter(function (m) { return m.src === s.id; }).length };
      if (s.type === 'dropbox') { out.root = s.root || ''; out.account = s.account || ''; }
      if (s.type === 'gdrive') { out.root = s.where || ''; out.account = s.account || ''; }
      if (s.type === 'smb') { out.root = s.where || ''; out.account = s.user || 'Guest'; }
      return out;
    });
  }
  // What a source is, in words: Settings, the phone app and the web editor say the same.

  // A library's name and whether it shows on Home (Settings > My media > the library).
  // The last answer of the quick look for new media (media.js newMediaSoon): kept with the source.
  function setCheck(id, token) { var s = source(id); if (s && s.check !== token) { s.check = token; save(); } }
  function sourceUpdate(id, next) { var s = source(id); if (!s) throw new Error('That library is gone.'); if (next && typeof next.name === 'string' && next.name.trim()) s.name = next.name.trim().slice(0, 60); if (next && typeof next.homeOff === 'boolean') s.homeOff = next.homeOff; if (!save()) throw new Error('The TV could not save it.'); return s; }
  function sourceMode(id, mode) { var s = source(id); if (!s || !/^(automatic|movies|shows)$/.test(mode)) throw new Error('Choose a valid source mode.'); s.contentMode = mode; save(); }
  function stamp(srcId, m) {
    var src = source(srcId), out = {};
    Object.keys(m).forEach(function (k) { out[k] = m[k]; });
    out.id = srcId + '|' + m.id; out.src = srcId;
    if (!src || src.type !== 'dlna') delete out.url;   // only a DLNA address is stable
    return out;
  }
  // res is what the helper's /media/scan answered.  Says what happened: { changed, kept, note }.
  function applyScan(srcId, res) {
    if (!source(srcId)) return { changed: false, kept: true, note: 'That media source was removed.' };
    if (!res || res.error || !Array.isArray(res.movies)) return { changed: false, kept: true, note: (res && res.message) || 'The scan did not finish.' };
    if(res.episodeFiles!=null){state.sourceStats=state.sourceStats||{};state.sourceStats[srcId]={episodeFiles:res.episodeFiles};save();}
    var mine = lib.filter(function (m) { return m.src === srcId; });
    var others = lib.filter(function (m) { return m.src !== srcId; });
    if (!res.movies.length && mine.length && !res.fileCount) return { changed: false, kept: true, note: 'The server found no movies, so the list stays as it was.  Is its disk connected?' };
    var old = {}; mine.forEach(function (m) { old[m.id] = m; });
    var now = Date.now();
    var next = res.movies.map(function (m) { var n = stamp(srcId, m), previous = old[n.id]; n.addedAt = previous ? previous.addedAt || 0 : now; if (previous && previous.metadata) n.metadata = previous.metadata; return n; });
    if (res.partial) {
      var seen = {};
      next.forEach(function (m) { seen[m.id] = 1; });
      next = next.concat(mine.filter(function (m) { return !seen[m.id]; }));
    }
    lib = others.concat(next).sort(byTitle);
    saveLib();
    return { changed: true, kept: false, note: res.partial ? 'Some folders could not be read, so older entries stay in the list.' : '' };
  }
  function isFavorite(id) { return !!(state.favorites && state.favorites[id]); }
  function toggleFavorite(id) {
    if (!state.favorites) state.favorites = {};
    if (state.favorites[id]) delete state.favorites[id]; else state.favorites[id] = true;
    save(); return isFavorite(id);
  }
  function sections(srcId) {
    var all = movies(srcId), continuing = all.filter(function (m) { return !!state.resume[m.id]; });
    continuing.sort(function (a, b) { return (state.resume[b.id].at || 0) - (state.resume[a.id].at || 0); });
    return [{ id: 'continue', title: 'Continue watching', movies: continuing },
      { id: 'favorites', title: 'Favorites', movies: all.filter(function (m) { return isFavorite(m.id); }) },
      { id: 'all', title: 'Movies', movies: preferences().favoritesInLists ? all : all.filter(function (m) { return !isFavorite(m.id); }) }];
  }
  // TMDB had no match for it (automatic lookups leave it alone for a week).
  /* Details found one movie at a time (Media.fetchDetails) are saved together: within 5 s of the first
     unsaved one, and at the end (flush).  Saving the whole library for each of 1,600 movies was most of
     what ran a TV out of memory. */
  var later = null;
  function saveSoon() { if (!later) later = setTimeout(function () { later = null; saveLib(); }, 5000); return Promise.resolve(); }
  function flush() { if (later) { clearTimeout(later); later = null; return saveLib(); } return saving || Promise.resolve(); }
  function markMissed(id, batch) { var m = lib.filter(function (m) { return m.id === id; })[0]; if (m) { m.tmdbMiss = Date.now(); m.missV = 3; return batch ? saveSoon() : saveLib(); } return Promise.resolve(); }
  // A movie's picture read from its file (media-vformat.js): { h: height, r: 'DV'|'HDR10'|'HLG'|'SDR'|'' }, or { e: when it failed }.
  function setFormat(id, vf) { var m = lib.filter(function (m) { return m.id === id; })[0]; if (m) { m.vf = vf; return saveSoon(); } return Promise.resolve(); }
  function setMetadata(id, metadata, batch) { var m = lib.filter(function (m) { return m.id === id; })[0]; if (m) { if (metadata) m.metadata = metadata; else delete m.metadata; return batch ? saveSoon() : saveLib(); } return Promise.resolve(); }
  /* Order movies by (Settings > My media, and Red on My media): name (A to Z), release, added, rating or
     runtime (newest, highest, longest first), and Reverse turns any of them round. */
  function rating(m) { return +(m.metadata && m.metadata.rating) || 0; }
  // When a movie was added: when TiviBro first saw it, or for the library's first scan the file's own date.
  var firstSeen = 0;
  function added(m) { return m.mt > 0 && (m.addedAt || 0) <= firstSeen + 3600e3 ? m.mt : m.addedAt || 0; }
  function minutes(m) { return parseInt(m.metadata && m.metadata.runtime, 10) || 0; }
  function compare(sort) {
    return function (a, b) {
      var d = 0;
      if (sort === 'release') { var ad = a.metadata && a.metadata.releaseDate || a.year || '', bd = b.metadata && b.metadata.releaseDate || b.year || ''; d = ad < bd ? 1 : ad > bd ? -1 : 0; }
      else if (sort === 'added') d = added(b) - added(a);
      else if (sort === 'rating') d = rating(b) - rating(a);
      else if (sort === 'runtime') d = minutes(b) - minutes(a);
      return d || byTitle(a, b);
    };
  }
  function sortList(list) { var p = preferences(); if (p.sort === 'added') { firstSeen = Infinity; lib.forEach(function (m) { if ((m.addedAt || 0) < firstSeen) firstSeen = m.addedAt || 0; }); } list.sort(compare(p.sort)); if (p.sortReverse) list.reverse(); return list; }
  function movies(srcId) {
    return sortList(lib.filter(function (m) { var s = source(m.src); return (!srcId || m.src === srcId) && (!s || s.contentMode !== 'shows') && !isExcluded(m.id); }));
  }
  /* Movies left out of My media by hand (an unmatched file that isn't a movie you want: a sample, a home video, a
     clip): their ids, kept with the sources (localStorage), so a rescan doesn't bring them back.  They stay in the
     library underneath, so Include brings one back at once with what it had (and Undo after removing a source
     keeps them excluded). */
  function isExcluded(id) { return !!(state.excluded && state.excluded[id]); }
  function setExcluded(id, on) {
    if (!state.excluded) state.excluded = {};
    if (on) state.excluded[id] = Date.now(); else delete state.excluded[id];
    save();
  }
  // A library's excluded movies (all libraries without srcId), newest first.
  function excludedMovies(srcId) {
    return lib.filter(function (m) { return (!srcId || m.src === srcId) && isExcluded(m.id); }).sort(function (a, b) { return state.excluded[b.id] - state.excluded[a.id]; });
  }
  function load() {
    if (reading) return reading;
    var expected = revision;
    var job = (saving || Promise.resolve()).then(function () { return Store.bigGet(LIB); }).then(function (l) {
      // A scan or removal may finish while the helper is reading an older copy.
      if (revision === expected && Array.isArray(l)) lib = l.filter(function (m) { return !!source(m.src); }).sort(byTitle);
      if (!migrationChecked && typeof Media !== 'undefined' && Media.request) {
        return Media.request('library/migrate',{},60000).then(function(r){migrationChecked=!!r.migrated;migrationError=r.error?r.message:null;return lib;},function(e){migrationError=e.message;return lib;});
      }
      return lib;
    });
    reading = job;
    function done() { if (reading === job) reading = null; }
    job.then(done, done);
    return job;
  }

  // Same rule as Movies: short videos and the first seconds don't count, and the end clears it.
  function saveResume(id, pos, dur) {
    if (!(dur > 60)) return;
    if (((typeof U !== 'undefined' && U.isWatchedAt) || function (p, d) { return d > 0 && (p >= d * 0.9 || p > d - 60); })(pos, dur)) { delete state.resume[id]; markWatched(id, true, true); }
    else if (pos > 30) state.resume[id] = { pos: pos, dur: dur, at: Date.now() };
    else return;
    save();
  }
  // Where you stopped elsewhere (Trakt): kept when it's newer than this TV's own and the movie isn't watched.
  function importResume(id, pos, dur, at) {
    if (!(pos > 30) || !(dur > pos + 60) || isWatched(id)) return false;
    var cur = state.resume[id]; if (cur && cur.at >= at) return false;
    state.resume[id] = { pos: pos, dur: dur, at: at }; save(); return true;
  }
  function saveEpisodeResume(id, pos, dur) {
    if (!(pos >= 5) || !isFinite(pos) || !(dur > 0) || !isFinite(dur)) return;
    state.resume[id] = {pos:pos,dur:dur,at:Date.now()}; save();
  }
  function sourcePreference(id) { state.preferredMediaSource=id;save(); }
  function clearResume(id) { delete state.resume[id]; save(); }
  /* Watched: played to the end (or marked), for the Haven't watched shelves.  Kept by id, with when. */
  function markWatched(id, on, quiet) {
    var w = state.watched || (state.watched = {});
    if (on) { w[id] = Date.now(); delete state.resume[id]; } else delete w[id];
    if (!quiet) save();
  }
  function isWatched(id) { return !!(state.watched && state.watched[id]); }
  /* Profiles (profiles.js): each has its own resume points, watched marks and favorites.  The one in use has them in
     the usual fields; the others' wait in people[<profile id>] ('' the first profile).  state.person says whose are
     in use, so a TV closed in a profile opens with that profile's. */
  var MINE = ['resume', 'watched', 'favorites'];
  function useProfile(id) {
    id = id || '';
    var was = state.person || '';
    if (was === id) return;
    var people = state.people || (state.people = {}), out = {}, back = people[id] || {};
    MINE.forEach(function (k) { out[k] = state[k] || {}; state[k] = back[k] || {}; });
    people[was] = out; delete people[id];
    state.person = id;
    save();
  }
  function forgetProfile(id) { if (id && state.people && state.people[id]) { delete state.people[id]; save(); } }
  // Opening in a profile whose progress isn't in use here (TiviBro closed between the two saves): follow the store.
  if (typeof Store !== 'undefined' && Store.profileInUse !== undefined && Store.profileInUse !== (state.person || '')) useProfile(Store.profileInUse);

  return {
    languages: langs,
    useProfile: useProfile, forgetProfile: forgetProfile,
    gdriveKeys: gdriveKeys, gdriveAccounts: function () { return gdriveKeys().map(function (k) { return k.account; }); },
    preferredSource: function () { return state.preferredMediaSource || null; }, sourcePreference: sourcePreference, migrationError: function () { return migrationError; }, sources: function () { return state.sources.slice(); }, source: source, sourceMode: sourceMode, publicSources: publicSources, addSource: addSource, removeSource: removeSource, smbMoved: smbMoved, setLogin: setLogin, restoreSource: restoreSource,
    tmdbToken: function () { return state.tmdbToken || ''; }, trakt: trakt, setTrakt: setTrakt, sourceUpdate: sourceUpdate, setCheck: setCheck, sortList: sortList, compare: compare, setTmdbToken: setTmdbToken, isFavorite: isFavorite, toggleFavorite: toggleFavorite, sections: sections, preferences: preferences, setMetadata: setMetadata, setFormat: setFormat, markMissed: markMissed, flush: flush, applyScan: applyScan, movies: movies, load: load,
    resume: function (id) { return state.resume[id] || null; }, saveResume: saveResume, saveEpisodeResume: saveEpisodeResume, importResume: importResume, clearResume: clearResume, markWatched: markWatched, isWatched: isWatched,
    isExcluded: isExcluded, setExcluded: setExcluded, excludedMovies: excludedMovies
  };
})();
