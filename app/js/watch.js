/* Watchlist: words and names to look for in the guide ("Yankees", "Bluey", "Gordon Ramsay").
   Every few minutes, and whenever the guide loads, programmes coming up in the next hours whose
   title has one of them as a whole word get a reminder (or just a message, Settings > Guide,
   start screen, reminders > Watchlist).  Each programme is handled once: a reminder you cancel
   does not come back.  Lives in the playlist's edits, so a backup and the web editor carry it.
   Each word can also look in programme descriptions (d: a local station's "NFL Football" names the teams
   only there, a cooking show its chef) and keep to your Favorites (fav), both from the word's menu. */
var Watch = (function () {
  'use strict';
  var L = Library, timer = 0, lastScan = 0, PER_WORD = 5;

  function list() { var e = Store.edits; if (!Array.isArray(e.watchlist)) e.watchlist = []; return e.watchlist; }
  function seen() { var e = Store.edits; if (!e.watchSeen || typeof e.watchSeen !== 'object') e.watchSeen = {}; return e.watchSeen; }
  function ahead() { return (+Store.settings.watchAhead || 24) * 3600e3; }
  function norm(q) { return String(q || '').replace(/\s+/g, ' ').trim().slice(0, 60); }
  function has(q) { q = norm(q).toLowerCase(); return list().some(function (w) { return w.q.toLowerCase() === q; }); }

  /* Description hits, looked for in the background (Epg.findDesc: the helper for a big guide) and kept a few
     minutes for each word that has descriptions on: { q: { at, list: [{ c, p }], busy } }.  When an answer
     brings something new, the watchlist looks again, quietly. */
  var descs = {}, DESC_EVERY = 5 * 60000;
  function descHits(w) {
    var d = descs[w.q] || (descs[w.q] = { at: 0, list: [], busy: false, n: -1 });
    if (d.busy || Date.now() - d.at < DESC_EVERY || typeof Epg === 'undefined' || !Epg.findDesc) return d.list;
    d.busy = true;
    Epg.findDesc([w.q], 300).then(function (res) {
      var now = Date.now(), byEpg = epgChannels();
      d.list = res.map(function (r) { return { c: L.find(r.key) || byEpg[r.key], p: r.p }; })
        .filter(function (r) { return r.c && r.p && r.p.t && r.p.s > now && Search.visible(r.c); });
      d.at = now; d.busy = false;
      if (d.list.length !== d.n) { d.n = d.list.length; if (list().indexOf(w) >= 0) scan(true); }
    }, function () { d.at = Date.now(); d.busy = false; });
    return d.list;
  }
  // A guide's channel id to one channel in your lists (an XMLTV guide's hits come back by its ids).
  function epgChannels() {
    var out = {};
    if (!Epg.xml) return out;
    L.data.channels.forEach(function (c) { var id = Epg.epgId(c); if (id && (!out[id] || (!Search.visible(out[id]) && Search.visible(c)))) out[id] = c; });
    return out;
  }

  /* What is coming up for one word (or the word's entry, with its options), or for all of them: [{ c, p, w }],
     soonest first. */
  function upcoming(q) {
    var now = Date.now(), to = now + ahead(), out = [], dup = {};
    var words = q ? [typeof q === 'object' ? q : list().filter(function (w) { return w.q === q; })[0] || { q: q }] : list();
    words.forEach(function (w) {
      var take = function (r) {
        if (w.fav && !L.isFav(r.c.k)) return;
        var k = r.p.t.toLowerCase() + '|' + r.p.s;
        if (dup[k]) return;
        dup[k] = 1; out.push({ c: r.c, p: r.p, w: w.q });
      };
      Search.find(w.q, { word: true, from: now, to: to }).forEach(take);
      if (w.d) descHits(w).forEach(function (r) { if (r.p.s >= now && r.p.s <= to) take(r); });
    });
    // Games of the teams you follow (Settings > Sports), when their reminders are on.
    // Not a team turned off in Settings > Sports > Each team (teamsRemindOff).
    var remindOff = Store.settings.teamsRemindOff || [];
    if (!q && typeof Teams !== 'undefined' && Teams.remindOn()) Teams.games(ahead(), true).forEach(function (g) {
      if (g.p.s <= now || remindOff.indexOf(g.team.id) >= 0) return;
      var k = g.p.t.toLowerCase() + '|' + g.p.s;
      if (dup[k]) return;
      dup[k] = 1;
      // ESPN's start when the guide says another (a channel's 12:55 lead-in for a 1:00 kick-off): the reminder is for the game.
      var gp = g.espn && Math.abs(g.espn.s - g.p.s) > 5 * 60000 && Math.abs(g.espn.s - g.p.s) < 3 * 3600e3 ? { s: g.espn.s, e: g.p.e, t: g.p.t } : g.p;
      out.push({ c: g.c, p: gp, w: 'team:' + g.team.id });
    });
    out.sort(function (a, b) { return a.p.s - b.p.s; });
    return out;
  }

  // Already reminded: this programme, or (for a team) any of its games starting within 90 minutes: the same game.
  function reminded(c, p, w) {
    var close = typeof Teams !== 'undefined' && Teams.CLOSE ? Teams.CLOSE : 90 * 60000;
    return Store.edits.reminders.some(function (x) {
      return ((x.k === c.k || x.t === p.t) && x.s === p.s) || (/^team:/.test(w || '') && x.w === w && Math.abs(x.s - p.s) < close);
    });
  }

  // Look now.  quiet: no message (the first look after adding a word says its own thing).
  /* Team reminders against the guide as it is now: a game the provider moved to another channel moves with
     it, and one its channel no longer carries (another game in its slot) and that's nowhere else goes. */
  function recheck(now) {
    if (typeof Teams === 'undefined' || !Teams.recheck) return;
    var rem = Store.edits.reminders, changed = false;
    for (var i = rem.length - 1; i >= 0; i--) {
      var r = rem[i];
      if (!/^team:/.test(r.w || '') || r.s < now - 60000) continue;
      var x = null;
      try { x = Teams.recheck(r, now); } catch (e) {}
      if (!x) continue;
      if (x.c) { Log.info('watch', 'Reminder for "' + r.t + '" moved to ' + L.name(x.c) + ' at ' + U.hhmm(x.p.s) + ': its channel lists ' + (x.now || 'something else') + ' now'); r.k = x.c.k; r.s = x.p.s; r.e = x.p.e; r.t = x.p.t; mark(r); changed = true; }
      else if (x.gone) { Log.info('watch', 'Dropped the reminder for "' + r.t + '": ' + (x.replay ? 'the guide lists it as a replay, not the game' : 'no longer in the guide' + (x.now ? ' (its channel lists ' + x.now + ')' : ''))); rem.splice(i, 1); changed = true; }
    }
    if (changed) { Store.saveEdits(); if (typeof Remind !== 'undefined') Remind.sync(true); }
  }
  /* ESPN's schedule for the followed teams' leagues, read at most every half hour while team reminders are on: what
     rules out a replay (Teams.espnSays).  When it's in, the guide is looked at again (recheck drops what it rules out). */
  var espnAt = 0;
  function espnAhead() {
    if (typeof Sports === 'undefined' || !Sports.readAhead || !Sports.followedLeagues || Date.now() - espnAt < 30 * 60000) return;
    espnAt = Date.now();
    Sports.readAhead(Sports.followedLeagues(), Math.min(3, Math.ceil(ahead() / 86400e3))).then(function () { scan(true); }, function () {});
  }
  /* Looks through the guide for your watchlist words and teams, and sets reminders for what it finds.  quiet: no
     messages.  Returns what it found. */
  function scan(quiet) {
    tidy();
    recheck(Date.now());
    var teams = typeof Teams !== 'undefined' && Teams.remindOn();
    if (teams) espnAhead();
    if ((!list().length && !teams) || !L.data.channels.length) return [];
    lastScan = Date.now();
    var s = seen(), now = Date.now(), found = [], remind = Store.settings.watchAction !== 'tell';
    Object.keys(s).forEach(function (k) { if (s[k] < now) delete s[k]; });
    // A word that matches a lot ("News") never floods the TV: at most PER_WORD of its reminders wait at
    // a time; the next ones are set as those go by.
    var pending = {};
    Store.edits.reminders.forEach(function (x) { if (x.w && x.s > now) pending[x.w] = (pending[x.w] || 0) + 1; });
    upcoming().forEach(function (r) {
      var k = r.p.t.toLowerCase() + '|' + r.p.s;
      if (s[k] || !Parental.blockedOk(r.c)) return;
      if (remind) {
        if ((pending[r.w] || 0) >= PER_WORD) return;
        // A team's game set earlier at another time, when the channels now agree on this one (Teams' vote): moved.
        if (/^team:/.test(r.w)) Store.edits.reminders.forEach(function (x) {
          if (x.w === r.w && x.s > now && x.s !== r.p.s && Math.abs(x.s - r.p.s) < (Teams.CLOSE || 90 * 60000) && Math.abs(x.s - r.p.s) > 10 * 60000) {
            Log.info('watch', 'Moved the reminder for "' + r.p.t + '" to ' + U.hhmm(r.p.s) + ': most channels list it then');
            x.k = r.c.k; x.s = r.p.s; x.e = r.p.e; x.t = r.p.t; mark(x);
          }
        });
        if (!reminded(r.c, r.p, r.w)) { Store.edits.reminders.push(mark({ k: r.c.k, s: r.p.s, e: r.p.e, t: r.p.t, w: r.w })); pending[r.w] = (pending[r.w] || 0) + 1; Log.info('remind', 'Reminder set: ' + r.p.t + ' at ' + U.hhmm(r.p.s) + ' (' + (/^team:/.test(r.w) ? 'My teams' : 'watchlist: ' + r.w) + ')'); }
      } else if (found.length >= PER_WORD * 2) return;
      s[k] = r.p.e;
      found.push(r);
    });
    Store.saveEdits();
    if (found.length) {
      Log.info('watch', 'Watchlist found ' + found.length + ' programme(s)');
      // Settings > Notifications > Watchlist finds: off, the reminders are set quietly.
      if (!quiet && Store.settings.watchNotice !== false) {
        var f = found[0], what = '"' + f.p.t + '" ' + U.day(f.p.s).toLowerCase() + ' ' + U.hhmm(f.p.s) + ' on ' + L.name(f.c);
        U.notice('Watchlist: ' + what + (found.length > 1 ? ', and ' + (found.length - 1) + ' more' : '') + (remind ? '.  Reminder' + (found.length > 1 ? 's' : '') + ' set.' : '.'), 7000);
      }
    }
    return found;
  }

  function add(q) {
    q = norm(q);
    if (q.length < 2) return false;
    if (has(q)) { U.toast('"' + q + '" is already on your watchlist'); return false; }
    list().push({ q: q, at: Date.now() });
    Store.saveEdits();
    scan(true);
    var n = upcoming(q).length, h = +Store.settings.watchAhead || 24, tell = Store.settings.watchAction === 'tell';
    U.toast('Added "' + q + '" to your watchlist.  ' + (!n ? 'Nothing in the next ' + h + ' hours yet; TiviBro keeps looking.' :
      n + ' coming up in the next ' + h + ' hours' + (tell ? '.' : n > PER_WORD ? '; reminders set for the next ' + PER_WORD + ', and more as those go by.' : ', reminders set.')), 6000);
    return true;
  }
  function remove(q) {
    var l = list(), i = l.findIndex(function (w) { return w.q === q; });
    if (i < 0) return;
    l.splice(i, 1);
    delete descs[q];
    // Reminders it set for programmes still to come go with it.
    Store.edits.reminders = Store.edits.reminders.filter(function (r) { return r.w !== q; });
    Store.saveEdits();
    // The TV's alerts and the phone's notifications follow at once (the helper's list; the phone asks it).
    if (typeof Remind !== 'undefined' && Remind.sync) Remind.sync(true);
  }

  /* Team reminders that aren't games: an earlier TiviBro (alpha 45 to 48) set reminders for team
     channels' placeholders ("Future events for Detroit Tigers not found yet", "No future events scheduled")
     and their "Next game: ..." blocks.  Those go, here and on the helper, at every start and look. */
  // A team reminder set now was checked as a game (Teams.games): say so, so tidy() never doubts it.
  /* g is the version of Teams' rules it was checked with: one set under older rules is looked at again (a
     basketball game of a school was a football reminder before rules 2; rules 3 checks the team's own
     sport, with college basketball added), and if it's still a game the
     next look sets it again. */
  function mark(r) { if (/^team:/.test(r.w || '')) r.g = Teams.RULES || 1; return r; }
  // Not worth a reminder: a guide placeholder, or a team reminder that isn't a game.  Started or not:
  // one that began while TiviBro was closed would otherwise come up the moment it opens.
  function doubtful(r) {
    if (typeof Teams === 'undefined' || !Teams.isGame) return false;
    if (Teams.placeholder(r.t)) return true;
    if (!/^team:/.test(r.w || '')) return false;
    // A game's overtime block or a replay: an earlier TiviBro set these too (before alpha 84).
    if (Teams.aroundGame && Teams.aroundGame(r.t)) return true;
    if (r.g && r.g >= (Teams.RULES || 1)) return false;          // g: checked as a game when it was set
    var c = L.find(r.k), g = c && L.data.groups ? L.data.groups.filter(function (x) { return x.id === c.g; })[0] : null;
    var lg = /^team:([a-z]+):/.exec(r.w);
    return !Teams.isGame(r.t, c ? c.n + (g ? ' | ' + g.name : '') : '', lg ? lg[1] : '');
  }
  /* Tidies the watchlist's reminders: drops ones that no longer fit (a team's game that isn't one), and keeps one
     reminder per game.  Returns how many it dropped. */
  function tidy() {
    if (typeof Teams === 'undefined' || !Teams.isGame) return 0;
    var rem = Store.edits.reminders, keep = rem.filter(function (r) { return !doubtful(r); });
    /* One reminder a game for a team: the same two teams within 12 hours are one game (an earlier TiviBro
       set one for each channel's time and the replays).  The earliest stays. */
    if (Teams.matchup) {
      var firsts = {}, near = {}, close = Teams.CLOSE || 90 * 60000;
      var named = function (r) { var c = L.find(r.k); return Teams.matchup(r.t, c ? c.n : ''); };
      // The listing that names the game first, then the earliest.
      keep = keep.slice().sort(function (a, b) {
        var ta = /^team:/.test(a.w || ''), tb = /^team:/.test(b.w || '');
        if (ta && tb && a.w === b.w && Math.abs(a.s - b.s) < close) { var na = !!named(a), nb = !!named(b); if (na !== nb) return na ? -1 : 1; }
        return a.s - b.s;
      }).filter(function (r) {
        if (!/^team:/.test(r.w || '')) return true;
        /* Two of a team's games starting within 90 minutes are one game, whatever the listing says ("Live: NFL
           Football" on the local CBS station and "Detroit Lions at Miami Dolphins" on the team's channel). */
        var nl = near[r.w] || (near[r.w] = []);
        if (nl.some(function (s) { return Math.abs(s - r.s) < close; })) return false;
        var m = named(r);
        if (m) {
          var key = r.w + '|' + m, l = firsts[key] || (firsts[key] = []);
          if (l.some(function (s) { return Math.abs(s - r.s) < Teams.SAME_GAME; })) return false;
          l.push(r.s);
        }
        nl.push(r.s);
        return true;
      });
    }
    var gone = rem.length - keep.length;
    if (!gone) return 0;
    Store.edits.reminders = keep;
    Store.saveEdits();
    Log.info('watch', 'Removed ' + gone + ' reminder(s) that were not programmes or games');
    if (typeof Remind !== 'undefined' && Remind.sync) Remind.sync(true);
    return gone;
  }

  function start() {
    tidy();
    clearInterval(timer);
    timer = setInterval(function () { scan(false); }, 10 * 60000);
    // A guide that just loaded is the best moment to look.
    var soon = U.debounce(function () { if (Date.now() - lastScan > 60000) scan(false); }, 8000);
    Epg.onUpdate(function (k) { if (!k) soon(); });
  }

  /* A word's option on or off (d: descriptions too, fav: Favorites only), from its menu in Settings.  Reminders
     it set that no longer fit go; the next look sets the ones that now do. */
  function setOpt(q, key, on) {
    var w = list().filter(function (x) { return x.q === q; })[0];
    if (!w || (key !== 'd' && key !== 'fav')) return;
    if (on) w[key] = 1; else delete w[key];
    if (key === 'd') delete descs[q];          // descriptions on: looked for afresh (Favorites only keeps what was found)
    var keep = upcoming(w), fits = {};
    keep.forEach(function (r) { fits[r.c.k + '|' + r.p.s] = 1; });
    Store.edits.reminders = Store.edits.reminders.filter(function (r) { return r.w !== q || r.s <= Date.now() || fits[r.k + '|' + r.s]; });
    Store.saveEdits();
    scan(true);
    if (typeof Remind !== 'undefined') Remind.sync(true);
  }

  return { recheck: function () { recheck(Date.now()); }, tidy: tidy, doubtful: doubtful, list: list, add: add, remove: remove, has: has, upcoming: upcoming, setOpt: setOpt, scan: scan, start: start };
})();
