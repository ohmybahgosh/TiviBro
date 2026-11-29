/* Blu-ray picture subtitles (PGS, Matroska's S_HDMV/PGS): each subtitle is a small picture, not text, so the
   TV's <video> and TiviBro's text overlay can't show them.  mkvsubs.js (or the helper's pass, subscan.js) hands
   each block over as base64 behind TAG, embedsubs.js keeps it like a line, and when it's due this decodes it and
   draws it on a canvas over the picture.

   A block is one "display set": segments of type (1 byte), size (2) and data.
     0x16 PCS  the frame size, and which objects go where (none: the screen is cleared)
     0x17 WDS  the windows (not needed to draw)
     0x14 PDS  the palette: entries of index, Y, Cr, Cb, alpha
     0x15 ODS  an object's picture: width, height and run-length coded pixels (in one or several parts)
     0x80 END
   A set that only changes the palette of a picture shown before (a fade) has no ODS: it is left out, and the
   picture before stays.  Decoded colours use BT.709 for HD frames and BT.601 below 600 lines, limited range.
   Plain ES5 for webOS 4. */
var Pgs = (function () {
  'use strict';
  var TAG = '\u0001PGS:';
  function is(text) { return typeof text === 'string' && text.indexOf(TAG) === 0; }
  function bytes(b64) {
    var s = atob(b64), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function u16(b, i) { return (b[i] << 8) | b[i + 1]; }

  // The palette as RGBA, from limited-range YCrCb.
  function palette(entries, hd) {
    var pal = {};
    var kr = hd ? 1.5748 : 1.402, kgCr = hd ? 0.4681 : 0.714136, kgCb = hd ? 0.1873 : 0.344136, kb = hd ? 1.8556 : 1.772;
    entries.forEach(function (e) {
      var y = (e.y - 16) * 255 / 219, cr = (e.cr - 128) * 255 / 224, cb = (e.cb - 128) * 255 / 224;
      var c = function (v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v); };
      pal[e.id] = [c(y + kr * cr), c(y - kgCr * cr - kgCb * cb), c(y + kb * cb), e.a];
    });
    return pal;
  }

  /* The run-length pixels of an object: a non-zero byte is one pixel of that colour; 0 then a flag byte gives a
     run (of colour 0, or of the colour that follows) of 6 or 14 bits, and 0 0 ends a line. */
  function rle(data, w, h, pal) {
    var px = new Uint8ClampedArray(w * h * 4), i = 0, x = 0, y = 0;
    function put(col, n) {
      var c = pal[col];
      for (var k = 0; k < n && x < w; k++, x++) {
        if (!c || !c[3]) continue;
        var o = (y * w + x) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = c[3];
      }
    }
    while (i < data.length && y < h) {
      var b = data[i++];
      if (b) { put(b, 1); continue; }
      var f = data[i++];
      if (f === 0) { x = 0; y++; continue; }
      var n = f & 0x3f;
      if (f & 0x40) n = (n << 8) | data[i++];
      put(f & 0x80 ? data[i++] : 0, n);
    }
    return px;
  }

  /* One display set from its base64: { w, h, objects: [{ x, y, w, h, px }] } (no objects: clear the screen), or
     null when it can't be drawn on its own (a palette-only update, a broken set). */
  function decode(b64) {
    var b;
    try { b = bytes(b64); } catch (e) { return null; }
    var pcs = null, pdsList = [], ods = {}, i = 0;
    while (i + 3 <= b.length) {
      var type = b[i], size = u16(b, i + 1), d = i + 3, end = d + size;
      if (end > b.length) break;
      if (type === 0x16 && size >= 11) {
        pcs = { w: u16(b, d), h: u16(b, d + 2), objects: [] };
        var n = b[d + 10], p = d + 11;
        for (var k = 0; k < n && p + 8 <= end; k++) {
          var cropped = b[p + 3] & 0x80;
          pcs.objects.push({ id: u16(b, p), x: u16(b, p + 4), y: u16(b, p + 6) });
          p += cropped ? 16 : 8;
        }
      } else if (type === 0x14 && size >= 2) {
        for (var q = d + 2; q + 5 <= end; q += 5) pdsList.push({ id: b[q], y: b[q + 1], cr: b[q + 2], cb: b[q + 3], a: b[q + 4] });
      } else if (type === 0x15 && size >= 4) {
        var id = u16(b, d), seq = b[d + 3], o = ods[id];
        if (seq & 0x80) {        // the first part: its size and the start of the pixels
          o = ods[id] = { w: u16(b, d + 7), h: u16(b, d + 9), parts: [b.subarray(d + 11, end)] };
        } else if (o) o.parts.push(b.subarray(d + 4, end));
      }
      i = end;
    }
    if (!pcs) return null;
    if (!pcs.objects.length) return { w: pcs.w, h: pcs.h, objects: [] };
    if (!pdsList.length) return null;
    var pal = palette(pdsList, pcs.h >= 600), out = { w: pcs.w, h: pcs.h, objects: [] };
    for (var j = 0; j < pcs.objects.length; j++) {
      var ob = pcs.objects[j], od = ods[ob.id];
      if (!od || !od.w || !od.h) return null;
      var len = 0; od.parts.forEach(function (x) { len += x.length; });
      var all = new Uint8Array(len), at = 0; od.parts.forEach(function (x) { all.set(x, at); at += x.length; });
      out.objects.push({ x: ob.x, y: ob.y, w: od.w, h: od.h, px: rle(all, od.w, od.h, pal) });
    }
    return out;
  }

  /* Draws a decoded set on the canvas (sized to its frame; CSS fits it over the picture), or clears it. */
  function draw(canvas, set) {
    if (!canvas) return;
    if (!set || !set.objects.length) { var c0 = canvas.getContext('2d'); c0.clearRect(0, 0, canvas.width, canvas.height); canvas.style.display = 'none'; return; }
    if (canvas.width !== set.w || canvas.height !== set.h) { canvas.width = set.w; canvas.height = set.h; }
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    set.objects.forEach(function (o) {
      var img = ctx.createImageData(o.w, o.h);
      img.data.set(o.px);
      ctx.putImageData(img, o.x, o.y);
    });
    canvas.style.display = '';
  }

  return { TAG: TAG, is: is, decode: decode, draw: draw };
})();
if (typeof module !== 'undefined') module.exports = Pgs;
