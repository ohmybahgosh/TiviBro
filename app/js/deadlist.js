/* A playlist whose channels the provider won't send (issue #25).  A list can log in fine, with an
   account that is active for months, and still have almost nothing behind it: every channel answers
   404 Not Found or 5xx, because the list is out of date or its streams only work from another
   country.  Each channel that fails like that is counted (once per channel), and so is each channel
   that plays.  When five or more have failed and next to none played, TiviBro says so once a day per
   playlist, instead of leaving it to look like one bad channel after another.

   One channel that won't play while the rest do (issue #37): a channel whose last two tries both
   failed, in the last three days, gets a small "not playing lately" mark in the channel lists, the
   guide and the phone app.  The first time it plays again the mark goes.  Kept per playlist on the TV
   (tivibro.deadCh), at most 300 channels each, so it lasts past a restart. */
var DeadList = (function () {
  'use strict';
  var KEY = 'tivibro.deadNoted', MIN = 5;
  var seen = {};          // playlist id → { fails: { channel: http }, ok: { channel: 1 } }
  var SKEY = 'tivibro.deadCh', STREAK = 2, RECENT = 3 * 24 * 3600e3, CAP = 300;
  var streaks = null;     // playlist id → { channel key: [failed tries in a row, when the last failed] }
  var listeners = [];

  /* Kept per playlist.  With several playlists on, a channel of another playlist counts for that
     playlist (its id is c.p) under its own key there, so marks stay put whichever playlist is first. */
  function plId(ch) { return (ch && ch.p) || (Store.playlist && Store.playlist.id) || ''; }
  function forPl(id) {
    if (id == null) id = (Store.playlist && Store.playlist.id) || '';
    return seen[id] || (seen[id] = { fails: {}, ok: {} });
  }
  function keyOf(ch, url) {
    if (ch && ch.p && ch.k && ch.k.indexOf(ch.p + ':') === 0) return ch.k.slice(ch.p.length + 1);
    return ch ? String(ch.k || ch.id || ch.n || '') : String(url || '');
  }

  function played(ch, url) {
    var id = plId(ch), s = forPl(id), k = keyOf(ch, url);
    s.ok[k] = 1; delete s.fails[k];
    var m = mine(id), was = isMarked(m[k]);
    if (m[k]) { delete m[k]; saveStreaks(); }
    if (was) changed(ch && ch.k || k);
  }
  // http: the provider's error code, or 0 when it answered but the TV could not play it.
  /* Answers that are about the provider, not this channel (its server down or refusing everyone: 418 on some
     provider was down, too many requests, a login it won't take): no mark, or every channel tried during an
     outage would carry one afterwards. */
  function providerWide(http) { http = +http || 0; return http === 401 || http === 403 || http === 407 || http === 418 || http === 429 || http === 456 || http === 458 || http >= 500; }
  function failed(ch, url, http) {
    var id = plId(ch), s = forPl(id), k = keyOf(ch, url);
    if (ch && k && !providerWide(http)) streak(k, ch.n, id, ch.k);
    if (!http || s.ok[k]) return;
    s.fails[k] = +http;
    check(id);
  }

  /* ---------- one channel that keeps failing ---------- */
  function now() { return Date.now(); }
  function loadStreaks() {
    if (streaks) return streaks;
    try { streaks = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { streaks = {}; }
    if (typeof streaks !== 'object' || Array.isArray(streaks)) streaks = {};
    return streaks;
  }
  function saveStreaks() { try { localStorage.setItem(SKEY, JSON.stringify(streaks || {})); } catch (e) {} }
  function mine(id) {
    var all = loadStreaks();
    if (id == null) id = (Store.playlist && Store.playlist.id) || '';
    return all[id] || (all[id] = {});
  }
  function isMarked(v) { return !!(v && v[0] >= STREAK && now() - v[1] < RECENT); }
  function streak(k, name, id, mk) {
    var m = mine(id), v = m[k], t = now();
    // Failures days apart are not a streak: start again.
    v = v && t - v[1] < RECENT ? [v[0] + 1, t] : [1, t];
    var was = isMarked(m[k]);
    m[k] = v;
    var keys = Object.keys(m);
    if (keys.length > CAP) {
      keys.sort(function (a, b) { return m[a][1] - m[b][1]; });
      for (var i = 0; i < keys.length - CAP; i++) delete m[keys[i]];
    }
    saveStreaks();
    if (isMarked(v) && !was) { changed(mk || k); if (typeof Log !== 'undefined') Log.info('app', '"' + (name || k) + '" is marked as not playing lately: its last ' + v[0] + ' tries failed'); }
  }
  function changed(k) { for (var i = 0; i < listeners.length; i++) try { listeners[i](k); } catch (e) {} }
  // Does this channel get the "not playing lately" mark?  Cheap: called for every row drawn.
  function marked(ch) {
    if (!ch) return false;
    var id = plId(ch), m = streaks ? streaks[id] : mine(id);
    return !!m && isMarked(m[keyOf(ch)]);
  }

  // Five or more failed and at most one in five played.
  function bad(s) {
    var f = Object.keys(s.fails).length, o = Object.keys(s.ok).length;
    return f >= MIN && o * 4 <= f;
  }
  function noted(id) { try { return (JSON.parse(localStorage.getItem(KEY) || '{}') || {})[id] || 0; } catch (e) { return 0; } }
  function note(id) {
    try { var m = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; m[id] = Date.now(); localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {}
  }
  function codes(s) {
    var c = {};
    Object.keys(s.fails).forEach(function (k) { var h = s.fails[k]; c[h] = (c[h] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (h) { return h + (NAMES[h] ? ' ' + NAMES[h] : ''); });
  }
  var NAMES = { 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 410: 'Gone', 451: 'Unavailable here', 500: 'Server error', 502: 'Bad Gateway', 503: 'Unavailable', 504: 'Gateway Timeout', 520: 'Unknown error', 521: 'Server down', 522: 'Timed out', 523: 'Unreachable', 524: 'Timed out' };

  function check(id) {
    var p = (id && Store.byId && Store.byId(id)) || Store.playlist || {}, s = forPl(p.id || '');
    if (!bad(s) || Date.now() - noted(p.id) < 24 * 3600e3) return;
    note(p.id);
    var part = Library.partOf ? Library.partOf(p.id) : Library.data;
    var f = Object.keys(s.fails).length, o = Object.keys(s.ok).length, exp = part && part.exp;
    var name = p.name || 'this playlist';
    Log.warn('app', 'Most channels in ' + name + ' fail: ' + f + ' did not play (' + codes(s).join(', ') + '), ' + o + ' played.  ' + (exp ? 'The account is active until ' + new Date(exp).toISOString().slice(0, 10) + '.' : ''));
    show(name, f, o, codes(s), exp, p.id);
  }
  function show(name, f, o, c, exp, id) {
    if (UI.modalOpen) return setTimeout(function () { show(name, f, o, c, exp, id); }, 4000);
    var why = 'The provider answered with errors (' + c.slice(0, 3).join(', ') + ') for ' + f + ' channels' + (o ? ', and only ' + o + ' played' : '') + '.  ' +
      (exp && exp > Date.now() ? 'The account is active until ' + new Date(exp).toLocaleDateString() + ', so' : 'This usually means') +
      ' the list itself may be out of date, or its channels only work from another country (with a VPN).';
    UI.panel('Most channels in ' + name + ' aren\'t playing', U.el('p', 'panel-text', why), [
      { label: 'OK' },
      { label: 'Reload the channel list', action: function () { App.refresh(true, id); } },
      { label: 'Playlist settings', action: function () { App.openPlaylistSettings(id); } }
    ]);
  }

  /* The dead channels Compare playlists' every-channel check found (p.deadSeed: { ids: stream ids or links }),
     marked as not playing lately the first time the playlist loads, so the "Not playing lately" rule hides them and
     they come back after three days, or when one plays, like any other mark.  Used once, then dropped.  At most CAP.
     d: the playlist's freshly loaded lists (keys as in memory).  Returns how many were marked. */
  function seed(p, d) {
    var sd = p && p.deadSeed;
    if (!sd || !d || !d.channels) return 0;
    var want = {}, m = mine(p.id || ''), n = 0, t = now();
    (sd.ids || []).forEach(function (x) { want[String(x)] = 1; });
    d.channels.forEach(function (c) {
      if (n >= CAP || !(want[String(c.id)] || (c.url && want[c.url]))) return;
      m[keyOf(c)] = [STREAK, t]; n++;
    });
    // Dropped from the stored playlist too (Store.playlist can be a copy of it).
    var q = Store.byId && Store.byId(p.id); delete p.deadSeed; if (q) delete q.deadSeed;
    saveStreaks(); Store.saveSettings();
    if (typeof Log !== 'undefined') Log.info('app', 'Compare playlists\' channel check: ' + n + ' channels of ' + (p.name || 'a playlist') + ' marked as not playing lately');
    return n;
  }

  return { played: played, failed: failed, marked: marked, seed: seed, MIN: MIN, STREAK: STREAK, RECENT: RECENT,
    onChange: function (fn) { listeners.push(fn); },
    _reset: function () { seen = {}; streaks = null; } };
})();
if (typeof module !== 'undefined') module.exports = DeadList;
