import { LEAD_FORM_JS } from './shared'

export function generateMainJs(): string {
  return `(function() {
  'use strict';
  const C = window.SCENE_CONFIG;
  const TOTAL = C.totalFrames;
  let MULT = C.scrollMultiplier;
  let PARALLAX = typeof C.parallaxDepth === 'number' ? C.parallaxDepth : 0.5;
  const LERP = 0.08;

  // prefers-reduced-motion: the dominant motion on this site is the canvas
  // scrub + ambient canvases, which CSS media queries can't stop — so the JS
  // honors it directly: static establishing frame, no ambient animation loops.
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ═══ Scroll Video Engine — WebGL depth-parallax with 2D fallback ═══ */
  let cvs = document.getElementById('scroll-canvas');
  let gl = null, ctx = null;
  const imgs = new Array(TOTAL);          // sparse: only requested frames populated
  const ready = new Array(TOTAL).fill(false);
  let cur = 0, target = 0, booted = false;

  // Per-preset cinematic grade for the WebGL pass: tint, contrast, saturation,
  // animated film-grain intensity. Subtle by design — it should read as film
  // stock, not a filter.
  const GRADES = {
    apex:   { tint: [0.97, 0.995, 1.045], contrast: 1.05, sat: 1.0,  grain: 0.045 },
    forge:  { tint: [1.05, 0.975, 0.94],  contrast: 1.07, sat: 1.05, grain: 0.055 },
    noir:   { tint: [1.045, 0.99, 0.925], contrast: 1.06, sat: 1.02, grain: 0.06 },
    nebula: { tint: [0.965, 0.98, 1.06],  contrast: 1.05, sat: 1.08, grain: 0.045 },
    chrome: { tint: [1.0, 1.005, 1.02],   contrast: 1.04, sat: 0.97, grain: 0.035 },
    garden: { tint: [0.985, 1.03, 0.98],  contrast: 1.04, sat: 1.04, grain: 0.035 },
  };
  const GRADE = GRADES[C.presetId] || { tint: [1, 1, 1], contrast: 1.04, sat: 1.0, grain: 0.04 };

  // Studio can audition scene controls in its same-origin iframe without
  // rebuilding the page. Exported sites simply never receive this message.
  function applyLiveScene(scene) {
    if (!scene || typeof scene !== 'object') return;
    if (typeof scene.scrollMultiplier === 'number') MULT = scene.scrollMultiplier;
    if (typeof scene.parallaxDepth === 'number') PARALLAX = scene.parallaxDepth;
    const color = document.querySelector('.ov-color');
    const vignette = document.querySelector('.ov-vignette');
    const grain = document.querySelector('.ov-grain');
    const scanlines = document.querySelector('.ov-scanlines');
    if (color) {
      if (typeof scene.overlayColor === 'string') color.style.background = scene.overlayColor;
      if (typeof scene.overlayOpacity === 'number') color.style.opacity = String(scene.overlayOpacity);
      if (typeof scene.blendMode === 'string') color.style.mixBlendMode = scene.blendMode;
    }
    if (vignette && typeof scene.vignetteStrength === 'number') {
      vignette.style.background = 'radial-gradient(ellipse at center, transparent 25%, rgba(0,0,0,' + scene.vignetteStrength + ') 100%)';
    }
    if (grain && typeof scene.noiseGrain === 'boolean') grain.style.display = scene.noiseGrain ? 'block' : 'none';
    if (scanlines && typeof scene.scanlines === 'boolean') scanlines.style.display = scene.scanlines ? 'block' : 'none';
  }
  addEventListener('message', event => {
    if (event.origin !== location.origin || event.data?.type !== 'zlevel:scene-preview') return;
    applyLiveScene(event.data.scene);
  });

  // Replace the canvas so a fresh context type can be created (a canvas is
  // permanently locked to its first context kind).
  function fresh2d() {
    const n = cvs.cloneNode(false);
    cvs.parentNode.replaceChild(n, cvs);
    cvs = n;
    return cvs.getContext('2d');
  }

  /* ── WebGL setup ─────────────────────────────────────── */
  const VSH = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'uniform vec2 uUvScale;',
    'uniform vec2 uUvOffset;',
    'void main() {',
    '  vec2 base = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);',
    '  vUv = base * uUvScale + uUvOffset;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}',
  ].join('\\n');

  const FSH = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform sampler2D uFrameA;',
    'uniform sampler2D uFrameB;',
    'uniform sampler2D uDepthA;',
    'uniform sampler2D uDepthB;',
    'uniform float uBlend;',
    'uniform float uDepthMix;',
    'uniform float uHasDepth;',
    'uniform vec2 uParallax;',
    'uniform float uTime;',
    'uniform float uGrain;',
    'uniform vec3 uTint;',
    'uniform float uContrast;',
    'uniform float uSat;',
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'void main() {',
    '  float depth = mix(texture2D(uDepthA, vUv).r, texture2D(uDepthB, vUv).r, uDepthMix);',
    // Depth-displaced parallax: near pixels (bright) shift with the pointer,
    // far pixels shift against it — true dimensionality from one image.
    '  vec2 uv = clamp(vUv + uParallax * (depth - 0.5) * uHasDepth, 0.002, 0.998);',
    '  vec3 c = mix(texture2D(uFrameA, uv).rgb, texture2D(uFrameB, uv).rgb, uBlend);',
    '  c = (c - 0.5) * uContrast + 0.5;',
    '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
    '  c = mix(vec3(l), c, uSat);',
    '  c *= uTint;',
    // Film grain: animated, luminance-weighted (lives in the shadows).
    '  float g = (hash(floor(vUv * vec2(1920.0, 1080.0)) + vec2(fract(uTime) * 61.0, fract(uTime * 0.7) * 83.0)) - 0.5) * uGrain * (1.0 - l * 0.65);',
    '  gl_FragColor = vec4(c + g, 1.0);',
    '}',
  ].join('\\n');

  let U = {}, texA, texB, texDA, texDB, texAIdx = -1, texBIdx = -1, hasDepth = 0;
  let px = 0, py = 0, tx = 0, ty = 0;   // parallax current/target (uv units)

  function initGL() {
    const g = cvs.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!g) return null;
    const sh = (type, src) => {
      const s = g.createShader(type);
      g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
      return s;
    };
    const prog = g.createProgram();
    g.attachShader(prog, sh(g.VERTEX_SHADER, VSH));
    g.attachShader(prog, sh(g.FRAGMENT_SHADER, FSH));
    g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(prog));
    g.useProgram(prog);

    const buf = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    const loc = g.getAttribLocation(prog, 'aPos');
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);

    ['uUvScale', 'uUvOffset', 'uFrameA', 'uFrameB', 'uDepthA', 'uDepthB', 'uBlend', 'uDepthMix',
     'uHasDepth', 'uParallax', 'uTime', 'uGrain', 'uTint', 'uContrast', 'uSat'
    ].forEach(n => { U[n] = g.getUniformLocation(prog, n); });

    const mkTex = unit => {
      const t = g.createTexture();
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, t);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      return t;
    };
    texA = mkTex(0); texB = mkTex(1); texDA = mkTex(2); texDB = mkTex(3);
    g.uniform1i(U.uFrameA, 0); g.uniform1i(U.uFrameB, 1);
    g.uniform1i(U.uDepthA, 2); g.uniform1i(U.uDepthB, 3);
    g.uniform3fv(U.uTint, GRADE.tint);
    g.uniform1f(U.uContrast, GRADE.contrast);
    g.uniform1f(U.uSat, GRADE.sat);
    g.uniform1f(U.uGrain, GRADE.grain);
    g.uniform1f(U.uHasDepth, 0);

    // Depth maps are optional: probe for them, enable displacement when both land.
    let dLoaded = 0;
    const loadDepth = (src, unit) => {
      const im = new Image();
      im.onload = function () {
        if (!gl) return;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, unit === 2 ? texDA : texDB);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
        if (++dLoaded === 2) { hasDepth = 1; gl.uniform1f(U.uHasDepth, 1); }
      };
      im.src = src;
    };
    loadDepth('depth-start.webp', 2);
    loadDepth('depth-end.webp', 3);

    cvs.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      gl = null;
      ctx = fresh2d();
      draw(cur, 0);
    });
    return g;
  }

  if (!RM) {
    try { gl = initGL(); } catch (e) { gl = null; }
  }
  if (!gl) ctx = fresh2d();

  // Pointer parallax: fine pointers steer the depth camera; touch devices get
  // a slow autonomous drift so the scene still breathes.
  const finePointer = matchMedia('(pointer:fine)').matches;
  if (gl && finePointer) {
    addEventListener('mousemove', e => {
      tx = (e.clientX / innerWidth - 0.5) * 0.004 + (e.clientX / innerWidth - 0.5) * PARALLAX * 0.036;
      ty = (e.clientY / innerHeight - 0.5) * 0.003 + (e.clientY / innerHeight - 0.5) * PARALLAX * 0.026;
    }, { passive: true });
  }

  // Mobile / data-saver: load a sparser set (fewer bytes; slightly less smooth).
  const lite = matchMedia('(max-width: 768px)').matches ||
               (navigator.connection && navigator.connection.saveData);
  const coarseStride = lite ? 6 : 3;      // desktop boots on ~1/3 of frames, then fills to 100%

  const coarse = [];
  for (let i = 0; i < TOTAL; i += coarseStride) coarse.push(i);
  if (coarse.length && coarse[coarse.length - 1] !== TOTAL - 1) coarse.push(TOTAL - 1);

  function loadFrame(i, cb) {
    if (imgs[i]) return;
    const img = new Image();
    img.decoding = 'async';
    img.onload = function () { ready[i] = true; if (cb) cb(); };
    img.onerror = function () { if (cb) cb(); };
    img.src = 'frames/frame-' + String(i + 1).padStart(4, '0') + '.webp';
    imgs[i] = img;
  }

  if (RM) {
    // Reduced motion: only the establishing frame is ever shown — load just it.
    loadFrame(0, function () {
      const f = document.querySelector('.loader-fill');
      if (f) f.style.width = '100%';
      if (!booted) boot();
    });
  } else {
    // 1) Load the coarse layer first → boot as soon as it is in (fast first paint).
    let coarseDone = 0;
    coarse.forEach(function (i) {
      loadFrame(i, function () {
        coarseDone++;
        const f = document.querySelector('.loader-fill');
        if (f) f.style.width = (coarseDone / coarse.length * 100) + '%';
        if (coarseDone === coarse.length && !booted) { boot(); if (!lite) fillDense(); }
      });
    });
  }

  // 2) Desktop: stream the in-between frames in the background; scrub smooths as they arrive.
  function fillDense() {
    let n = 0;
    (function next() {
      while (n < TOTAL && imgs[n]) n++;
      if (n >= TOTAL) return;
      loadFrame(n, function () { requestAnimationFrame(next); });
    })();
  }

  function boot() {
    booted = true;
    document.getElementById('loader').classList.add('hidden');
    draw(0, 0);
    if (!RM) requestAnimationFrame(tick);
    initReveals();
    initCounters();
  }

  function scrollP() {
    const t = window.scrollY;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    return h > 0 ? Math.min(1, Math.max(0, t / h)) : 0;
  }

  // Cinematic pacing: smootherstep eases the scroll→frame map so the scrub
  // dwells on the establishing shot, moves with intent through the middle,
  // and settles onto the reveal — instead of a flat linear scrub.
  function easeScroll(p) { return p * p * p * (p * (p * 6 - 15) + 10); }

  // Nearest already-loaded frame, so the canvas never blanks while dense frames stream in.
  function nearestReady(idx) {
    idx = Math.max(0, Math.min(TOTAL - 1, idx));
    if (ready[idx]) return idx;
    for (let d = 1; d < TOTAL; d++) {
      if (idx - d >= 0 && ready[idx - d]) return idx - d;
      if (idx + d < TOTAL && ready[idx + d]) return idx + d;
    }
    return -1;
  }

  function sizeCanvas() {
    const dpr = devicePixelRatio || 1;
    const w = innerWidth, h = innerHeight;
    if (cvs.width !== w * dpr || cvs.height !== h * dpr) {
      cvs.width = w * dpr; cvs.height = h * dpr;
      cvs.style.width = w + 'px'; cvs.style.height = h + 'px';
      return true;
    }
    return false;
  }

  function glDraw(f, vel) {
    sizeCanvas();
    gl.viewport(0, 0, cvs.width, cvs.height);
    const idx = Math.max(0, Math.min(f, TOTAL - 1));
    const floor = Math.floor(idx);
    const lo = nearestReady(floor);
    if (lo < 0) return;
    const hi = Math.min(floor + 1, TOTAL - 1);
    const useHi = ready[hi] && hi !== lo;

    const up = (unit, tex, img) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    };
    if (texAIdx !== lo) { up(0, texA, imgs[lo]); texAIdx = lo; }
    const bIdx = useHi ? hi : lo;
    if (texBIdx !== bIdx) { up(1, texB, imgs[bIdx]); texBIdx = bIdx; }

    // Cover-fit UV transform (all frames share one aspect).
    const img = imgs[lo];
    const ir = img.naturalWidth / img.naturalHeight, vr = innerWidth / innerHeight;
    if (ir > vr) gl.uniform2f(U.uUvScale, vr / ir, 1), gl.uniform2f(U.uUvOffset, (1 - vr / ir) / 2, 0);
    else gl.uniform2f(U.uUvScale, 1, ir / vr), gl.uniform2f(U.uUvOffset, 0, (1 - ir / vr) / 2);

    // Heavy-camera parallax lerp; touch devices drift on a slow sine instead.
    const t = performance.now() / 1000;
    if (!finePointer && hasDepth) { tx = Math.sin(t * 0.22) * (0.002 + PARALLAX * 0.012); ty = Math.cos(t * 0.17) * (0.002 + PARALLAX * 0.009); }
    px += (tx - px) * 0.06; py += (ty - py) * 0.06;

    gl.uniform1f(U.uBlend, useHi ? idx - floor : 0);
    gl.uniform1f(U.uDepthMix, TOTAL > 1 ? idx / (TOTAL - 1) : 0);
    gl.uniform2f(U.uParallax, px, py);
    gl.uniform1f(U.uTime, t % 3600);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function draw2d(f, vel) {
    sizeCanvas();
    const dpr = devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = innerWidth, h = innerHeight;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const idx = Math.max(0, Math.min(f, TOTAL - 1));
    const floor = Math.floor(idx);
    const lo = nearestReady(floor);
    if (lo < 0) return;
    ctx.clearRect(0, 0, w, h);
    blit(imgs[lo], 1, w, h);
    // Crossfade to the upper neighbour only when it is actually loaded.
    const hi = Math.min(floor + 1, TOTAL - 1);
    const bl = idx - floor;
    if (bl > 0.005 && ready[hi] && hi !== lo) blit(imgs[hi], bl, w, h);
    // Motion blur: on fast scrub, ghost the frames just behind/ahead in the
    // direction of travel so rapid scrolling reads as filmic streaking.
    if (vel > 0.9) {
      const dir = target >= cur ? 1 : -1;
      const a = Math.min(0.35, (vel - 0.9) * 0.25);
      const n1 = nearestReady(floor + dir);
      if (n1 >= 0 && n1 !== lo) blit(imgs[n1], a, w, h);
      if (vel > 2) {
        const n2 = nearestReady(floor + dir * 2);
        if (n2 >= 0 && n2 !== lo && n2 !== n1) blit(imgs[n2], a * 0.5, w, h);
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(f, vel) {
    if (gl) {
      try { glDraw(f, vel); return; }
      catch (e) { gl = null; ctx = fresh2d(); }
    }
    draw2d(f, vel);
  }

  function blit(img, a, w, h) {
    if (!img || !img.complete || !img.naturalWidth) return;
    ctx.globalAlpha = a;
    const ir = img.naturalWidth / img.naturalHeight, vr = w / h;
    let sw, sh, sx, sy;
    if (ir > vr) { sh = img.naturalHeight; sw = sh * vr; sx = (img.naturalWidth - sw) / 2; sy = 0; }
    else { sw = img.naturalWidth; sh = sw / vr; sx = 0; sy = (img.naturalHeight - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  }

  function tick() {
    const p = Math.min(1, scrollP() * MULT);
    target = easeScroll(p) * (TOTAL - 1);
    const d = target - cur;
    const moving = Math.abs(d) > 0.005;
    if (moving) cur += d * LERP;
    // WebGL redraws every frame (living grain + parallax settle); the 2D
    // fallback only repaints when the scrub actually moves.
    if (gl || moving) draw(cur, moving ? Math.abs(d * LERP) : 0);
    requestAnimationFrame(tick);
  }

  addEventListener('resize', () => draw(cur, 0));

  /* ═══ GlowOrbs ═══ */
  const gc = document.getElementById('glow-canvas');
  if (gc && !RM) {
    const gx = gc.getContext('2d');
    const orbs = [
      { x: .2, y: .3, s: 350, sp: .0003, ph: 0 },
      { x: .75, y: .55, s: 280, sp: .0004, ph: 2.1 },
      { x: .45, y: .8, s: 220, sp: .00025, ph: 4.2 },
    ];
    let gt = 0;
    (function gDraw() {
      gt += 16;
      const w = innerWidth, h = innerHeight;
      gc.width = w; gc.height = h; gx.clearRect(0, 0, w, h);
      const sp = scrollP();
      orbs.forEach(o => {
        const ox = o.x * w + Math.sin(gt * o.sp + o.ph) * 80;
        const oy = o.y * h + Math.cos(gt * o.sp * .7 + o.ph) * 50;
        const sz = o.s * (1 + sp * .4);
        const g = gx.createRadialGradient(ox, oy, 0, ox, oy, sz);
        g.addColorStop(0, C.accentColor + '10');
        g.addColorStop(.5, C.accentColor + '05');
        g.addColorStop(1, 'transparent');
        gx.fillStyle = g;
        gx.fillRect(ox - sz, oy - sz, sz * 2, sz * 2);
      });
      requestAnimationFrame(gDraw);
    })();
  }

  /* ═══ Particles ═══ */
  const pc = document.getElementById('particle-canvas');
  if (pc && !RM) {
    const px2 = pc.getContext('2d');
    const cnt = C.presetId === 'nebula' ? 100 : C.presetId === 'forge' ? 35 : 50;
    const pts = [];
    for (let i = 0; i < cnt; i++) pts.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, vx: (Math.random() - .5) * .25, vy: -Math.random() * .4 - .08, sz: Math.random() * 1.8 + .4, a: Math.random() * .35 + .08, l: Math.random() * 6.28 });
    (function pDraw() {
      const w = innerWidth, h = innerHeight;
      pc.width = w; pc.height = h; px2.clearRect(0, 0, w, h);
      pts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.l += .003;
        if (p.y < -5) { p.y = h + 5; p.x = Math.random() * w; }
        if (p.x < -5) p.x = w + 5; if (p.x > w + 5) p.x = -5;
        const a = p.a * (.5 + Math.sin(p.l) * .5);
        px2.beginPath(); px2.arc(p.x, p.y, p.sz, 0, 6.28);
        px2.fillStyle = C.accentColor + Math.round(a * 255).toString(16).padStart(2, '0');
        px2.fill();
      });
      requestAnimationFrame(pDraw);
    })();
  }

  /* ═══ Nav scroll ═══ */
  const nav = document.getElementById('nav');
  addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 80), { passive: true });

  /* ═══ Cursor Glow ═══ */
  const cg = document.getElementById('cursor-glow');
  if (cg && !RM && matchMedia('(pointer:fine)').matches) {
    let mx = 0, my = 0, cx = 0, cy = 0;
    addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
    (function cTick() { cx += (mx - cx) * .1; cy += (my - cy) * .1; cg.style.transform = 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%)'; requestAnimationFrame(cTick); })();
  } else if (cg) cg.style.display = 'none';

  /* ═══ Scroll Reveal ═══ */
  function initReveals() {
    const els = document.querySelectorAll('.reveal, .reveal-3d, .reveal-left, .reveal-right, .reveal-scale, .reveal-clip');
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          const d = parseFloat(e.target.getAttribute('data-delay') || '0');
          if (d > 0) e.target.style.transitionDelay = d + 's';
          e.target.classList.add('visible');
          obs.unobserve(e.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '-40px' });
    els.forEach(el => obs.observe(el));
  }

  /* ═══ Counter Animation ═══ */
  function initCounters() {
    const els = document.querySelectorAll('.counter-value');
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        const el = e.target;
        const t = parseFloat(el.getAttribute('data-target') || '0');
        const suf = el.getAttribute('data-suffix') || '';
        const dec = t % 1 !== 0 ? 1 : 0;
        if (RM) { el.innerHTML = '<span class="text-gradient">' + t.toFixed(dec) + suf + '</span>'; obs.unobserve(el); return; }
        let v = 0;
        const dur = 2000;
        const start = performance.now();
        function step(now) {
          const p = Math.min(1, (now - start) / dur);
          const ep = 1 - Math.pow(1 - p, 4); // ease-out quart
          v = t * ep;
          el.innerHTML = '<span class="text-gradient">' + v.toFixed(dec) + suf + '</span>';
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
        obs.unobserve(el);
      });
    }, { threshold: 0.3 });
    els.forEach(el => obs.observe(el));
  }

  /* ═══ Hero Parallax ═══ */
  const hero = document.getElementById('hero');
  if (hero && !RM) {
    const hContent = hero.querySelector('.hero-content');
    const bgText = hero.querySelector('.hero-bg-text');
    const accent1 = hero.querySelector('.hero-accent-1');
    const accent2 = hero.querySelector('.hero-accent-2');
    const accent3 = hero.querySelector('.hero-accent-3');
    const overlay = hero.querySelector('.hero-overlay');

    addEventListener('scroll', () => {
      const rect = hero.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, -rect.top / (rect.height * 0.4)));

      // Content rises and fades
      if (hContent) {
        hContent.style.transform = 'translateY(' + (p * 120) + 'px) scale(' + (1 - p * 0.08) + ')';
        hContent.style.opacity = String(Math.max(0, 1 - p * 2));
      }

      // Background text parallax — slower, opposite
      if (bgText) {
        bgText.style.transform = 'translateX(-50%) translateY(' + (p * -60) + 'px) scale(' + (1 + p * 0.15) + ')';
        bgText.style.opacity = String(Math.max(0, 0.03 - p * 0.03));
      }

      // Floating accents — different speeds for depth
      if (accent1) accent1.style.transform = 'translateY(' + (p * -80) + 'px)';
      if (accent2) accent2.style.transform = 'translateY(' + (p * -40) + 'px)';
      if (accent3) accent3.style.transform = 'translateY(' + (p * -120) + 'px)';

      // Overlay intensifies as you scroll past
      if (overlay) overlay.style.opacity = String(Math.min(1, 0.6 + p * 0.4));
    }, { passive: true });
  }

  /* ═══ Lead form ═══ */
  ${LEAD_FORM_JS}

})();
`
}
