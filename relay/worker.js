/* TiviBro report relay: a Cloudflare Worker that turns a "Report a problem" from the web editor
   (on someone's phone or computer) into a GitHub issue, so people don't need a GitHub account.

   POST /report  JSON { title, area, often, what, steps, expected, version, tv, browser, log }
     -> 200 { ok: true, url, number }   the new issue
     -> 4xx/5xx { error }               shown to the person, who can still use the GitHub form
   GET /         -> { ok: true, service: 'tivibro-report' }

   Following a report up (TiviBro tells the viewer when the developer answers, see app/js/reports.js):
     /report also answers { key }: a per-report code (an HMAC of the issue number), kept by the TV.
     GET  /status?n=24,25  -> { ok, issues: [{ n, state, reason, url, reply: { id, at, text }, fixed }] }
       the newest reply from the repo's owner or members (not the relay's own follow-ups), plain text,
       and the newest TiviBro version named in those replies.  Only issues the relay opened (from-tv).
     POST /followup JSON { n, key, what, version, tv, log }  -> { ok, url }
       "Still happening": a comment on that issue, with a fresh log, and the issue reopened if it was
       closed.  Needs the issue's key, so nobody can comment on reports that are not theirs.
     POST /fixed JSON { n, key, what, version, tv }  -> { ok, url, closed }
       "Fixed now" (discussion #121: "is there a my-problem-is-fixed on the TV?"): a short comment saying it
       works on that version, and the issue closed as completed.  The same key; no log.

   Settings (Workers > tivibro-report > Settings > Variables and secrets, and Bindings):
     GITHUB_TOKEN  secret: fine-grained token for the repo, Issues read and write, nothing else
     REPO          text:   ohmybahgosh/TiviBro
     REPORT_KEY    secret: signs the per-report keys (if missing, the GitHub token does)
     RATE          KV namespace: counters for the rate limits below
   The TV already masks logins and server names before a report leaves it; this masks them again,
   caps every field, and keeps reports to a few an hour from one network and 60 a day in all.
   Nothing is stored except the counters (a hash of the address, kept for an hour or a day).

   Install numbers (also here, so there is one small service to look after):
     POST /count  JSON { e: 'install' | 'update' | 'active', v: '0.6.0-alpha.31', w: '25' }  (an LG TV: webOS 25)
                  or { e, v, p: 'android' | 'fire', a: '11' }  (an Android TV or Fire TV box: Android 11)
       install.sh counts an install or an update; TiviBro counts itself once a day ("active"),
       unless switched off in Settings, Updates.  Each network is counted once a day per kind: a key per count
       (a hash of the address and the day, kept 9 days) with what it counted (kind, version, webOS or Android
       version, the country Cloudflare saw), then the day's totals; never an address or an id.
     POST /stats/github  (the Stats workflow, with X-Stats-Key)  the day's GitHub numbers
     GET  /stats?days=N  (X-Stats-Key, or ?k= from tivibro.app/stats)  everything, for the dashboard
   STATS: KV namespace for those totals.  STATS_KEY: secret shared with the workflow and dashboard.

   The Discord server's bug bot (discord.js): POST /discord takes Discord's interactions (/report, Send to GitHub),
   GET /discord/setup puts the commands on the server.  DISCORD_PUBLIC_KEY, DISCORD_APP_ID and DISCORD_GUILD_ID are
   plain settings (wrangler.toml); DISCORD_BOT_TOKEN is a secret. */

const PER_HOUR = 5, PER_DAY = 60, MAX_BODY = 400000, ISSUE_MAX = 62000;
// The sizes a report is tried at, largest first, when GitHub turns a long one down (see report()).
const SIZES = [ISSUE_MAX, 30000, 12000];
const AREAS = ['The guide', 'Channels list or groups', 'Watching fullscreen (quick menu, info panel, zapping)', 'Catch-up', 'Movies and shows', 'Plex', 'Search',
  'Set-up tour', 'Settings', 'Channel logos', 'Reminders or parental controls', 'Web editor on a computer', 'Web editor on a phone or tablet',
  'Backup and restore', 'Updates', 'Something else'];
const OFTEN = ['Every time', 'Sometimes', 'Once'];
const KEEP = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|(.*\.)?(tivibro\.app|github\.com|githubusercontent\.com|jsdelivr\.net|iptv-org\.github\.io)$)/i;

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Stats-Key', 'Access-Control-Max-Age': '86400' };
function json(obj, status) { return new Response(JSON.stringify(obj), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) }); }

import { maskSecrets } from './mask.js';
import { check, plain as shown, note } from './guard.js';
import { interaction as discordInteraction, setup as discordSetup } from './discord.js';
import { demo } from './demo.js';

// Logins and servers, once more: query logins and tokens, user:pass@, Xtream stream paths (the short form
// too: mask.js), the helper's control key, and any server we don't know.
function scrub(s) {
  return maskSecrets(s, { addresses: true })
    .replace(/((?:password|pass|pwd|token|key|auth|sig|signature|hash|session|sid|user|username|u|p)=)[^&\s"'<>]+/gi, '$1***')
    .replace(/\/\/([^/\s:@]+):([^/\s@]+)@/g, '//***:***@')
    .replace(/\/(live|movie|series|timeshift)\/[^/\s]+\/[^/\s]+\//gi, '/$1/***/***/')
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)(?:[^/\s@]*@)?([^/\s:'"?#<>)\]]+)/gi, function (m, scheme, host) { return KEEP.test(host) ? m : scheme + '<server>'; });
}
/* A field from a viewer: masked, and anything hiding orders to an AI taken out (guard.js).  seen (a Set) collects
   why the report needs a person's look, for the needs-review label and the note at its top. */
function field(v, max, seen) {
  const g = check(scrub(v));
  if (seen) g.flags.forEach((f) => seen.add(f));
  return g.text.replace(/\r/g, '').trim().slice(0, max);
}
// No @mentions or issue references from outside: a zero-width space breaks them.
function quiet(s) { return s.replace(/@(?=\w)/g, '@\u200b').replace(/#(?=\d)/g, '#\u200b'); }

async function hash(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function limited(env, ip) {
  if (!env.RATE) return null;
  const now = new Date(), hourKey = 'h:' + await hash(ip) + ':' + now.toISOString().slice(0, 13), dayKey = 'd:' + now.toISOString().slice(0, 10);
  const [h, d] = await Promise.all([env.RATE.get(hourKey), env.RATE.get(dayKey)]);
  if ((+h || 0) >= PER_HOUR) return 'Too many reports from your network in the last hour.  Try again later, or use the GitHub form.';
  if ((+d || 0) >= PER_DAY) return 'The report box is full for today.  Please use the GitHub form instead.';
  await Promise.all([env.RATE.put(hourKey, String((+h || 0) + 1), { expirationTtl: 3700 }), env.RATE.put(dayKey, String((+d || 0) + 1), { expirationTtl: 90000 })]);
  return null;
}

function body(r, max) {
  const fence = s => '```text\n' + s.replace(/```/g, "'''") + '\n```';
  const head = [
    '### Where is the problem?', r.area, '',
    '### What happened?', quiet(shown(r.what)) || '_No answer_', '',
    '### How do you get there?', quiet(shown(r.steps)) || '_No answer_', '',
    '### What did you expect?', quiet(shown(r.expected)) || '_No answer_', '',
    '### How often?', r.often, '',
    '### TiviBro version', r.version, '',
    '### TV or box, and its system', shown(r.tv) || '_Unknown_', ''
  ];
  if (r.browser) head.push('### Web editor problems only - browser and device', shown(r.browser), '');
  head.push('### Log', '');
  const foot = '\n\n<sub>Sent from the TV with Report a problem, through the TiviBro report relay.  Logins and server names were masked on the TV and again here.</sub>';
  let text = (r.flags && r.flags.length ? note(r.flags) + '\n' : '') + head.join('\n');
  let log = r.log;
  const room = (max || ISSUE_MAX) - text.length - foot.length - 200;
  let cut = '';
  if (log.length > room) { log = log.slice(log.length - room); log = log.slice(log.indexOf('\n') + 1); cut = 'The start of the log was cut to fit; this is the newest part.\n\n'; }
  text += '<details><summary>Full log (app and network helper)</summary>\n\n' + cut + fence(log) + '\n\n</details>' + foot;
  return text;
}

async function report(request, env) {
  if (!env.GITHUB_TOKEN || !env.REPO) return json({ error: 'The report relay is not set up yet.  Please use the GitHub form.' }, 503);
  const len = +request.headers.get('content-length') || 0;
  if (len > MAX_BODY) return json({ error: 'That report is too big.' }, 413);
  let j;
  try { const t = await request.text(); if (t.length > MAX_BODY) return json({ error: 'That report is too big.' }, 413); j = JSON.parse(t); } catch (e) { return json({ error: 'That report could not be read.' }, 400); }
  const seen = new Set();
  const r = {
    title: field(j.title, 120, seen), area: AREAS.indexOf(j.area) >= 0 ? j.area : 'Something else', often: OFTEN.indexOf(j.often) >= 0 ? j.often : 'Once',
    what: field(j.what, 4000, seen), steps: field(j.steps, 3000, seen), expected: field(j.expected, 2000, seen),
    version: field(j.version, 40), tv: field(j.tv, 120, seen), browser: field(j.browser, 200, seen), log: field(j.log, MAX_BODY, seen)
  };
  r.flags = [...seen];
  // Only real TiviBro reports: a version like 0.6.0 or 0.6.0-alpha.15, something said, and the TV's log header.
  if (!/^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(r.version)) return json({ error: 'That does not look like a TiviBro report.' }, 400);
  if (r.what.length < 3) return json({ error: 'Say what happened first.' }, 400);
  if (!/^# TiviBro problem report/.test(r.log)) return json({ error: 'That does not look like a TiviBro report.' }, 400);
  const why = await limited(env, request.headers.get('cf-connecting-ip') || 'unknown');
  if (why) return json({ error: why }, 429);
  /* GitHub sometimes answers a long report with 500 (issue #53: the phone app showed "GitHub did not take
     the report (500)") or 422.  Asked again with less of the log (the newest part is kept), the report goes
     through; only after that does it say so. */
  let res = null;
  for (const max of SIZES) {
    res = await fetch('https://api.github.com/repos/' + env.REPO + '/issues', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'tivibro-report-relay', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '[Bug]: ' + quiet(r.title || r.area), body: body(r, max), labels: ['bug', 'triage', 'from-tv'].concat(r.area === 'Plex' ? ['plex'] : [], r.flags.length ? ['needs-review'] : []) })
    });
    if (res.ok || !(res.status >= 500 || res.status === 422)) break;
    console.log('GitHub ' + res.status + ' with a ' + max + ' character report; trying a shorter one: ' + (await res.text()).slice(0, 200));
  }
  if (!res.ok) { const t = await res.text().catch(() => ''); console.log('GitHub ' + res.status + ': ' + t.slice(0, 300)); return json({ error: 'GitHub did not take the report (' + res.status + ').  Please try again in a few minutes, or use the GitHub form.' }, 502); }
  const issue = await res.json();
  return json({ ok: true, url: issue.html_url, number: issue.number, key: await reportKey(env, issue.number) });
}

/* ---------- following a report up ---------- */
const FOLLOW_MARK = '<!-- tivibro-followup -->';
const gh = (env, path, opts) => fetch('https://api.github.com/repos/' + env.REPO + path, Object.assign({}, opts || {}, {
  headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'tivibro-report-relay', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' } }));
async function reportKey(env, n) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.REPORT_KEY || env.GITHUB_TOKEN || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('tivibro-report:' + n));
  return Array.from(new Uint8Array(sig)).slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) { a = String(a || ''); b = String(b || ''); if (a.length !== b.length || !a) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function vparse(v) { const m = /^(\d+)\.(\d+)\.(\d+)(?:-([a-z]+)\.(\d+))?$/.exec(v); return m ? [+m[1], +m[2], +m[3], m[4] ? 0 : 1, m[4] || '', +(m[5] || 0)] : null; }
function vcmp(a, b) { const x = vparse(a), y = vparse(b); for (let i = 0; i < 6; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; }
// What the TV shows: the reply as plain text, without code, pictures, markup or link addresses.
function plain(md) {
  return String(md || '').replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, '').replace(/<details>[\s\S]*?<\/details>/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, function (m, k) { return /^[-*+]$/.test(k) ? '• ' : ''; })
    .replace(/(\*\*|__|`)/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
async function statusOf(env, n) {
  const r = await gh(env, '/issues/' + n);
  if (r.status === 404 || r.status === 410) return { n, gone: true };
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const i = await r.json();
  if (i.pull_request || !(i.labels || []).some(l => (l.name || l) === 'from-tv')) return { n, gone: true };
  let comments = [];
  if (i.comments) {
    const last = Math.max(1, Math.ceil(i.comments / 100));
    const c = await gh(env, '/issues/' + n + '/comments?per_page=100&page=' + last);
    if (c.ok) comments = await c.json();
  }
  const mine = comments.filter(c => /^(OWNER|MEMBER|COLLABORATOR)$/.test(c.author_association) && String(c.body || '').indexOf(FOLLOW_MARK) < 0);
  const last = mine[mine.length - 1];
  let fixed = '';
  mine.forEach(c => { (String(c.body || '').match(/\b\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?\b/g) || []).forEach(v => { if (vparse(v) && (!fixed || vcmp(v, fixed) > 0)) fixed = v; }); });
  return { n, state: i.state, reason: i.state_reason || '', url: i.html_url, title: String(i.title || '').replace(/^\[Bug\]:\s*/, '').slice(0, 120),
    reply: last ? { id: last.id, at: last.created_at, text: plain(last.body).slice(0, 900) } : null, fixed };
}
async function status(request, env, url) {
  if (!env.GITHUB_TOKEN || !env.REPO) return json({ error: 'not set up' }, 503);
  const ns = String(url.searchParams.get('n') || '').split(',').filter(x => /^\d{1,7}$/.test(x)).slice(0, 10);
  if (!ns.length) return json({ error: 'which reports?' }, 400);
  // The same question from many TVs within a few minutes is answered once.
  const cache = typeof caches !== 'undefined' ? caches.default : null, ck = new Request('https://relay.cache/status?n=' + ns.join(','));
  if (cache) { const hit = await cache.match(ck); if (hit) return new Response(hit.body, { headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) }); }
  const issues = await Promise.all(ns.map(Number).map(n => statusOf(env, n).catch(e => ({ n, error: e.message }))));
  const out = JSON.stringify({ ok: true, issues });
  if (cache) await cache.put(ck, new Response(out, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=300' } }));
  return new Response(out, { headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) });
}
async function followup(request, env) {
  if (!env.GITHUB_TOKEN || !env.REPO) return json({ error: 'The report relay is not set up yet.' }, 503);
  let j;
  try { const t = await request.text(); if (t.length > MAX_BODY) return json({ error: 'That is too big.' }, 413); j = JSON.parse(t); } catch (e) { return json({ error: 'That could not be read.' }, 400); }
  const n = /^\d{1,7}$/.test(String(j.n)) ? +j.n : 0;
  if (!n || !same(j.key, await reportKey(env, n))) return json({ error: 'That report is not from this TV.' }, 403);
  const seen = new Set();
  const r = { what: field(j.what, 2000, seen), version: field(j.version, 40), tv: field(j.tv, 120, seen), log: field(j.log, MAX_BODY, seen) };
  const flags = [...seen];
  if (!VER.test(r.version) || !/^# TiviBro problem report/.test(r.log)) return json({ error: 'That does not look like a TiviBro report.' }, 400);
  /* Fixed in a newer TiviBro than the TV has (the newest version the developer's replies name): update first.  Old
     versions keep sending Still happening from the reply screen (issue #91: a TV on alpha 132, months after the fix). */
  const known = await statusOf(env, n).catch(() => null);
  if (known && known.fixed && vparse(r.version) && vcmp(known.fixed, r.version) > 0)
    return json({ error: 'This was fixed in TiviBro ' + known.fixed + ', and this TV has ' + r.version + '.  Update first: Settings > Updates, about and diagnostics.  Then Still happening if it comes back.', update: known.fixed }, 409);
  const why = await limited(env, request.headers.get('cf-connecting-ip') || 'unknown');
  if (why) return json({ error: why }, 429);
  const st = await gh(env, '/issues/' + n);
  if (!st.ok) return json({ error: 'GitHub could not find that report (' + st.status + ').' }, 502);
  const issue = await st.json();
  if (!(issue.labels || []).some(l => (l.name || l) === 'from-tv')) return json({ error: 'That report is not from a TV.' }, 403);
  const fence = s => '```text\n' + s.replace(/```/g, "'''") + '\n```';
  const textAt = (max) => {
    let log = r.log, cut = '';
    const room = max - 3000;
    if (log.length > room) { log = log.slice(log.length - room); log = log.slice(log.indexOf('\n') + 1); cut = 'The start of the log was cut to fit; this is the newest part.\n\n'; }
    return [FOLLOW_MARK].concat(flags.length ? [note(flags)] : [], ['### Still happening', '', quiet(shown(r.what)) || '_No note_', '', 'TiviBro ' + r.version + (r.tv ? ' on ' + shown(r.tv) : '') + '.', '',
      '<details><summary>Log from now (app and network helper)</summary>', '', cut + fence(log), '', '</details>', '',
      '<sub>Sent from the TV with Still happening, through the TiviBro report relay.  Logins and server names were masked on the TV and again here.</sub>']).join('\n');
  };
  let c = null;
  for (const max of SIZES) {
    c = await gh(env, '/issues/' + n + '/comments', { method: 'POST', body: JSON.stringify({ body: textAt(max) }) });
    if (c.ok || !(c.status >= 500 || c.status === 422)) break;
    console.log('GitHub ' + c.status + ' with a ' + max + ' character follow-up; trying a shorter one');
  }
  if (!c.ok) { console.log('GitHub ' + c.status + ': ' + (await c.text()).slice(0, 300)); return json({ error: 'GitHub did not take it (' + c.status + ').' }, 502); }
  const made = await c.json();
  if (flags.length) await gh(env, '/issues/' + n + '/labels', { method: 'POST', body: JSON.stringify({ labels: ['needs-review'] }) });
  if (issue.state === 'closed') await gh(env, '/issues/' + n, { method: 'PATCH', body: JSON.stringify({ state: 'open' }) });
  return json({ ok: true, url: made.html_url, reopened: issue.state === 'closed' });
}

async function fixed(request, env) {
  if (!env.GITHUB_TOKEN || !env.REPO) return json({ error: 'The report relay is not set up yet.' }, 503);
  let j;
  try { const t = await request.text(); if (t.length > 20000) return json({ error: 'That is too big.' }, 413); j = JSON.parse(t); } catch (e) { return json({ error: 'That could not be read.' }, 400); }
  const n = /^\d{1,7}$/.test(String(j.n)) ? +j.n : 0;
  if (!n || !same(j.key, await reportKey(env, n))) return json({ error: 'That report is not from this TV.' }, 403);
  const seen = new Set();
  const r = { what: field(j.what, 2000, seen), version: field(j.version, 40), tv: field(j.tv, 120, seen) };
  const flags = [...seen];
  if (!VER.test(r.version)) return json({ error: 'That does not look like TiviBro.' }, 400);
  /* Fixed in a newer TiviBro than the TV has (the newest version the developer's replies name): update first.  Old
     versions keep sending Still happening from the reply screen (issue #91: a TV on alpha 132, months after the fix). */
  const known = await statusOf(env, n).catch(() => null);
  if (known && known.fixed && vparse(r.version) && vcmp(known.fixed, r.version) > 0)
    return json({ error: 'This was fixed in TiviBro ' + known.fixed + ', and this TV has ' + r.version + '.  Update first: Settings > Updates, about and diagnostics.  Then Still happening if it comes back.', update: known.fixed }, 409);
  const why = await limited(env, request.headers.get('cf-connecting-ip') || 'unknown');
  if (why) return json({ error: why }, 429);
  const st = await gh(env, '/issues/' + n);
  if (!st.ok) return json({ error: 'GitHub could not find that report (' + st.status + ').' }, 502);
  const issue = await st.json();
  if (!(issue.labels || []).some(l => (l.name || l) === 'from-tv')) return json({ error: 'That report is not from a TV.' }, 403);
  const body = [FOLLOW_MARK].concat(flags.length ? [note(flags)] : [], ['### Fixed now', '', quiet(shown(r.what)) || '_No note_', '', 'TiviBro ' + r.version + (r.tv ? ' on ' + shown(r.tv) : '') + '.', '',
    '<sub>Sent from the TV with Fixed now, through the TiviBro report relay.  The report was closed with it; Still happening on the TV opens it again.</sub>']).join('\n');
  const c = await gh(env, '/issues/' + n + '/comments', { method: 'POST', body: JSON.stringify({ body }) });
  if (!c.ok) { console.log('GitHub ' + c.status + ': ' + (await c.text()).slice(0, 300)); return json({ error: 'GitHub did not take it (' + c.status + ').' }, 502); }
  const made = await c.json();
  let closed = issue.state === 'closed';
  // One that needs a person's look stays open for them (and gets the label), whatever it says.
  if (flags.length) { await gh(env, '/issues/' + n + '/labels', { method: 'POST', body: JSON.stringify({ labels: ['needs-review'] }) }); return json({ ok: true, url: made.html_url, closed }); }
  if (!closed) { const p = await gh(env, '/issues/' + n, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) }); closed = p.ok; }
  return json({ ok: true, url: made.html_url, closed });
}

/* ---------- install numbers ---------- */
const KINDS = ['install', 'update', 'active'];
const VER = /^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/;
// The day a count belongs to, in US Eastern time (the dashboard's days; since Nov 24, 2026, UTC before that).
const TZ = 'America/New_York';
function day(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date()); }
const back = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
/* Counting.  Each count is its own KV key, the once-a-day mark for that network and kind ("seen"), with what it
   counted in the key's metadata; a day's numbers are those keys added up (tally).  Until Dec 2026 every count read
   the day's totals, added one and wrote them back: KV keeps no order between writes from different places, so two
   TVs counting at the same moment (or a read of a copy a few seconds old) lost one, and the dashboard's number
   could go down between two looks.  A key per count can't be lost.  Days before that keep their totals (n:<day>);
   a day's totals from the old way and its keys add up while the two overlap. */
const SEEN_DAYS = 9;
async function count(request, env, ctx) {
  if (!env.STATS) return json({ ok: false }, 503);
  let j;
  try { j = JSON.parse((await request.text()).slice(0, 2000)); } catch (e) { return json({ error: 'bad' }, 400); }
  const e = KINDS.indexOf(j.e) >= 0 ? j.e : null, v = VER.test(String(j.v || '')) ? String(j.v) : null, w = /^\d{1,2}$/.test(String(j.w || '')) ? String(j.w) : '?';
  if (!e || !v) return json({ error: 'bad' }, 400);
  // What it runs on: an LG TV unless it says it's a box (older TiviBros never say).  a: the box's Android version.
  const p = j.p === 'android' || j.p === 'fire' ? j.p : 'webos', a = /^\d{1,2}$/.test(String(j.a || '')) ? String(j.a) : '?';
  /* Once a day per network, kind and (for a box) what it is: a hash of the address, forgotten after SEEN_DAYS.  A
     home with an LG TV and a box counts both; an LG TV's key is the same as before boxes were counted. */
  const d = day(), seen = 's:' + d + ':' + e + (p === 'webos' ? '' : ':' + p) + ':' + await hash((request.headers.get('cf-connecting-ip') || '?') + '|' + d);
  if (await env.STATS.get(seen)) return json({ ok: true, counted: false });
  // The country Cloudflare saw the count come from (two letters, never the address).
  await env.STATS.put(seen, '1', { expirationTtl: SEEN_DAYS * 86400, metadata: { e, v, w, p, a, c: country(request) } });
  // Yesterday's keys made into totals once, before they expire (a dashboard nobody opens for a week loses nothing).
  const y = back(d, 1);
  if (ctx && ctx.waitUntil && !rolled[y]) { rolled[y] = 1; ctx.waitUntil(totals(env, y, true).catch(() => {})); }
  return json({ ok: true, counted: true });
}
const rolled = {};
// One count added to a day's totals: per kind and version, webOS version, box kind and Android version, what it ran
// on, and the country.
function add(cur, m) {
  const e = m.e, p = m.p || 'webos';
  cur[e] = cur[e] || {}; cur[e][m.v] = (cur[e][m.v] || 0) + 1;
  if (e === 'active' && p === 'webos') { cur.webos = cur.webos || {}; cur.webos[m.w] = (cur.webos[m.w] || 0) + 1; }
  if (e === 'active' && p !== 'webos') { cur.android = cur.android || {}; cur.android[p + ':' + m.a] = (cur.android[p + ':' + m.a] || 0) + 1; }
  cur.plat = cur.plat || {}; cur.plat[e] = cur.plat[e] || {}; cur.plat[e][p] = (cur.plat[e][p] || 0) + 1;
  cur.cc = cur.cc || {}; cur.cc[e] = cur.cc[e] || {}; cur.cc[e][m.c] = (cur.cc[e][m.c] || 0) + 1;
}
// Two days' totals added together (the old way's and the keys'), plain numbers at any depth.
function merge(a, b) {
  for (const k in b) {
    if (b[k] && typeof b[k] === 'object') { a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; merge(a[k], b[k]); }
    else if (typeof b[k] === 'number') a[k] = (+a[k] || 0) + b[k];
  }
  return a;
}
/* A day's totals: kept ones when the day was closed (f), else the day's keys added up, with whatever the old way
   wrote that day.  keep: a day that's over is stored closed, so it's never added up again.  null when it has none. */
async function totals(env, d, keep) {
  const kept = await env.STATS.get('n:' + d), base = kept ? JSON.parse(kept) : null;
  if (base && base.f) { delete base.f; return base; }
  if (d < back(day(), SEEN_DAYS - 1)) return base;              // older than the keys live: only the old way's
  const cur = {};
  let cursor, n = 0;
  do {
    const page = await env.STATS.list({ prefix: 's:' + d + ':', cursor });
    page.keys.forEach((k) => { if (k.metadata && k.metadata.e) { add(cur, k.metadata); n++; } });
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  const out = base ? merge(base, cur) : n ? cur : null;
  if (keep && out && d < day()) await env.STATS.put('n:' + d, JSON.stringify(Object.assign({ f: 1 }, out)));
  return out;
}
// Cloudflare's two-letter country for a request; '?' when it has none (XX), it is Tor (T1), or it doesn't look like one.
function country(request) {
  const c = String(request.cf && request.cf.country || '').toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'T1' ? c : '?';
}
function keyOk(request, env, url) {
  const k = request.headers.get('x-stats-key') || url.searchParams.get('k') || '';
  if (!env.STATS_KEY || k.length !== env.STATS_KEY.length) return false;
  let diff = 0;
  for (let i = 0; i < k.length; i++) diff |= k.charCodeAt(i) ^ env.STATS_KEY.charCodeAt(i);
  return diff === 0;
}
async function putGithub(request, env) {
  const t = await request.text();
  if (t.length > 2000000) return json({ error: 'too big' }, 413);
  const j = JSON.parse(t), d = /^\d{4}-\d\d-\d\d$/.test(j.date || '') ? j.date : day();
  await env.STATS.put('gh:' + d, t);
  return json({ ok: true, date: d });
}
async function getStats(env, url) {
  const days = Math.min(730, Math.max(1, +url.searchParams.get('days') || 365)), out = [];
  const end = day();
  const keys = [];
  for (let i = days - 1; i >= 0; i--) keys.push(back(end, i));
  // KV reads in parallel, a few dozen at a time.
  for (let i = 0; i < keys.length; i += 50) {
    const part = keys.slice(i, i + 50);
    const got = await Promise.all(part.map(async d => {
      const [n, g] = await Promise.all([totals(env, d, true), env.STATS.get('gh:' + d)]);
      return n || g ? { date: d, counts: n, github: g ? JSON.parse(g) : null } : null;
    }));
    got.forEach(x => { if (x) out.push(x); });
  }
  return json({ ok: true, days: out });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    // The demo playlist (demo.js): its list, channels and guide.
    if (request.method === 'GET' && url.pathname.indexOf('/demo/') === 0) { const d = demo(url, Date.now()); if (d) return d; }
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) return json({ ok: true, service: 'tivibro-report', ready: !!(env.GITHUB_TOKEN && env.REPO) });
    if (request.method === 'POST' && url.pathname === '/count') {
      try { return await count(request, env, ctx); } catch (e) { console.log('count error: ' + (e && e.message)); return json({ ok: false }, 500); }
    }
    if (url.pathname === '/stats/github' && request.method === 'POST') { if (!keyOk(request, env, url)) return json({ error: 'not allowed' }, 403); return await putGithub(request, env); }
    if (url.pathname === '/stats' && request.method === 'GET') { if (!keyOk(request, env, url)) return json({ error: 'not allowed' }, 403); return await getStats(env, url); }
    if (request.method === 'GET' && url.pathname === '/status') {
      try { return await status(request, env, url); } catch (e) { console.log('status error: ' + (e && e.message)); return json({ error: 'The report relay had a problem.' }, 500); }
    }
    if (request.method === 'POST' && url.pathname === '/followup') {
      try { return await followup(request, env); } catch (e) { console.log('followup error: ' + (e && e.stack || e)); return json({ error: 'The report relay had a problem.' }, 500); }
    }
    if (request.method === 'POST' && url.pathname === '/fixed') {
      try { return await fixed(request, env); } catch (e) { console.log('fixed error: ' + (e && e.stack || e)); return json({ error: 'The report relay had a problem.' }, 500); }
    }
    if (request.method === 'POST' && url.pathname === '/discord') {
      try { return await discordInteraction(request, env, ctx, { field, quiet, gh, plain: shown, note }); } catch (e) { console.log('discord error: ' + (e && e.stack || e)); return json({ error: 'discord' }, 500); }
    }
    if (request.method === 'GET' && url.pathname === '/discord/setup') return json(await discordSetup(env));
    if (request.method === 'POST' && url.pathname === '/report') {
      try { return await report(request, env); } catch (e) { console.log('relay error: ' + (e && e.stack || e)); return json({ error: 'The report relay had a problem.  Please use the GitHub form.' }, 500); }
    }
    return json({ error: 'not found' }, 404);
  }
};
