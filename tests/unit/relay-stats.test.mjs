/* The relay's install numbers (relay/worker.js): counting, once a day per network, and the stats store.
     node tests/unit/relay-stats.test.mjs */
import worker from '../../relay/worker.js';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
const kv = new Map();
// KV with metadata and list (a page of 2, so paging is tried); the metadata kept beside the value.
const meta = new Map();
const env = { STATS_KEY: 'k'.repeat(32), STATS: {
  get: async (k) => kv.has(k) ? kv.get(k) : null,
  put: async (k, v, o) => { kv.set(k, v); if (o && o.metadata) meta.set(k, o.metadata); },
  list: async ({ prefix, cursor }) => { const all = [...kv.keys()].filter((k) => k.startsWith(prefix)).sort(), at = +(cursor || 0), keys = all.slice(at, at + 2).map((name) => ({ name, metadata: meta.get(name) }));
    return { keys, list_complete: at + 2 >= all.length, cursor: String(at + 2) }; }
} };
const req = (path, opts = {}) => new Request('https://relay.example' + path, Object.assign({ headers: Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}) }, opts));
const post = (path, body, ip, headers) => worker.fetch(req(path, { method: 'POST', body: JSON.stringify(body), headers: Object.assign({ 'cf-connecting-ip': ip || '1.2.3.4' }, headers || {}) }), env);

let r = await (await post('/count', { e: 'active', v: '0.6.0-alpha.31', w: '25' })).json();
ok('a TV counts itself', r.counted === true);
r = await (await post('/count', { e: 'active', v: '0.6.0-alpha.31', w: '25' })).json();
ok('once a day per network', r.counted === false);
await post('/count', { e: 'active', v: '0.6.0-alpha.30', w: '6' }, '5.6.7.8');
await post('/count', { e: 'install', v: '0.6.0-alpha.31' }, '5.6.7.8');
// A box in the same home as a TV counts as its own, by what it is and its Android version.
r = await (await post('/count', { e: 'active', v: '0.6.0-alpha.31', p: 'fire', a: '11' })).json();
ok('a Fire TV box in the same home counts too', r.counted === true);
r = await (await post('/count', { e: 'active', v: '0.6.0-alpha.31', p: 'android', a: '12' })).json();
ok('and an Android TV box', r.counted === true);
r = await (await post('/count', { e: 'active', v: '0.6.0-alpha.31', p: 'fire', a: '11' })).json();
ok('a box once a day per network too', r.counted === false);
r = await post('/count', { e: 'active', v: 'hello' }, '9.9.9.9');
ok('nonsense is refused', r.status === 400);
r = await post('/count', { e: 'delete-everything', v: '0.6.0' }, '9.9.9.9');
ok('so are other kinds', r.status === 400);
const stored = [...kv.keys()];
ok('no address is stored, only a hash that expires', stored.every((k) => !/1\.2\.3\.4|5\.6\.7\.8/.test(k) && !/1\.2\.3\.4|5\.6\.7\.8/.test(kv.get(k))), JSON.stringify(stored));
r = await worker.fetch(req('/stats'), env);
ok('the numbers need the key', r.status === 403);
r = await worker.fetch(req('/stats?k=' + 'x'.repeat(32)), env);
ok('a wrong key gets nothing', r.status === 403);
// Yesterday, so it's always inside the 30 days asked for below (a fixed date fell out of them).
const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
r = await post('/stats/github', { date: yesterday, repo: { stars: 12 } }, '1.1.1.1', { 'X-Stats-Key': env.STATS_KEY });
ok('the workflow can store the day\'s GitHub numbers', r.status === 200);
const all = await (await worker.fetch(req('/stats?days=30', { headers: { 'X-Stats-Key': env.STATS_KEY } }), env)).json();
const today = all.days.find((d) => d.counts);
// The country Cloudflare saw (request.cf), never a header anyone can send.
const fromCc = (cc, ip) => { const r = req('/count', { method: 'POST', body: JSON.stringify({ e: 'active', v: '0.6.0-alpha.31', w: '6' }), headers: { 'cf-connecting-ip': ip, 'cf-ipcountry': 'FR' } }); if (cc) Object.defineProperty(r, 'cf', { value: { country: cc } }); return worker.fetch(r, env); };
await fromCc('DE', '7.7.7.1'); await fromCc('de', '7.7.7.2'); await fromCc('T1', '7.7.7.3'); await fromCc(null, '7.7.7.4');
const again = await (await worker.fetch(req('/stats?days=30', { headers: { 'X-Stats-Key': env.STATS_KEY } }), env)).json();
const cc = again.days.find((d) => d.counts).counts.cc;
ok('countries per kind: from Cloudflare, Tor and none as unknown, a header ignored', cc.active.DE === 2 && cc.active['?'] >= 2 && !cc.active.FR && cc.install['?'] === 1, JSON.stringify(cc));
ok('boxes are counted by what they are, apart from webOS', today && today.counts.android['fire:11'] === 1 && today.counts.android['android:12'] === 1 && today.counts.plat.active.fire === 1 && today.counts.plat.active.android === 1 && today.counts.plat.active.webos === 2 && !today.counts.webos['?'], JSON.stringify(today && today.counts));
ok('the dashboard gets them', today && today.counts.active['0.6.0-alpha.31'] >= 1 && today.counts.active['0.6.0-alpha.30'] === 1 && today.counts.webos['25'] === 1 && today.counts.webos['6'] === 1 && today.counts.install['0.6.0-alpha.31'] === 1, JSON.stringify(all));
ok('with GitHub\'s', all.days.some((d) => d.github && d.github.repo.stars === 12));
// Counts at the same moment are all kept (each is its own key; the old read-add-write lost some).
const before = again.days.find((d) => d.counts).counts.plat.active.webos;
await Promise.all([1, 2, 3, 4, 5, 6].map((i) => post('/count', { e: 'active', v: '0.6.0-alpha.32', w: '25' }, '8.8.8.' + i)));
const after = (await (await worker.fetch(req('/stats?days=30', { headers: { 'X-Stats-Key': env.STATS_KEY } }), env)).json()).days.find((d) => d.counts).counts;
ok('six at once: six counted', after.plat.active.webos === before + 6 && after.active['0.6.0-alpha.32'] === 6, JSON.stringify(after.plat));
// A day from before (totals only) and a day that had both: added together, and a closed day isn't added up again.
const dBefore = new Date(Date.now() - 3 * 864e5), d3 = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(dBefore);
kv.set('n:' + d3, JSON.stringify({ active: { '0.6.0-alpha.20': 4 }, plat: { active: { webos: 4 } } }));
kv.set('s:' + d3 + ':active:abc', '1'); meta.set('s:' + d3 + ':active:abc', { e: 'active', v: '0.6.0-alpha.20', w: '6', p: 'webos', a: '?', c: 'US' });
const old = (await (await worker.fetch(req('/stats?days=30', { headers: { 'X-Stats-Key': env.STATS_KEY } }), env)).json()).days.find((d) => d.date === d3);
ok('a day counted both ways adds up', old && old.counts.active['0.6.0-alpha.20'] === 5 && old.counts.plat.active.webos === 5, JSON.stringify(old));
ok('and is kept closed after', JSON.parse(kv.get('n:' + d3)).f === 1);
kv.delete('s:' + d3 + ':active:abc');
const old2 = (await (await worker.fetch(req('/stats?days=30', { headers: { 'X-Stats-Key': env.STATS_KEY } }), env)).json()).days.find((d) => d.date === d3);
ok('a closed day keeps its totals when its keys expire', old2 && old2.counts.active['0.6.0-alpha.20'] === 5 && !('f' in old2.counts), JSON.stringify(old2));
console.log(fails ? fails + ' FAILED' : 'all relay stats checks passed');
process.exit(fails ? 1 : 0);
