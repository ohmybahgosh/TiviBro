/* What TiviBro has for a home screen or launcher on the same TV to show (docs/LAUNCH-API.md, "Reading from TiviBro"):
   your Favorites and recent channels with what's on, what's playing, your teams' games, reminders, recordings and
   Continue watching, each with the tivibro:// link that opens it.  The app hands it to the helper (service/homefeed.js)
   when it changes; the helper keeps it on the TV, so a launcher can read it while TiviBro is closed too.

   Nothing here is private: no logins, no stream or server addresses, only web pictures (logos and posters). */
var HomeFeed = (function () {
  'use strict';
  var V = 1, FAVS = 50, RECENTS = 12, LIST = 10, sent = '', timer = 0;

  function webOs() { return typeof PalmServiceBridge !== 'undefined' && !(typeof Platform !== 'undefined' && Platform.android); }
  // A picture the launcher can fetch itself: on the web, not the page's own blob: or data: ones, nor the helper's (its port changes).
  function pic(u) { u = String(u || ''); return /^https?:\/\//i.test(u) && !/^https?:\/\/(127\.|localhost|\[::1\])/i.test(u) ? u.slice(0, 600) : ''; }
  // tivibro://<action>[/<main>][?k=v...] (launch.js reads it back).
  function link(action, main, q) {
    var s = 'tivibro://' + action + (main != null && main !== '' ? '/' + encodeURIComponent(String(main)) : '');
    var kv = Object.keys(q || {}).filter(function (k) { return q[k] != null && q[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(String(q[k])); });
    return kv.length ? s + '?' + kv.join('&') : s;
  }
  function prog(p) { return p ? { t: String(p.t || ''), s: p.s || 0, e: p.e || 0 } : null; }

  // A channel as a launcher tile: its name, number, logo, what's on now and next, and the link that plays it.
  function chan(c) {
    var nn = typeof Epg !== 'undefined' && Epg.peek ? Epg.peek(c) : null, x = { k: c.k, name: Library.name(c), num: c.num || '', logo: pic(Views.logoOf(c)), link: link('channel', null, { key: c.k }) };
    if (nn && nn.now) x.now = prog(nn.now);
    if (nn && nn.next) x.next = prog(nn.next);
    return x;
  }
  function shown(c) { return c && !(Library.isBlocked && Library.isBlocked(c)) && !(Store.edits.hiddenChannels || {})[c.k]; }
  function channels(gid, max) {
    var l = [];
    try { l = Library.channels(gid) || []; } catch (e) { l = []; }
    return l.filter(shown).slice(0, max).map(chan);
  }

  // What's on screen: a channel (with what's on), a movie or episode, or nothing.
  function playing() {
    var c = Views.playing, v = Views.vod;
    if (Views.mode === 'vod' && v && v.meta) {
      var it = v.meta.item || {};
      return { kind: 'vod', title: String(v.meta.title || ''), img: pic((it.metadata && it.metadata.poster) || it.cover || it.poster || v.meta.poster), pos: Math.round(Player.position || 0), dur: Math.round(Player.duration || 0), paused: !!Player.paused };
    }
    if (!c) return null;
    var x = chan(c);
    x.kind = 'channel'; x.full = !!Views.full; x.paused = !!Player.paused;
    return x;
  }

  // Your teams' games of the week, on now first: the score (hidden ones left out) and links to play it or open its page.
  function teams() {
    if (typeof Sports === 'undefined' || !Sports.rows || !(Store.settings.sportsTab !== false)) return [];
    var mine = (Sports.rows() || []).filter(function (r) { return r.id === 'mine'; })[0];
    return (mine ? mine.items : []).slice(0, LIST).map(function (g) {
      var hid = Sports.hidden(g), L = Sports.league(g.lg) || {};
      return { id: g.id, lg: g.lg, league: L.short || L.name || '', s: g.s, tbd: g.tbd ? 1 : 0, state: g.state, detail: hid ? '' : String(g.detail || ''),
        name: Sports.title ? Sports.title(g) : '', teams: g.teams.map(function (t) { return { abbr: t.abbr || '', name: t.name || '', logo: pic(t.logo), score: hid || g.state === 'pre' || t.score == null ? null : t.score, mine: t.id && typeof Teams !== 'undefined' && Teams.follows(t.id) ? 1 : 0 }; }),
        play: link('game', g.id, { play: 1 }), link: link('game', g.id) };
    });
  }

  // Reminders still to come, soonest first.
  function reminders() {
    if (typeof Remind === 'undefined' || !Remind.list) return [];
    return Remind.list().slice(0, LIST).map(function (r) { return { t: r.t, ch: r.ch, k: r.k, logo: pic(r.logo), s: r.s, e: r.e, live: r.live, link: link('channel', null, { key: r.k }) }; });
  }

  // Recordings: what records now and is set to, then the newest finished, with the link that plays each.
  function recordings() {
    if (typeof Record === 'undefined' || !Record.base || !Record.base()) return null;
    var all = Record.recs || [], rank = { recording: 0, scheduled: 1, done: 2 };
    var l = all.filter(function (r) { return rank[r.status] != null; }).sort(function (a, b) {
      return rank[a.status] - rank[b.status] || (a.status === 'scheduled' ? a.start - b.start : (b.start || 0) - (a.start || 0));
    }).slice(0, LIST);
    return { now: all.filter(function (r) { return r.status === 'recording'; }).length, scheduled: all.filter(function (r) { return r.status === 'scheduled'; }).length,
      items: l.map(function (r) {
        var m = r.meta || {}, x = { id: r.id, t: r.title || '', ch: r.channel || '', st: r.status, s: r.start || 0, e: r.end || 0, poster: pic(m.poster), logo: pic(r.logo) };
        if (r.status !== 'scheduled') x.link = link('recording', r.id);
        return x;
      }) };
  }

  // Movies and episodes part-way through (boxapp.js keeps them), with where they stopped.
  function continued() {
    if (typeof BoxApp === 'undefined' || !BoxApp.continued) return [];
    return BoxApp.continued().slice(0, LIST).map(function (x) { return { t: x.t, sub: x.sub || '', kind: x.kind, img: pic(x.img), pos: x.pos, dur: x.dur, at: x.at, link: link('resume', x.k) }; });
  }

  // Everything above in one object, each part on its own so one failing leaves the rest.
  function build() {
    var out = { v: V, version: typeof TIVIBRO_VERSION !== 'undefined' ? TIVIBRO_VERSION : '' };
    var parts = { playing: playing, favorites: function () { return channels(Library.FAV, FAVS); }, recents: function () { return channels(Library.RECENT, RECENTS); },
      teams: teams, reminders: reminders, recordings: recordings, continue: continued };
    Object.keys(parts).forEach(function (k) { try { out[k] = parts[k](); } catch (e) { out[k] = k === 'playing' || k === 'recordings' ? null : []; } });
    return out;
  }

  // Hands it to the helper when it changed (the time it was made left out of the comparison).
  function send() {
    if (!webOs() || typeof Library === 'undefined' || !Library.count()) return;
    var j = build(), k = JSON.stringify(j);
    if (k === sent) return;
    j.at = Date.now();
    try {
      var b = new PalmServiceBridge();
      b.onservicecallback = function (msg) { try { if (JSON.parse(msg).returnValue === false) sent = ''; } catch (e) {} };
      b.call('luna://app.tivibro.tv.service/feed', JSON.stringify({ feed: j }));
      sent = k;
    } catch (e) { Log.debug('app', 'Launcher feed not sent: ' + (e && e.message)); }
  }
  // Soon after something changed (a Favorite, a channel), coalesced.
  function soon() { clearTimeout(timer); timer = setTimeout(send, 1500); }

  function start() {
    if (!webOs()) return;                  // an Android box has its own home screen rows (boxapp.js)
    setTimeout(send, 15000);
    setInterval(function () { if (typeof BoxApp !== 'undefined' && BoxApp.note) BoxApp.note(); send(); }, 30000);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { if (typeof BoxApp !== 'undefined' && BoxApp.note) BoxApp.note(); send(); } });
  }
  return { start: start, soon: soon, build: build, link: link };
})();
if (typeof module !== 'undefined') module.exports = HomeFeed;
