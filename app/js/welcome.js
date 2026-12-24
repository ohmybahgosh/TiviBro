/* The first screen on a TV or box with no playlist: how to set it up.
     Set up with my phone: the phone app pairs (phone.js showPair), and then copies the settings from another
       TV or box, restores a backup kept on the phone or in a file, or adds the playlist.  Everything else
       happens by itself here: TiviBro restarts with the backup, or starts with the new playlist.
     Restore a backup file: the web editor's QR code, for a phone or computer's browser (no app needed).
     Start fresh: the set-up form, to type the playlist login with the remote.
     Try the demo playlist: six made-up channels with a guide (relay/demo.js), to look around first.
   The language can be changed here too, since this is the very first thing anyone sees.  While this screen
   (or the form after it) is up, the helper tells phones that this TV still needs setting up. */
var Welcome = (function () {
  'use strict';
  var T = function (s, v) { return I18n.t(s, v); };
  // Each choice's line drawing: a phone, play, a download, a plus.
  var ICON = {
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    demo: '<path d="M8 5v14l11-7z"/>',
    file: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    fresh: '<path d="M12 5v14M5 12h14"/>'
  };

  /* Draws the chooser in el (the set-up screen) and takes the remote.  done(how): 'fresh' (the form) or 'file'
     (the web editor's QR code).  Set up with my phone is handled here; Back closes TiviBro, as on the form. */
  function show(el, done) {
    var box = typeof Platform !== 'undefined' && !!Platform.android;      // an Android TV or Fire TV box
    var items = [], f = 1;
    if (typeof Phone !== 'undefined' && Phone.setupMode) Phone.setupMode(true);
    // The web editor starts here already, as it did on the form: a phone or computer that has its address (or
    // scans the code later) can add a playlist or restore a backup straight away.
    if (typeof WebEdit !== 'undefined' && !WebEdit.on && WebEdit.start) WebEdit.start().catch(function () {});

    function nextLang(d) {
      var l = ['auto'].concat(I18n.langs().map(function (x) { return x.code; })), i = l.indexOf(I18n.setting());
      I18n.use(l[(i + (d || 1) + l.length) % l.length], render);
    }
    // One choice: a big card with what it does underneath.
    function option(kind, title, sub, star) {
      var o = U.el('div', 'welcome-opt' + (star ? ' star' : '')), ic = U.el('i', 'welcome-ico k-' + kind), tx = U.el('div', 'welcome-tx');
      ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[kind] + '</svg>';
      o.appendChild(ic);
      tx.appendChild(U.el('div', 'welcome-t', title));
      tx.appendChild(U.el('div', 'welcome-s', sub));
      o.appendChild(tx);
      o.addEventListener('click', function () { f = items.indexOf(o); paint(); pick(kind); });
      o.kind = kind;
      return o;
    }
    /* The whole screen again (after a language change, or back from pairing): the wordmark, the language row and
       the four choices, with the focus kept where it was. */
    function render() {
      el.classList.remove('loadscreen', 'withjoin');
      el.innerHTML = '';
      items = [];
      var wb = U.el('img', 'setupbrand'); wb.src = 'img/wordmark.png'; wb.alt = 'TiviBro'; el.appendChild(wb);
      el.appendChild(U.el('h1', '', T('Welcome to TiviBro')));
      el.appendChild(U.el('p', 'lead', box ? T('How do you want to set up this box?') : T('How do you want to set up this TV?')));
      // Language: ◀ ▶, as on the form.
      var ld = U.el('div', 'field lang'), cur = I18n.setting();
      ld.appendChild(U.el('label', '', 'Language'));
      var name = I18n.name(I18n.lang());
      if (cur === 'auto') name = T('{x} (automatic)', { x: name });
      var v = U.el('div', 'val pick'), a = U.el('span', 'arr', '◀'), b = U.el('span', 'arr', '▶');
      a.addEventListener('click', function (e) { e.stopPropagation(); nextLang(-1); });
      b.addEventListener('click', function (e) { e.stopPropagation(); nextLang(1); });
      v.appendChild(a); v.appendChild(U.el('span', 'pv', name)); v.appendChild(b);
      ld.appendChild(v); ld.kind = 'lang';
      el.appendChild(ld); items.push(ld);
      var list = U.el('div', 'welcome-list');
      // The phone first (the easiest way in), then the demo playlist (a look around with nothing to type).
      [option('phone', T('Set up with my phone'), T('Pair the TiviBro phone app, then copy everything from your other TV or box, restore a backup, or add your playlist from the phone.'), true),
        option('demo', T('Try the demo playlist'), T('Six made-up channels with a guide, to look around before you add your own.')),
        option('file', T('Restore a backup file'), T('Open a backup file in your phone or computer\'s web browser.  No app needed.')),
        option('fresh', T('Start fresh'), T('Type your playlist login here with the remote.'))
      ].forEach(function (o) { list.appendChild(o); items.push(o); });
      el.appendChild(list);
      // Said up front, for viewers and app store reviewers alike: the player brings no channels of its own.
      el.appendChild(U.el('p', 'welcome-note', T('TiviBro doesn\'t provide any channels.  Add a playlist from your own provider, or try the demo playlist.')));
      I18n.page(el);
      var lv = ld.querySelector('label');
      if (lv && lv.textContent !== 'Language') lv.textContent += '  ·  Language';
      paint();
    }
    function paint() { items.forEach(function (x, i) { x.classList.toggle('focus', i === f); }); }
    function pick(kind) {
      if (kind === 'lang') return nextLang(1);
      if (kind === 'phone') return phone();
      if (kind === 'demo') return demo();
      done(kind);
    }
    // Pairing: the phone app's connection is switched on first (it is off on a new install).
    function phone() {
      var gone = function () { return el.classList.contains('hidden') || !el.querySelector('.welcome-list'); };
      Log.info('welcome', 'Set up with my phone');
      Phone.turn(true).then(function () {
        Phone.showPair(function () { if (!gone()) { render(); keys(); } }, { setup: true, gone: gone });
      }, function (e) { U.toast(e.message || String(e), 6000); });
    }
    /* The demo playlist (relay/demo.js): six made-up channels and their guide from the report relay, added like any
       M3U playlist, so the TV opens on its guide (and the set-up tour, as for a first playlist).  For a look around
       without a provider, and for app store reviewers. */
    function demo() {
      Log.info('welcome', 'Try the demo playlist');
      U.toast(T('Adding the demo playlist…'), 4000);
      Reports.base().then(function (u) {
        return WebEdit.runData('addPlaylist', { type: 'm3u', name: 'TiviBro demo', m3u: u + '/demo/playlist.m3u', epg: u + '/demo/guide.xml', use: true });
      }).catch(function (e) {
        Log.warn('welcome', 'The demo playlist failed: ' + (e && e.message || e));
        U.toast(T('The demo playlist isn\'t available right now.  Check the internet connection and try again.'), 8000);
      });
    }
    function keys() {
      UI.setHandler(function (k) {
        if (k === 'up') { if (f > 0) { f--; paint(); } }
        else if (k === 'down') { if (f < items.length - 1) { f++; paint(); } }
        else if ((k === 'left' || k === 'right') && items[f].kind === 'lang') nextLang(k === 'left' ? -1 : 1);
        else if (k === 'ok') pick(items[f].kind);
        else if (k === 'back') Views.exitApp(true);
        return true;
      });
    }
    el.classList.remove('hidden');
    render();
    keys();
  }

  return { show: show };
})();
