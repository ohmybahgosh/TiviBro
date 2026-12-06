/* The demo playlist (the TV's first screen > Try the demo playlist): six made-up channels for people without a
   provider yet, and for app store reviewers.  Their pictures are TiviBro's own (scripts/demo/make-demo-site.sh,
   served from tivibro.app/demo/): ten six-second pieces per channel, played round and round here as live HLS, and a
   guide of made-up programmes that rolls with the clock.  Nothing is stored and nothing about the viewer is kept.

     GET /demo/playlist.m3u     the playlist (M3U, its guide address in url-tvg)
     GET /demo/<channel>.m3u8   one channel, live: the last five pieces, numbered by the clock
     GET /demo/guide.xml        XMLTV: twelve hours back to a day and a half ahead */

const SITE = 'https://tivibro.app/demo/';
const SEG = 6, COUNT = 10, WINDOW = 5;
// id, name in the list, group, and the programmes it shows (title, description), each half an hour or an hour.
const CHANNELS = [
  { id: 'news', name: 'Demo News', group: 'News', slot: 30, shows: [
    ['Morning Desk', 'The day\'s top stories, the weather and the traffic, in half an hour.'],
    ['World Tonight', 'What happened around the world today, with reporters on the ground.'],
    ['The Debate Room', 'Two sides, one table, and a moderator who keeps time.'],
    ['Market Watch', 'Prices, trends and what they mean for your money.']] },
  { id: 'sports', name: 'Demo Sports', group: 'Sports', slot: 60, shows: [
    ['Match Day Live', 'Two rival teams meet in a game that decides the top of the table.'],
    ['The Highlight Reel', 'Every goal, basket and touchdown from the weekend.'],
    ['Training Ground', 'How professionals prepare, from the gym to the pitch.']] },
  { id: 'movies', name: 'Demo Movies', group: 'Movies', slot: 60, shows: [
    ['Copper Canyon', 'A retired marshal rides out for one last job in the canyon country.'],
    ['Midnight Express Lane', 'A delivery driver gets one wrong package and one very long night.'],
    ['The Lighthouse Keeper', 'A storm, a missing boat and a keeper who won\'t leave his post.']] },
  { id: 'kids', name: 'Demo Kids', group: 'Kids', slot: 30, shows: [
    ['Little Explorers', 'Three friends find something new in their own back garden.'],
    ['Paper Planes', 'Folding, flying and racing planes made from a single sheet.'],
    ['Toon Express', 'Short cartoons back to back.']] },
  { id: 'docs', name: 'Demo Documentary', group: 'Documentary', slot: 60, shows: [
    ['Iron Orchard', 'An old mining town that learned to grow apples.'],
    ['Deep Blue', 'Life at the bottom of the ocean, filmed for the first time.'],
    ['Built to Last', 'The bridges, towers and tunnels that outlived their builders.']] },
  { id: 'music', name: 'Demo Music', group: 'Music', slot: 30, shows: [
    ['Retro Reels', 'Music videos from the decades that gave us the cassette.'],
    ['Studio Sessions', 'Bands play live in the studio, no second takes.'],
    ['Late Night Mix', 'Something calm for the end of the day.']] }
];
const HEAD = { 'Access-Control-Allow-Origin': '*' };

function reply(body, type, maxAge) {
  return new Response(body, { headers: Object.assign({ 'Content-Type': type, 'Cache-Control': 'public, max-age=' + maxAge }, HEAD) });
}

// The playlist, pointing at this relay for the channels and the guide.
function playlist(base, site) {
  const lines = ['#EXTM3U url-tvg="' + base + '/demo/guide.xml"'];
  CHANNELS.forEach((c, i) => {
    lines.push('#EXTINF:-1 tvg-id="' + c.id + '.demo" tvg-chno="' + (i + 1) + '" tvg-logo="' + site + 'logos/' + c.id + '.png" group-title="' + c.group + '",' + c.name);
    lines.push(base + '/demo/' + c.id + '.m3u8');
  });
  return lines.join('\n') + '\n';
}

/* One channel as live HLS: piece number n is the clock in six-second steps, so every viewer sees the same moment;
   its file is n modulo ten.  Each time the loop starts again the timestamps go back, so a discontinuity is marked
   there; the discontinuity sequence counts the ones before the first piece listed, and the first piece's own when
   it starts a loop (its mark is left out, as the spec allows). */
function channel(id, now, site) {
  const n = Math.floor(now / 1000 / SEG), first = n - WINDOW + 1;
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:' + (SEG + 1), '#EXT-X-MEDIA-SEQUENCE:' + first,
    '#EXT-X-DISCONTINUITY-SEQUENCE:' + Math.floor(first / COUNT)];
  for (let s = first; s <= n; s++) {
    if (s % COUNT === 0 && s !== first) lines.push('#EXT-X-DISCONTINUITY');
    lines.push('#EXTINF:' + SEG + '.000,', (site || SITE) + id + '/' + (s % COUNT) + '.ts');
  }
  return lines.join('\n') + '\n';
}

// XMLTV time: 20261206143000 +0000.
function xt(ms) { return new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000'; }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* The guide: each channel's programmes in turn, its slot long, from twelve hours ago to thirty-six ahead.  The
   programme at a time depends only on the time, so the guide is the same on every TV and every fetch. */
function guide(now, site) {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<tv generator-info-name="TiviBro demo">'];
  CHANNELS.forEach((c) => out.push('  <channel id="' + c.id + '.demo"><display-name>' + esc(c.name) + '</display-name><icon src="' + (site || SITE) + 'logos/' + c.id + '.png"/></channel>'));
  CHANNELS.forEach((c, ci) => {
    const len = c.slot * 60000, from = Math.floor((now - 12 * 3600e3) / len) * len, to = now + 36 * 3600e3;
    for (let t = from; t < to; t += len) {
      const k = Math.floor(t / len) + ci, s = c.shows[((k % c.shows.length) + c.shows.length) % c.shows.length];
      out.push('  <programme start="' + xt(t) + '" stop="' + xt(t + len) + '" channel="' + c.id + '.demo"><title>' + esc(s[0]) + '</title><desc>' + esc(s[1]) + '</desc><category>' + esc(c.group) + '</category></programme>');
    }
  });
  out.push('</tv>');
  return out.join('\n') + '\n';
}

// The routes above; null when the path isn't one of them.  site: where the pieces are (a local copy in tests).
export function demo(url, now, site) {
  const p = url.pathname, base = url.origin;
  site = site || SITE;
  if (p === '/demo/playlist.m3u') return reply(playlist(base, site), 'audio/x-mpegurl; charset=utf-8', 3600);
  if (p === '/demo/guide.xml') return reply(guide(now, site), 'application/xml; charset=utf-8', 600);
  const m = /^\/demo\/([a-z]{1,12})\.m3u8$/.exec(p);
  if (m && CHANNELS.some((c) => c.id === m[1])) return reply(channel(m[1], now, site), 'application/vnd.apple.mpegurl', 2);
  return null;
}

export const _test = { channel, guide, playlist, CHANNELS };
