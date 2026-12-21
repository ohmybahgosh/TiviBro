// Jellyfin through the helper (service/jellyfin.js), against the stand-in server (tests/mock/mock_jellyfin.js):
// signing in, the users, and Plex's calls answered in Plex's shape, so the Plex screens draw a Jellyfin server.
'use strict';
const http = require('http');
const J = require('../../service/jellyfin.js');
const M = require('../mock/mock_jellyfin.js');
let fail = 0;
const ok = (name, c, x) => { if (!c) { fail++; console.log('FAIL ' + name + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 400) : '')); } else console.log('PASS ' + name); };

// Addresses: any server the user names, never the TV itself.
ok('a server on the network or the internet may be called', J._test.allowedBase('http://192.168.1.20:8096') && J._test.allowedBase('https://jellyfin.example.org'));
ok('not the TV itself, nor a link with a login in it', !J._test.allowedBase('http://127.0.0.1:47811') && !J._test.allowedBase('http://localhost:8096') && !J._test.allowedBase('http://u:p@host/') && !J._test.allowedBase('file:///etc'));

J._test.loopback(true);
M.start(async (srv) => {
  const base = 'http://127.0.0.1:' + srv.port, cid = 'tivibro-test-0001';
  const h = (q) => new Promise((r) => J.handle(Object.assign({ cid, base }, q), r));
  try {
    const info = await h({ op: 'info' });
    ok('the server says who it is', info.id === M.SERVER_ID && info.name === 'Test Jellyfin' && info.version === '12.4.0', info);
    ok('its users, for Who\'s watching', (await h({ op: 'users' })).users.map((u) => u.name + (u.pin ? '*' : '')).join() === 'Sam*,Kids');
    ok('a wrong password: says so', (await h({ op: 'login', user: 'Sam', pw: 'nope' })).error === 'password');
    const L = await h({ op: 'login', user: 'Sam', pw: 'secret1' });
    ok('signed in with a password: a token and who', L.token === M.TOKEN && L.user.name === 'Sam', L);
    const qc = await h({ op: 'qc' });
    ok('Quick Connect: a code to approve', qc.code === '123456' && !!qc.secret, qc);
    ok('...waits until it is approved', (await h({ op: 'qcpoll', secret: qc.secret })).pending === true);
    srv.state.approved = true;
    ok('...then signs in', (await h({ op: 'qcpoll', secret: qc.secret })).token === M.TOKEN);

    const g = (path, tok) => h({ op: 'get', token: tok || L.token, uid: L.user.id, path }).then((r) => r.data || r);
    const secs = (await g('/library/sections')).MediaContainer.Directory;
    ok('libraries: movies and shows (not music), as Plex sections', secs.map((d) => d.title + ':' + d.type).join() === 'Movies:movie,Shows:show', secs);
    const all = (await g('/library/sections/' + M.LIB_M + '/all?type=1&sort=titleSort&X-Plex-Container-Start=0&X-Plex-Container-Size=3&includeImages=1')).MediaContainer;
    ok('a library page: three by title, of five', all.totalSize === 5 && all.Metadata.map((m) => m.title).join() === 'Glass Harbor,Northbound,Paper Kingdoms', all.Metadata.map((m) => m.title));
    const mv = all.Metadata[1];
    ok('a movie in Plex\'s shape: key, type, year, length in ms, poster, library', mv.type === 'movie' && mv.ratingKey === M.id('m', 0) && mv.year === 2010 && mv.duration === 6000000 && mv.thumb === '/Items/' + mv.ratingKey + '/Images/Primary' && mv.librarySectionID === M.LIB_M, mv);
    ok('...its title logo, genres, cast and ids', mv.Image[0].type === 'clearLogo' && mv.Genre.map((x) => x.tag).join() === 'Comedy,Drama' && mv.Director[0].tag === 'Ann Director' && mv.Role[0].role === 'Lead' && mv.Guid[0].id === 'tmdb://1000', mv);
    ok('...its file: a Part to read, and its streams (video, sound, subtitles)', /^\/Videos\/[0-9a-z]+\/stream\.mkv\?static=true&mediaSourceId=/.test(mv.Media[0].Part[0].key) && mv.Media[0].videoResolution === '1080' && mv.Media[0].Part[0].Stream.map((s) => s.streamType + s.codec).join() === '1h264,2eac3,3subrip', mv.Media[0]);
    ok('sorts and filters: newest first, not watched, a genre', (await g('/library/sections/' + M.LIB_M + '/all?type=1&sort=addedAt:desc')).MediaContainer.Metadata[0].title === 'Glass Harbor' &&
      (await g('/library/sections/' + M.LIB_M + '/all?type=1&genre=Comedy')).MediaContainer.Metadata.length === 3);
    ok('a title by its TMDB id (the Top 10 rows match by guid)', (await g('/library/sections/' + M.LIB_M + '/all?guid=' + encodeURIComponent('tmdb://1002'))).MediaContainer.Metadata[0].title === 'The Quiet Orchard');
    ok('genres as Plex\'s Categories', (await g('/library/sections/' + M.LIB_M + '/genre')).MediaContainer.Directory.map((x) => x.title).join() === 'Comedy,Drama');

    const show = (await g('/library/sections/' + M.LIB_S + '/all?type=2')).MediaContainer.Metadata[0];
    ok('a show: its episodes and how many watched', show.type === 'show' && show.leafCount === 3 && show.viewedLeafCount === 0 && show.key === '/library/metadata/' + show.ratingKey + '/children', show);
    const seasons = (await g('/library/metadata/' + show.ratingKey + '/children')).MediaContainer.Metadata;
    ok('its seasons', seasons.length === 1 && seasons[0].type === 'season' && seasons[0].index === 1, seasons);
    const eps = (await g('/library/metadata/' + show.ratingKey + '/allLeaves')).MediaContainer.Metadata;
    ok('its episodes, with the show and season', eps.map((e) => 'S' + e.parentIndex + 'E' + e.index).join() === 'S1E1,S1E2,S1E3' && eps[0].grandparentTitle === 'Lighthouse Keepers' && eps[0].grandparentRatingKey === show.ratingKey, eps[0]);
    const ep1 = (await g('/library/metadata/' + eps[0].ratingKey + '?includeMarkers=1&includeChapters=1')).MediaContainer.Metadata[0];
    ok('an episode\'s intro (media segments), for Skip intro', ep1.Marker && ep1.Marker[0].type === 'intro' && ep1.Marker[0].startTimeOffset === 30000 && ep1.Marker[0].endTimeOffset === 90000, ep1.Marker);

    // Watched, where it stopped, Continue watching and Next up.
    const post = (path) => h({ op: 'post', token: L.token, uid: L.user.id, path });
    ok('watched (scrobble)', (await post('/:/scrobble?identifier=com.plexapp.plugins.library&key=' + eps[0].ratingKey)).status === 200 && srv.state.played[L.user.id + eps[0].ratingKey] === true);
    await post('/:/timeline?ratingKey=' + mv.ratingKey + '&state=paused&time=1800000&duration=6000000');
    ok('where it stopped (timeline): 30 minutes, in ticks', srv.state.pos[L.user.id + mv.ratingKey] === 18000000000, srv.state.pos);
    await g('/video/:/transcode/universal/stop?session=tivibro-abc123');
    ok('a conversion no longer watched: ended on the server, by its session', srv.state.ended.join() === 'tivibro:tivibro-abc123', srv.state.ended);
    ok('...a session that isn\'t one of ours: refused', (await h({ op: 'get', token: L.token, uid: L.user.id, path: '/video/:/transcode/universal/stop?session=' + encodeURIComponent('x/../y') })).error === 'bad' && srv.state.ended.length === 1);
    const cw = (await g('/hubs/continueWatching?count=20')).MediaContainer.Hub[0].Metadata;
    ok('Continue watching: the movie part watched, and the show\'s next episode, each with its library', cw.some((m) => m.ratingKey === mv.ratingKey && m.viewOffset === 1800000 && m.librarySectionID === M.LIB_M) && cw.some((m) => m.ratingKey === eps[1].ratingKey && m.librarySectionID === M.LIB_S), cw.map((m) => m.title + ':' + m.librarySectionID));
    ok('the show counts one watched', (await g('/library/sections/' + M.LIB_S + '/all?type=2')).MediaContainer.Metadata[0].viewedLeafCount === 1);
    await h({ op: 'put', token: L.token, uid: L.user.id, path: '/actions/removeFromContinueWatching?ratingKey=' + mv.ratingKey });
    ok('removed from Continue watching', !srv.state.pos[L.user.id + mv.ratingKey]);
    await post('/:/unscrobble?identifier=com.plexapp.plugins.library&key=' + eps[0].ratingKey);
    ok('not watched again (unscrobble)', srv.state.played[L.user.id + eps[0].ratingKey] === false);

    const home = (await g('/hubs?count=20&includeGuids=1')).MediaContainer.Hub;
    ok('Home: Recently added in each library', home.map((x) => x.title).join() === 'Recently added in Movies,Recently added in Shows', home.map((x) => x.title));
    const rec = (await g('/hubs/sections/' + M.LIB_M + '?count=20')).MediaContainer.Hub;
    ok('a library\'s Recommended rows', rec.map((x) => x.title).join() === 'Recently added,Top rated,Not watched yet', rec.map((x) => x.title));
    const found = (await g('/hubs/search?query=orchard&limit=6')).MediaContainer.Hub;
    ok('Search, as Plex\'s search hubs', found.length === 1 && found[0].title === 'Movies' && found[0].Metadata[0].title === 'The Quiet Orchard', found);

    // Another user (Who's watching): their own library and marks.
    const K = await h({ op: 'login', user: 'Kids', pw: '' });
    const kidAll = (await h({ op: 'get', token: K.token, uid: K.user.id, path: '/library/sections/' + M.LIB_M + '/all?type=1' })).data.MediaContainer.Metadata;
    ok('the Kids user sees what the server lets them', K.token === M.KID_TOKEN && kidAll.map((m) => m.title).join() === 'Paper Kingdoms', kidAll.map((m) => m.title));
    ok('a token that no longer works: login (sign in again)', (await h({ op: 'get', token: '00000000000000000000000000000000', uid: L.user.id, path: '/library/sections' })).error === 'login');
    ok('a path TiviBro doesn\'t use is refused', (await h({ op: 'get', token: L.token, uid: L.user.id, path: '/System/Configuration' })).error === 'bad' && (await h({ op: 'delete', token: L.token, uid: L.user.id, path: '/Items/' + mv.ratingKey })).error === 'bad');

    // The door: pictures at a size, the file with Range, the converter's start sent to Jellyfin's HLS playlist.
    const d = await h({ op: 'door', token: L.token });
    const proxy = http.createServer((req, res) => { if (J.isDoor(req.url)) return J.doorGet(req, res, { 'Access-Control-Allow-Origin': '*' }); res.writeHead(404); res.end(); });
    await new Promise((r) => proxy.listen(0, '127.0.0.1', r));
    const get = (p, hd) => new Promise((r) => http.get({ host: '127.0.0.1', port: proxy.address().port, path: p, headers: hd || {} }, (res) => { const c = []; res.on('data', (x) => c.push(x)); res.on('end', () => r({ s: res.statusCode, h: res.headers, b: Buffer.concat(c).toString() })); }));
    let r = await get('/jf/' + d.key + '/photo/:/transcode?width=244&height=366&minSize=1&upscale=1&url=' + encodeURIComponent(mv.thumb));
    ok('a poster at Plex\'s size through the door: Jellyfin\'s own resize', r.s === 200 && /svg/.test(r.h['content-type']) && srv.state.pics.some((x) => x.indexOf('/Items/' + mv.ratingKey + '/Images/Primary?maxWidth=244&maxHeight=366') === 0), srv.state.pics);
    r = await get('/jf/' + d.key + mv.Media[0].Part[0].key);
    ok('the file through the door', r.s === 200 && r.b === 'MKV!' && srv.state.streamed.indexOf(mv.ratingKey) >= 0);
    r = await get('/jf/' + d.key + '/video/:/transcode/universal/start.m3u8?path=' + encodeURIComponent('/library/metadata/' + mv.ratingKey) + '&protocol=hls&maxVideoBitrate=8000&offset=600&session=s1');
    ok('the converter: sent to Jellyfin\'s HLS playlist through the same door, from 10 minutes, at most 8 Mbps', r.s === 302 && r.h.location.indexOf('/jf/' + d.key + '/Videos/' + mv.ratingKey + '/master.m3u8?') === 0 && /StartTimeTicks=6000000000/.test(r.h.location) && /MaxStreamingBitrate=8000000/.test(r.h.location), r.h.location);
    ok('...converting the picture under a cap (not a copy), at the size asked', /EnableAutoStreamCopy=false/.test(r.h.location) && /VideoBitrate=7808000/.test(r.h.location), r.h.location);
    const byP = async (id) => (await g('/library/sections/' + M.LIB_M + '/all?actor=' + id)).MediaContainer;
    ok('a person\'s titles: Cast and crew carry the person\'s id, and actor= finds their films', mv.Role[0].id === 'p2' && (await byP('p2')).Metadata.length === 5 && (await byP('nobody')).Metadata.length === 0);
    const sub = mv.Media[0].Part[0].Stream.filter((s) => s.streamType === 3)[0];
    ok('a stream\'s id is Jellyfin\'s index plus one (0 is "off" on the screens)', sub.id === 3 && sub.index === 2, sub);
    const r2 = await get('/jf/' + d.key + '/video/:/transcode/universal/start.m3u8?path=' + encodeURIComponent('/library/metadata/' + mv.ratingKey) + '&audioStreamID=2&subtitleStreamID=3&session=s2');
    ok('...and back to Jellyfin\'s index when converting: sound 1, subtitles 2 burned in', /AudioStreamIndex=1&/.test(r2.h.location) && /SubtitleStreamIndex=2&/.test(r2.h.location) && /BreakOnNonKeyFrames=false/.test(r2.h.location), r2.h.location);
    r = await get(r.h.location);
    ok('...whose playlist comes back', r.s === 200 && /^#EXTM3U/.test(r.b));
    ok('a door path that isn\'t a picture or a video is refused', (await get('/jf/' + d.key + '/System/Configuration')).s === 404 && (await get('/jf/' + 'f'.repeat(48) + mv.thumb)).s === 404);
    proxy.close();
  } catch (e) { ok('no exception', false, e.stack); }
  srv.close();
  console.log(fail ? fail + ' failures' : 'all jellyfin tests passed');
  process.exit(fail ? 1 : 0);
});
