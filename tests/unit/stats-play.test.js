/* Google Play's numbers for the stats dashboard (scripts/stats/play.js): a storage read-only sign-in, the month files
   from Play's bucket read in UTF-16, and each day's installs, uninstalls, devices, crashes and ratings.
     node tests/unit/stats-play.test.js */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const Play = require('../../scripts/stats/play.js');

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const sa = { client_email: 'play@example.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
const [m0, m1] = Play.months();
const u16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
const FILES = {
  ['stats/installs/installs_app.tivibro.phone_' + m1 + '_overview.csv']: u16('Date,Package Name,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Total User Installs,Daily User Installs,Daily User Uninstalls,Active Device Installs,Install events,Update events,Uninstall events\n' +
    '2026-12-01,app.tivibro.phone,6,1,40,300,5,1,120,6,41,1\n2026-12-02,app.tivibro.phone,8,2,30,308,7,2,126,8,31,2\n'),
  ['stats/installs/installs_app.tivibro.phone_' + m1 + '_country.csv']: u16('Date,Package Name,Country,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Total User Installs,Daily User Installs,Daily User Uninstalls,Active Device Installs\n' +
    '2026-12-01,app.tivibro.phone,US,3,0,10,100,3,0,60\n2026-12-02,app.tivibro.phone,US,4,1,9,104,4,1,62\n2026-12-02,app.tivibro.phone,DE,2,0,5,40,2,0,30\n'),
  ['stats/crashes/crashes_app.tivibro.phone_' + m1 + '_overview.csv']: Buffer.from('Date,Package Name,Daily Crashes,Daily ANRs\n2026-12-02,app.tivibro.phone,1,0\n2026-12-05,app.tivibro.phone,0,0\n'),
  ['stats/ratings/ratings_app.tivibro.phone_' + m1 + '_overview.csv']: u16('Date,Package Name,Daily Average Rating,Total Average Rating\n2026-12-02,app.tivibro.phone,5,4.8\n')
};
const asked = [];
global.fetch = async (url, init) => {
  if (/oauth2/.test(url)) {
    const claim = JSON.parse(Buffer.from(decodeURIComponent(/assertion=([^&]+)/.exec(init.body)[1]).split('.')[1], 'base64').toString());
    assert.ok(/devstorage\.read_only$/.test(claim.scope), 'a read-only storage sign-in');
    return new Response(JSON.stringify({ access_token: 'tok' }));
  }
  assert.strictEqual(init.headers.Authorization, 'Bearer tok');
  const m = /\/b\/pubsite_prod_rev_1\/o\/([^?]+)\?alt=media$/.exec(url); assert.ok(m, url);
  const name = decodeURIComponent(m[1]); asked.push(name);
  return FILES[name] ? new Response(FILES[name]) : new Response('{"error":"not found"}', { status: 404 });
};

(async () => {
  const p = await Play.collect(JSON.stringify(sa), 'pubsite_prod_rev_1', 'app.tivibro.phone');
  assert.ok(asked.some((n) => n.indexOf('_' + m0 + '_') >= 0), 'last month asked for too');
  assert.deepStrictEqual(p.daily[1], { date: '2026-12-02', installs: 7, uninstalls: 2, deviceInstalls: 8, updates: 30, active: 126, total: 308, crashes: 1, anrs: 0, rating: 5, ratingAll: 4.8 });
  // The crash report's later day (no install numbers yet) left out, not shown as 0 devices.
  assert.strictEqual(p.newest, '2026-12-02'); assert.strictEqual(p.daily.length, 2);
  assert.deepStrictEqual(p.countries, [{ cc: 'US', active: 62, installs: 7 }, { cc: 'DE', active: 30, installs: 2 }]);
  assert.deepStrictEqual(Play.csv('a,"b, c"\n1,"x ""y"""\n'), [{ a: '1', 'b, c': 'x "y"' }]);
  // No install reports at all (a wrong bucket or package): an error, which collect.js keeps as playError.
  for (const k of Object.keys(FILES)) delete FILES[k];
  await assert.rejects(Play.collect(sa, 'pubsite_prod_rev_1', 'app.tivibro.phone'), /no install reports/);
  console.log('all Play stats checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
