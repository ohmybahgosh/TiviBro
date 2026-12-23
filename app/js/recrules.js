/* Recording rules: a series ("Record every episode", from the guide's Hold OK menu) or a time ("Custom recording…":
   a channel, a time, a length, once or on chosen days).  The helper keeps the rules with the recordings
   (service/record.js), so the phone and the web editor see them and they outlive the app's storage; it also deletes
   a rule's oldest recordings past its "keep the last N".
   The app does the matching, as it holds the guide: a sweep schedules what each rule finds in the week ahead, when
   TiviBro starts, every half hour, after a rule changes, and when the guide has loaded.  Scheduled recordings are
   the helper's, so they record with TiviBro closed (and on a box that has gone to sleep).
   A sweep never schedules more recordings at once than the provider allows (Library.maxConn): one it leaves out is
   counted on the rule, and the Recordings screen says so. */
var RecRules = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var AHEAD = 7 * 864e5, busy = false, again = false, skipped = {};

  /* ---------- matching (pure, for the tests) ---------- */
  function same(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
  /* A time rule's recordings from now to `ahead` later: [{ s, e }].  Once (no days): its one start, until it has
     ended.  Repeating: its time of day on each chosen day (0 Sunday to 6 Saturday, local time), from the day it was
     set for; one still on (started last night) counts. */
  function occurrences(rule, now, ahead) {
    var out = [], dur = +rule.dur || 0, first = new Date(rule.start);
    if (!dur || !rule.start) return out;
    if (!rule.days || !rule.days.length) { if (rule.start + dur > now && rule.start < now + ahead) out.push({ s: rule.start, e: rule.start + dur }); return out; }
    var base = new Date(Math.max(now, rule.start)), n = Math.ceil(ahead / 864e5);
    for (var i = -1; i <= n; i++) {
      var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, first.getHours(), first.getMinutes(), 0, 0), s = d.getTime();
      if (s < rule.start - 1000 || s + dur <= now || s >= now + ahead || rule.days.indexOf(d.getDay()) < 0) continue;
      out.push({ s: s, e: s + dur });
    }
    return out;
  }
  /* What tells one episode from another: the guide's episode number, else the start of its description; '' when the
     guide gives neither (each showing counts as its own then). */
  function epKey(p) { if (p.ep) return 'e:' + String(p.ep).replace(/\s+/g, '').toLowerCase(); var d = String(p.d || '').trim().toLowerCase(); return d.length >= 20 ? 'd:' + d.slice(0, 120) : ''; }
  /* A series rule's programmes, from what the guide holds: hits is [{ c, p }] (the channel and programme), on the
     rule's channel or any.  Left out: ones over, more than `ahead` away, an episode already scheduled for the rule
     (or, new episodes only, already recorded too), and the same showing twice (one channel each).  New episodes only:
     when the guide marks new ones for this show, only those; else episodes not recorded before. */
  function pickSeries(rule, hits, recs, now, ahead) {
    var mine = recs.filter(function (r) { return r.rule === rule.id; }), had = {}, out = [], seen = {};
    mine.forEach(function (r) { if (r.epk && (r.status === 'scheduled' || r.status === 'recording' || (rule.newOnly && r.status === 'done'))) had[r.epk] = 1; });
    var marks = hits.some(function (h) { return h.p.n; });
    hits.forEach(function (h) {
      var p = h.p;
      if (!same(p.t, rule.title) || p.e <= now || p.s >= now + ahead || p.rp) return;
      if (rule.newOnly && marks && !p.n) return;
      var k = epKey(p), at = p.t.toLowerCase() + '|' + p.s;
      if ((k && had[k]) || seen[at]) return;
      // Already in the list for this rule (by its channel and time), or a recording made by hand covers it.
      if (mine.some(function (r) { return r.key === h.c.k && Math.abs(r.start - p.s) < 20 * 60000; })) return;
      if (recs.some(function (r) { return !r.rule && r.key === h.c.k && r.status === 'scheduled' && r.start <= p.s && r.end >= p.e; })) return;
      seen[at] = 1; if (k) had[k] = 1;
      out.push(h);
    });
    return out.sort(function (a, b) { return a.p.s - b.p.s; });
  }

  /* ---------- the sweep ---------- */
  function chOf(key) { return typeof Library !== 'undefined' && Library.find ? Library.find(key) : null; }
  // The guide's programmes with this title: the rule's channel's, or every channel's (one channel for each guide id).
  function hitsFor(rule) {
    if (!rule.any) {
      var ch = chOf(rule.key), l = ch ? Epg.request(ch) || [] : [];
      return l.map(function (p) { return { c: ch, p: p }; });
    }
    var found = Epg.search ? Epg.search(function (t) { return same(t, rule.title); }, 400) : [];
    var want = {}, byId = {}; found.forEach(function (r) { want[r.key] = 1; });
    var all = Library.mixList ? Library.mixList('search') : Library.data.channels;
    // The rule's own channel first, then Favorites, for a guide id that several channels share.
    var home = chOf(rule.key), hid = home && Epg.epgId(home);
    if (hid && want[hid]) byId[hid] = home;
    for (var j = 0; j < all.length; j++) { var id = Epg.epgId(all[j]); if (id && want[id] && (!byId[id] || (Library.isFav(all[j].k) && !Library.isFav(byId[id].k))) && (!home || byId[id] !== home) && Library.shownAnywhere(all[j])) byId[id] = all[j]; }
    return found.map(function (r) { return { c: byId[r.key] || chOf(r.key), p: r.p }; }).filter(function (h) { return h.c; });
  }
  // What each rule would schedule now: [{ rule, c, start, end, title, ep, epk, desc }].
  function plan(now) {
    var out = [];
    Record.rules.forEach(function (rule) {
      if (rule.kind === 'time') {
        var ch = chOf(rule.key); if (!ch) return;
        occurrences(rule, now, AHEAD).forEach(function (o) {
          var epk = 't:' + o.s;
          if (Record.recs.some(function (r) { return r.rule === rule.id && r.epk === epk; })) return;
          out.push({ rule: rule, c: ch, start: o.s, end: o.e, title: rule.title || Library.name(ch), epk: epk });
        });
        return;
      }
      // A rule a Tvheadend server keeps records there by itself: its channels are left to it.
      var hits = hitsFor(rule);
      if (rule.tvh) { if (!rule.any) return; hits = hits.filter(function (h) { return !(Record.isTvh(h.c) && Store.plOf(h.c).id === rule.tvh.pl); }); }
      pickSeries(rule, hits, Record.recs, now, AHEAD).forEach(function (h) {
        var desc = ''; try { desc = Epg.desc ? Epg.desc(h.c, h.p) || '' : ''; } catch (e) {}
        out.push({ rule: rule, c: h.c, start: h.p.s - Record.padB(), end: h.p.e + Record.padA(), title: h.p.t, ep: h.p.ep || '', epk: epKey(h.p) || 's:' + h.p.s, desc: desc });
      });
    });
    return out.sort(function (a, b) { return a.start - b.start; });
  }
  /* Schedules what the rules find, one at a time, never past the provider's limit; then the list once. */
  function sweep() {
    if (typeof Record === 'undefined' || !Record.base() || !Record.rules.length || typeof Epg === 'undefined') return Promise.resolve(0);
    if (busy) { again = true; return Promise.resolve(0); }
    busy = true; skipped = {};
    var todo = plan(Date.now()), made = 0;
    function one(i) {
      if (i >= todo.length) return Promise.resolve();
      var x = todo[i], max = Record.limitOf(x.c);
      if (max && Record.overlapping(x.c, x.start, x.end) + 1 > max) {
        skipped[x.rule.id] = (skipped[x.rule.id] || 0) + 1;
        if (typeof Log !== 'undefined') Log.warn('record', 'A rule left out "' + x.title + '" at ' + U.hhmm(x.start) + ': more recordings at once than the provider allows (' + max + ')');
        return one(i + 1);
      }
      return Record.scheduleRaw(x.c, { start: x.start, end: x.end, title: x.title, ep: x.ep, epk: x.epk, rule: x.rule.id, desc: x.desc }).then(function (r) {
        made++;
        Record.recs.push(r);     // counted for the next one's overlap, before the list is asked again
        if (typeof Log !== 'undefined') Log.info('record', 'Rule "' + (x.rule.title || x.title) + '" scheduled ' + x.title + ' at ' + new Date(x.start).toLocaleString());
      }, function () {}).then(function () { return one(i + 1); });
    }
    return one(0).then(function () { return made ? Record.list() : null; }).then(function () {
      busy = false;
      if (again) { again = false; setTimeout(sweep, 1000); }
      return made;
    }, function () { busy = false; return made; });
  }
  // How many showings a rule left out on its last sweep (over the connection limit).
  function skippedOf(id) { return skipped[id] || 0; }

  /* ---------- forms (UI.menu rows Left and Right change) ---------- */
  var DAYSETS = [['once', []], ['daily', [0, 1, 2, 3, 4, 5, 6]], ['weekdays', [1, 2, 3, 4, 5]], ['weekends', [0, 6]], ['chosen', null]];
  function repeatSay(k) { return k === 'once' ? T('Once') : k === 'daily' ? T('Every day') : k === 'weekdays' ? T('Monday to Friday') : k === 'weekends' ? T('Saturday and Sunday') : T('Chosen days'); }
  function loc() { return typeof I18n !== 'undefined' && I18n.locale ? I18n.locale() : undefined; }
  function dayName(d, long) { var x = new Date(2024, 0, 7 + d); return x.toLocaleDateString(loc(), { weekday: long ? 'long' : 'short' }); }
  function repeatOf(days) {
    var k = (days || []).join();
    for (var i = 0; i < DAYSETS.length - 1; i++) if (DAYSETS[i][1].join() === k) return DAYSETS[i][0];
    return 'chosen';
  }
  function daysSay(days) { var r = repeatOf(days); return r === 'chosen' ? days.map(function (d) { return dayName(d); }).join(', ') : repeatSay(r); }
  function lenSay(ms) { var m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; }
  function keepSay(n) { return n ? T('the last {n}', { n: n }) : T('all of them'); }
  function dateSay(t) {
    var d = new Date(t), today = new Date(), k = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);
    return k === 0 ? T('Today') : k === 1 ? T('Tomorrow') : d.toLocaleDateString(loc(), { weekday: 'short', month: 'short', day: 'numeric' });
  }
  // A row that Left and Right change: its value at the right between arrows.
  function stepper(label, say, step, ok) { return { label: label, raw: true, get sub() { return '‹  ' + say() + '  ›'; }, step: step, action: ok }; }

  /* Custom recording: on channel ch (or the rule being changed), a start, a length and a repeat.  Once is a plain
     scheduled recording; on chosen days it's a rule.  f: the form's values, kept when a choice opened from it (the
     days, the name) comes back; at: the row to focus. */
  function timeForm(ch, rule, at, f) {
    var now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), Math.ceil((now.getMinutes() + 1) / 5) * 5);
    f = f || (rule ? { start: rule.start, dur: rule.dur, days: rule.days.slice(), title: rule.title, keep: rule.keep || 0 }
      : { start: d0.getTime(), dur: 60 * 60000, days: [], title: Library.name(ch), keep: 0 });
    var items = [];
    function again(row) { timeForm(ch, rule, items.indexOf(row), f); }
    function save() {
      if (!f.days.length) return once();
      // A repeating rule counts from today at its time (the sweep skips a time already passed).
      var t = new Date(f.start), n = new Date(), start = new Date(n.getFullYear(), n.getMonth(), n.getDate(), t.getHours(), t.getMinutes()).getTime();
      var nr = { id: rule ? rule.id : '', kind: 'time', key: ch.k, channel: Library.name(ch), title: String(f.title || Library.name(ch)).slice(0, 200), start: start, dur: f.dur, days: f.days, keep: f.keep, created: rule ? rule.created : Date.now() };
      saved(nr, rule, T('Will record {x}', { x: nr.title }) + ', ' + daysSay(f.days) + ' ' + U.hhmm(start));
    }
    // Once: scheduled as it is (a rule being changed to once stops, its recordings still to come with it).
    function once() {
      if (f.start + f.dur <= Date.now()) { U.toast(T('That time has passed')); return again(rows.at); }
      Record.guard(ch, f.start, f.start + f.dur, function () {
        (rule ? dropRule(rule) : Promise.resolve()).then(function () {
          return Record.scheduleRaw(ch, { start: f.start, end: f.start + f.dur, title: f.title });
        }).then(function () {
          U.toast(T('Will record {x}', { x: f.title }) + ', ' + dateSay(f.start) + ' ' + U.hhmm(f.start), 5000);
          return Record.list();
        }).then(refresh, function (e) { U.toast(T('Couldn\'t schedule it: {x}', { x: e && e.message || '' }), 6000); });
      });
    }
    function setRepeat(k) { var s = DAYSETS.filter(function (x) { return x[0] === k; })[0]; if (s && s[1]) f.days = s[1].slice(); }
    var rows = {
      repeat: stepper(T('Repeat'), function () { return daysSay(f.days); }, function (dir) {
        var keys = DAYSETS.map(function (x) { return x[0]; }), i = keys.indexOf(repeatOf(f.days)), n = keys[(i + dir + keys.length) % keys.length];
        if (n === 'chosen') f.days = [new Date(f.start).getDay()]; else setRepeat(n);
        again(rows.repeat);      // Date and Keep come and go with it
      }, function () { chooseDays(f, function () { again(rows.repeat); }); }),
      at: stepper(T('Starts at'), function () { return U.hhmm(f.start); }, function (dir, big) { f.start += dir * (big ? 60 : 5) * 60000; }),
      name: { label: T('Name'), raw: true, get sub() { return RAW(f.title); }, action: function () { UI.prompt(T('Name for the recording'), f.title, function (v) { if (String(v).trim()) f.title = String(v).trim(); again(rows.name); }, null, false, 'OK', null, function () { again(rows.name); }); } }
    };
    items = [
      { label: RAW(Library.name(ch)), raw: true, sub: T('Channel'), icon: 'list' },
      rows.repeat,
      f.days.length ? null : stepper(T('Date'), function () { return dateSay(f.start); }, function (dir) { var n = f.start + dir * 864e5; if (n + f.dur > Date.now() && n < Date.now() + 14 * 864e5) f.start = n; }),
      rows.at,
      stepper(T('Length'), function () { return lenSay(f.dur); }, function (dir, big) { f.dur = U.clamp(f.dur + dir * (big ? 30 : 5) * 60000, 5 * 60000, 12 * 3600e3); }),
      rows.name,
      f.days.length ? stepper(T('Keep'), function () { return keepSay(f.keep); }, function (dir) { f.keep = U.clamp(f.keep + dir, 0, 50); }) : null,
      { label: rule ? T('Save changes') : T('Record'), raw: true, icon: 'rec', action: save }
    ].filter(Boolean);
    UI.menu(rule ? T('Change recording') : T('Custom recording'), items, null, { sub: T('Left and Right change a value'), at: at, atTab: 0 });
  }
  // Chosen days: OK ticks or unticks each; Done (or Back) goes back to the form.
  function chooseDays(f, back, at) {
    var order = [1, 2, 3, 4, 5, 6, 0];
    UI.menu(T('Which days?'), order.map(function (d, i) {
      var on = f.days.indexOf(d) >= 0;
      return { label: (on ? '✓  ' : '') + dayName(d, true), raw: true, current: i === at, action: function () {
        if (on) { if (f.days.length > 1) f.days = f.days.filter(function (x) { return x !== d; }); } else f.days = f.days.concat([d]).sort();
        chooseDays(f, back, i);
      } };
    }).concat([{ label: T('Done'), raw: true, action: back }]), back, { at: at, atTab: 0 });
  }

  /* Record every episode: of the show called title, on channel ch or any, every showing or new episodes only. */
  function seriesForm(ch, title, rule) {
    var f = rule ? { any: !!rule.any, newOnly: !!rule.newOnly, keep: rule.keep || 0 } : { any: false, newOnly: true, keep: 0 };
    var home = (rule && chOf(rule.key)) || ch;
    var items = [
      { label: RAW(title), raw: true, sub: T('Show'), icon: 'film' },
      stepper(T('Channels'), function () { return f.any ? T('Any channel') : RAW(home ? Library.name(home) : rule.channel); }, function () { f.any = !f.any; }),
      stepper(T('Episodes'), function () { return f.newOnly ? T('New ones only') : T('Every showing'); }, function () { f.newOnly = !f.newOnly; }),
      stepper(T('Keep'), function () { return keepSay(f.keep); }, function (dir) { f.keep = U.clamp(f.keep + dir, 0, 50); }),
      { label: rule ? T('Save changes') : T('Record every episode'), raw: true, icon: 'rec', action: function () {
        var nr = { id: rule ? rule.id : '', kind: 'series', title: title, key: home ? home.k : rule.key, channel: home ? Library.name(home) : rule.channel, any: f.any, newOnly: f.newOnly, keep: f.keep, created: rule ? rule.created : Date.now() };
        saved(nr, rule, T('Recording every episode of {x}', { x: title }));
      } }
    ];
    UI.menu(rule ? T('Change series recording') : T('Record every episode'), items, null, { sub: T('Left and Right change a value') });
  }
  // A rule kept by the helper, then swept at once; what it scheduled is said.
  function refresh() { if (typeof Recordings !== 'undefined' && typeof Views !== 'undefined' && Views.tab === 'recordings') Recordings.render(); }
  function saved(nr, was, say) {
    store(nr, was, say).then(function (line) { U.toast(line, 6000); refresh(); }, function (e) { U.toast(T('Couldn\'t save it: {x}', { x: e && e.message || '' }), 6000); });
  }
  /* The rule kept by the helper (a rule changed: what it had scheduled goes, and the sweep schedules again by it),
     then swept; answers with what to say: say, how many it scheduled and how many it left out. */
  function store(nr, was, say) {
    return (was ? unServer(was) : Promise.resolve()).then(function () { return toServer(nr); }).then(function (on) {
      if (on) say = T('The Tvheadend server records every episode of {x}', { x: nr.title });
      return Record.ruleOp({ op: 'save', rule: nr, reset: !!was });
    }).then(function (rules) {
      var id = nr.id || (rules.filter(function (u) { return u.kind === nr.kind && u.key === nr.key && u.title === nr.title; }).pop() || {}).id;
      return sweep().then(function (n) {
        return say + (n ? '.  ' + T('{n} scheduled', { n: n }) : '') + (skippedOf(id) ? '.  ' + T('{n} left out: more at once than your provider allows', { n: skippedOf(id) }) : '');
      });
    });
  }
  /* ---------- series rules on a Tvheadend server (discussion #509) ----------
     A series rule whose channel is a Tvheadend channel is also the server's own autorec, so the server records new
     episodes with TiviBro closed and the TV off.  The rule keeps the autorec's id (rule.tvh { pl, uuid }); the sweep
     leaves that server's channels to it.  Changing or stopping the rule deletes the autorec (the server cancels what
     it had scheduled), and a change makes a new one. */
  function toServer(nr) {
    delete nr.tvh;
    var home = nr.kind === 'series' ? chOf(nr.key) : null;
    if (!home || !Record.isTvh(home)) return Promise.resolve(false);
    var pl = Store.plOf(home);
    return Record.tvhAsk(pl, { op: 'autorec', title: nr.title, ch: nr.any ? '' : home.url.slice(4), newOnly: !!nr.newOnly, keep: nr.keep || 0 }).then(function (j) {
      if (!j.id) throw new Error('the server made no rule');
      nr.tvh = { pl: pl.id, uuid: j.id };
      return true;
    });
  }
  function unServer(rule) {
    if (!rule || !rule.tvh) return Promise.resolve();
    var pl = Store.byId(rule.tvh.pl);
    // The server unreachable or the playlist gone: the rule still goes here (the server's autorec stays, said in the log).
    return Record.tvhAsk(pl, { op: 'unautorec', id: rule.tvh.uuid }).catch(function (e) { if (typeof Log !== 'undefined') Log.warn('record', 'Couldn\'t remove the rule on the Tvheadend server: ' + (e && e.message || e)); });
  }
  // A rule stopped: the server's autorec first, then the rule and what the helper had scheduled for it.
  function dropRule(rule) { return unServer(rule).then(function () { return Record.ruleOp({ op: 'delete', id: rule.id, cancel: true }); }); }

  /* From the phone app (phone.js, the recordings ask's op 'rule'): a rule made or changed there.  spec: { id (to
     change one), kind 'series' or 'time', k (the channel), title, any, nw (new episodes only), keep, start, dur, days }.
     A time with no days is one recording at that time, as Custom recording's Once is on the TV.  Answers with the
     line the phone shows. */
  function fromPhone(spec) {
    var ch = chOf(String(spec.k || '')), was = spec.id ? Record.rules.filter(function (u) { return u.id === spec.id; })[0] : null;
    if (!ch && !(was && was.kind === 'series')) return Promise.reject(new Error(T('Its channel isn\'t in your lists any more')));
    var keep = U.clamp(+spec.keep || 0, 0, 50), title = String(spec.title || '').trim();
    if (spec.kind === 'series') {
      if (!title) return Promise.reject(new Error('not a recording rule'));
      return store({ id: was ? was.id : '', kind: 'series', title: title, key: ch ? ch.k : was.key, channel: ch ? Library.name(ch) : was.channel, any: !!spec.any, newOnly: !!spec.nw, keep: keep, created: was ? was.created : Date.now() },
        was, T('Recording every episode of {x}', { x: title }));
    }
    var start = +spec.start || 0, dur = U.clamp(+spec.dur || 0, 5 * 60000, 12 * 3600e3), days = (spec.days || []).map(Number).filter(function (d, i, l) { return d >= 0 && d <= 6 && l.indexOf(d) === i; }).sort();
    title = title || Library.name(ch);
    if (!start) return Promise.reject(new Error('not a recording rule'));
    if (!days.length) {
      if (start + dur <= Date.now()) return Promise.reject(new Error(T('That time has passed')));
      return (was ? dropRule(was) : Promise.resolve()).then(function () {
        return Record.scheduleRaw(ch, { start: start, end: start + dur, title: title });
      }).then(function () { return Record.list(); }).then(function () { refresh(); return T('Will record {x}', { x: title }) + ', ' + dateSay(start) + ' ' + U.hhmm(start); });
    }
    var t = new Date(start), n = new Date(), at = new Date(n.getFullYear(), n.getMonth(), n.getDate(), t.getHours(), t.getMinutes()).getTime();
    return store({ id: was ? was.id : '', kind: 'time', key: ch.k, channel: Library.name(ch), title: title.slice(0, 200), start: at, dur: dur, days: days, keep: keep, created: was ? was.created : Date.now() },
      was, T('Will record {x}', { x: title }) + ', ' + daysSay(days) + ' ' + U.hhmm(at)).then(function (line) { refresh(); return line; });
  }
  // Stop a rule from the phone: its recordings still to come go, what it recorded stays.
  function stopRule(id) {
    return dropRule(Record.rules.filter(function (u) { return u.id === String(id || ''); })[0] || { id: String(id || '') }).then(function () { refresh(); return T('Stopped.  What it recorded stays.'); });
  }
  /* Stop a rule: its recordings still to come are cancelled, what it recorded stays. */
  function remove(rule) {
    UI.confirm(T('Stop "{x}"?', { x: rule.title || rule.channel }), 'Stop the rule', function () {
      dropRule(rule).then(function () {
        U.toast(T('Stopped.  What it recorded stays.'));
        refresh();
      }, function (e) { U.toast(T('Couldn\'t stop it: {x}', { x: e && e.message || '' }), 6000); });
    });
  }
  function edit(rule) {
    if (rule.kind === 'series') return seriesForm(chOf(rule.key), rule.title, rule);
    var ch = chOf(rule.key);
    if (!ch) { U.toast(T('Its channel isn\'t in your lists any more')); return; }
    timeForm(ch, rule);
  }
  /* What the Recordings screen and menus say about a rule: when, where, and how many it keeps. */
  function describe(rule) {
    var bits = rule.kind === 'series' ? [rule.any ? T('any channel') : RAW(rule.channel), rule.newOnly ? T('new episodes') : T('every showing')]
      : [RAW(rule.channel), (rule.days.length ? daysSay(rule.days) : dateSay(rule.start)) + ' ' + U.hhmm(rule.start), lenSay(rule.dur)];
    if (rule.keep) bits.push(T('keeps the last {n}', { n: rule.keep }));
    if (rule.tvh) bits.push(T('on the Tvheadend server'));
    return bits.join('   ·   ');
  }
  function RAW(s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; }

  /* For the guide's Hold OK menu, on channel c with programme p in focus: Record every episode (or the rule there
     is), and Custom recording. */
  function menuItems(c, p) {
    if (typeof Record === 'undefined' || !Record.base() || !c) return [];
    var out = [];
    if (p && p.t && p.e > Date.now() && !p.up) {
      var has = Record.rules.filter(function (r) { return r.kind === 'series' && same(r.title, p.t); })[0];
      out.push(has ? { label: 'Series recording…', icon: 'rec', sub: describe(has), action: function () { options(has); } }
        : { label: 'Record every episode…', icon: 'rec', sub: RAW(p.t), action: function () { seriesForm(c, p.t); } });
    }
    out.push({ label: 'Custom recording…', icon: 'history', sub: T('a time and length, once or on chosen days'), action: function () { timeForm(c); } });
    return out;
  }
  // A rule's own menu (the Recordings screen, the guide): change it or stop it.
  function options(rule) {
    UI.menu(RAW(rule.title || rule.channel), [
      { label: 'Change…', icon: 'edit', action: function () { edit(rule); } },
      { label: 'Stop the rule', icon: 'stop', sub: T('what it recorded stays'), action: function () { remove(rule); } }
    ], null, { sub: describe(rule) });
  }

  var timer = null, lastGuide = 0;
  /* Swept 20 s after TiviBro starts, every half hour, and when the guide has loaded more (a minute apart at most:
     the guide says so often while it loads). */
  function start() {
    if (timer) return;
    if (Epg.onUpdate) Epg.onUpdate(function (k) {
      if (k !== null || !Record.rules.length || Date.now() - lastGuide < 60000) return;
      lastGuide = Date.now(); setTimeout(sweep, 5000);
    });
    setTimeout(function () { Record.list().then(sweep, function () {}); }, 20000);
    timer = setInterval(function () { Record.list().then(sweep, function () {}); }, 30 * 60000);
  }

  return { start: start, sweep: sweep, menuItems: menuItems, options: options, describe: describe, skippedOf: skippedOf, timeForm: timeForm, fromPhone: fromPhone, stopRule: stopRule,
    _occurrences: occurrences, _pickSeries: pickSeries, _epKey: epKey };
})();
if (typeof module !== 'undefined') module.exports = RecRules;
