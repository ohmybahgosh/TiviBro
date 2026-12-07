/* M3uOut.build (app/js/m3uout.js): the M3U written from the TV's lists.  Attributes quoted safely, catch-up
   written for Xtream and M3U channels, the guide addresses in the header, rows without a link left out. */
'use strict';
const assert = require('assert');
const M3uOut = require('../../app/js/m3uout.js');
const t = M3uOut.build([
  { name: 'ESPN "HD"', raw: 'US: ESPN', group: 'US | Sports', url: 'http://h/live/u/p/1.ts', logo: 'http://l/1.png', id: 'espn.us', num: 7, cu: 'xc', days: 3 },
  { name: 'Line\nbreak', group: 'G', url: 'http://h/2.m3u8', cu: 'append', cus: '?utc={utc}', days: 2 },
  { name: 'No link', group: 'G', url: '' }
], { tvg: ['http://h/xmltv.php?username=u&password=p', 'http://e/guide.xml'], name: 'Mine' });
const L = t.split('\n');
assert.strictEqual(L[0], '#EXTM3U url-tvg="http://h/xmltv.php?username=u&password=p,http://e/guide.xml" x-tvg-url="http://h/xmltv.php?username=u&password=p,http://e/guide.xml"');
assert.strictEqual(L[1], '#PLAYLIST:Mine');
assert.strictEqual(L[2], '#EXTINF:-1 tvg-id="espn.us" tvg-name="US: ESPN" tvg-logo="http://l/1.png" tvg-chno="7" group-title="US | Sports" catchup="xc" catchup-days="3",ESPN "HD"');
assert.strictEqual(L[3], 'http://h/live/u/p/1.ts');
assert.strictEqual(L[4], '#EXTINF:-1 group-title="G" catchup="append" catchup-source="?utc={utc}" catchup-days="2",Line break');
assert.strictEqual((t.match(/#EXTINF/g) || []).length, 2, 'a row without a link is left out');
assert.ok(/\n$/.test(t));
assert.strictEqual(M3uOut.build([{ name: 'a', group: 'say "hi"', url: 'u' }]).split('\n')[1], '#EXTINF:-1 group-title="say \'hi\'",a');
console.log('m3uout ok');
