/* Key routing and dialogs.
   Keys are delivered as small action names so views never deal with keycodes.
   OK is split into a tap ("ok") and a hold ("hold", 600ms) for the options menu. */
var UI = (function () {
  'use strict';
  // Text in the language chosen (app/js/i18n.js); English when it isn't translated yet.
  function T(x) { return typeof I18n !== 'undefined' ? I18n.t(x) : x; }
  var K = U.KEY;
  var handler = null, modalH = null, capture = null;
  var held = null;            // { btn, timer, fired } for the button currently down with a long action
  var playKey = 'toggle';     // which media button sent the last 'playpause': play | pause | toggle

  /* Magic Remote pointer.  "pointer" is true while the user is aiming; any remote key switches
     back to key mode (webOS hides the cursor then too).  Hover only moves focus in pointer mode,
     so a list scrolled with the arrows never jumps under a resting cursor. */
  var pointer = false, lastXY = '', lastInput = Date.now();     // lastInput: someone is using the TV (reminders.js, views.js)
  document.addEventListener('mousemove', function (e) {
    var xy = e.screenX + ',' + e.screenY;
    if (xy !== lastXY) { lastXY = xy; lastInput = Date.now(); if (!pointer) { pointer = true; document.body.classList.add('pointer'); seen('sawPointer'); } }
  }, true);
  // Remembers that this TV has a Magic Remote (pointer) or a remote with an Info button (Keymap.remote).
  function seen(k) { var s = window.Store && Store.settings; if (s && !s[k]) { s[k] = 1; try { Store.saveSettings(); } catch (e) {} } }
  function keyMode() { lastInput = Date.now(); if (pointer) { pointer = false; document.body.classList.remove('pointer'); } }
  // Wheel on the Magic Remote scrolls whatever has focus.
  var wheelT = 0;
  document.addEventListener('wheel', function (e) {
    if (Date.now() - wheelT < 90) return;
    wheelT = Date.now();
    dispatch(e.deltaY > 0 ? 'down' : 'up', null);
  }, { passive: true });
  // Anything with data-key acts like that remote button when clicked (hint bar, OSD legend, buttons).
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-key]') : null;
    if (t) { e.preventDefault(); e.stopPropagation(); dispatch(t.getAttribute('data-key'), null); }
  }, true);

  /* Turns a key event into TiviBro's button name (left, ok, back, red and the rest), with the remote's own aliases
     first. */
  function action(e) {
    var a = Keymap.alias(e.keyCode);
    if (a) return a;
    switch (e.keyCode) {
      case K.LEFT: return 'left'; case K.RIGHT: return 'right'; case K.UP: return 'up'; case K.DOWN: return 'down';
      case K.BACK: case K.ESC: case K.BKSP: return 'back';
      case K.CH_UP: return 'chup'; case K.CH_DOWN: return 'chdown';
      case K.RED: return 'red'; case K.GREEN: return 'green'; case K.YELLOW: return 'yellow'; case K.BLUE: return 'blue';
      // Play and Pause are separate buttons on LG remotes: remember which one so Play never pauses.
      case K.PLAY: playKey = 'play'; return 'playpause';
      case K.PAUSE: playKey = 'pause'; return 'playpause';
      case K.PLAYPAUSE: playKey = 'toggle'; return 'playpause';
      case K.STOP: return 'stop';
      case 412: return 'rew'; case 417: return 'ff';
      case 416: return 'rec';                    // ● REC, on LG remotes that have it
      case K.INFO: seen('sawInfo'); return 'info';
      case 30002: return 'menu';                 // a box remote's Menu ≡ (android/tv TvActivity KEYS)
      case 30003: return 'star';                 // a box remote's star button (onn, Google TV)
      // Desktop keyboard equivalents, handy when testing in a browser.
      case 71: return 'green'; case 77: return 'red'; case 89: return 'yellow'; case 66: return 'blue'; case 73: return 'info';
    }
    if (e.keyCode >= 48 && e.keyCode <= 57) return 'num' + (e.keyCode - 48);
    if (e.keyCode >= 96 && e.keyCode <= 105) return 'num' + (e.keyCode - 96);
    return null;
  }

  /* When the button now being handled was pressed, on performance.now()'s clock.  A TV short of memory can
     be busy for a second or more: presses wait in a queue and arrive together, so a press made before the
     screen showed the last one's result is told apart from one made after (discussion #36). */
  var keyAt = 0, inKey = false, lateN = 0, lateMax = 0, lateLog = 0;
  function pnow() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function pressedAt(e) {
    var ts = e && +e.timeStamp, now = pnow();
    if (!ts) return now;
    if (ts > 1e12) ts -= Date.now() - now;               // an older engine's time since 1970
    return ts > now + 50 || ts < now - 60000 ? now : ts;
  }
  // fn(t) once what was just drawn is on screen: the next frame, then that frame's work done.
  function afterPaint(fn) {
    var go = function () { setTimeout(function () { fn(pnow()); }, 0); };
    if (window.requestAnimationFrame) requestAnimationFrame(go); else setTimeout(go, 16);
  }
  var lastKeyTime = 0;
  /* The buttons while the first screen is up and the network helper still starts (app.js openEarly): the arrows, the page
     keys and Back work at once; the first other button and all after it wait, in order, and are done when it's there
     (hold(false)).  A dialog and Who's watching take theirs as always.  hold(false, true) forgets them. */
  var waiting = null, WAIT_MAX = 8;
  function hold(on, forget) {
    if (on) { waiting = []; return; }
    var l = waiting; waiting = null;
    if (l && !forget) l.forEach(function (a) { dispatch(a, null); });
  }
  function profileAsk() { return typeof Profiles !== 'undefined' && !!Profiles.open; }
  function waits(a) {
    if (!waiting || modalH || profileAsk()) return false;
    // Right in the side menu opens the screen picked, as OK does (views.js tabBar).
    var moves = /^(up|down|left|right|chup|chdown|back)$/.test(a) && !(a === 'right' && document.body.classList.contains('nav-open'));
    if (moves && !waiting.length) return false;
    if (waiting.length < WAIT_MAX) waiting.push(a);
    return true;
  }
  // A click on the screen itself (a pointer remote) isn't a button: left out meanwhile.
  document.addEventListener('click', function (e) { if (waiting && !modalH && !profileAsk()) { e.preventDefault(); e.stopPropagation(); } }, true);
  /* Sends a remote button to the menu open, else the screen's handler, noting how late the TV handled it (the log's
     "Buttons waited"). */
  function dispatch(a, e) {
    if (typeof a === 'string' && a && waits(a)) return;
    var h = modalH || handler;
    if (!modalH) nestBack = null;   // a key outside any menu: whatever comes next isn't a nested menu
    if (!h || typeof a !== 'string' || !a) return;
    keyAt = pressedAt(e); inKey = true; lastKeyTime = Date.now();
    var late = Math.round(pnow() - keyAt);
    if (late > 400) {
      lateN++; lateMax = Math.max(lateMax, late);
      if (Date.now() - lateLog > 30000 && typeof Log !== 'undefined') {
        Log.info('key', 'Buttons waited: ' + lateN + ' press' + (lateN === 1 ? '' : 'es') + ' handled late, up to ' + lateMax + ' ms after the press (the TV was busy)');
        lateLog = Date.now(); lateN = 0; lateMax = 0;
      }
    }
    if (typeof Awake !== 'undefined' && Awake.touch) Awake.touch();       // in use: the screensaver waits (issue #58)
    // Yellow while a message offers Undo (U.toast with undo): it undoes that, whatever Yellow does on the screen.
    if (a === 'yellow' && !modalH && U.undoNow && U.undoNow()) { inKey = false; return; }
    if (typeof Log !== 'undefined' && Log.stillHere) Log.stillHere();  // a button after the TV asked about exiting: the answer was no
    if (Log.sinking) Log.debug('key', a + (modalH ? '  (dialog)' : '') + '  tab=' + (window.Views ? Views.tab : '?') + (window.Views && Views.zone ? ' zone=' + Views.zone : '') + (window.Views && Views.full ? ' fullscreen' : ''));
    try { h(a, e); }
    catch (err) {
      if (window.console) console.error('Key handler error', a, err);
      Log.error('ui', 'Key handler error on "' + a + '": ' + (err && err.message) + (err && err.stack ? '  ' + String(err.stack).split('\n').slice(1, 4).join(' | ') : ''));
      U.toast('Something went wrong.  That action was cancelled.');
    }
    inKey = false;
  }

  // Key repeat on webOS fires ~30/s.  Coalesce arrows to one move per animation frame so a
  // held arrow scrolls smoothly instead of queueing hundreds of renders.
  var pending = null, raf = 0, repeating = false;
  function flush() { raf = 0; if (pending) { var p = pending; pending = null; repeating = true; try { dispatch(p, null); } finally { repeating = false; } } }

  function resetHeld() { if (held) { clearTimeout(held.timer); held = null; } }
  window.addEventListener('blur', resetHeld);
  document.addEventListener('visibilitychange', resetHeld);

  document.addEventListener('keydown', function (e) {
    // A colour button seen: this remote has them (Keymap.colors, for the legends on an Android box).
    if (e.keyCode >= 403 && e.keyCode <= 406 && typeof Keymap !== 'undefined' && Keymap.sawColor) Keymap.sawColor();
    // Burn-in protection: the first key after the screen dimmed only wakes it.
    if (typeof Burnin !== 'undefined' && Burnin.activity()) { e.preventDefault(); e.stopPropagation(); return; }
    keyMode();
    if (capture) { e.preventDefault(); var c = capture; capture = null; c(e.keyCode, action(e)); return; }
    var t = e.target;
    if (t && t.tagName === 'INPUT') {
      if (e.keyCode === K.BACK || e.keyCode === K.ESC) { t.blur(); dispatch('back', e); e.preventDefault(); }
      else if (e.keyCode === K.OK) { dispatch('submit', e); e.preventDefault(); }
      else if (e.keyCode === K.UP || e.keyCode === K.DOWN) { t.blur(); dispatch(e.keyCode === K.UP ? 'up' : 'down', e); e.preventDefault(); }
      return;
    }
    playKey = 'toggle';
    var a = e.keyCode === K.OK ? 'ok' : action(e);
    if (!a) return;
    e.preventDefault();
    // A box remote's button seen: from now on it counts as on this remote (Keymap.has).
    if (Keymap.saw) Keymap.saw(a);
    // Still holding the button that started a hold: every repeat belongs to that hold, even once the
    // menu it opened is up (otherwise the repeats count as OK and pick the menu's first item).
    // Some TVs don't flag repeats, so any keydown of the held button counts until it is let go.
    // A keyup can get lost, though: a press well after the last repeat is a new press.
    if (held && held.btn === a) {
      var t0 = Date.now();
      if (t0 - held.last < 1000) { held.last = t0; return; }   // repeats start within about half a second
      resetHeld();
    }
    // OK always supports hold (options menus everywhere); other buttons only when mapped.
    var longable = !modalH && (a === 'ok' || Keymap.hasLong(a));
    if (longable) {
      resetHeld();
      var h = { btn: a, fired: false, last: Date.now() };
      h.timer = setTimeout(function () { h.fired = true; dispatch(a === 'ok' ? 'hold' : 'long:' + a, null); }, 600);
      held = h;
      return;
    }
    if (a === 'ok') { dispatch('ok', e); return; }           // modal open: no hold needed
    // A colour button held where it has no hold of its own: one press, not one per repeat (each repeat could
    // land on the next screen and press it there too).
    if (e.repeat && (a === 'red' || a === 'green' || a === 'yellow' || a === 'blue')) return;
    if (e.repeat && (a === 'up' || a === 'down' || a === 'left' || a === 'right')) {
      pending = a;
      if (!raf) raf = requestAnimationFrame(flush);
      return;
    }
    dispatch(a, e);
  }, true);

  /* Buttons down right now, by action (isDown): a press can be told from the start of a hold before the
     remote's repeats begin, which on some TVs is well over half a second. */
  var downs = {};
  document.addEventListener('keydown', function (e) { var a = e.keyCode === K.OK ? 'ok' : action(e); if (a) downs[a] = Date.now(); }, true);
  window.addEventListener('blur', function () { downs = {}; });
  document.addEventListener('keyup', function (e) {
    var a0 = e.keyCode === K.OK ? 'ok' : action(e);
    if (a0) delete downs[a0];
    if (!held) return;
    var a = e.keyCode === K.OK ? 'ok' : action(e);
    if (a !== held.btn) return;
    var h = held; held = null;
    clearTimeout(h.timer);
    if (!h.fired) dispatch(a, e);
  }, true);

  /* ---------- modal list ---------- */
  var modal = U.$('modal'), mTitle = U.$('modalTitle'), mBody = U.$('modalBody');
  var mItems = [], mSel = 0, mTop = 0, M_VIS = 14;   // rows drawn at most; drawMenu() leaves out what doesn't fit the box
  // Magic Remote: clicking outside the box is the same as Back.
  modal.addEventListener('click', function (e) { if (e.target === modal && modalH) dispatch('back', null); });

  function close() { if (mSubStop) { mSubStop(); mSubStop = null; } modal.classList.add('hidden'); modal.classList.remove('side', 'notice'); if (mTabs) mTabs.style.display = 'none'; modal.querySelector('.modal-box').classList.remove('wide', 'panel', 'tabbed'); if (mLook) { modal.classList.remove(mLook); mLook = ''; } modalH = null; mBody.innerHTML = ''; if (onClose) { var f = onClose; onClose = null; f(); } }
  var onClose = null, mLook = '';     // mLook: a panel's own look (opts.look, on the overlay: Up next's card)

  /* Up to M_VIS rows show.  Rows that wrap onto two or three lines (long subtitle names, discussion
     #36) make fewer fit: the list then starts lower until the focused row is whole, and a last row
     that would be cut off by the bottom of the box is left out.  A heading ({ head: true }, grey, as in
     Settings) is never focused: the arrows and the pointer step over it, and it stays in view above the
     row under it. */
  function drawMenu() {
    mTop = U.clamp(mTop, Math.max(0, mSel - M_VIS + 1), mSel > 0 && mItems[mSel - 1].head ? mSel - 1 : mSel);
    fillMenu();
    // 2 px of slack: sizes are rounded to whole pixels, so a row that fits exactly can read 1 px over.
    var h = mBody.clientHeight + 2, f = mBody.children[mSel - mTop], cut = false;
    if (h && f && mBody.scrollHeight > h) {
      while (mTop < mSel && f.offsetTop + f.offsetHeight > h) { mTop++; fillMenu(); f = mBody.children[mSel - mTop]; }
      // A row cut off at the bottom peeks through the fade there, so it's clear there's more; any after it
      // are left out.
      var peek = true;
      for (var k = mBody.children.length - 1; k > 0; k--) {
        var e = mBody.children[k];
        if (e === f || e.offsetTop + e.offsetHeight <= h) break;
        cut = true;
        if (e.offsetTop < h - 24 && peek) { peek = false; continue; }
        e.style.visibility = 'hidden';
      }
    }
    // Fades at the top and bottom when there is more of the list that way.
    var shown = 0; for (var c = 0; c < mBody.children.length; c++) if (mBody.children[c].style.visibility !== 'hidden' && mBody.children[c].offsetTop + mBody.children[c].offsetHeight <= h) shown++;
    mBody.classList.toggle('more-up', mTop > 0);
    mBody.classList.toggle('more-down', cut || mTop + shown < mItems.length);
  }
  /* Line icons for menu rows ({ icon: 'play' }), drawn like the side menu's: 24 x 24, stroked. */
  var MICONS = {
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    rec: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    window: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/>',
    start: '<path d="M6 5v14M19 5l-9 7 9 7z"/>',
    replay: '<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 4v5h5"/>',
    history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    belloff: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    watch: '<path d="M6 3.5h12v17l-6-4-6 4z"/>',
    jump: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13.5v3.5M10.3 15.3l1.7 1.7 1.7-1.7"/>',
    now: '<circle cx="12" cy="12" r="8.5"/><circle class="fill" cx="12" cy="12" r="3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    move: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    hide: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><path d="M4 4l16 16"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    sort: '<path d="M4 6h10M4 12h7M4 18h4M18 5v14M15 16l3 3 3-3"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>',
    day: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'
  };
  // Draws the rows of the open menu that are in view, with headings, icons, values and the focused one.
  function fillMenu() {
    mBody.innerHTML = '';
    var icons = mItems.some(function (x) { return x.icon; });
    for (var i = mTop; i < Math.min(mItems.length, mTop + M_VIS); i++) {
      var it = mItems[i];
      if (it.head) { mBody.appendChild(U.el('div', 'mh' + (icons ? ' ind' : ''), T(it.label))); continue; }
      // A short note sits at the right ("on", "catch-up"); a longer one goes under the label instead of
      // wrapping into a narrow column there.
      var two = it.sub && (it.stack || String(it.sub).length > 24);
      var d = U.el('div', 'mi' + (it.stack ? ' stack' : '') + (two ? ' two' : '') + (icons ? ' ind' : '') + (it.danger ? ' danger' : '') + (i === mSel ? ' focus' : ''));
      if (icons) { var ic = U.el('i', 'mic'); if (it.icon && MICONS[it.icon]) ic.innerHTML = '<svg viewBox="0 0 24 24">' + MICONS[it.icon] + '</svg>'; d.appendChild(ic); }
      d.appendChild(U.el('span', '', it.raw ? it.label : T(it.label)));
      if (it.sub) d.appendChild(U.el('small', '', it.raw ? it.sub : T(it.sub)));
      (function (idx) {
        d.addEventListener('mousemove', function () { if (pointer && mSel !== idx) { mSel = idx; drawMenu(); } });
        d.addEventListener('click', function () { mSel = idx; dispatch('ok', null); });
      })(i);
      mBody.appendChild(d);
    }
  }

  /* A line under the title (opts.sub: what the menu is about, like the channel and time) and the box
     opening with a short rise. */
  var mSub = null, mSubStop = null;
  function heading(title, sub) {
    if (mLook) { modal.classList.remove(mLook); mLook = ''; }      // a menu after a panel with its own look: the usual box
    modal.classList.remove('side', 'notice');                      // a dialog or panel: the centred card (menu() makes it a side panel again)
    if (mTabs) mTabs.style.display = 'none';
    mBox.classList.remove('tabbed');
    mTitle.textContent = T(title); mTitle._en = title;
    if (!mSub) { mSub = U.el('div', 'modal-sub'); mTitle.parentNode.insertBefore(mSub, mTitle.nextSibling); }
    if (mSubStop) { mSubStop(); mSubStop = null; }
    mSub.textContent = '';
    var sp = document.createElement('span'); sp.textContent = sub ? T(sub) : ''; mSub.appendChild(sp);
    mSub.style.display = sub ? '' : 'none';
    mSub.classList.remove('mq');
    // Longer than the box (a channel and its programme, say): it scrolls by, like a long title in the guide (discussion #36).
    if (sub) setTimeout(function () { var over = sp.offsetWidth - mSub.clientWidth; if (over > 4 && mSub.firstChild === sp) { mSub.classList.add('mq'); mSubStop = marquee(sp, over + 8); } }, 400);
    if (modal.classList.contains('hidden')) { mBox.classList.remove('enter'); void mBox.offsetWidth; mBox.classList.add('enter'); }
  }
  /* A menu, as a panel down the right of the screen (the picture stays in view on the left).  Rows that carry
     tab: 'Name' are shown a tab at a time, the tabs across the top in the order they first appear; ◀ ▶ (or a
     click) change tabs, ▲ ▼ move, OK picks, Back closes.  opts.tab: the tab to open on; else the one holding the
     current row, else the first.  Rows with no tab go in the first.  Fewer than two tabs: one plain list.
     opts.notice: something the TV brings up by itself (a reminder, a close game, a channel slow to start): a small
     card in the bottom corner over the picture instead of the panel, answered the same way.
     opts.pass: buttons the card doesn't take (['chup', 'chdown']): it closes, opts.onPass(a) runs, and the button
     goes on to the screen under it, as if the card hadn't been there (D500: CH +/- did nothing over "Still starting"). */
  var mTabs = null;
  /* A menu opened with opts.nest (the player's Options): a menu one of its rows opens (Audio, Subtitles, Quality...)
     goes back to it with Back, on the same tab and row, instead of closing everything.  Kept for a few seconds after
     OK, so a list read from a server first (Plex's subtitle search) still finds its way back. */
  var nestBack = null;
  /* A menu over the screen: rows with icons, sub-lines, values that change with ◀ ▶, tabs, and Back to where it came
     from.  The menu's rows are translated here. */
  function menu(title, items, onBack, opts) {
    if (!onBack && nestBack && Date.now() - nestBack.at < 8000) onBack = nestBack.fn;
    nestBack = null;
    var all = items.filter(Boolean), tabs = [], tab = 0;
    all.forEach(function (x) { if (x.tab && tabs.indexOf(x.tab) < 0) tabs.push(x.tab); });
    if (tabs.length < 2) tabs = [];
    if (tabs.length) {
      var want = opts && opts.tab ? tabs.indexOf(opts.tab) : -1, cur = all.filter(function (x) { return x.current && !x.head; })[0];
      tab = want >= 0 ? want : cur && cur.tab ? Math.max(0, tabs.indexOf(cur.tab)) : 0;
    }
    var rows = [];
    function show() {
      mItems = tabs.length ? all.filter(function (x) { return (x.tab || tabs[0]) === tabs[tab]; }) : all.slice();
      mTop = 0; rows = [];
      if (!mItems.length) mItems = [{ label: 'Nothing to choose from' }];      // an empty list is never a dead end
      mItems.forEach(function (x, i) { if (!x.head) rows.push(i); });
      if (!rows.length) { mItems.push({ label: 'Nothing to choose from' }); rows.push(mItems.length - 1); }
      mSel = mItems.findIndex(function (x) { return x.current && !x.head; });
      if (opts && opts.at != null && mItems[opts.at] && !mItems[opts.at].head && opts.atTab === tab) mSel = opts.at;   // back from a nested menu
      if (mSel < 0) mSel = rows[0];
      drawTabs();
      drawMenu();
    }
    function drawTabs() {
      if (!mTabs) { mTabs = U.el('div', 'mtabs'); mBody.parentNode.insertBefore(mTabs, mBody); }
      mTabs.innerHTML = '';
      mTabs.style.display = tabs.length ? '' : 'none';
      mBox.classList.toggle('tabbed', !!tabs.length);
      tabs.forEach(function (name, i) {
        var t = U.el('div', i === tab ? 'on' : '', T(name));
        t.addEventListener('click', function () { if (tab !== i) { tab = i; show(); } });
        mTabs.appendChild(t);
      });
    }
    heading(title, opts && opts.sub);
    mBox.classList.remove('panel');
    modal.classList.add(opts && opts.notice ? 'notice' : 'side');
    modal.classList.remove('hidden');
    show();
    modalH = function (a) {
      // Past either end of a menu: round to the other end (one press, not while the arrow is held).
      var at = rows.indexOf(mSel);
      if (opts && opts.pass && opts.pass.indexOf(a) >= 0) { close(); if (opts.onPass) opts.onPass(a); dispatch(a, null); return true; }
      if (a === 'up') { if (at > 0) { mSel = rows[at - 1]; drawMenu(); } else if (rows.length > 2 && !repeating) { mSel = rows[rows.length - 1]; drawMenu(); } }
      else if (a === 'down') { if (at < rows.length - 1) { mSel = rows[at + 1]; drawMenu(); } else if (rows.length > 2 && !repeating) { mSel = rows[0]; drawMenu(); } }
      // A row with a value to change (a form: recrules.js): Left and Right step it, Channel up and down by more.
      else if ((a === 'left' || a === 'right' || a === 'chup' || a === 'chdown') && mItems[mSel] && mItems[mSel].step) { mItems[mSel].step(a === 'left' || a === 'chdown' ? -1 : 1, a === 'chup' || a === 'chdown'); drawMenu(); }
      else if ((a === 'left' || a === 'right') && tabs.length) { var n = tab + (a === 'left' ? -1 : 1); if (n >= 0 && n < tabs.length) { tab = n; show(); } }
      else if (a === 'ok') {
        var it = mItems[mSel], at0 = mSel, tab0 = tab;
        close();
        if (opts && opts.nest) nestBack = { at: Date.now(), fn: function () { menu(title, items, onBack, Object.assign({}, opts, { tab: tabs[tab0], at: at0, atTab: tab0 })); } };
        if (it && it.action) it.action();
      }
      else if (a === 'back') { close(); if (onBack) onBack(); }
      return true;
    };
  }

  /* A choice by poster (Fix match: several films of one name, told apart by their poster and year): a row of
     posters, ◀ ▶ to move, OK to pick.  items: { label, sub, poster, note, action }.  Under the row: the focused one's
     name, its year and votes, and the start of its summary. */
  function posters(title, items, onBack, opts) {
    var list = items.filter(Boolean), at = 0, VIS = 5;
    if (!list.length) return menu(title, [], onBack, opts);
    heading(title, opts && opts.sub);
    mBox.classList.remove('panel'); mBox.classList.add('wide');
    mBody.innerHTML = '';
    var row = U.el('div', 'pick-row'), info = U.el('div', 'pick-info');
    mBody.appendChild(row); mBody.appendChild(info);
    function draw() {
      row.innerHTML = '';
      var from = Math.max(0, Math.min(at - 2, list.length - VIS));
      for (var i = from; i < Math.min(list.length, from + VIS); i++) (function (x, i) {
        var c = U.el('div', 'pick-card' + (i === at ? ' sel' : '')), art = U.el('div', 'pick-art');
        if (x.poster) { var im = U.el('img'); im.decoding = 'async'; im.onerror = function () { if (!(typeof Net !== 'undefined' && Net.retryImage && Net.retryImage(this))) { this.remove(); art.appendChild(U.el('span', 'pick-none', x.label)); } }; im.src = x.poster; art.appendChild(im); }
        else art.appendChild(U.el('span', 'pick-none', x.label));
        c.appendChild(art);
        c.appendChild(U.el('div', 'pick-name', x.label));
        if (x.sub) c.appendChild(U.el('div', 'pick-sub', x.sub));
        c.addEventListener('click', function () { close(); if (x.action) x.action(); });
        row.appendChild(c);
      })(list[i], i);
      var f = list[at]; info.innerHTML = '';
      info.appendChild(U.el('b', '', f.label + (f.sub ? '   ·   ' + f.sub : '')));
      if (f.note) info.appendChild(U.el('p', '', f.note));
      info.appendChild(U.el('small', '', (at + 1) + ' / ' + list.length));
    }
    modal.classList.remove('hidden'); draw();
    modalH = function (a) {
      if (a === 'left' && at > 0) { at--; draw(); }
      else if (a === 'right' && at < list.length - 1) { at++; draw(); }
      else if (a === 'ok') { var it = list[at]; close(); if (it.action) it.action(); }
      else if (a === 'back') { close(); if (onBack) onBack(); }
      return true;
    };
  }

  /* Side-by-side lists in one box (a title's Audio and Subtitles): cols = [{ title, rows: [{ label, sub, current,
     action }] }].  ▲ ▼ along a list, ◀ ▶ to the next list (the row nearest across), OK picks (the box closes and the
     row's action runs), Back closes.  The current row of each list carries a tick; the focus starts on the first
     list's current row. */
  function columns(title, cols, onBack, opts) {
    var list = (cols || []).filter(function (c) { return c && c.rows && c.rows.length; });
    if (!list.length) return menu(title, [], onBack, opts);
    heading(title, opts && opts.sub);
    mBox.classList.remove('panel'); mBox.classList.add('wide');
    var c = 0, r = list.map(function (x) { return Math.max(0, x.rows.findIndex(function (y) { return y.current; })); });
    function draw() {
      mBody.innerHTML = '';
      var wrap = U.el('div', 'colpick');
      list.forEach(function (col, ci) {
        var box = U.el('div', 'colpick-col');
        box.appendChild(U.el('div', 'colpick-head', T(col.title)));
        col.rows.forEach(function (x, ri) {
          var row = U.el('div', 'colpick-row' + (ci === c && ri === r[ci] ? ' sel' : '') + (x.current ? ' current' : ''));
          row.appendChild(U.el('span', 'colpick-tick', x.current ? '✓' : ''));
          row.appendChild(U.el('span', 'colpick-label', x.label));
          if (x.sub) row.appendChild(U.el('span', 'colpick-sub', x.sub));
          row.addEventListener('click', function () { close(); if (x.action) x.action(); });
          box.appendChild(row);
        });
        wrap.appendChild(box);
      });
      mBody.appendChild(wrap);
    }
    modal.classList.remove('hidden'); draw();
    modalH = function (a) {
      var rows = list[c].rows;
      if (a === 'up' && r[c] > 0) { r[c]--; draw(); }
      else if (a === 'down' && r[c] < rows.length - 1) { r[c]++; draw(); }
      else if ((a === 'left' && c > 0) || (a === 'right' && c < list.length - 1)) { var was = r[c]; c += a === 'left' ? -1 : 1; r[c] = Math.min(was, list[c].rows.length - 1); draw(); }
      else if (a === 'ok') { var it = rows[r[c]]; close(); if (it && it.action) it.action(); }
      else if (a === 'back') { close(); if (onBack) onBack(); }
      return true;
    };
  }

  /* typing(value, setHint): called as you type (My media's search shows results behind the box as you go). */
  /* cancelled(): Cancel or Back (a form that opened it goes back to itself). */
  function prompt(title, value, done, hint, secret, okLabel, typing, cancelled) {
    heading(title);
    mBody.innerHTML = '';
    var inp = U.el('input');
    inp.type = secret ? 'password' : 'text'; inp.value = value || ''; inp.spellcheck = false;
    mBody.appendChild(inp);
    if (hint) mBody.appendChild(U.el('div', 'mi', T(hint)));
    if (typing) {
      var live = U.el('div', 'mi prompt-live'); mBody.appendChild(live);
      inp.addEventListener('input', function () { typing(inp.value, function (t) { live.textContent = t ? T(t) : ''; }); });
    }
    var ok = U.el('div', 'mi', T(okLabel || 'Save')), cancel = U.el('div', 'mi', T('Cancel'));
    ok.addEventListener('click', function () { var v = inp.value; close(); done(v); });
    var drop = function () { close(); if (cancelled) cancelled(); };
    cancel.addEventListener('click', drop);
    mBody.appendChild(ok); mBody.appendChild(cancel);
    modal.classList.remove('hidden');
    /* On an Android box the text box waits for OK, which brings up the box's keyboard (Settings search and every
       other prompt had none there, #36): focused before that, the box gives the press to a keyboard that isn't
       up.  When the keyboard goes away the box lets go of focus again, as the Search screen does. */
    var f = 0, box = typeof Platform !== 'undefined' && !!Platform.box;
    function paint() { ok.classList.toggle('focus', f === 1); cancel.classList.toggle('focus', f === 2); if (f === 0 && !box) inp.focus(); else if (f !== 0) inp.blur(); }
    function typeNow() { inp.focus(); if (box && Platform.keyboard) Platform.keyboard(); }
    if (box) window.addEventListener('tivibro-keyboard-gone', function gone() { if (!inp.isConnected) window.removeEventListener('tivibro-keyboard-gone', gone); else if (document.activeElement === inp) inp.blur(); });
    paint();
    modalH = function (a) {
      if (a === 'submit') { var v = inp.value; close(); done(v); }
      else if (a === 'down') { f = Math.min(2, f + 1); paint(); }
      else if (a === 'up') { f = Math.max(0, f - 1); paint(); }
      else if (a === 'ok') {
        if (f === 0) typeNow();
        else if (f === 1) { var v2 = inp.value; close(); done(v2); }
        else drop();
      } else if (a === 'back') drop();
      return true;
    };
  }

  // Four digit PIN pad.  Number keys type; Up/Down change a digit for remotes without numbers.
  function pin(title, done, cancel) {
    heading(title);
    mBody.innerHTML = '';
    // A lock over the four boxes, so the box reads as "locked" at a glance.
    var lock = U.el('div', 'pinlock'); lock.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    mBody.appendChild(lock);
    var row = U.el('div', 'pinrow'), boxes = [], digits = ['', '', '', ''], pos = 0;
    for (var i = 0; i < 4; i++) { var b = U.el('span', 'pinbox'); boxes.push(b); row.appendChild(b); }
    mBody.appendChild(row);
    mBody.appendChild(U.el('div', 'mi', T('Number keys to type, or Up and Down to pick a digit')));
    modal.classList.remove('hidden');
    function paint() { boxes.forEach(function (b, i) { b.textContent = digits[i] ? '•' : ''; b.classList.toggle('focus', i === pos); }); }
    function finish() { var v = digits.join(''); close(); done(v); }
    paint();
    modalH = function (a) {
      if (a.indexOf('num') === 0) { digits[pos] = a.slice(3); if (pos < 3) pos++; else return finish(), true; }
      else if (a === 'up' || a === 'down') { var d = +(digits[pos] || 0); digits[pos] = String((d + (a === 'up' ? 1 : 9)) % 10); }
      else if (a === 'right') pos = Math.min(3, pos + 1);
      else if (a === 'left') pos = Math.max(0, pos - 1);
      else if (a === 'ok') { if (digits.every(Boolean)) return finish(), true; pos = Math.min(3, pos + 1); }
      else if (a === 'back') { close(); if (cancel) cancel(); return true; }
      paint();
      return true;
    };
  }

  /* A box with your own content and a row of buttons (◀ ▶ between them, OK presses one).
     buttons: [{ label, action }]; the first is focused.  Back closes it and calls onBack.
     opts.look: a class for the overlay while it's open, for a panel drawn its own way (upnext.js). */
  var mBox = modal.querySelector('.modal-box');
  // A panel over the screen: a title, a body of any content, and buttons, with Back to where it came from.
  function panel(title, body, buttons, onBack, opts) {
    heading(title, opts && opts.sub);
    if (opts && opts.look) { mLook = opts.look; modal.classList.add(mLook); }
    /* A long menu before it leaves its fades on the body (drawMenu's more-up and more-down, a mask): a panel has
       none of its own, and on Up next the mask hid all but a strip at the top. */
    mBody.classList.remove('more-up', 'more-down');
    mBody.innerHTML = '';
    mBox.classList.add('wide');
    // Long text gives way to the buttons, which always show whole at the bottom (discussion #36).
    mBox.classList.add('panel');
    mBody.appendChild(body);
    var row = U.el('div', 'mbtns'), els = [], f = 0;
    buttons.forEach(function (b, i) {
      var d = U.el('div', 'btn', T(b.label)); els.push(d); row.appendChild(d);
      d.addEventListener('click', function () { f = i; dispatch('ok', null); });
    });
    mBody.appendChild(row);
    function paint() { els.forEach(function (d, i) { d.classList.toggle('focus', i === f); }); }
    paint();
    modal.classList.remove('hidden');
    /* Text longer than the box (a .pscroll inside it, discussion #36): Up and Down scroll it, Left and Right
       move between the buttons, and fades at the top and bottom say there's more. */
    var sc = body.querySelector && body.querySelector('.pscroll');
    function fades() { if (!sc) return; sc.classList.toggle('more-up', sc.scrollTop > 2); sc.classList.toggle('more-down', sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2); }
    if (sc) setTimeout(fades, 0);
    function scrollBy(d) {
      if (!sc || sc.scrollHeight <= sc.clientHeight + 2) return false;
      // Already at that end: the press moves between the buttons instead.
      if (d > 0 ? sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2 : sc.scrollTop <= 0) return false;
      sc.scrollTop = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, sc.scrollTop + d * Math.round(sc.clientHeight * 0.6)));
      fades(); return true;
    }
    modalH = function (a) {
      if ((a === 'up' || a === 'down') && scrollBy(a === 'down' ? 1 : -1)) {}
      else if (a === 'left' || a === 'up') { f = Math.max(0, f - 1); paint(); }
      else if (a === 'right' || a === 'down') { f = Math.min(els.length - 1, f + 1); paint(); }
      else if (a === 'ok') { var b = buttons[f]; close(); if (b.action) b.action(); }
      else if (a === 'back') { close(); if (onBack) onBack(); }
      return true;
    };
  }

  // Focus starts on Cancel, so a second press of OK by mistake never deletes or restores anything.
  function confirm(title, yesLabel, yes) {
    // Deleting, removing or clearing something shows in red.
    menu(title, [{ label: yesLabel, action: yes, danger: /^(delete|remove|forget|erase|reset|clear|unpair)\b/i.test(yesLabel || '') }, { label: 'Cancel', current: true }]);
  }

  /* ---------- chrome ---------- */
  /* The clock in the corner: the date first when Settings says, and the weather after it when Weather by the clock is
     on (weather.js, asked again here when it's due, and this drawn again when it answers). */
  var wxHooked = false;
  function clock() {
    var c = U.$('clock'), now = new Date();
    c.textContent = (Store.settings.clockDate ? now.toLocaleDateString(typeof I18n !== 'undefined' && I18n.lang() !== 'en' ? I18n.locale() : undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + '  ' : '') + U.hhmm(Date.now());
    if (typeof Weather !== 'undefined') {
      if (!wxHooked) { wxHooked = true; Weather.onChange(clock); }
      if (Store.settings.showClock) Weather.refresh();
      var wx = Weather.html('wx-clock'); if (wx) c.insertAdjacentHTML('beforeend', wx);
    }
    c.style.display = Store.settings.showClock ? '' : 'none';
    if (loadingOn) placeLoading();
  }
  /* The small ring by the clock while something for the lists is still coming and nothing else on the screen says so:
     the network helper starting under a list already shown (app.js), the channels being read again, what's on for the
     rows showing (epg.js).  what: which of them, on: it began or ended.  Only for one that takes a moment, so it
     doesn't blink at every quick answer. */
  var loadingWhat = {}, loadingOn = false, loadingT = 0, LOADING_MS = 500;
  function placeLoading() {
    var c = U.$('clock'), w = c.style.display === 'none' ? 0 : c.offsetWidth;
    U.$('loadRing').style.right = (w ? 56 + w + 16 : 56) + 'px';
  }
  function loading(what, on) {
    if (!!loadingWhat[what] === !!on) return;
    if (on) loadingWhat[what] = 1; else delete loadingWhat[what];
    var any = Object.keys(loadingWhat).length > 0;
    if (!any) { clearTimeout(loadingT); loadingT = 0; if (loadingOn) { loadingOn = false; U.$('loadRing').classList.add('hidden'); } return; }
    if (loadingOn || loadingT) return;
    loadingT = setTimeout(function () { loadingT = 0; loadingOn = true; placeLoading(); U.$('loadRing').classList.remove('hidden'); }, LOADING_MS);
  }
  setInterval(clock, 15000); clock();

  /* ---------- the side menu open over a page ----------
     A page still loading when the side menu opens (Movies, Shows, My media, a Plex title) finishes behind it, and took
     the remote's buttons and the hints from the menu: ▲ ▼ moved the posters under it.  What it asks for here waits
     until the menu closes back onto it. */
  var sideKeys = null, late = null, lateHints = null;
  function menuUp() { return !!sideKeys && handler === sideKeys; }
  // The side menu takes the buttons (fn), or null: it closed.
  function menuKeys(fn) { sideKeys = fn; late = lateHints = null; if (fn) handler = fn; }
  // A page's own buttons (and its set in Settings > Remote and buttons, when it has one).
  function pageKeys(fn, context) {
    if (menuUp()) { late = { fn: fn, context: context }; return; }
    handler = fn; if (context && typeof Keymap !== 'undefined') Keymap.setContext(context);
  }
  // The menu closes back onto the page: [back] is the page as it was when the menu opened, then what it asked for since.
  function menuBack(back) {
    var h = late, hh = lateHints; menuKeys(null);
    back();
    if (h && handler !== h.fn) { pageKeys(h.fn, h.context); if (hh) hints(hh); }
  }

  var lastHints = [], lastSig = '', lastFirst = null;
  var COLORS = { red: 1, green: 1, yellow: 1, blue: 1 };
  /* Shows the button hints along the bottom (colour buttons left out on a remote without them), only rebuilding when
     they changed. */
  function hints(list) {
    if (menuUp()) { lateHints = list; return; }
    // A remote without colour buttons (most Android TV boxes): their hints left out (Keymap.colors).
    var noColors = typeof Keymap !== 'undefined' && Keymap.colors && !Keymap.colors();
    list = (list || []).filter(function (x) { return x && !(noColors && COLORS[x[0]]); });
    // The guide asks on every move: the same hints again change nothing (no rebuilding, no measuring).
    var sig = (typeof I18n !== 'undefined' ? I18n.lang() : '') + JSON.stringify(list), h = U.$('hints');
    if (sig === lastSig && h.firstChild === lastFirst) return;           // (the side menu puts back what it covered)
    lastSig = sig;
    lastHints = list;
    h.innerHTML = '';
    list.forEach(function (x) {
      var s = U.el('span');
      var key = x[2] || x[0];
      if (key) { s.setAttribute('data-key', key); s.className = 'clickable'; }
      // A whole hint in the language, else its parts ("Back  Guide": the button, then what it does).
      var tx = T(x[1]);
      if (tx === x[1] && String(x[1]).indexOf('  ') > 0) tx = String(x[1]).split('  ').map(T).join('  ');
      hintBody(s, COLORS[x[0]] ? x[0] : '', tx);
      h.appendChild(s);
    });
    lastFirst = h.firstChild;
    fitSoon();
  }
  /* One hint's look, the same in the bottom bar and the player's panel: a colour button as its dot, else the
     button's name before two spaces as a key cap ("OK  Watch": [OK] Watch).  [tx] is already in the language. */
  function hintBody(s, color, tx) {
    tx = String(tx == null ? '' : tx);
    if (color) { s.appendChild(U.el('b', 'k-' + color)); s.appendChild(document.createTextNode(tx)); return; }
    var at = tx.indexOf('  ');
    if (at > 0 && at <= 14) { s.appendChild(U.el('kbd', 'kc', tx.slice(0, at))); s.appendChild(document.createTextNode(' ' + tx.slice(at + 2).replace(/^ +/, ''))); return; }
    s.appendChild(document.createTextNode(tx));
  }
  /* Measured once the key's work is done, just before the screen is drawn (a frame), not in the middle of it:
     measuring there makes the TV lay out the whole page twice per key. */
  var fitting = 0;
  function fitSoon() {
    if (fitting) return;
    var go = function () { fitting = 0; var h = U.$('hints'); if (h && lastHints.length) fitHints(h); };
    fitting = typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(go) : setTimeout(go, 16);
  }
  /* Longer languages: hints that don't fit in one line close up and get a little smaller, then the last
     ones go, rather than run off the screen. */
  function fitHints(h) {
    h.classList.remove('tight');
    [].forEach.call(h.children, function (c) { c.style.display = ''; });
    if (!h.clientWidth || h.scrollWidth <= h.clientWidth + 1) return;
    h.classList.add('tight');
    for (var i = h.children.length - 1; i > 0 && h.scrollWidth > h.clientWidth + 1; i--) h.children[i].style.display = 'none';
  }
  // The room for them changes with the menu (open, hidden in the guide grid): fit them again then.
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function () { if (lastHints.length) fitSoon(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  /* Scrolling a line that doesn't fit (discussion #36): el moves left by `over` px, waits, comes back, again.
     Text in Japanese, Chinese or Korean steps a few characters at a time, which reads better than a glide.
     o.moving(on), when given, is told when the line starts moving and when it is back at its start, so the line
     can keep its "…" while it rests (the guide's focused title looked cut off mid-word).  Returns a stop function. */
  var CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/;
  /* Scrolls a line that doesn't fit: moves it left by over, waits, comes back, again (CJK text steps a few characters
     at a time).  Returns a stop function. */
  function marquee(el, over, o) {
    o = o || {};
    var t = 0, speed = o.speed || 85, pause = o.pause || 1600, stepped = CJK.test(el.textContent || '');
    var fs = parseFloat(getComputedStyle(el).fontSize) || 24, step = fs * 3;
    function back() { el.style.transition = 'none'; el.style.transform = ''; if (o.moving) o.moving(false); t = setTimeout(go, pause); }
    function go() {
      if (o.moving) { o.moving(true); void el.offsetWidth; }       // laid out as it moves before the transition starts
      if (!stepped) {
        var secs = Math.max(2, over / speed);
        el.style.transition = 'transform ' + secs + 's linear'; el.style.transform = 'translateX(-' + over + 'px)';
        t = setTimeout(back, secs * 1000 + pause);
        return;
      }
      var x = 0;
      (function hop() {
        x = Math.min(over, x + step);
        el.style.transition = 'transform .25s ease-out'; el.style.transform = 'translateX(-' + x + 'px)';
        t = setTimeout(x >= over ? back : hop, x >= over ? 250 + pause : 900);
      })();
    }
    t = setTimeout(go, o.delay || 0);
    return function () { clearTimeout(t); el.style.transition = 'none'; el.style.transform = ''; if (o.moving) o.moving(false); };
  }

  return {
    // Still held: down, and not for so long without a repeat that its keyup must have been lost.
    isDown: function (a) { var t = downs[a]; return !!t && Date.now() - t < 1500; },
    marquee: marquee,
    posters: posters,
    setHandler: function (fn) { handler = fn; },
    pageKeys: pageKeys, menuKeys: menuKeys, menuBack: menuBack,
    columns: columns,
    get handler() { return handler; },
    getHandler: function () { return handler; },
    // When the button being handled was pressed (performance.now()'s clock), and fn(t) once the screen shows the change.
    keyAt: function () { return inKey ? keyAt : pnow(); }, now: pnow, afterPaint: afterPaint,
    get modalOpen() { return !!modalH; },
    // The way back to the player's Options for a menu about to open from it (taken by that menu), or null.
    pendingBack: function () { return nestBack && Date.now() - nestBack.at < 8000 ? nestBack.fn : null; },
    get menuAt() { return modalH ? mSel : -1; },   // the open menu's focused row (tests)
    get menuLabels() { return modalH ? mItems.map(function (x) { return x.label == null ? x.label : String(x.label); }) : []; },   // every row of the open menu, also those scrolled out of view (tests)
    get pointer() { return pointer; },
    get lastInput() { return lastInput; },
    get lastKeyTime() { return lastKeyTime; },     // when a button was last handled (Date.now()), for Up next's Still watching?
    get repeating() { return repeating; },     // true while a held arrow is auto-repeating
    get playKey() { return playKey; },
    press: function (a) { dispatch(a, null); },
    loading: loading,
    hold: hold, get held() { return waiting ? waiting.length : 0; },
    // A menu that shows live values (Stream info) redraws itself while it is the one open.
    menuOpen: function (title) { return !!modalH && !modal.classList.contains('hidden') && (mTitle._en || mTitle.textContent) === title; },
    redrawMenu: function () { if (modalH) drawMenu(); },
    icon: function (n) { return MICONS[n] ? '<svg viewBox="0 0 24 24">' + MICONS[n] + '</svg>' : ''; },
    rehint: function () { hints(lastHints); },   // again in a new language
    menu: menu, prompt: prompt, confirm: confirm, pin: pin, clock: clock, panel: panel, set onClose(f) { onClose = f; },
    captureNext: function (fn) { capture = fn; }, close: close, hints: hints, hintBody: hintBody
  };
})();
