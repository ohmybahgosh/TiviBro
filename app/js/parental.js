/* Parental controls: a 4 digit PIN guarding blocked channels/groups and, optionally, Settings. */
var Parental = (function () {
  'use strict';
  var unlocked = false, fails = 0, lockUntil = 0;

  function hash(pin) { return U.hash('tivibro:' + pin + ':pin'); }
  function enabled() { return !!Store.settings.pin; }
  function scope(kind) { var s = Store.settings.pinScope; return s === 'both' || s === kind; }

  // cancel (optional): the PIN box closed, a wrong PIN, or the wait after too many (Who's watching, profiles.js).
  function check(cb, title, cancel) {
    if (Date.now() < lockUntil) { U.toast('Too many wrong PINs.  Try again in ' + Math.ceil((lockUntil - Date.now()) / 1000) + 's'); if (cancel) cancel(); return; }
    UI.pin(title || 'Enter PIN', function (v) {
      if (hash(v) === Store.settings.pin) {
        fails = 0;
        if (Store.settings.pinStay) unlocked = true;
        cb();
      } else {
        fails++;
        if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
        U.toast('Wrong PIN');
        if (cancel) cancel();
      }
    }, cancel);
  }

  // Run cb now, or after the PIN, depending on what is being opened.
  function gate(kind, target, cb) {
    // A Kids profile (profiles.js): a channel outside its groups doesn't play, whatever asked for it (a number, a reminder, the phone).
    if (kind === 'channels' && target && !kidOk(target)) { U.toast(typeof I18n !== 'undefined' ? I18n.t('Not in this profile') : 'Not in this profile'); return; }
    if (!enabled() || unlocked || !scope(kind)) return cb();
    if (kind === 'channels' && target && !Library.isBlocked(target)) return cb();
    check(cb, kind === 'settings' ? 'Enter PIN to open Settings' : 'This channel is blocked');
  }

  // Whether the profile in use may watch channel c (always, outside a Kids profile).
  function kidOk(c) { return !(typeof Profiles !== 'undefined' && Profiles.kids() && Library.kidOk && !Library.kidOk(c)); }

  function setPin(done) {
    UI.pin('Choose a 4 digit PIN', function (a) {
      UI.pin('Enter it again', function (b) {
        if (a !== b) { U.toast('The PINs did not match'); return; }
        Store.settings.pin = hash(a); Store.saveSettings(); unlocked = false;
        U.toast('PIN saved'); if (done) done();
      });
    });
  }
  function change(done) { if (!enabled()) return setPin(done); check(function () { setPin(done); }, 'Enter current PIN'); }
  function remove(done) { check(function () { Store.settings.pin = ''; Store.saveSettings(); U.toast('PIN removed'); if (done) done(); }, 'Enter current PIN'); }

  /* The phone app's Settings: allowed when Settings has no PIN (or it's open on the TV), or with the PIN
     typed on the phone.  Wrong PINs count toward the same 30 second lock as on the TV. */
  function phoneOk(pin) {
    if (!enabled() || unlocked || !scope('settings')) return true;
    if (Date.now() < lockUntil) throw Object.assign(new Error('Too many wrong PINs.  Try again in ' + Math.ceil((lockUntil - Date.now()) / 1000) + 's.'), { code: 'pin' });
    if (pin == null || pin === '') throw Object.assign(new Error('Settings on this TV are locked with a PIN.'), { code: 'pin' });
    if (hash(String(pin)) === Store.settings.pin) { fails = 0; return true; }
    fails++; if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
    throw Object.assign(new Error('Wrong PIN'), { code: 'pin' });
  }
  // ask(title, cb): the PIN now, whatever it guards (leaving a Kids profile, profiles.js).
  return { gate: gate, ask: function (title, cb, cancel) { check(cb, title, cancel); }, change: change, remove: remove, enabled: enabled, phoneOk: phoneOk, lock: function () { unlocked = false; },
    blockedOk: function (c) { return kidOk(c) && (!enabled() || unlocked || !scope('channels') || !Library.isBlocked(c)); } };
})();
