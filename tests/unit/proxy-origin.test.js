/* Who may use the helper (service/proxy.js ownOrigin): TiviBro's own page and the TV's player, never a web site.
   The Android TV face's page has an https origin of its own, let in only where android.js names it.
     node tests/unit/proxy-origin.test.js */
'use strict';
const proxy = require('../../service/proxy.js');
let fails = 0;
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails++; };
const own = proxy._ownOrigin;
ok('no Origin (the player, curl) and a file page ("null") are TiviBro', own(undefined) && own('null') && own('file://'));
ok('the helper\'s own address is fine', own('http://127.0.0.1:47811'));
ok('a web site is turned away', !own('https://example.com') && !own('http://192.168.1.5'));
ok('the Android page\'s origin is turned away until android.js names it (webOS never does)', !own('https://appassets.androidplatform.net'));
proxy.allowOrigin('https://appassets.androidplatform.net');
ok('...and let in once named, with or without the slash', own('https://appassets.androidplatform.net') && own('https://appassets.androidplatform.net/'));
ok('...and nothing else with it', !own('https://appassets.androidplatform.net.example.com') && !own('https://example.com'));
if (fails) { console.log(fails + ' origin check(s) failed'); process.exit(1); }
console.log('all origin checks passed');
process.exit(0);
