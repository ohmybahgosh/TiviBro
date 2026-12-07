/* Where TiviBro runs (app/js/platform.js), and that the Android app's TV face stays out of the way on webOS: on a TV
   (no window.TiviBroAndroid) nothing Android is switched on, only platform.js and net.js know the Android bridge,
   and the TV package never carries the Android helper start (scripts/build.sh checks that too).
     node tests/unit/platform.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '../..');
const src = fs.readFileSync(path.join(ROOT, 'app/js/platform.js'), 'utf8');
const load = (win) => { const c = { window: win }; if (win.PalmServiceBridge) c.PalmServiceBridge = win.PalmServiceBridge; vm.createContext(c); vm.runInContext(src + '\nthis.P = Platform;', c); return c.P; };

// A webOS TV: Android is off, webOS on, and nothing asks an app that isn't there.
let P = load({ PalmServiceBridge: function () {} });
assert.ok(!P.android && P.webos, 'on webOS: not Android');
assert.strictEqual(Object.keys(P.device()).length, 0, 'no box facts on webOS');
assert.strictEqual(P.exit(), false, 'Exit is left to webOS');
// The Android app's TV face: its bridge, its box.
let left = 0;
P = load({ TiviBroAndroid: { device: () => JSON.stringify({ manufacturer: 'NVIDIA', model: 'SHIELD Android TV', android: '11', memMB: 3000 }), exit: () => { left++; } } });
assert.ok(P.android && !P.webos, 'on the Android TV face');
assert.strictEqual(P.name(), 'NVIDIA SHIELD Android TV, Android 11');
assert.ok(P.exit() && left === 1, 'Exit goes to the app');
// An app without device(): a plain name, no error.
assert.strictEqual(load({ TiviBroAndroid: {} }).name(), 'Android TV box');

// Only platform.js and net.js may talk to the Android bridge: everything else asks Platform.
const js = fs.readdirSync(path.join(ROOT, 'app/js')).filter((f) => /\.js$/.test(f));
const talkers = js.filter((f) => /TiviBroAndroid/.test(fs.readFileSync(path.join(ROOT, 'app/js', f), 'utf8')));
assert.deepStrictEqual(talkers.sort(), ['net.js', 'platform.js'], 'files that use the Android bridge: ' + talkers.join(', '));
// Every Platform check in the app is guarded, so files loaded without platform.js (tests, the editor) still run.
js.forEach((f) => {
  const t = fs.readFileSync(path.join(ROOT, 'app/js', f), 'utf8');
  if (f === 'platform.js') return;
  const bare = t.split('\n').filter((l) => /\bPlatform\.(android|exit|name|device)/.test(l) && !/typeof Platform !== 'undefined'/.test(l) && !/^\s*(\/\/|\*)/.test(l));
  assert.deepStrictEqual(bare, [], f + ' uses Platform without checking it is there');
});
// No screen sets a picture's visibility to 'visible': it overrides the hidden screen in fullscreen, and on a box, where the
// picture is under the page, it stays drawn over the video (channel logos, then show posters, issue #319).  '' shows it.
fs.readdirSync(path.join(ROOT, 'app/js')).filter((f) => /\.js$/.test(f)).forEach((f) => {
  const t = fs.readFileSync(path.join(ROOT, 'app/js', f), 'utf8');
  const bad = t.split('\n').filter((l) => /visibility\s*=[^=][^;]*'visible'/.test(l) && !/^\s*(\/\/|\*)/.test(l));
  assert.deepStrictEqual(bad, [], f + " sets visibility to 'visible'");
});
// The TV package leaves the Android helper start out.
assert.ok(/--exclude=\.\/android\.js/.test(fs.readFileSync(path.join(ROOT, 'scripts/build.sh'), 'utf8')), 'build.sh leaves service/android.js out of the IPK');
console.log('all platform checks passed');
