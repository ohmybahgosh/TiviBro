/* The TiviBro Discord server's bug bot, in the report relay (worker.js routes /discord here).  Discord sends its
   interactions to POST /discord, signed with the app's key (DISCORD_PUBLIC_KEY), and nothing else gets in.

     /report               anyone: a form (title, what happened, steps, version, TV), opened as a GitHub issue
     Send to GitHub        moderators (Manage Messages), right-click a message: that message and its thread as an issue
     GET /discord/setup    puts those two commands on the server (DISCORD_BOT_TOKEN, DISCORD_APP_ID, DISCORD_GUILD_ID);
                           harmless to call again, it only writes the same two commands

   The text is masked like a TV report (worker.js scrub: logins, server names, MAC addresses), @mentions and #numbers are
   broken, and one Discord member can open a few issues an hour.  Discord wants an answer within 3 seconds, so the bot
   answers "working on it" at once and fills in the issue link when GitHub has answered (the interaction's own token,
   valid for 15 minutes; no bot token needed for that). */

const API = 'https://discord.com/api/v10';
const PER_HOUR = 3;
const MANAGE_MESSAGES = String(1 << 13);
// Discord's numbers: interaction types, response types, component types, command types.
const PING = 1, COMMAND = 2, MODAL_SUBMIT = 5;
const PONG = 1, DEFERRED = 5, MODAL = 9;

/* The commands /discord/setup writes.  Guild commands show up at once (global ones take up to an hour). */
const COMMANDS = [
  { name: 'report', type: 1, description: 'Report a TiviBro bug: it becomes a GitHub issue the developer follows' },
  { name: 'Send to GitHub', type: 3, default_member_permissions: MANAGE_MESSAGES, dm_permission: false }
];

function hex(s) { const a = new Uint8Array(s.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16); return a; }
// Discord signs timestamp + body with Ed25519; a request that doesn't check out gets 401, as Discord's own test expects.
async function verified(request, env, body) {
  const sig = request.headers.get('x-signature-ed25519') || '', ts = request.headers.get('x-signature-timestamp') || '';
  if (!env.DISCORD_PUBLIC_KEY || !/^[0-9a-f]{128}$/i.test(sig) || !ts) return false;
  try {
    const key = await crypto.subtle.importKey('raw', hex(env.DISCORD_PUBLIC_KEY), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, hex(sig), new TextEncoder().encode(ts + body));
  } catch (e) { return false; }
}
const reply = obj => new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json' } });

// The /report form: five boxes, the version required so a report can be matched to a release.
function form() {
  const box = (id, label, style, req, max, hint) => ({ type: 1, components: [{ type: 4, custom_id: id, label, style, required: req, max_length: max, placeholder: hint }] });
  return { custom_id: 'report', title: 'Report a TiviBro bug', components: [
    box('title', 'In a few words', 1, true, 100, 'Movies list is empty after the update'),
    box('what', 'What happened, and what you expected', 2, true, 3000, 'No logins, playlist links or MAC addresses, please'),
    box('steps', 'How do you get there?', 2, false, 2000, 'Open Movies, pick a category...'),
    box('version', 'TiviBro version (Settings > System)', 1, true, 40, '0.6.0-alpha.263'),
    box('tv', 'TV model and webOS version', 1, false, 120, 'LG OLED55C1, webOS 6')
  ] };
}
const valueOf = (data, id) => { for (const row of data.components || []) for (const c of row.components || []) if (c.custom_id === id) return c.value || ''; return ''; };

// A few issues an hour from one Discord member (the KV counter worker.js uses for TV reports).
async function tooMany(env, user) {
  if (!env.RATE) return false;
  const key = 'dh:' + user + ':' + new Date().toISOString().slice(0, 13), n = +(await env.RATE.get(key)) || 0;
  if (n >= PER_HOUR) return true;
  await env.RATE.put(key, String(n + 1), { expirationTtl: 3700 });
  return false;
}

// The issue, as the TV's reports look (same headings), with where it came from on Discord.
// r.flags: why it needs a person's look (worker.js field, guard.js), shown first.
function issueBody(h, r, from) {
  return (r.flags && r.flags.length ? [h.note(r.flags)] : []).concat(['### What happened?', h.quiet(h.plain(r.what || '')) || '_No answer_', '', '### How do you get there?', h.quiet(h.plain(r.steps || '')) || '_No answer_', '',
    '### TiviBro version', h.plain(r.version || '') || '_Not given_', '', '### TV model and webOS version', h.plain(r.tv || '') || '_Unknown_', '',
    '<sub>' + from + '  Logins and server names were masked.  A log helps: in TiviBro, Settings > System > Report a problem.</sub>']).join('\n');
}
async function openIssue(env, h, title, text, flagged) {
  const res = await h.gh(env, '/issues', { method: 'POST', body: JSON.stringify({ title: '[Bug]: ' + h.quiet(title), body: text, labels: ['bug', 'triage'].concat(flagged ? ['needs-review'] : []) }) });
  if (!res.ok) throw new Error('GitHub answered ' + res.status + ': ' + (await res.text()).slice(0, 200));
  return res.json();
}
// The answer under the interaction ("working on it" becomes the link, or what went wrong).
function finish(env, i, content) {
  return fetch(API + '/webhooks/' + i.application_id + '/' + i.token + '/messages/@original', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
}

/* /report sent: the form's answers as an issue.  The answer shows in the channel, so others see it was taken. */
async function fromForm(env, i, h) {
  const d = i.data, user = (i.member && i.member.user) || i.user || {};
  const seen = new Set();
  const r = { what: h.field(valueOf(d, 'what'), 3000, seen), steps: h.field(valueOf(d, 'steps'), 2000, seen), version: h.field(valueOf(d, 'version'), 40, seen), tv: h.field(valueOf(d, 'tv'), 120, seen) };
  const title = h.field(valueOf(d, 'title'), 100, seen);
  r.flags = [...seen];
  try {
    if (await tooMany(env, user.id || 'x')) return await finish(env, i, 'That is a few reports in an hour.  Try again later, or use Report a problem in TiviBro (Settings > System).');
    const issue = await openIssue(env, h, title, issueBody(h, r, 'Reported on the TiviBro Discord with /report.'), r.flags.length > 0);
    await finish(env, i, 'Thanks, this is now GitHub issue #' + issue.number + ': <' + issue.html_url + '>.  Follow it there, and add a log with Report a problem in TiviBro (Settings > System) if you can.');
  } catch (e) { console.log('discord report: ' + e.message); await finish(env, i, 'GitHub did not take it just now.  Please try again in a few minutes, or use Report a problem in TiviBro (Settings > System).'); }
}

/* Send to GitHub on a message: its text (and the thread's name, a forum post's title) as an issue, linked back. */
async function fromMessage(env, i, h) {
  const m = (i.data.resolved && i.data.resolved.messages || {})[i.data.target_id] || {};
  const where = 'https://discord.com/channels/' + i.guild_id + '/' + i.channel_id + '/' + m.id;
  try {
    let title = '';
    if (env.DISCORD_BOT_TOKEN) {                      // the thread's (forum post's) name, when the bot can read it
      const c = await fetch(API + '/channels/' + i.channel_id, { headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN } });
      if (c.ok) { const ch = await c.json(); if (ch.type === 11 || ch.type === 12) title = ch.name || ''; }
    }
    const seen = new Set(), text = h.field(m.content || '', 4000, seen);
    if (!text) return await finish(env, i, 'That message has no text to send.');
    const head = h.field(title || text.split('\n')[0], 100, seen);
    const issue = await openIssue(env, h, head, issueBody(h, { what: text, flags: [...seen] }, 'From the TiviBro Discord (' + where + '), sent by a moderator.'), seen.size > 0);
    await finish(env, i, 'Sent to GitHub as issue #' + issue.number + ': <' + issue.html_url + '>.  Updates are posted there.');
  } catch (e) { console.log('discord send: ' + e.message); await finish(env, i, 'GitHub did not take it: ' + e.message.slice(0, 150)); }
}

/* POST /discord.  h: worker.js's helpers (field, quiet, gh, plain, note), so the masking and the GitHub token are the relay's own. */
export async function interaction(request, env, ctx, h) {
  const body = await request.text();
  if (!(await verified(request, env, body))) return new Response('bad signature', { status: 401 });
  const i = JSON.parse(body);
  if (i.type === PING) return reply({ type: PONG });
  if (!env.GITHUB_TOKEN || !env.REPO) return reply({ type: 4, data: { content: 'The bug bot is not set up yet.', flags: 64 } });
  if (i.type === COMMAND && i.data.name === 'report') return reply({ type: MODAL, data: form() });
  if (i.type === COMMAND && i.data.name === 'Send to GitHub') { ctx.waitUntil(fromMessage(env, i, h)); return reply({ type: DEFERRED, data: { flags: 64 } }); }
  if (i.type === MODAL_SUBMIT && i.data.custom_id === 'report') { ctx.waitUntil(fromForm(env, i, h)); return reply({ type: DEFERRED }); }
  return reply({ type: 4, data: { content: 'I don\'t know that one.', flags: 64 } });
}

/* GET /discord/setup: the commands on the server (overwriting the bot's own, nothing else). */
export async function setup(env) {
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_APP_ID || !env.DISCORD_GUILD_ID) return { ok: false, error: 'DISCORD_BOT_TOKEN, DISCORD_APP_ID and DISCORD_GUILD_ID are needed' };
  const res = await fetch(API + '/applications/' + env.DISCORD_APP_ID + '/guilds/' + env.DISCORD_GUILD_ID + '/commands', {
    method: 'PUT', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(COMMANDS) });
  const t = await res.text();
  return res.ok ? { ok: true, commands: JSON.parse(t).map(c => c.name) } : { ok: false, status: res.status, error: t.slice(0, 300) };
}
