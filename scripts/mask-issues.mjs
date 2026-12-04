/* Takes logins out of what people post on GitHub (relay/mask.js): issues, issue comments, discussions and
   their comments, whoever wrote them.  Run by the Mask logins workflow:
     on a new or edited issue, comment, discussion or discussion comment: just that one
     node scripts/mask-issues.mjs --all     every issue, discussion and comment (also once a day)
   It also looks for orders to an AI hidden or written in them (relay/guard.js): hidden ones (invisible characters,
   an HTML comment or encoded blob holding orders) are taken out, and the issue or discussion gets the needs-review
   label, so it is read by a person first and as data only.
   Needs GITHUB_TOKEN (issues and discussions write) and GITHUB_REPOSITORY.  Changes a text only when
   something in it was masked or taken out, and says what it changed (never the login itself). */
import fs from 'node:fs';
import { maskSecrets } from '../relay/mask.js';
import { check } from '../relay/guard.js';

const TOKEN = process.env.GITHUB_TOKEN, REPO = process.env.GITHUB_REPOSITORY || 'ohmybahgosh/TiviBro';
const DRY = process.argv.includes('--dry');
if (!TOKEN) { console.error('GITHUB_TOKEN is needed'); process.exit(1); }
const H = { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'tivibro-mask' };
let changed = 0, failed = 0;

async function rest(method, path, body) {
  const r = await fetch('https://api.github.com' + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(method + ' ' + path + ': ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
async function gql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300));
  return j.data;
}
async function pages(path) {
  const all = [];
  for (let p = 1; p < 50; p++) { const l = await rest('GET', path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + p); all.push(...l); if (l.length < 100) break; }
  return all;
}
const REVIEW = 'needs-review';
// The needs-review label: made once if the repository doesn't have it, then put on the issue (REST) or the
// discussion (GraphQL, by its node id).  label(): the label's own node id, for discussions.
let labelId = null;
async function label() {
  if (labelId) return labelId;
  try { await rest('POST', `/repos/${REPO}/labels`, { name: REVIEW, color: 'b60205', description: 'Has text that reads like orders to an AI: a person reads it first' }); } catch (e) { /* already there */ }
  const [owner, name] = REPO.split('/');
  labelId = (await gql('query($o:String!,$n:String!,$l:String!){repository(owner:$o,name:$n){label(name:$l){id}}}', { o: owner, n: name, l: REVIEW })).repository.label.id;
  return labelId;
}
const flagIssue = (n) => rest('POST', `/repos/${REPO}/issues/${n}/labels`, { labels: [REVIEW] });
const flagDiscussion = async (id) => gql('mutation($id:ID!,$l:[ID!]!){addLabelsToLabelable(input:{labelableId:$id,labelIds:$l}){clientMutationId}}', { id, l: [await label()] });

// One text: masked and saved back when that changed anything.
// report: a problem report from a TV (label from-tv, or the relay's follow-up comment), where any public
// address is masked too; people's own posts keep theirs (a DNS server named on purpose).
// One that can't be saved is reported and the rest carry on.
// flag(): marks where it was posted for review, when guard.js found orders to an AI in it.
async function fix(what, body, save, report, flag) {
  const g = check(maskSecrets(body || '', { addresses: !!report })), m = g.text;
  if (g.flags.length) {
    console.log('::warning::' + what + ' needs review: ' + g.flags.join(', '));
    if (!DRY && flag) try { await flag(); } catch (e) { failed++; console.error('Could not label ' + what + ': ' + (e.message || e)); }
  }
  if (m === (body || '')) return;
  changed++;
  console.log('Masked or cleaned ' + what + (DRY ? ' (dry run, not saved)' : ''));
  if (!DRY) try { await save(m); } catch (e) { failed++; console.error('Could not save ' + what + ': ' + (e.message || e)); }
}
const fromTv = (i) => (i.labels || []).some((l) => (l.name || l) === 'from-tv');
const followup = (c) => /<!-- tivibro-followup -->/.test(c.body || '');
const issue = (i) => fix('issue #' + i.number, i.body, (b) => rest('PATCH', `/repos/${REPO}/issues/${i.number}`, { body: b }), fromTv(i), () => flagIssue(i.number));
const comment = (c, n) => fix('a comment on #' + n, c.body, (b) => rest('PATCH', `/repos/${REPO}/issues/comments/${c.id}`, { body: b }), followup(c), () => flagIssue(n));
const discussion = (d) => fix('discussion #' + d.number, d.body, (b) => gql('mutation($id:ID!,$b:String!){updateDiscussion(input:{discussionId:$id,body:$b}){discussion{id}}}', { id: d.node_id || d.id, b }), false, () => flagDiscussion(d.node_id || d.id));
// d: the discussion it is in ({ number, id }), which gets the label.
const dcomment = (c, d) => fix('a comment in discussion #' + d.number, c.body, (b) => gql('mutation($id:ID!,$b:String!){updateDiscussionComment(input:{commentId:$id,body:$b}){comment{id}}}', { id: c.node_id || c.id, b }), false, () => flagDiscussion(d.node_id || d.id));

async function all() {
  for (const i of await pages(`/repos/${REPO}/issues?state=all`)) {
    await issue(i);
    if (i.comments) for (const c of await pages(`/repos/${REPO}/issues/${i.number}/comments`)) await comment(c, i.number);
  }
  const [owner, name] = REPO.split('/');
  let after = null;
  do {
    const d = await gql(`query($o:String!,$n:String!,$a:String){repository(owner:$o,name:$n){discussions(first:30,after:$a){pageInfo{hasNextPage endCursor}
      nodes{id number body comments(first:100){nodes{id body replies(first:100){nodes{id body}}}}}}}}`, { o: owner, n: name, a: after });
    const ds = d.repository.discussions;
    for (const x of ds.nodes) {
      await discussion(x);
      for (const c of x.comments.nodes) { await dcomment(c, x); for (const r of c.replies.nodes) await dcomment(r, x); }
    }
    after = ds.pageInfo.hasNextPage ? ds.pageInfo.endCursor : null;
  } while (after);
}

async function one() {
  const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  if (ev.comment && ev.discussion) return dcomment(ev.comment, ev.discussion);
  if (ev.comment && ev.issue) return comment(ev.comment, ev.issue.number);
  if (ev.discussion) return discussion(ev.discussion);
  if (ev.issue) return issue(ev.issue);
}

(process.argv.includes('--all') || !process.env.GITHUB_EVENT_PATH ? all() : one())
  .then(() => { console.log(changed ? changed + ' text(s) masked or cleaned' : 'Nothing to mask'); if (failed) { console.error(failed + ' could not be saved'); process.exit(1); } })
  .catch((e) => { console.error(e.message || e); process.exit(1); });
