/* Boot sequence, tuned for a fast cold start on a slow TV:
   1. Paint the cached channel list from IndexedDB immediately.
   2. Resume the last channel straight away if that option is on.
   3. Refresh the provider list and guide in the background afterwards. */
var App = (function () {
  'use strict';
  var $ = U.$, setupEl = $('viewSetup');
  var ready = false, wasPlaying = false;

  function cacheKey(p) { return 'playlist:' + (p.id || 'none'); }
  // The loader may have found that the other scheme works, or pulled credentials out of a
  // pasted link.  Save that, so streams and the next launch use the working address.
  function adopt(p, data) {
    var f = data && data.fixed;
    if (!f) return p;
    ['server', 'user', 'pass', 'm3u'].forEach(function (k) { p[k] = f[k]; });
    Log.info('app', 'Saved working address ' + (p.type === 'm3u' ? p.m3u : p.type === 'stalker' ? p.portal : p.server));
    U.toast(p.type === 'm3u' ? 'Connected using ' + p.m3u.split(':')[0] : 'Connected using ' + (p.type === 'stalker' ? p.portal : p.server), 4000);
    return p;
  }

  /* Recently added channels: a fresh channel list is compared with the one it replaces, and keys that
     were not there before get today's date.  Kept in the cached data, so it survives restarts, for
     two weeks at most.  A list that changed almost completely (another server, a provider rebuild)
     marks nothing: every channel would be "new". */
  // strip: another playlist's (several playlists on): prev's channel keys carry this prefix, data's don't.
  function carryAdded(prev, data, strip) {
    var old = prev && prev.channels, now = Date.now(), keep = {}, a = (prev && prev.added) || {};
    var limit = now - 14 * 86400e3, have = {};
    if (!old || !old.length) { data.added = {}; return data; }
    for (var i = 0; i < data.channels.length; i++) have[data.channels[i].k] = 1;
    Object.keys(a).forEach(function (k) { if (a[k] >= limit && have[k]) keep[k] = a[k]; });
    var was = {}, fresh = [];
    for (var j = 0; j < old.length; j++) was[strip && old[j].k.indexOf(strip) === 0 ? old[j].k.slice(strip.length) : old[j].k] = 1;
    for (var n = 0; n < data.channels.length; n++) { var k = data.channels[n].k; if (!was[k]) fresh.push(k); }
    if (fresh.length > 300 && fresh.length > data.channels.length * 0.4) {
      Log.info('app', fresh.length + ' of ' + data.channels.length + ' channels changed; not marking them as recently added');
    } else {
      fresh.forEach(function (k) { if (!keep[k]) keep[k] = now; });
      if (fresh.length) Log.info('app', fresh.length + ' channel(s) new since the last load');
    }
    data.added = keep;
    return data;
  }

  /* ---------- setup screen ----------
     target: undefined (first run), 'new' (add another), or a playlist id (edit). */
  var welcomed = false;      // the first screen's choice was made (welcome.js); Back on the form shows it again
  // then: 'remote' opens straight on the web editor's QR code (Restore a backup file on the first screen).
  function setup(target, then) {
    uncover();
    if (!keptFiles) { keptFiles = true; setTimeout(Store.keepFiles, 120000); }   // playlist files nothing uses (m3ufiles.js tidy)
    window.__tbBooted = true;              // the setup screen counts as started
    // Opened from Settings while a channel played in its corner: the setup screen covers it, so it stops.
    if (window.Views && Views.pipStop) Views.pipStop('the set-up screen');
    // A TV or box with no playlist: first, how to set it up (with the phone app, a backup file, or here).
    if (!target && !welcomed && typeof Welcome !== 'undefined') {
      return Welcome.show(setupEl, function (how) { welcomed = true; setup(undefined, how === 'file' ? 'remote' : ''); });
    }
    var editing = target && target !== 'new';
    var existing = editing ? Store.settings.playlists.filter(function (x) { return x.id === target; })[0] : null;
    // A new playlist starts on Full link: paste what the provider sent and TiviBro fills in the rest (#11).
    var p = existing ? JSON.parse(JSON.stringify(existing)) : { id: '', name: '', type: 'link', link: '', server: '', user: '', pass: '', m3u: '', guide: '' };
    var canCancel = !!target && Store.settings.playlists.length > 0;
    setupEl.classList.remove('hidden');
    var fields = [], f = 0, msg, firstDraw = true;
    // Language on the setup screen: Automatic (the TV's), then each one, round.
    function nextLang(d) {
      var l = ['auto'].concat(I18n.langs().map(function (x) { return x.code; })), i = l.indexOf(I18n.setting());
      I18n.use(l[(i + (d || 1) + l.length) % l.length], render);
    }

    /* A value picked with ◀ ▶ (the language, the type, the connection): arrows on both sides say so, and
       can be clicked. */
    function pick(text, step) {
      var v = U.el('div', 'val pick'), a = U.el('span', 'arr', '◀'), b = U.el('span', 'arr', '▶');
      a.addEventListener('click', function (e) { e.stopPropagation(); step(-1); });
      b.addEventListener('click', function (e) { e.stopPropagation(); step(1); });
      v.appendChild(a); v.appendChild(U.el('span', 'pv', text)); v.appendChild(b);
      return v;
    }
    /* Draws the playlist form (first start, Add a playlist, or Edit): the type, its fields, the language row on a
       brand-new TV, and the buttons to test and save it. */
    function render() {
      setupEl.classList.remove('loadscreen');
      setupEl.innerHTML = '';
      setupEl.classList.toggle('withjoin', !target);
      if (!target) { var wb = U.el('img', 'setupbrand'); wb.src = 'img/wordmark.png'; wb.alt = 'TiviBro'; setupEl.appendChild(wb); joinPanel(); }
      setupEl.appendChild(U.el('h1', '', editing ? 'Edit playlist' : target === 'new' ? 'Add a playlist' : 'Add your playlist'));
      setupEl.appendChild(U.el('p', 'lead', 'Paste the full link your provider sent, or pick the type with ◀ ▶: Xtream Codes, an M3U playlist or a Stalker portal.  A Dispatcharr or other proxy address works with Xtream Codes or M3U.'));
      fields = [];
      /* A brand-new TV: the language first, in its own name and "Language" in English too, for when the
         TV's language was read wrong (Settings > Language later). */
      if (!target) {
        var ld = U.el('div', 'field lang');
        ld.appendChild(U.el('label', '', 'Language'));
        ld.appendChild(pick(I18n.setting() === 'auto' ? I18n.t('{x} (automatic)', { x: I18n.name(I18n.lang()) }) : I18n.name(I18n.lang()), nextLang));
        setupEl.appendChild(ld); fields.push({ el: ld, kind: 'lang' });
        if (firstDraw) f = 1;
      }
      firstDraw = false;
      /* One field of the playlist form: the type picker, or a text box with its label (server, username, password,
         link). */
      function row(label, key, type) {
        var d = U.el('div', 'field'), l = U.el('label', '', label);
        d.appendChild(l);
        if (key === 'type') {
          d.appendChild(pick(TYPES[p.type] || 'Xtream Codes', nextType));
          fields.push({ el: d, kind: 'type' });
        } else {
          var i = U.el('input');
          i.type = type || 'text'; i.value = p[key] || ''; i.spellcheck = false; i.autocomplete = 'off';
          i.addEventListener('input', function () { p[key] = i.value; if (key === 'link') showLink(); });
          // Keep the field being typed in above the on-screen keyboard (it covers the bottom ~45%).
          i.addEventListener('focus', function () { kbFocus(d); });
          i.addEventListener('blur', function () { setTimeout(kbBlur, 0); });
          d.appendChild(i);
          var fx = { el: d, kind: 'input', input: i };
          if (type === 'password') {
            // Show/hide so a pasted or typed password can be checked.  Left/Right or click toggles.
            var eye = U.el('span', 'eye', 'Show');
            fx.toggle = function () { var shown = i.type === 'text'; i.type = shown ? 'password' : 'text'; eye.textContent = I18n.t(shown ? 'Show' : 'Hide'); };
            eye.addEventListener('mousedown', function (e) { e.preventDefault(); fx.toggle(); });
            d.appendChild(eye);
          }
          fields.push(fx);
        }
        setupEl.appendChild(d);
      }
      row('Type', 'type');
      row('Name (optional)', 'name');
      if (p.type === 'link') {
        row('Full link', 'link', 'url');
        setupEl.appendChild(U.el('div', 'net', 'Paste the whole link your provider sent, the long one with username and password in it (it often has get.php).  TiviBro fills in the server, username and password for you.'));
        linkNote = U.el('div', 'net linknote'); setupEl.appendChild(linkNote); showLink();
      }
      else if (p.type === 'xtream') { row('Server', 'server', 'url'); row('Username', 'user'); row('Password', 'pass', 'password'); }
      else if (p.type === 'tvh') {
        // A Tvheadend server on the home network (discussion #509): its address, and a user allowed to stream.
        row(I18n.t('Server address'), 'server', 'url'); row('Username', 'user'); row('Password', 'pass', 'password');
        setupEl.appendChild(U.el('div', 'net', I18n.t('The Tvheadend server\'s address, like 192.168.1.20 (port 9981 is added when you leave it out), and a user it lets stream.  Channels, tags as groups, logos and the guide come from the server.')));
      }
      else if (p.type === 'stalker') {
        // A Stalker (Ministra) portal: the address a MAG box is given and the MAC the provider registered.
        row('Portal address', 'portal', 'url'); row('MAC address', 'mac');
        setupEl.appendChild(U.el('div', 'net', 'The portal address your provider gave for a MAG box (it often ends in /c/), and the MAC address they registered, like 00:1A:79:12:34:56.'));
        // The labels through I18n.t so the text finder (scripts/i18n-check.js) sees them; I18n.page leaves them as they are.
        row(I18n.t('Serial number (optional)'), 'sn');
        // What else the provider may have set the portal up with (discussion #248): the box, and its device ids.
        var md = U.el('div', 'field'); md.appendChild(U.el('label', '', 'Box model'));
        md.appendChild(pick(p.model || I18n.t('Automatic'), nextModel));
        setupEl.appendChild(md); fields.push({ el: md, kind: 'model' });
        row(I18n.t('Device ID 1 (optional)'), 'id1'); row(I18n.t('Device ID 2 (optional)'), 'id2');
      }
      else row('Playlist URL', 'm3u', 'url');
      if (!editing) row('Guide URL (optional)', 'guide', 'url');
      // Network: reachable here so a helper problem can never lock you out of the app.
      // "Network helper": the part of TiviBro that runs in the background on the TV and talks to the
      // provider for the app.  Most people never need to touch it, so it is explained here in plain words.
      var direct = Store.settings.network === 'direct';
      var nd = U.el('div', 'field'); nd.appendChild(U.el('label', '', 'Connection'));
      nd.appendChild(pick(direct ? 'Direct (without the network helper)' : 'Automatic (recommended)', function () { toggleNet(); }));
      setupEl.appendChild(nd); fields.push({ el: nd, kind: 'net' });
      setupEl.appendChild(U.el('div', 'net' + (Net.port || direct ? '' : ' err'),
        direct ? 'Direct asks your provider straight from the app.  Most providers block that on webOS; switch back to Automatic if Connect fails.'
          : Net.port ? 'Automatic uses the network helper, a part of TiviBro that runs in the background on the TV and fetches your channels, guide and streams for the app.  Leave it on.'
          : 'The network helper (the part of TiviBro that talks to your provider) is not running: ' + (Net.lastError || 'no reason given') + '.  Restart TiviBro; if it keeps happening, press View log.'));
      /* DNS for finding the provider (discussion #60): here too, for a provider the TV's own DNS can't find
         before there is any playlist (Settings > Playlists and accounts > DNS later).  Needs the network helper. */
      if (!direct) {
        var dn = U.el('div', 'field'), dm = Store.settings.dns || 'tv', dk = Settings.dns.ids.indexOf(dm);
        dn.appendChild(U.el('label', '', dm === 'custom' ? 'DNS server' : 'DNS'));
        dn.appendChild(pick(dm === 'custom' ? (Store.settings.dnsServer || 'Not set') : Settings.dns.names[dk < 0 ? 0 : dk], nextDns));
        setupEl.appendChild(dn); fields.push({ el: dn, kind: 'dns' });
      }
      var go = U.el('div', 'btn', 'Connect');
      setupEl.appendChild(go);
      fields.push({ el: go, kind: 'go' });
      var test = U.el('div', 'btn', 'Test connection'); setupEl.appendChild(test); fields.push({ el: test, kind: 'test' });
      var lg = U.el('div', 'btn', 'View log'); setupEl.appendChild(lg); fields.push({ el: lg, kind: 'log' });
      var rp = U.el('div', 'btn', 'Report a problem'); setupEl.appendChild(rp); fields.push({ el: rp, kind: 'report' });
      if (!editing) { var rm = U.el('div', 'btn', 'Set up or restore from a phone or computer'); setupEl.appendChild(rm); fields.push({ el: rm, kind: 'remote' }); }
      if (canCancel) { var cancel = U.el('div', 'btn', 'Cancel'); setupEl.appendChild(cancel); fields.push({ el: cancel, kind: 'cancel' }); }
      msg = U.el('div', 'msg'); setupEl.appendChild(msg);
      I18n.page(setupEl);
      var lv = setupEl.querySelector('.field.lang label');
      if (lv && lv.textContent !== 'Language') lv.textContent += '  ·  Language';
      // Magic Remote: click a field or button to use it.
      fields.forEach(function (x, i) {
        x.el.addEventListener('click', function (e) { if (e.target.classList.contains('eye')) return; f = i; paint(); if (x.kind !== 'input' || e.target !== x.input) UI.press('ok'); });
      });
      paint();
    }
    function paint() {
      fields.forEach(function (x, i) { x.el.classList.toggle('focus', i === f); });
      // The buttons sit below the fold on a 1080 screen: keep the focused row in view.
      var el = fields[f] && fields[f].el;
      if (el && !setupEl.classList.contains('kb')) {
        var bottom = el.offsetTop + el.offsetHeight + 60, view = setupEl.clientHeight;
        setupEl.scrollTop = bottom > view ? bottom - view : 0;
      }
    }
    /* A brand-new TV: a QR code beside the form, so the playlist can be typed on a phone (or a backup
       restored) instead of with the remote.  The web editor starts only here, on a TV with no playlist. */
    function joinPanel() {
      var card = U.el('div', 'join'), qr = U.el('div', 'join-qr'), txt = U.el('div', 'join-txt');
      card.appendChild(U.el('div', 'join-h', I18n.t('Easier on your phone')));
      card.appendChild(U.el('div', 'join-p', I18n.t('Scan with your phone\'s camera to type your login there, or restore a backup.')));
      card.appendChild(qr); card.appendChild(txt);
      setupEl.appendChild(card);
      function show(s) { if (setupEl.contains(card)) { WebEdit.drawJoin(qr, txt, '', s, 'Or open the address on a computer.', 'A phone or computer is connected.  Finish there; this screen moves on by itself.'); I18n.page(card); } }
      txt.appendChild(U.el('div', 'remote-s', I18n.t('Starting…')));
      WebEdit.onStatus = show;
      editorFor(card, show, function (e) { txt.innerHTML = ''; txt.appendChild(U.el('div', 'remote-s', I18n.t('The phone option is not available: {x}', { x: e.message }))); });
    }
    /* The web editor for a QR code screen, started again by itself when the network helper comes (back)
       while that screen is still up: on a TV that was just switched on the helper can answer late. */
    function editorFor(el, show, fail) {
      var go = function () { (WebEdit.on ? Promise.resolve(WebEdit.status) : WebEdit.start()).then(show, fail); };
      go();
      if (!editorFor.hooked) { editorFor.hooked = true; Net.onRestart(function () { if (editorFor.again) editorFor.again(); }); }
      editorFor.again = function () { if (setupEl.contains(el)) { Log.info('app', 'The network helper is up: showing the QR code again'); go(); } };
    }
    function kbFocus(row) {
      setupEl.classList.add('kb');
      // Scroll so the row sits near the top, well clear of the keyboard.
      setupEl.scrollTop = Math.max(0, row.offsetTop - 140);
    }
    function kbBlur() {
      var a = document.activeElement;
      if (a && a.tagName === 'INPUT' && setupEl.contains(a)) return;
      setupEl.classList.remove('kb'); setupEl.scrollTop = 0;
    }
    // Cancel or Back on a playlist's form: Settings, or (before anything opened, issue #300) the playlist again.
    function leave() { setupEl.classList.add('hidden'); if (ready) Views.switchTab('settings'); else open(Store.playlist); }

    // Fresh TV: start the web editor so a computer can restore a backup (logins included) or add a playlist.
    function remote(fromWelcome) {
      setupEl.innerHTML = '';
      setupEl.classList.remove('withjoin');
      setupEl.appendChild(U.el('h1', '', I18n.t('Set up from a phone or computer')));
      setupEl.appendChild(U.el('p', 'lead', I18n.t('Scan the code with your phone\'s camera, or open the address on a computer on the same network and type the password.  Add your playlist there with a real keyboard, or restore a backup file.')));
      var box = U.el('div', 'remote-box withqr'), qrEl = U.el('div', 'join-qr'), info = U.el('div', ''); box.appendChild(qrEl); box.appendChild(info); setupEl.appendChild(box);
      var back = U.el('div', 'btn focus', I18n.t('Back')); setupEl.appendChild(back);
      back.addEventListener('click', function () { UI.press('back'); });
      function show(s) { WebEdit.drawJoin(qrEl, info, '', s, 'Waiting for a phone or computer…', 'Connected.  Finish there; this screen moves on by itself.'); }
      info.appendChild(U.el('div', 'remote-s', I18n.t('Starting the editor…')));
      WebEdit.onStatus = function (s) { if (setupEl.contains(box)) show(s); };
      editorFor(box, show, function (e) { info.innerHTML = ''; info.appendChild(U.el('div', 'msg err', e.message)); });
      UI.setHandler(function (a) {
        if (a === 'back' || a === 'ok') { WebEdit.onStatus = null; if (fromWelcome) welcomed = false; setup(target); }
        return true;
      });
    }

    /* Full link: what TiviBro found in it, as you type or paste. */
    var TYPES = { link: 'Full link (paste from your provider)', xtream: 'Xtream Codes', m3u: 'M3U playlist', stalker: 'Stalker portal (MAC address)', tvh: 'Tvheadend server' };
    var linkNote = null;
    function host(u) { var m = /^https?:\/\/([^\/?#]+)/i.exec(u || ''); return m ? m[1] : u; }
    function showLink() {
      if (!linkNote) return;
      var r = Links.parse(p.link);
      linkNote.className = 'net linknote' + (r && !r.bare ? ' ok' : '');
      linkNote.textContent = !r ? '' : r.type === 'xtream' ? I18n.t('Found an Xtream Codes login for {x} (username {y}).  Connect fills it in and logs in.', { x: host(r.server), y: r.user })
        : r.bare ? I18n.t('That is a server address without a login.  Paste the whole link, or choose Xtream Codes as the type and type the username and password.')
        : I18n.t('No login in this link, so it will be added as an M3U playlist.');
    }
    // Turns a Full link into an Xtream login or an M3U address, shown in its own section.  False when
    // there is nothing usable, with the reason on screen.
    function useLink() {
      if (p.type !== 'link') return true;
      var r = Links.parse(p.link);
      if (!r || r.bare) { msg.className = 'msg err'; msg.textContent = r ? I18n.t('That is a server address without a login.  Paste the whole link from your provider.') : I18n.t('Paste the full link from your provider.'); return false; }
      if (r.type === 'xtream') { p.type = 'xtream'; p.server = r.server; p.user = r.user; p.pass = r.pass; }
      else { p.type = 'm3u'; p.m3u = r.m3u; }
      delete p.link;
      Log.info('app', 'Full link read as ' + (r.type === 'xtream' ? 'an Xtream Codes login (' + r.from + ')' : 'an M3U playlist'));
      render();
      return true;
    }
    // ◀ ▶ on Box model: Automatic, then each MAG box (Settings.BOX_MODELS), round.
    function nextModel(d) { var l = Settings.BOX_MODELS, i = l.indexOf(p.model || ''); p.model = l[(Math.max(i, 0) + (d || 1) + l.length) % l.length]; if (!p.model) delete p.model; render(); }
    function nextType(d) { var order = editing ? ['xtream', 'm3u', 'stalker', 'tvh'] : ['link', 'xtream', 'm3u', 'stalker', 'tvh']; p.type = order[(order.indexOf(p.type) + (d || 1) + order.length) % order.length]; render(); }
    function current() {
      var t = Object.assign({}, p);
      ['server', 'user', 'pass', 'm3u', 'portal', 'mac', 'sn', 'id1', 'id2'].forEach(function (k) { if (t[k]) t[k] = String(t[k]).trim(); });
      if (t.guide && t.guide.trim()) t.epgSources = [{ url: t.guide.trim(), offset: 0 }];
      return Store.normalize(t);
    }
    function toggleNet() {
      Store.settings.network = Store.settings.network === 'direct' ? 'auto' : 'direct';
      Store.saveSettings();
      Log.info('app', 'Network set to ' + Store.settings.network + ' from the setup screen');
      if (Store.settings.network === 'auto') Net.start(6000).then(render); else render();
    }
    // ◀ ▶ on DNS: the next choice, saved and told to the helper straight away.  Typing your own asks for it.
    function nextDns(d) {
      var s = Store.settings, ids = Settings.dns.ids, i = ids.indexOf(s.dns || 'tv');
      s.dns = ids[(Math.max(i, 0) + (d || 1) + ids.length) % ids.length];
      Store.saveSettings(); Net.setDns(); render();
      if (s.dns === 'custom' && !s.dnsServer) Settings.dns.ask(render);
    }
    /* Tries the playlist form's details (Connect): logs in, reads the channel list, and saves and opens the playlist
       when it works, or says what went wrong. */
    function connect() {
      if (!useLink()) return;
      msg.className = 'msg'; msg.textContent = I18n.t('Connecting…');
      var test = Object.assign({}, p);
      if (!test.name) test.name = test.type === 'xtream' ? (test.user || 'Xtream') : test.type === 'stalker' ? 'Stalker portal' : test.type === 'tvh' ? 'Tvheadend' : 'M3U playlist';
      if (test.guide && test.guide.trim()) test.epgSources = [{ url: test.guide.trim(), offset: 0 }];
      delete test.guide;
      ['server', 'user', 'pass', 'm3u', 'portal', 'mac', 'sn', 'id1', 'id2'].forEach(function (k) { if (test[k]) test[k] = String(test[k]).trim(); });
      if (test.type === 'stalker' && !(/^https?:\/\//i.test(test.portal || '') && Source.stalkerMac(test.mac))) { msg.className = 'msg err'; msg.textContent = I18n.t('Enter the portal address (starting with http) and the MAC address, like 00:1A:79:12:34:56.'); return; }
      if (test.type === 'stalker') test.mac = Source.stalkerMac(test.mac);
      if (test.type === 'xtream' && !(test.server && ((test.user && test.pass) || Source.credsFromLink(test.server)))) { msg.className = 'msg err'; msg.textContent = I18n.t('Enter the server, username and password.'); return; }
      if (test.type === 'tvh' && !test.server) { msg.className = 'msg err'; msg.textContent = I18n.t('Enter the Tvheadend server\'s address, like 192.168.1.20.'); return; }
      // Tvheadend's guide is its own (/xmltv/channels through the helper), read as a provider's full guide.
      if (test.type === 'tvh') test.providerEpg = 'xmltv';
      if (test.type === 'm3u' && !test.m3u) { msg.className = 'msg err'; msg.textContent = I18n.t('Enter the playlist address.'); return; }
      if (!test.id) test.id = 'p' + Date.now().toString(36);
      Source.load(test).then(function (data) {
        adopt(test, data);
        Store.upsertPlaylist(test);
        return Store.bigSet(cacheKey(test), data).then(function () { return data; });
      }).then(function (data) {
        setupEl.classList.add('hidden');
        // Another playlist next to the one already in use: it is added beside it, and the first
        // playlist (with your Favorites and groups) stays first.
        // A changed connection of another playlist that is on: it opens again beside the first one.
        if (ready && Store.playlist.id && Store.playlist.id !== test.id && !test.off) {
          Settings.reset();
          Views.switchTab('settings');
          if (editing) dropOther(test.id);
          else U.toast('"' + (test.name || 'Playlist') + '" added.  Its channels are under its own name in the group list.', 6000);
          // A new playlist: its own set-up tour, for its channels (as for the first one).
          if (addOther(test, data) && !editing) setTimeout(function () { if (!Tour.isOpen) Tour.open({ first: true, from: 'settings', pl: test.id }); }, 400);
          return;
        }
        if (Store.settings.active !== test.id) Store.usePlaylist(test.id);
        Settings.reset();
        start(data, false);
        // A new playlist: the set-up tour (countries, names, East or West, city, logos, look).
        if (!editing) Tour.open({ first: true });
      }).catch(function (e) {
        msg.className = 'msg err';
        msg.textContent = I18n.t('{x}   Press Test connection for details.', { x: I18n.t(e.message || String(e)) });
      });
    }

    UI.setHandler(function (a) {
      var cur = fields[f];
      if (a === 'up') { if (f > 0) { f--; paint(); } }
      else if (a === 'down' || a === 'submit') {
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        if (f < fields.length - 1) { f++; paint(); if (a === 'submit' && fields[f].input) fields[f].input.focus(); }
      }
      else if (a === 'left' || a === 'right') {
        if (cur.kind === 'net') toggleNet();
        else if (cur.kind === 'dns') nextDns(a === 'left' ? -1 : 1);
        else if (cur.kind === 'lang') nextLang(a === 'left' ? -1 : 1);
        else if (cur.toggle && document.activeElement !== cur.input) cur.toggle();
        else if (cur.kind === 'type') nextType(a === 'left' ? -1 : 1);
        else if (cur.kind === 'model') nextModel(a === 'left' ? -1 : 1);
        else if ((cur.kind === 'go' || cur.kind === 'test' || cur.kind === 'log' || cur.kind === 'report') && a === 'right' && fields[f + 1]) { f++; paint(); }
        else if ((cur.kind === 'test' || cur.kind === 'log' || cur.kind === 'report' || cur.kind === 'cancel') && a === 'left') { f--; paint(); }
      }
      else if (a === 'ok') {
        if (cur.kind === 'input') cur.input.focus();
        else if (cur.kind === 'type') nextType();
        else if (cur.kind === 'model') nextModel(1);
        else if (cur.kind === 'lang') nextLang(1);
        else if (cur.kind === 'go') connect();
        else if (cur.kind === 'net') toggleNet();
        else if (cur.kind === 'dns') { if (Store.settings.dns === 'custom') Settings.dns.ask(render); else nextDns(1); }
        else if (cur.kind === 'test') { if (useLink()) Diag.run(current()); }
        else if (cur.kind === 'log') Diag.showLog(true);
        else if (cur.kind === 'report') Diag.openReport(true);
        else if (cur.kind === 'remote') remote();
        else if (cur.kind === 'cancel') leave();
      }
      else if (a === 'back' && canCancel) leave();
      else if (a === 'back' && !target && typeof Welcome !== 'undefined') { welcomed = false; setup(); }   // back to the first screen
      else if (a === 'back' && !target) Views.exitApp(true);      // first screen: Back twice closes TiviBro
      return true;
    });
    if (then === 'remote') remote(true); else render();
  }

  // The launch picture the page starts with (index.html #bootCover) goes once TiviBro draws a screen of its own.
  function uncover() { var bc = document.getElementById('bootCover'); if (bc && bc.parentNode) bc.parentNode.removeChild(bc); }
  function loading(text) {
    uncover();
    setupEl.classList.remove('hidden');
    setupEl.classList.add('loadscreen');      // centred on the whole screen, not the set-up screen's column (discussion #36)
    setupEl.innerHTML = '';
    var lb = U.el('img', 'loadlogo'); lb.src = 'img/splash-logo.png'; lb.alt = 'TiviBro'; setupEl.appendChild(lb);
    // The lines under the logo stack in one box (discussion #36: "Loading…" and "Press Back to stop." were each placed
    // at the same spot, and on a first start they were drawn over each other).
    loadLines = U.el('div', 'loadlines'); setupEl.appendChild(loadLines);
    loadLines.appendChild(U.el('p', 'lead', text));
  }
  var loadLines = null;
  // One more line under the loading screen's, below the others.
  function loadLine(text) { (loadLines && setupEl.contains(loadLines) ? loadLines : setupEl).appendChild(U.el('p', 'lead', text)); }

  /* ---------- start ---------- */
  var tourNext = false;     // the first playlist came from a phone or computer: show the set-up tour once it loads
  /* An M3U list's movies and shows (kept by the network helper when it read the list, service/vod.js):
     Movies and Shows appear when the last load found any, and go when it found none. */
  function noteVod(p, data) {
    if (p.type !== 'm3u' || !data || !data.vod) return false;
    var v = data.vod, was = p.vod || {}, now = { movies: v.movies > 0, series: v.series > 0, m3u: 1, at: data.at || Date.now() };
    if (!!was.m3u && was.movies === now.movies && was.series === now.series) return false;
    p.vod = now; Store.upsertPlaylist(p);
    Log.info('app', 'This M3U list has ' + v.movies + ' movies and ' + v.series + ' shows: they are in Movies and Shows');
    return true;
  }
  /* ---------- the first screen before the helper ----------
     An Android box starts the network helper (Node, in a process of its own) with the app, which takes it 1 to 6
     seconds, and the channel list kept from the last load used to wait for it.  The app can read that list itself
     (platform.js keptList), so it is on screen meanwhile.  What needs the helper waits: held has what start() put off
     (helped), the buttons wait in ui.js (hold), a channel about to play in whenPlayable.  Once the helper answers,
     release() does it all in the order it would have been.  Not after a session that ended badly: whether it did, and
     what then is safe to open, is only known with the helper (Log.settle, crashGuard). */
  var held = null, heldPlay = null;
  function helped(fn) { if (held) held.push(fn); else fn(); }
  /* A channel started before the helper is there: kept (the newest) and true; false at any other time.  preview: only
     rested on in the list, so the last channel still comes first. */
  function whenPlayable(fn, preview) { if (!held) return false; heldPlay = { go: fn, preview: !!preview }; return true; }
  // A promise: true when the kept list is on screen, false when it opens the usual way, once the helper answers.
  function openEarly() {
    var p = Store.playlist, net = Store.settings.network || 'auto';
    if (!p || !Store.settings.playlists.length || typeof Platform === 'undefined' || !Platform.keptList) return Promise.resolve(false);
    if (Log.lastEnd === 'open' || (net !== 'auto' && net !== 'relay')) return Promise.resolve(false);
    return Platform.keptList(cacheKey(p)).then(function (cached) {
      if (!kept(p, cached) || (!Net.starting && !Net.port)) return false;
      if (Net.starting) held = [];
      playSafe(null);                       // memory-safe from an earlier close: before anything is put in memory
      openKept(p, cached);
      if (held) { UI.hold(true); UI.loading('helper', true); }
      return true;
    }).catch(function (e) { Log.error('app', 'Could not show the kept channel list early: ' + (e && e.message || e)); held = heldPlay = null; UI.hold(false, true); UI.loading('helper', false); return false; });
  }
  // The helper answered (port), or didn't come: then the playlist opens as it would have without the early screen.
  function release(port) {
    if (!held) return;
    var l = held, play = heldPlay, pressed = UI.held > 0;
    held = heldPlay = null;
    UI.loading('helper', false);
    if (!port) {
      UI.hold(false, true); clearTimeout(dueT);
      whoWaits = null;
      if (typeof Profiles !== 'undefined' && Profiles.startOver) Profiles.startOver();
      again = true;
      open(Store.playlist);
      return;
    }
    skipLast = pressed || !!(play && !play.preview);           // something was picked meanwhile: that, not the last channel
    l.forEach(function (f) { f(); });
    skipLast = false;
    if (play && !(play.preview && Views.playing)) play.go();
    UI.hold(false);
  }
  // again: the start is made over without the helper, so a failure is handled as at a start (open), whatever is on screen.
  var skipLast = false, again = false, dueT = 0;

  var keptFiles = false;
  /* Starts TiviBro with a loaded channel list: the guide, reminders, recording rules, the phone, the box's extras,
     and the screen to open on.  fromCache: the list came from the copy kept on the TV. */
  function start(data, fromCache) {
    Startup.mark('list'); again = false;
    uncover();
    noteVod(Store.playlist, data);
    if (typeof RecRules !== 'undefined') RecRules.start();      // recording rules: swept once the lists are in, then every half hour
    if (typeof BoxApp !== 'undefined') BoxApp.start();          // an Android box: picture in picture, another player, home screen rows
    if (typeof HomeFeed !== 'undefined') HomeFeed.start();      // a TV: what launchers on it can read (homefeed.js)
    if (typeof Phone !== 'undefined' && Phone.setupMode) helped(function () { Phone.setupMode(false); });      // set up: phones stop offering to

    Source.setTz(data.tz); Events.setProviderTz(data.tz);
    Library.set(data);
    /* A TV short of memory with a big list (1 GB TVs with 28,000 to 57,000 channels closed TiviBro 10 to 30 seconds
       after it started, issues #140, #141 and #146): the channel list and the last channel first, and the logo
       library and the guide one after the other later, so they never all build at once. */
    var lean = leanStart();
    if (lean) Log.info('app', (earlyClose ? 'Closed soon after starting last time' : 'Big list on a TV short of memory') + ': the guide in ' + lean.guide / 1000 + 's, the logo library in ' + lean.logos / 1000 + 's');
    leanLogosAt = lean ? Date.now() + lean.logos : 0;
    if (lean) setTimeout(function () { leanLogosAt = 0; Logos.load(Library.data); }, lean.logos); else helped(function () { Logos.load(data); });
    Vod.reset();
    if (!ready) { Views.init(); Watch.start(); if (typeof Burnin !== 'undefined') Burnin.start(); if (typeof Saver !== 'undefined') Saver.start(); if (typeof Memwatch !== 'undefined') Memwatch.start(); Remind.start(); ready = true; if (typeof Media !== 'undefined' && Media.autoSoon) Media.autoSoon(45000); if (typeof Media !== 'undefined' && Media.newMediaSoon) Media.newMediaSoon(60000); if (typeof Movies !== 'undefined') Movies.start(); if (typeof Trakt !== 'undefined') MediaStore.load().then(function () { Trakt.start(); }).catch(function () {}); }   // movies still without details or posters
    window.__tbBooted = true;              // compat.js shows an error screen if errors stop the start
    Views.stopAll();
    Views.reload(false);
    // A hand-over after Settings (stayOn): the screen you went to, not the start screen (discussion #36).
    var to = stayOn || Views.home(); stayOn = '';
    Views.switchTab(to);
    if (to === 'live') Views.setZone('channels');
    setupEl.classList.add('hidden');
    Startup.screen();
    helped(checkVod);
    setTimeout(function () { bigList(Store.playlist); }, 8000);
    // The other playlists that are on, from their kept copies; then the guide, for all of them.  The
    // guide loads after first paint so it never delays the channel list.
    // On a TV short of memory the last channel also waits for them: putting a big second playlist in the lists
    // while a channel starts holds both at once, and a 1 GB TV closed TiviBro just then (issue #81).
    askWho();
    helped(function () { startRest(lean, fromCache); });
  }
  // The rest of a start, which needs the helper: the last channel, the other playlists, the guide and what was asked for.
  function startRest(lean, fromCache) {
    var last = skipLast ? function () {} : function () { resumeLast(lean); };
    var gen = ++startGen, k = Store.edits.last, later = !!(Store.others().length && (k && !Library.find(k) || memSafe()));
    openOthers(gen).then(function () {
      if (gen !== startGen) return;
      if (later) last();                 // the last channel was one of another playlist's
      setTimeout(function () { Epg.init(Library); }, lean ? lean.guide : fromCache ? 1500 : 300);
      // A reminder can be for a channel of another playlist: once they are all in.
      if (pendingRem) { var pr = pendingRem; pendingRem = null; setTimeout(function () { openReminder(pr); }, 600); }
      Launch.ready();
      if (typeof SportsLive !== 'undefined') SportsLive.start();
    });
    if (!later) last();
    if (tourNext) { tourNext = false; setTimeout(function () { if (!Tour.isOpen) Tour.open({ first: true }); }, 400); }
  }

  /* Movies and Shows only appear when the provider actually offers them.  Small requests in the
     background; the menu updates when they answer.  Not offered = hidden.  Some panels list
     categories with nothing in them (a real provider had 41 show categories and no shows), so a
     kind with categories also needs at least one title: up to three categories are asked on
     their own (small answers), and only if all are empty is the whole list asked for, which is
     then small too. */
  // p: another playlist that is on (several playlists on); the first playlist when not given.
  function checkVod(p) {
    p = p || Store.playlist;
    if (p.type !== 'xtream' && p.type !== 'stalker') return;
    if (p.type === 'stalker' && !(Net.active && Net.port)) return;       // a portal's titles come through the helper
    var list = function (action, extra) {
      // Not a list (an error page, a busy panel's {"user_info":...}): could not tell, not "none" (issue #117).
      return U.getJSON(Source.api(p, action, extra || ''), extra ? 20000 : 90000).then(function (j) { return Array.isArray(j) ? j : null; }, function () { return null; });
    };
    function offered(cats, listAction) {
      if (cats === null) return Promise.resolve(null);
      if (!cats.length) return Promise.resolve(0);
      /* A portal: how many it has, from its first page.  Reading the whole list here (233,000 shows on one, issue
         #118) kept the portal and the helper busy for hours. */
      if (p.type === 'stalker') return U.getJSON(Source.api(p, 'count', '&kind=' + (listAction === 'get_series' ? 'series' : 'movie')), 30000).then(function (j) { return j && typeof j.total === 'number' ? j.total : null; }, function () { return null; });
      var picks = [cats[0], cats[Math.floor(cats.length / 2)], cats[cats.length - 1]].filter(function (c, i, a) { return c && a.indexOf(c) === i; });
      var i = 0;
      function next() {
        if (i >= picks.length) return list(listAction).then(function (all) { return all === null ? null : all.length; });
        var c = picks[i++];
        return list(listAction, '&category_id=' + encodeURIComponent(c.category_id)).then(function (items) { return items && items.length ? items.length : next(); });
      }
      return next();
    }
    Promise.all([list('get_vod_categories'), list('get_series_categories')]).then(function (c) {
      if (c[0] === null && c[1] === null) return;               // could not tell: keep what we knew
      return Promise.all([offered(c[0], 'get_vod_streams'), offered(c[1], 'get_series')]).then(function (r) {
        var old = p.vod || {};
        /* Its titles couldn't be counted in time (a big Stalker portal reads a page of a dozen titles at a time, issue
           #118: 34,000 movies took longer than the 90 s wait), but it has categories: shown, unless a check before
           found none.  An empty kind still goes once two checks in a row really find none. */
        var guess = function (cats, was) { return was != null ? !!was : !!(cats && cats.length); };
        var v = { movies: r[0] === null ? guess(c[0], old.movies) : !!r[0], series: r[1] === null ? guess(c[1], old.series) : !!r[1], at: Date.now() };
        /* A kind that was there goes only when two checks in a row find none: one odd answer from a busy
           panel no longer takes Movies or Shows out of the menu (issue #117). */
        var gone = { movies: old.movies && !v.movies, series: old.series && !v.series };
        if (gone.movies || gone.series) {
          var miss = (old.miss || 0) + 1;
          if (miss < 2) { p.vod = Object.assign({}, old, { miss: miss }); Store.upsertPlaylist(p); Log.warn('app', 'The provider answered with no ' + (gone.movies ? 'movies' : 'shows') + ' once: kept in the menu until it says so again'); return; }
        }
        v.miss = 0;
        var say = function (cats, n) { return cats === null ? 'could not tell' : !cats.length ? 'no' : n ? 'yes (' + cats.length + ' categories)' : n === 0 ? 'no (' + cats.length + ' categories, all empty)' : cats.length + ' categories, titles not counted in time'; };
        Log.info('app', 'Provider offers movies: ' + say(c[0], r[0]) + ', shows: ' + say(c[1], r[1]));
        if (old.movies === v.movies && old.series === v.series) return;
        p.vod = v; Store.upsertPlaylist(p);
        Views.buildTabs();
      });
    });
  }

  /* ---------- the other playlists (several playlists on) ----------
     The first playlist opens as it always has (open, start).  Then every other playlist that is on is
     added from the copy kept of its list (Store.bigGet 'playlist:<id>'), one at a time, and its edits
     are attached (Store.attach): Library.setOther puts its groups under its name.  A playlist with no
     kept copy, or one due for a reload, is loaded from the provider in the background, one at a
     time, through the same guard as Reload channels (refresh).  Together they may not pass
     multiMax() channels: one that would is left out, with a message, so a TV is never run out of memory.
     On a TV with 1 GB of memory, or one that closed TiviBro while playing this week (Player.memSafe),
     the limit is lower and background loads wait until nothing plays. */
  var startGen = 0, otherQ = [];
  /* Playlists whose last load failed: { at, msg } by id, for Settings > Playlists and accounts' Not responding
     (discussion #36).  Cleared by the next load that works. */
  var loadFail = {};
  function failed(p, e) { if (p && p.id && !(e && e.kind === 'stopped')) loadFail[p.id] = { at: Date.now(), msg: String(e && e.message || 'no answer').slice(0, 160) }; }
  function memSafe() { return !!(window.Player && Player.memSafe); }
  /* Startup on a TV short of memory (1 GB or less, or memory-safe after closes) with more than 8,000 channels: when the
     guide and the logo library load (ms after start), or null for everything at once as usual.  Every playlist that is
     on counts (the others by their size at their last load, p.chans): two lists of 4,200 closed a 1 GB TV 15 to 30 s
     after every start, the first alone being under the line (issues #169, #170). */
  function leanStart() {
    // Closed soon after starting last time, while playing: one thing at a time whatever the list's size, the channel last.
    if (earlyClose) return { guide: 15000, logos: 30000, play: 50000 };
    var gb = (navigator.deviceMemory || 0), n = Library.count ? Library.count() : 0;
    Store.others().forEach(function (p) { n += +p.chans || 0; });
    if (n <= 8000 || !(memSafe() || (gb && gb <= 1))) return null;
    return { guide: 20000, logos: 40000 };
  }
  /* How long after starting TiviBro closed last time, when it closed while playing within 3 minutes (ms; 0 otherwise).
     webOS 6 TVs closed it 30 to 60 s in, every start, while the last channel played and the guide, the logo library
     and a second playlist loaded (issues #194, #195). */
  var earlyClose = 0;
  /* The last channel at launch.  After such an early close it waits until the guide and the logo library are in
     (lean.play), so their loading and the video never use the TV's memory at once.  A channel picked meanwhile
     plays at once, and then this one doesn't start over it. */
  /* Who's watching at start, as soon as the channel list is up (discussion #184).  It waited for the last channel to
     resume, which on a TV with several playlists waits for the others to open (minutes on a big portal, or never when
     the start began again meanwhile), and the profile in use was open without its PIN until then.  whoWaits: what
     waits for the pick (the last channel). */
  var whoWaits = null;
  function askWho() {
    if (typeof Profiles === 'undefined') return;
    var w = [];
    if (Profiles.atStart(function () { var l = whoWaits || []; whoWaits = null; l.forEach(function (f) { f(); }); })) whoWaits = w;
  }
  function resumeLast(lean) {
    // Profiles (profiles.js): Who's watching first (askWho), then that profile's own last channel.
    if (whoWaits) { whoWaits.push(function () { resumeLast(lean); }); return; }
    if (!lean || !lean.play) return Views.resume();
    if (!Store.edits.last || !Store.settings.resumeLast) return;
    Log.info('app', 'TiviBro closed ' + Math.round(earlyClose / 1000) + ' s after starting last time, while playing: the last channel starts in ' + lean.play / 1000 + ' s, once the guide and logos are in');
    U.toast('Your last channel starts in a moment, once the guide is in.  TiviBro closed soon after starting last time.', 7000);
    setTimeout(function () { if (!Views.playing) Views.resume(); }, lean.play);
  }
  // A lean start's logo library still to come (its time, ms since the epoch): the other playlists wait for it.
  var leanLogosAt = 0;
  /* A TV short of memory with something playing: the channel list and the guide aren't read again by themselves
     (both hold the old and the new copy for a while, on top of the video; issues #61 and #64).  They are read
     once nothing plays; Reload channels and Reload guide still work at once. */
  function busyTV() { return memSafe() && !!Views.playing; }
  // webOS closes an app at about 500 MB whatever the TV has, so more memory does not raise it.
  function multiMax() { return memSafe() ? 120000 : 250000; }
  // What is in the lists now, for the log (and a problem report).
  function loadedLog() {
    var parts = Store.loaded().map(function (p) { var d = Library.partOf(p.id); return (p.name || 'Playlist') + ' ' + (d ? d.channels.length : 0); });
    var skipped = Store.others().filter(function (p) { return Library.otherIds().indexOf(p.id) < 0; }).map(function (p) { return p.name || 'Playlist'; });
    if (parts.length > 1 || skipped.length) Log.info('app', 'Playlists in the lists: ' + parts.join(', ') + ' (' + Library.count() + ' channels of at most ' + multiMax() + (memSafe() ? ', memory-safe' : '') + ')' +
      (skipped.length ? '; not in yet: ' + skipped.join(', ') : ''));
  }
  /* Loads the other playlists that are on, one after the other, leaving out ones too big for this TV.  gen: a newer
     start makes this one stop. */
  function openOthers(gen) {
    var list = Store.others(), chain = Promise.resolve(), fresh = false;
    list.forEach(function (p) {
      chain = chain.then(function () {
        if (gen !== startGen || p.off || p.id === Store.settings.active) return;
        // Its size from its last load (p.chans): one that can't fit is not even read into memory.
        if (+p.chans && !fits(p, +p.chans)) return;
        return Store.bigGet(cacheKey(p)).then(function (cached) {
          if (gen !== startGen) return;
          if (kept(p, cached)) {
            if (!useOther(p, cached)) return;
            Log.info('app', 'Added ' + cached.channels.length + ' channels of ' + (p.name || 'another playlist') + ' kept from its last load');
            if (plDue(p, cached.at, true)) otherQ.push(p.id);
          } else { otherQ.push(p.id); fresh = true; }       // never loaded on this TV: soon
        }).catch(function (e) { failed(p, e); Log.warn('app', 'Could not open ' + (p.name || 'another playlist') + ': ' + (e && e.message || e)); });
      });
    });
    return chain.then(function () {
      if (gen !== startGen) return;
      if (Library.multi) {
        // The logo library with them, unless a lean start's load is still to come (it reads every list then).
        if (!leanLogosAt) Logos.load(Library.data);
        Views.refreshLists(true); if (window.Settings && Settings.live) Settings.live();
        // Their movies and shows (Movies and Shows show every playlist's), checked like the first's.
        Library.otherIds().forEach(function (id) { var o = Store.byId(id); if (o) { if (noteVod(o, Library.partOf(id))) Views.buildTabs(); checkVod(o); } });
      }
      loadedLog();
      if (otherQ.length) setTimeout(nextOther, fresh ? 3000 : 15000);
    });
  }
  // Put another playlist's data in the lists, with its edits.  False when it would be too many channels.
  // Would a playlist of n channels fit beside the ones in the lists now?  Says so when it doesn't.
  function fits(p, n) {
    var now = Library.count() - ((Library.partOf(p.id) || { channels: [] }).channels.length);
    if (now + n <= multiMax()) return true;
    Log.warn('app', 'Left out ' + (p.name || 'a playlist') + ': with its ' + n + ' channels the playlists that are on would have ' + (now + n) + ', more than this TV holds (' + multiMax() + (memSafe() ? ', memory-safe' : '') + ')');
    U.toast('"' + (p.name || 'A playlist') + '" is not shown: together the playlists that are on have too many channels for this TV.  Turn one off in Settings > Playlists and accounts.', 9000);
    return false;
  }
  function useOther(p, data) {
    if (+p.chans !== data.channels.length) { p.chans = data.channels.length; Store.upsertPlaylist(p); }
    if (!fits(p, data.channels.length)) return false;
    Store.attach(p.id);
    if (typeof Vod !== 'undefined') Vod.reset();          // Movies and Shows load again with it
    Source.setTz(data.tz, p.id); Events.setProviderTz(data.tz, p.id);
    Library.setOther(p.id, data);
    return true;
  }
  // Take another playlist out of the lists (turned off), with its edits.
  function dropOther(id) {
    // What plays from it stops: its channel (or movie) is no longer in the lists.
    var pv = Views.vod && Views.vod.meta;
    if ((Views.playing && Views.playing.p === id) || (Views.mode === 'vod' && pv && pv.p === id)) { Views.stopAll(); Log.info('app', 'Stopped what was playing: its playlist was taken out'); }
    var had = Library.dropOther(id);
    Store.detach(id);
    if (had && typeof Vod !== 'undefined') Vod.reset();
    otherQ = otherQ.filter(function (x) { return x !== id; });
    return had;
  }
  // A playlist just added from the set-up screen, with its first load.
  function addOther(p, data) {
    if (!useOther(p, data)) return false;
    Logos.load(Library.data);
    Views.refreshLists(true);
    if (window.Settings && Settings.live) Settings.live();
    checkVod(p); noteVod(p, data);
    loadedLog();
    setTimeout(function () { Epg.init(Library); }, 300);
    return true;
  }
  // Background loads of the other playlists, one at a time, never while a reload runs.
  function nextOther() {
    if (!otherQ.length) return;
    if (reloading || Source.loading || (memSafe() && Views.playing) || (memSafe() && Views.mode === 'vod')) { setTimeout(nextOther, 20000); return; }
    var id = otherQ.shift();
    refresh(false, id).then(function () { loadedLog(); if (otherQ.length) setTimeout(nextOther, 5000); });
  }
  /* Settings changed which playlists are on: add the ones turned on, take out the ones turned off.
     The first playlist is not touched here (switchPlaylist does that). */
  function playlistsChanged() {
    if (!ready) return Promise.resolve();
    var on = {}, changed = false;
    Store.others().forEach(function (p) { on[p.id] = 1; });
    Library.otherIds().forEach(function (id) { if (!on[id]) { dropOther(id); changed = true; Log.info('app', 'Took a playlist out of the lists (turned off)'); } });
    var have = {}; Library.otherIds().forEach(function (id) { have[id] = 1; });
    var gen = startGen, chain = Promise.resolve();
    Store.others().forEach(function (p) {
      if (have[p.id]) return;
      chain = chain.then(function () {
        return Store.bigGet(cacheKey(p)).then(function (cached) {
          if (gen !== startGen) return;
          if (kept(p, cached)) { if (useOther(p, cached)) changed = true; }
          else if (otherQ.indexOf(p.id) < 0) { otherQ.push(p.id); U.toast(I18n.t('Loading the channels of {x}', { x: p.name || I18n.t('the playlist') }), 4000); }
        });
      });
    });
    return chain.then(function () {
      if (otherQ.length) setTimeout(nextOther, 300);
      if (!changed) return;
      Logos.load(Library.data);
      Views.refreshLists(true);
      if (window.Settings && Settings.live) Settings.live();
      Epg.init(Library);
    });
  }

  /* Reload the channel list.  One at a time: a second ask (Reload channels while the scheduled reload
     runs) waits for that one, with nothing loaded twice (issue #25).
     id: another playlist that is on (several playlists on); the first playlist when not given. */
  var reloading = null;
  /* Reloads the channel list now (manual) or on schedule, keeping the screens where they were.  id: another
     playlist's. */
  function refresh(manual, id) {
    if (id && id !== Store.settings.active) return refreshOther(manual, id);
    if (reloading) { if (manual) U.toast('Already reloading the channels'); return reloading; }
    var p = Store.playlist;
    if (manual) U.toast('Reloading channels');
    Log.info('app', (manual ? 'Reloading' : 'Scheduled reload of') + ' the channel list (' + Library.count() + ' channels now)');
    busyStart(p, 'reloading'); UI.loading('channels', true);
    reloading = Source.load(p).then(function (data) {
      if (data.fixed) Store.upsertPlaylist(adopt(p, data));
      carryAdded(Library.main || Library.data, data);
      Store.bigSet(cacheKey(p), data);
      Source.setTz(data.tz); Events.setProviderTz(data.tz);
      Library.set(data);
      Logos.load(data);
      if (data.vod) { Vod.reset(true); if (noteVod(p, data)) Views.buildTabs(); }   // the movie and show lists too (issue #110)
      /* An Xtream Codes account or a Stalker portal reads its movies and shows on its own, so they came again only with
         Reload movies and shows: reloading the channels (at every start, on the schedule or by hand) left them as they
         were (issue #295).  Fetched again too now, the next time Movies or Shows opens. */
      else if ((p.type === 'xtream' || p.type === 'stalker') && typeof Vod !== 'undefined') Vod.reset(true);
      Views.refreshLists(true);
      Settings.live();
      if (manual) U.toast(Library.count() + ' channels loaded');
      delete loadFail[p.id];
      bigList(p);
      busyEnd(10000);
    }).catch(function (e) {
      busyEnd(0);
      failed(p, e);
      if (e && e.kind === 'stopped') U.toast('Stopped reloading.  The channels from the last load are still here.', 5000);
      else if (manual) U.toast(e.message || 'Reload failed', 4000);
    }).then(function () { reloading = null; UI.loading('channels', false); if (window.Settings && Settings.live) Settings.live(); });
    if (window.Settings && Settings.live) Settings.live();
    return reloading;
  }
  // Another playlist's reload: the same guard, its data saved as its own, then put in the lists.
  function refreshOther(manual, id) {
    var p = Store.byId(id);
    if (!p || p.off) return Promise.resolve();
    if (reloading) { if (manual) U.toast('Already reloading the channels'); return reloading; }
    if (manual) U.toast(p.name ? I18n.t('Reloading {x}', { x: p.name }) : 'Reloading the playlist');
    Log.info('app', (manual ? 'Reloading' : 'Background load of') + ' the channel list of ' + (p.name || 'another playlist'));
    busyStart(p, 'reloading'); UI.loading('channels', true);
    var gen = startGen, old = Library.partOf(id), freed = false;
    /* Memory-safe (1 GB, or closed while playing): a big list leaves the lists while its new copy
       loads, so the TV never holds both; if the load fails, the kept copy comes back. */
    if (memSafe() && old && old.channels.length > 30000) {
      Log.info('app', 'Memory-safe: taking ' + (p.name || 'the playlist') + ' (' + old.channels.length + ' channels) out while it reloads');
      dropOther(id); Views.refreshLists(true); old = null; freed = true;
    }
    reloading = Source.load(p).then(function (data) {
      if (data.fixed) Store.upsertPlaylist(adopt(p, data));
      carryAdded(old, data, id + ':');
      // Saved before Library.setOther puts the playlist's id in front of its keys.
      return Store.bigSet(cacheKey(p), data).then(function () {
        if (gen !== startGen || p.off || id === Store.settings.active) return;
        if (!useOther(p, data)) return;
        Logos.load(Library.data);
        Views.refreshLists(true);
        if (noteVod(p, data)) Views.buildTabs();
        checkVod(p);                                  // its movies and shows join Movies and Shows
        delete loadFail[p.id];
        if (manual) U.toast((p.name || 'Playlist') + ': ' + data.channels.length + ' channels loaded');
        Epg.init(Library);
      });
    }).then(function () { busyEnd(10000); }, function (e) {
      busyEnd(0);
      failed(p, e);
      // Back from its kept copy (only that: no new load, so a failing provider can't loop).
      if (freed) Store.bigGet(cacheKey(p)).then(function (c) {
        if (gen === startGen && !p.off && c && c.channels && c.channels.length && useOther(p, c)) { Views.refreshLists(true); Epg.init(Library); }
      });
      if (e && e.kind === 'stopped') U.toast('Stopped reloading.  The channels from the last load are still here.', 5000);
      else if (manual) U.toast((p.name || 'Playlist') + ': ' + (e.message || 'reload failed'), 5000);
      else Log.warn('app', 'Could not load ' + (p.name || 'another playlist') + ': ' + (e && e.message || e));
    }).then(function () { reloading = null; UI.loading('channels', false); if (window.Settings && Settings.live) Settings.live(); });
    if (window.Settings && Settings.live) Settings.live();
    return reloading;
  }
  // Stop reloading (Settings > Playlists and accounts and guide, issue #25): the channels from the last load stay.
  function stopReload() { return !!reloading && Source.stop(Store.playlist.id); }

  /* ---------- a playlist that keeps closing TiviBro (issue #25) ----------
     While a channel list loads, or a big one is opened, a marker says so.  If TiviBro closes on its own
     during that twice in a row, the playlist's reload is set to Only when I ask and the next start asks
     what to do instead of loading it a third time.  The marker goes once the list has been on screen
     for a few seconds. */
  var BUSY = 'tivibro.plBusy', TRIES = 'tivibro.plCrash', busyT = 0;
  function busyStart(p, how) {
    clearTimeout(busyT);
    try { localStorage.setItem(BUSY, JSON.stringify({ pid: p.id, how: how, t: Date.now() })); } catch (e) {}
    Log.state('playlist', how + ' the channel list of ' + (p.name || 'the playlist'));
  }
  function busyEnd(after) {
    clearTimeout(busyT);
    busyT = setTimeout(function () {
      try { localStorage.removeItem(BUSY); localStorage.removeItem(TRIES); } catch (e) {}
      Log.state('playlist', '');
    }, after || 0);
  }
  /* Closed while playing (issues #42, #46): for a while after, playback holds less video in memory (player.js,
     memory-safe).  Three days after one close (a TV turned off mid-channel can look the same), a week once it
     happens again in that time. */
  var PLAYSAFE = 'tivibro.playSafe';
  function playSafe(gone) {
    var ps = null;
    try { ps = JSON.parse(localStorage.getItem(PLAYSAFE) || 'null'); } catch (e) {}
    var now = Date.now(), live = ps && ps.until > now;
    if (gone && gone.doing && gone.doing.player) {
      var n = (live ? ps.n : 0) + 1;
      ps = { until: now + (n > 1 ? 7 : 3) * 86400e3, n: n };
      try { localStorage.setItem(PLAYSAFE, JSON.stringify(ps)); } catch (e) {}
      live = true;
      // On a 1 GB TV, the next close's report with every request and buffer event (log.js autoVerbose).
      if (Player.lowMemory && Player.lowMemory()) Log.autoVerbose(3, 'closed while playing on a TV with about 1 GB');
    }
    if (live) Player.memorySafe('TiviBro closed while playing ' + (ps.n > 1 ? ps.n + ' times this week' : 'once lately'));
  }
  function crashGuard(gone) {
    var busy = null, tries = null;
    try { busy = JSON.parse(localStorage.getItem(BUSY) || 'null'); tries = JSON.parse(localStorage.getItem(TRIES) || 'null'); localStorage.removeItem(BUSY); } catch (e) {}
    if (!gone || !busy || !busy.pid) return null;
    var p = Store.settings.playlists.filter(function (x) { return x.id === busy.pid; })[0];
    if (!p) return null;
    var n = tries && tries.pid === busy.pid && Date.now() - (tries.t || 0) < 6 * 3600e3 ? tries.n + 1 : 1;
    try { localStorage.setItem(TRIES, JSON.stringify({ pid: busy.pid, n: n, t: Date.now() })); } catch (e) {}
    Log.warn('app', 'TiviBro closed while ' + busy.how + ' the channel list of ' + (p.name || 'a playlist') + (n > 1 ? ' (' + n + ' times in a row)' : ''));
    if (n < 2) return null;
    var was = +p.plRefresh;
    if (was !== 0) { p.plRefresh = 0; Store.upsertPlaylist(p); Log.warn('app', 'Set ' + (p.name || 'the playlist') + ' to reload only when asked, so it does not close TiviBro again'); }
    return { p: Store.normalize(p), how: busy.how, n: n, was: was };
  }
  /* After TiviBro closed several times while loading or reloading a playlist: opens the list kept from before (or a
     safer way), and says what happened. */
  function guarded(g) {
    var p = g.p, name = p.name || 'this playlist';
    if (Store.settings.active !== p.id) return open(Store.playlist);
    var title = 'TiviBro closed ' + (g.n > 2 ? g.n + ' times' : 'twice') + ' while ' + g.how + ' ' + name;
    // Reloading broke it: the list from before is still kept, so open that; the next reload waits to be asked.
    if (g.how === 'reloading') {
      return open(p).then(function () {
        setTimeout(function () {
          UI.panel(title, U.el('p', 'panel-text', I18n.t('So it doesn\'t happen again, its channel list now reloads only when you ask, and the channels from its last good load are here.  If it has grown too big for this TV, ask your provider for a smaller list.')), [
            { label: 'OK' },
            { label: 'Playlist settings', action: function () { openPlaylistSettings(p.id); } }
          ]);
        }, 800);
      });
    }
    // Loading or opening it is what closes TiviBro: ask before trying again.
    loading(title);
    var others = Store.settings.playlists.filter(function (x) { return x.id !== p.id && !x.off; });
    function ask() {
      UI.menu(title, [
        { label: 'Try loading it again', sub: 'it may close TiviBro again', action: function () { open(p); } },
        { label: 'Change the connection', sub: 'the server, login or playlist address', action: function () { setup(p.id); } }
      ].concat(others.map(function (o) { return { label: I18n.raw(I18n.t('Use {x}', { x: o.name || I18n.t('another playlist') })), action: function () { switchPlaylist(o.id); } }; }))
        .concat([{ label: 'Add another playlist', action: function () { setup('new'); } }]), function () { setTimeout(ask, 0); });
    }
    UI.setHandler(function () { ask(); return true; });
    ask();
  }
  function openPlaylistSettings(id) {
    if (!ready) return setup(id);
    Views.switchTab('settings');
    if (Settings.openPlaylist) Settings.openPlaylist(id);
  }
  /* A playlist bigger than a TV comfortably holds (186,928 channels on a 32-inch 2022 set, issues #24
     and #25): say so once, with what helps.  Every reload of such a list is a big moment for the TV. */
  var BIG = 100000;
  // A playlist's last load, kept on the TV, still good to open: its channels, or only movies and shows (issue #198).
  function kept(p, cached) { return !!(cached && cached.sig === Source.sig(p) && cached.channels && (cached.channels.length || (cached.vod && (cached.vod.movies || cached.vod.series)))); }
  function bigList(p) {
    var part = Library.partOf(p.id), n = part ? part.channels.length : Library.count();      // that playlist's own, several on
    if (n < BIG || p.bigNoted) return;
    Log.warn('app', 'This playlist has ' + n + ' channels, more than most TVs comfortably hold.  Reloading it is the hardest moment for the TV.');
    p.bigNoted = 1; Store.upsertPlaylist(p);
    U.toast(n.toLocaleString() + ' channels is a very big playlist for a TV.  If TiviBro closes after reloading it, set Settings > Playlists and accounts > ' + (p.name || 'this playlist') + ' > Reload channel list to Only when I ask, or ask your provider for a smaller list.', 14000);
  }

  /* A playlist that couldn't open because the network helper wasn't running: tried again once it answers, up to four
     times (issue #300: right after an update the helper was still restarting; the Stalker portal, and the channels
     kept on the TV, need it, and TiviBro went to the playlist's form instead, then a blank screen). */
  var helperWaits = 0, HELPER_TRIES = 4;
  /* A playlist whose server can't be reached, with no channel list kept to open meanwhile: tried again every 30 s for
     two minutes before the playlist's form (issue #413: a playlist served from a computer or NAS at home that wasn't
     answering yet when the TV, and TiviBro, started). */
  var serverWaits = 0, SERVER_TRIES = 4, SERVER_EVERY = 30000;
  function unreachable(e) { return !!e && (e.kind === 'network' || e.kind === 'timeout' || (e.kind === 'http' && /^50[234]$/.test(String(e.status || '')))); }
  function waitServer(p) {
    serverWaits++;
    Log.warn('app', 'The server of "' + (p.name || p.id) + '" isn\'t answering; trying again in 30 s (' + serverWaits + ' of ' + SERVER_TRIES + ')');
    loading(I18n.t('Waiting for the server of {x}…', { x: p.name || I18n.t('the playlist') }));
    loadLine(I18n.t('It isn\'t answering yet.  TiviBro tries again every 30 seconds.  Press Back to change the connection.'));
    var t = setTimeout(function () { open(p); }, SERVER_EVERY);
    UI.setHandler(function (a) { if (a === 'back') { clearTimeout(t); serverWaits = 0; setup(p.id); } return true; });
  }
  function waitHelper(p) {
    helperWaits++;
    Log.info('app', 'Waiting for the network helper to open ' + (p.name || 'the playlist') + ' (try ' + helperWaits + ' of ' + HELPER_TRIES + ')');
    loading(I18n.t('Waiting for the network helper…'));
    UI.setHandler(function () { return true; });
    Net.start(15000).then(function (port) { setTimeout(function () { open(p); }, port ? 0 : 5000); });
  }

  // Starts with a channel list kept from the last load (kept() said it's good), and reads it again when that's due.
  function openKept(p, cached) {
    Log.info('app', 'Opened ' + cached.channels.length + ' channels kept from the last load' + (held ? ', before the network helper answered' : ''));
    var big = cached.channels.length >= BIG;
    if (big) busyStart(p, 'opening');
    helperWaits = 0;
    start(cached, true);
    if (big) busyEnd(10000);
    if (plDue(p, cached.at, true)) dueT = setTimeout(function due() { if (busyTV()) { dueT = setTimeout(due, 60000); return; } refresh(false); }, 15000);
  }
  /* Opens a playlist's channel list: the copy kept from the last load when there is one (fast), else a fresh load
     from the provider. */
  function open(p) {
    loading(I18n.t('Loading {x}…', { x: p.name || I18n.t('channels') }));
    // Said before the read, so a report from a TV that closed while reading a big list shows it was then (issue #153).
    Log.info('app', 'Opening the channel list kept from the last load');
    return Store.bigGet(cacheKey(p)).then(function (cached) {
      if (kept(p, cached)) return openKept(p, cached);
      // Downloading the list: Back offers to stop (a list that is too big, or a server that never answers).
      busyStart(p, 'loading');
      loadLine('Press Back to stop.');
      UI.setHandler(function (a) { if (a === 'back') askStop(p); return true; });
      return Source.load(p).then(function (data) {
        if (data.fixed) Store.upsertPlaylist(adopt(p, data));
        helperWaits = 0; serverWaits = 0;
        Store.bigSet(cacheKey(p), data); start(data, false);
        busyEnd(10000);
      });
    }).catch(function (e) {
      busyEnd(0);
      if (e && e.kind === 'stopped') return;           // askStop has already moved on
      if (e && e.kind === 'helper' && helperWaits < HELPER_TRIES) return waitHelper(p);
      if (unreachable(e) && serverWaits < SERVER_TRIES && !Store.others().length) return waitServer(p);
      serverWaits = 0;
      Log.error('app', 'Could not open playlist "' + (p.name || p.id) + '": ' + (e && e.message));
      failed(p, e);
      // Other playlists are on: one of them can be first for now (nothing plays by itself).
      var others = Store.others(), noHelper = e && e.kind === 'helper';
      helperWaits = 0;
      // The helper never came back: the same choices, never the playlist's form (its login isn't what's wrong).
      if ((others.length && (!ready || again)) || noHelper) {
        loading('Could not load ' + (p.name || 'the first playlist') + ': ' + (e.message || 'no answer'));
        var ask = function () {
          UI.menu('Could not load ' + (p.name || 'the first playlist'), [
            { label: 'Try again', action: function () { open(p); } },
            { label: 'Change the connection', sub: 'the server, login or playlist address', action: function () { setup(p.id); } }
          ].concat(others.map(function (o) { return { label: 'Make ' + (o.name || 'another playlist') + ' the first playlist', sub: 'your Favorites and groups are each first playlist\'s own', action: function () { switchPlaylist(o.id); } }; })), function () { setTimeout(ask, 0); });
        };
        UI.setHandler(function () { ask(); return true; });
        return ask();
      }
      setup(p.id);
      U.toast((e.message || 'Could not load the playlist') + '  Test connection shows details.', 7000);
    });
  }
  function askStop(p) {
    if (!Source.loading) return;
    var others = Store.settings.playlists.filter(function (x) { return x.id !== p.id && !x.off; });
    function halt(then) { return function () { Source.stop(p.id); then(); }; }
    UI.menu('Stop loading ' + (p.name || 'this playlist') + '?', [
      { label: 'Keep waiting' },
      { label: 'Stop, and change the connection', sub: 'the server, login or playlist address', action: halt(function () { setup(p.id); }) }
    ].concat(others.map(function (o) { return { label: 'Stop, and use ' + (o.name || 'another playlist'), action: halt(function () { switchPlaylist(o.id); }) }; }))
      .concat([{ label: 'Stop, and add another playlist', action: halt(function () { setup('new'); }) }]));
  }

  // Is a playlist reload due?  hours: -1 every app start, 0 manual only, otherwise an interval.
  function plDue(p, at, atStart) {
    var h = +p.plRefresh;
    if (h === -1) return !!atStart;
    if (h <= 0) return false;
    return Date.now() - (at || 0) > h * 3600e3;
  }
  // While the app stays open (TVs rarely restart apps), check the schedules every 5 minutes (a due reload held
  // back while something played then follows soon after it stops).
  setInterval(function () {
    if (!ready || document.hidden || busyTV()) return;
    var p = Store.playlist;
    if (plDue(p, (Library.main || Library.data).at, false)) refresh(false);
    else Library.otherIds().forEach(function (id) {
      var o = Store.byId(id), d = Library.partOf(id);
      if (o && d && plDue(o, d.at, false) && otherQ.indexOf(id) < 0) { otherQ.push(id); setTimeout(nextOther, 1000); }
    });
    var eh = +p.epgRefresh;
    if (Epg.xml && !Epg.loading && eh > 0 && Date.now() - (Epg.status.at || 0) > eh * 3600e3) Epg.refresh(Library, true);
  }, 5 * 60e3);

  // Launch params as an object: webOS hands them over as an object or as JSON text.
  function rawParams(p) { if (typeof p === 'string') { try { p = JSON.parse(p || '{}'); } catch (e) { p = {}; } } return p && typeof p === 'object' ? p : {}; }
  function launchParams() { var sys = window.webOSSystem || window.PalmSystem; return rawParams(sys && sys.launchParams); }

  /* Watch on the TV's reminder alert: TiviBro starts with launch params, or (already running)
     gets them in webOSRelaunch.  A reminder for another playlist switches to it first. */
  /* Everything a launcher, script or deep link asks for goes through Launch (launch.js, docs/LAUNCH-API.md),
     the reminder alert's Watch too: kept until the channels are in, then carried out. */
  var pendingRem = null;
  Launch.handle(Launch.launchParams());
  function openReminder(r) {
    var other = r.pid && r.pid !== Store.settings.active && Store.byId(r.pid);
    // Set while another playlist was first, and that playlist is on: its channel is in the lists already,
    // under the key it has now (several playlists on), so no switching.
    if (other && !other.off) r = Object.assign({}, r, { k: Store.keyFrom(r.pid, r.k), pid: Store.settings.active });
    else if (other) { pendingRem = r; switchPlaylist(r.pid); return; }
    Views.openReminder(r);
  }
  Launch.onReminder(openReminder);
  document.addEventListener('webOSRelaunch', function (e) {
    var sys = window.webOSSystem || window.PalmSystem;
    try { if (sys && sys.activate) sys.activate(); } catch (err) {}
    if (Phone.launched(rawParams(e && e.detail))) return;
    if (Launch.handle(e && e.detail)) Log.info('app', 'Brought forward to open something');
    else relaunched();
  });

  /* Another playlist becomes the first one (or the only one): everything opens again, the others
     beside it. */
  /* stay: keep the screen you're on once the playlist has opened, instead of the start screen.  Used when the
     playlist in use was turned off in Settings and the next one takes over as you leave (discussion #36: "we don't
     always want to go straight to the channel list"). */
  var stayOn = '';
  function switchPlaylist(id, stay) {
    stayOn = stay && ready && Views.tab && Views.tab !== 'settings' ? Views.tab : '';
    if (ready) Views.stopAll();
    setupEl.classList.add('hidden');
    startGen++; otherQ = [];
    Library.clearOthers();
    Store.usePlaylist(id);
    Parental.lock();
    open(Store.playlist);
  }

  /* After a crash: a question, not a toast that is easy to miss.  The report it opens carries the
     log of the session that closed (Log.unclean says what it was doing). */
  function offerReport(gone, crash) {
    if (UI.modalOpen) return setTimeout(function () { offerReport(gone, crash); }, 5000);
    var what = gone ? 'TiviBro closed unexpectedly last time' + (gone.recent > 1 ? ' (' + gone.recent + ' times in the last hour)' : '') : 'TiviBro hit an error last time';
    var sub = gone ? gone.text : crash.m;
    UI.menu(what, [
      { label: 'Send a report now', sub: Diag.nowSub(), action: function () {
        U.toast('Sending the report…', 3000);
        Diag.sendNow(what, sub).then(function (j) { U.toast('Report sent, thank you.  It is issue #' + j.number + ' on GitHub.  TiviBro will tell you when the developer answers.', 8000); },
          function (e) { U.toast('The report could not be sent (' + ((e && e.message) || 'no connection') + ').  Settings > System > Report a problem sends it from your phone.', 9000); });
      } },
      { label: 'Report with my phone', sub: 'add what you were doing; scan a code with your phone', action: function () { Diag.openReport(); } },
      { label: 'Not now', sub: sub.length > 90 ? sub.slice(0, 88) + '…' : sub }
    ]);
  }

  /* Once on an alpha: what an alpha is, and that a report with its log is how a problem gets fixed (testers
     compared an alpha with a finished app, and reports came without logs).  Not over another question or setup;
     never again once seen ("tivibro.alphaNote"). */
  function alphaNote() {
    if (typeof Platform !== 'undefined' && Platform.android) return boxNote();
    if (!/alpha/i.test(String(window.TIVIBRO_VERSION || ''))) return;
    try { if (localStorage.getItem('tivibro.alphaNote')) return; } catch (e) { return; }
    if (UI.modalOpen || document.body.classList.contains('full')) return setTimeout(alphaNote, 30000);
    try { localStorage.setItem('tivibro.alphaNote', String(Date.now())); } catch (e) {}
    UI.menu('You\'re on an alpha version', [
      { label: 'Got it', sub: 'Alphas get new things first, and some break between versions: that\'s what testing them is for.' },
      { label: 'How to report a problem', sub: 'Hold OK on a channel that won\'t play, or Settings > System > Report a problem.  It sends the log for you, with logins and server names taken out: without a log, a problem usually can\'t be found.', action: function () { U.toast('Report a problem: in the menu bar on alphas, and in Settings > System.  Hold OK on a playback error sends one too.', 9000); } }
    ]);
  }

  /* Once on an Android TV or Fire TV box (alpha 278 is the first release there): expect bugs, and how to report one,
     so the first testers send reports with logs.  Never again once seen ("tivibro.boxNote"). */
  function boxNote() {
    try { if (localStorage.getItem('tivibro.boxNote')) return; } catch (e) { return; }
    if (UI.modalOpen || document.body.classList.contains('full')) return setTimeout(boxNote, 30000);
    try { localStorage.setItem('tivibro.boxNote', String(Date.now())); } catch (e) {}
    UI.menu('TiviBro on Android TV is brand new', [
      { label: 'Got it', sub: 'This is the first release for Android TV, Google TV and Fire TV, so expect some bugs.  Every report helps fix them.' },
      { label: 'How to report a problem', sub: 'Settings > System > Report a problem.  Send a report now sends this box\'s log, with logins and server names taken out; Report with my phone lets you add what happened.  Or hold OK on a channel that won\'t play.', action: function () { Diag.openReport(); } }
    ]);
  }

  /* TiviBro's start: the language, the settings and edits from storage, the helper, then the playlist (or the first
     screen when there's none). */
  function boot() {
    loading('Starting…');
    Log.info('app', 'TiviBro ' + TIVIBRO_VERSION + ' starting.  ' + navigator.userAgent);
    // An Android box: its power-on choice told to the box again (a restored backup or the phone may have set it).
    if (typeof Platform !== 'undefined' && Platform.setBootOpen && Platform.android) Platform.setBootOpen(!!Store.settings.bootOpen);
    langStart();
    Caps.loadSystemInfo();
    Awake.start();                 // the TV's screensaver waits while something plays (issue #37)
    // A helper that answers late, or starts again: the web editor and the phone app connection carry on.
    Net.onRestart(function () { WebEdit.resume(); Phone.start(); });
    Startup.mark('scripts');
    var started = Net.start(6000), early = openEarly();
    started.then(function (port) {
      Startup.helper();
      WebEdit.resume();
      Phone.start();
      Phone.launched(launchParams());
      Update.whatsNew();             // the first start of a newer version: its notes, once
      SubWarn.start();               // a provider's subscription ending soon, or ended: said on the TV
      // A rooted TV with DTS and TrueHD decoders back (DTS Restore Plus): those tracks then play without converting.
      // (Elsewhere the helper's Homebrew Channel call fails at once and nothing changes.)
      Convert.tvDecoders(null).catch(function () {});
      if (typeof SetSnap !== 'undefined') SetSnap.start();   // the phone's Settings while TiviBro is away (setsnap.js)
      Update.autoCheck();
      Update.countMe();
      Reports.start();
      // Something broke last time (an error, or TiviBro closed on its own): offer to report it, once.
      var crash = Log.lastCrash, gone = Log.settle(Net.info && Net.info.sys), key = gone ? 'u' + gone.s : crash ? crash.s : '';
      playSafe(gone);
      earlyClose = gone && gone.doing && gone.doing.player && gone.up > 0 && gone.up < 180000 ? gone.up : 0;
      var guard = crashGuard(gone);
      if (key && localStorage.getItem('tivibro.crashSeen') !== key) {
        try { localStorage.setItem('tivibro.crashSeen', key); } catch (e) {}
        setTimeout(function () { offerReport(gone, crash); }, 2000);    // soon: in a loop the next close may not wait
      }
      if (Store.settings.playlists.length) setTimeout(alphaNote, key ? 30000 : 8000);
      // No playlist: the TV may have cleared TiviBro's storage, with a copy on the helper's (recover.js).
      if (!Store.settings.playlists.length) return Recover.check(setup).then(function (asked) { if (!asked) setup(); }, function () { setup(); });
      Recover.start();
      if (guard) return guarded(guard);
      return early.then(function (shown) { if (shown) release(port); else open(Store.playlist); });
    });
  }

  var STATIC = '.col.groups > .col-title, #guideGroups > .col-title, #guidePreview > span, .media-heading, #spinnerText, .meter-label, #glegend em';
  /* Languages (app/js/i18n.js): the fixed titles in the page, the TV's menu language asked and watched,
     everything drawn again after a change, and once, the first time TiviBro starts in a language other
     than English, where to change it. */
  function langStart() {
    I18n.mark(I18n.lang());                 // <html lang>, and right to left for Arabic
    var redo = function () { [].forEach.call(document.querySelectorAll(STATIC), function (el) { I18n.page(el); });
      // The two words the stylesheet writes itself (app.css): "Movie" in the guide's cells, "selected" on a picked channel.
      var css = document.documentElement.style;
      css.setProperty('--t-movie', JSON.stringify(I18n.t('Movie'))); css.setProperty('--t-selected', JSON.stringify(I18n.t('selected')));
    };
    redo();
    I18n.onChange(function (l) {
      Log.info('lang', 'Language: ' + l + (I18n.setting() === 'auto' ? ' (the TV\'s)' : ' (chosen)'));
      redo();
      if (ready) { Views.buildTabs(); Views.refreshLists(true); }
      if (typeof Media !== 'undefined' && Media.languageChanged) Media.languageChanged(true);   // movie and show details too
      Settings.redraw();
      UI.rehint();
    });
    I18n.askTV();
    setTimeout(function () {
      var s = Store.settings;
      if (s.langTold || I18n.lang() === 'en' || I18n.setting() !== 'auto') return;
      s.langTold = 1; Store.saveSettings();
      U.toast(I18n.t('TiviBro is in {x}, your TV\'s language.  Settings > Language changes it.', { x: I18n.name(I18n.lang()) }), 9000);
    }, 6000);
  }

  /* Free the decoder when the TV sends the app to the background; resume on return.  Back after a while with
     profiles on, Who's watching first (profiles.js relock): what played comes back only when the same profile is
     picked again, so another profile never hears the one before it. */
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (!ready) return;
    // Movies and catch-up come back where they were, and the spot is saved first in case the TV
    // closes the app while it is in the background.
    if (document.hidden) return wentHidden();
    cameBack(hiddenAt ? Date.now() - hiddenAt : 0);
  });
  // In the background: scans paused, places saved, the stream closed (and what played remembered for the return).
  function wentHidden() { hiddenAt = Date.now(); if (Media.pauseScans) Media.pauseScans(); if (Vod.checkpoint) Vod.checkpoint(); Media.checkpoint(); wasPlaying = Player.suspend(); }
  /* A TV that put TiviBro in the background without saying so (issue #436, webOS 25: the page was hidden with no
     visibilitychange, and the channel went on loading behind the TV's own screen for an hour, its provider refusing
     it).  Looked at every 20 s: hidden at two looks in a row with no button pressed meanwhile is handled as a hide,
     and shown again as the return. */
  var missedHide = false, hiddenLooks = 0;
  setInterval(function () {
    if (!ready) return;
    hiddenLooks = document.hidden && !hiddenAt ? hiddenLooks + 1 : 0;
    if (hiddenLooks >= 2 && Date.now() - (UI.lastInput || 0) > 40000) { hiddenLooks = 0; missedHide = true; Log.info('app', 'In the background without the TV saying so: handled as hidden'); wentHidden(); }
    else if (!document.hidden && missedHide) cameBack(hiddenAt ? Date.now() - hiddenAt : 0);
  }, 20000);
  /* A page the TV froze in the background instead of hiding it (Chromium's freeze and resume), and a launch while
     TiviBro was still open (webOSRelaunch with nothing to open): back from away all the same, so a profile's PIN is
     asked (discussion #184: reopened on webOS 25, it went straight into the profile).  Away from the last button
     press when nothing said when it left. */
  document.addEventListener('freeze', function () { if (ready && !hiddenAt) hiddenAt = Date.now(); });
  document.addEventListener('resume', function () { if (ready && !document.hidden) cameBack(hiddenAt ? Date.now() - hiddenAt : 0); });
  function relaunched() { if (ready && !document.hidden) cameBack(Date.now() - (hiddenAt || UI.lastInput || Date.now())); }
  /* Update the channel list "every app start" when webOS only brings TiviBro back (issue #324: a list 20 hours old on
     a TV that keeps apps in the background, so a real start is rare).  Back after 30 minutes or more away, a list
     loaded over an hour ago counts as a start: the first playlist and any other set that way read again. */
  var BACK_AWAY = 30 * 60e3, BACK_OLD = 3600e3;
  function backDue(away) {
    if (!ready || !(away >= BACK_AWAY)) return;
    var old = function (at) { return Date.now() - (at || 0) > BACK_OLD; }, p = Store.playlist;
    if (+p.plRefresh === -1 && old((Library.main || Library.data).at)) {
      Log.info('app', 'Back after ' + Math.round(away / 60e3) + ' min: updating the channel list, as set for every start');
      setTimeout(function due() { if (busyTV()) { setTimeout(due, 60000); return; } refresh(false); }, 15000);
    }
    Library.otherIds().forEach(function (id) {
      var o = Store.byId(id), d = Library.partOf(id);
      if (o && d && +o.plRefresh === -1 && old(d.at) && otherQ.indexOf(id) < 0) { otherQ.push(id); setTimeout(nextOther, 20000); }
    });
  }
  // Back in front after [away] ms: Who's watching when it's due (profiles.js relock), then what played.
  function cameBack(away) {
    var was = wasPlaying;
    hiddenAt = 0; wasPlaying = false; missedHide = false;
    backDue(away);
    if (typeof Profiles !== 'undefined' && Profiles.relock(away, function (same) { if (!was) return; if (same) Player.resume(); else Views.stopAll(); })) return;
    if (was) Player.resume();
  }

  return { whenPlayable: whenPlayable, loadFailure: function (id) { return loadFail[id] || null; }, boot: boot, setup: setup, refresh: refresh, stopReload: stopReload, playlistsChanged: playlistsChanged,
    // Another playlist's login changed (web editor): open it again from its new copy.
    reopenOther: function (id) { dropOther(id); return playlistsChanged(); }, get reloading() { return !!reloading; }, openPlaylistSettings: openPlaylistSettings, bigList: bigList, switchPlaylist: switchPlaylist, tourNext: function () { tourNext = true; } };
})();

window.addEventListener('load', function () { App.boot(); });
