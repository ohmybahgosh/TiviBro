/* Diagnostics: a step-by-step connection test and a log viewer, usable from Settings and
   from the setup screen (before any playlist works).  Each step says what it tried, what
   came back, and how long it took, so a photo of the screen is enough to find the cause. */
var Diag = (function () {
  'use strict';
  var $ = U.$;
  var box = null, pre = null, title = null, hint = null, lines = [], top = 0, VIS = 24, prevHandler = null, busy = false;

  function ensure() {
    if (box) return;
    box = U.el('div', 'diag hidden');
    title = U.el('div', 'diag-title');
    pre = U.el('div', 'diag-body');
    hint = U.el('div', 'diag-hint');
    box.appendChild(title); box.appendChild(pre); box.appendChild(hint);
    document.body.appendChild(box);
  }
  function draw() {
    top = U.clamp(top, 0, Math.max(0, lines.length - VIS));
    pre.innerHTML = '';
    lines.slice(top, top + VIS).forEach(function (l) {
      var d = U.el('div', 'dl' + (/^(✗|ERROR)|  ERROR /.test(l) ? ' bad' : /^(⚠|WARN)|  WARN /.test(l) ? ' warn' : /^✓/.test(l) ? ' good' : /^──/.test(l) ? ' sep' : ''), l);
      pre.appendChild(d);
    });
  }
  function show(t, ls, onRerun) {
    ensure();
    title.textContent = t;
    hint.textContent = I18n.t('Up and down scroll    Channel +/− page    Back closes');      // each time: the language may have changed since
    lines = ls; top = Math.max(0, ls.length - VIS);
    box.classList.remove('hidden');
    draw();
    if (!prevHandler) prevHandler = UI.getHandler();
    UI.setHandler(function (a) {
      if (a === 'up') { top--; draw(); }
      else if (a === 'down') { top++; draw(); }
      else if (a === 'chup' || a === 'left') { top -= VIS - 2; draw(); }
      else if (a === 'chdown' || a === 'right') { top += VIS - 2; draw(); }
      else if ((a === 'red' || a === 'ok') && onRerun && !busy) onRerun();
      else if (a === 'back') close();
      return true;
    });
  }
  function push(l) { lines.push(l); top = Math.max(0, lines.length - VIS); draw(); }
  function close() {
    if (!box) return;
    box.classList.add('hidden');
    if (prevHandler) { UI.setHandler(prevHandler); prevHandler = null; }
  }

  /* ---------- log viewer ---------- */
  function showLog(withPrevious) {
    var ls = Log.lines(withPrevious);
    if (!ls.length) ls = ['(nothing logged yet)'];
    show('App log' + (withPrevious ? ' (this and earlier sessions)' : ''), ls);
  }
  function showHelperLog() {
    Net.helperLog().then(function (j) {
      if (!j) return show('Helper log', ['The network helper is not running: ' + Net.status()]);
      var ls = ['Node ' + j.node + '   requests ' + j.stats.requests + '   errors ' + j.stats.errors + '   active ' + j.stats.active, ''];
      j.log.forEach(function (e) {
        var d = new Date(e.t), ts = U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds());
        if (e.event) ls.push(ts + '  ' + (e.lv === 'error' ? 'ERROR ' : '      ') + e.event + (e.port ? ' port ' + e.port : '') + (e.e ? '  ' + e.e : '') + (e.subscribers != null ? '  subscribers ' + e.subscribers : ''));
        else ls.push(ts + '  ' + (e.e ? 'ERROR ' : e.s >= 400 ? 'WARN  ' : '      ') + (e.s || '---') + '  ' + e.ms + 'ms  ' + Math.round((e.b || 0) / 1024) + 'KB  ' + e.u + (e.redirect ? '  → ' + e.redirect : '') + (e.e ? '  ' + e.e : '') + (e.aborted ? '  (closed by app)' : ''));
      });
      show('Helper log (last ' + j.log.length + ' requests)', ls);
    }).catch(function (e) { show('Helper log', ['Could not read the helper log: ' + e.message]); });
  }

  /* The QR code to the web editor's Report a problem page (Settings > System, the menu, after a crash).  That page is
     served by the network helper, so a TV whose helper doesn't start (issue #256) couldn't send a report at all: it
     sends one straight from the TV instead, as after a crash. */
  // On an Android TV or Fire TV box, the report comes from the box, not "the TV" (Platform.android).
  function onBox() { return typeof Platform !== 'undefined' && !!Platform.android; }
  // The one-press send's line, in the report menus here and after a crash (app.js offerReport).
  function nowSub() { var box = onBox(); return I18n.t(box ? 'straight from this box, with the log, logins and server names taken out' : 'straight from the TV, with the log, logins and server names taken out'); }
  /* Report a problem from the TV or box: send now, or with the phone.  A newer TiviBro is offered first unless past
     (Report anyway); keepOn keeps the set-up screen under the phone's code; looked: the update check just ran. */
  function openReport(keepOn, past, looked) {
    if (!Net.port) return reportWithoutHelper();
    var us = typeof Update !== 'undefined' && Update.state;
    /* Not looked for an update in the last hour (automatic checks off, or a Developer Mode install without the
       Homebrew Channel): look now, for up to 5 seconds, then go on either way. */
    if (!past && !looked && us && us.state !== 'available' && us.state !== 'checking' && Date.now() - (us.checked || 0) > 3600e3) {
      var go = function () { if (!go.done) { go.done = true; openReport(keepOn, false, true); } };
      U.toast(I18n.t('Check for updates') + '…', 3000);
      Update.check(true).then(go, go); setTimeout(go, 5000);
      return;
    }
    // A newer TiviBro is out (discussion #36): offered first, since the problem may already be fixed in it.
    var up = !past && us && us.state === 'available' && us.latest;
    if (up) {
      return UI.menu(I18n.t('A newer TiviBro is out: {x}', { x: up.version }), [
        { label: 'Update first', sub: 'the problem may already be fixed', action: function () { if (typeof Settings !== 'undefined') Settings.openFrom('about'); } },
        { label: 'Report anyway', action: function () { openReport(keepOn, true); } },
        { label: 'Not now' }
      ]);
    }
    /* Two ways (issue #256: "it asks scanning the code or putting the address on a computer", with no one-press send
       as after a crash): one press sends the report from the TV, or the phone adds what happened.  The set-up
       screen's button too (keepOn: the set-up screen stays under the phone's code). */
    UI.menu('Report a problem', [
      { label: 'Send a report now', sub: nowSub(), action: function () {
        U.toast('Sending the report…', 3000);
        sendNow(onBox() ? 'Report from the box' : 'Report from the TV', 'Sent with Report a problem, without a description', { after: 'from Report a problem' }).then(function (j) {
          U.toast('Report sent, thank you.  It is issue #' + j.number + ' on GitHub.  TiviBro will tell you when the developer answers.', 8000);
        }, function (e) { U.toast('The report could not be sent (' + ((e && e.message) || 'no connection') + ').', 9000); });
      } },
      { label: 'Report with my phone', sub: 'add what you were doing; scan a code with your phone', action: function () { withPhone(!!keepOn); } },
      { label: 'Not now' }
    ]);
  }
  // The phone's report page: a code to scan, where the phone describes it and opens the issue.
  function withPhone(keepOn) {
    var box = onBox();
    WebEdit.showJoin('report', null, { keepOn: !!keepOn, title: I18n.t('Report a problem'), lead: I18n.t(box ? 'Scan the code with your phone\'s camera (or open the address on a computer).  Describe what happened there; this box adds its version, model and log, with logins and server names taken out, and your phone opens a GitHub issue ready to send.' : 'Scan the code with your phone\'s camera (or open the address on a computer).  Describe what happened there; the TV adds its version, model and log, with logins and server names taken out, and your phone opens a GitHub issue ready to send.') });
  }

  // The helper isn't running: the report goes from the TV, with what the helper last said.
  function reportWithoutHelper() {
    var why = 'The network helper is not running' + ': ' + (Net.lastError || Net.state || 'no answer');
    UI.menu('Report a problem', [
      { label: 'Send a report now', sub: nowSub(), action: function () {
        U.toast('Sending the report…', 3000);
        sendNow('The network helper does not start', why, { area: 'Something else', after: 'from Report a problem, without the network helper' }).then(function (j) {
          U.toast('Report sent, thank you.  It is issue #' + j.number + ' on GitHub.  TiviBro will tell you when the developer answers.', 8000);
        }, function (e) { U.toast('The report could not be sent (' + ((e && e.message) || 'no connection') + ').', 9000); });
      } },
      { label: 'Not now', sub: why.length > 90 ? why.slice(0, 88) + '…' : why }
    ]);
  }

  /* Send a crash report straight from the TV, no phone needed: through the same relay as the web
     editor's Send report (relay/worker.js, address in tivibro.app/relay.json), so a TV that keeps
     closing can still say why in the few seconds it is up.  Resolves to { url, number }. */
  var RELAY_CONFIG = 'https://tivibro.app/relay.json';
  /* A browser run by a test script (headless, or driven by WebDriver or Playwright) with no test relay set: its
     reports would land on GitHub as real ones (issues #394 and #395 came from one on a Mac).  Never a TV or a box:
     webOS 6 says navigator.webdriver is true on a real TV (issue #417, every report there was refused). */
  // webOS's own system object, as only the TV gives it (a test that fakes PalmSystem for Back has no identifier),
  // or the Android box's bridge.
  function onTv() {
    var sys = window.webOSSystem || window.PalmSystem;
    return !!((sys && (sys.identifier || sys.deviceInfo)) || (typeof Platform !== 'undefined' && Platform.android));
  }
  function testBrowser() {
    if (Store.settings && Store.settings.relayConfig) return false;
    if (onTv()) return false;
    return !!(navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent || ''));
  }
  /* A report straight from the TV, with the log: after a close (the closed session's log), or from the player's
     error (opts.area: where it happened, opts.after: what it was sent after). */
  function sendNow(title, what, opts) {
    opts = opts || {};
    if (testBrowser()) return Promise.reject(new Error('not sent from a test browser'));
    var d = Log.unclean && Log.unclean.doing || {};
    var area = opts.area || (d.plex ? 'Plex' : d.guide ? 'The guide' : d.player ? 'Watching fullscreen (quick menu, info panel, zapping)' : d.editor ? 'Web editor on a phone or tablet' : 'Something else');
    // The title too: a channel's name is in it ("\"name\" won't play"), and an adult one's went out so (issue #408).
    var scrub = scrubber(); what = scrub(what); title = scrub(title);
    var cfgUrl = (Store.settings && Store.settings.relayConfig) || RELAY_CONFIG;          // tests point it at the mock
    return report().then(function (r) {
      return fetch(Net.wrap(cfgUrl), { cache: 'no-store' }).then(function (x) { if (!x.ok) throw new Error('report service not found'); return U.readJSON(x, 'The report service'); }).then(function (c) {
        if (!c || !c.url) throw new Error('report service not available');
        // The helper relays GET only; the report relay sends CORS headers, so this goes straight there.
        return fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          title: title, area: area, often: Log.unclean && Log.unclean.recent > 1 ? 'Every time' : 'Once', what: what + '  (sent from the ' + (onBox() ? 'box' : 'TV') + ' ' + (opts.after ? opts.after : Log.unclean ? 'after it closed unexpectedly' : 'after an error') + ')',
          steps: '', expected: '', version: r.version, tv: r.tv, log: r.text }) });
      }).then(function (x) { return x.json().catch(function () { return {}; }).then(function (j) { if (!x.ok || !j.ok) throw new Error(j.error || U.httpSays(x.status, 'report')); Log.info('diag', 'Crash report sent: issue #' + j.number); if (window.Reports) Reports.add(j, title); return j; }); });
    });
  }
  /* Still happening (app/js/reports.js): a comment on report n with the log as it is now.  The key the
     relay gave the TV with the report shows it is this TV's. */
  function followup(n, key, what) {
    if (testBrowser()) return Promise.reject(new Error('not sent from a test browser'));
    var scrub = scrubber(), cfgUrl = (Store.settings && Store.settings.relayConfig) || RELAY_CONFIG;
    return report().then(function (r) {
      return fetch(Net.wrap(cfgUrl), { cache: 'no-store' }).then(function (x) { if (!x.ok) throw new Error('report service not found'); return U.readJSON(x, 'The report service'); }).then(function (c) {
        if (!c || !c.url) throw new Error('report service not available');
        return fetch(String(c.url).replace(/\/report$/, '/followup'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          n: n, key: key, what: scrub(what || ''), version: r.version, tv: r.tv, log: r.text }) });
      }).then(function (x) { return x.json().catch(function () { return {}; }).then(function (j) { if (!x.ok || !j.ok) throw new Error(j.error || U.httpSays(x.status, 'report')); Log.info('diag', 'Told report #' + n + ' it still happens'); return j; }); });
    });
  }

  // Fixed now: a short note on the report (no log), and the relay closes it.
  function fixedNow(n, key, what) {
    var cfgUrl = (Store.settings && Store.settings.relayConfig) || RELAY_CONFIG, scrub = scrubber();
    var tv = '';
    return report().then(function (r) { tv = r.tv || ''; return fetch(Net.wrap(cfgUrl), { cache: 'no-store' }); }).then(function (x) { if (!x.ok) throw new Error('report service not found'); return U.readJSON(x, 'The report service'); }).then(function (c) {
      if (!c || !c.url) throw new Error('report service not available');
      return fetch(String(c.url).replace(/\/report$/, '/fixed'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ n: n, key: key, what: scrub(what || ''), version: TIVIBRO_VERSION, tv: tv }) });
    }).then(function (x) { return x.json().catch(function () { return {}; }).then(function (j) { if (!x.ok || !j.ok) throw new Error(j.error || U.httpSays(x.status, 'report')); Log.info('diag', 'Told report #' + n + ' it is fixed'); return j; }); });
  }

  /* ---------- problem report ----------
     What "Report a problem" (in the web editor) shares: versions, the TV, a few settings, and the
     app and helper logs.  Never logins: the log already masks them, and here every provider and
     guide server's name becomes <provider> or <guide>, and tokens in links become ***. */
  function scrubber() {
    var hosts = [];
    function hostOf(u) { var m = /^(?:[a-z]+:\/\/)?(?:[^@/]*@)?([^/:?#\s]+)/i.exec(String(u || '').trim()); return m ? m[1].toLowerCase() : ''; }
    (Store.settings.playlists || []).forEach(function (p) {
      [p.server, p.m3u].forEach(function (u) { var h = hostOf(u); if (h) hosts.push([h, '<provider>']); });
      // The login itself, wherever it turns up (a link the log did not recognise, a message).
      [p.user, p.pass].forEach(function (x) { x = String(x || '').trim(); if (x.length >= 3) hosts.push([x, '***']); });
      (p.epgSources || []).forEach(function (x) { var h = hostOf(x.url); if (h) hosts.push([h, '<guide>']); });
    });
    // Plex: its servers' names and addresses, and the tokens (plex.js secrets).
    try { if (window.Plex && Plex.secrets) hosts = hosts.concat(Plex.secrets()); } catch (e) {}
    try { if (window.Jellyfin && Jellyfin.secrets) hosts = hosts.concat(Jellyfin.secrets()); } catch (e) {}   // Jellyfin's the same way
    // My media logins too (a share's or WebDAV password, a Dropbox token), though nothing logs them.
    try { (window.MediaStore ? MediaStore.sources() : []).forEach(function (m) { [m.pass, m.refresh].forEach(function (x) { x = String(x || '').trim(); if (x.length >= 3) hosts.push([x, '***']); }); }); } catch (e) {}
    hosts.sort(function (a, b) { return b[0].length - a[0].length; });
    // Any other server in a link, say one typed on the first screen and not saved yet, becomes <server>.
    // Kept: TiviBro's own sites, the logo projects, and addresses on this TV or the home network.
    var KEEP = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|(.*\.)?(tivibro\.app|github\.com|githubusercontent\.com|jsdelivr\.net|iptv-org\.github\.io)$)/i;
    // Adult channels' names (Filter.adultNames) leave a report as "(an adult channel)".
    var adult = typeof Filter !== 'undefined' && Filter.adultNames ? Filter.adultNames() : function () { return false; };
    return function (s) {
      s = Log.redact(s);
      s = s.replace(/"([^"\n]{1,160})"/g, function (m, n) { return adult(n) ? '"(an adult channel)"' : m; });
      hosts.forEach(function (h) { s = s.split(h[0]).join(h[1]); s = s.split(h[0].toUpperCase()).join(h[1]); });
      s = s.replace(/(\b[a-z][a-z0-9+.-]*:\/\/)(?:[^\/\s@]*@)?([^\/\s:'"?#<>]+)/gi, function (m, scheme, host) { return KEEP.test(host) ? m : scheme + '<server>'; });
      // A link through the helper (http://127.0.0.1:port/x/http/host/...) has the server in its path (issue #243).
      s = s.replace(/\/x\/(https?)\/([^\/\s:'"?#<>]+)/gi, function (m, scheme, host) { return KEEP.test(host) ? m : '/x/' + scheme + '/<server>'; });
      /* And server names in the helper's network errors ("getaddrinfo ENOTFOUND name", "connect ECONNREFUSED
         address:443", certificate names): a server typed on the first screen and not saved went out so (issue #93). */
      s = s.replace(/\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EADDRNOTAVAIL)\s+([a-z0-9-]+(?:\.[a-z0-9-]+)+)(:\d+)?/gi, function (m, code, host, port) { return KEEP.test(host) ? m : code + ' <server>' + (port || ''); })
        .replace(/(\b(?:Host|IP):\s*)([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\.?\s+is not in the cert)/gi, function (m, a, host, b) { return KEEP.test(host) ? m : a + '<server>' + b; })
        .replace(/\b(DNS|IP Address):([a-z0-9*-]+(?:\.[a-z0-9-]+)+)/gi, function (m, a, host) { return KEEP.test(host.replace(/^\*\./, '')) ? m : a + ':<server>'; })
        /* Any other IPv4 address on its own, not in a link (not a version number like Chrome/87.0.4280.88): a public one
           becomes <address>, one on the home network <home address> (issue #261: the TV's own address was in a report,
           in "Web editor on port 8787 at ...", and its owner asked for it out).  A link to a server at home keeps its
           address (the links above), as it says which server a media source uses. */
        .replace(/(^|[^\w.\/:-])((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})(?![\w.-])/g, function (m, pre, ip) { if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) return pre + '<home address>'; return KEEP.test(ip) || /^(0\.|169\.254\.|255\.|1\.1\.1\.1$|1\.0\.0\.1$|8\.8\.8\.8$|8\.8\.4\.4$|9\.9\.9\.9$|149\.112\.112\.112$|208\.67\.22[02]\.22[02]$|94\.140\.1[45]\.1[45]$|76\.76\.(2|10)\.\d+$)/.test(ip) ? m : pre + '<address>'; });
      return s
        .replace(/((?:token|key|auth|sig|signature|hash|session|sid|user|username|u|p)=)[^&\s"']+/gi, '$1***')
        .replace(/\/\/([^/\s:@]+):([^/\s@]+)@/g, '//***:***@');
    };
  }
  /* The helper's black box (service/lag.js), through the link to it in the app's own folder (service.js, rooted TVs): when the helper doesn't
     answer, what it was doing and how much memory the TV had at its last looks, oldest first (issue #238: a helper
     frozen for good is never followed by one that reads its own copy).  [] when there is none. */
  function helperBox(scrub) {
    return new Promise(function (done) {
      var x = new XMLHttpRequest();
      try { x.open('GET', 'helper-state.json?' + Date.now()); } catch (e) { return done([]); }
      x.onerror = function () { done([]); };
      x.onload = function () {
        var b = null; try { b = JSON.parse(x.responseText); } catch (e) {}
        if (!b || !Array.isArray(b.shots) || !b.shots.length) return done([]);
        var last = b.shots[b.shots.length - 1], ago = function (t) { return Math.round((Date.now() - t) / 1000) + ' s ago'; };
        var lines = b.shots.map(function (o) {
          var c = Object.keys(o).filter(function (k) { return k !== 't'; }).map(function (k) { return k + '=' + (typeof o[k] === 'object' ? JSON.stringify(o[k]) : o[k]); });
          return scrub(ago(o.t) + '  ' + c.join('  ').slice(0, 300));
        });
        done(['', 'The helper\'s own record (' + (b.open ? 'it had not ended; last look ' + ago(last.t) : 'it ended normally ' + ago(b.at || last.t)) + '), oldest first:'].concat(lines));
      };
      try { x.send(); } catch (e) { done([]); }
    });
  }
  /* Makes a problem report: the TV, TiviBro, the playlist and settings in short, the app's and the helper's logs,
     with logins, servers and home addresses masked. */
  /* A report goes to GitHub through the relay, which keeps only the newest part of a log that's too long: the start
     went, and that was the app's own log, the player's lines with it (issue #346: with detailed logging on, the
     guide's and the network's requests filled it, and three reports had no player lines at all).  So it's made to
     fit here, least useful first: the app's request lines ("debug http"), oldest first, then the helper's oldest
     requests.  The app's other lines stay whole.  app and helper are changed in place. */
  var REPORT_ROOM = 54000;
  function fitLog(app, helper, room) {
    var size = function () { return app.join('\n').length + helper.join('\n').length + 200; };
    var over = size() - room;
    if (over <= 0) return;
    var dropped = 0;
    for (var i = 0; i < app.length && over > 0; i++) if (/^\S+(?:\s+\S+)?\s+debug\s+http\s/.test(app[i])) { over -= app[i].length + 1; app.splice(i, 1); i--; dropped++; }
    var at = helper.indexOf('Recent requests:'), cut = 0;
    if (at < 0) at = 0;
    while (over > 0 && helper.length > at + 20) { over -= helper[at + 1].length + 1; helper.splice(at + 1, 1); cut++; }
    if (dropped) app.push('(' + dropped + ' request lines of detailed logging left out to fit)');
    if (cut) helper.splice(at + 1, 0, '(' + cut + ' older requests left out to fit)');
  }
  /* The problem report: the facts about this TV and its setup, the app's log (this and earlier sessions) and the
     network helper's, with logins and server names masked (scrubber), made to fit what GitHub takes (fitLog). */
  function report() {
    var scrub = scrubber(), s = Store.settings, p = Store.playlist || {}, c = Caps.probe();
    var tv = (typeof Platform !== 'undefined' && Platform.android) ? Platform.name() : (c.model || 'unknown model') + (c.year ? ' (' + c.year + ')' : '') + ', webOS ' + (c.webos || '?');
    var engine = (/Chrome\/([\d.]+)/.exec(navigator.userAgent) || [])[1];
    var facts = [
      // The update channel (beta-plan section 8), so a report from a beta stands out from an alpha's.
      ['TiviBro', TIVIBRO_VERSION + (window.Update ? ', ' + Update.channel + ' channel' : '')], ['TV', tv], ['Browser engine', engine ? 'Chromium ' + engine : navigator.userAgent.slice(0, 80)],
      ['Network', (s.network || 'auto') === 'direct' ? 'Direct' : 'Automatic (' + Net.status() + ')'],
      ['Storage', (function () { var st = Net.info && Net.info.store; if (!st) return 'the TV app\'s own'; return st.where + (st.freeMB >= 0 ? ', ' + st.freeMB.toLocaleString() + ' MB free' : ''); })()],
      ['Playlist', (p.type === 'm3u' ? 'M3U' : p.type === 'stalker' ? 'Stalker portal' : p.type === 'tvh' ? 'Tvheadend' : 'Xtream Codes') + ', ' + Library.count() + ' channels, ' + (Store.settings.playlists || []).length + ' playlist(s)'],
      // Several playlists on: each one in use (type, channels, guide), with no names or addresses.
      ['Playlists on', (function () {
        var ls = Store.loaded ? Store.loaded() : [p], skip = Store.others ? Store.others().filter(function (q) { return !Library.partOf(q.id) || Library.otherIds().indexOf(q.id) < 0; }).length : 0;
        return ls.map(function (q, i) { var d = Library.partOf ? Library.partOf(q.id) : null; return (i ? 'other' : 'first') + ': ' + (q.type === 'm3u' ? 'M3U' : q.type === 'stalker' ? 'Stalker portal' : q.type === 'tvh' ? 'Tvheadend' : 'Xtream Codes') + ', ' + (d ? d.channels.length : 0) + ' channels, guide ' + (q.providerEpg || 'auto') + ' + ' + (q.epgSources || []).length + ' source(s)'; }).join('; ') +
          (skip ? '; ' + skip + ' on but not loaded' : '');
      })()],
      ['Guide', (p.epgSources || []).length + ' extra source(s), provider guide ' + (p.providerEpg || 'auto')],
      ['Public guide', (function () {
        var cf = PubEpg.conf(p), ps = Epg.pubStatus;
        if (!cf.on) return 'off';
        if (!ps || !ps.at) return 'on, not looked yet';
        if (ps.none) return 'on, ' + ps.none;
        return 'on, filled ' + ps.filled + ' of ' + ps.asked + ' (' + (ps.countries.join(', ') || 'no country') + ', ' + Math.round((ps.took || 0) / 1000) + ' s): ' + (ps.sources || []).map(function (r) { return r.url + ' ' + (r.ok ? r.filled : 'failed ' + r.error); }).join('; ');
      })()],
      // The logo library: whether it's on, its style, the countries it loaded and how many names, and logos of your own.
      ['Logo library', (function () {
        var m = Logos.mode(), st = Logos.status, own = Object.keys(Store.edits.logos || {}).length;
        return (m === 'off' ? 'off' : m + ', ' + Logos.style() + ', ' + st.state + (st.countries && st.countries.length ? ' (' + st.countries.join(', ') + ', ' + st.entries + ' names)' : '') + (st.error ? ': ' + st.error : '')) + (own ? '; ' + own + ' logo(s) of your own' : '');
      })()],
      ['Player', s.engine || 'auto'], ['Buffer', (s.buffer || 'auto') + (s.buffer === 'auto' && window.PlayMemo ? ' (' + PlayMemo.summary().slice(0, 2).map(function (k) { return k.why + ', ' + Math.round(k.hours * 10) / 10 + ' h, ' + Math.round(k.dry) + ' dry'; }).join('; ') + ')' : '')], ['Start screen', s.startTab || 'guide'],
      ['Audio converter', s.convertAudio === 'off' ? 'off' : 'automatic'],
      ['Provider', (function () { var l = typeof ProvStatus !== 'undefined' ? ProvStatus.now() : []; return l.length ? l.map(function (d) { return d.title + ' (' + d.codes.join(', ') + ', ' + d.n + ' failed requests since ' + U.hhmm(d.since) + (d.netOk ? '; other sites answer' : '') + ')'; }).join('; ') : 'answers normally'; })()],
      // Plex: the account and servers by how they're reached (no names), and how the last Plex title played.
      ['Plex', window.Plex && Plex.diag ? Plex.diag() : 'not in this version'],
      ['Plex last played', window.PlexPage && PlexPage.diag ? PlexPage.diag() : 'nothing'],
      ['Jellyfin', window.Jellyfin && Jellyfin.diag ? Jellyfin.diag() : 'not in this version'],
      ['Jellyfin last played', window.JellyPage && JellyPage.diag ? JellyPage.diag() : 'nothing'],
      ['Detailed logging', Log.verboseWhy || (Log.verbose ? 'on' : 'off')],
      ['Last session', Log.unclean ? 'closed unexpectedly, ' + scrub(Log.unclean.text) + (Log.unclean.recent > 1 ? ' (' + Log.unclean.recent + ' times in the last hour)' : '') : 'ended normally'],
      ['Memory now', (function () { var mb = Log.heapMB ? Log.heapMB() : 0; return mb ? mb + ' MB used' : 'unknown (this TV doesn\'t say)'; })()],
      ['TV memory', (navigator.deviceMemory ? navigator.deviceMemory + ' GB (as the browser reports it)' : 'not reported') + (Player.memSafe ? '; playback memory-safe: ' + Player.memSafe : '')]
    ];
    if (window.Player && Player.current) facts.push(['Playing', scrub([Player.media, Player.engine].filter(Boolean).join('  '))]);
    var app = Log.lines(true).map(scrub);
    var trouble = app.filter(function (l) { return /^\d\d:\d\d:\d\d  (ERROR|WARN)/.test(l); }).slice(-25);
    return Net.helperLog().then(function (j) {
      if (!j) return helperBox(scrub).then(function (box) { return ['(the network helper is not running: ' + Net.status() + ')'].concat(box); });
      var stamp = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds()); };
      var earlier = (j.earlier || []).map(function (e) { return scrub(stamp(e.t) + '  ERROR  ' + e.event + (e.e ? '  ' + e.e : '')); });
      // The TV's memory, read by the helper on 1 GB TVs (service/memlog.js): what was free, and the TV's web app (TiviBro's page).
      var memLines = (j.mem || []).map(function (m) { return stamp(m.t) + '  ' + m.free + ' MB free of ' + m.total + (m.web >= 0 ? '   web app ' + m.web + ' MB' : '') + (m.helper >= 0 ? '   helper ' + m.helper + ' MB' : ''); });
      return (memLines.length ? ['TV memory (latest ' + memLines.length + ' readings):'].concat(memLines, ['']) : []).concat(['Node ' + j.node + '   requests ' + j.stats.requests + '   errors ' + j.stats.errors]).concat(earlier.length ? ['Helper errors kept on the TV (latest ' + earlier.length + '):'].concat(earlier, ['Recent requests:']) : []).concat(j.log.slice(-150).map(function (e) {
        var d = new Date(e.t), ts = U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds());
        // An event's other details (what a portal answered: issue #118's "no link" never said what it tried or got).
        var more = e.event ? Object.keys(e).filter(function (k) { return ['t', 'lv', 'event', 'e', 's', 'ms', 'u'].indexOf(k) < 0 && e[k] != null && e[k] !== ''; }).map(function (k) { return k + '=' + String(typeof e[k] === 'object' ? JSON.stringify(e[k]) : e[k]).slice(0, 120); }).join('  ') : '';
        return scrub(ts + '  ' + (e.event ? e.event + (e.e ? '  ' + e.e : '') + (more ? '  [' + more + ']' : '') : (e.s || '---') + '  ' + e.ms + 'ms  ' + e.u + (e.e ? '  ' + e.e : '')));
      }));
    }, function (e) { return ['(could not read the helper log: ' + e.message + ')']; }).then(function (helper) {
      var head = '# TiviBro problem report, ' + new Date().toISOString() + '\n\n' + facts.map(function (f) { return f[0] + ': ' + f[1]; }).join('\n');
      fitLog(app, helper, REPORT_ROOM - head.length);
      var text = head +
        '\n\n## App log (this and earlier sessions)\n' + app.join('\n') + '\n\n## Network helper log (last requests)\n' + helper.join('\n') + '\n';
      Log.info('diag', 'Problem report made for the web editor (' + app.length + ' log lines)');
      // Where it happened, when the TV can tell: Plex (its tab open or a Plex title playing) picks Plex in the form.
      var doing = Log.doing ? Log.doing() : {};
      return { repo: Update.REPO, version: TIVIBRO_VERSION, tv: tv, facts: facts, trouble: trouble, text: text, area: doing.plex ? 'Plex' : '' };
    });
  }

  /* ---------- connection test ---------- */
  function ms(t0) { return (Date.now() - t0) + 'ms'; }
  // One step of the connection test: shows it as running, then its result and how long it took (or its error).
  function step(name, fn) {
    var t0 = Date.now();
    push('…  ' + name);
    return Promise.resolve().then(fn).then(function (r) {
      lines.pop();
      var res = r || {};
      push((res.warn ? '⚠  ' : '✓  ') + name + '  (' + ms(t0) + ')' + (res.msg ? ':  ' + res.msg : ''));
      (res.detail || []).forEach(function (d) { push('       ' + Log.redact(d)); });
      Log[res.warn ? 'warn' : 'info']('diag', name + ': ' + (res.msg || 'ok'));
      return res;
    }, function (e) {
      lines.pop();
      push('✗  ' + name + '  (' + ms(t0) + '):  ' + Source.friendly(e));
      var det = [];
      if (e && e.kind) det.push('type ' + e.kind + (e.status ? ', HTTP ' + e.status : '') + (e.via ? ', via ' + e.via : '') + (e.ctype ? ', ' + e.ctype : ''));
      if (e && e.message && Source.friendly(e) !== e.message) det.push('detail: ' + e.message);
      if (e && e.cause) det.push('browser said: ' + e.cause);
      if (e && e.body) det.push('server sent: ' + JSON.stringify(e.body.slice(0, 160)));
      if (e && e.tried && e.tried.length > 1) e.tried.forEach(function (t) { det.push('tried ' + t); });
      det.forEach(function (d) { push('       ' + Log.redact(d)); });
      Log.error('diag', name + ' failed: ' + (e && e.message), { kind: e && e.kind, status: e && e.status, via: e && e.via, body: e && e.body && e.body.slice(0, 200) });
      throw e;
    });
  }

  // Read the first bytes of a stream to prove it really flows, then hang up.
  function probeStream(url, seconds) {
    var real = Net.wrap(url), t0 = Date.now(), got = 0, first = null, ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, firstMs = 0, reader = null;
    // Older TVs have no AbortController: cancelling the reader hangs up instead.
    function hangUp() { if (ctl) ctl.abort(); else if (reader) { try { reader.cancel(); } catch (e) {} } }
    var timer = setTimeout(hangUp, (seconds || 4) * 1000);
    return fetch(real, ctl ? { signal: ctl.signal, cache: 'no-store' } : { cache: 'no-store' }).then(function (r) {
      var info = { status: r.status, ctype: r.headers.get('content-type') || '', final: Net.unwrap(r.url) };
      if (!r.ok) { clearTimeout(timer); hangUp(); return r.text().then(function (t) { throw Object.assign(new Error('HTTP ' + r.status), { kind: 'http', status: r.status, body: t.slice(0, 200), via: real !== url ? 'helper' : 'direct' }); }); }
      reader = r.body.getReader();
      function pump() {
        return reader.read().then(function (x) {
          if (x.done) return;
          if (!first) { first = x.value.slice(0, 400); firstMs = Date.now() - t0; }
          got += x.value.length;
          if (got > 3e6) { hangUp(); return; }
          return pump();
        });
      }
      return pump().catch(function () {}).then(function () { clearTimeout(timer); info.bytes = got; info.first = first; info.firstMs = firstMs; info.secs = (Date.now() - t0) / 1000; return info; });
    }, function (e) {
      clearTimeout(timer);
      throw Object.assign(new Error(e && e.name === 'AbortError' ? 'No data within ' + (seconds || 4) + 's' : 'Stream unreachable'), { kind: e && e.name === 'AbortError' ? 'timeout' : 'network', via: real !== url ? 'helper' : 'direct', cause: e && e.message });
    });
  }
  function describeStream(i) {
    var b = i.first || new Uint8Array(0), kind = 'unknown data';
    var txt = ''; for (var k = 0; k < Math.min(b.length, 20); k++) txt += String.fromCharCode(b[k]);
    if (b[0] === 0x47 && (b.length < 189 || b[188] === 0x47)) kind = 'MPEG-TS (valid sync bytes)';
    else if (/^#EXTM3U/.test(txt)) kind = 'HLS playlist';
    else if (/ftyp/.test(txt)) kind = 'MP4';
    else if (/^\s*</.test(txt)) kind = 'a web page (not video)';
    var kbps = i.secs ? Math.round(i.bytes * 8 / 1000 / i.secs) : 0;
    return { kind: kind, kbps: kbps };
  }

  /* Channels to test with (discussion #36: the tests used the provider's first channel, sometimes an adult one you
     had hidden): a few picked at random from what the guide shows, never hidden, blocked or adult, and not an
     event slot with nothing on.  pl: the playlist's own channels ('' the first, or its id); raw: the provider's list
     when the playlist under test isn't the one loaded (names only, the adult ones left out). */
  var ADULT = /\b(adults?|xxx|porn|erotic|18\s?\+|\+\s?18)(?![a-z])/i;
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function testChannels(n, pl) {
    var list = [];
    try {
      list = Library.channels(Library.ALL).filter(function (c) {
        if ((c.p || '') !== pl || Library.isHidden(c) || Library.isBlocked(c) || Library.idle(c)) return false;
        return !ADULT.test(Library.name(c) + ' ' + (Library.groupName(c.g) || ''));
      });
    } catch (e) { list = []; }
    return shuffle(list.slice(0, 3000)).slice(0, n);
  }
  // A Stalker or M3U list as loaded for the test: a channel at random, its name and group not adult.
  function listPick(d) {
    var gn = {}; (d.groups || []).forEach(function (g) { gn[g.id] = g.name; });
    var ok = (d.channels || []).filter(function (c) { return c && !ADULT.test(String(c.n || '') + ' ' + (gn[c.g] || '')); });
    return shuffle(ok.slice(0, 3000))[0] || null;
  }
  function rawPick(s, n) { return shuffle((s || []).filter(function (x) { return x && x.stream_id && !ADULT.test(String(x.name || '')); }).slice(0, 3000)).slice(0, n); }

  /* Settings > System > Test the connection: checks the provider step by step (login, channel list, a stream, the
     guide, the helper) and shows each step's result on screen, so a viewer can see what fails. */
  function run(p) {
    if (busy) return;
    busy = true;
    p = p || Store.playlist;
    var xc = p.type === 'xtream';
    show('Connection test: ' + (p.name || (xc ? p.user + ' @ ' + p.server : p.type === 'stalker' ? p.portal : p.type === 'tvh' ? 'Tvheadend' : p.m3u)), [], function () { run(p); });
    push('TiviBro ' + (window.TIVIBRO_VERSION || '') + '   ' + navigator.userAgent.replace(/^.*?(Web0S|Chrome\/[\d.]+).*?(Chrome\/[\d.]+)?.*$/, '$1 $2'));
    push('Network setting: ' + (Store.settings.network || 'auto') + '   helper: ' + Net.status());
    push('');
    var ctx = {};
    var chain = step('Network helper', function () {
      if (Store.settings.network === 'direct') return { warn: true, msg: 'Network is set to Direct, so the helper is not used' };
      return Net.start(6000).then(function (port) {
        if (!port) throw Object.assign(new Error(Net.lastError || 'not running'), { kind: 'helper' });
        return fetch('http://127.0.0.1:' + port + '/ping').then(function (r) { return r.json(); }).then(function (j) {
          return { msg: 'running on port ' + port + ', Node ' + j.node, detail: ['so far: ' + j.stats.requests + ' requests, ' + j.stats.errors + ' errors'] };
        });
      });
    }).catch(function () { /* keep going: direct may still work */ });

    if (xc) {
      chain = chain.then(function () {
        return step('Server address', function () {
          var c = Source.candidates(p.server);
          if (!c.length) throw Object.assign(new Error('No server address entered'), { kind: 'auth' });
          var m = /^(https?):\/\/([^/:?#]+)(?::(\d+))?(\/[^?#]*)?/.exec(c[0]);
          if (!m) throw Object.assign(new Error('"' + p.server + '" is not a web address'), { kind: 'auth' });
          var linked = Source.credsFromLink(p.server);
          if (linked && (!p.user || !p.pass)) { p = Object.assign({}, p, linked); }
          var det = ['host ' + m[2] + ', ' + (m[3] ? 'port ' + m[3] : 'no port given, so the standard one (80 for http, 443 for https)') + (m[4] && m[4] !== '/' ? ', path ' + m[4] : '')];
          det.push(/^https?:\/\//i.test(Source.clean(p.server)) ? 'will try ' + c[0] + ', then ' + c[1] + ' if that fails' : 'no http or https given, so trying ' + c[0] + ' then ' + c[1]);
          if (linked) det.push('a full link was pasted: using its username and password');
          return { msg: Source.clean(p.server) || p.server, detail: det };
        });
      }).then(function () {
        return step('Login (player_api.php)', function () {
          return Source.detect(p, 'diag-login').then(function (d) {
            ctx.tried = d.tried;
            p = Object.assign({}, p, { server: d.base });
            return d.info;
          }).then(function (info) {
            var ui = info && info.user_info, si = (info && info.server_info) || {};
            if (!ui) throw Object.assign(new Error('The server answered, but not like an Xtream Codes panel'), { kind: 'auth', body: JSON.stringify(info).slice(0, 200) });
            ctx.info = info;
            var d = ['auth ' + ui.auth + ', status ' + ui.status + ', expires ' + (ui.exp_date ? new Date(+ui.exp_date * 1000).toLocaleDateString() : 'never'),
              'connections in use ' + ui.active_cons + ' of ' + ui.max_connections + ', formats ' + JSON.stringify(ui.allowed_output_formats || []),
              'server reports ' + (si.url || '?') + ' port ' + (si.port || '?') + (si.https_port ? ', https ' + si.https_port : '') + ', ' + (si.server_protocol || '?') + ', time zone ' + (si.timezone || '?')];
            if (String(ui.auth) !== '1') throw Object.assign(new Error('Login rejected (auth=' + ui.auth + ').  Username ' + U.secretShape(p.user) + '; password ' + U.secretShape(p.pass) + '.  If these look right, try the same login in a desktop browser.'), { kind: 'auth' });
            var warn = ui.status !== 'Active' || (+ui.max_connections && +ui.active_cons >= +ui.max_connections) || (ui.exp_date && +ui.exp_date * 1000 < Date.now());
            if (warn) d.push(ui.status !== 'Active' ? 'Account is not active.' : (+ui.active_cons >= +ui.max_connections ? 'All connections are in use: streams may be refused until one is freed.' : 'Subscription has expired.'));
            d.unshift('address that works: ' + p.server + (ctx.tried && ctx.tried.length ? '   (did not work: ' + ctx.tried.map(function (x) { return x.split('  →  ')[0]; }).join(', ') + ')' : ''));
            if (si.server_protocol && p.server.indexOf(si.server_protocol + ':') !== 0) d.push('the panel prefers ' + si.server_protocol + (si.https_port ? ' on port ' + si.https_port : '') + ', but ' + p.server.split(':')[0] + ' works fine');
            return { warn: warn, msg: 'accepted', detail: d };
          });
        });
      }).then(function () {
        // Informational: does the provider itself allow app requests?
        if (!Net.active) return;
        return step('Direct access without helper (information only)', function () {
          return fetch(Source.api(p, ''), { cache: 'no-store' }).then(function () { return { msg: 'works too: this server allows app requests' }; },
            function () { return { warn: true, msg: 'blocked, as expected for most providers.  The helper is needed.' }; });
        });
      }).then(function () {
        return step('Channel categories', function () {
          return U.getJSON(Source.api(p, 'get_live_categories'), 30000, 'diag-cats').then(function (c) {
            if (!Array.isArray(c)) throw Object.assign(new Error('Not a list'), { kind: 'parse', body: JSON.stringify(c).slice(0, 200) });
            return { msg: c.length + ' categories' };
          });
        });
      }).then(function () {
        return step('Channel list', function () {
          var t0 = Date.now();
          return U.getJSON(Source.api(p, 'get_live_streams'), 90000, 'diag-streams').then(function (s) {
            if (!Array.isArray(s)) throw Object.assign(new Error('Not a list'), { kind: 'parse', body: JSON.stringify(s).slice(0, 200) });
            ctx.raw = s;
            return { warn: !s.length, msg: s.length + ' channels in ' + ms(t0) };
          });
        });
      }).then(function () {
        // Three channels from the guide (or the provider's list for a playlist not loaded), each for 5 seconds.
        var mine = p.id === Store.playlist.id ? '' : (Store.loaded ? Store.loaded() : []).some(function (x) { return x.id === p.id; }) ? p.id : null;
        var picks = mine !== null ? testChannels(3, mine).map(function (c) { return { id: c.id, name: Library.name(c) }; }) : [];
        if (!picks.length) picks = rawPick(ctx.raw, 3).map(function (x) { return { id: x.stream_id, name: Names.clean(String(x.name || '')) }; });
        var got = [], k = 0;
        function one() {
          if (k >= picks.length) return;
          var c = picks[k++];
          var url = Source.base(p.server) + '/live/' + encodeURIComponent(p.user) + '/' + encodeURIComponent(p.pass) + '/' + c.id + '.' + Store.settings.format;
          return step('Stream test ' + k + ' of ' + picks.length + ': ' + (c.name || 'a channel') + ' (' + Store.settings.format + ')', function () {
            return probeStream(url, 5).then(function (i) {
              var d = describeStream(i), det = ['HTTP ' + i.status + ', ' + (i.ctype || 'no content type') + ', first data after ' + i.firstMs + 'ms',
                'received ' + Math.round(i.bytes / 1024) + ' KB in ' + i.secs.toFixed(1) + 's (about ' + d.kbps + ' kbps), looks like ' + d.kind];
              if (i.final && i.final !== url) det.push('redirected to ' + i.final.replace(/^(https?:\/\/[^/]+).*/, '$1/…'));
              var warn = !i.bytes || d.kind === 'a web page (not video)' || d.kind === 'unknown data';
              if (!i.bytes) det.push('No video data arrived.  The channel may be offline, or the provider may refuse this format.');
              got.push({ ok: !!i.bytes && !warn, kbps: d.kbps, firstMs: i.firstMs });
              return { warn: warn, msg: i.bytes ? 'video is flowing' : 'connected but no data', detail: det };
            });
          }).catch(function () { got.push({ ok: false }); }).then(one);
        }
        return Promise.resolve(one()).then(function () {
          if (got.length < 2) return;
          var ok = got.filter(function (g) { return g.ok; }), avg = function (f) { return Math.round(ok.reduce(function (a, g) { return a + (+g[f] || 0); }, 0) / Math.max(1, ok.length)); };
          push((ok.length === got.length ? '✓  ' : '⚠  ') + ok.length + ' of ' + got.length + ' channels played' + (ok.length ? ':  about ' + avg('kbps') + ' kbps on average, first data after ' + avg('firstMs') + 'ms' : ''));
          Log.info('diag', 'Stream tests: ' + ok.length + ' of ' + got.length + ' played' + (ok.length ? ', about ' + avg('kbps') + ' kbps' : ''));
        });
      });
    } else if (p.type === 'stalker' || p.type === 'tvh') {
      // A Stalker portal or a Tvheadend server: the helper logs in (as a MAG box, or with the server's login),
      // lists the channels, then the first one plays.
      chain = chain.then(function () {
        return step(p.type === 'tvh' ? 'Server login and channel list' : 'Portal login and channel list', function () {
          var t0 = Date.now();
          return Source.load(p).then(function (d) {
            ctx.first = listPick(d); if (p.type === 'tvh') ctx.epg = d.epgUrl;
            return { msg: d.channels.length + ' channels, ' + d.groups.length + ' groups in ' + ms(t0) };
          });
        });
      }).then(function () {
        if (!ctx.first) return;
        return step('Stream test: ' + Names.clean(ctx.first.n), function () {
          return probeStream(Source.streamUrl(ctx.first), 5).then(function (i) {
            return { warn: !i.bytes, msg: i.bytes ? 'video is flowing' : 'connected but no data', detail: ['HTTP ' + i.status + ', ' + (i.ctype || 'no content type') + ', ' + Math.round(i.bytes / 1024) + ' KB'] };
          });
        }).catch(function () {});
      });
    } else {
      chain = chain.then(function () {
        return step('Playlist download', function () {
          var t0 = Date.now();
          return U.getText(p.m3u.trim(), 90000, 'diag-m3u').then(function (t) {
            var ok = t.indexOf('#EXTINF') >= 0;
            if (!ok) throw Object.assign(new Error('Not an M3U playlist'), { kind: 'parse', body: t.slice(0, 200) });
            var d = Source.parseM3U(t);
            ctx.first = listPick(d); ctx.epg = d.epgUrl;
            return { msg: d.channels.length + ' channels, ' + d.groups.length + ' groups, ' + Math.round(t.length / 1024) + ' KB in ' + ms(t0), detail: [d.epgUrl ? 'guide address in playlist: ' + d.epgUrl : 'no guide address in the playlist'] };
          });
        });
      }).then(function () {
        if (!ctx.first) return;
        return step('Stream test: ' + Names.clean(ctx.first.n), function () {
          return probeStream(ctx.first.url, 5).then(function (i) {
            var d = describeStream(i);
            return { warn: !i.bytes, msg: i.bytes ? 'video is flowing' : 'connected but no data', detail: ['HTTP ' + i.status + ', ' + (i.ctype || 'no content type') + ', ' + Math.round(i.bytes / 1024) + ' KB in ' + i.secs.toFixed(1) + 's (' + d.kbps + ' kbps), ' + d.kind] };
          });
        }).catch(function () {});
      });
    }

    // Guide sources: prove each one answers with XMLTV.
    chain = chain.then(function () {
      var srcs = (p.epgSources || []).map(function (s) { return s.url; });
      if (xc && p.providerEpg === 'xmltv') srcs.push(Source.base(p.server) + '/xmltv.php?username=' + encodeURIComponent(p.user) + '&password=' + encodeURIComponent(p.pass));
      if (!xc && p.providerEpg !== 'off' && ctx.epg) srcs.push(ctx.epg);
      var c = Promise.resolve();
      srcs.forEach(function (u, i) {
        c = c.then(function () {
          return step('Guide source ' + (i + 1), function () {
            return probeStream(u, 6).then(function (r) {
              var b = r.first || new Uint8Array(0), head = '';
              for (var k = 0; k < Math.min(b.length, 300); k++) head += String.fromCharCode(b[k]);
              var gz = b[0] === 0x1f && b[1] === 0x8b, xml = /<tv[\s>]|<\?xml/.test(head);
              return { warn: !(xml || gz), msg: gz ? 'compressed XMLTV (.gz)' : xml ? 'XMLTV' : 'not XMLTV', detail: ['HTTP ' + r.status + ', ' + Math.round(r.bytes / 1024) + ' KB read in ' + r.secs.toFixed(1) + 's', u] };
            });
          }).catch(function () {});
        });
      });
      return c;
    });

    // Public guides: can the TV reach the files it would use?
    chain = chain.then(function () {
      if (!PubEpg.conf(p).on) return;
      var ps = Epg.pubStatus, ccs = ps && ps.countries && ps.countries.length ? ps.countries : [PubEpg.code(Tidy.ccOfLocale(navigator.language)) || 'US'];
      var c = Promise.resolve();
      PubEpg.files(ccs.slice(0, 1), !!Net.active, true).forEach(function (f) {
        c = c.then(function () {
          return step('Public guide ' + f.name + ' ' + f.cc, function () {
            return probeStream(f.url, 4).then(function (r) {
              var b = r.first || new Uint8Array(0), gz = b[0] === 0x1f && b[1] === 0x8b;
              return { warn: r.status !== 200, msg: r.status === 200 ? 'reachable' + (gz ? ' (.gz)' : '') : 'HTTP ' + r.status, detail: ['HTTP ' + r.status + ', ' + Math.round(r.bytes / 1024) + ' KB read in ' + r.secs.toFixed(1) + 's', f.url] };
            });
          }).catch(function () {});
        });
      });
      if (!Net.active) c = c.then(function () { push('Public guide iptv-epg.org: skipped, it needs Settings > Playback > Connection set to Automatic.'); });
      return c;
    });

    chain.catch(function () {}).then(function () {
      push('');
      push('Done.  OK or Red runs it again.  Settings > System shows the full app and helper logs.');
      busy = false;
    });
  }

  /* ---------- speed test ----------
     1. Your internet: a download from Cloudflare's speed test service (only when you run this).
     2. Your provider: a movie downloads as fast as the line allows, so it shows the real speed to
        the provider's server; without movies, a live channel, which only arrives about as fast as
        it plays, so it shows whether the channel keeps up.
     Playback stops while it runs: many providers allow one connection at a time. */
  function measure(url, seconds, cap) {
    var real = Net.wrap(url), t0 = Date.now(), first = 0, got = 0, ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, reader = null;
    function hangUp() { if (ctl) ctl.abort(); else if (reader) { try { reader.cancel(); } catch (e) {} } }
    var timer = setTimeout(hangUp, seconds * 1000);
    return fetch(real, ctl ? { signal: ctl.signal, cache: 'no-store' } : { cache: 'no-store' }).then(function (r) {
      if (!r.ok) { clearTimeout(timer); hangUp(); throw new Error(U.httpSays(r.status)); }
      reader = r.body.getReader();
      function pump() {
        return reader.read().then(function (x) {
          if (x.done) return;
          if (!first) first = Date.now();
          got += x.value.length;
          if (got >= cap) { hangUp(); return; }
          return pump();
        });
      }
      return pump().catch(function () {}).then(function () {
        clearTimeout(timer);
        var end = Date.now(), secs = Math.max(0.2, (end - (first || end)) / 1000);
        if (!got) throw new Error('no data within ' + seconds + 's');
        return { bytes: got, secs: secs, mbps: got * 8 / secs / 1e6, firstMs: (first || end) - t0 };
      });
    }, function (e) { clearTimeout(timer); throw new Error(e && e.name === 'AbortError' ? 'no answer within ' + seconds + 's' : 'could not connect'); });
  }
  function verdict(m) {
    return m >= 25 ? 'enough for 4K' : m >= 10 ? 'enough for Full HD, maybe not 4K' : m >= 5 ? 'enough for HD; Full HD may buffer' : 'slow: expect buffering';
  }
  /* Settings > System > Speed test: stops playback (one stream at a time on many providers), measures your internet
     and then the provider's own speed on a channel, and says what that is enough for (4K, Full HD, HD). */
  function speedTest() {
    if (busy) return;
    busy = true;
    var p = Store.playlist, xc = p.type === 'xtream', rows = [];
    show('Speed test', [], speedTest);
    if (Player.current) { try { Views.stopAll(); } catch (e) {} push('Playback stopped for the test (many providers allow one stream at a time).'); push(''); }
    push('What streams need:  4K about 25 Mbps,  Full HD 8 to 10,  HD about 5.');
    push('');
    push('… Your internet (Cloudflare speed test, about 8 seconds)');
    var chain = measure('https://speed.cloudflare.com/__down?bytes=50000000', 9, 50e6).then(function (r) {
      rows.push(['internet', r.mbps]);
      push((r.mbps >= 10 ? '✓ ' : '⚠ ') + 'Internet: ' + r.mbps.toFixed(1) + ' Mbps, ' + verdict(r.mbps) + '   (' + (r.bytes / 1e6).toFixed(1) + ' MB in ' + r.secs.toFixed(1) + 's)');
    }, function (e) { push('⚠ Internet: could not test (' + e.message + ').  Your network or the helper may block it; the provider test below still counts.'); });
    chain = chain.then(function () {
      push('');
      // A movie: the first category that has one.
      var movie = !xc || !(p.vod && p.vod.movies) ? Promise.resolve(null) : Source.vodCats('movie').then(function (cats) {
        // Not an adult category, nor one you hid (discussion #36).
        var hid = ((p.vodPrefs && p.vodPrefs.hide) || {}).movie || [];
        cats = Array.isArray(cats) ? shuffle(cats.filter(function (c) { return c && !ADULT.test(String(c.category_name || '')) && hid.map(String).indexOf(String(c.category_id)) < 0; }).slice(0, 40)).slice(0, 3) : [];
        var i = 0;
        function next() {
          if (i >= cats.length) return null;
          return U.getJSON(Source.api(p, 'get_vod_streams', '&category_id=' + encodeURIComponent(cats[i++].category_id)), 20000).then(function (l) {
            var ok = Array.isArray(l) ? l.filter(function (x) { return x && !ADULT.test(String(x.name || '')); }) : [];
            return ok.length ? ok[Math.floor(Math.random() * Math.min(ok.length, 50))] : next();
          }, next);
        }
        return next();
      }).catch(function () { return null; });
      return movie.then(function (m) {
        if (m) {
          push('… Your provider: downloading part of a movie (about 10 seconds)');
          return measure(Source.movieUrl(m.stream_id, m.container_extension), 11, 80e6).then(function (r) {
            rows.push(['provider', r.mbps]);
            push((r.mbps >= 10 ? '✓ ' : '⚠ ') + 'Provider: ' + r.mbps.toFixed(1) + ' Mbps, ' + verdict(r.mbps) + '   (first data after ' + r.firstMs + 'ms)');
          });
        }
        // Live channels: three from the guide at random (never hidden or adult), 6 seconds each, and their average.
        var cs = testChannels(3, '');
        if (!cs.length) { push('⚠ Provider: no channel to test with.'); return; }
        var res = [], k = 0;
        function one() {
          if (k >= cs.length) return;
          var c = cs[k++];
          push('… Your provider: playing ' + Library.name(c) + ' for 6 seconds');
          return measure(Source.streamUrl(c), 6, 40e6).then(function (r) {
            res.push(r.mbps);
            lines.pop();
            push('✓ ' + Library.name(c) + ': ' + r.mbps.toFixed(1) + ' Mbps, first data after ' + r.firstMs + 'ms');
          }, function (e) { lines.pop(); push('⚠ ' + Library.name(c) + ': ' + e.message); }).then(one);
        }
        return Promise.resolve(one()).then(function () {
          if (!res.length) throw new Error('none of ' + cs.length + ' channels sent anything');
          var avg = res.reduce(function (a, b) { return a + b; }, 0) / res.length;
          rows.push(['live', avg]);
          push((avg >= 4 ? '✓ ' : '⚠ ') + 'Live channels: ' + avg.toFixed(1) + ' Mbps on average (' + res.length + ' of ' + cs.length + ' played).');
          push('   A live channel arrives about as fast as it plays, so this is the channels\' own rate, not your full speed.');
          push('   ' + (avg >= 4 ? 'They keep up.' : 'Low: these channels may be SD, or the provider is busy right now.'));
        });
      }).catch(function (e) { push('✗ Provider: ' + e.message + '.  The connection test (Settings > System) shows why.'); });
    }).then(function () {
      var net = rows.filter(function (r) { return r[0] === 'internet'; })[0], prov = rows.filter(function (r) { return r[0] === 'provider'; })[0];
      push('');
      if (net && prov && prov[1] < net[1] * 0.4 && prov[1] < 15) push('⚠ Your internet is fast but the provider is slow to you.  That is the provider\'s server or its route; a bigger buffer profile (Settings > Playback) helps.');
      else if (net && net[1] < 10) push('⚠ Your internet is the limit.  Wired Ethernet, or moving the router closer, usually helps more than any setting.');
      else if (rows.length) push('If channels still buffer, try Settings > Playback > Buffer profile: Smooth or Rock solid.');
      Log.info('diag', 'Speed test: ' + rows.map(function (r) { return r[0] + ' ' + r[1].toFixed(1) + ' Mbps'; }).join(', '));
      push('');
      push('Done.  OK or Red runs it again.');
      busy = false;
    });
  }

  /* scrub: the report's name removal (scrubber()) for other text going off the TV, such as the phone's live log. */
  return { _testBrowser: testBrowser, scrub: function (lines) { var f = scrubber(); return lines.map(f); }, report: report, openReport: openReport, sendNow: sendNow, nowSub: nowSub, followup: followup, fixedNow: fixedNow, run: run, speedTest: speedTest, showLog: showLog, showHelperLog: showHelperLog, close: close, get open() { return box && !box.classList.contains('hidden'); } };
})();
