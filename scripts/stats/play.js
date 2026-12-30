/* Google Play's numbers for the stats dashboard: the daily reports Play writes to its Cloud Storage bucket
   (Play Console > Download reports > Statistics), read by the Stats workflow with the Play upload service account.
   That account needs "View app information and download bulk reports" for the app in Play Console, and the
   bucket's name in the repo variable PLAY_BUCKET (pubsite_prod_rev_..., from "Copy Cloud Storage URI").
   Play fills each day in two or three days late, and the phone app and the Android TV app are one package, so the
   numbers are both together.
     const Play = require('./play.js');  Play.collect(serviceAccountJson, bucket, pkg) -> Promise<{ daily, countries, ... }> */
'use strict';
const { token } = require('./ga4.js');

const SCOPE = 'https://www.googleapis.com/auth/devstorage.read_only';
const GCS = 'https://storage.googleapis.com/storage/v1/b/';

// One report file's text: Play writes UTF-16 (with its byte order mark), sometimes UTF-8.
function decode(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.slice(2).toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) { const b = Buffer.from(buf.slice(2)); b.swap16(); return b.toString('utf16le'); }
  return buf.toString('utf8').replace(/^\ufeff/, '');
}
/* A CSV's rows as objects keyed by the header in lowercase ("daily user installs").  Play's files quote nothing
   but a country or device name may, so quoted fields are read too. */
function csv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); rows.push(out);
  }
  const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
  return rows.map((r) => { const o = {}; head.forEach((h, i) => { o[h] = (r[i] || '').trim(); }); return o; });
}
const num = (v) => { const n = +String(v == null ? '' : v).replace(/,/g, ''); return isFinite(n) ? n : 0; };
// This month and the one before, as Play names its files (202612).
function months(now) {
  const d = new Date(now || Date.now()), y = d.getUTCFullYear(), m = d.getUTCMonth();
  const p = new Date(Date.UTC(y, m - 1, 1));
  return [p.getUTCFullYear() + String(p.getUTCMonth() + 1).padStart(2, '0'), y + String(m + 1).padStart(2, '0')];
}

/* Everything the dashboard shows from Play: each day of the last two months (installs, uninstalls, updates, the
   devices with it installed; crashes and ANRs; ratings), and by country the newest day's installed devices and the
   two months' installs. */
async function collect(saJson, bucket, pkg) {
  const sa = typeof saJson === 'string' ? JSON.parse(saJson) : saJson;
  const tok = await token(sa, SCOPE), auth = { Authorization: 'Bearer ' + tok };
  const get = async (name) => {
    const r = await fetch(GCS + encodeURIComponent(bucket) + '/o/' + encodeURIComponent(name) + '?alt=media', { headers: auth });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(name + ': ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return csv(decode(Buffer.from(await r.arrayBuffer())));
  };
  const both = async (kind, part) => {
    const out = [];
    for (const ym of months()) { const rows = await get('stats/' + kind + '/' + kind + '_' + pkg + '_' + ym + '_' + part + '.csv'); if (rows) out.push(...rows); }
    return out;
  };
  const [ov, cc, cr, ra] = await Promise.all([both('installs', 'overview'), both('installs', 'country'), both('crashes', 'overview').catch(() => []), both('ratings', 'overview').catch(() => [])]);
  if (!ov.length) throw new Error('no install reports for ' + pkg + ' in ' + bucket);
  const byDate = {};
  const day = (d) => byDate[d] || (byDate[d] = { date: d });
  ov.forEach((r) => {
    const d = day(r.date);
    d.installs = num(r['daily user installs']); d.uninstalls = num(r['daily user uninstalls']);
    d.deviceInstalls = num(r['daily device installs']); d.updates = num(r['daily device upgrades'] || r['update events']);
    d.active = num(r['active device installs']); d.total = num(r['total user installs']);
  });
  cr.forEach((r) => { if (!r.date) return; const d = day(r.date); d.crashes = num(r['daily crashes']); d.anrs = num(r['daily anrs']); });
  ra.forEach((r) => { if (!r.date) return; const d = day(r.date); d.rating = num(r['daily average rating']) || null; d.ratingAll = num(r['total average rating']) || null; });
  /* Only the days the install report has: the crash and rating reports run a few days ahead of it, and their days
     alone read as 0 devices installed (the dashboard's newest day showed 0). */
  const daily = Object.keys(byDate).sort().map((k) => byDate[k]).filter((d) => d.active !== undefined);
  // By country: the newest day's installed devices, and the installs over both months.
  const newest = cc.reduce((a, r) => (r.date > a ? r.date : a), '');
  const countries = {};
  cc.forEach((r) => {
    const k = (r.country || '?').toUpperCase(), c = countries[k] || (countries[k] = { cc: k, active: 0, installs: 0 });
    c.installs += num(r['daily user installs']);
    if (r.date === newest) c.active = num(r['active device installs']);
  });
  return { pkg, daily, newest: daily.length ? daily[daily.length - 1].date : '', countries: Object.values(countries).sort((a, b) => b.active - a.active || b.installs - a.installs).slice(0, 40) };
}

module.exports = { collect, csv, decode, months };
