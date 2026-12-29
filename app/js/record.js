/* Recording live channels to a USB drive (the helper does the work: service/record.js).
   From the guide (Hold OK on a programme: Record, or Record from now on what's on) and fullscreen (the quick menu:
   Record), and the list under Recordings… (the guide's Hold OK menu, and the quick menu) to watch, stop or delete.
   The channel's address is the one the player uses (through the helper's relay), so its User-Agent, headers and a
   portal's links all apply.  A recording uses its own connection to the provider. */
var Record = (function () {
  'use strict';
  var L = Library;
  // Minutes before and after a programme (Settings > Recording and live pause), 2 and 5 at first.
  function padB() { var v = Store.settings.recPadBefore; return (v == null ? 2 : +v) * 60000; }
  function padA() { var v = Store.settings.recPadAfter; return (v == null ? 5 : +v) * 60000; }
  var last = { recs: [], at: 0 }, rules = [], drive = false, space = null, parts = [], pick = '', pauseHere = false, pauseShare = false, share = null;

  function T(s, o) { var t = typeof I18n !== 'undefined' ? I18n.t(s) : s; return t.replace(/\{(\w+)\}/g, function (a, k) { return o && o[k] != null ? o[k] : a; }); }
  // The helper's address, or '' without one (every Record and live pause entry asks here first).
  function base() { return Net.port ? 'http://127.0.0.1:' + Net.port : ''; }
  function api(path, body, again) {
    if (!base()) return Promise.reject(new Error('TiviBro\'s helper isn\'t running, and it does the recording'));
    var init = body ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' };
    return Net.ctlFetch(base() + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j && j.error || 'HTTP ' + r.status); e.code = j && j.code; throw e; }
        // webOS refused the helper the root agent: started from here, then asked once more (issue #587).
        if (j && j.agentDenied && !again) return agentHere().then(function (ok) { return ok ? api(path, body, true) : j; });
        return j;
      });
    });
  }
  /* The recording agent (root, for USB drives and formatting) started by the page through the Homebrew Channel.  webOS 26
     refuses the Homebrew Channel's exec to TiviBro's helper ("Denied method call"), while the page may still call it,
     as the update does.  The helper hands over the line to run; tried once every 10 minutes at most. */
  var agentTried = 0;
  function agentHere() {
    if (typeof PalmServiceBridge === 'undefined' || Date.now() - agentTried < 600000) return Promise.resolve(false);
    agentTried = Date.now();
    return api('/record/agent-cmd', null, true).then(function (j) {
      return new Promise(function (res) {
        var done = false, t = setTimeout(function () { fin(false, 'no answer'); }, 5000);
        function fin(ok, why) { if (done) return; done = true; clearTimeout(t); if (typeof Log !== 'undefined') Log[ok ? 'info' : 'warn']('record', ok ? 'Started the recording agent from the app (webOS refused it to the helper)' : 'Could not start the recording agent from the app: ' + why); setTimeout(function () { res(ok); }, ok ? 2500 : 0); }
        try {
          var b = new PalmServiceBridge();
          b.onservicecallback = function (m) { var r = {}; try { r = JSON.parse(m); } catch (e) {} fin(r.returnValue !== false, r.errorText || 'refused'); };
          b.call('luna://org.webosbrew.hbchannel.service/exec', JSON.stringify({ command: j.cmd }));
          agentHere.bridge = b;
        } catch (e) { fin(false, e.message); }
      });
    }, function () { return false; });
  }
  // The address the player would use for this channel, through the helper.
  function wrap(ch, u) { return Net.wrap(u, { pl: Store.plOf ? Store.plOf(ch) : Store.playlist, ua: ch.ua || '', hdr: ch.hdr || null, always: true }); }
  function urlFor(ch) { return wrap(ch, Source.streamUrl(ch, Store.settings.format)); }
  /* For a recording: HLS first when the channel has it (a piece that's missed is fetched again, where a dropped
     MPEG-TS connection loses what aired meanwhile), and the other format if HLS never starts (the helper swaps). */
  function recUrls(ch) {
    var h = Source.streamUrl(ch, 'm3u8'), t = Source.streamUrl(ch, 'ts');
    if (h && t && h !== t) return { url: wrap(ch, h), alt: wrap(ch, t) };
    return { url: urlFor(ch), alt: '' };
  }
  // Settings > Recording > Record to: the network share even with a USB drive in ('share'), else the drive first.
  function dest() { return Store.settings.recTo === 'share' ? 'share' : ''; }
  /* The network share to record to (a WebDAV library from My media, or none): checked by writing a small file
     there, then kept by the helper with its login (service/record.js), so scheduled recordings work without TiviBro. */
  /* Where to record without a USB drive: a My media library's share, WebDAV or Windows (SMB; recordings go in a
     "TiviBro Recordings" folder at the top of the share), checked by writing to it; null stops. */
  function setShare(src) {
    var body = !src ? { type: '' } : src.type === 'smb'
      ? { type: 'smb', server: src.server, host: src.host || '', share: src.share, folder: '/', user: src.user || '', pass: src.pass || '', domain: src.domain || '', name: src.name || '', check: true }
      : { type: 'webdav', address: src.address, user: src.user || '', pass: src.pass || '', name: src.name || '', check: true };
    return api('/record/target', body).then(function () { return list(); });
  }
  // Live pause on the share (on by default once a share is chosen), else the TV's own 10 minutes.
  // The USB partition to record to (a drive with two or more): its name, '' for the first.
  function setDrive(name) { return api('/record/drive', { name: name || '' }).then(function () { return list(); }); }
  function setSharePause(on) { return api('/record/target/pause', { on: !!on }).then(function () { return list(); }); }
  function descOf(ch, p) { try { return p && typeof Epg !== 'undefined' && Epg.desc ? Epg.desc(ch, p) || '' : ''; } catch (e) { return ''; } }
  /* What TMDB knows about each recording (with your token): the guide's own match when Movies on now already found
     one, else a look by its title (a show when the guide gave it an episode, else a movie or show by title and
     description).  Kept with the recording, so the Recordings screen shows its poster, backdrop and plot.
     A miss is kept too, so it isn't asked again; a few at a time. */
  var asked = {}, metaBusy = false;
  function lite(m) { return { title: m.title, year: m.year, poster: m.poster, backdrop: m.backdrop, backdropHd: m.backdropHd || '', logo: m.logo || '', plot: String(m.plot || '').slice(0, 1200), genre: m.genre, runtime: m.runtime, rating: m.rating, kind: m.kind || '' }; }
  // A recording's poster and details: TMDB with a token, else TheTVDB (media.js metaWho).
  function tmdbOn() { return typeof Media !== 'undefined' && !!Media.guideLookup && !!Media.metaWho && !!Media.metaWho(); }
  function enrich() {
    if (metaBusy || !tmdbOn()) return;
    var r = last.recs.filter(function (x) { return !x.meta && !asked[x.id] && x.status !== 'failed' && x.status !== 'cancelled'; })[0];
    if (!r) return;
    asked[r.id] = 1; metaBusy = true;
    var t = String(r.title || '').replace(/\s*\(\d{4}\)\s*$/, ''), y = (/\((\d{4})\)\s*$/.exec(r.title || '') || [])[1] || '';
    var ask = r.ep && Media.tvByName ? Media.tvByName(t, y, 'weak') : Media.guideLookup(t, y, 'weak', r.desc || '');
    ask.then(function (res) {
      var m = res && res.metadata;
      // The recording may be gone meanwhile (deleted, or a rule's scheduled one dropped): nothing to keep then.
      return api('/record/meta', { id: r.id, meta: m ? lite(m) : { miss: true } }).then(function () { return list(); }, function () {});
    }, function () {}).then(function () { metaBusy = false; setTimeout(enrich, 1500); });
  }
  // The guide's match for this programme, if Movies on now has one already: no lookup needed.
  function guideMeta(ch, p) { try { var m = typeof Movies !== 'undefined' && Movies.of ? Movies.of(ch, p) : null; return m ? lite(m) : null; } catch (e) { return null; } }
  function logo(ch) { try { return Views.logoOf(ch) || ''; } catch (e) { return ''; } }
  function sig(recs) { return recs.map(function (r) { return r.id + r.status + r.end; }).join(); }
  /* ---------- Tvheadend's own recordings (service/tvh.js, discussion #509) ----------
     A channel of a Tvheadend playlist records on the server, so the TV can be off: Record sets the server's timer,
     and the server's scheduled, finished and failed recordings join the list here, each id "tvh:<playlist>:<uuid>",
     where 'tvh'.  Watching, stopping and deleting go to the server too. */
  function tvhPls() { return (Store.settings.playlists || []).filter(function (p) { return p.type === 'tvh' && !p.off; }); }
  function isTvh(ch) { return !!(ch && ch.url && ch.url.indexOf('tvh:') === 0); }
  function tvhAsk(pl, body) {
    if (!pl || pl.type !== 'tvh') return Promise.reject(new Error('That Tvheadend playlist isn\'t here any more'));
    body.tvh = Source.tvh(pl);
    return Net.ctlFetch(base() + '/tvh/dvr', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
  }
  function tvhOf(id) { var m = /^tvh:([^:]+):([a-f0-9]{32})$/i.exec(String(id || '')); return m ? { pl: Store.byId ? Store.byId(m[1]) : null, uuid: m[2] } : null; }
  // The server's recordings, in the shape of the helper's own (service/record.js pub), the channel found by its uuid.
  function tvhRecs() {
    var pls = tvhPls();
    if (!pls.length || !base()) return Promise.resolve([]);
    return Promise.all(pls.map(function (pl) {
      return tvhAsk(pl, { op: 'list' }).then(function (j) {
        return (j.items || []).map(function (x) {
          var c = ((L.data && L.data.channels) || []).filter(function (k) { return k.url === 'tvh:' + x.chId; })[0] || null;
          return { id: 'tvh:' + pl.id + ':' + x.id, title: x.t + (x.sub ? ': ' + x.sub : ''), channel: c ? L.name(c) : x.ch, key: c ? c.k : '', start: x.s, end: x.e, status: x.st,
            bytes: x.size || (x.st === 'done' ? 1 : 0), dur: Math.max(0, Math.round((Math.min(x.e, Date.now()) - x.s) / 1000)), startedAt: x.st === 'recording' || x.st === 'done' ? x.s : 0,
            kind: 'ts', error: x.st === 'failed' ? x.err : '', desc: x.desc, where: 'tvh', logo: c ? logo(c) : '', parts: 0, auto: x.auto || '' };
        });
      }, function (e) { Log.warn('record', 'Tvheadend recordings: ' + (e && e.message || e)); return []; });
    })).then(function (all) { return [].concat.apply([], all); });
  }
  function tvhAdd(ch, p, s, e, q) {
    var pl = Store.plOf(ch);
    return tvhAsk(pl, { op: 'add', ch: ch.url.slice(4), s: s, e: e, t: p && p.t || L.name(ch), desc: descOf(ch, p) }).then(function () {
      if (!q) U.toast(T('Tvheadend will record "{x}"', { x: p && p.t || L.name(ch) }), 4000);
      Log.info('record', 'Tvheadend timer for ' + L.name(ch) + ' ' + U.hhmm(s) + ' to ' + U.hhmm(e) + (q ? ' (from the phone app)' : ''));
      return list();
    }, fail(q, true));
  }

  function list() {
    return Promise.all([api('/record/list'), tvhRecs()]).then(function (two) {
      var j = two[0];
      // A series rule the server keeps (its autorec): what it scheduled is that rule's, as the helper's own are.
      two[1].forEach(function (r) { var u = r.auto && (j.rules || []).filter(function (x) { return x.tvh && x.tvh.uuid === r.auto; })[0]; if (u) r.rule = u.id; });
      j.recs = (j.recs || []).concat(two[1]);
      var was = sig(last.recs), had = shown();
      last = { recs: j.recs || [], at: Date.now() }; rules = j.rules || []; space = j.drive || null; drive = !!space; parts = j.drives || []; pick = j.pick || ''; pauseHere = !!j.pauseHere; pauseShare = !!j.pauseShare; share = j.target || null;
      // The guide marks what's recording, so it's redrawn when that changes.
      if (shown() !== had && typeof Views !== 'undefined' && Views.buildTabs) Views.buildTabs();
      if (sig(last.recs) !== was && typeof Guide !== 'undefined' && Guide.vis) try { Guide.draw(); } catch (e) {}
      setTimeout(enrich, 500);
      return last.recs;
    });
  }
  function drives() {
    return api('/record/drives').then(function (j) {
      var d = j.drives || [], had = shown();
      drive = d.length > 0;
      if (shown() !== had && typeof Views !== 'undefined' && Views.buildTabs) Views.buildTabs();
      return d;
    });
  }
  // In the side menu once there's a drive to record to, or recordings to watch.
  function shown() { return drive || !!share || last.recs.length > 0 || tvhPls().length > 0; }
  function explain(e) {
    if (e && e.code === 'nodrive') return 'Plug a USB drive into the TV to record to, or choose a network share in Settings > Recording and live pause.  TiviBro keeps recordings in a "TiviBro Recordings" folder.';
    return 'Recording didn\'t start: ' + (e && e.message || 'no answer from the helper');
  }
  function say(e) { U.toast(T(explain(e)), 6000); if (typeof Log !== 'undefined') Log.warn('record', explain(e)); }

  /* From the phone app (q): no toast on the TV, and a failure comes back as an error the phone shows. */
  function fail(q, start) { return q ? function (e) { throw new Error(start ? explain(e) : e && e.code === 'nodrive' ? explain(e) : (e && e.message || 'No answer from the helper')); } : say; }
  /* Now, until the programme ends (with a few minutes after), or for an hour when the guide says nothing. */
  function now(ch, p, q) {
    var end = p && p.e > Date.now() ? p.e + padA() : Date.now() + 60 * 60000;
    if (isTvh(ch)) return tvhAdd(ch, p, Date.now(), p && p.e > Date.now() ? p.e : end, q);   // the server adds its own minutes either side
    var u = recUrls(ch);
    return api('/record/start', { dest: dest(), url: u.url, alt: u.alt, key: ch.k, logo: logo(ch), desc: descOf(ch, p), ep: p && p.ep || '', title: p && p.t || L.name(ch), channel: L.name(ch), end: end }).then(function (r) {
      if (!q) U.toast(T('Recording "{x}" until {t}', { x: r.title, t: U.hhmm(end) }), 4000);
      var gm = guideMeta(ch, p); if (gm) api('/record/meta', { id: r.id, meta: gm }).catch(function () {});
      Log.info('record', 'Recording ' + L.name(ch) + ' until ' + U.hhmm(end) + (q ? ' (from the phone app)' : ''));
      return list();
    }, fail(q, true));
  }
  function schedule(ch, p, q) {
    if (isTvh(ch)) return tvhAdd(ch, p, p.s, p.e, q);
    var u = recUrls(ch);
    return api('/record/schedule', { dest: dest(), url: u.url, alt: u.alt, key: ch.k, logo: logo(ch), desc: descOf(ch, p), ep: p.ep || '', title: p.t || L.name(ch), channel: L.name(ch), start: p.s - padB(), end: p.e + padA() }).then(function (r) {
      if (!q) U.toast(T('Will record "{x}" at {t}', { x: r.title, t: U.hhmm(p.s) }), 4000);
      var gm = guideMeta(ch, p); if (gm) api('/record/meta', { id: r.id, meta: gm }).catch(function () {});
      return list();
    }, fail(q, true));
  }
  /* For a recording rule (recrules.js): exactly start to end (the rule's sweep has already added the minutes either
     side for a programme), with the rule's id and the episode it is.  The list isn't asked again for each one. */
  function scheduleRaw(ch, o) {
    // A Tvheadend channel: the rule's showing becomes a server timer, unless the server has one for it already.
    if (isTvh(ch)) {
      if (last.recs.some(function (r) { return r.where === 'tvh' && r.key === ch.k && Math.abs(r.start - o.start) < 30 * 60000; })) return Promise.resolve({});
      return tvhAsk(Store.plOf(ch), { op: 'add', ch: ch.url.slice(4), s: o.start, e: o.end, t: o.title || L.name(ch), desc: o.desc || '' });
    }
    var u = recUrls(ch);
    return api('/record/schedule', { dest: dest(), url: u.url, alt: u.alt, key: ch.k, logo: logo(ch), desc: o.desc || '', ep: o.ep || '', title: o.title || L.name(ch), channel: L.name(ch), start: o.start, end: o.end, rule: o.rule || '', epk: o.epk || '' });
  }
  // Recording rules kept by the helper: { op: 'save', rule } or { op: 'delete', id, cancel }; the rules after.
  function ruleOp(body) { return api('/record/rule', body).then(function (j) { rules = j.rules || []; return list().then(function () { return rules; }); }); }

  /* The provider's connection limit (its account says how many at once; 0 when it doesn't), and how many recordings
     on the same provider overlap start to end.  A recording uses a connection of its own, and so does watching. */
  function limitOf(ch) { var pl = Store.plOf ? Store.plOf(ch) : null; return L.maxConn ? L.maxConn(pl && pl.id || '') : 0; }
  function samePl(ch, r) { var c = r.key && L.find ? L.find(r.key) : null, a = Store.plOf ? Store.plOf(ch) : null; return !c || !Store.plOf || Store.plOf(c) === a; }
  function overlapping(ch, start, end, skip) {
    return last.recs.filter(function (r) { return r.id !== skip && (r.status === 'scheduled' || r.status === 'recording') && r.start < end && r.end > start && samePl(ch, r); }).length;
  }
  /* Before scheduling by hand: when this one would make more recordings at once than the provider allows, asked
     first (the provider would refuse one, or cut the channel you're watching). */
  function guard(ch, start, end, go) {
    var max = limitOf(ch), n = overlapping(ch, start, end);
    if (!max || n + 1 <= max || typeof UI === 'undefined') return go();
    UI.confirm(T('Your provider allows {x} at once, and {n} other recordings overlap this one.  Record anyway?', { x: max, n: n }), 'Record anyway', go);
  }
  /* Recording on this channel at this moment: one running, or one scheduled whose start has come (the list may
     not have been asked since the helper started it).  By the channel's key, which is the recording's connection
     (feed.js): the same name is often another version of the channel (FHD, HD, SD) with a connection of its own. */
  function runningNow(r, now) { return r.status === 'recording' || (r.status === 'scheduled' && r.start <= now && r.end > now); }
  function recordingOn(ch) {
    var now = Date.now();
    return last.recs.filter(function (r) { return runningNow(r, now) && r.key === ch.k; })[0] || null;
  }
  /* Recordings running now on the same provider as ch, when they use every connection it allows: watching ch
     would need one more, which the provider refuses or takes from a recording (views.js asks first).  null when
     there's room, or the provider doesn't say its limit. */
  function full(ch) {
    var max = limitOf(ch), now = Date.now();
    if (!max) return null;
    var on = last.recs.filter(function (r) { return runningNow(r, now) && samePl(ch, r); });
    return on.length >= max ? { max: max, recs: on } : null;
  }
  function stop(id, q) {
    // On a Tvheadend server: one recording now is stopped and kept, one still to come cancelled.
    var t = tvhOf(id), r = last.recs.filter(function (x) { return x.id === id; })[0];
    if (t) return tvhAsk(t.pl, { op: 'stop', id: t.uuid, running: !!(r && r.status === 'recording') }).then(list, fail(q)); return api('/record/stop', { id: id }).then(list, fail(q));
  }
  // A download that failed or was cancelled, again from the start, where downloads go now (discussion #36).
  function retry(id, q) { return api('/record/retry', { id: id, dest: dest() }).then(list, fail(q)); }
  /* Convert to MP4 (service/record.js): one file with TMDB's details inside, for Plex and Apple TV; MKV when MP4
     can't hold the channel's sound or picture.  Runs on the TV in the background. */
  function canConvert(r) { return r.where !== 'tvh' && r.status === 'done' && r.bytes > 0 && !(r.conv && (r.conv.running || r.conv.done)) && (r.kind === 'ts' || r.kind === '' || (r.kind === 'mp4' && r.parts === 1)); }
  function convert(id, q) {
    return api('/record/convert', { id: id }).then(function () {
      if (!q) U.toast(T('Converting to MP4.  It carries on in the background; the recording plays as it was meanwhile.'), 5000);
      return list();
    }, function (e) { if (q) throw e; U.toast(T('Couldn\'t convert: {x}', { x: e && e.message || '' }), 6000); return list(); });
  }
  function remove(id, q) { forget(id); var t = tvhOf(id); if (t) return tvhAsk(t.pl, { op: 'remove', id: t.uuid }).then(list, fail(q)); return api('/record/delete', { id: id }).then(list, fail(q)); }

  // What the guide knows: is this programme being recorded or due to be?
  function of(ch, p) {
    if (!last.recs.length) return null;
    var name = L.name(ch);
    // A recording started partway through ("from now") starts after the programme does, so it covers the programme
    // when it began before the programme ends and runs to its end.
    return last.recs.filter(function (r) {
      if ((r.status !== 'recording' && r.status !== 'scheduled') || r.channel !== name) return false;
      if (!p) return true;
      if (r.end < p.e) return false;
      return r.status === 'recording' ? r.start < p.e : r.start <= p.s + padB() + 1000;
    })[0] || null;
  }
  // An Android box (it records to its own storage, not a USB drive in a TV).
  function onBox() { return typeof Platform !== 'undefined' && !!Platform.box; }
  // For the guide's Hold OK menu: Record or Stop recording, for a programme on now or later.
  function menuItem(ch, p) {
    if (!base()) return null;
    var now0 = Date.now(), r = of(ch, p);
    if (r) return { label: r.status === 'recording' ? 'Stop recording' : 'Cancel recording', icon: 'stop', sub: r.status === 'recording' ? T('since {t}', { t: U.hhmm(r.startedAt || r.start) }) : U.hhmm(r.start), action: function () { stop(r.id); } };
    // A Tvheadend channel: the server records it (no drive, no connection limit on the TV's side).
    if (isTvh(ch) && p && p.e > now0) return { label: 'Record', icon: 'rec', sub: T('{t}, on the Tvheadend server', { t: U.hhmm(Math.max(p.s, now0)) }), action: function () { if (p.s > now0) schedule(ch, p); else now(ch, p); } };
    if (p && p.e > now0 && p.s > now0) return { label: 'Record', icon: 'rec', sub: onBox() ? U.hhmm(p.s) : T('{t}, to a USB drive', { t: U.hhmm(p.s) }), action: function () { guard(ch, p.s - padB(), p.e + padA(), function () { schedule(ch, p); }); } };
    if (p && p.s <= now0 && p.e > now0) return { label: 'Record', icon: 'rec', sub: T('from now until {t}', { t: U.hhmm(p.e) }), action: function () { guard(ch, Date.now(), p.e + padA(), function () { now(ch, p); }); } };
    return null;
  }

  function sizeOf(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB'; }
  function whenOf(r) { var t = r.startedAt || r.start, d = new Date(t), today = new Date(); return (d.toDateString() === today.toDateString() ? '' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ') + U.hhmm(t); }
  var STATUS = { recording: 'recording now', scheduled: 'scheduled', done: '', failed: 'failed', missed: 'missed', cancelled: 'cancelled' };

  /* Recordings…: newest first.  OK on one watches it (or, scheduled or recording, offers to stop it). */
  function open() {
    if (typeof Recordings !== 'undefined' && !Views.full) { Views.switchTab('recordings'); return; }
    menuList();
  }
  function menuList() {
    list().then(function (recs) {
      if (!recs.length) return drives().then(function (d) {
        UI.menu('Recordings', [{ label: d.length ? 'Nothing recorded yet' : onBox() ? 'No storage to record to' : 'No USB drive', sub: d.length ? 'Hold OK on a programme in the guide > Record.' : onBox() ? 'The box has no room to record to.' : 'Plug a USB drive into the TV to record to.' }]);
      });
      recs = recs.slice().sort(function (a, b) { return (b.startedAt || b.start) - (a.startedAt || a.start); });
      UI.menu('Recordings', recs.map(function (r) {
        var st = STATUS[r.status] || r.status;
        var sub = [whenOf(r), r.channel !== r.title ? r.channel : '', r.bytes ? sizeOf(r.bytes) : '', st, r.error && r.status !== 'done' ? r.error : ''].filter(Boolean).join('  ·  ');
        return { label: r.title, icon: r.status === 'recording' ? 'rec' : r.status === 'scheduled' ? 'history' : 'play', sub: sub, action: function () { options(r); } };
      }), null, { sub: !drive && !share && tvhPls().length ? T('On the Tvheadend server') : onBox() ? T('On the box, in "TiviBro Recordings"') : T('On the USB drive, in "TiviBro Recordings"') });
    }, function (e) { U.toast(T(explain(e)), 6000); });
  }
  function options(r) {
    var items = [];
    if (r.bytes > 0) items.push({ label: r.status === 'recording' ? 'Watch from the start' : 'Watch', icon: 'play', action: function () { watch(r); } });
    if (r.status === 'recording') items.push({ label: 'Stop recording', icon: 'stop', action: function () { stop(r.id).then(open); } });
    if (r.status === 'scheduled') items.push({ label: 'Cancel recording', icon: 'stop', action: function () { stop(r.id).then(open); } });
    if (canConvert(r)) items.push({ label: 'Convert to MP4', icon: 'film', sub: T('one file with its details inside, for Plex and Apple TV'), action: function () { convert(r.id).then(open); } });
    if (r.status !== 'recording') items.push({ label: 'Delete', icon: 'trash', sub: r.bytes ? sizeOf(r.bytes) + ' freed' : '', action: function () {
      UI.confirm(T('Delete "{x}"?', { x: r.title }), 'Delete', function () { remove(r.id).then(open); });
    } });
    UI.menu(r.title, items, null, { sub: whenOf(r) + '  ·  ' + r.channel });
  }
  /* Where each recording was left (this TV only), for Resume and the bar on the Recordings screen. */
  var POS_KEY = 'tivibro.recPos', pos = {};
  try { pos = JSON.parse(localStorage.getItem(POS_KEY) || '{}') || {}; } catch (e) { pos = {}; }
  function savePos() { try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (e) {} }
  function posOf(id) { return pos[id] || null; }
  var watching = null, posT = null;
  // The channel a recording is of (its key, from the app), for yellow > Live while it still records.
  function chOf(r) { var all = L.data && L.data.channels || []; for (var i = 0; i < all.length; i++) if (all[i].k === r.key) return all[i]; return null; }
  // fromAt: a point in it (the live timeline going back past what's kept), else resume or from the start.
  function watch(r, fromStart, onExit, fromAt) {
    // Recording to a WebDAV share: its first part (10 minutes) has to be up there before it can be watched.  A Windows
    // share is read as it's written, so it plays at once.
    if (r.status === 'recording' && r.where === 'share' && r.net !== 'smb' && !(r.parts > 1)) { U.toast(T('On a network share, a recording can be watched once its first 10 minutes are up there.  Yellow goes to the channel live.'), 6000); return; }
    var tv = tvhOf(r.id), url = tv && tv.pl ? Source.tvhBase() + 'rec/' + tv.uuid + '.ts?tvh=' + Source.tvh(tv.pl) : base() + '/record/file/' + r.id + '/rec.' + (r.kind === 'mp4' || r.kind === 'mkv' ? r.kind : 'ts');
    var p0 = posOf(r.id), at = fromAt != null ? Math.max(0, fromAt) : !fromStart && p0 && p0.t > 30 && (!r.dur || !(U.isWatchedAt || function (p, d) { return d > 0 && (p >= d * 0.9 || p > d - 60); })(p0.t, r.dur)) ? p0.t : 0;
    if (at && fromAt == null) U.toast(T('Resuming at {t}', { t: hms(at) }), 2500);
    watching = r.id;
    Views.playVod({ id: 'rec:' + r.id, title: r.title, sub: r.channel + '  ·  ' + whenOf(r), dur: r.status === 'recording' ? 0 : r.dur, item: { recording: true, growing: r.status === 'recording' }, liveCh: r.status === 'recording' ? chOf(r) : null }, url, at, function () {
      note(); watching = null; clearInterval(posT);
      (onExit || open)();
    });
    clearInterval(posT); posT = setInterval(note, 5000);
    pos[r.id] = { t: at, d: r.dur || 0, at: Date.now() }; savePos();
  }
  // While one plays: where it is, every few seconds (Back stops the player before it could be read).
  function note() {
    if (!watching) return;
    var m = Views.vodMeta;
    if (!m || m.id !== 'rec:' + watching) return;
    var t = Player.position, d = Player.duration;
    if (t > 0) { pos[watching] = { t: t, d: d || (pos[watching] && pos[watching].d) || 0, at: Date.now() }; savePos(); }
  }
  function forget(id) { delete pos[id]; savePos(); }
  function hms(s) { s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }

  // Known as TiviBro starts and every few minutes (the guide's menu and the quick menu say Record or Stop recording).
  (function poll() { if (base()) { list().catch(function () {}); drives().catch(function () {}); } setTimeout(poll, 120000); })();
  setTimeout(function () { if (base()) { list().catch(function () {}); drives().catch(function () {}); } }, 8000);

  /* Live pause (views.js): the buffer on the drive (service/timeshift.js). */
  function tsStart(ch, max) { return api('/record/ts/start', { url: urlFor(ch), key: ch.k, max: max || 0 }).then(function (r) { if (r.error && !r.id) throw new Error(r.error); return r; }); }
  function tsPing(id) { return api('/record/ts/ping', { id: id }).catch(function (e) { if (/gone|HTTP 404/.test(e && e.message)) e.gone = true; throw e; }); }
  function tsStop(id) { return api('/record/ts/stop', { id: id }).catch(function () {}); }
  // Live pause: to the USB drive, else the network share, else (a TV that isn't rooted) a short one in the TV's own storage.
  function canPause() { return !!base() && (drive || pauseHere); }
  // The always-on rewind buffer: a USB drive or the network share (it writes all the time, never to the TV's storage).
  function canBuffer() { return !!base() && (drive || pauseShare); }

  /* A provider's movie or episode to the USB drive (discussion #94; service/record.js downloads): the link the player
     would use, through the helper, so the playlist's User-Agent and a portal's links apply.  o: { url, pl, kind
     ('movie' | 'episode'), title (the movie, or the show), year, ep ("S01E02"), ext, meta (what's known: title, year,
     plot, poster) }.  It shows in Recordings while it downloads and after, with Convert to MP4 for the tags. */
  function download(o) {
    var pl = o.pl || Store.playlist;
    return api('/record/download', { dest: dest(), url: Net.wrap(o.url, { pl: pl, always: true }), kind: o.kind === 'episode' ? 'episode' : 'movie', title: o.title, year: o.year || '', ep: o.ep || '',
      ext: o.ext || (/\.([a-z0-9]{2,4})(\?|$)/i.exec(o.url) || [])[1] || 'mp4', from: (pl && pl.name) || '', meta: o.meta || null, desc: o.desc || '' }).then(function (r) { list().catch(function () {}); return r; });
  }
  /* A catch-up programme saved to Recordings (the guide's Hold OK on one that has been on): its catch-up stream
     downloaded like a movie, filed like a recording of it (its show's folder, the day and time it was on).  A
     channel whose catch-up comes as HLS pieces can't be saved this way: said at once. */
  function saveCatchup(ch, p) {
    var url = ch && p && typeof Source !== 'undefined' ? Source.catchupUrl(ch, p.s, p.e) : '';
    if (!url) return Promise.reject(new Error(T('This channel has no catch-up')));
    if (/\.m3u8(\?|$)/i.test(url)) return Promise.reject(new Error(T('This channel\'s catch-up comes in pieces (HLS), which can\'t be saved yet')));
    var pl = Store.plOf ? Store.plOf(ch) : Store.playlist;
    return api('/record/download', { dest: dest(), url: Net.wrap(url, { pl: pl, always: true }), kind: 'programme', title: p.t || Library.name(ch), aired: p.s, key: ch.k,
      ext: 'ts', from: Library.name(ch), desc: String(p.d || '').slice(0, 1500), logo: ch.logo || '' }).then(function (r) { list().catch(function () {}); return r; });
  }
  // Formatting a USB drive (a rooted TV): what can be formatted and the last job; and starting one (it erases the drive).
  function formatInfo() { return api('/record/format'); }
  function format(name, fs) { return api('/record/format', { name: name, fs: fs }); }
  // Subtitle files on a USB drive (subs.js Load a subtitle file): 'browse' { path } or 'get' { path, lang }.
  function subs(op, body) { return api('/record/subs/' + (op === 'get' ? 'get' : 'browse'), body || {}); }
  /* Recording's part of a TiviBro backup (webedit.js Backup): the rules, the network share and the single recordings
     still to come, from the helper; null when it isn't running.  restorePart puts a backup's back. */
  function backupPart() { return base() ? api('/record/backup').catch(function () { return null; }) : Promise.resolve(null); }
  function restorePart(x) { return api('/record/restore', x).then(function (j) { return list().then(function () { return j; }, function () { return j; }); }); }
  return { backupPart: backupPart, restorePart: restorePart, get recs() { return last.recs; }, formatInfo: formatInfo, format: format, download: download, retry: retry, saveCatchup: saveCatchup, subs: subs, setDrive: setDrive, get parts() { return parts; }, get pick() { return pick; }, setShare: setShare, setSharePause: setSharePause, get share() { return share; }, get pauseShare() { return pauseShare; }, now: now, schedule: schedule, convert: convert, canConvert: canConvert, tsStart: tsStart, tsPing: tsPing, tsStop: tsStop, canPause: canPause, canBuffer: canBuffer, enrich: enrich, base: base, stop: stop, remove: remove, list: list, drives: drives, open: open, shown: shown, watch: watch, posOf: posOf, forget: forget, hms: hms, sizeOf: sizeOf, whenOf: whenOf, get space() { return space; }, menuItem: menuItem, of: of, recordingOn: recordingOn, full: full, urlFor: urlFor,
    tvh: function () { return tvhPls().length > 0; }, isTvh: isTvh, tvhAsk: tvhAsk,
    scheduleRaw: scheduleRaw, ruleOp: ruleOp, limitOf: limitOf, overlapping: overlapping, guard: guard, padB: padB, padA: padA, get rules() { return rules; },
    get recs() { return last.recs; } };
})();
