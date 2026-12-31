/* Recordings, as a screen in the side menu (record.js does the asking; service/record.js the recording).
   At the top, the USB drive and its room.  Then the list: Recording now, Downloading (movies and episodes from Movies and Shows), Scheduled, Recorded (a show recorded more
   than once is one row that opens to its recordings), and Didn't record.  On the right, the focused one: what it is,
   when, how long, how much of it you've watched.
   OK watches (from where you left off), or opens a show's recordings.  Hold OK or Red: Watch from the start, Stop,
   Cancel, Delete, Select several.  Selecting: OK ticks, Red deletes the ticked ones, Back stops selecting.
   Left on the list or Back: the side menu. */
var Recordings = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  // The helper's words for a missed recording (service/record.js missedWhy), listed so they get translated (never called).
  function helperWords() { return [T('TiviBro was fully stopped at that time (Force stop, or an app that closes other apps), and Android doesn\'t let a fully stopped app record.  Closing TiviBro from Recents is fine.'), T('TiviBro wasn\'t running on the TV at that time (the TV was unplugged or fully off, or webOS stopped TiviBro).')]; }
  void helperWords;
  var RAW = function (s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  var built = false, open_ = false, items = [], sel = 0, top = 0, openShows = {}, picking = null, timer = null, err = '', loaded = false;
  var VISIBLE = 9;

  function build() {
    if (built) return;
    built = true;
    $('viewRecordings').innerHTML =
      '<div class="rc-main"><div class="rc-head"><h1>' + T('Recordings') + '</h1><div class="rc-drive" id="rcDrive"></div></div>' +
      '<div class="rc-list" id="rcList"></div><div class="rc-empty hidden" id="rcEmpty"></div></div>' +
      '<div class="rc-side" id="rcSide"></div>';
  }

  /* ---------- what's shown ---------- */
  function startOf(r) { return r.startedAt || r.start; }
  /* The Recordings list's rows: recording now, downloads, scheduled (a rule's grouped into one), recorded (a show's
     grouped, opened or not), and the failed ones, each section with its heading. */
  function rows(recs) {
    var now = recs.filter(function (r) { return r.status === 'recording' && !r.dl; }).sort(function (a, b) { return startOf(b) - startOf(a); });
    // Movies and episodes coming down from the provider (Vod's Download to the USB drive), oldest first: the order they finish.
    var dls = recs.filter(function (r) { return r.status === 'recording' && r.dl; }).sort(function (a, b) { return startOf(a) - startOf(b); });
    var later = recs.filter(function (r) { return r.status === 'scheduled'; }).sort(function (a, b) { return a.start - b.start; });
    var done = recs.filter(function (r) { return r.status === 'done'; }).sort(function (a, b) { return startOf(b) - startOf(a); });
    var bad = recs.filter(function (r) { return /^(failed|missed|cancelled)$/.test(r.status); }).sort(function (a, b) { return startOf(b) - startOf(a); });
    var out = [];
    function head(t, n) { out.push({ head: true, label: T(t), n: n }); }
    if (now.length) { head('Recording now', now.length); now.forEach(function (r) { out.push({ r: r }); }); }
    if (dls.length) { head('Downloading', dls.length); dls.forEach(function (r) { out.push({ r: r }); }); }
    if (later.length) {
      head('Scheduled', later.length);
      // A rule's recordings (a week of them, every day): one row at its next, that opens to the rest.
      var byRule = {};
      later.forEach(function (r) { if (r.rule) (byRule[r.rule] = byRule[r.rule] || []).push(r); });
      later.forEach(function (r) {
        var g = r.rule && byRule[r.rule];
        if (!g || g.length < 2) return out.push({ r: r });
        if (g[0] !== r) return;
        out.push({ show: 'u' + r.rule, list: g, title: r.title, later: true });
        if (openShows['u' + r.rule]) g.forEach(function (x) { out.push({ r: x, inShow: 'u' + r.rule }); });
      });
    }
    // Recording rules (recrules.js): a series, or a time on chosen days; OK changes or stops one.
    var rules = Record.rules || [];
    if (rules.length) { head('Recording rules', rules.length); rules.forEach(function (u) { out.push({ rule: u }); }); }
    if (done.length) {
      head('Recorded', done.length);
      // A show recorded more than once: one row, opened with OK, its recordings newest first under it.
      var byTitle = {}, order = [];
      done.forEach(function (r) { var k = r.title.toLowerCase(); if (!byTitle[k]) { byTitle[k] = []; order.push(k); } byTitle[k].push(r); });
      order.forEach(function (k) {
        var g = byTitle[k];
        if (g.length === 1) { out.push({ r: g[0] }); return; }
        out.push({ show: k, list: g, title: g[0].title });
        if (openShows[k]) g.forEach(function (r) { out.push({ r: r, inShow: k }); });
      });
    }
    if (bad.length) { head('Didn\'t record', bad.length); bad.forEach(function (r) { out.push({ r: r }); }); }
    return out;
  }
  function focusable(i) { return items[i] && !items[i].head; }
  function keyOf(it) { return it ? (it.r ? 'r:' + it.r.id : it.show ? 's:' + it.show : it.rule ? 'u:' + it.rule.id : '') : ''; }

  /* Builds the Recordings screen again from the recordings list, keeping the focus on the same recording, and shows
     the empty screen's words when there's nothing. */
  function render() {
    if (!built) return;
    var was = keyOf(items[sel]);
    items = rows(Record.recs);
    var at = -1;
    if (was) items.forEach(function (it, i) { if (at < 0 && keyOf(it) === was) at = i; });
    sel = at >= 0 ? at : Math.min(sel, items.length - 1);
    if (!focusable(sel)) { var n = next(sel, 1); sel = n >= 0 ? n : next(sel, -1); }
    drive();
    var empty = !items.length, em = $('rcEmpty');
    em.classList.toggle('hidden', !empty);
    $('rcSide').classList.toggle('hidden', empty);
    $('viewRecordings').classList.toggle('rc-empty', empty);   // no side panel: the drive's bar keeps clear of the clock
    $('rcList').classList.toggle('hidden', empty);
    if (empty) {
      em.innerHTML = '';
      var sp = Record.space;
      var box = (typeof Platform !== 'undefined' && !!Platform.box);
      if (Record.tvh && Record.tvh()) sp = sp || { tvh: true };   // a Tvheadend server records, drive or not
      em.appendChild(U.el('b', '', !loaded ? T('Looking for recordings…') : err ? T('Recordings aren\'t available') : sp ? T('Nothing recorded yet') : box ? T('No storage to record to') : T('Plug in a USB drive to record')));
      em.appendChild(U.el('p', '', err ? err : sp ? T('In the guide, Hold OK on a programme and choose Record.  While watching, the quick menu has Record too.')
        : box ? T('The box has no room to record to.')
        : T('TiviBro records to a USB drive in the TV, into a "TiviBro Recordings" folder.  It needs a rooted TV (the Homebrew Channel): webOS keeps USB drives from apps installed in developer mode.')));
      $('rcSide').innerHTML = '';
      hints();
      return;
    }
    draw();
  }
  /* The top right: where recordings go (a USB drive, the box's storage, a network share) and, for a drive, how
     full it is in parts with a key under the bar. */
  function drive() {
    var el = $('rcDrive'), sp = Record.space;
    el.innerHTML = '';
    var sh = Record.share;
    if (!sp && sh) { el.appendChild(U.el('span', 'rc-dname', T('Network share: {x}', { x: sh.name || sh.host || 'WebDAV' }))); return; }
    // An Android box records to its own storage (or a USB drive or SD card it names; record.js drives()).
    var box = typeof Platform !== 'undefined' && !!Platform.box;
    if (!sp && Record.tvh && Record.tvh()) { el.appendChild(U.el('span', 'rc-dname', T('On the Tvheadend server'))); return; }
    if (!sp) { el.appendChild(U.el('span', 'rc-nodrive', loaded ? (box ? T('No storage to record to') : T('No USB drive')) : '')); return; }
    var gb = function (mb) { return mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : Math.max(0, mb) + ' MB'; };
    el.appendChild(U.el('span', 'rc-dname', box ? sp.name || T('The box\'s storage') : T('USB drive')));
    if (sp.totalMB > 0) {
      /* How full it is, in parts: recordings, downloads, and the rest (live pause and other files), each its own
         colour, with what each takes under the bar. */
      var used = Math.max(0, sp.totalMB - Math.max(0, sp.freeMB)), parts = driveParts(), rest = Math.max(0, used - parts.rec - parts.dl);
      var bar = U.el('i', 'rc-dbar' + (sp.low ? ' low' : ''));
      [['rec', parts.rec], ['dl', parts.dl], ['other', rest]].forEach(function (x) {
        if (x[1] <= 0) return;
        var f = U.el('b', 'p-' + x[0]); f.style.width = (100 * x[1] / sp.totalMB).toFixed(2) + '%'; bar.appendChild(f);
      });
      el.appendChild(bar);
      el.appendChild(U.el('span', 'rc-dfree' + (sp.low ? ' low' : ''), T('{x} free of {y}', { x: gb(sp.freeMB), y: gb(sp.totalMB) })));
      var key = U.el('div', 'rc-dkey');
      [['rec', T('Recordings'), parts.rec], ['dl', T('Downloads'), parts.dl], ['other', T('Other'), rest]].forEach(function (x) {
        if (x[2] <= 0) return;
        var k = U.el('span', 'p-' + x[0]); k.appendChild(U.el('i')); k.appendChild(document.createTextNode(x[1] + '  ' + gb(Math.round(x[2])))); key.appendChild(k);
      });
      el.appendChild(key);
    }
  }
  // What recordings and downloads take on the drive, in MB (downloads still coming count what has come).
  function driveParts() {
    var rec = 0, dl = 0;
    (Record.recs || []).forEach(function (r) { if (r.where === 'tvh') return;   // on the Tvheadend server, not this drive
      var mb = (r.bytes || 0) / 1048576; if (r.dl) dl += mb; else if (r.status === 'done' || r.status === 'recording') rec += mb; });
    return { rec: rec, dl: dl };
  }
  function len(s) { if (!s) return ''; var m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : Math.max(1, m) + ' min'; }
  function seen(r) { var p = Record.posOf(r.id), d = r.dur || (p && p.d) || 0; return p && d ? U.clamp(p.t / d, 0, 1) : 0; }
  // A download's progress: "45% of 2.1 GB", or what has come so far when the provider gave no size.
  // A download's progress, or that it waits its turn (the helper downloads one at a time).
  function dlSays(r) {
    if (r.waiting) return T('Waiting: one download at a time');
    var got = r.total ? T('{n}% of {x}', { n: Math.floor((r.bytes || 0) * 100 / r.total), x: Record.sizeOf(r.total) }) : T('{x} so far', { x: Record.sizeOf(r.bytes || 0) });
    // How fast it comes, as the helper measures it (issue #331): "45% of 2.1 GB, 24.3 Mbps".
    if (!(r.rate > 0)) return got;
    // And about how long is left at that speed, once the size is known: "45% of 2.1 GB, 24.3 Mbps, about 6 min left".
    var left = r.total > r.bytes ? (r.total - r.bytes) / r.rate : 0;
    return got + ', ' + T('{x} Mbps', { x: (r.rate * 8 / 1e6).toFixed(1) }) + (left > 0 ? ', ' + T('about {x} left', { x: len(left) }) : '');
  }
  function subOf(r) {
    var bits = [Record.whenOf(r)];
    if (r.channel && r.channel !== r.title) bits.push(r.channel);
    if (r.status === 'scheduled') bits.push(U.hhmm(r.start) + ' – ' + U.hhmm(r.end));
    if (r.status === 'scheduled' && over(r)) bits.push(T('more at once than your provider allows'));
    else if (r.dur && !r.dl) bits.push(len(r.dur));
    if (r.dl && r.status === 'recording') bits.push(dlSays(r));
    else if (r.bytes) bits.push(Record.sizeOf(r.bytes));
    if (r.conv && r.conv.running) bits.push(T('converting {n}%', { n: r.conv.pct || 0 }));
    if (r.status !== 'done' && r.status !== 'recording' && r.error) bits.push(T(r.error));          // the helper's words, translated when known
    return bits.filter(Boolean).join('   ·   ');
  }
  /* A scheduled one that would make more recordings at once than the provider allows (its account says how many):
     it may fail, or cut the channel being watched. */
  function over(r) {
    var c = r.key && Library.find ? Library.find(r.key) : null, max = c ? Record.limitOf(c) : 0;
    return !!max && Record.overlapping(c, r.start, r.end, r.id) + 1 > max;
  }
  function iconOf(it) {
    if (it.rule) return it.rule.kind === 'series' ? 'rec' : 'history';
    if (it.show) return 'folder';
    var s = it.r.status;
    return s === 'recording' ? 'rec' : s === 'scheduled' ? 'history' : s === 'done' ? 'play' : 'warn';
  }
  /* Draws the Recordings list: the rows around the focused one, each with its poster or icon, title, times, badges
     (REC, DL, NEW, LIMIT) and progress line. */
  function draw() {
    var list = $('rcList');
    // Scrolled so the focused row stays in view, a row of context above it.
    if (sel < top + 1) top = Math.max(0, sel - 1);
    if (sel > top + VISIBLE - 2) top = Math.min(Math.max(0, items.length - VISIBLE), sel - VISIBLE + 2);
    list.innerHTML = '';
    items.slice(top, top + VISIBLE).forEach(function (it, k) {
      var i = top + k;
      if (it.head) { var h = U.el('div', 'rc-headrow'); h.appendChild(document.createTextNode(it.label)); h.appendChild(U.el('span', 'rc-n', String(it.n))); list.appendChild(h); return; }
      var row = U.el('div', 'rc-row' + (i === sel ? ' focus' : '') + (it.inShow ? ' sub' : '') + (it.r ? ' st-' + it.r.status : it.rule ? ' rule' : ' show'));
      // Selecting: a box on what can be deleted (not one still recording, not a show's row).
      if (picking) row.appendChild(U.el('span', 'rc-tick' + (it.r && it.r.status !== 'recording' ? (picking[it.r.id] ? ' on' : '') : ' none')));
      // Its poster when TMDB knows it (record.js asks), else what it is.
      var mt = metaOf(it);
      if (mt && mt.poster) { var pw = U.el('span', 'rc-poster'), pim = U.el('img'); pim.src = mt.poster; pim.alt = ''; pim.decoding = 'async'; pim.onerror = function () { pw.innerHTML = UI.icon(iconOf(it)); pw.className = 'rc-ic'; }; pw.appendChild(pim); row.appendChild(pw); }
      else { var ic = U.el('span', 'rc-ic'); ic.innerHTML = UI.icon(iconOf(it)); row.appendChild(ic); }
      var txt = U.el('div', 'rc-txt');
      if (it.rule) {
        txt.appendChild(U.el('b', '', RAW(it.rule.title || it.rule.channel)));
        txt.appendChild(U.el('small', '', RecRules.describe(it.rule)));
      } else if (it.show) {
        txt.appendChild(U.el('b', '', RAW(it.title)));
        txt.appendChild(U.el('small', '', it.later ? T('{n} scheduled', { n: it.list.length }) + '   ·   ' + T('next {x}', { x: Record.whenOf(it.list[0]) })
          : T('{n} recordings', { n: it.list.length }) + '   ·   ' + T('newest {x}', { x: Record.whenOf(it.list[0]) })));
      } else {
        txt.appendChild(U.el('b', '', RAW(it.inShow ? Record.whenOf(it.r) : it.r.title)));
        txt.appendChild(U.el('small', '', it.inShow ? (it.r.status === 'scheduled' ? U.hhmm(it.r.start) + ' – ' + U.hhmm(it.r.end) : [it.r.dur ? len(it.r.dur) : '', it.r.bytes ? Record.sizeOf(it.r.bytes) : ''].filter(Boolean).join('   ·   ')) : subOf(it.r)));
        // A line under it: how much you've watched, how far a recording now has got, or how much has come down.
        var f = it.r.status === 'done' ? seen(it.r) : 0, cls = 'rc-seen';
        if (it.r.status === 'recording' && it.r.dl && it.r.total) { f = U.clamp((it.r.bytes || 0) / it.r.total, 0, 1); cls += ' dl'; }
        else if (it.r.status === 'recording' && !it.r.dl && it.r.end > it.r.start) { f = U.clamp((Date.now() - it.r.start) / (it.r.end - it.r.start), 0, 1); cls += ' rec'; }
        if (f > 0.02) { var bar = U.el('i', cls), fill = U.el('b'); fill.style.width = Math.round(f * 100) + '%'; bar.appendChild(fill); txt.appendChild(bar); }
      }
      row.appendChild(txt);
      if (it.r && it.r.status === 'scheduled' && over(it.r)) row.appendChild(U.el('span', 'rc-badge over', T('LIMIT')));
      else if (it.r && it.r.status === 'recording') row.appendChild(U.el('span', 'rc-badge rec' + (it.r.dl ? ' dl' : ''), it.r.dl ? T('DL') + (it.r.total && !it.r.waiting ? ' ' + Math.floor((it.r.bytes || 0) * 100 / it.r.total) + '%' : '') : '● ' + T('REC')));
      else if (it.r && it.r.status === 'done' && !Record.posOf(it.r.id)) row.appendChild(U.el('span', 'rc-badge new', T('NEW')));
      else if (it.show) row.appendChild(U.el('span', 'rc-chev', openShows[it.show] ? '▾' : '▸'));
      row.addEventListener('click', function () { sel = i; draw(); ok(); });
      row.addEventListener('mousemove', function () { if (UI.pointer && sel !== i) { sel = i; draw(); } });
      list.appendChild(row);
    });
    side();
    hints();
  }
  function metaOf(it) { var r = it && (it.r || (it.list && it.list[0])); var m = r && r.meta; return m && !m.miss ? m : null; }
  /* Draws the right side of Recordings: the focused recording's or show's poster, facts, description, where it is on
     the drive, and its buttons. */
  function side() {
    var el = $('rcSide'), it = items[sel];
    el.innerHTML = '';
    if (!it || it.head) return;
    if (it.rule) return ruleSide(it.rule, el);
    var r = it.r || it.list[0], mt = metaOf(it);
    // TMDB's backdrop behind the top of the panel, and its poster; else the channel's logo.
    var bd = mt && (mt.backdropHd || mt.backdrop);
    if (bd) { var b = U.el('div', 'rc-bd'); b.style.backgroundImage = 'url("' + bd + '")'; el.appendChild(b); el.classList.add('has-bd'); } else el.classList.remove('has-bd');
    if (mt && mt.poster) { var pi = U.el('img', 'rc-bigposter'); pi.src = mt.poster; pi.alt = ''; pi.onerror = function () { this.remove(); }; el.appendChild(pi); }
    else if (r.logo) { var im = U.el('img', 'rc-logo'); im.src = r.logo; im.onerror = function () { this.remove(); }; el.appendChild(im); }
    el.appendChild(U.el('h2', '', RAW(it.show ? it.title : r.title)));
    if (mt) { var f0 = [mt.year, mt.genre, mt.rating ? '★ ' + mt.rating : ''].filter(Boolean).join('   ·   '); if (f0) el.appendChild(U.el('div', 'rc-tmdb', f0)); }
    if (r.ep && !it.show) el.appendChild(U.el('div', 'rc-ep', r.ep));
    if (r.channel && r.channel !== r.title) el.appendChild(U.el('div', 'rc-ch', RAW(r.channel)));
    if (it.later) {
      el.appendChild(U.el('div', 'rc-facts', T('{n} scheduled', { n: it.list.length }) + '   ·   ' + T('next {x}', { x: Record.whenOf(it.list[0]) })));
      var u = Record.rules.filter(function (x) { return x.id === it.list[0].rule; })[0];
      if (u) el.appendChild(U.el('div', 'rc-facts', RecRules.describe(u)));
      return;
    }
    if (it.show) {
      var total = 0, bytes = 0; it.list.forEach(function (x) { total += x.dur || 0; bytes += x.bytes || 0; });
      el.appendChild(U.el('div', 'rc-facts', T('{n} recordings', { n: it.list.length }) + '   ·   ' + len(total) + '   ·   ' + Record.sizeOf(bytes)));
      if (mt && mt.plot) el.appendChild(U.el('p', 'rc-plot', RAW(mt.plot)));
      var credit = U.tvdbCredit ? U.tvdbCredit(mt) : null; if (credit) el.appendChild(credit);
      return;
    }
    var st = (r.dl ? { recording: T('Downloading'), done: T('Downloaded'), failed: T('Didn\'t download') } : {})[r.status] || { recording: T('Recording now'), scheduled: T('Scheduled'), done: T('Recorded'), failed: T('Didn\'t record'), missed: T('Missed'), cancelled: T('Cancelled') }[r.status] || r.status;
    var meta = U.el('div', 'rc-meta');
    meta.appendChild(U.el('span', 'gd-badge' + (r.status === 'recording' ? ' rec' : r.status === 'scheduled' ? ' up' : ''), st));
    meta.appendChild(document.createTextNode(Record.whenOf(r)));
    el.appendChild(meta);
    var facts = [];
    // Where a download comes from: the playlist's name (several playlists on, discussion #36).
    if (r.dl && r.dl !== 'programme' && r.channel) facts.push(T('From {x}', { x: r.channel }));
    if (r.status === 'scheduled') facts.push(U.hhmm(r.start) + ' – ' + U.hhmm(r.end) + '  (' + T('with a few minutes either side') + ')');
    else if (r.status === 'recording' && r.dl) facts.push(dlSays(r));
    else if (r.status === 'recording') facts.push(T('until {t}', { t: U.hhmm(r.end) }));
    if (r.dur && !r.dl) facts.push(len(r.dur));
    if (r.bytes && !(r.dl && r.status === 'recording')) facts.push(Record.sizeOf(r.bytes));
    if (r.gaps) facts.push(T('{n} short gaps (the provider dropped the connection)', { n: r.gaps }));
    if (facts.length) el.appendChild(U.el('div', 'rc-facts', facts.join('   ·   ')));
    if (r.error && r.status !== 'done') el.appendChild(U.el('div', 'rc-err', T(r.error)));
    if (r.conv && r.conv.running) el.appendChild(U.el('div', 'rc-facts', T('Converting to MP4: {n}%', { n: r.conv.pct || 0 })));
    else if (r.conv && r.conv.error) el.appendChild(U.el('div', 'rc-err', T('Couldn\'t convert: {x}', { x: r.conv.error })));
    // Where it is on the drive, for adding it to Plex, Jellyfin or Kodi (a TV and a Movies library).
    if (r.where === 'tvh') el.appendChild(U.el('div', 'rc-facts', T('On the Tvheadend server')));
    else if (r.status === 'done' && r.folder) el.appendChild(U.el('div', 'rc-facts', T('On the drive: {x}', { x: 'TiviBro Recordings/' + r.folder }) + (r.kind === 'mp4' || r.kind === 'mkv' ? '   ·   ' + r.kind.toUpperCase() : '')));
    var plot = mt && mt.plot || r.desc;
    if (plot) el.appendChild(U.el('p', 'rc-plot', RAW(plot)));
    var credit2 = U.tvdbCredit ? U.tvdbCredit(mt) : null; if (credit2) el.appendChild(credit2);
    var p = Record.posOf(r.id), f = seen(r);
    if (r.status === 'done' && p && f > 0.02) {
      var w = U.el('div', 'rc-watched'), bar = U.el('i', 'rc-seen big'), fill = U.el('b'); fill.style.width = Math.round(f * 100) + '%'; bar.appendChild(fill);
      w.appendChild(bar); w.appendChild(U.el('span', '', f >= (U.watchedFrac ? U.watchedFrac() : 0.9) ? T('Watched') : T('Stopped at {t}', { t: Record.hms(p.t) })));
      el.appendChild(w);
    }
  }
  // A rule on the right: what it records, and what it has scheduled and recorded.
  function ruleSide(u, el) {
    el.classList.remove('has-bd');
    el.appendChild(U.el('h2', '', RAW(u.title || u.channel)));
    el.appendChild(U.el('div', 'rc-meta', u.kind === 'series' ? T('Records every episode') : T('Records at a set time')));
    el.appendChild(U.el('div', 'rc-facts', RecRules.describe(u)));
    var mine = Record.recs.filter(function (r) { return r.rule === u.id; });
    var soon = mine.filter(function (r) { return r.status === 'scheduled'; }).sort(function (a, b) { return a.start - b.start; });
    var got = mine.filter(function (r) { return r.status === 'done'; }).length;
    el.appendChild(U.el('div', 'rc-facts', T('{n} scheduled', { n: soon.length }) + '   ·   ' + T('{n} recorded', { n: got })));
    if (soon[0]) el.appendChild(U.el('div', 'rc-facts', T('Next: {x}', { x: Record.whenOf(soon[0]) + (soon[0].channel !== u.channel ? '  ·  ' + soon[0].channel : '') })));
    var left = RecRules.skippedOf(u.id);
    if (left) el.appendChild(U.el('div', 'rc-err', T('{n} left out: more at once than your provider allows', { n: left })));
    if (u.kind === 'series' && !soon.length) el.appendChild(U.el('p', 'rc-plot', T('Nothing coming up in the guide yet.  TiviBro looks again whenever the guide loads, and every half hour.')));
  }
  function hints() {
    if (!open_ || Views.tab !== 'recordings') return;
    if (picking) { var n = Object.keys(picking).length; return UI.hints([['', 'OK  tick or untick', 'ok'], ['red', n ? T('Delete {n}', { n: n }) : 'Delete'], ['', 'Back  done', 'back']]); }
    var it = items[sel];
    if (!it) return UI.hints([['', 'Back  menu', 'back']]);
    if (it.rule) return UI.hints([['', 'OK  change or stop', 'ok'], ['', 'Back  menu', 'back'], ['red', 'Options']]);
    var okSay = it.show ? (openShows[it.show] ? 'OK  close' : 'OK  open') : it.r.status === 'scheduled' ? 'OK  options' : it.r.bytes > 0 ? (Record.posOf(it.r.id) && seen(it.r) > 0.02 && seen(it.r) < (U.watchedFrac ? U.watchedFrac() : 0.9) ? 'OK  resume' : 'OK  watch') : 'OK  options';
    UI.hints([['', okSay, 'ok'], ['', 'Hold OK  options', 'hold'], ['', 'Back  menu', 'back'], ['red', 'Options']]);
  }

  /* ---------- doing ---------- */
  function next(from, dir) { for (var i = from + dir; i >= 0 && i < items.length; i += dir) if (focusable(i)) return i; return -1; }
  function ok() {
    var it = items[sel];
    if (!it || it.head) return;
    if (it.rule) { if (!picking) RecRules.options(it.rule); return; }
    if (picking) { if (it.r && it.r.status === 'recording') { U.toast(T('Stop a recording before deleting it')); return; } if (it.r) { if (picking[it.r.id]) delete picking[it.r.id]; else picking[it.r.id] = 1; draw(); } else if (it.show) { openShows[it.show] = true; render(); } return; }
    if (it.show) { openShows[it.show] = !openShows[it.show]; render(); return; }
    if (it.r.bytes > 0 && (it.r.status === 'done' || it.r.status === 'recording')) return watch(it.r, false);
    options();
  }
  function watch(r, fromStart) { Record.watch(r, fromStart || r.status === 'recording', resume); }
  /* Hold OK in Recordings: watch, from the start, stop, convert, delete, a show's or a rule's options, by what the
     row is. */
  function options() {
    var it = items[sel];
    if (!it || it.head) return;
    if (it.rule) return RecRules.options(it.rule);
    var out = [];
    if (it.show) {
      out.push({ label: openShows[it.show] ? 'Close' : 'Show its recordings', icon: 'folder', action: function () { openShows[it.show] = !openShows[it.show]; render(); } });
      // A rule's recordings still to come: the rule is what to change (deleting them, the rule would schedule them again).
      var u0 = it.later && Record.rules.filter(function (x) { return x.id === it.list[0].rule; })[0];
      if (u0) out.push({ label: 'Change or stop the rule…', icon: 'edit', sub: RecRules.describe(u0), action: function () { RecRules.options(u0); } });
      else out.push({ label: T('Delete all {n}', { n: it.list.length }), icon: 'trash', action: function () { ask(it.list); } });
    } else {
      var r = it.r, p = Record.posOf(r.id);
      if (r.bytes > 0 && r.status === 'done') {
        out.push({ label: p && seen(r) > 0.02 && seen(r) < (U.watchedFrac ? U.watchedFrac() : 0.9) ? T('Resume from {t}', { t: Record.hms(p.t) }) : 'Watch', icon: 'play', action: function () { watch(r, false); } });
        if (p && p.t > 30) out.push({ label: 'Watch from the start', icon: 'replay', action: function () { watch(r, true); } });
      }
      if (r.bytes > 0 && r.status === 'recording' && !r.dl) out.push({ label: 'Watch from the start', icon: 'play', sub: r.where === 'share' ? T('while it records, up to 10 minutes behind') : T('while it records'), action: function () { watch(r, true); } });
      if (r.dl && (r.status === 'failed' || r.status === 'cancelled')) out.push({ label: 'Try the download again', icon: 'replay', sub: T('from the start, after the ones waiting'), action: function () { Record.retry(r.id).then(render); } });
      if (r.status === 'recording' && r.dl) out.push({ label: 'Cancel the download', icon: 'stop', sub: T('what came so far is deleted'), action: function () { Record.stop(r.id).then(render); } });
      else if (r.status === 'recording') out.push({ label: 'Stop recording', icon: 'stop', sub: T('keeps what\'s recorded'), action: function () { Record.stop(r.id).then(render); } });
      if (r.status === 'scheduled') out.push({ label: 'Cancel recording', icon: 'stop', sub: U.hhmm(r.start), action: function () { Record.stop(r.id).then(render); } });
      if (r.status === 'done' && r.bytes > 0 && r.conv && r.conv.running) out.push({ label: T('Converting to MP4: {n}%', { n: r.conv.pct || 0 }), icon: 'history', sub: T('it carries on in the background') });
      else if (Record.canConvert(r)) out.push({ label: 'Convert to MP4', icon: 'film', sub: T('one file with its details inside, for Plex and Apple TV'), action: function () { Record.convert(r.id).then(render); } });
      if (r.status !== 'recording') out.push({ label: 'Delete', icon: 'trash', sub: r.bytes ? T('{x} freed', { x: Record.sizeOf(r.bytes) }) : '', action: function () { ask([r]); } });
      if (p && r.status === 'done') out.push({ label: 'Mark as not watched', icon: 'eye', action: function () { Record.forget(r.id); render(); } });
    }
    out.push({ label: 'Select several…', icon: 'check', sub: T('to delete more than one'), action: function () { picking = {}; if (it.r && it.r.status !== 'recording') picking[it.r.id] = 1; draw(); } });
    out.push(newItem());
    UI.menu(RAW(it.show ? it.title : it.r.title), out, null, { sub: it.r ? Record.whenOf(it.r) : '' });
  }
  /* New recording…: a custom recording on the channel playing or played last (the guide's Hold OK menu has it for any
     channel). */
  function newItem() {
    var c = Views.playing || Views.lastPlayed;
    return { label: 'New recording…', icon: 'rec', sub: c ? RAW(Library.name(c)) : T('Hold OK on a channel in the guide'), action: function () {
      if (c) RecRules.timeForm(c); else U.toast(T('In the guide, Hold OK on a channel and choose Custom recording'), 5000);
    } };
  }
  function ask(list) {
    list = list.filter(function (r) { return r.status !== 'recording'; });
    if (!list.length) { U.toast(T('Stop a recording before deleting it')); return; }
    var bytes = 0; list.forEach(function (r) { bytes += r.bytes || 0; });
    var title = list.length === 1 ? T('Delete "{x}"?', { x: list[0].title }) : T('Delete {n} recordings?', { n: list.length });
    UI.confirm(title + (bytes ? '  (' + Record.sizeOf(bytes) + ')' : ''), 'Delete', function () {
      (function one(i) {
        if (i >= list.length) { picking = null; U.toast(list.length === 1 ? T('Deleted') : T('Deleted {n} recordings', { n: list.length })); return render(); }
        Record.remove(list[i].id).then(function () { one(i + 1); }, function () { one(i + 1); });
      })(0);
    });
  }

  /* The list's buttons: ▲ ▼ and CH +/- move, OK watches or opens, Red (or Menu ≡), Hold OK or Info the options or,
     while selecting, deleting the ticked ones; Back goes up the list, then to the side menu. */
  function keys(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    if (a === 'back') {
      if (picking) { picking = null; draw(); return true; }
      // Further down the list: back to its top first; from there, the menu.
      var first = next(-1, 1);
      if (first >= 0 && sel > first) { sel = first; draw(); return true; }
      Views.tabBar(restore); return true;
    }
    if (a === 'left') { Views.tabBar(restore); return true; }
    if (!items.length) return true;
    if (a === 'up' || a === 'down') { var n = next(sel, a === 'up' ? -1 : 1); if (n >= 0) { sel = n; draw(); } }
    else if (a === 'chup' || a === 'chdown') { var d = a === 'chup' ? -1 : 1, m = sel; for (var k = 0; k < VISIBLE - 2; k++) { var x = next(m, d); if (x < 0) break; m = x; } sel = m; draw(); }
    else if (a === 'ok' || a === 'right') { if (a === 'ok') ok(); }
    else if (a === 'red' || a === 'hold' || a === 'info') {
      if (picking) { var ids = Object.keys(picking); if (ids.length) ask(Record.recs.filter(function (r) { return picking[r.id]; })); else U.toast(T('Tick the ones to delete with OK')); }
      else options();
    }
    return true;
  }
  function restore() { UI.setHandler(keys); hints(); }
  function refresh() {
    return Record.list().then(function () { loaded = true; err = ''; if (open_ && Views.tab === 'recordings' && !Views.full) render(); },
      function (e) { loaded = true; err = e && e.message || ''; if (open_ && Views.tab === 'recordings' && !Views.full) render(); });
  }
  // Back from watching one: the same row, brought up to date.
  function resume() { if (!open_) return open(); UI.setHandler(keys); render(); refresh(); }
  function open() {
    build(); open_ = true; picking = null;
    UI.setHandler(keys);
    render();
    refresh();
    clearInterval(timer);
    // Sizes and lengths grow while something records.
    // Every 3 s while one converts, to show how far it is.
    var tick = 0;
    timer = setInterval(function () {
      var busy = Record.recs.some(function (x) { return x.conv && x.conv.running; });
      if (++tick % (busy ? 1 : 3) === 0 && open_ && Views.tab === 'recordings' && !Views.full && !UI.modalOpen) refresh();
    }, 3333);
  }
  function leave() { open_ = false; picking = null; clearInterval(timer); }

  return { open: open, resume: resume, leave: leave, render: render, get items() { return items; } };
})();
