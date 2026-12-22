/* Downloads the public FIS calendar on demand and keeps only World Cup race dates and venues. */
'use strict';

var https = require('https'), zlib = require('zlib');
var URL = 'https://api.fis-ski.com/data-feeds/calendar';
var ARCHIVE = 2 * 1024 * 1024, MEMBER = 4 * 1024 * 1024;
var FRESH = 6 * 3600000, BACKOFF = 15 * 60000;
var ERROR = { error: "Alpine skiing schedule couldn't be loaded." };
var RACE = 'A_raceal.csv', EVENT = 'A_event.csv';

function bad() { throw new Error('Invalid FIS calendar'); }

/* Find the two members by central directory, which also supplies sizes for streamed ZIP entries. */
function directory(buf) {
  var end = buf.length - 22, min = Math.max(0, end - 65535);
  while (end >= min && (buf.readUInt32LE(end) !== 0x06054b50 || end + 22 + buf.readUInt16LE(end + 20) !== buf.length)) end--;
  if (end < min || buf.readUInt32LE(end + 4) !== 0) bad();
  var count = buf.readUInt16LE(end + 10), at = buf.readUInt32LE(end + 16), start = at;
  if (count === 65535 || count !== buf.readUInt16LE(end + 8) || at + buf.readUInt32LE(end + 12) !== end) bad();
  var files = Object.create(null);
  for (var i = 0; i < count; i++) {
    if (at + 46 > end || buf.readUInt32LE(at) !== 0x02014b50 || buf.readUInt16LE(at + 34)) bad();
    var len = buf.readUInt16LE(at + 28), nameAt = at + 46;
    var next = nameAt + len + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    if (next > end) bad();
    var name = buf.toString('utf8', nameAt, nameAt + len);
    if (name === RACE || name === EVENT) {
      var local = buf.readUInt32LE(at + 42), comp = buf.readUInt32LE(at + 20), size = buf.readUInt32LE(at + 24);
      var method = buf.readUInt16LE(at + 10), flags = buf.readUInt16LE(at + 8), crc = buf.readUInt32LE(at + 16);
      if (files[name] || size > MEMBER || (method !== 0 && method !== 8) || (flags & ~0x080e) ||
          local + 30 > start || buf.readUInt32LE(local) !== 0x04034b50 || buf.readUInt16LE(local + 6) !== flags ||
          buf.readUInt16LE(local + 8) !== method || buf.readUInt16LE(local + 26) !== len) bad();
      var data = local + 30 + len + buf.readUInt16LE(local + 28);
      if (data + comp > start || buf.toString('utf8', local + 30, local + 30 + len) !== name ||
          (!(flags & 8) && (buf.readUInt32LE(local + 14) !== crc || buf.readUInt32LE(local + 18) !== comp || buf.readUInt32LE(local + 22) !== size))) bad();
      files[name] = { data: buf.slice(data, data + comp), size: size, method: method, crc: crc };
    }
    at = next;
  }
  if (at !== end || !files[RACE] || !files[EVENT]) bad();
  return files;
}

var crcTable = [];
for (var i = 0; i < 256; i++) {
  var c = i;
  for (var bit = 0; bit < 8; bit++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
  crcTable[i] = c;
}
function crc32(buf) {
  var c = -1;
  for (var i = 0; i < buf.length; i++) c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 255];
  return (c ^ -1) >>> 0;
}

/* Abort inflation as soon as the actual output exceeds the declared size or the member limit. */
function extract(file, cb) {
  function ready(buf) {
    if (buf.length !== file.size || crc32(buf) !== file.crc) return cb(new Error('Invalid FIS calendar member'));
    cb(null, buf.toString('utf8'));
  }
  if (file.method === 0) return ready(file.data);
  var stream = zlib.createInflateRaw(), chunks = [], size = 0, failed = false;
  function fail(err) { if (!failed) { failed = true; chunks = []; cb(err); } }
  stream.on('error', fail);
  stream.on('data', function (chunk) {
    if (failed) return;
    size += chunk.length;
    if (size > file.size || size > MEMBER) {
      stream.pause();
      stream.close();
      return fail(new Error('FIS calendar member too large'));
    }
    chunks.push(chunk);
  });
  stream.on('end', function () { if (!failed) ready(Buffer.concat(chunks, size)); });
  stream.end(file.data);
}

/* FIS uses tabs and NUL quotes. Read each record by header even when fields contain tabs or lines. */
function tsv(text, need, row) {
  var header, width, values = [], field = '', quoted = false, closed = false, start = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  function record() {
    if (!header) {
      header = Object.create(null);
      width = values.length;
      values.forEach(function (name, i) { if (header[name] !== undefined) bad(); header[name] = i; });
      need.forEach(function (name) { if (header[name] === undefined) bad(); });
    } else if (values.length > 1 || values[0] !== '') {
      if (values.length !== width) bad();
      row(function (name) { return values[header[name]].trim(); });
    }
    values = [];
  }
  for (var i = start; i < text.length; i++) {
    var ch = text.charAt(i);
    if (quoted) {
      if (ch !== '\x00') field += ch;
      else if (text.charAt(i + 1) === '\x00') { field += ch; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === '\t' || ch === '\n' || ch === '\r') {
      values.push(field); field = ''; closed = false;
      if (ch !== '\t') {
        if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
        record();
      }
    } else if (closed) bad();
    else if (ch === '\x00' && !field) quoted = true;
    else field += ch;
  }
  if (quoted) bad();
  if (values.length || field || closed) { values.push(field); record(); }
  if (!header) bad();
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  var d = new Date(date + 'T00:00:00Z');
  return !isNaN(+d) && d.toISOString().slice(0, 10) === date;
}

/* Join only the event's place and timezone to the eligible, deduplicated race records. */
function normalize(events, races) {
  var byEvent = Object.create(null), seen = Object.create(null), rows = [];
  tsv(events, ['Eventid', 'Sectorcode', 'Place', 'Timezone'], function (get) {
    var id = get('Eventid');
    if (id && get('Sectorcode') === 'AL' && !byEvent[id]) byEvent[id] = { place: get('Place'), zone: get('Timezone') };
  });
  tsv(races, ['Raceid', 'Eventid', 'Catcode', 'Gender', 'Disciplinecode', 'Racedate', 'Place', 'Webcomment'], function (get) {
    var id = get('Raceid'), stamp = /^(\d{4}-\d{2}-\d{2})(?: \d{2}:\d{2}:\d{2})?$/.exec(get('Racedate'));
    var date = stamp && stamp[1], gender = get('Gender'), discipline = get('Disciplinecode');
    if (!/^\d+$/.test(id) || seen[id] || get('Catcode') !== 'WC' || !/^[MW]$/.test(gender) ||
        !/^(DH|SL|GS|SG|AC|P|TE)$/.test(discipline) || /^cancell?ed/i.test(get('Webcomment')) || !date || !validDate(date)) return;
    var event = byEvent[get('Eventid')], eventPlace = event ? event.place : '', place = get('Place') || eventPlace;
    if (!place) return;
    seen[id] = true;
    rows.push({ id: id, date: date, place: place, eventPlace: eventPlace, zone: event ? event.zone : '', discipline: discipline, gender: gender });
  });
  return { races: rows };
}

function parse(buf, cb) {
  var files;
  try { files = directory(buf); } catch (e) { return cb(e); }
  extract(files[EVENT], function (err, events) {
    if (err) return cb(err);
    extract(files[RACE], function (err, races) {
      if (err) return cb(err);
      var result;
      try { result = normalize(events, races); } catch (e) { return cb(e); }
      cb(null, result);
    });
  });
}

function retryAt(value, now) {
  if (!value) return 0;
  var at = /^\d+$/.test(value) ? now + Number(value) * 1000 : (/^[A-Za-z]{3},? /.test(value) ? Date.parse(value) : NaN);
  return isFinite(at) ? at : 0;
}

/* The absolute deadline covers response headers, body and parsing; no client headers go upstream. */
function download(get, now, done) {
  var req, response, chunks = [], size = 0, ended = false;
  var timer = setTimeout(function () { finish(null, 0, true); }, 10000);
  function finish(data, retry, abort) {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    chunks = [];
    if (abort && req) req.abort();
    done(data, retry);
  }
  req = get(URL, function (res) {
    response = res;
    res.on('error', function () { finish(null, 0, true); });
    res.on('aborted', function () { finish(null, 0, true); });
    if (res.statusCode !== 200 || Number(res.headers['content-length']) > ARCHIVE) {
      return finish(null, res.statusCode === 429 ? retryAt(res.headers['retry-after'], now()) : 0, true);
    }
    res.on('data', function (chunk) {
      if (ended) return;
      size += chunk.length;
      if (size > ARCHIVE) return finish(null, 0, true);
      chunks.push(chunk);
    });
    res.on('end', function () {
      if (ended) return;
      var zip = Buffer.concat(chunks, size);
      chunks = [];
      parse(zip, function (err, data) { finish(err ? null : data, 0, false); });
    });
  });
  req.on('error', function () { finish(null, 0, !!response); });
}

function create(get, now) {
  var cached, next = 0, waiting;
  return function read(cb) {
    if (waiting) { waiting.push(cb); return; }
    if (now() < next) return cb(cached);
    waiting = [cb];
    download(get, now, function (data, retry) {
      if (data) cached = data;
      next = Math.max(now() + (data ? FRESH : BACKOFF), retry);
      var callbacks = waiting;
      waiting = null;
      callbacks.forEach(function (cb) { cb(cached); });
    });
  };
}

var schedule = create(function (url, cb) { return https.get(url, cb); }, Date.now);
exports.handle = function (res, cors) {
  schedule(function (data) {
    res.writeHead(data ? 200 : 502, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors));
    res.end(JSON.stringify(data || ERROR));
  });
};
exports.create = create;
