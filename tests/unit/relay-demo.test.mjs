/* The demo playlist (relay/demo.js): the list points at this relay, each channel is live HLS numbered by the clock
   with a discontinuity where its ten pieces start again, and the guide covers now for every channel. */
import { demo, _test } from '../../relay/demo.js';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
const base = 'https://relay.example';
const list = await demo(new URL(base + '/demo/playlist.m3u'), Date.now()).text();
ok('the playlist lists six channels, each from this relay, and names its guide', (list.match(/#EXTINF/g) || []).length === 6 && /url-tvg="https:\/\/relay\.example\/demo\/guide\.xml"/.test(list) && /\nhttps:\/\/relay\.example\/demo\/news\.m3u8/.test(list), list);
// Piece 59 is the last of a loop, 60 the first of the next: the list around it.
const at = (n) => (n * 6 + 1) * 1000;
const a = _test.channel('news', at(61)), b = _test.channel('news', at(64)), c = _test.channel('news', at(60));
ok('a channel lists the last five pieces, numbered by the clock', /#EXT-X-MEDIA-SEQUENCE:57\n/.test(a) && (a.match(/#EXTINF/g) || []).length === 5 && /news\/7\.ts\n/.test(a) && /news\/1\.ts\n$/.test(a), a);
ok('...with a discontinuity where the loop starts again', /news\/9\.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:6\.000,\nhttps:\/\/tivibro\.app\/demo\/news\/0\.ts/.test(a) && /#EXT-X-DISCONTINUITY-SEQUENCE:5\n/.test(a), a);
ok('...and once the loop\'s first piece leads the list, its mark is counted instead', /#EXT-X-MEDIA-SEQUENCE:60\n/.test(b) && /#EXT-X-DISCONTINUITY-SEQUENCE:6\n/.test(b) && !/#EXT-X-DISCONTINUITY\n/.test(b), b);
ok('the list before it carries the mark in its place', /#EXT-X-DISCONTINUITY-SEQUENCE:5\n/.test(c) && /#EXT-X-DISCONTINUITY\n/.test(c), c);
ok('an unknown channel is not answered', demo(new URL(base + '/demo/other.m3u8'), Date.now()) === null);
const now = Date.now(), g = _test.guide(now);
const covers = _test.CHANNELS.every((ch) => [...g.matchAll(new RegExp('<programme start="(\\d{14}) \\+0000" stop="(\\d{14}) \\+0000" channel="' + ch.id + '\\.demo"', 'g'))].some((m) => {
  const t = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12));
  return t(m[1]) <= now && now < t(m[2]);
}));
ok('the guide has a programme on now for every channel', covers);
ok('...and is the same on every fetch', _test.guide(now) === g);
if (fails) { console.log(fails + ' demo check(s) failed'); process.exit(1); }
console.log('all demo playlist checks passed');
