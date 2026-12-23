/* Logins out of anything that ends up public: problem reports through the relay (worker.js), and every
   issue, comment and discussion on GitHub, whoever wrote it (scripts/mask-issues.mjs, the Mask logins
   workflow).  The TV masks its own log too (app/js/log.js redact), but an older TiviBro, a log pasted by
   hand or a link in a comment may not have been.  Issue #25 showed the gap: the short Xtream links many
   M3U lists use, http://server/user/pass/12345.ts, went out with the login in them.
   What goes: logins in query strings (username=, password=, token=, api_key= ...), user:pass@ in a link,
   the two login parts of Xtream stream links (/live/, /movie/, /series/, /timeshift/ and the short form)
   with the provider's server name, the helper's control key ("ctl" in the log), and server names in the
   helper's network errors, links through the helper with the server in their path, and a box's MAC address and
   play tokens, also inside an encoded link.  Plain ES module. */
const QUERY = /([?&](?:username|user|password|pass|pwd|token|access_token|api_key|apikey|auth|sig|signature|key|mac|play_token|stream_token|stb|tvh|sn|serial|device_id|hash)=)[^&\s"'<>)\]]+/gi;
/* A box's MAC address (a Stalker portal's login): the first half stays, the rest goes.  Also as %3A. */
const MAC = /\b([0-9A-F]{2}(?::|%3A|-)[0-9A-F]{2}(?::|%3A|-)[0-9A-F]{2})(?:(?::|%3A|-)[0-9A-F]{2}){3}\b/gi;
/* A link inside a link, percent-encoded (the helper's cmd=ffmpeg%20http%3A%2F%2Fportal%2F...%3Fmac%3D...):
   read as it is, so the rules below see its server, logins and MAC (issue #91). */
const ENCODED = /(?:[A-Za-z0-9._~!*'()+-]|%[0-9A-Fa-f]{2})*%3[Aa]%2[Ff]%2[Ff](?:[A-Za-z0-9._~!*'()+-]|%[0-9A-Fa-f]{2})*/g;
// A Stalker portal's server, when the link carries a MAC or play token.
const PORTAL = /(\b[a-z][a-z0-9+.-]*:\/\/)([^/\s"'<>)\]]+)(\/[^\s"'<>)\]]*?[?&](?:mac|play_token)=)/gi;
function decoded(m) { try { return decodeURIComponent(m); } catch (e) { return m; } }
const USERINFO = /\/\/([^/\s:@"'<>]+):([^/\s@"'<>]+)@/g;
const XTREAM = /(\b[a-z][a-z0-9+.-]*:\/\/)(<[a-z]+>(?::\d+)?|[^/\s"'<>)\]]+)\/(live|movie|series|timeshift)\/[^/\s"'<>)\]]+\/[^/\s"'<>)\]]+\//gi;
const SHORT = /(\b[a-z][a-z0-9+.-]*:\/\/)(<[a-z]+>(?::\d+)?|[^/\s"'<>)\]]+)\/[^/\s"'<>?#)\]]+\/[^/\s"'<>?#)\]]+\/(\d+(?:\.[a-z0-9]{2,5})?)(?=[\s"'<>?#)\]]|$)/gim;
// (A server name can be one masked already: <provider>:80.)
const CTL = /("ctl"\s*:\s*")[0-9a-f]{8,}(")/gi;
/* A link through the TV's helper (http://127.0.0.1:47811/x/http/server/...): the server is in the path, and a
   signed stream path after it can carry a long token with base64's = and + (issue #243). */
const HELPERX = /\/x\/(https?)\/([^/\s"'<>)\]?#]+)((?:\/[^\s"'<>)\]?#]*)?)/gi;
function helperPath(m, scheme, h, rest) {
  if (KEEP.test(h)) return m;
  return '/x/' + scheme + '/' + host(h) + rest.replace(/\/(?=[^/]*[0-9])(?=[^/]*[A-Za-z])[A-Za-z0-9_=+-]{16,}(?=\/|$)/g, '/***');
}
/* Server names in network errors from the TV's helper (Node): "getaddrinfo ENOTFOUND line.example.top",
   "connect ECONNREFUSED 203.0.113.7:443", and certificate errors ("Host: x.example. is not in the cert's
   altnames: DNS:a.example").  A name typed on the first screen and never saved went out like this (issue #93). */
const NETERR = /\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EADDRNOTAVAIL)\s+([a-z0-9-]+(?:\.[a-z0-9-]+)+)(:\d+)?/gi;
const CERT = /(\b(?:Host|IP):\s*)([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\.?\s+is not in the cert)/gi;
const ALT = /\b(DNS|IP Address):([a-z0-9*-]+(?:\.[a-z0-9-]+)+)/gi;
/* Any other public IPv4 address (a server typed as an address, the TV's own public address in an error), in
   problem reports only ({ addresses: true }): people post public DNS servers on purpose (discussion #60), and
   the well-known ones stay even in reports.  Not a version number: "Chrome/87.0.4280.88" has a slash or letter in front. */
const IPV4 = /(^|[^\w./:-])((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})(?![\w.-])/g;
// Our own sites and well-known places keep their name: a link to them is never a login.
const KEEP = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|(.*\.)?(tivibro\.app|ohmybahgosh\.dev|github\.com|githubusercontent\.com|jsdelivr\.net|iptv-org\.github\.io)(:\d+)?$)/i;
const HOME = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const DNS = /^(1\.1\.1\.1|1\.0\.0\.1|8\.8\.8\.8|8\.8\.4\.4|9\.9\.9\.9|149\.112\.112\.112|208\.67\.22[02]\.22[02]|94\.140\.1[45]\.1[45]|76\.76\.(2|10)\.\d+)$/;
// A name already masked keeps its port, so masking again changes nothing.
function host(h) { return KEEP.test(h) || h.charAt(0) === '<' ? h : '<provider>'; }

export function maskSecrets(s, opt) {
  const out = String(s == null ? '' : s)
    .replace(ENCODED, decoded)
    .replace(PORTAL, (m, scheme, h, rest) => scheme + host(h) + rest)
    .replace(QUERY, '$1***')
    .replace(MAC, '$1:**:**:**')
    .replace(USERINFO, '//***:***@')
    .replace(XTREAM, (m, scheme, h, kind) => scheme + host(h) + '/' + kind + '/***/***/')
    // The short form looks like plenty of ordinary links, so only one that looks like a stream: a port
    // on the server (IPTV panels nearly always have one) or a stream file at the end.
    .replace(SHORT, (m, scheme, h, id) => KEEP.test(h) || !(/:\d+$/.test(h) || /\.(ts|m3u8|mp4|mkv|avi)$/i.test(id)) ? m : scheme + host(h) + '/***/***/' + id)
    .replace(HELPERX, helperPath)
    .replace(CTL, '$1***$2')
    .replace(NETERR, (m, code, h, port) => KEEP.test(h) ? m : code + ' <server>' + (port || ''))
    .replace(CERT, (m, a, h, b) => KEEP.test(h) ? m : a + '<server>' + b)
    .replace(ALT, (m, a, h) => KEEP.test(h.replace(/^\*\./, '')) ? m : a + ':<server>');
  // A home-network address on its own (the TV's, a phone's) leaves a report too (issue #261); one in a link stays.
  return opt && opt.addresses ? out.replace(IPV4, (m, pre, ip) => HOME.test(ip) ? pre + '<home address>' : KEEP.test(ip) || DNS.test(ip) || /^(0\.|169\.254\.|255\.)/.test(ip) ? m : pre + '<address>') : out;
}
