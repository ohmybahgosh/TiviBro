/* The screensaver's moving pictures (saver.js), drawn by the TV's graphics chip with WebGL: Earth at night, the
   sunrise over the Earth, the northern lights, a nebula, the colours behind the glass look and the glow behind your
   teams.  Each is one small program run for every pixel of a canvas a third to a half of the screen's size, scaled
   up (the pictures are soft, so it doesn't show, and the TV keeps up); when frames come too slowly the canvas gets
   smaller again.  At most 30 frames a second.  The Earth looks use NASA's Blue Marble and Black Marble maps (public
   domain), shipped in app/img/saver.

   SaverFx.start(host, scene, opts) puts the canvas in host and runs; opts.frame(t) is called on every frame (t in
   seconds) for whatever else moves, opts.fail() if WebGL gives up, opts.colors [[r,g,b] x3] for the teams' glow.
   It gives { stop() }.  With no scene (or no WebGL) only opts.frame runs.  SaverFx.ok() says whether WebGL works.
   Plain ES5 for webOS 4. */
var SaverFx = (function () {
  'use strict';

  /* ---------- the programs (GLSL ES 1.0, for WebGL 1) ---------- */
  var PRE = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'uniform vec2 res; uniform float t; uniform sampler2D tex0; uniform sampler2D tex1;',
    'uniform vec3 cen, sun, c0, c1, c2; uniform float R, spin, tilt, fov;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}',
    // A touch of noise below one step of 8-bit colour, so slow gradients don't show bands (rings round a glow).
    'vec3 dither(vec3 c){return c+(hash(gl_FragCoord.xy+fract(t*1.7)*91.)-.5)/255.;}',
    'float fbm3(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}',
    // Stars in three layers, each twinkling at its own pace (uv in screen heights).
    'vec3 stars(vec2 uv){vec3 c=vec3(0);for(int l=0;l<3;l++){float fl=float(l);vec2 g=uv*(70.+fl*80.);vec2 id=floor(g),f=fract(g)-.5;float h=hash(id+fl*17.);',
    ' if(h>.97){vec2 o=vec2(hash(id+3.),hash(id+7.))-.5;float d=length(f-o*.6);float tw=.65+.35*sin(t*(.8+h*2.)+h*60.);',
    ' c+=mix(vec3(.75,.85,1.),vec3(1.,.85,.7),hash(id+11.))*smoothstep(.16-fl*.03,0.,d)*tw*(h-.97)*40./(1.+fl);}}return c;}'
  ].join('\n');

  /* The Earth as a ray traced ball: day and night maps, a soft line between them, the sea catching the sun, city
     lights on the dark side and the air glowing round the edge.  Where it sits and where the sun is come from the
     scene (cen, R, tilt, fov, sun); spin turns it slowly. */
  var GLOBE = [
    'mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,-s,0.,s,c);}',
    'mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,s,0.,1.,0.,-s,0.,c);}',
    'void main(){vec2 p=(gl_FragCoord.xy-.5*res)/res.y;vec3 ro=vec3(0.,0.,3.2),rd=normalize(vec3(p,-fov));',
    ' vec3 L=normalize(sun),oc=ro-cen;float b=dot(oc,rd),c=dot(oc,oc)-R*R,h=b*b-c;vec3 col=stars(p+vec2(t*.002,0.))*.9;',
    ' float dl=sqrt(max(dot(oc,oc)-b*b,0.));vec3 nq=normalize(ro-b*rd-cen);float side=dot(nq,L);',
    // The space round it: the air glowing at the rim, warmer where the sun is close, and the sun itself.
    ' float a=max(dl-R,0.);col+=vec3(.3,.55,1.)*(exp(-a*22.)*.9+exp(-a*5.)*.12)*(.06+1.5*smoothstep(-.35,.75,side));',
    ' col+=vec3(1.,.55,.25)*exp(-a*30.)*exp(-abs(side)*9.)*.6;float sd=max(dot(rd,L),0.);',
    ' col+=vec3(1.,.8,.6)*(exp(-a*12.)*pow(sd,40.)*2.5+pow(sd,3000.)*6.+pow(sd,200.)*.5);',
    // How much of this pixel the ball covers: its edge blended over two and a half pixels, centred on the edge (the
    // world's size of a pixel at the edge, -b along the ray), so a bright sky against the dark side isn't stepped.
    // Just outside the ball the nearest point of it (nq) stands in for the hit.
    // Blended after the tone curve: before it, the bright sky swamps the mix and the edge still steps.
    ' float pw=max(-b,.05)/(fov*res.y)*2.5,cov=clamp((R-dl)/pw+.5,0.,1.);vec3 fin=1.-exp(-col*1.25);',
    ' if(cov>0.){vec3 n=h>0.?normalize(ro+(-b-sqrt(h))*rd-cen):nq;vec3 nr=ry(spin)*rx(tilt)*n;',
    '  vec2 uv=vec2(atan(nr.x,nr.z)/6.2831853+.5,.5-asin(clamp(nr.y,-1.,1.))/3.14159265);',
    '  vec3 day=texture2D(tex0,uv).rgb,night=texture2D(tex1,uv).rgb;float d=dot(n,L);',
    '  float lit=smoothstep(-.08,.35,d);vec3 dc=pow(day,vec3(1.1))*vec3(1.,.97,.92)*max(d,0.)*1.35;',
    '  float lum=dot(night,vec3(.4,.4,.2));vec3 nc=(vec3(1.,.7,.36)*pow(lum,1.5)*smoothstep(.08,.4,lum)*4.2+night*.03)*(1.-smoothstep(-.22,.06,d));',
    '  float sea=smoothstep(.02,.12,day.b-day.r);float sp=pow(max(dot(reflect(-L,n),-rd),0.),60.)*sea*lit;',
    '  float fr=pow(1.-max(dot(n,-rd),0.),2.6);vec3 g=dc+nc+day*.006+vec3(1.,.9,.75)*sp*.9+vec3(1.,.45,.2)*exp(-abs(d)*18.)*.35;',
    '  g=mix(g,vec3(.35,.6,1.)*(.02+1.4*smoothstep(-.25,.6,d)),fr*.75*smoothstep(-.6,.2,d)+fr*.12);',
    '  fin=mix(fin,1.-exp(-g*1.25),cov);}',
    ' gl_FragColor=vec4(dither(fin),1.);}'
  ].join('\n');

  /* Northern lights over a mountain lake: three ribbons with folds and rays, green at the foot turning violet above,
     two ridgelines and a treeline, all of it mirrored in rippling water. */
  var AURORA = [
    'float rf(float x){float v=0.,a=.5,f=1.;for(int i=0;i<5;i++){float n=1.-abs(noise(vec2(x*f,f*3.1))*2.-1.);v+=a*n*n;f*=2.13;a*=.5;}return v;}',
    'vec3 sky(vec2 p){float y=p.y;vec3 c=mix(vec3(.015,.05,.085),vec3(.003,.008,.025),smoothstep(.28,1.,y));c+=stars(p)*smoothstep(.3,.55,y)*.9;',
    ' for(int i=0;i<3;i++){float fi=float(i);float x=p.x+.12*sin(p.x*1.6+t*.05+fi*2.)+.08*fbm3(vec2(p.x*1.4+fi*3.,t*.03));',
    '  float yc=.52+fi*.06+.14*sin(x*(1.1+fi*.35)+fi*2.4+t*.04)+.07*fbm3(vec2(x*1.6+fi*7.,t*.025))-.03;float dy=y-yc;',
    '  float amp=smoothstep(.16,.42,fbm3(vec2(x*.8+fi*5.,t*.02+fi)))*(1.-fi*.3);',
    '  float rays=(.3+.7*fbm(vec2(x*46.+t*.22+fi*11.,dy*.8-t*.06)))*(.5+.5*noise(vec2(x*7.-t*.15,fi)));',
    '  float a=smoothstep(-.028,.006,dy)*exp(-max(dy,0.)*(5.5-fi*1.2))*rays*amp;',
    '  vec3 g=mix(vec3(.2,1.,.5),vec3(.5,.3,1.),smoothstep(.05,.3,dy));g=mix(g,vec3(1.,.35,.6),smoothstep(.25,.5,dy)*.6);',
    '  c+=g*a*2.3+vec3(.75,1.,.85)*exp(-abs(dy)*140.)*amp*rays*.7+vec3(.1,.7,.4)*exp(-abs(dy)*7.)*.05*amp;}',
    ' float far=.29+.17*rf(p.x*1.1+.3),near=.285+.075*rf(p.x*2.4+5.);',
    ' if(y<far)c=mix(vec3(.015,.035,.05),vec3(.06,.17,.15),smoothstep(far-.12,far,y)*.55)+vec3(.12,.2,.2)*smoothstep(far-.006,far,y)*.3;',
    ' if(y<near)c=vec3(.005,.01,.013)+vec3(.02,.07,.05)*smoothstep(near-.04,near,y)*.5;',
    ' float tr=.3+.018*abs(fract(p.x*70.)-.5)*2.*(.3+.7*noise(vec2(p.x*9.,1.)))+.008*noise(vec2(p.x*4.,4.));if(y<tr)c=vec3(.002,.004,.006);',
    ' return c;}',
    'void main(){vec2 p=gl_FragCoord.xy/res.y;p.x+=t*.004;vec3 c;float w=.285;',
    ' if(p.y>w)c=sky(p);else{float dd=w-p.y;vec2 r=vec2(p.x+sin(p.y*500.+t*1.4)*.0012*(1.+dd*20.)+.0025*(noise(vec2(p.x*25.,p.y*260.-t*.8))-.5),w+dd*1.05);',
    '  c=sky(r)*.6*vec3(.85,.95,1.)*(.8+.2*noise(vec2(p.x*3.,p.y*120.-t*.5)));}',
    ' c=1.-exp(-c*1.5);vec2 v=gl_FragCoord.xy/res-.5;gl_FragColor=vec4(dither(c*(1.-dot(v,v)*.6)),1.);}'
  ].join('\n');

  /* A drifting nebula: warped noise in teal, rose and gold with a bright core, dark dust, and three bright stars. */
  var NEBULA = [
    'void main(){vec2 p=(gl_FragCoord.xy-.5*res)/res.y;p*=1.-mod(t,600.)*.0004;float a=t*.004;p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;',
    ' vec2 s=p*1.3+vec2(.3,.1);vec2 q=vec2(fbm(s+t*.01),fbm(s+5.2));vec2 r=vec2(fbm(s+3.5*q+vec2(1.7,9.2)+t*.012),fbm(s+3.5*q+vec2(8.3,2.8)));',
    ' float f=fbm(s+3.5*r);vec3 c=mix(vec3(.01,.02,.07),vec3(0.,.42,.55),smoothstep(.25,.75,f));',
    ' c=mix(c,vec3(.95,.2,.5),clamp(length(q)*1.1-.45,0.,1.));c=mix(c,vec3(1.,.78,.45),smoothstep(.5,.9,r.x)*.7);',
    ' float core=exp(-length((p-vec2(.28,.06))*vec2(1.,1.6))*2.6);c*=pow(f,1.5)*(2.2+5.*core);c+=vec3(1.,.85,.7)*pow(core,3.)*f*1.2;',
    ' c*=1.-smoothstep(.45,.72,fbm3(s*2.4+r*1.6+11.))*.7;c+=stars(p*1.15)*1.2;',
    ' for(int i=0;i<3;i++){float fi=float(i);vec2 d=p-(vec2(hash(vec2(fi,3.)),hash(vec2(fi,9.)))-.5)*vec2(1.5,.8);',
    '  c+=vec3(.85,.9,1.)*(.000035/dot(d,d)+(exp(-abs(d.y)*1400.)*exp(-abs(d.x)*22.)+exp(-abs(d.x)*1400.)*exp(-abs(d.y)*22.))*.5)*(.6+.4*sin(t*.7+fi*2.))*(1.-fi*.25);}',
    ' c=1.-exp(-c*1.35);vec2 v=gl_FragCoord.xy/res-.5;gl_FragColor=vec4(dither(c*(1.-dot(v,v)*.8)),1.);}'
  ].join('\n');

  /* Soft colour blobs on their own slow paths, blended by distance: behind the glass look. */
  var FLUID = [
    'vec3 fc(float i){return i<.5?vec3(.33,.12,.85):i<1.5?vec3(.05,.45,.95):i<2.5?vec3(1.,.38,.35):i<3.5?vec3(0.,.75,.7):vec3(.95,.25,.65);}',
    'void main(){vec2 p=gl_FragCoord.xy/res.y;vec3 acc=vec3(0.);float ws=0.;',
    ' for(int i=0;i<5;i++){float fi=float(i);vec2 k=vec2(.9+.75*sin(t*.11+fi*1.7)+.2*sin(t*.07*fi),.5+.38*cos(t*.09+fi*2.3));',
    '  float d=length(p-k),w=exp(-d*d*6.5);acc+=fc(fi)*w;ws+=w;}',
    ' vec3 c=mix(vec3(.02,.015,.06),acc/(ws+.08)*.85,smoothstep(0.,.7,ws))+.04*fbm3(p*3.+t*.05);',
    ' vec2 v=gl_FragCoord.xy/res-.5;gl_FragColor=vec4(dither(c*(1.-dot(v,v)*.5)),1.);}'
  ].join('\n');

  /* Deep navy with three team colours (c0, c1, c2) glowing slowly behind the scores. */
  var GLOW = [
    'void main(){vec2 p=gl_FragCoord.xy/res.y;vec3 c=vec3(.015,.025,.06);',
    ' for(int i=0;i<3;i++){float fi=float(i);vec3 k=i==0?c0:i==1?c1:c2;vec2 o=vec2(.4+fi*.6+.25*sin(t*.08+fi*2.),.55+.3*cos(t*.06+fi*1.4));',
    '  float d=length(p-o);c+=k*exp(-d*d*4.)*.35;}',
    ' c+=.02*fbm3(p*2.5+t*.03);vec2 v=gl_FragCoord.xy/res-.5;gl_FragColor=vec4(dither(c*(1.-dot(v,v)*.8)),1.);}'
  ].join('\n');

  var TEX = ['img/saver/earth-day.jpg', 'img/saver/earth-night.jpg'];
  /* Each scene: its program, its maps, and its fixed settings. */
  var SCENES = {
    globe: { src: GLOBE, tex: TEX, u: { cen: [.62, -.02, 0], R: 1.12, tilt: .42, fov: 1.6, sun: [1, .35, -.75] }, spin: function (t) { return -1.25 + t * .004; } },
    horizon: { src: GLOBE, tex: TEX, u: { cen: [0, -4.15, -1.2], R: 4, tilt: 1.05, fov: 1.5, sun: [-.22, -.075, -1.5] }, spin: function (t) { return -.2 + t * .002; } },
    glass: { src: FLUID },
    teams: { src: GLOW, u: { c0: [.78, .06, .18], c1: [0, .32, .72], c2: [.05, .45, .75] } }
  };
  /* The northern lights and the nebula are too heavy for a TV's graphics chip (17 and 24 frames a second on a C2
     at 960x540, Nov 29): scripts/saver-loops.js draws them here at full size into seamless video loops, which the
     looks play as video (saver.js, saverclips.js).  Kept apart from SCENES: never drawn live. */
  var LOOPS = { aurora: { src: AURORA }, nebula: { src: NEBULA } };
  /* Canvas sizes, best first; a slow TV steps down.  Half the screen and scaled up: on a C2 the live pictures run at
     60 frames a second there, and about 30 at full size.  The Earth's rim is smoothed in the shader instead. */
  var SIZES = [[960, 540], [800, 450], [640, 360]];

  var okCache = null;
  // Whether this TV gives TiviBro WebGL at all (checked once).
  function ok() {
    if (okCache !== null) return okCache;
    try { var c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl'); okCache = !!g; var x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { okCache = false; }
    return okCache;
  }
  function needs(scene) { return !!SCENES[scene]; }
  function mapsFor(scene) { return !!(SCENES[scene] && SCENES[scene].tex); }

  /* The canvas, its program and maps.  cb(err, draw) once the maps are in; draw(t) paints one frame. */
  function build(cv, sc, cb, keep) {
    var gl = cv.getContext('webgl', { antialias: false, depth: false, alpha: false, preserveDrawingBuffer: !!keep, powerPreference: 'low-power' }) || cv.getContext('experimental-webgl');
    if (!gl) return cb(new Error('no WebGL'));
    function sh(type, s) { var x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) || 'shader'); return x; }
    var pr;
    try {
      pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, PRE + '\n' + sc.src));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link');
    } catch (e) { return cb(e); }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['res', 't', 'tex0', 'tex1', 'cen', 'sun', 'c0', 'c1', 'c2', 'R', 'spin', 'tilt', 'fov'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    var u = sc.u || {};
    Object.keys(u).forEach(function (k) { if (U[k]) { if (u[k].length) gl.uniform3f(U[k], u[k][0], u[k][1], u[k][2]); else gl.uniform1f(U[k], u[k]); } });
    function draw(t) {
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.res, cv.width, cv.height); gl.uniform1f(U.t, t);
      if (sc.spin) gl.uniform1f(U.spin, sc.spin(t));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    var left = (sc.tex || []).length;
    if (!left) return cb(null, draw, gl);
    sc.tex.forEach(function (src, i) {
      var im = new Image();
      im.onload = function () {
        if (gl.isContextLost()) return;
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(U['tex' + i], i);
        if (--left === 0) cb(null, draw, gl);
      };
      im.onerror = function () { cb(new Error('could not load ' + src)); };
      im.src = src;
    });
  }

  /* Runs a scene in host (see the top).  Every frame the TV shows (requestAnimationFrame), timed by the frame's own
     clock, so movement is even: skipping frames by the wall clock made them jump.  When frames come slower than
     about 22 a second for 2 seconds, the canvas steps down a size.  small: start at the smallest (a TV short of
     memory). */
  function start(host, scene, opts) {
    opts = opts || {};
    var sc = SCENES[scene], stopped = false, raf = 0, cv = null, draw = null, gl = null, shown = 0, t0 = 0, last = 0, slow = 0, frames = 0, sz = opts.small ? 2 : 0;
    var raf_ = window.requestAnimationFrame ? function (f) { return window.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(Date.now()); }, 16); };
    var sizes = SIZES;
    var caf = window.cancelAnimationFrame ? function (x) { window.cancelAnimationFrame(x); } : clearTimeout;
    function fail(e) { if (typeof Log !== 'undefined') Log.warn('app', 'Screensaver picture stopped (' + (e && e.message || e) + ')'); if (cv && cv.parentNode) cv.parentNode.removeChild(cv); draw = null; if (opts.fail) opts.fail(); }
    // (Named apart from fail so the translation finder, which reads fail('...') as words on screen, leaves this log line.)
    function lost(why) { fail(why); }
    function size() { cv.width = sizes[sz][0]; cv.height = sizes[sz][1]; }
    if (sc && ok()) {
      cv = document.createElement('canvas'); cv.className = 'sv-fx'; size(); host.appendChild(cv);
      // Lost while it runs (not by stop() letting it go): the TV took the graphics chip back.
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (!stopped) lost('the TV took the graphics back'); }, false);
      if (opts.colors && sc.src === GLOW) { sc = { src: GLOW, u: { c0: opts.colors[0], c1: opts.colors[1], c2: opts.colors[2] } }; }
      /* Faded in only once two frames are drawn (loop below), on black: it faded in as soon as its maps had loaded,
         before its first frame, and a C2 flashed white as Sunrise from space came on. */
      build(cv, sc, function (e, d, g) { if (stopped) return; if (e) return fail(e); draw = d; gl = g; shown = 2; });
    }
    function loop(stamp) {
      if (stopped) return;
      raf = raf_(loop);
      var now = typeof stamp === 'number' ? stamp : Date.now();
      if (!t0) t0 = now;
      var dt = last ? now - last : 16; last = now;
      var t = ((now - t0) / 1000) % 3600;
      if (opts.frame) try { opts.frame(t); } catch (e) {}
      if (!draw) return;
      draw(t);
      if (shown && !--shown) cv.classList.add('in');
      // Frames over 45 ms apart for 2 seconds running: a smaller canvas.
      slow = dt > 45 ? slow + dt : 0; frames++;
      if (slow > 2000 && sz < sizes.length - 1 && frames > 60) { sz++; size(); slow = 0; if (typeof Log !== 'undefined') Log.info('app', 'Screensaver picture at ' + sizes[sz].join('x') + ' (frames were slow)'); }
    }
    raf = raf_(loop);
    return {
      stop: function () {
        stopped = true; caf(raf);
        // Off the page first, then the graphics let go: a canvas still on screen as its context goes can show white.
        if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
        if (gl) { var x = gl.getExtension('WEBGL_lose_context'); if (x) try { x.loseContext(); } catch (e) {} }
        gl = null; draw = null;
      }
    };
  }

  // For scripts/saver-loops.js: a scene or loop drawn on a canvas at any time t, its frames kept for capture.
  function offline(cv, scene, cb) { build(cv, SCENES[scene] || LOOPS[scene], cb, true); }

  return { ok: ok, start: start, needs: needs, maps: mapsFor, offline: offline, SCENES: Object.keys(SCENES) };
})();
