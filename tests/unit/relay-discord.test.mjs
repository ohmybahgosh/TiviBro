/* The Discord bug bot in the relay (relay/discord.js through relay/worker.js): Discord's signature is checked, a PING
   answers PONG, /report opens the form, the form's answers become a masked GitHub issue with the link posted back,
   a moderator's Send to GitHub does the same for a message, one member can't flood it, and /discord/setup writes
   the two commands.
     node --no-warnings tests/unit/relay-discord.test.mjs */
import worker from '../../relay/worker.js';
import { webcrypto as wc } from 'node:crypto';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
const hex = (b) => Buffer.from(b).toString('hex');

// A key pair standing in for the Discord app's.
const keys = await wc.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const pub = hex(await wc.subtle.exportKey('raw', keys.publicKey));
const kv = new Map();
const env = { GITHUB_TOKEN: 'ghp_test', REPO: 'o/r', DISCORD_PUBLIC_KEY: pub, DISCORD_BOT_TOKEN: 'bot', DISCORD_APP_ID: '42', DISCORD_GUILD_ID: '7',
  RATE: { get: async (k) => kv.get(k) || null, put: async (k, v) => { kv.set(k, v); } } };

// A pretend GitHub and Discord API.
let issues = [], edits = [], puts = [];
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), j = (b, s) => new Response(JSON.stringify(b), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
  if (u.endsWith('/repos/o/r/issues') && o.method === 'POST') { const b = JSON.parse(o.body); issues.push(b); return j({ number: 300 + issues.length, html_url: 'https://github.com/o/r/issues/' + (300 + issues.length) }, 201); }
  if (/\/webhooks\/42\/tok\d*\/messages\/@original$/.test(u)) { edits.push(JSON.parse(o.body).content); return j({}); }
  if (/\/channels\/55$/.test(u)) return j({ type: 11, name: 'Movies list empty after update' });
  if (/\/applications\/42\/guilds\/7\/commands$/.test(u)) { puts.push(JSON.parse(o.body)); return j(JSON.parse(o.body)); }
  return j({ message: 'not found' }, 404);
};
const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };
async function send(obj, good = true) {
  const body = JSON.stringify(obj), ts = String(Math.floor(Date.now() / 1000));
  const sig = hex(await wc.subtle.sign({ name: 'Ed25519' }, keys.privateKey, new TextEncoder().encode(ts + body)));
  const r = await worker.fetch(new Request('https://relay/discord', { method: 'POST', body, headers: { 'x-signature-ed25519': good ? sig : sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a'), 'x-signature-timestamp': ts } }), env, ctx);
  await Promise.all(waits.splice(0));
  return { status: r.status, body: r.status === 200 ? await r.json() : await r.text() };
}

let r = await send({ type: 1 }, false);
ok('a request Discord didn\'t sign is turned away', r.status === 401, r.status);
r = await send({ type: 1 });
ok('PING answers PONG', r.status === 200 && r.body.type === 1, JSON.stringify(r.body));

r = await send({ type: 2, application_id: '42', token: 'tok', data: { name: 'report', type: 1 } });
ok('/report opens the form, version required', r.body.type === 9 && r.body.data.custom_id === 'report' && r.body.data.components.length === 5 &&
  r.body.data.components[3].components[0].required === true, JSON.stringify(r.body).slice(0, 300));

const box = (id, value) => ({ type: 1, components: [{ type: 4, custom_id: id, value }] });
const submit = (n, extra) => send({ type: 5, application_id: '42', token: 'tok' + n, member: { user: { id: 'u1' } }, data: { custom_id: 'report', components: [
  box('title', 'Movies empty @everyone'), box('what', 'Nothing shows.  My list: http://line.example.com:8080/get.php?username=bob&password=secret' + (extra || '')), box('steps', 'Open Movies'),
  box('version', '0.6.0-alpha.263'), box('tv', 'LG C1, webOS 6')] } });
r = await submit(1);
ok('the form is answered at once, "working on it"', r.body.type === 5, JSON.stringify(r.body));
const is = issues[0] || {};
ok('…and becomes a GitHub issue with the TV report\'s headings', /^\[Bug\]: Movies empty/.test(is.title) && /### What happened\?/.test(is.body) && /0\.6\.0-alpha\.263/.test(is.body) && is.labels.join() === 'bug,triage', JSON.stringify(is).slice(0, 300));
ok('…with the login and server masked and @everyone broken', !/secret|line\.example|username=bob/.test(is.body) && !/@everyone/.test(is.title), is.body.slice(0, 300) + ' | ' + is.title);
ok('…and the link posted back in Discord', /issue #301/.test(edits[0] || '') && /github\.com\/o\/r\/issues\/301/.test(edits[0]), edits[0]);

await submit(2); await submit(3);
r = await submit(4);
ok('a fourth report in the hour from one member is held back', issues.length === 3 && /few reports in an hour/.test(edits[3] || ''), issues.length + ' ' + edits[3]);

r = await send({ type: 2, application_id: '42', token: 'tok9', guild_id: '7', channel_id: '55', data: { name: 'Send to GitHub', type: 3, target_id: 'm1',
  resolved: { messages: { m1: { id: 'm1', content: 'Movies list is empty since 263, MAC 00:1A:79:12:34:56' } } } } });
const sent = issues[3] || {};
ok('Send to GitHub answers privately at once', r.body.type === 5 && r.body.data.flags === 64, JSON.stringify(r.body));
ok('…and opens an issue named after the forum post, linking back, the MAC masked', /Movies list empty after update/.test(sent.title) && /discord\.com\/channels\/7\/55\/m1/.test(sent.body) && !/34:56/.test(sent.body), JSON.stringify(sent).slice(0, 400));

const s = await (await worker.fetch(new Request('https://relay/discord/setup'), env, ctx)).json();
ok('/discord/setup writes /report and Send to GitHub (moderators only) to the server', s.ok && puts[0].length === 2 && puts[0][1].default_member_permissions === String(1 << 13), JSON.stringify(s));

console.log(fails ? fails + ' failed' : 'all Discord bot checks passed');
process.exit(fails ? 1 : 0);
