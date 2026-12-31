/* A made-up M3U playlist with TV channels and web radio stations, and the stations themselves (discussion #621), for
   tests/soak/radio-screen.js and tests/unit/radio-meta.test.js.  Started by the test: start(port, cb(server, state)).

   /radio.m3u          two TV channels (the mock provider's, on 8077) and five stations: radio="true" ones in
                       "Jazz" and "News and talk", an .mp3 and an .aac in a "Music" group of TV channels' names, a .pls
   /stream/<x>.mp3     an endless MP3 (tests/mock/media/webradio.mp3 over and over), with Icecast metadata every
                       8000 bytes when asked with Icy-MetaData: 1 (StreamTitle from state.title)
   /stream/<x>.aac     the same with AAC
   /plain.mp3          an MP3 station without metadata
   /jazz.pls           a Shoutcast .pls naming /stream/pls.mp3
   state.asks          every path asked; state.icy the paths asked with Icy-MetaData */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const MEDIA = path.join(__dirname, 'media');
const METAINT = 8000;

// One metadata block: a length byte (in 16s) and the text padded to it.
function block(text) {
  const body = Buffer.from(text, 'utf8'), n = Math.ceil(body.length / 16), out = Buffer.alloc(1 + n * 16);
  out[0] = n; body.copy(out, 1);
  return out;
}

function start(port, cb) {
  const state = { asks: [], icy: [], title: 'The Harbor Trio - Blue Lanterns' };
  const server = http.createServer((req, res) => {
    const p = req.url.split('?')[0], base = 'http://127.0.0.1:' + server.address().port;
    state.asks.push(p);
    if (p === '/radio.m3u') {
      res.writeHead(200, { 'Content-Type': 'audio/x-mpegurl', 'Access-Control-Allow-Origin': '*' });
      return res.end(['#EXTM3U',
        '#EXTINF:-1 tvg-id="news.us" group-title="News",Mock News',
        'http://127.0.0.1:8077/live/u/p/1.ts',
        '#EXTINF:-1 group-title="News",Mock Sports',
        'http://127.0.0.1:8077/live/u/p/2.ts',
        '#EXTINF:-1 radio="true" tvg-logo="" group-title="Jazz",Night Jazz Radio',
        base + '/stream/jazz.mp3',
        '#EXTINF:-1 radio="true" group-title="Jazz",Bayside Blues',
        base + '/jazz.pls',
        '#EXTINF:-1 radio="true" group-title="News and talk",City Talk 24',
        base + '/stream/talk.aac',
        '#EXTINF:-1 group-title="Music",Sunwave FM',
        base + '/plain.mp3',
        '#EXTINF:-1 group-title="Music",Music Video Channel',
        'http://127.0.0.1:8077/live/u/p/3.ts', ''].join('\n'));
    }
    if (p === '/jazz.pls') {
      res.writeHead(200, { 'Content-Type': 'audio/x-scpls', 'Access-Control-Allow-Origin': '*' });
      return res.end('[playlist]\nNumberOfEntries=1\nFile1=' + base + '/stream/pls.mp3\nTitle1=Bayside Blues\nLength1=-1\nVersion=2\n');
    }
    const m = /^\/(stream\/[a-z]+|plain)\.(mp3|aac)$/.exec(p);
    if (!m) { res.writeHead(404); return res.end('not found'); }
    const file = path.join(MEDIA, 'webradio.' + m[2]);
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('no media (run scripts/demo/make-media.sh)'); }
    const data = fs.readFileSync(file), icy = m[1] !== 'plain' && req.headers['icy-metadata'] === '1';
    if (icy) state.icy.push(p);
    const h = { 'Content-Type': m[2] === 'mp3' ? 'audio/mpeg' : 'audio/aac', 'icy-name': 'Mock ' + m[1].replace('stream/', ''), 'icy-genre': 'Jazz', 'icy-br': '64', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' };
    if (icy) h['icy-metaint'] = String(METAINT);
    res.writeHead(200, h);
    // Sent at about the stream's own pace (64 kbps: 8 KB a second, a little faster to start).
    let at = 0, sent = 0, toMeta = METAINT, gone = false;
    res.on('close', () => { gone = true; });
    const tick = () => {
      if (gone) return;
      let chunk = Buffer.alloc(0), want = sent === 0 ? 48000 : 8000;
      while (want > 0) {
        const n = Math.min(want, data.length - at, icy ? toMeta : want);
        chunk = Buffer.concat([chunk, data.slice(at, at + n)]);
        at = (at + n) % data.length; want -= n; toMeta -= n;
        if (icy && toMeta === 0) { chunk = Buffer.concat([chunk, block("StreamTitle='" + state.title + "';")]); toMeta = METAINT; }
      }
      sent += chunk.length;
      res.write(chunk);
      setTimeout(tick, 1000);
    };
    tick();
  });
  server.listen(port || 0, '127.0.0.1', () => cb(server, state));
  return server;
}

module.exports = { start, METAINT };
