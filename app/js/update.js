/* Updates: checks GitHub releases for a newer TiviBro and, on rooted TVs with the Homebrew
   Channel, installs it in place through luna://org.webosbrew.hbchannel.service/install (the
   Homebrew Channel downloads the IPK, checks its SHA-256 and installs it).  Other TVs see the new
   version and how to install it from a computer.
   Release data comes from the GitHub API through the network helper; the IPK hash comes from the
   Homebrew manifest that every release carries (scripts/gen-manifest.js). */
var Update = (function () {
  'use strict';
  var REPO = 'ohmybahgosh/TiviBro', APP_ID = 'app.tivibro.tv';
  /* The newest 20 releases (GitHub lists them newest first; pick() still compares versions among them).  All 100
     was about 1 MB of JSON by alpha 110, and growing with every release, read and parsed by a 1 GB TV (issue #61). */
  var API = 'https://api.github.com/repos/' + REPO + '/releases?per_page=20';
  var HBC = 'luna://org.webosbrew.hbchannel.service';
  var KEY = 'tivibro.update';
  var DAY = 24 * 3600e3;

  // state: idle | checking | current | available | installing | installed | error
  var st = { state: 'idle', latest: null, error: '', progress: 0, status: '', checked: 0, installer: null };
  var listeners = [];
  function set(p) { for (var k in p) st[k] = p[k]; listeners.forEach(function (f) { try { f(st); } catch (e) {} }); }

  /* ---------- versions ---------- */
  // "v0.6.0-alpha.3" -> { nums: [0,6,0], pre: ['alpha', 3] }; a version without a suffix is newer
  // than any of its pre-releases (0.6.0 > 0.6.0-beta.1 > 0.6.0-alpha.3 > 0.6.0-alpha.2).
  function parse(v) {
    var m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(String(v || '').trim());
    if (!m) return null;
    return { nums: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split('.').map(function (x) { return /^\d+$/.test(x) ? +x : x; }) : [] };
  }
  function compare(a, b) {
    var x = parse(a), y = parse(b);
    if (!x || !y) return x ? 1 : y ? -1 : 0;
    for (var i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] > y.nums[i] ? 1 : -1;
    if (!x.pre.length || !y.pre.length) return x.pre.length === y.pre.length ? 0 : x.pre.length ? -1 : 1;
    for (var j = 0; j < Math.max(x.pre.length, y.pre.length); j++) {
      var p = x.pre[j], q = y.pre[j];
      if (p === undefined) return -1;
      if (q === undefined) return 1;
      if (p === q) continue;
      if (typeof p === 'number' && typeof q === 'number') return p > q ? 1 : -1;
      if (typeof p === 'number') return -1;
      if (typeof q === 'number') return 1;
      return p > q ? 1 : -1;
    }
    return 0;
  }
  function isPre(v) { var p = parse(v); return !!(p && p.pre.length); }
  // 'alpha', 'beta' (rc counts as beta) or '' for a full release.
  function stage(v) { var p = parse(v), k = p && p.pre.length ? String(p.pre[0]) : ''; return k === 'rc' ? 'beta' : k === 'alpha' || k === 'beta' ? k : k ? 'alpha' : ''; }
  /* Update channels (beta-plan section 8): Alpha takes every build, Beta takes betas and full releases, Release only
     full releases.  Once the first beta is cut, main's alphas move to the next version line (0.8.0-alpha.N over
     0.7.0-beta.N), so on Alpha a beta never reads as newer than the alpha it came from. */
  function takes(tag, ch) { var k = stage(tag); return ch === 'alpha' || !k || (ch === 'beta' && k === 'beta'); }
  function current() { return window.TIVIBRO_VERSION || '0.0.0'; }

  // Newest usable release from a GitHub API list: no drafts, pre-releases only when wanted, and it
  // must carry the Homebrew manifest (that is where the IPK's hash lives).
  function pick(list, ch) {
    var best = null;
    if (typeof ch === 'boolean') ch = ch ? 'alpha' : 'release';      // older callers: test versions on or off
    (list || []).forEach(function (r) {
      if (!r || r.draft || !parse(r.tag_name)) return;
      if (!takes(r.tag_name, ch)) return;
      var man = (r.assets || []).filter(function (a) { return /\.manifest\.json$/.test(a.name); })[0];
      var ipk = (r.assets || []).filter(function (a) { return /\.ipk$/.test(a.name); })[0];
      if (!man || !ipk) return;
      if (!best || compare(r.tag_name, best.tag) > 0) {
        best = { tag: r.tag_name, version: r.tag_name.replace(/^v/, ''), name: r.name || r.tag_name, pre: !!(r.prerelease || isPre(r.tag_name)),
          page: r.html_url || '', published: r.published_at || '', notes: notes(r.body), manifest: man.browser_download_url, ipkName: ipk.name, size: ipk.size || 0 };
      }
    });
    return best;
  }
  // Release notes as short plain lines for the TV: first bullets, no Markdown.
  function notes(md) {
    var out = [], stop = false;
    String(md || '').split(/\r?\n/).forEach(function (l) {
      if (/^#{1,4}\s*Install|^<details/i.test(l)) stop = true;          // the release workflow's install footer
      if (stop || out.length >= 14) return;
      var t = l.replace(/^\s*[-*]\s+/, '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^#+\s*/, '').trim();
      // The title already says which version; the full-changelog link can't be followed on a TV.
      if (!t || /^>/.test(t) || /^These updates are in preparation/i.test(t) || /^SHA-256/i.test(t) || /^(New )?in (alpha|beta|rc) \d+$/i.test(t) || /^New in \d/i.test(t) || /^Every detail/i.test(t) || /^Which download\?/i.test(t)) return;   // the downloads guide is for GitHub's page
      out.push(t.length > 220 ? t.slice(0, 217) + '…' : t);
    });
    return out;
  }

  /* ---------- settings and cache ---------- */
  function S() { return Store.settings; }
  /* The channel this TV or box follows: the one picked in Settings > System, else what the old "Include test versions"
     switch said, else the kind of build that's running (so alpha testers stay on Alpha and a beta install gets Beta). */
  var CHANNELS = ['beta', 'alpha', 'release'];
  function channel() {
    var s = S();
    if (CHANNELS.indexOf(s.updateChannel) >= 0) return s.updateChannel;
    if (s.updatePre != null) return s.updatePre ? 'alpha' : 'release';
    return stage(current()) || 'release';
  }
  function setChannel(ch) { if (CHANNELS.indexOf(ch) < 0) return; S().updateChannel = ch; delete S().updatePre; Store.saveSettings(); }
  function wantPre() { return channel() !== 'release'; }
  function auto() { return S().updateAuto !== false; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function keep(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }

  /* ---------- checking ---------- */
  // GitHub's API answers 60 requests an hour per address without a login: a home with a few apps that check it
  // (other homebrew, a second TV) runs out, and it says 403 or 429.
  function limited(e) { var code = e && e.status, msg = String(e && e.message || e); return code === 403 || code === 429 || /\b(403|429)\b/.test(msg); }
  /* The same newest release from TiviBro's Homebrew Channel listing on its site (GitHub Pages, not the API, so not
     limited): tivibro.app/repo-testing.json for test builds, repo.json otherwise.  It names the release's manifest,
     which the check then reads as usual; there are no release notes this way. */
  function fromSite(ch) {
    return U.getJSON('https://tivibro.app/' + (ch === 'alpha' ? 'repo-testing.json' : 'repo.json'), 15000, 'release list', true).then(function (j) {
      var p = ((j && j.packages) || []).filter(function (x) { return x && x.id === APP_ID; })[0], m = p && p.manifest;
      var t = /\/releases\/download\/(v[0-9][^/]*)\/[^/]+\.manifest\.json$/.exec((p && p.manifestUrl) || '');
      if (!t || !m || !m.ipkUrl) throw new Error('GitHub is limiting requests right now.  Try again in an hour.');
      var tag = t[1], ipkName = String(m.ipkUrl).replace(/.*\//, '');
      if (!takes(tag, ch) || p.manifestUrl.indexOf('https://github.com/' + REPO + '/releases/download/') !== 0) return null;
      return { tag: tag, version: tag.replace(/^v/, ''), name: tag, pre: isPre(tag), page: 'https://github.com/' + REPO + '/releases/tag/' + tag, published: '',
        notes: [], manifest: p.manifestUrl, ipkName: ipkName, size: m.ipkSize || 0 };
    });
  }
  /* Looks for a newer release: GitHub's list (or tivibro.app's when GitHub limits this network), then the chosen
     release's manifest for the IPK's checksum and signature.  quiet: the start's own check (a toast, not an error). */
  /* ---------- on an Android box (platform.js, android/tv) ----------
     The Android app updates itself: its release APK from GitHub through Android's installer, or Google Play (state
     'store', nothing to do here).  The app says where it is (Platform.updates, the same states as here);
     these ask it every half second until it settles. */
  function box() { return typeof Platform !== 'undefined' && Platform.android && !!Platform.updates; }
  function boxState() { return box() ? Platform.updates.state() : {}; }
  function boxFollow(until, max) {
    return new Promise(function (res) {
      var end = Date.now() + max;
      (function look() {
        // The box's app says the version but not what's in it: notes already read for that version are kept (notesFor).
        var b = boxState(), was = st.latest && b.version && st.latest.version === b.version ? st.latest.notes : null;
        var r = b.version ? { version: b.version, pre: !!b.pre, size: b.size || 0, notes: was || [] } : st.latest;
        set({ state: b.state === 'idle' ? 'checking' : b.state === 'store' ? 'current' : b.state, latest: r, error: b.error || '', progress: b.progress || 0, status: '', checked: Date.now() });
        if (until(b.state) || Date.now() > end) return res(st);
        setTimeout(look, 500);
      })();
    });
  }
  function boxCheck(quiet) {
    Platform.updates.check(channel());   // the app's updater follows the same channel
    return boxFollow(function (x) { return x !== 'checking' && x !== 'idle'; }, 20000).then(function () {
      /* At start the box offers to install it, as a TV that can install by itself does (it only said "Settings > System"
         before); later looks say so once per version. */
      if (st.state === 'available' && quiet && st.latest) {
        var c = load() || {};
        if (atLaunch) { atLaunch = false; offerSoon(st.latest); }
        else if (c.told !== st.latest.version) { U.toast('TiviBro ' + st.latest.version + ' is available.  Settings > System.', 9000); c.told = st.latest.version; keep(c); }
      }
      if (st.state === 'available') Log.info('update', 'Update available: ' + st.latest.version + ' (running ' + current() + ')');
      // What's in it, for Settings > System too (a check from there makes no offer).
      return st.state === 'available' ? notesFor(st.latest).then(function () { return st; }) : st;
    });
  }
  /* Android 10 and later let TiviBro open again by itself after an update (android/tv UpdateMarks) only with
     "Display over other apps" on for it.  Asked once, before the first install that needs it; the install goes on
     either way, and Settings > Reminders keeps the switch. */
  var REOPEN_KEY = 'tivibro.reopenAsked';
  function askReopen() {
    var asked = false; try { asked = !!localStorage.getItem(REOPEN_KEY); } catch (e) {}
    return !asked && typeof Platform !== 'undefined' && Platform.android && (+Platform.device().sdk || 0) >= 29 && Platform.overlay() === false;
  }
  // The question, then [go] once it's answered (after the box's page when it opened one).
  function reopenFirst(go) {
    return new Promise(function (res, rej) {
      function run() { go().then(res, rej); }
      try { localStorage.setItem(REOPEN_KEY, '1'); } catch (e) {}
      UI.panel('Open TiviBro again after updating?', U.el('p', 'panel-text', I18n.t('Android closes TiviBro to install the update.  To let it open again by itself afterwards, turn on Display over other apps for TiviBro on the next page, then press Back.')), [
        { label: 'Turn it on', action: function () {
          if (!Platform.askOverlay()) return run();                  // the box has no such page: install as it is
          // The box's page is in front: the install starts when TiviBro is back.
          var back = function () { if (document.hidden) return; document.removeEventListener('visibilitychange', back); run(); };
          document.addEventListener('visibilitychange', back);
        } },
        { label: 'Not now', action: run }
      ], run);
    });
  }
  function boxInstall() {
    if (st.state !== 'available') return Promise.reject(new Error('Check for updates first.'));
    if (askReopen()) return reopenFirst(boxGo);
    return boxGo();
  }
  // Hands the release found to the app's updater, then follows it.
  function boxGo() {
    if (st.state !== 'available') return Promise.reject(new Error('Check for updates first.'));
    try { Platform.updates.install(); } catch (e) { return Promise.reject(e); }
    Log.info('update', 'Installing ' + st.latest.version + ' through Android');
    return boxFollow(function (x) { return x === 'installed' || x === 'error' || x === 'available' || x === 'current'; }, 15 * 60000);
  }

  /* Looks for a newer release: on webOS the newest GitHub release's IPK manifest (tivibro.app when GitHub limits
     this network), on an Android box the app's own updater (boxCheck).  quiet: at start or on the timer. */
  function check(quiet) {
    /* A box asks its app every time: a look that outlasted boxFollow's 20 s left 'checking' here, and the button then
       did nothing at all (the app itself ignores a second check while one runs). */
    if (box()) return st.state === 'installing' ? Promise.resolve(st) : boxCheck(quiet);
    if (st.state === 'checking' || st.state === 'installing') return Promise.resolve(st);
    set({ state: 'checking', error: '' });
    return U.getJSON(API, 15000, 'releases', true).then(function (list) {
      if (!Array.isArray(list) && list && /rate limit/i.test(list.message || '')) { Log.info('update', 'GitHub is limiting requests from this network: checking tivibro.app instead'); return fromSite(channel()); }
      if (!Array.isArray(list)) throw new Error(list && list.message ? 'GitHub said: ' + list.message : 'Unexpected answer from GitHub');
      return pick(list, channel());
    }, function (e) {
      if (!limited(e)) throw e;
      Log.info('update', 'GitHub is limiting requests from this network: checking tivibro.app instead');
      return fromSite(channel());
    }).then(function (r) {
      if (!r || compare(r.version, current()) <= 0) { set({ state: 'current', latest: r, checked: Date.now() }); keep({ checked: Date.now(), latest: r }); return st; }
      // The manifest holds the IPK's file name and SHA-256 for this exact build.
      return U.getJSON(r.manifest, 15000, 'release manifest', true).then(function (m) {
        if (!m || !m.ipkHash || !m.ipkHash.sha256) throw new Error('The release has no checksum');
        var base = r.manifest.replace(/[^/]*$/, '');
        r.ipkUrl = /^https?:/.test(m.ipkUrl) ? m.ipkUrl : base + (m.ipkUrl || r.ipkName);
        // Only an IPK from this project's own releases, over HTTPS.
        if (r.ipkUrl.indexOf('https://github.com/' + REPO + '/releases/download/') !== 0) throw new Error('The release names a file somewhere else: not installing it');
        r.sha256 = m.ipkHash.sha256;
        r.pkgVer = m.version || ''; r.sig = m.tivibroSig || '';
        if (m.ipkSize) r.size = m.ipkSize;
        set({ state: 'available', latest: r, checked: Date.now() });
        // Said once per version (issue #33: a TV that stays on never saw it); Settings marks it after that.
        var told = (load() || {}).told;
        if (quiet && atLaunch) { atLaunch = false; offerSoon(r); }
        else if (quiet && told !== r.version) { U.toast('TiviBro ' + r.version + ' is available.  Settings > System.', 9000); told = r.version; }
        keep({ checked: Date.now(), latest: r, told: told });
        Log.info('update', 'Update available: ' + r.version + ' (running ' + current() + ')');
        return st;
      });
    }).catch(function (e) {
      var msg = String(e && e.message || e), code = e && e.status;
      if (code === 404 || /\b404\b/.test(msg)) msg = 'No public releases found (the repository may be private).';
      else if (limited(e)) msg = 'GitHub is limiting requests right now.  Try again in an hour.';
      Log.warn('update', 'Update check failed: ' + msg);
      set({ state: 'error', error: msg, checked: Date.now() });
      if (!quiet) U.toast('Update check failed: ' + msg, 5000);
      return st;
    });
  }
  // At start: once a day at most, quietly, well after the guide has loaded.
  /* Install numbers (relay/worker.js, tivibro.app/stats): once a day TiviBro says which version runs on
     which webOS version (the relay also notes the country Cloudflare sees, to choose languages to add), nothing else
     (no address kept, no ID, nothing about channels).  Off in
     Settings, System. */
  function countMe() {
    if (Store.settings.countMe === false) return;
    /* Real TVs and boxes only: not the simulator, tests or a desktop browser.  An installed LG app runs from the
       TV's storage (file:); test pages are served over http and may pretend to be a TV.  An Android TV or Fire TV
       box is the app's own page with the box's bridge (Platform's android flag); its debug builds aren't counted. */
    var box = typeof Platform !== 'undefined' && !!Platform.android;
    if (box) { if (!/-[a-z]+\.\d+$/.test(current())) return; }
    else {
      if (typeof PalmServiceBridge === 'undefined' || !/Web0S|webOS/i.test(navigator.userAgent) || /HeadlessChrome|Electron/i.test(navigator.userAgent)) return;
      if (location.protocol !== 'file:') return;
    }
    var today = new Date().toISOString().slice(0, 10), ls = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
    /* Installs and updates are counted here too, the first time a version starts: most TVs install
       through the Homebrew Channel or Developer Mode, where install.sh (which also counts them) never
       runs.  The relay counts each kind once a day per network, so a TV installed with install.sh isn't
       counted twice.  A TV that has run TiviBro before (it counted itself, or has a playlist) is an update. */
    var seenVer = ls('tivibro.countedVersion'), wasHere = !!(seenVer || ls('tivibro.counted') || (Store.settings.playlists || []).length);
    var sends = [];
    if (ls('tivibro.counted') !== today) sends.push({ e: 'active', done: function () { try { localStorage.setItem('tivibro.counted', today); } catch (e) {} } });
    if (seenVer !== current()) sends.push({ e: wasHere ? 'update' : 'install', done: function () { try { localStorage.setItem('tivibro.countedVersion', current()); } catch (e) {} } });
    if (!sends.length) return;
    setTimeout(function () {
      fetch((Store.settings.relayConfig || 'https://tivibro.app/relay.json'), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (cfg) {
        var url = String(cfg && cfg.url || '').replace(/\/report$/, '/count');
        if (!/^https:\/\//.test(url) && !/^http:\/\/127\.0\.0\.1/.test(url)) return;
        var w = !box && typeof Caps !== 'undefined' ? Caps.webosVersion(navigator.userAgent) : 0;
        // A box: Fire TV (Amazon's AFT models) or Android TV, and its Android version.
        var av = (/Android (\d+)/.exec(navigator.userAgent) || [])[1] || '';
        var what = box ? { p: /\bAFT\w*\b|Amazon/i.test(navigator.userAgent) ? 'fire' : 'android', a: av } : { w: w ? String(w) : '' };
        return Promise.all(sends.map(function (x) {
          return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify((function () { var o = { e: x.e, v: current() }; for (var k in what) o[k] = what[k]; return o; })()) }).then(function (r) { if (r.ok) x.done(); });
        }));
      }).catch(function () {});
    }, 60000);
  }

  /* Every time TiviBro starts (10 s in, once the guide is up), then every 6 hours while it stays open:
     a TV that is never switched off used to look only once (issue #33).  A newer version found at
     start is offered at once (offer): Install and restart on a TV that can install by itself, and
     what's new in it either way. */
  var EVERY = 6 * 3600e3, timer = null, atLaunch = false;
  function autoCheck() {
    var c = load();
    if (c && c.latest && compare(c.latest.version, current()) > 0 && c.latest.sha256) set({ state: 'available', latest: c.latest, checked: c.checked });
    clearInterval(timer);
    timer = setInterval(function () { if (auto() && Date.now() - ((load() || {}).checked || 0) >= EVERY) check(true).catch(function () {}); }, 30 * 60000);
    /* Brought back to the front (Android keeps an app in the background for days; webOS too, when TiviBro was
       left open): look again when the last look is over an hour old (a phone in testing saw alpha 171 only after a
       force stop). */
    if (!autoCheck.vis && typeof document !== 'undefined' && document.addEventListener) {
      autoCheck.vis = true;
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && auto() && Date.now() - ((load() || {}).checked || 0) >= 3600e3) check(true).catch(function () {});
      });
    }
    if (!auto()) return;
    atLaunch = true;
    setTimeout(function () { check(true).then(function () { atLaunch = false; }); }, 10000);
  }

  /* ---------- the offer at start, and what's new after an update ---------- */
  // Waits for a quiet moment: not over another question, the set-up tour or a dialog already open, not
  // while a channel is starting or buffering, and not while someone is pressing buttons (changing
  // channels, moving through the guide).  Looks every 3 seconds for up to 5 minutes; what's new that
  // didn't get its moment shows at the next start.
  var QUIET = 6000;
  /* A quiet moment: no message box open, no button pressed for a few seconds, no channel starting.
     notes: What's new, which only shows text, so a channel list reloading in the background doesn't hold
     it up (on a big list that alone was a minute or two after the update), and after 20 seconds a stream
     that keeps buffering doesn't either.  The install offer still waits for a reload to finish. */
  function whenFree(fn, tries, notes) {
    tries = tries || 0;
    var ps = window.Player && Player.state, playerBusy = (ps === 'loading' || ps === 'buffering') && !(notes && tries >= 20);
    var busy = UI.modalOpen || !(Store.settings.playlists && Store.settings.playlists.length) ||
      (!notes && window.App && App.reloading) || playerBusy || Date.now() - (UI.lastInput || 0) < QUIET;
    if (!busy) return fn();
    if (tries < 300) setTimeout(function () { whenFree(fn, tries + 1, notes); }, notes ? 1000 : 3000);
  }
  function notesBox(lines, intro) {
    var box = U.el('div', 'upd-notes');
    if (intro) box.appendChild(U.el('p', 'panel-text', intro));
    // A long list scrolls with Up and Down (UI.panel's .pscroll); the buttons stay where they are.
    var ul = U.el('ul', 'pscroll');
    /* The notes group their lines under where they apply ("*Everywhere*", "*LG webOS TVs*", release-notes.js): those
       are headings here, without the asterisks or a bullet, and the blank line before each is left out. */
    (lines && lines.length ? lines : ['No notes for this release.']).forEach(function (n) {
      var head = /^\*([^*]+)\*$/.exec(String(n).trim());
      if (!String(n).trim()) return;
      ul.appendChild(U.el('li', head ? 'upd-head' : '', head ? head[1] : n));
    });
    box.appendChild(ul);
    var more = 'Up and Down to read the rest', hint = U.el('div', 'upd-more', typeof I18n !== 'undefined' ? I18n.t(more) : more);
    if (hint.style) hint.style.display = 'none';
    box.appendChild(hint);
    setTimeout(function () { if (hint.style && ul.scrollHeight > ul.clientHeight + 2) hint.style.display = ''; }, 0);
    return box;
  }
  /* What's in release r: its notes, or on a box (whose app gives none) the release's own notes from GitHub, read once
     and kept on it, so the offer and Settings > System show them (the box said "No notes for this release"). */
  function notesFor(r) {
    if (!r || (r.notes && r.notes.length)) return Promise.resolve(r);
    return U.getJSON('https://api.github.com/repos/' + REPO + '/releases/tags/v' + r.version, 15000, 'release notes', true)
      .then(function (g) {
        r.notes = notes(g && g.body);
        if (st.latest && st.latest !== r && st.latest.version === r.version) st.latest.notes = r.notes;
        return r;
      }, function () { return r; });
  }
  /* At start, when TiviBro is free: a newer version offered with what's new in it.  A TV that installs by itself gets
     Install and restart; one that can't is told where to get it; one whose Homebrew Channel hasn't answered yet is
     left alone until the next look (it isn't marked as told). */
  function offerSoon(r) {
    Promise.all([installer(), notesFor(r)]).then(function (got) {
      var can = got[0];
      whenFree(function () {
        if (st.state !== 'available' || !st.latest || st.latest.version !== r.version) return;
        var size = r.size ? '  (' + (r.size / 1048576).toFixed(1) + ' MB)' : '';
        if (can) {
          Log.info('update', 'Offering ' + r.version + ' at start');
          UI.panel('TiviBro ' + r.version + ' is out', notesBox(r.notes, box() ? 'Press OK to install it.  The box asks you to confirm, then TiviBro starts again with all your settings.' : 'Install it now?  TiviBro restarts on the new version with all your settings' + size + '.'), [
            { label: 'Install and restart', action: function () { install().catch(function (e) { U.toast(e.message, 6000); }); } },
            { label: 'Later' }
          ]);
        } else if (st.installerWhy === 'no answer') {
          return;      // the Homebrew Channel didn't answer yet: offered again at the next look, not told it needs a computer
        } else {
          UI.panel('TiviBro ' + r.version + ' is out', notesBox(r.notes, 'This TV can\'t install updates by itself (that needs a rooted TV with the Homebrew Channel).  Install it from a computer: github.com/' + REPO + '/releases'), [{ label: 'OK' }]);
        }
        var c = load() || {}; c.told = r.version; keep(c);
      });
    });
  }
  /* The first start of a newer version, however it was installed: what's new in it, once.  The notes
     saved before an install from here, or the release's own notes from GitHub. */
  var RUN = 'tivibro.lastRun';
  /* Shows what's new once after an update (the notes of the versions since the one run last), and notes this version
     as seen once it has shown. */
  function whatsNew() {
    var cur = current(), last = null;
    function seen() { try { localStorage.setItem(RUN, cur); } catch (e) {} }
    // Before alpha 79 there was no record of the last version run: the install numbers' one stands in.
    try { last = localStorage.getItem(RUN) || localStorage.getItem('tivibro.countedVersion'); } catch (e) { return; }
    // Marked as seen only once it has shown: a start that closes or reloads first (alpha 79 on a TV
    // whose helper was slow to answer reloaded at once) shows it next time instead of never.
    if (!last || compare(cur, last) <= 0) return seen();
    var saved = (load() || {}).pending;
    var got = saved && saved.version === cur && saved.notes && saved.notes.length ? Promise.resolve(saved.notes)
      : U.getJSON('https://api.github.com/repos/' + REPO + '/releases/tags/v' + cur, 15000, 'release notes', true).then(function (r) { return notes(r && r.body); }, function () { return []; });
    var t0 = Date.now();
    got.then(function (lines) {
      setTimeout(function () {
        whenFree(function () {
          seen();
          Log.info('update', 'Showing what\'s new in ' + cur + ' (was ' + last + '), ' + Math.round((Date.now() - t0) / 1000) + ' s after the start');
          UI.panel('What\'s new in TiviBro ' + cur, notesBox(lines, 'Updated from ' + last + '.'), [{ label: 'OK' }]);
        }, 0, true);
      }, 1500);
    });
  }

  /* ---------- installing (rooted TVs with the Homebrew Channel) ---------- */
  function luna(uri, params, onMsg) {
    if (typeof PalmServiceBridge === 'undefined') { onMsg({ returnValue: false, errorText: 'Not running on webOS' }); return null; }
    var b = new PalmServiceBridge();
    b.onservicecallback = function (msg) { var r; try { r = JSON.parse(msg); } catch (e) { r = { returnValue: false, errorText: String(msg).slice(0, 200) }; } onMsg(r); };
    b.call(uri, JSON.stringify(params || {}));
    return b;          // keep a reference while a subscription runs, or it is cancelled
  }
  /* Is the Homebrew Channel service there?  Any answer but "does not exist" means yes.  A service that doesn't
     answer in time is asked once more, longer, and "no answer" is never kept: right after the TV is turned on the
     Homebrew Channel can be slow to start, and a rooted TV was then told for the whole session that updates need a
     computer (discussion #36, bl4xor2: "forgets the TV is rooted" until TiviBro was updated another way). */
  var probe = null;
  function ask(ms) {
    return new Promise(function (res) {
      var done = false, t = null;
      function end(ok, why) { if (done) return; done = true; clearTimeout(t); res({ ok: ok, why: why || '' }); }
      luna(HBC + '/getAppInfo', { id: APP_ID }, function (r) {
        var txt = String(r.errorText || '');
        if (r.returnValue !== false || !/does not exist|not found|Unknown service|Denied/i.test(txt)) end(true);
        else end(false, txt);
      });
      if (!done) t = setTimeout(function () { end(false, 'no answer'); }, ms);
    });
  }
  function installer() {
    if (probe) return probe;
    // An Android box installs through Android (boxInstall), unless Google Play updates it.
    if (box()) { var store = boxState().state === 'store'; set({ installer: store ? '' : 'android', installerWhy: store ? 'Google Play' : '' }); probe = Promise.resolve(!store); return probe; }
    var mine = probe = ask(4000).then(function (a) {
      return a.ok || a.why !== 'no answer' ? a : ask(12000);
    }).then(function (a) {
      set({ installer: a.ok ? 'hbchannel' : '', installerWhy: a.why });
      if (!a.ok && a.why === 'no answer') { Log.warn('update', 'The Homebrew Channel did not answer; asking again next time'); if (probe === mine) probe = null; }
      return a.ok;
    });
    return probe;
  }
  /* The release build's signature over the version, the IPK's address and its SHA-256 (service/updatesig.js),
     checked by the helper before anything is installed: the manifest came through the relay, which can't check
     GitHub's certificate, so without it someone on the network could swap in another IPK with a matching checksum. */
  function signed(r) {
    var bad = new Error('This update could not be checked as one of TiviBro\'s own (no valid signature), so it isn\'t installed.  Install it from the releases page on GitHub instead.');
    if (!r.sig) return Promise.reject(bad);
    if (!Net.port) return Promise.reject(new Error('Checking an update needs the network helper, which isn\'t running.  Restart TiviBro and try again.'));
    return fetch('http://127.0.0.1:' + Net.port + '/update/verify', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: r.pkgVer, ipkUrl: r.ipkUrl, sha256: r.sha256, sig: r.sig }) })
      .then(function (x) {
        /* The helper turned the check itself away (alpha 284's helper did, for lack of its secret): not a bad
           signature, so say how to update anyway. */
        if (x.status === 403 || x.status === 404) {
          Log.error('update', 'The helper refused the signature check (HTTP ' + x.status + ')');
          throw new Error('TiviBro couldn\'t check this update itself.  Update it from the Homebrew Channel this once: open the Homebrew Channel, choose TiviBro, then Update.');
        }
        return x.json();
      }).then(function (j) {
        if (!j || j.ok !== true) { Log.error('update', 'The signature of ' + r.version + ' did not check out; not installing it'); throw bad; }
        Log.info('update', 'The signature of ' + r.version + ' checks out');
      });
  }
  var job = null;
  /* Installs the newest version: on a TV through the Homebrew Channel (with its signature checked), on a box through
     the Android app's own updater. */
  function install() {
    if (box()) return boxInstall();
    var r = st.latest;
    if (!r || !r.ipkUrl || !r.sha256) return Promise.reject(new Error('Check for updates first.'));
    return installer().then(function (ok) {
      if (!ok) throw new Error(st.installerWhy === 'no answer' ? 'The Homebrew Channel didn\'t answer.  Try again in a moment.' : 'Installing from the TV needs a rooted TV with the Homebrew Channel.');
      return signed(r);
    }).then(function () {
      set({ state: 'installing', progress: 0, status: 'Starting…', error: '' });
      Log.info('update', 'Installing ' + r.version + ' from ' + r.ipkUrl);
      return reopenAfter().then(function () {
        Log.closing();                                                 // the install restarts TiviBro: not a crash
        return hbcInstall(r.ipkUrl, r.sha256).catch(function (e) {
          // The Channel couldn't reach the download server (a provider's network or DNS, discussion #248): the helper
          // gets it through TiviBro's own DNS choice, checks it, and the Channel installs it from this TV.
          if (!netFailed(e.raw)) throw e;
          Log.info('update', 'The Homebrew Channel couldn\'t reach the download server: downloading the update through TiviBro\'s helper');
          return viaHelper(r).then(function (local) { return hbcInstall(local, r.sha256); });
        });
      }).then(function () {
        set({ state: 'installed', status: 'Installed', progress: 100 });
        Log.info('update', 'Installed ' + r.version + '; restarting');
        keep({ checked: 0, latest: null, pending: { version: r.version, notes: r.notes || [] } });
        // The new files are on disk; reloading the page starts the new version.
        setTimeout(function () { location.reload(); }, 2500);
        return st;
      }, function (e) {
        Log.error('update', 'Install failed: ' + e.message);
        set({ state: 'error', error: e.message });
        throw e;
      });
    });
  }
  /* The Homebrew Channel installs the IPK at [url], checked against [sha]: resolves once it has, rejects with its
     error in plain words (e.raw: the Channel's own text). */
  function hbcInstall(url, sha) {
    return new Promise(function (res, rej) {
      job = luna(HBC + '/install', { ipkUrl: url, ipkHash: sha, subscribe: true }, function (m) {
        if (m.returnValue === false) {
          job = null;
          var e = new Error(hbcSays(m.errorText)); e.raw = m.errorText || '';
          return rej(e);
        }
        if (m.statusText || m.progress != null) set({ status: m.statusText || st.status, progress: m.progress != null ? +m.progress : st.progress });
        if (m.finished) { job = null; res(); }
      });
    });
  }
  // A download the network stopped (not a full disk or a bad package): worth one more try through the helper.
  function netFailed(t) { return /^request to |ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|socket hang up|timed? ?out/i.test(String(t || '')); }
  /* The helper downloads the release (service/updatefetch.js) and says where on this TV the Channel can fetch it.
     Followed every second, up to ten minutes; its progress shows in Settings. */
  function viaHelper(r) {
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch) return Promise.reject(new Error('The update didn\'t download, and the network helper isn\'t running to try another way.'));
    var base = 'http://127.0.0.1:' + Net.port + '/update/';
    set({ status: 'Downloading through TiviBro…', progress: 0 });
    return Net.ctlFetch(base + 'fetch?url=' + encodeURIComponent(r.ipkUrl) + '&sha=' + r.sha256, { method: 'POST', cache: 'no-store' }).then(function () {
      var end = Date.now() + 600000;
      return new Promise(function (res, rej) {
        (function look() {
          Net.ctlFetch(base + 'status', { cache: 'no-store' }).then(function (x) { return x.json(); }).then(function (j) {
            if (j.state === 'ready') return res(base + 'file/tivibro-update.ipk');
            if (j.state === 'failed') return rej(new Error('The update didn\'t download through TiviBro either: ' + (j.error || 'no answer') + '.'));
            set({ progress: +j.percent || 0 });
            if (Date.now() > end) return rej(new Error('The update didn\'t download through TiviBro either: it took too long.'));
            setTimeout(look, 1000);
          }, rej);
        })();
      });
    });
  }
  /* The Homebrew Channel's install error in plain words.  A failed download comes as "request to <the whole signed
     download address> failed, reason: ..." (discussion #248: two dozen lines of address on the Overview, and the
     reason out of sight below them): the address becomes its server's name, and the usual network reasons say
     what they mean. */
  function hbcSays(text) {
    var t = String(text || '');
    if (!t) return 'The Homebrew Channel could not install it.';
    var host = (/https?:\/\/([^\/\s?]+)/.exec(t) || [])[1] || '';
    t = t.replace(/https?:\/\/[^\s,]+/g, function (u) { return (/^https?:\/\/([^\/\s?]+)/.exec(u) || [])[1] || 'the server'; });
    var why = /ETIMEDOUT|timed? ?out|timeout/i.test(t) ? 'the download timed out'
      : /ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(t) ? 'this network couldn\'t find the download server (some internet providers block it)'
      : /ECONNRESET|socket hang up|ECONNREFUSED/i.test(t) ? 'the connection was cut'
      : /certificate|CERT_|self.signed/i.test(t) ? 'the TV didn\'t accept the server\'s certificate (is the TV\'s date and time right?)'
      : '';
    return /^request to /.test(t) || why ? 'The update didn\'t download' + (host ? ' from ' + host : '') + ': ' + (why || t.replace(/^request to \S+ failed, reason: */, '')) + '.' : t;
  }
  /* webOS closes TiviBro as soon as the installer starts replacing its files, before the install is
     finished, so the reload above never runs and TiviBro just disappeared.  A root shell from the
     Homebrew Channel outlives the app: it waits for the installed version to change, then opens
     TiviBro again.  If the install fails the version never changes and it gives up after 5 minutes. */
  function reopenAfter() {
    var info = 'luna-send -n 1 luna://com.webos.applicationManager/getAppInfo \'{"id":"' + APP_ID + '"}\' | grep -o \'"version":"[^"]*"\' | head -1';
    var cmd = 'OLD=$(' + info + '); (i=0; while [ $i -lt 150 ]; do sleep 2; i=$((i+1)); NOW=$(' + info + '); ' +
      'if [ -n "$NOW" ] && [ "$NOW" != "$OLD" ]; then sleep 2; luna-send -n 1 luna://com.webos.applicationManager/launch \'{"id":"' + APP_ID + '"}\'; exit 0; fi; done) </dev/null >/dev/null 2>&1 &';
    return new Promise(function (res) {
      var done = false, t = setTimeout(function () { finish('no answer'); }, 3000);
      function finish(why) { if (done) return; done = true; clearTimeout(t); if (why) Log.warn('update', 'Could not set up the reopen after the update: ' + why); res(); }
      luna(HBC + '/exec', { command: cmd }, function (r) { finish(r.returnValue === false ? (r.errorText || 'refused') : ''); });
    });
  }

  /* ---------- going back to an earlier version ----------
     The releases before this one (the newest 20), each installed the same way as an update: its manifest's
     checksum, and the release build's signature checked by the helper first.  An older release without a
     signature can't be checked, so it can't be installed from here (the releases page has it).
     Before it's installed: everything TiviBro keeps in the TV's browser storage (settings, channel edits,
     favorites, reminders, what played where) is saved to the helper's storage, and a restore point is made for
     the channel edits.  Recordings, the playlist the helper keeps and My media aren't touched.  An earlier
     version may not know newer settings: it ignores them, and once you update again, "Settings saved before
     going back" puts back exactly what you had.  Automatic update checks are turned off, so the newer version
     isn't offered straight back; turn them on again in Settings > System. */
  var SNAP_KEY = 'tivibro.rollbackSnaps';
  // Alphas 164 and 165 didn't open the playlist ("numLen is not defined"): not something to go back to.
  var BAD = { '0.6.0-alpha.164': 1, '0.6.0-alpha.165': 1 };
  function snaps() { try { var a = JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function earlier() {
    return U.getJSON(API, 15000, 'releases', true).then(function (list) {
      if (!Array.isArray(list)) throw new Error(list && list.message ? 'GitHub said: ' + list.message : 'Unexpected answer from GitHub');
      var cur = current(), out = [];
      list.forEach(function (r) {
        if (!r || r.draft || !parse(r.tag_name) || compare(r.tag_name, cur) >= 0) return;
        if (BAD[r.tag_name.replace(/^v/, '')]) return;            // releases known to be broken aren't offered
        if (!takes(r.tag_name, channel()) && !isPre(cur)) return;
        var one = pick([r], 'alpha');
        if (one) out.push(one);
      });
      out.sort(function (a, b) { return compare(b.version, a.version); });
      return out;
    });
  }
  // The release's checksum and signature, as for an update.
  function prepare(r) {
    return U.getJSON(r.manifest, 15000, 'release manifest', true).then(function (m) {
      if (!m || !m.ipkHash || !m.ipkHash.sha256) throw new Error('That release has no checksum, so it can\'t be installed from here.');
      var base = r.manifest.replace(/[^/]*$/, '');
      r.ipkUrl = /^https?:/.test(m.ipkUrl) ? m.ipkUrl : base + (m.ipkUrl || r.ipkName);
      if (r.ipkUrl.indexOf('https://github.com/' + REPO + '/releases/download/') !== 0) throw new Error('The release names a file somewhere else: not installing it');
      r.sha256 = m.ipkHash.sha256; r.pkgVer = m.version || ''; r.sig = m.tivibroSig || '';
      if (!r.sig) throw new Error((typeof I18n !== 'undefined' ? I18n.t : function (x, o) { return x.replace('{v}', o.v); })('TiviBro {v} came before releases were signed, so it can\'t be checked and isn\'t installed from here.  The releases page on GitHub has it.', { v: r.version }));
      return r;
    });
  }
  // Everything in the browser's storage that's TiviBro's, to the helper's storage (/kv/), and a note of it here.
  function kvKey(v) { return 'rollback-' + String(v).replace(/[^A-Za-z0-9_-]/g, '_') + '-' + Date.now(); }
  function snapshot(to) {
    if (!Net.port) return Promise.reject(new Error('Going back needs the network helper (to keep your settings safe), and it isn\'t running.  Restart TiviBro and try again.'));
    try { Store.saveSettings(); if (Store.saveEdits) Store.saveEdits(); } catch (e) {}
    var data = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('tivibro.') === 0 && k !== SNAP_KEY) data[k] = localStorage.getItem(k); }
    var key = kvKey(current()), body = JSON.stringify({ from: current(), to: to, at: Date.now(), data: data });
    return Net.ctlFetch('http://127.0.0.1:' + Net.port + '/kv/put?k=' + encodeURIComponent(key), { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body }).then(function (x) {
      if (!x.ok) throw new Error('Your settings couldn\'t be saved first (HTTP ' + x.status + '), so nothing was changed.');
      var list = snaps(); list.unshift({ key: key, from: current(), to: to, at: Date.now(), keys: Object.keys(data).length });
      try { localStorage.setItem(SNAP_KEY, JSON.stringify(list.slice(0, 3))); } catch (e) {}
      // A restore point for the channel edits too, where the web editor and Backups can see it.
      try { if (window.WebEdit && WebEdit.runData) WebEdit.runData('makeSnap', { name: 'Before going back to ' + to }).catch(function () {}); } catch (e) {}
      Log.info('update', 'Saved ' + Object.keys(data).length + ' settings before going back to ' + to);
    });
  }
  function rollback(r) {
    return installer().then(function (ok) {
      if (!ok) throw new Error(st.installerWhy === 'no answer' ? 'The Homebrew Channel didn\'t answer.  Try again in a moment.' : 'Installing from the TV needs a rooted TV with the Homebrew Channel.');
      return prepare(r);
    }).then(function () { return signed(r); }).then(function () { return snapshot(r.version); }).then(function () {
      Store.settings.updateAuto = false; Store.saveSettings();         // not offered the newer one straight back
      set({ latest: r });
      Log.info('update', 'Going back from ' + current() + ' to ' + r.version);
      return install();
    });
  }
  // Puts back the settings saved before going back (after updating again): everything as it was, then a restart.
  function restore(snap) {
    if (!Net.port) return Promise.reject(new Error('This needs the network helper, which isn\'t running.'));
    return Net.ctlFetch('http://127.0.0.1:' + Net.port + '/kv/get?k=' + encodeURIComponent(snap.key), { cache: 'no-store' }).then(function (x) {
      if (!x.ok) throw new Error('Those saved settings are gone.');
      return x.json();
    }).then(function (j) {
      if (!j || !j.data) throw new Error('Those saved settings are empty.');
      if (Store.freeze) Store.freeze();                              // nothing saves over them before the restart
      Object.keys(j.data).forEach(function (k) { try { localStorage.setItem(k, j.data[k]); } catch (e) {} });
      Log.info('update', 'Put back the settings saved before going back to ' + j.to);
      setTimeout(function () { location.reload(); }, 800);
    });
  }

  /* Settings saved before going back, deleted (D500: they could be put back but never cleared): off the list, and the
     helper's copy removed. */
  function forget(snap) {
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(snaps().filter(function (x) { return x.key !== snap.key; }))); } catch (e) {}
    if (Net.port) Net.ctlFetch('http://127.0.0.1:' + Net.port + '/kv/del?k=' + encodeURIComponent(snap.key), { method: 'POST', cache: 'no-store' }).then(null, function () {});
    Log.info('update', 'Deleted the settings saved before going back to ' + snap.to);
  }

  function describe() {
    var r = st.latest;
    switch (st.state) {
      case 'checking': return 'Checking…';
      case 'current': return 'Up to date' + (r && compare(r.version, current()) < 0 ? '  (newest release is ' + r.version + ')' : '');
      case 'available': return r.version + ' is available' + (r.pre ? ' (test version)' : '');
      case 'installing': return 'Installing ' + (r ? r.version : '') + '…  ' + (st.status || '') + (st.progress ? '  ' + Math.round(st.progress) + '%' : '');
      case 'installed': return 'Installed.  Restarting…';
      case 'error': return st.error;
      default: return 'Not checked yet';
    }
  }

  return {
    check: check, autoCheck: autoCheck, whatsNew: whatsNew, whenFree: whenFree, countMe: countMe, install: install, installer: installer, describe: describe,
    onChange: function (f) { listeners.push(f); }, get state() { return st; }, get current() { return current(); },
    get wantPre() { return wantPre(); }, get channel() { return channel(); }, setChannel: setChannel, REPO: REPO, isPre: isPre, earlier: earlier, rollback: rollback, snaps: snaps, restore: restore, forget: forget,
    _test: { prepare: prepare, snapshot: snapshot, signed: signed, parse: parse, compare: compare, pick: pick, notes: notes, isPre: isPre, stage: stage, takes: takes, notesBox: notesBox }
  };
})();
