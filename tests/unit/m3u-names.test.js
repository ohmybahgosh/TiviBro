// Channel names from #EXTINF lines (app/js/plshape.js nameComma): the name starts at the first comma outside the
// attributes' quotes (issue #597: a user-agent="...(KHTML, like Gecko)..." attribute became the channel's name).
'use strict';
const path = require('path');
const P = require(path.join(__dirname, '../../app/js/plshape.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const ch = (text) => P.parseM3U('#EXTM3U\n' + text).channels;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';
let c = ch('#EXTINF:-1 tvg-id="x" user-agent="' + UA + '" group-title="Undefined" tvg-name="Rede X"\nhttp://p/x\n');
ok('#597: no name after the attributes: tvg-name, not a piece of the User-Agent', c[0].n === 'Rede X', JSON.stringify(c[0]));
ok('#597: ...the group is read', c.length === 1 && P.parseM3U('#EXTM3U\n#EXTINF:-1 user-agent="' + UA + '" group-title="Undefined"\nhttp://p/x\n').groups[0].name === 'Undefined');
ok('#597: ...and its user-agent is sent with the channel', c[0].ua === UA, c[0].ua);
c = ch('#EXTINF:-1 user-agent="' + UA + '" group-title="Brasil" referrer="https://site.example/",Canal 1\nhttp://p/1\n');
ok('a comma inside a quoted attribute stays in it; the name is after the first comma outside', c[0].n === 'Canal 1', JSON.stringify(c[0]));
ok('...referrer="..." on the line is sent', c[0].hdr && c[0].hdr.Referer === 'https://site.example/', JSON.stringify(c[0].hdr));
c = ch('#EXTINF:-1 user-agent="A",Canal 2\n#EXTVLCOPT:http-user-agent=B\nhttp://p/2\n');
ok('#EXTVLCOPT wins over the line\'s own user-agent', c[0].ua === 'B', c[0].ua);
c = ch('#EXTINF:-1 group-title="News",CNN, International\nhttp://p/3\n#EXTINF:-1,Plain\nhttp://p/4\n#EXTINF:-1 tvg-id=abc,Bare\nhttp://p/5\n#EXTINF:-1 group-title="A",Say "hi", bye\nhttp://p/6\n');
ok('as before: a comma in the name stays in it', c[0].n === 'CNN, International', c[0].n);
ok('as before: no attributes', c[1].n === 'Plain', c[1].n);
ok('as before: an unquoted attribute', c[2].n === 'Bare', c[2].n);
ok('a name with quotes and a comma is kept whole', c[3].n === 'Say "hi", bye', c[3].n);
c = ch('#EXTINF:-1 tvg-name="broken group-title="X",Odd\nhttp://p/7\n');
ok('quotes left open: read the old way', c[0].n === 'Odd', c[0].n);
console.log(fail ? fail + ' failed' : 'all M3U name checks passed');
process.exit(fail ? 1 : 0);
