/* A web radio station's song now, read by the helper (service/radio.js, discussion #621): the Icecast metadata in the
   stream after icy-metaint bytes, its details from the icy- headers, a station without metadata, a redirect, and the
   answer kept for a while.  Against tests/mock/mock_radio.js.
     node tests/unit/radio-meta.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const Radio = require('../../service/radio.js');
const M = require('../mock/mock_radio.js');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
const get = (url) => new Promise((r) => Radio.meta(url, '', (e, out) => r({ e: e && e.message, out })));

// The parsing alone.
ok('artist and song from a StreamTitle', JSON.stringify(Radio.parseMeta("StreamTitle='Miles Davis - So What';StreamUrl='';")) === JSON.stringify({ title: 'Miles Davis - So What', artist: 'Miles Davis', song: 'So What' }), Radio.parseMeta("StreamTitle='Miles Davis - So What';"));
ok('a title with no " - " is all song', Radio.parseMeta("StreamTitle='Evening news';").song === 'Evening news');
ok('an empty or placeholder title is none', Radio.parseMeta("StreamTitle='';").title === '' && Radio.parseMeta("StreamTitle=' - ';").title === '');
ok('Latin-1 text from an old server', Radio.decodeMeta(Buffer.from([0x43, 0x61, 0x66, 0xe9])) === 'Café', Radio.decodeMeta(Buffer.from([0x43, 0x61, 0x66, 0xe9])));
ok('the station\'s details from its headers', JSON.stringify(Radio.headerInfo({ 'icy-name': 'Jazz FM', 'icy-genre': 'Jazz', 'icy-br': '128', 'content-type': 'audio/mpeg' })) === JSON.stringify({ name: 'Jazz FM', genre: 'Jazz', bitrate: 128, type: 'mpeg' }));

if (!fs.existsSync(path.join(__dirname, '../mock/media/webradio.mp3'))) { console.log('SKIP the stream checks: no tests/mock/media/webradio.mp3 (run scripts/demo/make-media.sh)'); process.exit(fails ? 1 : 0); }
const redirect = require('http').createServer((req, res) => { res.writeHead(302, { Location: 'http://127.0.0.1:' + redirect.target + '/stream/jazz.mp3' }); res.end(); });
M.start(0, async (server, state) => {
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const a = await get(base + '/stream/jazz.mp3');
    ok('the song from a station that sends it', !a.e && a.out.title === 'The Harbor Trio - Blue Lanterns' && a.out.artist === 'The Harbor Trio' && a.out.song === 'Blue Lanterns', a);
    ok('with the station\'s name, genre, bitrate and sound', a.out && a.out.name === 'Mock jazz' && a.out.genre === 'Jazz' && a.out.bitrate === 64 && a.out.type === 'mpeg', a.out);
    ok('asked with Icy-MetaData', state.icy.indexOf('/stream/jazz.mp3') >= 0, state.icy);
    state.title = 'Someone Else - Another Song';
    const kept = await get(base + '/stream/jazz.mp3');
    ok('asked again at once: the answer kept', kept.out.title === 'The Harbor Trio - Blue Lanterns', kept.out);
    Object.keys(Radio._kept).forEach((k) => { Radio._kept[k].at = 0; });
    const later = await get(base + '/stream/jazz.mp3');
    ok('later: the new song', later.out.title === 'Someone Else - Another Song', later.out);
    const aac = await get(base + '/stream/talk.aac');
    ok('an AAC station too', aac.out && aac.out.title === 'Someone Else - Another Song' && aac.out.type === 'aac', aac);
    const plain = await get(base + '/plain.mp3');
    ok('a station without metadata: its details, no song', !plain.e && plain.out.title === '' && plain.out.type === 'mpeg', plain);
    redirect.target = server.address().port;
    await new Promise((r) => redirect.listen(0, '127.0.0.1', r));
    Object.keys(Radio._kept).forEach((k) => { Radio._kept[k].at = 0; });
    const moved = await get('http://127.0.0.1:' + redirect.address().port + '/go');
    ok('a redirect is followed', moved.out && moved.out.title === 'Someone Else - Another Song', moved);
    const bad = await get(base + '/nothing.mp3');
    ok('a station that isn\'t there: an error', bad.e === 'HTTP 404', bad);
  } catch (e) { ok('no exception', false, e.stack); }
  server.close(); redirect.close();
  console.log(fails ? fails + ' failed' : 'all radio metadata checks passed');
  process.exit(fails ? 1 : 0);
});
