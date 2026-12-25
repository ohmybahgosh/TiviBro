/* Logins read out of whatever was pasted (Compare playlists, discussion #301): a provider's message, a forum post,
   a chat app's copy, a CSV or JSON file.  Not line by line: links are found wherever they are, then each is told by
   its shape (links.js), and labelled fields and a MAC on a later line join the login they belong to.  What isn't a
   login is handed back as left over, so nothing is dropped without a word.
     PlRead.read(text) -> { items: [ { n, kind: 'xtream'|'m3u'|'stalker'|'m3utext', server, user, pass, m3u, portal,
                                        mac, notes: [..], dupOf, needMac } ], left: [lines] }
   n counts the logins (a duplicate has dupOf: the n it repeats, and n 0).  Notes say what was mended or how a
   login was read, as plain English for tr().  ES5 and no regex lookbehind: old browsers and phones run it too. */
var PlRead = (function () {
  'use strict';
  var L = typeof Links !== 'undefined' ? Links : (typeof require === 'function' ? require('./links.js') : null);
  // Labels in the languages TiviBro has, as providers write them.
  var SRV = '(?:server|host|url|dns|portal|servidor|serveur|adresse|sunucu|serwer)';
  var USR = '(?:user(?:name)?|login|usuario|usuário|utilisateur|benutzer(?:name)?|użytkownik|kullanıcı|utente|gebruiker(?:snaam)?)';
  var PWD = '(?:pass(?:word)?|pwd|senha|contraseña|contrasena|clave|mot de passe|passwort|hasło|şifre|sifre|wachtwoord)';
  var MAC_RE = /\b([0-9a-f]{2})[:-]?([0-9a-f]{2})[:-]?([0-9a-f]{2})[:-]?([0-9a-f]{2})[:-]?([0-9a-f]{2})[:-]?([0-9a-f]{2})\b/i;
  var PORTAL = /\/c\/?$|stalker_portal|\/portal\.php$|\/server\/load\.php$/i;

  function labelled(re, s) {
    var m = new RegExp('(?:^|[^a-z])' + re + '\\s*[:=]\\s*("[^"]*"|\'[^\']*\'|\\S+)', 'i').exec(s);
    return m ? m[1].replace(/^["']|["']$/g, '') : '';
  }
  function macOf(s) { var m = MAC_RE.exec(s || ''); return m ? m.slice(1).join(':').toUpperCase() : ''; }
  function origin(u) { var m = /^(https?:\/\/[^\/?#\s]+)/i.exec(u); return m ? m[1].replace(/^HTTP/i, 'http') : u; }
  function withScheme(h) { return /^https?:\/\//i.test(h) ? h : 'http://' + h; }

  // The same login twice (pasted again, http and :80, the m3u and the player_api link of one account) is one.
  function keyOf(it) {
    var host = String(it.server || it.portal || it.m3u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/:80(?=\/|$)/, '').replace(/\/+$/, '');
    return it.kind + '|' + (it.kind === 'xtream' ? host.replace(/\/.*$/, '') : host) + '|' + (it.user || it.mac || '');
  }

  function read(raw) {
    var items = [], left = [], portal = null, rec = {}, lastPortal = '';    // lastPortal: the portal of the MAC lines that follow
    function add(it) {
      it.notes = it.notes || [];
      it.key = keyOf(it);
      for (var i = 0; i < items.length; i++) if (!items[i].dupOf && items[i].key === it.key) { it.dupOf = items[i].n; it.n = 0; items.push(it); return; }
      var n = 0; items.forEach(function (x) { if (!x.dupOf) n++; });
      it.n = n + 1; items.push(it);
    }
    var t = String(raw || '').replace(/\r\n?/g, '\n').replace(/[  -​ 　﻿]/g, ' ')
      .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'");

    // A whole M3U pasted as text: one Xtream login when every link is the same account's, else a playlist file.
    if (/#EXTINF/i.test(t)) {
      var links = t.match(/https?:\/\/\S+/gi) || [], acc = {}, keys = [];
      links.forEach(function (l) { var r = L && L.parse(l); if (r && r.type === 'xtream') { var k = r.server + '|' + r.user; if (!acc[k]) { acc[k] = r; keys.push(k); } } });
      if (keys.length === 1 && links.length) {
        var r1 = acc[keys[0]];
        add({ kind: 'xtream', server: r1.server, user: r1.user, pass: r1.pass, notes: ['A pasted playlist of {n} channels, all from one Xtream login: that login is used'], nlinks: links.length });
      } else add({ kind: 'm3utext', m3u: '', text: t, notes: ['{n} channels pasted as a playlist: added as a playlist file'], nlinks: links.length });
      return { items: items, left: left };
    }

    // JSON (an app's export): objects with a server and a login, or a portal and a MAC.
    var js = /^\s*[\[{][\s\S]*[\]}]\s*$/.test(t) ? (function () { try { return JSON.parse(t); } catch (e) { return null; } })() : null;
    if (js) {
      (Array.isArray(js) ? js : [js]).forEach(function (o) {
        if (!o || typeof o !== 'object') return;
        var h = o.url || o.server || o.host || o.dns || o.portal, us = o.username || o.user || o.login, pw = o.password || o.pass;
        if (h && us && pw) add({ kind: 'xtream', server: origin(withScheme(String(h))), user: String(us), pass: String(pw), notes: ['Read from JSON'] });
        else if (h && macOf(o.mac)) add({ kind: 'stalker', portal: withScheme(String(h)), mac: macOf(o.mac), notes: ['Read from JSON'] });
        else if (h) add({ kind: 'm3u', m3u: withScheme(String(h)), notes: ['Read from JSON'] });
      });
      if (items.length) return { items: items, left: left };
    }

    // CSV or TSV with a header row naming the columns.
    var rows = t.split('\n').filter(function (x) { return x.trim(); });
    var sep = rows.length > 1 && /\t/.test(rows[0]) ? '\t' : rows.length > 1 && /,/.test(rows[0]) ? ',' : '';
    if (sep) {
      var head = rows[0].toLowerCase().split(sep).map(function (x) { return x.trim().replace(/^"|"$/g, ''); });
      var col = function (re) { for (var i = 0; i < head.length; i++) if (new RegExp('^' + re + '$', 'i').test(head[i])) return i; return -1; };
      var cs = col(SRV), cu = col(USR), cp = col(PWD), cm = col('mac(?: address)?');
      if (cs >= 0 && ((cu >= 0 && cp >= 0) || cm >= 0)) {
        rows.slice(1).forEach(function (row) {
          var c = row.split(sep).map(function (x) { return x.trim().replace(/^"|"$/g, ''); });
          if (!c[cs]) return;
          if (cm >= 0 && macOf(c[cm])) add({ kind: 'stalker', portal: withScheme(c[cs]), mac: macOf(c[cm]), notes: ['Read from a table'] });
          else if (c[cu] && c[cp]) add({ kind: 'xtream', server: origin(withScheme(c[cs])), user: c[cu], pass: c[cp], notes: ['Read from a table'] });
        });
        if (items.length) return { items: items, left: left };
      }
    }

    t.split('\n').forEach(function (line) {
      var s = line, notes = [], amp = /&amp;/i.test(s);
      if (amp) s = s.replace(/&amp;/gi, '&');
      s = s.replace(/<a\s[^>]*href="([^"]+)"[^>]*>[\s\S]*?<\/a>/gi, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/[`*]/g, ' ');
      // hxxp, http//, http:/ and "http:host" mended.
      s = s.replace(/\bh(?:xx|tt)p(s?)(:\/\/|:\/(?!\/)|\/\/|:(?=[a-z0-9]))/gi, function (m, sc) {
        if (m.toLowerCase() !== 'http' + sc + '://') notes.push('A broken "http://" was mended');
        return 'http' + sc + '://';
      });
      // Two links stuck together (a lost line break): apart.
      var parts = s.replace(/([^\s"'(=<>])(https?:\/\/)/gi, '$1\n$2').split('\n'), used = false;
      parts.forEach(function (p, pi) {
        var pn = notes.concat(amp && /[?&]\w+=[^&]*&/.test(p) ? ['"&amp;" from a web page read as "&"'] : [], pi > 0 ? ['Two links were stuck together: split'] : []);
        // Labels: on one line or over several.  A link's own ?username=...&password= is not one.
        var lt = p.replace(/https?:\/\/\S*\?\S*/gi, ' ');
        var ls = labelled(SRV, lt), lu = labelled(USR, lt), lp = labelled(PWD, lt);
        if ((ls || lu || lp) && !PORTAL.test(ls)) {
          if (ls) rec.s = ls; if (lu) rec.u = lu; if (lp) rec.p = lp;
          rec.lines = (rec.lines || 0) + 1; rec.notes = (rec.notes || []).concat(pn);
          if (rec.s && rec.u && rec.p) {
            add({ kind: 'xtream', server: origin(withScheme(rec.s)), user: rec.u, pass: rec.p,
              notes: rec.notes.concat([rec.lines > 1 ? 'Read from labels over {n} lines' : 'Read from its labels'], /^https?:/i.test(rec.s) ? [] : ['No http:// in front: added']), nlines: rec.lines });
            rec = {};
          }
          used = true; return;
        }
        var links = (p.match(/https?:\/\/[^\s"'<>]+/gi) || []).map(function (l) { return l.replace(/[.,;)\]]+$/, ''); });
        if (!links.length) {
          // A server without http://, then a username and a password.
          var bare = /(?:^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d{2,5})?)\/?\s+(\S+)\s+(\S+)\s*$/i.exec(p);
          if (bare && !MAC_RE.test(p)) { add({ kind: 'xtream', server: 'http://' + bare[1], user: bare[2], pass: bare[3], notes: pn.concat(['A server, a username and a password in a row', 'No http:// in front: added']) }); used = true; return; }
          // A MAC on its own line joins the portal before it.
          if (portal && macOf(p)) { portal.mac = macOf(p); portal.notes.push('MAC found on the next line'); add(portal); lastPortal = portal.portal; portal = null; used = true; return; }
          /* More MACs under it, each with its date (a provider's message, ich0x on discussion #500): each is a login on
             the same portal, without pasting the portal again above each one. */
          if (lastPortal && macOf(p)) { add({ kind: 'stalker', portal: lastPortal, mac: macOf(p), notes: pn.concat(['Another MAC for the portal above it']) }); used = true; return; }
          if (/\bmac\b/i.test(p) && macOf(p)) used = true;
          return;
        }
        links.forEach(function (l) {
          used = true;
          var path = (/^https?:\/\/[^\/?#]+([^?#]*)/i.exec(l) || [])[1] || '';
          if (PORTAL.test(path)) {
            portal = { kind: 'stalker', portal: l, mac: macOf(p.slice(p.indexOf(l) + l.length)) || macOf(p.slice(0, p.indexOf(l))), notes: pn.slice() };
            lastPortal = l;
            if (portal.mac) { add(portal); portal = null; }
            return;
          }
          lastPortal = '';                 // another kind of link: MACs after it are not that portal's
          var r = L ? L.parse(l) : null;
          if (r && r.type === 'xtream') {
            var xn = [];
            if (r.from === 'xmltv.php') xn.push('A guide link: its login is used');
            if (r.from === 'stream link') xn.push('A single channel\'s link: the login inside it is used');
            add({ kind: 'xtream', server: r.server, user: r.user, pass: r.pass, notes: pn.concat(xn) });
            return;
          }
          // A server, then a username and a password after it on the line.
          var after = p.slice(p.indexOf(l) + l.length).trim().split(/\s+/).filter(function (x) { return x && !/^(user(name)?|pass(word)?)[:=]?$/i.test(x); });
          if (r && r.bare && after.length >= 2) { add({ kind: 'xtream', server: origin(l), user: after[0], pass: after[1], notes: pn.concat(['A server, then a username and a password']) }); return; }
          if (r && r.bare) { add({ kind: 'm3u', m3u: l, notes: pn.concat(['A server address without a login: add its username and password, or this is skipped']), needLogin: true }); return; }
          add({ kind: 'm3u', m3u: l, notes: pn });
        });
      });
      if (!used && /[a-zÀ-ɏ]{3,}/i.test(line)) left.push(line.trim());
    });
    if (portal) { portal.notes.push('No MAC found for this portal: add one, or it is skipped'); portal.needMac = true; add(portal); }
    if (rec.s || rec.u || rec.p) left.push(rec.s ? 'Server: ' + rec.s : rec.u ? 'Username: …' : 'Password: …');
    return { items: items, left: left };
  }
  return { read: read, _macOf: macOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PlRead;
