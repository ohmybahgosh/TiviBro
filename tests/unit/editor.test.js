// Web editor server: password, lockout, auth on every API call, and the save -> app -> snapshot loop.
const http = require('http'), path = require('path');
const proxy = require(path.join(__dirname, '../../service/proxy.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };
function req(url, method, body, token) {
  return new Promise((res, rej) => {
    const u = new URL(url), data = body ? JSON.stringify(body) : null;
    const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: method || 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { 'X-Token': token } : {}) }, (resp) => {
      let b = ''; resp.on('data', d => b += d); resp.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} res({ status: resp.statusCode, json: j, text: b }); });
    });
    r.on('error', rej); if (data) r.write(data); r.end();
  });
}
(async () => {
  const r = proxy.create({}); await new Promise(f => r.server.listen(0, '127.0.0.1', f));
  const C = 'http://127.0.0.1:' + r.server.address().port;
  let a = await req(C + '/editor/start', 'POST', { port: 0, password: 'ABCD-EFGH' });
  ok('editor starts', a.status === 200 && a.json.running, a.text);
  const port = (await req(C + '/editor/status')).json.port;
  ok('listens on a port', port > 0, port);
  a = await req(C + '/editor/start', 'POST', { port: 47811, password: 'ABCD-EFGH' });
  ok("refuses the helper's own ports", a.status === 400 && /cannot be used/.test(a.json.error), a.text);
  a = await req(C + '/editor/start', 'POST', { port: 80, password: 'ABCD-EFGH' });
  ok('refuses ports below 1024', a.status === 400, a.text);
  ok('and keeps running where it was', (await req(C + '/editor/status')).json.port === port);
  const L = 'http://127.0.0.1:' + port;
  a = await req(L + '/');
  ok('serves the editor page', a.status === 200 && /TiviBro Editor/.test(a.text));
  const hdr = await new Promise((res) => http.get(L + '/', (rs) => { rs.resume(); res(rs.headers); }));
  ok('never inside another site\'s frame, and no address sent on to links', hdr['x-frame-options'] === 'DENY' && /frame-ancestors 'none'/.test(hdr['content-security-policy'] || '') && hdr['referrer-policy'] === 'no-referrer', JSON.stringify(hdr));
  a = await req(L + '/api/state');
  ok('API refuses without login', a.status === 401);
  // Names every object inherits are not tokens (an auth bypass before alpha 192).
  for (const fake of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', '0'.repeat(48)]) {
    a = await req(L + '/api/rev', 'GET', null, fake);
    ok('a made-up token "' + fake.slice(0, 16) + '" is refused', a.status === 401, a.status);
  }
  a = await req(L + '/api/login', 'POST', { password: 'abcdefgh' });
  ok('accepts the password without dash, any case', a.status === 200 && a.json.token);
  const T = a.json.token;
  a = await req(L + '/api/login', 'POST', { password: 'a8cd-ef6h' });
  ok('look-alike characters count as the same (8 for B, 6 for G)', a.status === 200 && a.json.token, a.text);
  a = await req(L + '/api/state', 'GET', null, T);
  ok('no data until the TV sends it', a.status === 503);
  await req(C + '/editor/snapshot', 'POST', { playlist: { name: 'P' }, groups: [{ id: 'g1', name: 'News' }], channels: [{ k: 'x1', n: 'CNN', g: 'g1' }], edits: { hiddenGroups: {} } });
  a = await req(L + '/api/state', 'GET', null, T);
  ok('browser gets the snapshot', a.status === 200 && a.json.data.channels.length === 1);
  ok('snapshot holds no stream links or logins', !/password|server|url/i.test(JSON.stringify(a.json.data)));
  // The channel list sent split (issues #244, #245): the rest on one line, then the list as the app wrote it, kept as bytes.
  const raw = (url, text) => new Promise((res) => { const u = new URL(url), q = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST', headers: { 'Content-Type': 'application/json' } }, (rs) => { let b = ''; rs.on('data', (d) => b += d); rs.on('end', () => res({ status: rs.statusCode, text: b })); }); q.end(text); });
  const chans = JSON.stringify({ groups: [{ id: 'g1', name: 'News' }, { id: 'g2', name: 'Sport ⚽' }], channels: [{ k: 'x1', n: 'CNN', g: 'g1' }, { k: 'x2', n: 'Ü Sport\nHD', g: 'g2' }] });
  a = await raw(C + '/editor/snapshot?split=1', JSON.stringify({ playlist: { name: 'P' }, edits: { hiddenGroups: {} } }) + '\n' + chans);
  ok('a split snapshot is taken', a.status === 200 && /"ok":true/.test(a.text), a.text);
  a = await req(L + '/api/state', 'GET', null, T);
  ok('the browser gets its channel list whole, accents and all', a.status === 200 && a.json.data.channels.length === 2 && a.json.data.channels[1].n === 'Ü Sport\nHD' && a.json.data.groups[1].name === 'Sport ⚽' && a.json.data.playlist.name === 'P', a.text.slice(0, 300));
  // The same, arriving a few bytes at a time (the newline and the braces split between pieces, as a network can).
  const trickle = (url, text) => new Promise((res) => {
    const u = new URL(url), b = Buffer.from(text), s = require('net').connect(+u.port, u.hostname);
    s.setNoDelay(true); let got = '', i = 0;
    s.on('data', (d) => { got += d; }); s.on('end', () => res(got));
    s.write('POST ' + u.pathname + u.search + ' HTTP/1.1\r\nHost: ' + u.host + '\r\nContent-Type: application/json\r\nContent-Length: ' + b.length + '\r\nConnection: close\r\n\r\n');
    const next = () => { if (i >= b.length) return; s.write(b.slice(i, i + 5)); i += 5; setTimeout(next, 2); };
    next();
  });
  const chans2 = JSON.stringify({ groups: [{ id: 'g9', name: 'Kids' }], channels: [{ k: 'x9', n: 'Toon ☺', g: 'g9' }, { k: 'x8', n: 'Nick', g: 'g9' }, { k: 'x7', n: 'Disney', g: 'g9' }] });
  const t = await trickle(C + '/editor/snapshot?split=1', JSON.stringify({ playlist: { name: 'Q' } }) + '\n' + chans2 + '\n');
  ok('a split snapshot arriving in small pieces is taken', /"ok":true/.test(t), t.slice(0, 400));
  a = await req(L + '/api/state', 'GET', null, T);
  ok('and the browser gets that list whole', a.status === 200 && a.json.data.channels.length === 3 && a.json.data.channels[0].n === 'Toon ☺' && a.json.data.groups[0].name === 'Kids' && a.json.data.playlist.name === 'Q', a.text.slice(0, 300));
  a = await raw(C + '/editor/snapshot?split=1', JSON.stringify({ playlist: { name: 'P' } }) + '\n' + '[1,2]');
  ok('a split snapshot whose list is not a channel list is refused', a.status === 400 && /bad snapshot/.test(a.text), a.text);
  a = await raw(C + '/editor/snapshot?split=1', '{"playlist":');
  ok('and one without its list', a.status === 400);
  a = await req(L + '/api/state', 'GET', null, T);
  ok('a refused one leaves the last list as it was', a.json.data.channels.length === 3);
  await req(C + '/editor/snapshot', 'POST', { playlist: { name: 'P' }, groups: [{ id: 'g1', name: 'News' }], channels: [{ k: 'x1', n: 'CNN', g: 'g1' }], edits: { hiddenGroups: {} } });
  a = await req(L + '/api/save', 'POST', { edits: { hiddenGroups: { g1: 1 } } }, T);
  ok('browser save accepted', a.status === 200 && a.json.pendingRev === 1);
  a = await req(C + '/editor/pending?since=0');
  ok('app receives the save', a.json.rev === 1 && a.json.edits.hiddenGroups.g1 === 1);
  a = await req(C + '/editor/pending?since=1');
  ok('nothing new after applying', a.json.none === true);
  await req(C + '/editor/snapshot', 'POST', { playlist: { name: 'P' }, groups: [], channels: [], edits: {}, appliedRev: 1 });
  a = await req(L + '/api/rev', 'GET', null, T);
  ok('browser sees the TV applied it', a.json.appliedRev === 1);
  // draft autosave: the browser posts unsent work, the app stores it and says so with dsince
  a = await req(L + '/api/draft', 'POST', { state: '{"E":{}}' }, null);
  ok('drafts need a login', a.status === 401);
  a = await req(L + '/api/draft', 'POST', { state: '{"E":{"hiddenGroups":{"g1":1}}}', playlist: 'p1', changes: 1, label: 'Hide News', kind: 'weird' }, T);
  ok('draft accepted', a.status === 200 && a.json.seq === 1, a.text);
  a = await req(C + '/editor/pending?since=1&csince=0&dsince=0');
  ok('app receives the draft', a.json.draft && a.json.draft.seq === 1 && a.json.draft.kind === 'auto' && a.json.draft.label === 'Hide News' && a.json.draft.playlist === 'p1', JSON.stringify(a.json.draft));
  a = await req(L + '/api/rev', 'GET', null, T);
  ok('not yet stored on the TV', a.json.draftSeq === 1 && a.json.draftAck === 0);
  a = await req(C + '/editor/pending?since=1&csince=0&dsince=1');
  ok('once stored, it is not sent again', !a.json.draft);
  a = await req(L + '/api/rev', 'GET', null, T);
  ok('and the browser sees it is safe on the TV', a.json.draftAck === 1);
  a = await req(L + '/api/draft', 'POST', { changes: 1 }, T);
  ok('a draft needs its state', a.status === 400);
  // commands: browser asks, app picks up, app answers, browser reads the answer
  a = await req(L + '/api/command', 'POST', { type: 'refreshPlaylist', args: {} }, T);
  ok('browser can queue an action', a.status === 200 && a.json.id === 1);
  a = await req(C + '/editor/pending?since=1&csince=0');
  ok('app sees the queued action', a.json.commands.length === 1 && a.json.commands[0].type === 'refreshPlaylist');
  a = await req(L + '/api/result?id=1', 'GET', null, T);
  ok('no answer before the app replies', a.json.done === false);
  await req(C + '/editor/result', 'POST', { id: 1, ok: true, msg: 'Reloaded', data: { n: 5 } });
  a = await req(L + '/api/result?id=1', 'GET', null, T);
  ok('browser gets the answer and data', a.json.done && a.json.ok && a.json.data.n === 5);
  a = await req(C + '/editor/pending?since=1&csince=0');
  ok('answered actions leave the queue', a.json.commands.length === 0);
  // backups are locked with a passphrase before the browser sees them
  a = await req(L + '/api/command', 'POST', { type: 'backup', args: {} }, T);
  ok('backup needs a passphrase', a.status === 400);
  a = await req(L + '/api/command', 'POST', { type: 'backup', args: { passphrase: 'correct horse battery' } }, T);
  const bid = a.json.id;
  a = await req(C + '/editor/pending?since=1&csince=1');
  ok('the app never sees the passphrase', a.json.commands[0].type === 'backup' && !JSON.stringify(a.json.commands).includes('horse'));
  const backup = { app: 'TiviBro', kind: 'backup', format: 2, version: '0.6.0', created: new Date().toISOString(), settings: { playlists: [{ id: 'p1', name: 'Home', type: 'xtream', server: 'http://prov.example:8080', user: 'viewer42', pass: 'SECRETPASS' }] }, edits: {}, snaps: { p1: [{ id: 's1' }] } };
  await req(C + '/editor/result', 'POST', { id: bid, ok: true, msg: 'Backup ready', data: backup });
  for (let i = 0; i < 40; i++) { a = await req(L + '/api/result?id=' + bid, 'GET', null, T); if (a.json.done) break; await new Promise(f => setTimeout(f, 100)); }
  ok('browser gets a locked file', a.json.done && a.json.ok && a.json.data.kind === 'backup-encrypted');
  ok('the locked file holds no readable login', !/SECRETPASS|viewer42|prov\.example/.test(JSON.stringify(a.json.data)));
  const file = a.json.data;
  a = await req(L + '/api/restore', 'POST', { file, passphrase: 'wrong passphrase', check: true }, T);
  ok('wrong passphrase is refused', a.status === 400 && /passphrase/i.test(a.json.error));
  const tampered = Object.assign({}, file, { data: file.data.slice(0, -4) + 'AAAA' });
  a = await req(L + '/api/restore', 'POST', { file: tampered, passphrase: 'correct horse battery', check: true }, T);
  ok('a changed file is refused', a.status === 400);
  a = await req(L + '/api/restore', 'POST', { file, passphrase: 'correct horse battery', check: true }, T);
  ok('right passphrase unlocks and describes it', a.status === 200 && a.json.summary.playlists[0].host === 'prov.example' && a.json.summary.restorePoints === 1);
  ok('the description holds no login', !/SECRETPASS|"viewer42"/.test(JSON.stringify(a.json)));
  a = await req(L + '/api/restore', 'POST', { file, passphrase: 'correct horse battery' }, T);
  const rid = a.json.id;
  a = await req(C + '/editor/pending?since=1&csince=' + bid);
  const rc = a.json.commands.filter(c => c.id === rid)[0];
  ok('restore reaches the app unlocked', rc && rc.type === 'restore' && rc.args.data.settings.playlists[0].pass === 'SECRETPASS');
  a = await req(L + '/api/command', 'POST', { type: 'restore', args: { data: backup } }, T);
  ok('restore cannot skip the unlock step', a.status === 400);
  // guide download progress: app posts it, browser reads it with the revision poll
  await req(C + '/editor/progress', 'POST', { active: true, phase: 'download', bytes: 5, total: 10 });
  a = await req(L + '/api/rev', 'GET', null, T);
  ok('browser sees guide progress', a.json.progress && a.json.progress.bytes === 5 && a.json.progress.at > 0);
  ok('browser sees when the TV last checked in', a.json.tvSeen > 0 && a.json.now >= a.json.tvSeen);
  a = await req(L + '/api/command', 'POST', { type: 'backup' });
  ok('actions need a login', a.status === 401);
  for (let i = 0; i < 5; i++) a = await req(L + '/api/login', 'POST', { password: 'WRONG' });
  a = await req(L + '/api/login', 'POST', { password: 'ABCD-EFGH' });
  ok('locks out after 5 wrong passwords, even the right one', a.status === 429, a.status);
  await req(C + '/editor/stop', 'POST', {});
  a = await req(L + '/').catch(() => ({ status: 0 }));
  ok('stops when switched off', a.status === 0);
  // Nothing from a stopped session may reach a TiviBro that starts counting from zero again.
  a = await req(C + '/editor/pending?since=0&csince=0');
  ok('stopping drops unapplied saves and actions', a.json.none === true && !(a.json.commands || []).length, JSON.stringify(a.json).slice(0, 120));
  a = await req(C + '/editor/status');
  ok('and reports them as applied, so a new start skips them', a.json.appliedRev === a.json.pendingRev, a.json.appliedRev + ' / ' + a.json.pendingRev);
  /* Two starts at once (TiviBro starting twice in a second): both get it, and it isn't lost.  It used to
     listen twice, fail the second with "already in use" and forget the first, so every later start failed
     too until the helper restarted (discussion #60: no QR code for the phone). */
  const E = require(path.join(__dirname, '../../service/editor.js')).create(() => {});
  const free = await new Promise((f) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => f(p)); }); });
  const both = await Promise.all([0, 1].map(() => new Promise((f) => E.start(free, 'ABCD-EFGH', (e, st) => f(e ? e.message : st.running)))));
  ok('two starts at once: both get it', both[0] === true && both[1] === true, both.join(' | '));
  ok('and it is still known to be running', E.status().running && E.status().port === free);
  const third = await new Promise((f) => E.start(free, 'ABCD-EFGH', (e, st) => f(e ? e.message : st.running)));
  ok('a later start finds it, not "already in use"', third === true, third);
  E.stop();
  const busy = http.createServer(); await new Promise((f) => busy.listen(0, '0.0.0.0', f));
  const taken = await new Promise((f) => E.start(busy.address().port, 'ABCD-EFGH', (e) => f(e ? e.message : 'started')));
  ok('a port another app holds: says so, and where to pick another', /already in use by another app/.test(taken) && /Settings/.test(taken), taken);
  busy.close();
  r.server.close();
  console.log(fail ? fail + ' failures' : 'all web editor tests passed');
  process.exit(fail ? 1 : 0);
})();
