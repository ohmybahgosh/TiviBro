// Catch-up in an M3U (app/js/plshape.js archDays): per channel, and said once for the whole list in the #EXTM3U line
// (issue #592: a Russian provider's list had catch-up only there, and TiviBro said the channel had none).
'use strict';
const path = require('path');
const P = require(path.join(__dirname, '../../app/js/plshape.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const ch = (text) => P.parseM3U(text).channels;
let c = ch('#EXTM3U url-tvg="http://g/e.xml" catchup="shift" catchup-days="7"\n#EXTINF:-1 tvg-id="a",A\nhttp://p/a\n#EXTINF:-1 catchup-days="2",B\nhttp://p/b\n');
ok('#592: the #EXTM3U line\'s catch-up is every channel\'s', c[0].arch === 7 && c[0].cu === 'shift', JSON.stringify(c[0]));
ok('#592: ...a channel\'s own days win', c[1].arch === 2 && c[1].cu === 'shift', JSON.stringify(c[1]));
c = ch('#EXTM3U\n#EXTINF:-1 timeshift="5",A\nhttp://p/a\n#EXTINF:-1 catchup-days="3",B\nhttp://p/b\n#EXTINF:-1,C\nhttp://p/c\n');
ok('#592: timeshift="5" alone is 5 days', c[0].arch === 5, JSON.stringify(c[0]));
ok('#592: catchup-days alone counts', c[1].arch === 3, JSON.stringify(c[1]));
ok('a channel with none has none', c[2].arch === 0, JSON.stringify(c[2]));
c = ch('#EXTM3U catchup-days="7"\n#EXTINF:-1,A\nhttp://p/a\n');
ok('days alone in the #EXTM3U line, with no kind: no catch-up made up for every channel', c[0].arch === 0, JSON.stringify(c[0]));
c = ch('#EXTM3U\n#EXTINF:-1 catchup="append" catchup-source="?utc={utc}",A\nhttp://p/a\n#EXTINF:-1 tvg-rec="4",B\nhttp://p/b\n');
ok('as before: catchup without days is 3, tvg-rec its number', c[0].arch === 3 && c[0].cus === '?utc={utc}' && c[1].arch === 4, JSON.stringify(c));
console.log(fail ? fail + ' failed' : 'all M3U catch-up checks passed');
process.exit(fail ? 1 : 0);
