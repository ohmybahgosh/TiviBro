/* Clean-up rules that stay with a playlist (Compare playlists, discussion #301): which countries to keep, and
   whether adult groups, divider groups, extra copies of a channel, radio, channels that haven't played lately
   and groups left empty are hidden.  Smart clean-up hides once; these run again every time the playlist loads,
   so new junk from the provider stays out and a channel the provider fixes comes back.
     p.rules = { cc: ['us', 'uk'] (countries kept; none: all), noCc (also hide groups of no country), adult,
                 dividers, dupes, radio, failing, empty }
   They hide through the same marks as everything else (edits.hiddenGroups and hiddenChannels), so every list,
   the guide, the phone app and the web editor already respect them.  Each hide a rule made is noted
   (edits.ruleHidG, ruleHid), so it is the rules that take it back when it no longer applies, and a hide you
   made yourself is never touched.  Showing a rule's hide by hand keeps it shown for good (ruleKeepG, ruleKeep).
   Shared by the TV (Library.set and setOther) and the web editor (counts before saving; copied there by the
   build).  ES5: old TVs run it. */
var PlRules = (function () {
  'use strict';
  var ADULT_RE = /\b(?:adults?(?!\s*swim)|xxx|porn\w*|erotic\w*|playboy|hustler|brazzers)\b|\b18\s*\+/i;
  var RADIO_RE = /\b(?:radio|radios|rádio|rádios|rádió|radyo|радио)\b(?!-)/i;      // not "Radio-Canada", a TV channel
  var NAMES = { cc: 'Countries you don\'t watch', adult: 'Adult', dividers: 'Dividers and placeholders', dupes: 'Same channel more than once', radio: 'Radio', failing: 'Not playing lately', empty: 'Groups left empty' };

  function any(r) { return !!r && !!(r.cc && r.cc.length || r.adult || r.dividers || r.dupes || r.radio || r.failing || r.empty); }

  /* What the rules hide in one playlist's lists: { groups: { id: rule }, chans: { key: rule }, counts: { rule: n } }.
     data: that playlist's { groups, channels } (keys as they are in memory).  failing(ch): DeadList's mark. */
  function plan(rules, data, failing) {
    var out = { groups: {}, chans: {}, counts: {} };
    if (!any(rules) || !data || !data.groups) return out;
    var groups = data.groups, chans = data.channels || [], t = typeof Tidy !== 'undefined' ? Tidy.make({ groups: groups, channels: chans }) : null;
    function hideG(g, why) { if (out.groups[g.id]) return; out.groups[g.id] = why; out.counts[why] = (out.counts[why] || 0) + 1; }
    function hideC(c, why) { if (out.chans[c.k] || out.groups[c.g]) return; out.chans[c.k] = why; out.counts[why] = (out.counts[why] || 0) + 1; }
    if (rules.cc && rules.cc.length && t) {
      var keep = {}, cm = t.countryMap();
      rules.cc.forEach(function (c) { keep[String(c).toUpperCase()] = 1; });          // Tidy's codes: 'US', 'UK'
      groups.forEach(function (g) { var p = cm[g.id]; if (p ? !keep[String(p).toUpperCase()] : rules.noCc) hideG(g, 'cc'); });
    }
    if (rules.adult) groups.forEach(function (g) { if (ADULT_RE.test(g.name || '')) hideG(g, 'adult'); });
    if (rules.dividers && t) t.dividers().forEach(function (g) { hideG(g, 'dividers'); });
    if (rules.radio) {
      groups.forEach(function (g) { if (RADIO_RE.test(g.name || '')) hideG(g, 'radio'); });
      chans.forEach(function (c) { if (c.radio || RADIO_RE.test(c.n || '')) hideC(c, 'radio'); });
    }
    if (rules.failing && failing) chans.forEach(function (c) { if (failing(c)) hideC(c, 'failing'); });
    // The best copy kept (Tidy's ranking: quality, then catch-up, then number), the rest hidden.
    if (rules.dupes && t) t.dupes({ skip: function (c) { return !!out.groups[c.g] || !!out.chans[c.k]; } }).forEach(function (s) {
      s.items.forEach(function (c) { if (c.k !== s.keep) hideC(c, 'dupes'); });
    });
    if (rules.empty) {
      var left = {};
      chans.forEach(function (c) { if (!out.groups[c.g] && !out.chans[c.k]) left[c.g] = 1; });
      groups.forEach(function (g) { if (!left[g.id] && !out.groups[g.id]) hideG(g, 'empty'); });
    }
    return out;
  }

  /* The plan carried into the edits.  Hides a rule made before and no longer wanted are taken back; one you showed
     yourself since is remembered as kept; your own hides are never touched.  Returns { hid, shown, kept } counts
     (0s: nothing changed).  E: the edits in memory; the maps hold keys as they are in memory. */
  function carry(pl, E) {
    var res = { hid: 0, shown: 0, kept: 0 };
    [['hiddenGroups', 'ruleHidG', 'ruleKeepG', 'groups'], ['hiddenChannels', 'ruleHid', 'ruleKeep', 'chans']].forEach(function (m) {
      var hid = E[m[0]] || (E[m[0]] = {}), by = E[m[1]] || (E[m[1]] = {}), keep = E[m[2]] || (E[m[2]] = {}), want = pl[m[3]], k;
      for (k in by) {
        if (!Object.prototype.hasOwnProperty.call(by, k) || !(k in pl.mine)) continue;     // another playlist's
        if (!hid[k]) { keep[k] = 1; delete by[k]; res.kept++; continue; }                     // shown by hand since
        if (!want[k]) { delete hid[k]; delete by[k]; res.shown++; }                            // no longer wanted
      }
      for (k in want) {
        if (!Object.prototype.hasOwnProperty.call(want, k) || keep[k] || hid[k]) continue;
        hid[k] = 1; by[k] = want[k]; res.hid++;
      }
    });
    return res;
  }

  /* On the TV: the playlist's rules run over its freshly loaded lists, before they're shown.  pid: the playlist's
     id ('' or its own id for the first one).  Saves the edits when anything changed. */
  function apply(p, data, always) {
    if (!p || typeof Store === 'undefined' || !Store.edits || !data || !data.groups) return null;
    // No rules and none of their hides left: nothing to do (the usual case, kept cheap on every load).
    if (!any(p.rules) && !always && !hasHides(Store.edits)) return null;
    var t0 = Date.now(), pl = plan(p.rules, data, typeof DeadList !== 'undefined' ? DeadList.marked : null), mine = {};
    data.groups.forEach(function (g) { mine[g.id] = 1; });
    (data.channels || []).forEach(function (c) { mine[c.k] = 1; });
    pl.mine = mine;
    var res = carry(pl, Store.edits);
    if (res.hid || res.shown || res.kept) {
      Store.saveEdits();
      if (typeof Log !== 'undefined') Log.info('app', 'Clean-up rules for ' + (p.name || 'a playlist') + ': ' + res.hid + ' hidden, ' + res.shown + ' shown again, ' + res.kept + ' kept by hand (' + (Date.now() - t0) + ' ms)');
    }
    return res;
  }

  function hasHides(E) { var k; for (k in E.ruleHid || {}) return true; for (k in E.ruleHidG || {}) return true; return false; }

  return { plan: plan, carry: carry, apply: apply, any: any, NAMES: NAMES, ADULT_RE: ADULT_RE };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PlRules;
