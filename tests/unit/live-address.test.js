// Issue #640: a playlist address with a space or a letter outside ASCII made Node throw "Request path contains
// unescaped characters" inside the helper (not an error event), which took the helper down.  It is encoded now.
const http = require('http');
const Live = require('../../service/live.js');
const JS = require('../../service/jsonstream.js');
let fails = 0;
const ok = (name, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const seen = [];
const srv = http.createServer((q, r) => { seen.push(q.url); r.writeHead(200); r.end(/json/.test(q.url) ? '[{"a":1},{"a":2}]' : '#EXTM3U\n'); }).listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  ok('safeUrl encodes a space and a letter outside ASCII, leaves the rest', Live.safeUrl('http://h/My List ä.m3u?x=1&y=%20') === 'http://h/My%20List%20%C3%A4.m3u?x=1&y=%20');
  const t = await new Promise((res) => { try { Live._getText(base + '/My List ä.m3u', (e, v) => res({ e: e && e.message, v })); } catch (e) { res({ thrown: e.message }); } });
  ok('getText: no throw, the list read', !t.thrown && t.v === '#EXTM3U\n' && seen.indexOf('/My%20List%20%C3%A4.m3u') >= 0, t);
  const j = await new Promise((res) => { let n = 0; try { JS.streamArray(base + '/a list.json', () => n++, (e, got) => res({ e: e && e.message, n, got })); } catch (e) { res({ thrown: e.message }); } });
  ok('streamArray: no throw, the list read', !j.thrown && j.n === 2, j);
  srv.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
});
