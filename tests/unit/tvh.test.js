/* Tvheadend playlists (service/tvh.js, discussion #509): the Digest login, channels with tags as groups, logos,
   streams, recordings and the DVR's asks, against the mock server (tests/mock/mock_tvh.js).
     node tests/unit/tvh.test.js */
'use strict';
const http = require('http');
const T = require('../../service/tvh.js'), M = require('../mock/mock_tvh.js');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (x === undefined ? '' : JSON.stringify(x)))); if (!c) fails++; };
const t = T._test;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// The pieces on their own.
ok('login needs an http address', t.login({ url: '192.168.1.20' }) === null && t.login({ url: 'http://192.168.1.20:9981/' }).url === 'http://192.168.1.20:9981');
const ch = t.parseChallenge('Digest realm="tvheadend", qop="auth", nonce="abc", opaque="x"');
ok('a challenge is read', ch && ch.realm === 'tvheadend' && ch.qop === 'auth' && ch.nonce === 'abc' && ch.opaque === 'x');
ok('not Digest: no challenge', t.parseChallenge('Basic realm="x"') === null);
const L0 = { url: 'http://h:1', user: 'u', pass: 'p' };
ok('Basic before any challenge', t.authFor(L0, 'GET', '/a') === 'Basic ' + Buffer.from('u:p').toString('base64'));
t.chals['http://h:1|u'] = Object.assign(ch, { nc: 0 });
const a1 = t.authFor(L0, 'GET', '/a'), a2 = t.authFor(L0, 'GET', '/a');
ok('Digest after one, the count going up', /^Digest username="u", realm="tvheadend", nonce="abc", uri="\/a"/.test(a1) && /nc=00000001/.test(a1) && /nc=00000002/.test(a2), [a1, a2]);
ok('no user: no header', t.authFor({ url: 'http://h:1', user: '', pass: '' }, 'GET', '/a') === '');
const tags = { a: { name: 'TV channels' }, b: { name: 'Sports' }, c: { name: 'US' }, d: { name: 'Hidden', internal: true }, e: { name: 'Mock Net', auto: true } };
ok('a group: its own tag, the fewest channels first', t.groupOf({ tags: ['a', 'c', 'b', 'e'] }, tags, { a: 50, b: 3, c: 20, e: 50 }) === 'b');
ok('only made-up tags: one of those', t.groupOf({ tags: ['a', 'd'] }, tags, { a: 5 }) === 'a');
ok('no tags: no group', t.groupOf({ tags: [] }, tags, {}) === '');
ok('a logo of its own as it is', t.logoOf('https://x/y.png', 47811, 'P') === 'https://x/y.png');
ok('a cached logo through the helper', t.logoOf('imagecache/12', 47811, 'P') === 'http://127.0.0.1:47811/tvh/img/12?tvh=P');
ok('no logo', t.logoOf('', 47811, 'P') === '');
const it = t.dvrItem({ uuid: 'u1', disp_title: 'Show', channel: 'c', channelname: 'Ch', start: 100, stop: 200, sched_status: 'recording', filesize: 5 }, 'upcoming');
ok('a recording in the app\'s words', it.st === 'recording' && it.s === 100000 && it.e === 200000 && it.size === 5 && it.chId === 'c');

// Through the helper's routes, against the mock server.
function ask(port, method, path, body, headers) {
  return new Promise((done) => {
    const r = http.request({ host: '127.0.0.1', port, method, path, headers: headers || {} }, (res) => { const b = []; res.on('data', (c) => b.push(c)); res.on('end', () => done({ s: res.statusCode, h: res.headers, b: Buffer.concat(b) })); });
    r.end(body ? JSON.stringify(body) : undefined);
  });
}
M.start(0, (mock, state) => {
  const L = b64({ url: 'http://127.0.0.1:' + mock.address().port, user: M.USER, pass: M.PASS }), bad = b64({ url: 'http://127.0.0.1:' + mock.address().port, user: M.USER, pass: 'nope' });
  const helper = http.createServer((q, s) => T.handle(q, s, {}, null, 47811)).listen(0, '127.0.0.1', async () => {
    const P = helper.address().port, J = (r) => JSON.parse(r.b.toString());
    let r = await ask(P, 'POST', '/tvh/channels', { tvh: L });
    const d = J(r);
    ok('channels: the enabled ones', r.s === 200 && d.channels.length === 3, d);
    ok('groups from own tags, a type tag before the network\'s', d.groups.map((g) => g.name).join() === 'News,Sports,TV channels', d.groups);
    ok('a channel plays by its uuid', d.channels[0].url === 'tvh:' + M.CH[0].uuid && d.channels[0].epg === M.CH[0].uuid && d.channels[0].num === 1);
    ok('logos: cached through the helper, and an address of its own', /\/tvh\/img\/7\?tvh=/.test(d.channels[0].logo) && d.channels[1].logo === 'https://example.com/sports.png');
    ok('the server and its version', d.server === 'Tvheadend' && d.version === '4.3-mock');
    ok('only the first ask is challenged', state.challenges === 1, state.challenges);
    r = await ask(P, 'POST', '/tvh/channels', { tvh: bad });
    ok('a wrong password: 401, said as a login problem', r.s === 401 && J(r).auth === true, r.b.toString());
    r = await ask(P, 'POST', '/tvh/channels', { tvh: b64({ url: 'nowhere' }) });
    ok('no address: asked for one', r.s === 400);
    r = await ask(P, 'GET', '/tvh/play/' + M.CH[0].uuid + '.ts?tvh=' + L);
    ok('a stream passed on', r.s === 200 && r.h['content-type'] === 'video/mp2t' && r.b[0] === 0x47 && r.b.length === 188 * 400);
    ok('streams as they come (profile pass)', state.asks.indexOf('/stream/channel/' + M.CH[0].uuid) >= 0);
    r = await ask(P, 'GET', '/tvh/img/7?tvh=' + L);
    ok('a logo from the image cache', r.s === 200 && r.h['content-type'] === 'image/png');
    r = await ask(P, 'GET', '/tvh/xmltv?tvh=' + L);
    ok('the guide', r.s === 200 && /<tv>/.test(r.b.toString()));
    r = await ask(P, 'GET', '/tvh/play/' + M.CH[0].uuid + '.ts?tvh=' + bad);
    ok('a stream with a wrong password: refused', r.s === 403);
    r = await ask(P, 'GET', '/tvh/play/nothex.ts?tvh=' + L);
    ok('not a channel: 404', r.s === 404);
    // Recordings: by the server's programme, and a timer where it has none; listed, a file read with Range, cancelled.
    const h = Math.floor(Date.now() / 3600000) * 3600000;
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'add', ch: M.CH[1].uuid, s: h + 7200000, e: h + 10800000, t: 'x' });
    ok('a programme the server has: by its event', J(r).by === 'event' && J(r).id, J(r));
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'add', ch: M.CH[1].uuid, s: h + 86400000 * 3, e: h + 86400000 * 3 + 1800000, t: 'Later', desc: 'About it' });
    ok('one it hasn\'t: a timer', J(r).by === 'timer' && J(r).id, J(r));
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'add', ch: 'nope', s: 1, e: 2 });
    ok('no channel: refused', r.s === 502);
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'list' });
    let items = J(r).items;
    ok('both listed, newest first', items.length === 2 && items[0].t === 'Later' && items[0].desc === 'About it' && items[1].t === 'Test Sports show 2' && items[0].st === 'scheduled', items);
    const one = items[0].id;
    state.dvr[one].kind = 'finished'; state.dvr[one].filesize = 75200;
    r = await ask(P, 'GET', '/tvh/rec/' + one + '.ts?tvh=' + L, null, { Range: 'bytes=1000-' });
    ok('a recording read from a point', r.s === 206 && r.h['content-range'] === 'bytes 1000-75199/75200' && r.b.length === 74200, r.h);
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'list' });
    ok('a finished one: done, with its size', J(r).items.filter((x) => x.id === one)[0].st === 'done' && J(r).items.filter((x) => x.id === one)[0].size === 75200);
    await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'remove', id: one });
    await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'stop', id: items[1].id });
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'list' });
    ok('removed and cancelled', J(r).items.length === 0, J(r));
    // One recording now: Stop keeps it (stop, not cancel).
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'add', ch: M.CH[0].uuid, s: Date.now() - 1000, e: Date.now() + 600000, t: 'Now' });
    const now1 = J(r).id;
    state.dvr[now1].sched_status = 'recording';
    await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'stop', id: now1, running: true });
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'list' });
    ok('a recording now: stopped and kept', state.stops === 1 && J(r).items.length === 1 && J(r).items[0].st === 'done', J(r));
    await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'remove', id: now1 });
    // A series rule kept by the server: its autorec, the title whole and escaped, what it scheduled marked as its own.
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'autorec', title: 'Test Sports show 4', ch: M.CH[1].uuid, newOnly: true, keep: 3 });
    const auto = J(r).id, conf = state.autorec[auto];
    ok('a series rule on the server', r.s === 200 && conf && conf.title === '^Test Sports show 4$' && conf.channel === M.CH[1].uuid && conf.record === 1 && conf.maxcount === 3, conf);
    ok('a title\'s regex characters are escaped', await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'autorec', title: 'Who? (2026)' }).then((x) => state.autorec[J(x).id].title === '^Who\\? \\(2026\\)$' && state.autorec[J(x).id].channel === ''));
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'list' });
    ok('what it scheduled says so', J(r).items.length === 1 && J(r).items[0].auto === auto, J(r));
    await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'unautorec', id: auto });
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'list' });
    ok('the rule gone: what it scheduled goes too', !state.autorec[auto] && J(r).items.length === 0, J(r));
    r = await ask(P, 'POST', '/tvh/dvr', { tvh: L, op: 'test' });
    ok('a connection test', J(r).name === 'Tvheadend' && J(r).api === 20);
    // Issue #525: a server still tuning (no answer yet) when the player gives up: the ask to the server ends too,
    // so the next try doesn't find the tuner held by the last one.
    const seen = { asked: 0, closed: 0 };
    const tuning = http.createServer((q) => { seen.asked++; q.on('close', () => { seen.closed++; }); }).listen(0, '127.0.0.1');
    await new Promise((r2) => tuning.once('listening', r2));
    const LT = b64({ url: 'http://127.0.0.1:' + tuning.address().port, user: '', pass: '' });
    const cr = http.get({ host: '127.0.0.1', port: P, path: '/tvh/play/' + M.CH[0].uuid + '.ts?tvh=' + LT });
    cr.on('error', () => {});
    await new Promise((r2) => setTimeout(r2, 300));
    ok('#525: the server was asked', seen.asked === 1, seen);
    cr.destroy();
    await new Promise((r2) => setTimeout(r2, 500));
    ok('#525: the player gone before the answer: the ask to the server ends', seen.closed === 1, seen);
    tuning.close();
    // Issue #630: the server still holds the channel before on its tuner and answers 503 twice: the helper asks
    // again and the stream comes, instead of the player failing and trying again 17 s later.
    let busyAsks = 0;
    const busy = http.createServer((q, r3) => { busyAsks++; if (busyAsks <= 2) { r3.writeHead(503); return r3.end('No free adapter'); } r3.writeHead(200, { 'Content-Type': 'video/mp2t' }); r3.end(Buffer.alloc(188 * 10, 0x47)); }).listen(0, '127.0.0.1');
    await new Promise((r2) => busy.once('listening', r2));
    const LB = b64({ url: 'http://127.0.0.1:' + busy.address().port, user: '', pass: '' });
    const got = await new Promise((r2) => http.get({ host: '127.0.0.1', port: P, path: '/tvh/play/' + M.CH[0].uuid + '.ts?tvh=' + LB }, (r4) => { let n = 0; r4.on('data', (d) => { n += d.length; }); r4.on('end', () => r2({ s: r4.statusCode, n })); }).on('error', (e) => r2({ e: e.message })));
    ok('#630: a busy tuner (503) is asked again until the stream comes', got.s === 200 && got.n === 1880 && busyAsks === 3, { got, busyAsks });
    busy.close();
    helper.close(); mock.close();
    console.log(fails ? fails + ' failed' : 'all passed');
    process.exit(fails ? 1 : 0);
  });
});
