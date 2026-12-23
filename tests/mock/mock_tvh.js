#!/usr/bin/env node
/* A small Tvheadend for tests (service/tvh.js): Digest login like a real server (MD5, qop=auth), the JSON API the
   helper reads (server info, tags, channels, networks, guide events, the DVR's lists and changes), a channel's
   stream, a recording's file with Range, a logo and the XMLTV guide.  The user is tivibro / tivibro.
     node tests/mock/mock_tvh.js [port]        (9981 by default)
   or require it: start(port, cb) gives the server and its state (state.dvr, state.asks) to look at. */
'use strict';
const http = require('http'), crypto = require('crypto'), url = require('url');
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const REALM = 'tvheadend', USER = 'tivibro', PASS = 'tivibro';
const NEWS = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1', SPORT = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2', TV = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa3', NET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa4';
const CH = [
  { uuid: 'c0000000000000000000000000000001', name: 'Test News', number: 1, tags: [NEWS, TV, NET], icon_public_url: 'imagecache/7' },
  { uuid: 'c0000000000000000000000000000002', name: 'Test Sports', number: 2, tags: [SPORT, TV, NET], icon_public_url: 'https://example.com/sports.png' },
  { uuid: 'c0000000000000000000000000000003', name: 'Plain One', number: 3, tags: [TV, NET], icon_public_url: '' },
  { uuid: 'c0000000000000000000000000000004', name: 'Turned Off', number: 4, tags: [TV], enabled: false }
];
// The guide: an hour-long programme on each channel, from the hour now to six hours on.
function events() {
  const h = Math.floor(Date.now() / 3600000) * 3600, out = [];
  CH.forEach((c, ci) => { for (let i = 0; i < 6; i++) out.push({ eventId: 1000 + ci * 10 + i, channelUuid: c.uuid, start: h + i * 3600, stop: h + (i + 1) * 3600, title: c.name + ' show ' + i }); });
  return out;
}
// XMLTV's time: 20261223140000 +0000.
const xt = (sec) => new Date(sec * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
const TS = Buffer.alloc(188 * 400, 0); for (let i = 0; i < TS.length; i += 188) TS[i] = 0x47;

/* The server.  Every request is checked for a Digest answer to a nonce it gave; Basic is turned down (the default for
   a new Tvheadend).  state.asks lists the API paths asked, state.dvr the recordings by uuid. */
function start(port, cb) {
  const nonces = {}, state = { dvr: {}, autorec: {}, asks: [], challenges: 0, n: 0 };
  function challenge(res) {
    const n = crypto.randomBytes(12).toString('hex'); nonces[n] = 1; state.challenges++;
    res.writeHead(401, { 'WWW-Authenticate': 'Digest realm="' + REALM + '", qop="auth", nonce="' + n + '", opaque="' + md5('o') + '"', 'Content-Type': 'text/html' });
    res.end('<html>401</html>');
  }
  function authed(req) {
    const h = req.headers.authorization || '', m = /^Digest (.*)$/.exec(h);
    if (!m) return false;
    const o = {}; m[1].replace(/(\w+)=(?:"([^"]*)"|([^\s,]*))/g, (a, k, q, v) => { o[k] = q != null ? q : v; });
    if (!nonces[o.nonce] || o.username !== USER || o.uri !== req.url) return false;
    const ha1 = md5(USER + ':' + REALM + ':' + PASS), ha2 = md5(req.method + ':' + req.url);
    return o.response === md5(ha1 + ':' + o.nonce + ':' + o.nc + ':' + o.cnonce + ':' + o.qop + ':' + ha2);
  }
  const json = (res, o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  function body(req, done) { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => done(url.parse('?' + b, true).query)); }
  function entry(conf, ev) {
    const id = md5('dvr' + (++state.n)), e = ev || {};
    state.dvr[id] = { uuid: id, channel: conf.channel || e.channelUuid, channelname: (CH.filter((c) => c.uuid === (conf.channel || e.channelUuid))[0] || {}).name || '',
      start: +(conf.start || e.start), stop: +(conf.stop || e.stop), disp_title: conf.title ? conf.title.eng : e.title, disp_subtitle: '', disp_description: conf.description ? conf.description.eng : '', sched_status: 'scheduled', status: 'Scheduled for recording', filesize: 0, kind: 'upcoming' };
    return id;
  }
  const srv = http.createServer((req, res) => {
    if (!authed(req)) return challenge(res);
    const u = url.parse(req.url, true), p = u.pathname;
    state.asks.push(p);
    if (p === '/api/serverinfo') return json(res, { name: 'Tvheadend', sw_version: '4.3-mock', api_version: 20 });
    if (p === '/api/channeltag/grid') return json(res, { entries: [{ uuid: NEWS, name: 'News', index: 1 }, { uuid: SPORT, name: 'Sports', index: 2 }, { uuid: TV, name: 'TV channels', index: 0 }, { uuid: NET, name: 'Mock Net', index: 0 }] });
    if (p === '/api/mpegts/network/grid') return json(res, { entries: [{ networkname: 'Mock Net' }] });
    if (p === '/api/channel/grid') return json(res, { entries: CH });
    if (p === '/api/epg/events/grid') return json(res, { entries: events().filter((e) => !u.query.channel || e.channelUuid === u.query.channel) });
    const g = /^\/api\/dvr\/entry\/grid_(upcoming|finished|failed)$/.exec(p);
    if (g) return json(res, { entries: Object.keys(state.dvr).map((k) => state.dvr[k]).filter((x) => x.kind === g[1]) });
    if (p === '/api/dvr/entry/create_by_event') return body(req, (q) => { const ev = events().filter((e) => String(e.eventId) === q.event_id)[0]; json(res, ev ? { uuid: [entry({}, ev)] } : {}); });
    if (p === '/api/dvr/entry/create') return body(req, (q) => json(res, { uuid: entry(JSON.parse(q.conf)) }));
    // Stop keeps a running one (finished); an autorec schedules its title's showings, and goes with them.
    if (p === '/api/dvr/entry/stop') return body(req, (q) => { JSON.parse(q.uuid).forEach((id) => { if (state.dvr[id]) { state.dvr[id].kind = 'finished'; state.dvr[id].sched_status = ''; } }); state.stops = (state.stops || 0) + 1; json(res, {}); });
    if (p === '/api/dvr/autorec/create') return body(req, (q) => {
      const c = JSON.parse(q.conf), id = md5('auto' + (++state.n)), rx = new RegExp(c.title, 'i');
      state.autorec[id] = c;
      events().filter((e) => rx.test(e.title) && (!c.channel || e.channelUuid === c.channel) && e.start * 1000 > Date.now()).forEach((e) => { const k = entry({}, e); state.dvr[k].autorec = id; });
      json(res, { uuid: id });
    });
    if (p === '/api/idnode/delete') return body(req, (q) => { JSON.parse(q.uuid).forEach((id) => { delete state.autorec[id]; Object.keys(state.dvr).forEach((k) => { if (state.dvr[k].autorec === id && state.dvr[k].kind === 'upcoming') delete state.dvr[k]; }); }); json(res, {}); });
    if (p === '/api/dvr/entry/cancel' || p === '/api/dvr/entry/remove') return body(req, (q) => { JSON.parse(q.uuid).forEach((id) => { delete state.dvr[id]; }); json(res, {}); });
    if (/^\/stream\/channel\/c\d{31}$/.test(p)) { res.writeHead(200, { 'Content-Type': 'video/mp2t' }); return res.end(TS); }
    const f = /^\/dvrfile\/([a-f0-9]{32})$/.exec(p);
    if (f) {
      const r = /bytes=(\d+)-/.exec(req.headers.range || ''), from = r ? +r[1] : 0;
      res.writeHead(r ? 206 : 200, Object.assign({ 'Content-Type': 'video/mp2t', 'Content-Length': TS.length - from, 'Accept-Ranges': 'bytes' }, r ? { 'Content-Range': 'bytes ' + from + '-' + (TS.length - 1) + '/' + TS.length } : {}));
      return res.end(TS.slice(from));
    }
    if (p === '/imagecache/7') { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(Buffer.from('89504e470d0a1a0a', 'hex')); }
    if (p === '/xmltv/channels') { res.writeHead(200, { 'Content-Type': 'text/xml' }); return res.end('<?xml version="1.0"?><tv>' + CH.map((c) => '<channel id="' + c.uuid + '"><display-name>' + c.name + '</display-name></channel>').join('') +
      events().map((e) => '<programme start="' + xt(e.start) + '" stop="' + xt(e.stop) + '" channel="' + e.channelUuid + '"><title>' + e.title + '</title></programme>').join('') + '</tv>'); }
    res.writeHead(404); res.end();
  });
  srv.listen(port == null ? 9981 : port, '127.0.0.1', () => cb && cb(srv, state));
  return srv;
}
module.exports = { start, CH, USER, PASS };
if (require.main === module) start(+process.argv[2] || 9981, (s) => console.log('mock Tvheadend on ' + s.address().port + ' (tivibro / tivibro)'));
