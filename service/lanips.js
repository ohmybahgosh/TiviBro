/* This TV's addresses on the home network, the one a phone can most likely reach first: the QR codes (pairing,
   companion.js; the web editor, editor.js) carry only the first.  A TV can have more than its Wi-Fi or Ethernet: Wi-Fi
   Direct for screen sharing, a VPN, a container's bridge, an adapter that got no address from the router.  Those are
   kept, last, in case one of them is the way after all. */
'use strict';
var os = require('os');
var SIDE = /^(p2p|ap\d|uap|swlan|tun|tap|ppp|wg|utun|ipsec|tailscale|zt|docker|br-|virbr|veth|dummy|rmnet|ccmni|bt-)/i;

// 0 an ordinary card, 1 a side network (by its name, or Wi-Fi Direct's own range), 2 an address nobody gave out.
function rank(name, ip) { return /^169\.254\./.test(ip) ? 2 : SIDE.test(name) || /^192\.168\.49\./.test(ip) ? 1 : 0; }

// Every IPv4 address but this TV's own loopback, as { ip, mac, ifname }.
function list() {
  var out = [], ifs = os.networkInterfaces();
  Object.keys(ifs).forEach(function (n) {
    (ifs[n] || []).forEach(function (a) { if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push({ ip: a.address, mac: a.mac || '', ifname: n }); });
  });
  // The system's own order within a rank (an old Node's sort doesn't keep it).
  return [0, 1, 2].reduce(function (l, r) { return l.concat(out.filter(function (x) { return rank(x.ifname, x.ip) === r; })); }, []);
}

module.exports = { list: list };
