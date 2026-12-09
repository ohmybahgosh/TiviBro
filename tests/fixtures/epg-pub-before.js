/* The public guide's channel picking as it was before it went in slices (app/js/epg.js at 4983ad17: missing,
   sportsChannels and the helpers they use), kept so tests/unit/guide-pub-prep.test.js can check the new code gives the
   same result.  CI checks out only the newest commit, so the test can't read the old file from git.  Don't edit. */
function given(ch) { return doubt[ch.k] ? '' : ch.epg || ''; }
function P() { return Store.playlist; }
function PL(ch) { return Store.plOf ? Store.plOf(ch) : P(); }
function shortAllowed(ch) { var p = ch ? PL(ch) : P(); return (p.type === 'xtream' || p.type === 'stalker') && p.providerEpg === 'short'; }
function handId(ch) { var m = Store.edits.epgMap && Store.edits.epgMap[ch.k]; return m && !PUB_ID.test(m) ? m : ''; }
function missing() {
    var map = Store.edits.epgMap || {}, ev = typeof Events !== 'undefined', first = PubEpg.conf(P()).on;
    return Library.data.channels.filter(function (ch) {
      // A guide channel you picked: left alone while it has something from now on.
      if (map[ch.k] && !PUB_ID.test(map[ch.k]) && live(map[ch.k])) return false;
      if (Library.noGuide(ch)) return false;                    // no guide wanted
      if (ch.p && !PubEpg.conf(PL(ch)).on) return false;        // its playlist has public fill-in off
      if (!ch.p && !first) return false;
      var id = handId(ch) || own(ch, matched[ch.k] || given(ch));
      if (id && live(id)) return false;
      // Per-channel provider guides can't be checked ahead, except for app channels (Pluto TV), whose
      // own guide is the better one anyway.
      if (ch.epg && shortAllowed(ch) && !(PubEpg.appId && PubEpg.appId(ch.epg))) return false;
      if (ev && Events.of(ch)) return false;
      return true;
    });
  }
function sportsChannels(miss) {
    if (!Net.active || !PubEpg.isSports) return [];
    var map = Store.edits.epgMap || {}, ev = typeof Events !== 'undefined', inMiss = {}, out = [], gs = {};
    miss.forEach(function (ch) { inMiss[ch.k] = 1; });
    Library.data.channels.forEach(function (ch) {
      if (inMiss[ch.k] || (map[ch.k] && !PUB_ID.test(map[ch.k])) || Library.noGuide(ch)) return;
      if (!PubEpg.sportsOn(ch.p ? PL(ch) : P()) || (ev && Events.of(ch))) return;
      if (!(ch.g in gs)) gs[ch.g] = PubEpg.isSports('', Library.groupName(ch.g));       // once per group (big playlists)
      if (gs[ch.g] || PubEpg.isSports(ch.n, '')) out.push(ch);
    });
    return out.length > 2000 ? pubPick(out).slice(0, 2000) : out;
  }
