// Stalker portals through the helper (service/stalker.js, discussion #60): the box's login, the channel
// list in groups, a fresh link when a channel starts (sent on through the relay with the box's
// User-Agent), the short guide in Xtream's shape, and a MAC the portal doesn't know.
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
process.env.TIVIBRO_KV_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-stalker-'));
const proxy = require(path.join(__dirname, '../../service/proxy.js'));
const Mock = require(path.join(__dirname, '../mock/stalker_mock.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fail++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const req = (method, u, body, headers) => new Promise((res, rej) => {
  const q = http.request(u, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}) }, (r) => { let b = ''; r.on('data', (d) => b += d); r.on('end', () => res({ status: r.statusCode, body: b, headers: r.headers })); });
  q.on('error', rej); q.end(body ? JSON.stringify(body) : undefined);
});
(async () => {
  const S = require(path.join(__dirname, '../../service/stalker.js'));
  ok('a MAC is read with dashes or colons', S._login({ portal: 'http://p.example/c/', mac: '00-1a-79-00-00-01' }).mac === '00:1A:79:00:00:01');
  ok('no login without a portal address or a MAC', !S._login({ portal: 'p.example', mac: '00:1A:79:00:00:01' }) && !S._login({ portal: 'http://p.example', mac: 'nope' }));
  ok('"/c/" is the box address for /server/load.php', S._apis('http://p.example/stalker_portal/c/')[0] === 'http://p.example/stalker_portal/server/load.php' && S._apis('http://p.example:8080/c/')[0] === 'http://p.example:8080/server/load.php');
  { const L = S._login({ portal: 'http://p.example:8080/c/', mac: '00:1A:79:00:00:01' });
    ok('a logo sent as a file name or a path is found on the portal (discussion #248)', S._logoOf(L, '1234.png') === 'http://p.example:8080/stalker_portal/misc/logos/320/1234.png' && S._logoOf(L, '/stalker_portal/misc/logos/320/9.png') === 'http://p.example:8080/stalker_portal/misc/logos/320/9.png' && S._logoOf(L, 'https://x.example/y.png') === 'https://x.example/y.png' && S._logoOf(L, '') === '' && S._logoOf(L, 'not a logo') === '', S._logoOf(L, '1234.png')); }
  ok('a box command to its address', S._linkOf('ffmpeg http://h.example/ch/1?play_token=x') === 'http://h.example/ch/1?play_token=x' && S._linkOf('auto https://h.example/a.m3u8') === 'https://h.example/a.m3u8');
  const F = S._fillStream;
  ok('a link with the channel left out gets it from the command (issue #88)', F('http://h.example/play/live.php?mac=00:1A&stream=&extension=ts&play_token=t', 'ffrt http://localhost/ch/12345_', '9') === 'http://h.example/play/live.php?mac=00:1A&stream=12345&extension=ts&play_token=t');
  ok('…or from the channel when the command has none', F('http://h.example/play/live.php?stream=', 'ffrt http://localhost/x', '777') === 'http://h.example/play/live.php?stream=777');
  ok('a link with its channel is left alone', F('http://h.example/play/live.php?stream=55&x=1', 'ffrt http://localhost/ch/1', '2') === 'http://h.example/play/live.php?stream=55&x=1' && F('http://h.example/a.ts', '', '2') === 'http://h.example/a.ts');

  const m = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts' });
  await new Promise((f) => m.server.listen(0, '127.0.0.1', f));
  const portal = 'http://127.0.0.1:' + m.server.address().port + '/stalker_portal/c/';
  const r = proxy.create({ ctl: 'secret' }); await new Promise((f) => r.server.listen(0, '127.0.0.1', f));
  const H = 'http://127.0.0.1:' + r.server.address().port;
  const login = b64({ portal, mac: '00:1a:79:00:00:01' });

  let a = await req('POST', H + '/stalker/channels', { stb: login });
  ok('the channel list needs TiviBro\'s secret', a.status === 403, a.status);
  a = await req('POST', H + '/stalker/channels', { stb: login }, { 'X-TiviBro-Ctl': 'secret' });
  const d = JSON.parse(a.body || '{}');
  ok('the portal\'s channels, in its genres', a.status === 200 && d.channels.length === 3 && d.groups.map((g) => g.name).join(',') === 'News,Sports', a.body);
  ok('each channel keeps the box command and the portal\'s id', d.channels[0].url === 'stalker:ffmpeg http://localhost/ch/101' && d.channels[0].sid === '101' && d.channels[0].epg === 'news.portal' && d.channels[0].num === 1);
  ok('the subscription\'s end, from the portal\'s account info (discussion #134)', d.exp === Date.UTC(2026, 10, 30), d.exp);
  const D = require('../../service/stalker.js')._dateOf;
  ok('dates as portals write them', D('2026-12-01 00:00:00') === Date.UTC(2026, 11, 1) && D('30.11.2026') === Date.UTC(2026, 10, 30) && D('1 Dec 2026') === Date.UTC(2026, 11, 1) && !D('0000-00-00 00:00:00') && !D('Unlimited') && !D('+44 123 456') && D('25-12-2026') === Date.UTC(2026, 11, 25) && D('12-25-2026') === Date.UTC(2026, 11, 25) && D('Expiration: 2026 Dec 10') === Date.UTC(2026, 11, 10));
  const FD = require('../../service/stalker.js')._findDate;
  ok('the end found under other names, or in a free text field (discussion #134)', FD({ tariff_expired_date: '2026-12-31' }) === '2026-12-31' && FD({ account_end: '31.12.2026' }) === '31.12.2026' && FD({ fname: 'Hitesh', comment: 'Expires 31-12-2026' }) === 'Expires 31-12-2026' && FD({ created: '2026-01-01', fname: 'x' }) === '' && FD({ phone: '' , end_date: '0000-00-00' }) === '');
  ok('it logged in as a MAG box: handshake, then get_profile', m.seen.actions[0] === 'handshake' && m.seen.profile && /MAG200/.test(m.seen.ua) && /MAG250/.test(m.seen.xua), JSON.stringify(m.seen));

  // A portal that lets in only MAG270s (discussion #248): Automatic finds it; a model chosen is the only one tried.
  for (const atHs of [false, true]) {
    const m7 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', model: 'MAG270', modelAtHandshake: atHs });
    await new Promise((f) => m7.server.listen(0, '127.0.0.1', f));
    const p7 = 'http://127.0.0.1:' + m7.server.address().port + '/c/';
    const auto = await req('POST', H + '/stalker/channels', { stb: b64({ portal: p7, mac: '00:1a:79:00:00:01' }) }, { 'X-TiviBro-Ctl': 'secret' });
    const ad = JSON.parse(auto.body || '{}');
    ok('a MAG270-only portal' + (atHs ? ' (turned away at the handshake)' : '') + ': Automatic tries the models and says MAG270 got in', auto.status === 200 && ad.channels.length === 3 && ad.model === 'MAG270' && m7.seen.stb === 'MAG270' && /MAG270/.test(m7.seen.xua), auto.body.slice(0, 200));
    const fixed = await req('POST', H + '/stalker/channels', { stb: b64({ portal: p7, mac: '00:1a:79:00:00:01', model: 'MAG254' }) }, { 'X-TiviBro-Ctl': 'secret' });
    ok('…and with MAG254 chosen it is refused, saying so', fixed.status !== 200 && /not allowed|refused/.test(fixed.body), fixed.status + ' ' + fixed.body.slice(0, 160));
    m7.server.close();
  }
  // A category's folders (discussion #248): genres for its alias, as categories of their own, read by their genre.
  {
    const mf = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', folders: true });
    await new Promise((f) => mf.server.listen(0, '127.0.0.1', f));
    const lf = b64({ portal: 'http://127.0.0.1:' + mf.server.address().port + '/c/', mac: '00:1a:79:00:00:01' });
    const cats = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + lf + '&action=get_vod_categories', null, { 'X-TiviBro-Ctl': 'secret' })).body || '[]');
    ok('a category\'s folders come after it as "Films / Romance", "Films / Thriller"', cats.map((c) => c.category_id + '=' + c.category_name).join(',') === '10=Films,10~1=Films / Romance,10~2=Films / Thriller,11=More films' && cats[1].parent_id === '10', JSON.stringify(cats));
    const rom = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + lf + '&action=get_vod_streams&category_id=10~2', null, { 'X-TiviBro-Ctl': 'secret' })).body || '[]');
    ok('…and a folder is read by its genre', rom.length === 10, rom.length);
    const films = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + lf + '&action=get_vod_streams&category_id=10', null, { 'X-TiviBro-Ctl': 'secret' })).body || '[]');
    const found = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + lf + '&action=search_vod&q=title%2022', null, { 'X-TiviBro-Ctl': 'secret' })).body || '[]');
    ok('search_vod: the portal\'s own search, every category (discussion #248)', found.length === 1 && found[0].name === 'Portal Title 22' && mf.seen.searches === 1, JSON.stringify(found));
    const shows = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + lf + '&action=search_series&q=title%2020', null, { 'X-TiviBro-Ctl': 'secret' })).body || '[]');
    ok('search_series: a portal without a shows module finds its titles marked as shows', shows.length === 1 && shows[0].series_id === '520', JSON.stringify(shows));
    ok('…and a collection\'s titles say which folders they are in (cat_genres; title 5 is a show)', films.length === 14 && films.filter((x) => x.cat_genres === '1').length === 4 && films.filter((x) => x.cat_genres === '2').length === 10, JSON.stringify(films.map((x) => x.cat_genres)));
    const again = mf.seen.genreAsks;
    await req('GET', H + '/stalker/xc/player_api.php?stb=' + lf + '&action=get_vod_categories', null, { 'X-TiviBro-Ctl': 'secret' });
    ok('…asked once, then kept', mf.seen.genreAsks === again && again === 2, mf.seen.genreAsks);
    mf.server.close();
    // Shows categories have folders too (a shows module of its own).
    const ms = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', folders: true, series: true });
    await new Promise((f) => ms.server.listen(0, '127.0.0.1', f));
    const ls = b64({ portal: 'http://127.0.0.1:' + ms.server.address().port + '/c/', mac: '00:1a:79:00:00:01' });
    const scats = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + ls + '&action=get_series_categories', null, { 'X-TiviBro-Ctl': 'secret' })).body || '[]');
    ok('a shows category\'s folders come after it as well', scats.map((c) => c.category_id + '=' + c.category_name).join(',') === '70=HINDI | TV SERIALS,70~3=HINDI | TV SERIALS / Drama,71=URDU | TV SERIALS', JSON.stringify(scats));
    ms.server.close();
  }
  // Device ids the provider gave (discussion #248) go to the portal as they are; none: made from the MAC.
  {
    const mi = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts' });
    await new Promise((f) => mi.server.listen(0, '127.0.0.1', f));
    const pi = 'http://127.0.0.1:' + mi.server.address().port + '/c/';
    await req('POST', H + '/stalker/channels', { stb: b64({ portal: pi, mac: '00:1a:79:00:00:01', sn: 'SN123', id1: 'AAA111', id2: 'BBB222' }) }, { 'X-TiviBro-Ctl': 'secret' });
    ok('a serial and device ids given are sent to the portal', mi.seen.ids && mi.seen.ids.join(',') === 'SN123,AAA111,BBB222', JSON.stringify(mi.seen.ids));
    const L = S._login({ portal: pi, mac: '00:1a:79:00:00:02' });
    ok('…and without them they are made from the MAC', /^[0-9A-F]{64}$/.test(L.id1) && L.id2 === L.id1 && L.sn.length === 13);
    mi.server.close();
  }
  ok('a model that isn\'t a MAG box is Automatic', S._login({ portal: 'http://p.example/c/', mac: '00:1A:79:00:00:01', model: 'X1' }).model === '' && S._login({ portal: 'http://p.example/c/', mac: '00:1A:79:00:00:01', model: 'MAG270' }).model === 'MAG270');

  a = await req('GET', H + '/stalker/play/101.ts?stb=' + login + '&cmd=' + encodeURIComponent('ffmpeg http://localhost/ch/101'));
  const loc = a.headers.location || '';
  ok('a channel starting: the portal makes a link, the player goes there through the relay with the box\'s User-Agent', a.status === 302 && m.seen.links === 1 && m.seen.lastCmd === 'ffmpeg http://localhost/ch/101' && /^http:\/\/127\.0\.0\.1:\d+\/ua\/[A-Za-z0-9_-]+\/x\/http\/127\.0\.0\.1:1\/live\/stream\.ts$/.test(loc), a.status + ' ' + loc);
  ok('the User-Agent in that link is the box\'s', Buffer.from(loc.split('/ua/')[1].split('/')[0].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString().indexOf('MAG200') >= 0);

  a = await req('GET', H + '/stalker/epg?stb=' + login + '&ch=101&limit=2');
  const e = JSON.parse(a.body || '{}');
  ok('the portal\'s guide in Xtream\'s get_short_epg shape (titles in base64)', a.status === 200 && e.epg_listings.length === 2 && Buffer.from(e.epg_listings[0].title, 'base64').toString() === 'Show 1 on 101' && +e.epg_listings[0].stop_timestamp > +e.epg_listings[0].start_timestamp, a.body);

  const bad = b64({ portal, mac: '00:1A:79:99:99:99' });
  a = await req('POST', H + '/stalker/channels', { stb: bad }, { 'X-TiviBro-Ctl': 'secret' });
  ok('a MAC the portal doesn\'t know: said so, as a login problem', a.status === 401 && JSON.parse(a.body).auth === true, a.status + ' ' + a.body);
  a = await req('GET', H + '/stalker/play/1.ts?stb=nonsense&cmd=x');
  ok('a link without a login is refused', a.status === 400);
  // Catch-up: the channel's archive days, and a programme's link from the portal's archive.
  ok('a channel with a week of archive has catch-up for 7 days', d.channels[0].arch === 7 && d.channels[1].arch === 0, JSON.stringify(d.channels.map((c) => c.arch)));
  const hourAgo = Math.floor(Date.now() / 1000 / 3600) * 3600 - 3600;
  a = await req('GET', H + '/stalker/archive/101.ts?stb=' + login + '&start=' + hourAgo + '&end=' + (hourAgo + 3600));
  ok('a programme of the archive: the portal links it, the player goes there through the relay', a.status === 302 && m.seen.archive === 'auto /media/9' + hourAgo + '.mpg' && /\/x\/http\/127\.0\.0\.1:1\/archive\//.test(a.headers.location || ''), a.status + ' ' + m.seen.archive + ' ' + a.headers.location);
  a = await req('GET', H + '/stalker/archive/101.ts?stb=' + login + '&start=' + (Math.floor(Date.now() / 1000) - 30 * 86400));
  ok('a time the archive no longer has: said so', a.status === 404, a.status);

  // Movies and shows, as an Xtream panel's.
  const X = (q) => req('GET', H + '/stalker/xc/player_api.php?stb=' + login + '&action=' + q).then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
  let x = await X('get_vod_categories');
  ok('movie categories', x.status === 200 && x.j.map((c) => c.category_id + ':' + c.category_name).join() === '10:Films,11:More films', JSON.stringify(x.j));
  const pagesBefore = m.seen.vodPages || 0;
  x = await X('get_vod_streams');
  ok('every movie, from every page (shows left out)', x.status === 200 && x.j.length === 28 && x.j[0].stream_id && x.j[0].container_extension === 'mp4' && x.j[0].stream_icon === 'http://img.example/1.jpg' && (m.seen.vodPages - pagesBefore) === 3, x.j.length + ' ' + (m.seen.vodPages - pagesBefore));
  x = await X('get_vod_streams&category_id=11');
  ok('one category\'s movies', x.j.length === 14 && x.j.every((t) => t.category_id === '11'), x.j.length);
  x = await X('get_series');
  ok('the shows', x.j.map((t) => t.series_id).join() === '505,520', JSON.stringify(x.j.map((t) => t.series_id)));
  x = await X('get_vod_info&vod_id=503');
  ok('a movie\'s details', x.status === 200 && x.j.info.plot === 'About title 3' && x.j.movie_data.stream_id === '503', JSON.stringify(x.j).slice(0, 200));
  // Issue #193: a movie not in a list read since the helper started answered twice ("write after end" restarted the helper).
  x = await X('get_vod_info&vod_id=777');
  const after = await X('get_vod_categories');
  ok('a movie not read yet: one answer, and the helper carries on', x.status === 200 && x.j.movie_data.stream_id === '777' && after.status === 200, x.status + ' ' + after.status);
  x = await X('get_series_info&series_id=505');
  const eps = x.j && x.j.episodes;
  ok('a show\'s seasons and episodes', x.status === 200 && x.j.seasons.length === 2 && eps['1'].length === 3 && eps['2'].length === 2 && eps['2'][1].episode_num === 2, JSON.stringify(x.j).slice(0, 300));
  a = await req('GET', H + '/stalker/vod/503.mp4?stb=' + login);
  ok('a movie plays from its own command', a.status === 302 && m.seen.vodLinks.slice(-1)[0] === 'eyJ0eXBlIjoibW92aWUiLCJpZCI6NTAzfQ==|' && /\/x\/http\/127\.0\.0\.1:1\/vod\//.test(a.headers.location || ''), a.status + ' ' + m.seen.vodLinks);
  a = await req('GET', H + '/stalker/vod/' + eps['2'][1].id + '.mp4?stb=' + login);
  ok('an episode is its season\'s command with its number', a.status === 302 && m.seen.vodLinks.slice(-1)[0] === 'eyJzZWFzb24iOjJ9|2', m.seen.vodLinks.slice(-1)[0]);

  // Issue #118: a portal built on an Xtream panel, whose movies play only from their own commands, after the helper started again.
  S._keepMs = 5;
  const m5 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', xtreamVod: true, files: true });
  await new Promise((f) => m5.server.listen(0, '127.0.0.1', f));
  const login5 = b64({ portal: 'http://127.0.0.1:' + m5.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  x = await req('GET', H + '/stalker/xc/player_api.php?stb=' + login5 + '&action=get_vod_streams').then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
  ok('xtream-style portal: its movies', x.status === 200 && x.j.length === 28, x.status);
  a = await req('GET', H + '/stalker/vod/510.mp4?stb=' + login5);
  ok('a movie plays from its base64 command', a.status === 302 && /\/movie\/u\/p\/510\.mp4/.test(a.headers.location || ''), a.status);
  await new Promise((f) => setTimeout(f, 100));
  const kept = fs.readdirSync(process.env.TIVIBRO_KV_DIR + '/kv').filter((n) => /^stalker-vodcmd-/.test(n));
  ok('the movies\' commands are kept on the TV', kept.length === 1, fs.readdirSync(process.env.TIVIBRO_KV_DIR + '/kv').join());
  S._reset();
  a = await req('GET', H + '/stalker/vod/512.mp4?stb=' + login5);
  ok('after the helper started again: still its own command (read back), not "/media/file_512.mpg"', a.status === 302 && /\/512\.mp4/.test(a.headers.location || '') && !/media\/file/.test(m5.seen.vodLinks.slice(-1)[0]), a.status + ' ' + m5.seen.vodLinks.slice(-2));
  kept.forEach((n) => fs.unlinkSync(process.env.TIVIBRO_KV_DIR + '/kv/' + n)); S._reset();
  a = await req('GET', H + '/stalker/vod/514.mp4?stb=' + login5);
  ok('with nothing kept: the movie by its id, then the Xtream panel\'s, never "/media/file_<id>.mpg" (another movie on some portals, issue #118)', a.status === 302 && /\/514\.mp4/.test(a.headers.location || '') && /^\/media\/514\.mpg/.test(m5.seen.vodLinks.slice(-2)[0]) && !m5.seen.vodLinks.some((v) => /file_514/.test(v)), a.status + ' ' + m5.seen.vodLinks.slice(-2));
  a = await req('GET', H + '/stalker/vod/525.mp4?stb=' + login5);
  ok('a movie the portal has no link for: 404 with its reason (the player stops at once)', a.status === 404 && /nothing_to_play/.test(a.body), a.status + ' ' + a.body);
  a = await req('GET', H + '/stalker/vod/531.mp4?stb=' + login5);
  ok('issue #118: a movie with no link from its own command plays from its file\'s (get_ordered_list movie_id)', a.status === 302 && /\/movie\/u\/p\/531\.mp4/.test(a.headers.location || '') && m5.seen.vodLinks.slice(-1)[0].indexOf('/media/file_9531.mpg') === 0, a.status + ' ' + m5.seen.vodLinks.slice(-3));
  ok('the answer\'s shape, for the log, without addresses', S._shapeOf({ id: 1, cmd: 'ffmpeg http://h.example/x.mp4?token=1', error: '' }) === '{id,cmd,error} cmd=ffmpeg <link>' && S._vodLinkOf({ cmd: 'ffmpeg http://localhost/ch/1' }) === '', S._shapeOf({ id: 1, cmd: 'ffmpeg http://h.example/x.mp4?token=1', error: '' }));
  m5.server.close();

  // Issue #118: one reading of a big list at a time, and how far it has come.
  const m6 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts' });
  await new Promise((f) => m6.server.listen(0, '127.0.0.1', f));
  const login6 = b64({ portal: 'http://127.0.0.1:' + m6.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const both = await Promise.all([1, 2].map(() => req('GET', H + '/stalker/xc/player_api.php?stb=' + login6 + '&action=get_vod_streams')));
  ok('two askers at once: one reading of the portal\'s pages, both answered', both.every((r) => r.status === 200 && JSON.parse(r.body).length === 28) && m6.seen.vodPages === 3, m6.seen.vodPages);
  const pr = JSON.parse((await req('GET', H + '/stalker/progress?stb=' + login6)).body);
  ok('progress: the whole list read, of how many', pr.movie && pr.movie.done && pr.movie.got === 30 && pr.movie.total === 30 && pr.series === null, JSON.stringify(pr));
  // A big portal (issue #118): how many titles it has from its first page, and only the newest few read.
  const cnt = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + login6 + '&action=count&kind=movie')).body);
  ok('count: the portal\'s total from one page', cnt.total === 30, JSON.stringify(cnt));
  const m7 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', titles: 300 });
  await new Promise((f) => m7.server.listen(0, '127.0.0.1', f));
  const login7 = b64({ portal: 'http://127.0.0.1:' + m7.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const newest = await req('GET', H + '/stalker/xc/player_api.php?stb=' + login7 + '&action=get_vod_streams&max=40');
  ok('max=40: about 40 of 300, three pages read, not 22', JSON.parse(newest.body).length >= 38 && JSON.parse(newest.body).length <= 42 && m7.seen.vodPages === 3, JSON.parse(newest.body).length + ' ' + m7.seen.vodPages);
  // The next ones after the newest (discussion #248: a category of 999+ in each folder, app/js/vod.js moreCat): from=n skips them.
  // (Titles 501 to 800, newest first as the portal sends them; from counts the portal's titles, shows among them.)
  await req('GET', H + '/stalker/xc/player_api.php?stb=' + login7 + '&action=get_vod_streams');
  const more = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + login7 + '&action=get_vod_streams&max=40&from=290')).body);
  ok('from=290: the last 10, from where it said', more.length === 10 && String(more[0].stream_id) === '791' && String(more[9].stream_id) === '800', more.length + ' ' + (more[0] && more[0].stream_id));
  m7.seen.vodPages = 0;
  require('../../service/stalker.js')._reset();
  const more2 = JSON.parse((await req('GET', H + '/stalker/xc/player_api.php?stb=' + login7 + '&action=get_vod_streams&max=40&from=100')).body);
  ok('…and read from the portal, the pages before it aren\'t asked for', more2.length >= 40 && String(more2[0].stream_id) === '601' && m7.seen.vodPages <= 5, more2.length + ' pages ' + m7.seen.vodPages);
  m7.server.close();
  m6.server.close();

  // Issue #113: a portal with a shows module of its own, posters on the portal, and HTTP 429 when asked too fast.
  S._wait = () => 5;
  const m4 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, limit: 2 });
  await new Promise((f) => m4.server.listen(0, '127.0.0.1', f));
  const base4 = 'http://127.0.0.1:' + m4.server.address().port;
  const login4 = b64({ portal: base4 + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const X4 = (q) => req('GET', H + '/stalker/xc/player_api.php?stb=' + login4 + '&action=' + q).then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
  x = await X4('get_series_categories');
  ok('a shows module: its own categories', x.status === 200 && x.j.map((c) => c.category_name).join() === 'HINDI | TV SERIALS,URDU | TV SERIALS', JSON.stringify(x.j));
  ok('HTTP 429: waited and asked again', m4.seen.limited === 2, m4.seen.limited);

  // Issue #173: the shows' categories failing once (a busy portal) never puts the movie categories under Shows.
  const m9 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, seriesFailOnce: true });
  await new Promise((f) => m9.server.listen(0, '127.0.0.1', f));
  const login9 = b64({ portal: 'http://127.0.0.1:' + m9.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const X9 = (q) => req('GET', H + '/stalker/xc/player_api.php?stb=' + login9 + '&action=' + q).then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
  const f9 = await X9('get_series_categories');
  ok('a failed ask for the shows\' categories is an error, not the movie categories', f9.status !== 200 || !JSON.stringify(f9.j).includes('Films'), JSON.stringify(f9));
  const g9 = await X9('get_series_categories');
  ok('asked again: the shows\' own categories', g9.status === 200 && g9.j.map((c) => c.category_name).join() === 'HINDI | TV SERIALS,URDU | TV SERIALS', JSON.stringify(g9.j));
  m9.server.close();
  x = await X4('get_series&category_id=70');
  ok('every show in a category from the shows module, not the few the movie module marks', x.status === 200 && x.j.length === 30 && x.j[0].series_id === '901', x.j && x.j.length);
  ok('a poster that is a path on the portal gets the portal\'s address', x.j[0].cover === base4 + '/stalker_portal/screenshots/1.jpg', x.j[0].cover);
  x = await X4('get_series');
  ok('all shows', x.j.length === 40, x.j.length);
  x = await X4('get_series_info&series_id=931');
  ok('a show from the shows module opens (no 404)', x.status === 200 && x.j.seasons.length === 1 && x.j.episodes['1'].length === 2, x.status + ' ' + JSON.stringify(x.j).slice(0, 200));
  S._reset();
  const pages4 = m4.seen.seriesPages || 0;
  x = await X4('get_series_info&series_id=935');
  ok('issue #118: after the helper started again, a show opens without reading every show first', x.status === 200 && x.j.seasons.length === 1 && (m4.seen.seriesPages || 0) === pages4, x.status + ' pages ' + ((m4.seen.seriesPages || 0) - pages4));
  x = await X4('get_vod_streams');
  ok('movies still come from the movie module', x.j.length === 28, x.j.length);
  m4.server.close();

  // Issue #118: a stock portal answers nothing_to_play when forced_storage names no storage, and a list when ads are on.
  {
    const m9 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', vodAds: true });
    await new Promise((f) => m9.server.listen(0, '127.0.0.1', f));
    const login9 = b64({ portal: 'http://127.0.0.1:' + m9.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
    const r9 = await req('GET', H + '/stalker/vod/503.mp4?stb=' + login9);
    ok('issue #118: a movie link asks with forced_storage empty and no ad (a link, not nothing_to_play or the ad)', r9.status === 302 && /\/vod\//.test(r9.headers.location || '') && !/ads\.example/.test(r9.headers.location || ''), r9.status + ' ' + (r9.headers.location || r9.body));
    ok('issue #118: an answer that lists an ad first gives the movie', /h\.example\/m\.mp4/.test(S._vodLinkOf([{ media_type: 'vclub_ad', cmd: 'http://ads.example/x.mp4' }, { id: 1, cmd: 'ffmpeg http://h.example/m.mp4' }])));
    m9.server.close();
  }

  // Issue #118: as the portal's own player and IPTVnator, a title that needs no temporary link plays from its list address.
  {
    const ms = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', staticVod: true });
    await new Promise((f) => ms.server.listen(0, '127.0.0.1', f));
    const logins = b64({ portal: 'http://127.0.0.1:' + ms.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
    await req('GET', H + '/stalker/xc/player_api.php?stb=' + logins + '&action=get_vod_streams');
    const n0 = (ms.seen.vodLinks || []).length;
    let r = await req('GET', H + '/stalker/vod/501.mp4?stb=' + logins);
    ok('issue #118: a title without temporary links plays from its own address, no create_link', r.status === 302 && /cdn\.example\/movie\/501\.mp4/.test(r.headers.location || '') && (ms.seen.vodLinks || []).length === n0, r.status + ' ' + (r.headers.location || ''));
    r = await req('GET', H + '/stalker/vod/501.mp4?stb=' + logins);
    ok('issue #118: asked again soon after (it didn\'t play): the portal makes the link', (ms.seen.vodLinks || []).length === n0 + 1, (ms.seen.vodLinks || []).length - n0);
    r = await req('GET', H + '/stalker/vod/502.mp4?stb=' + logins);
    ok('issue #118: a title that needs a temporary link still asks the portal', (ms.seen.vodLinks || []).length === n0 + 2, (ms.seen.vodLinks || []).length - n0);
    ms.server.close();
  }
  // Issue #118: an episode its season's command gives no link for plays from its own file, found by its coordinates.
  {
    const me = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, epCoords: true });
    await new Promise((f) => me.server.listen(0, '127.0.0.1', f));
    const logine = b64({ portal: 'http://127.0.0.1:' + me.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
    const XE = (q) => req('GET', H + '/stalker/xc/player_api.php?stb=' + logine + '&action=' + q).then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
    const info = await XE('get_series_info&series_id=903');
    const ep = info.j && info.j.episodes && info.j.episodes['1'] && info.j.episodes['1'][1];
    const r = ep ? await req('GET', H + '/stalker/vod/' + ep.id + '.mp4?stb=' + logine) : { status: 0 };
    ok('issue #118: an episode plays by show, season and episode when its season\'s command has no link', r.status === 302 && /\/ep\/2\.mp4/.test(r.headers.location || '') && (me.seen.vodLinks || []).slice(-1)[0] === '/media/file_772.mpg|', r.status + ' ' + (me.seen.vodLinks || []).join(' '));
    me.server.close();
  }

  // Issue #118: seasons with no command (their episodes asked for), and a show listing its episodes straight away.
  {
    const mb = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, seasonsBare: true });
    await new Promise((f) => mb.server.listen(0, '127.0.0.1', f));
    const loginb = b64({ portal: 'http://127.0.0.1:' + mb.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
    const XB = (q) => req('GET', H + '/stalker/xc/player_api.php?stb=' + loginb + '&action=' + q).then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
    const info = await XB('get_series_info&series_id=910');
    const e1 = info.j && info.j.episodes && info.j.episodes['1'] || [];
    ok('issue #118: seasons with no command: their episodes are asked for', info.status === 200 && info.j.seasons.length === 2 && e1.length === 2 && (info.j.episodes['2'] || []).length === 2 && e1[0].title === 'Pilot' && mb.seen.seasonAsks === 2, info.status + ' ' + JSON.stringify(info.j).slice(0, 300));
    const r = e1[0] ? await req('GET', H + '/stalker/vod/' + e1[0].id + '.mp4?stb=' + loginb) : { status: 0 };
    ok('issue #118: such an episode plays from its own command', r.status === 302 && /ep%2F41-1\.mp4/.test(r.headers.location || ''), r.status + ' ' + (r.headers.location || r.body));
    mb.server.close();
    const mm = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, seasonsMany: true });
    await new Promise((f) => mm.server.listen(0, '127.0.0.1', f));
    const loginm = b64({ portal: 'http://127.0.0.1:' + mm.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
    const many = await req('GET', H + '/stalker/xc/player_api.php?stb=' + loginm + '&action=get_series_info&series_id=930').then((x) => JSON.parse(x.body || 'null'));
    ok('issue #118: a show with more seasons than a page holds: every season (1 to 3 were missing)', many && many.seasons.length === 17 && many.episodes['1'] && many.episodes['3'], many && many.seasons.map((z) => z.season_number).join());
    mm.server.close();
    const md = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, epsDirect: true });
    await new Promise((f) => md.server.listen(0, '127.0.0.1', f));
    const logind = b64({ portal: 'http://127.0.0.1:' + md.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
    const d = await req('GET', H + '/stalker/xc/player_api.php?stb=' + logind + '&action=get_series_info&series_id=920').then((x) => JSON.parse(x.body || 'null'));
    ok('issue #118: a show with nothing under the shows module and its episodes in the movie module: one season of them', d && d.seasons.length === 1 && (d.episodes['1'] || []).length === 3, JSON.stringify(d).slice(0, 300));
    md.server.close();
  }

  // Issue #118: a portal whose categories need genre=*, and whose movie links are HLS playlists.
  const m8 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', series: true, genreStrict: true, vodHls: true });
  await new Promise((f) => m8.server.listen(0, '127.0.0.1', f));
  const login8 = b64({ portal: 'http://127.0.0.1:' + m8.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const X8 = (q) => req('GET', H + '/stalker/xc/player_api.php?stb=' + login8 + '&action=' + q).then((r) => ({ status: r.status, j: JSON.parse(r.body || 'null') }));
  await X8('get_series_categories');
  x = await X8('get_series&category_id=70&max=2000');
  ok('a category\'s shows with genre=* (not 0 because genre was the category)', x.status === 200 && x.j.length === 30 && m8.seen.seriesGenres.every((g) => g === '*'), x.j && x.j.length + ' ' + m8.seen.seriesGenres);
  a = await req('GET', H + '/stalker/vod/510.mp4?stb=' + login8);
  ok('a movie whose link is HLS, asked for as .mp4: 415, "ask for the .m3u8"', a.status === 415 && a.headers['x-tivibro-format'] === 'm3u8', a.status);
  a = await req('GET', H + '/stalker/vod/510.m3u8?stb=' + login8);
  ok('...and as .m3u8: on to the playlist', a.status === 302 && /playlist\.m3u8/.test(a.headers.location || ''), a.status + ' ' + a.headers.location);
  m8.server.close();

  // The guide asking for many channels at once on a portal it hasn't signed in to yet: one sign-in for all of
  // them, on a portal that keeps only the newest token.
  const m2 = Mock.create({ stream: 'http://127.0.0.1:1/live/stream.ts', oneToken: true });
  await new Promise((f) => m2.server.listen(0, '127.0.0.1', f));
  const login2 = b64({ portal: 'http://127.0.0.1:' + m2.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const many = await Promise.all([101, 102, 103, 101, 102, 103, 101, 102].map((c) => req('GET', H + '/stalker/epg?stb=' + login2 + '&ch=' + c + '&limit=2')));
  ok('many guide requests at once share one sign-in', many.every((x) => x.status === 200) && m2.seen.handshakes === 1 && !m2.seen.refused, JSON.stringify({ st: many.map((x) => x.status), hs: m2.seen.handshakes, refused: m2.seen.refused }));
  m2.server.close();

  // Issue #88: a portal whose links are HLS playlists for channels whose command doesn't say so.
  ok('an HLS link is told apart from one with ".m3u8" only in its query', S._isHlsLink('http://h.example/abc/mono.m3u8?token=x') && !S._isHlsLink('http://h.example/live.php?u=a.m3u8') && !S._isHlsLink('http://h.example/1.ts'));
  const m3 = Mock.create({ stream: 'http://127.0.0.1:1/5defb/mono.m3u8?token=abc' });
  await new Promise((f) => m3.server.listen(0, '127.0.0.1', f));
  const login3 = b64({ portal: 'http://127.0.0.1:' + m3.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const cmd3 = encodeURIComponent('ffrt http://localhost/ch/3426');
  a = await req('GET', H + '/stalker/play/3275.ts?stb=' + login3 + '&cmd=' + cmd3);
  ok('an HLS link for a channel asked for as MPEG-TS: 415, so the player asks for the .m3u8', a.status === 415 && a.headers['x-tivibro-format'] === 'm3u8', a.status);
  m3.server.close();

  /* Issue #228: a portal's live HLS link whose token lasts a minute.  The helper answers the playlist itself at the
     channel's address, keeps the link while the player asks, and swaps it for a fresh one when the edge refuses it. */
  let good = 't1', issued = 0;
  const edge = http.createServer((q, s) => {
    const tok = (/token=([^&]+)/.exec(q.url) || [])[1];
    if (/mono\.m3u8/.test(q.url)) {
      if (tok !== good) { s.writeHead(403); return s.end(); }
      s.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      return s.end('#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:7\n#EXTINF:6,\n2026/12/01/a-1.ts?token=' + tok + '\n');
    }
    s.writeHead(404); s.end();
  });
  await new Promise((f) => edge.listen(0, '127.0.0.1', f));
  const EP = edge.address().port;
  const m10 = Mock.create({ stream: () => 'http://127.0.0.1:' + EP + '/5defb/mono.m3u8?token=t' + (++issued) });
  await new Promise((f) => m10.server.listen(0, '127.0.0.1', f));
  const login10 = b64({ portal: 'http://127.0.0.1:' + m10.server.address().port + '/stalker_portal/c/', mac: '00:1a:79:00:00:01' });
  const P10 = H + '/stalker/play/3460.m3u8?stb=' + login10 + '&cmd=' + encodeURIComponent('ffrt http://localhost/ch/4293');
  a = await req('GET', P10);
  const seg = (a.body.split('\n').filter((l) => /\.ts/.test(l))[0]) || '';
  ok('a live HLS link: the playlist comes from the channel\'s own address, no redirect', a.status === 200 && /mpegurl/.test(a.headers['content-type'] || '') && m10.seen.links === 1, a.status + ' ' + a.body);
  ok('…its segments whole, through the relay (not under /stalker/play/)', /^http:\/\/127\.0\.0\.1:\d+\/ua\/[A-Za-z0-9_-]+\/x\/http\/127\.0\.0\.1:\d+\/5defb\/2026\/12\/01\/a-1\.ts\?token=t1$/.test(seg), seg);
  a = await req('GET', P10);
  ok('the player reading it again: the same link, no new ask of the portal', a.status === 200 && m10.seen.links === 1, a.status + ' ' + m10.seen.links);
  good = 't2';
  a = await req('GET', P10);
  ok('the token ran out (403): a fresh link from the portal, and the playlist with it', a.status === 200 && m10.seen.links === 2 && /token=t2/.test(a.body), a.status + ' ' + m10.seen.links + ' ' + a.body);
  good = 'none';
  a = await req('GET', P10);
  ok('a fresh link refused too: the refusal goes to the player, once', a.status === 403 && m10.seen.links === 3, a.status + ' ' + m10.seen.links);
  ok('links made whole against where the list came from', S._wholeLinks('#EXT-X-KEY:METHOD=AES-128,URI="k.bin"\nseg.ts\nhttp://h.example/x.ts', 'http://127.0.0.1:1/x/http/h.example/a/b.m3u8') === '#EXT-X-KEY:METHOD=AES-128,URI="http://127.0.0.1:1/x/http/h.example/a/k.bin"\nhttp://127.0.0.1:1/x/http/h.example/a/seg.ts\nhttp://h.example/x.ts');
  m10.server.close(); edge.close();

  r.server.close(); m.server.close();
  console.log(fail ? fail + ' failures' : 'all Stalker portal tests passed');
  process.exit(fail ? 1 : 0);
})();
