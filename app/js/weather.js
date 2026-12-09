/* Weather by the clock (Settings > Appearance > Clock and info panel > Weather by the clock): the temperature and a
   small picture of the sky beside TiviBro's clock and the screensaver's.  From Open-Meteo (open-meteo.com: free, no
   key, CC BY 4.0), for a place you pick by name (its own place search); nothing else about the TV is sent, only the
   place's latitude and longitude.  Looked up again every 20 minutes while it's shown, never when it's off.
     Weather.on(saver)       shown by TiviBro's clock, or [saver] the screensaver's (a place set and the switch on)
     Weather.now()           { temp: '34°', sky: 'rain', words: 'Rain' } or null before the first answer
     Weather.html(cls, saver) the clock's piece of markup (an icon and the temperature), '' when there is none
     Weather.search(name)    Promise of places [{ name, area, country, lat, lon }]
     Weather.refresh(force)  looks again when it's due (force: now, after the place or units change)
     Weather.onChange(fn)    told when a new answer comes */
var Weather = (function () {
  'use strict';
  var EVERY = 20 * 60000, last = null, at = 0, tried = 0, busy = null, fns = [];
  function S() { return (typeof Store !== 'undefined' && Store.settings) || {}; }
  function T(x, v) { return typeof I18n !== 'undefined' ? I18n.t(x, v) : x; }
  function place() { var p = S().weatherPlace; return p && isFinite(p.lat) && isFinite(p.lon) ? p : null; }
  /* Shown by TiviBro's clock (Weather by the clock), or by the screensaver's ([saver]: Settings > Appearance >
     Screensaver > Weather on the screensaver, which follows the clock's switch until it's set). */
  function on(saver) {
    if (!place()) return false;
    var s = S();
    return saver ? (s.saverWeather != null ? !!s.saverWeather : !!s.weather) : !!s.weather;
  }
  /* Fahrenheit where the TV's region uses it (the US and a few others), else Celsius, unless Settings says. */
  function unit() {
    var u = S().weatherUnit;
    if (u === 'f' || u === 'c') return u;
    var loc = ''; try { loc = (typeof U !== 'undefined' && U.tvLocale ? U.tvLocale() : navigator.language) || ''; } catch (e) {}
    return /-(US|LR|MM|BS|BZ|KY|PW)$/i.test(loc) ? 'f' : 'c';
  }
  // WMO weather codes (Open-Meteo's weather_code) as one of seven skies, with words for each.
  function skyOf(code, day) {
    if (code === 0 || code === 1) return day ? 'sun' : 'moon';
    if (code === 2) return day ? 'partly' : 'partlynight';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'rain';
  }
  var WORDS = { sun: 'Clear', moon: 'Clear', partly: 'Partly cloudy', partlynight: 'Partly cloudy', cloud: 'Cloudy', fog: 'Fog', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorms' };
  // Line icons on a 24 grid, drawn in the text colour.
  var ICONS = {
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"/>',
    partly: '<path d="M9 4v1.5M3.5 9.5H5M5.1 5.6l1 1M12.9 5.6l-1 1"/><path d="M6.4 11.5a3.5 3.5 0 0 1 6.3-2.6"/><path d="M8 19h9a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.3A2.9 2.9 0 0 0 8 19z"/>',
    partlynight: '<path d="M12.5 8.5A4 4 0 0 1 6 5.5a4 4 0 1 0 6.5 3z"/><path d="M8 19h9a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.3A2.9 2.9 0 0 0 8 19z"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18z"/>',
    fog: '<path d="M7 13h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 13z"/><path d="M4 17h16M6 20.5h12"/>',
    rain: '<path d="M7 14h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 14z"/><path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3"/>',
    snow: '<path d="M7 14h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01M10 21.5h.01M14 21.5h.01"/>',
    storm: '<path d="M7 14h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 14z"/><path d="M12.5 14l-2.5 4h3.5L11 22"/>'
  };
  function now(saver) { return last && on(saver) ? last : null; }
  function html(cls, saver) {
    var w = now(saver); if (!w) return '';
    return '<span class="wx' + (cls ? ' ' + cls : '') + '"><svg viewBox="0 0 24 24" class="wx-ico" aria-hidden="true">' + (ICONS[w.sky] || '') + '</svg><span class="wx-t">' + w.temp + '</span></span>';
  }
  function tell() { fns.forEach(function (f) { try { f(last); } catch (e) {} }); }
  function onChange(fn) { fns.push(fn); }
  /* The current temperature and sky at the place set: asked by the clocks as they tick (TiviBro's every 15 seconds,
     the screensaver's every second), so it goes out once per 20 minutes at most (a failed try waits 5) unless forced. */
  function refresh(force, saver) {
    if (!on(saver) && !on(!saver)) { if (last) { last = null; tell(); } return Promise.resolve(null); }
    if (!on(saver)) return Promise.resolve(last);
    if (busy) return busy;
    if (!force && Date.now() - (last ? at : tried) < (last ? EVERY : 5 * 60000)) return Promise.resolve(last);
    tried = Date.now();
    var p = place(), u = unit();
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + (+p.lat).toFixed(3) + '&longitude=' + (+p.lon).toFixed(3) +
      '&current=temperature_2m,weather_code,is_day&temperature_unit=' + (u === 'f' ? 'fahrenheit' : 'celsius');
    busy = fetch(url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('Open-Meteo said ' + r.status); return r.json(); }).then(function (j) {
      busy = null;
      var c = j && j.current; if (!c || !isFinite(c.temperature_2m)) throw new Error('no current weather in the answer');
      var sky = skyOf(+c.weather_code, c.is_day !== 0);
      last = { temp: Math.round(c.temperature_2m) + '°', sky: sky, words: T(WORDS[sky]), unit: u };
      at = Date.now(); tell();
      return last;
    }, function (e) {
      busy = null;
      if (typeof Log !== 'undefined') Log.info('app', 'Weather: ' + (e && e.message || e));
      return last;
    });
    return busy;
  }
  // Places by name (Open-Meteo's place search), in the TV's language where it has one.
  function search(name) {
    var lang = 'en'; try { lang = (typeof I18n !== 'undefined' && I18n.lang ? I18n.lang() : 'en').slice(0, 2); } catch (e) {}
    var url = 'https://geocoding-api.open-meteo.com/v1/search?count=8&format=json&language=' + encodeURIComponent(lang) + '&name=' + encodeURIComponent(String(name || '').trim());
    return fetch(url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('Open-Meteo said ' + r.status); return r.json(); }).then(function (j) {
      return ((j && j.results) || []).map(function (x) { return { name: x.name, area: x.admin1 || '', country: x.country || '', lat: x.latitude, lon: x.longitude }; });
    });
  }
  return { on: on, now: now, html: html, search: search, refresh: refresh, onChange: onChange, unit: unit, ICONS: ICONS };
})();
