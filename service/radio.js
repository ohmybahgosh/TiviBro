/* What a web radio station is playing now, for the Radio screen and its full screen (app/js/radio.js, discussion
   #621).  Icecast and Shoutcast stations put the song in their stream when asked with "Icy-MetaData: 1": every
   icy-metaint bytes of sound, a length byte (times 16) and text such as StreamTitle='Artist - Song';.  The TV's
   page can't send that header or read the reply's headers from another site, so the helper asks: it reads up to the
   first title, then closes the connection.  It also passes on the station's own name, bitrate and genre from its
   icy- headers.  Asked at most every 15 s per station (kept that long), and never more than 256 KB read.

   GET /radio/meta?u=<the station's address>&ua=<user agent> (behind the secret):
     { ok, title, artist, song, name, genre, bitrate, type }  (title is '' when the station sends none). */
'use strict';

var http = require('http'), https = require('https'), urlMod = require('url');

var TIMEOUT = 8000;                 // the whole look, connection to title
var MAX_READ = 256 * 1024;          // never read more than this much sound looking for a title
var FRESH = 15000;                  // a station's answer is kept this long
var MAX_KEEP = 40;                  // stations kept at once
var MAX_REDIRECTS = 3;
var UA = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0 Safari/537.36';
var kept = {}, keptOrder = [];

// The text of a metadata block: UTF-8 when it reads as UTF-8, else Latin-1 (older Shoutcast servers send that).
function decodeMeta(buf) {
  var s = buf.toString('utf8');
  if (s.indexOf('\ufffd') >= 0) s = buf.toString(Buffer.isEncoding('latin1') ? 'latin1' : 'binary');
  return s.replace(/\u0000+$/, '');
}

/* StreamTitle out of a metadata block, split into artist and song at the first " - " ("Artist - Song", the usual
   way stations write it).  A title that is only the station's name or an ad marker counts as none. */
function parseMeta(text) {
  var m = /StreamTitle='([\s\S]*?)';/.exec(text || '') || /StreamTitle='([\s\S]*)'?/.exec(text || '');
  var title = m ? m[1].replace(/\s+/g, ' ').trim() : '';
  if (/^(-|\s|unknown|advert(isement)?:?.*)$/i.test(title)) title = '';
  var at = title.indexOf(' - '), artist = at > 0 ? title.slice(0, at).trim() : '', song = at > 0 ? title.slice(at + 3).trim() : title;
  return { title: title.slice(0, 300), artist: artist.slice(0, 200), song: song.slice(0, 200) };
}

// The station's own details from its reply's headers (icy-name, icy-genre, icy-br and the sound's type).
function headerInfo(h) {
  var br = parseInt(String(h['icy-br'] || '').split(',')[0], 10);
  var type = String(h['content-type'] || '').split(';')[0].trim().toLowerCase();
  return {
    name: String(h['icy-name'] || h['ice-name'] || '').trim().slice(0, 200),
    genre: String(h['icy-genre'] || '').trim().slice(0, 100),
    bitrate: br > 0 && br < 10000 ? br : 0,
    type: /^audio\//.test(type) ? type.slice(6) : ''
  };
}

/* Reads one station: connects asking for metadata (following a few redirects), takes its details from the
   headers, then counts icy-metaint bytes of sound and reads the metadata block after them.  cb(err, answer). */
function look(address, ua, cb, hops) {
  var done = false, req = null, timer = null;
  function end(err, out) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    try { if (req) req.abort(); } catch (e) {}
    cb(err, out);
  }
  var u;
  try { u = urlMod.parse(address); } catch (e) { return end(new Error('bad address')); }
  if (!/^https?:$/.test(u.protocol || '') || !u.hostname) return end(new Error('bad address'));
  var mod = u.protocol === 'https:' ? https : http;
  timer = setTimeout(function () { end(new Error('timed out')); }, TIMEOUT);
  try {
    req = mod.get({ protocol: u.protocol, hostname: u.hostname, port: u.port, path: u.path || '/', headers: { 'Icy-MetaData': '1', 'User-Agent': ua || UA, 'Accept': '*/*' } }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && (hops || 0) < MAX_REDIRECTS) {
        var next = urlMod.resolve(address, res.headers.location);
        done = true; clearTimeout(timer);
        try { req.abort(); } catch (e) {}
        return look(next, ua, cb, (hops || 0) + 1);
      }
      if (res.statusCode !== 200) return end(new Error('HTTP ' + res.statusCode));
      var info = headerInfo(res.headers), every = parseInt(res.headers['icy-metaint'], 10);
      info.title = ''; info.artist = ''; info.song = '';
      if (!(every > 0) || every > MAX_READ) return end(null, info);    // no metadata in this stream: its details only
      var skip = every, need = -1, parts = [], have = 0, read = 0;
      res.on('data', function (chunk) {
        read += chunk.length;
        var at = 0;
        while (at < chunk.length && !done) {
          if (skip > 0) { var n = Math.min(skip, chunk.length - at); skip -= n; at += n; continue; }
          if (need < 0) {
            need = chunk[at] * 16; at++;
            if (!need) { skip = every; need = -1; continue; }          // an empty block: the title didn't change, read on
            continue;
          }
          var take = Math.min(need - have, chunk.length - at);
          parts.push(chunk.slice(at, at + take)); have += take; at += take;
          if (have >= need) {
            var meta = parseMeta(decodeMeta(Buffer.concat(parts)));
            info.title = meta.title; info.artist = meta.artist; info.song = meta.song;
            return end(null, info);
          }
        }
        if (read > MAX_READ) end(null, info);
      });
      res.on('end', function () { end(null, info); });
      res.on('error', function (e) { end(e); });
    });
    req.on('error', function (e) { end(e); });
  } catch (e) { end(e); }
}

// A station's answer, kept FRESH ms; the oldest kept go once more than MAX_KEEP are.
function meta(address, ua, cb) {
  var k = address, hit = kept[k];
  if (hit && Date.now() - hit.at < FRESH) return cb(null, hit.out);
  look(address, ua, function (err, out) {
    if (!err) {
      if (!kept[k]) keptOrder.push(k);
      kept[k] = { at: Date.now(), out: out };
      while (keptOrder.length > MAX_KEEP) delete kept[keptOrder.shift()];
    }
    cb(err, out);
  });
}

// GET /radio/meta?u=...&ua=... (behind the secret): what the station plays now.
function handle(req, res, cors, log) {
  var q = urlMod.parse(req.url, true).query || {};
  var address = String(q.u || ''), ua = String(q.ua || '').slice(0, 500);
  function send(code, body) {
    res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors || {}));
    res.end(JSON.stringify(body));
  }
  if (!/^https?:\/\//i.test(address) || address.length > 4000) return send(400, { ok: false, error: 'bad address' });
  meta(address, ua, function (err, out) {
    if (err) { if (log) log({ lv: 'debug', event: 'radio details not read', e: err.message }); return send(200, { ok: false, error: err.message }); }
    send(200, Object.assign({ ok: true }, out));
  });
}

module.exports = { handle: handle, meta: meta, look: look, parseMeta: parseMeta, headerInfo: headerInfo, decodeMeta: decodeMeta, _kept: kept };
