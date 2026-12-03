#!/usr/bin/env node
/* A new release on the TiviBro Discord's #announcements (the Release workflow, after the GitHub release is out):
   the headlines of "New in" from CHANGELOG.md (the bold part of each item) and the release link.
     DISCORD_RELEASE_WEBHOOK=<webhook URL> node scripts/discord-release.js 0.6.0-alpha.263 <release URL>
   Without the webhook (a fork, or not set up) it says so and does nothing.  Discord takes 2,000 characters. */
'use strict';
const fs = require('fs'), path = require('path');
const [version, link] = process.argv.slice(2), hook = process.env.DISCORD_RELEASE_WEBHOOK || '';
if (!version) { console.error('node scripts/discord-release.js <version> <release URL>'); process.exit(1); }
if (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(hook)) { console.log('No Discord webhook set: nothing posted'); process.exit(0); }

// The "New in" items of this version: "- **Headline:** text" gives "Headline".
function headlines(md, v) {
  const n = (/alpha\.(\d+)$/.exec(v) || [])[1], start = md.indexOf(n ? '### New in alpha ' + n : '## ' + v);
  if (start < 0) return [];
  const rest = md.slice(start), end = rest.slice(4).search(/\n##+ /);
  const part = end < 0 ? rest : rest.slice(0, end + 4);
  return part.split('\n').map((l) => (/^- \*\*(.+?)\*\*/.exec(l) || [])[1]).filter(Boolean).map((h) => h.replace(/[:.]$/, ''));
}
const md = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
const items = headlines(md, version);
let text = '**TiviBro ' + version + ' is out**\n' + items.map((h) => '- ' + h).join('\n');
const tail = '\n\nUpdate from Settings > System on the TV.  What\'s new and the downloads: <' + (link || 'https://tivibro.app/changelog') + '>';
if (text.length + tail.length > 1990) text = text.slice(0, 1990 - tail.length - 2).replace(/\n[^\n]*$/, '') + '\n…';
fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text + tail, allowed_mentions: { parse: [] } }) })
  .then((r) => { console.log('Discord answered ' + r.status); if (!r.ok) process.exitCode = 1; }, (e) => { console.log('Discord: ' + e.message); process.exitCode = 1; });
