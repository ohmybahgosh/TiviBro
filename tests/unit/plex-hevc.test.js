// The server's converter asked for HEVC when the TV plays HEVC 10-bit (plexpage.js adds tbHevc=1; service/plex.js
// takes it out and sends the HEVC profile): a server with HEVC encoding keeps HDR10 then, instead of tone mapping.
'use strict';
const assert = require('assert');
const P = require('../../service/plex.js')._test;
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const a = P.hevcAsked('/video/:/transcode/universal/start.m3u8?tbHevc=1&path=%2Flibrary%2Fmetadata%2F1&mediaIndex=0');
ok('tbHevc=1 first: seen and taken out', a.on && a.path === '/video/:/transcode/universal/start.m3u8?path=%2Flibrary%2Fmetadata%2F1&mediaIndex=0', a.path);
const b = P.hevcAsked('/video/:/transcode/universal/start.m3u8?path=x&tbHevc=1');
ok('tbHevc=1 last: seen and taken out', b.on && b.path === '/video/:/transcode/universal/start.m3u8?path=x', b.path);
const c = P.hevcAsked('/video/:/transcode/universal/start.m3u8?path=x');
ok('without it: as it was, H.264', !c.on && c.path === '/video/:/transcode/universal/start.m3u8?path=x');
const h1 = P.convertHeaders({}, true), h0 = P.convertHeaders({}, false);
ok('HEVC asked: HEVC first, H.264 still offered', /videoCodec=hevc,h264&/.test(h1['X-Plex-Client-Profile-Extra']) && h1['X-Plex-Client-Profile-Name'] === 'Generic', h1['X-Plex-Client-Profile-Extra']);
ok('not asked: H.264 only', /videoCodec=h264&/.test(h0['X-Plex-Client-Profile-Extra']) && !/hevc/.test(h0['X-Plex-Client-Profile-Extra']));
assert.ok(true);
console.log(fails ? fails + ' failed' : 'all Plex HEVC checks passed');
process.exit(fails ? 1 : 0);
