/* Logins read out of a messy paste (service/editor/plread.js, Compare playlists, discussion #301): links stuck
   together, broken schemes, web page escapes, labels over several lines, a MAC on the next line, JSON, a table,
   a pasted M3U, duplicates, and what's left over said, never dropped. */
'use strict';
const assert = require('assert');
const P = require('../../service/editor/plread.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ' + name); };
const real = (r) => r.items.filter((x) => !x.dupOf);

const MESSY = [
  'Here are my lists',
  '1) http://alpha-tv.example:8080/get.php?username=bob123&amp;password=x9k2&amp;type=m3u_plus&amp;output=tshttp://beta.example/playlist/5d1f.m3u',
  '- Server: gamma.example:2095   Username: maria   Password: "p@ss w0rd"',
  'portal -> http://delta.example/c/',
  'MAC: 00-1a-79-ab-cd-ef',
  'hxxp//alpha-tv.example:8080/get.php?username=bob123&password=x9k2&type=m3u',
  'epsilon.example:25461 user7 secret7',
  'http://zeta.example:80/live/carl/pw55/12345.ts',
  'thanks!! expires 12/2027'
].join('\n');

t('a messy message: every login found, mended, the duplicate folded, the chatter left over', () => {
  const r = P.read(MESSY), x = real(r);
  assert.deepStrictEqual(x.map((i) => i.kind), ['xtream', 'm3u', 'xtream', 'stalker', 'xtream', 'xtream']);
  assert.deepStrictEqual([x[0].server, x[0].user, x[0].pass], ['http://alpha-tv.example:8080', 'bob123', 'x9k2']);
  assert.strictEqual(x[1].m3u, 'http://beta.example/playlist/5d1f.m3u');
  assert.ok(x[1].notes.some((s) => /stuck together/.test(s)));
  assert.deepStrictEqual([x[2].server, x[2].user, x[2].pass], ['http://gamma.example:2095', 'maria', 'p@ss w0rd']);
  assert.deepStrictEqual([x[3].portal, x[3].mac], ['http://delta.example/c/', '00:1A:79:AB:CD:EF']);
  assert.deepStrictEqual([x[4].server, x[4].user, x[4].pass], ['http://epsilon.example:25461', 'user7', 'secret7']);
  assert.deepStrictEqual([x[5].server, x[5].user, x[5].pass], ['http://zeta.example:80', 'carl', 'pw55']);
  const dup = r.items.find((i) => i.dupOf);
  assert.ok(dup && dup.dupOf === 1 && dup.notes.some((s) => /broken/.test(s)), JSON.stringify(dup));
  assert.deepStrictEqual(r.left, ['Here are my lists', 'thanks!! expires 12/2027']);
});
t('labels over several lines, in another language', () => {
  const x = real(P.read('Servidor: http://y.example:8080\nUsuario: juan\nContraseña: abc 123'));
  assert.strictEqual(x.length, 1);
  assert.deepStrictEqual([x[0].server, x[0].user, x[0].pass], ['http://y.example:8080', 'juan', 'abc']);
});
t('a portal with its MAC on the same line, and one with none', () => {
  const x = real(P.read('http://z.example:2052/c/  00:1A:79:12:34:56\nhttp://w.example/stalker_portal/c/'));
  assert.strictEqual(x[0].mac, '00:1A:79:12:34:56');
  assert.ok(x[1].needMac);
});
t('JSON and a table', () => {
  assert.strictEqual(real(P.read('[{"url":"http://eta.example:8000","username":"ann","password":"q1"},{"portal":"http://p.example/c/","mac":"001a79010203"}]')).map((i) => i.kind).join(), 'xtream,stalker');
  const x = real(P.read('server,username,password\nhttp://a.example:8080,u1,p1\nb.example:80,u2,p2'));
  assert.deepStrictEqual(x.map((i) => i.server), ['http://a.example:8080', 'http://b.example:80']);
});
t('a pasted M3U from one account is that account\'s login', () => {
  const x = real(P.read('#EXTM3U\n#EXTINF:-1,A\nhttp://x.example:8080/live/u1/p1/1.ts\n#EXTINF:-1,B\nhttp://x.example:8080/live/u1/p1/2.ts'));
  assert.deepStrictEqual([x[0].kind, x[0].user, x[0].nlinks], ['xtream', 'u1', 2]);
  assert.strictEqual(real(P.read('#EXTM3U\n#EXTINF:-1,A\nhttp://one.example/a.m3u8\n#EXTINF:-1,B\nhttp://two.example/b.m3u8'))[0].kind, 'm3utext');
});
t('a server alone needs its login; http and :80 of one login are one', () => {
  const x = real(P.read('http://lonely.example:8080'));
  assert.ok(x[0].needLogin);
  const r = P.read('http://h.example/get.php?username=a&password=b\nhttp://h.example:80/player_api.php?username=a&password=b');
  assert.strictEqual(real(r).length, 1);
});
t('a provider\'s message: the portal, then MACs each with a date (discussion #500)', () => {
  const x = real(P.read('http://stalker.panel.example:8080/c/\n00:1A:79:12:34:56 - June 2, 2027, 10:44 am\n00:1A:79:AB:CD:EF - December 21, 2026, 11:50 am\n'));
  assert.deepStrictEqual(x.map((i) => [i.kind, i.portal, i.mac]), [['stalker', 'http://stalker.panel.example:8080/c/', '00:1A:79:12:34:56'], ['stalker', 'http://stalker.panel.example:8080/c/', '00:1A:79:AB:CD:EF']]);
  // After another kind of link, a MAC line isn't that portal's.
  const y = P.read('http://stalker.panel.example:8080/c/ 00:1A:79:12:34:56\nhttp://x.example:8080/get.php?username=a&password=b\n00:1A:79:AB:CD:EF');
  assert.strictEqual(real(y).length, 2);
});
console.log(n + ' passed');
