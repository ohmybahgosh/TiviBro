/* The elliptic curves the helper offers when it fetches over HTTPS (discussion #500: guides from epgshare01 and
   epg.pw, TheTVDB and ibb.co failed with "wrong curve" on a webOS 6 TV).  Node before 10 offers only P-256 unless
   told otherwise, so a server whose certificate or key exchange uses P-384 or X25519 fails the handshake.  Node 8.6
   and newer (webOS 5 and 6 have 8.12) take 'auto': OpenSSL's whole list.  Node 10 and newer already use 'auto', and
   Node 0.12 and 4 (webOS 3 and 4) take one curve only, so both are left as they are. */
'use strict';
function apply(tls, version) {
  var v = String(version || '').replace(/^v/, '').split('.').map(Number);
  if (!(v[0] === 8 && v[1] >= 6) && v[0] !== 9) return false;
  try { tls.DEFAULT_ECDH_CURVE = 'auto'; return true; } catch (e) { return false; }
}
module.exports = { apply: apply };
