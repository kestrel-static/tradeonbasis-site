// Hero scene v0.8: a baked 4K render (a "plate", made by tools/render) with a depth + mask map, driven live in
// WebGL: depth parallax on the cursor, a slow push-in, drifting wisps masked to the cloud/volume mask, breathing
// warm light, grain. Scroll is still the camera: the hero is the summit, scrolling descends through a veil, and
// the rest of the site sits below in base camp. The plate is chosen by data-* attributes on the canvas, and
// window.HeroScene.setPlate() swaps it live (used by heroes.html, the hero lab). Default: the Massif plate.
(function () {
  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const PLATES = {
    massif:   { plate: 'assets/massif-plate.webp',   depth: 'assets/massif-depth.png',   anchor: [0.50, 0.50], veil: [0.50, 0.50, 0.58], mist: [0.11, 0.12, 0.17], summit: 4810, base: 1150, unit: ' m', label: 'Altitude', sun: [1.08, 0.56], peak: [0.655, 0.275], rays: 1 },
    orbit:    { plate: 'assets/orbit-plate.webp',    depth: 'assets/orbit-depth.png',    anchor: [0.50, 0.55], veil: [0.06, 0.07, 0.11], mist: [0.10, 0.12, 0.18], summit: 408, base: 12, unit: ' km', label: 'Altitude' },
    dunes:    { plate: 'assets/dunes-plate.webp',    depth: 'assets/dunes-depth.png',    anchor: [0.50, 0.48], veil: [0.62, 0.46, 0.32], mist: [0.55, 0.40, 0.28], summit: 1180, base: 240, unit: ' m', label: 'Altitude' },
    caldera:  { plate: 'assets/caldera-plate.webp',  depth: 'assets/caldera-depth.png',  anchor: [0.50, 0.50], veil: [0.22, 0.20, 0.24], mist: [0.18, 0.16, 0.20], summit: 3350, base: 980, unit: ' m', label: 'Altitude' },
    monolith: { plate: 'assets/monolith-plate.webp', depth: 'assets/monolith-depth.png', anchor: [0.52, 0.45], veil: [0.58, 0.50, 0.46], mist: [0.50, 0.44, 0.42], summit: 2600, base: 600, unit: ' m', label: 'Altitude' },
    storm:    { plate: 'assets/storm-plate.webp',    depth: 'assets/storm-depth.png',    anchor: [0.52, 0.50], veil: [0.62, 0.58, 0.58], mist: [0.52, 0.50, 0.52], summit: 3660, base: 1250, unit: ' m', label: 'Altitude' },
  };
  let cfg = Object.assign({}, PLATES[canvas.dataset.plate] || PLATES.massif);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { canvas.style.display = 'none'; document.documentElement.classList.add('no-gl'); return; }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VS = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

  const FS = `#version 300 es
  precision highp float;
  out vec4 o;
  uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uDive; uniform float uDeep; uniform float uFade;
  uniform vec2 uAnchor; uniform vec3 uVeil; uniform vec3 uMist; uniform vec2 uSun; uniform float uRays;
  uniform sampler2D uPlate; uniform sampler2D uDepth;
  const float PA = 16.0 / 9.0;

  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }

  // the plate, cover-fitted, with a slow push-in, the cursor as a tiny camera move, and the descent on scroll
  vec3 plate(vec2 suv, vec2 fc, float t, out float depth, out float cloudM, out float skyM){
    float sa = uRes.x / uRes.y;
    vec2 win = sa > PA ? vec2(1.0, PA / sa) : vec2(sa / PA, 1.0);
    float breathe = 1.045 + 0.025 * sin(t * 0.09) + 0.05 * (1.0 - uFade);
    float zoom = breathe * (1.0 + 0.55 * uDive);
    win /= zoom;
    vec2 m = uMouse - 0.5;
    vec2 center = vec2(uAnchor.x + m.x * 0.012 - 0.08 * uDeep, uAnchor.y - 0.34 * uDive + m.y * 0.008);
    center = clamp(center, win * 0.5, 1.0 - win * 0.5);
    vec2 uv = center + (suv - 0.5) * win;
    // depth parallax: near things slide more than far things, two refinements
    vec4 dm = texture(uDepth, uv);
    vec2 par = m * vec2(0.022, 0.014) * win;
    vec2 uv2 = uv + par * (1.0 - dm.r);
    dm = texture(uDepth, uv2);
    uv2 = uv + par * (1.0 - dm.r);
    depth = dm.r; cloudM = dm.g; skyM = dm.b;
    vec3 col = texture(uPlate, uv2).rgb;

    // the cloud sea drifts and breathes
    vec2 flow = vec2(t * 0.010, t * 0.0035);
    float w1 = fbm(uv2 * vec2(7.0, 4.0) + flow);
    float w2 = fbm(uv2 * vec2(18.0, 10.0) - flow * 1.7 + 3.0);
    float wisp = (w1 - 0.5) * 0.16 + (w2 - 0.5) * 0.06;
    col *= 1.0 + wisp * cloudM * (0.6 + 0.4 * (1.0 - depth));
    // slow cloud shadow crawling over the far terrain
    float shadow = 0.93 + 0.07 * fbm(uv2 * 3.0 + vec2(t * 0.006, 0.0));
    col *= mix(1.0, shadow, (1.0 - cloudM) * (1.0 - skyM) * smoothstep(0.3, 0.8, depth));
    // the alpenglow breathes
    float warm = smoothstep(0.08, 0.35, col.r - col.b) * smoothstep(0.35, 0.8, col.r);
    col *= 1.0 + 0.07 * sin(t * 0.45) * warm;
    if (uRays > 0.0) {
      // crepuscular rays: light from the sun, off frame right, raking across the summit and the cloud sea.
      // sampled along the line to the sun, gated by the sky mask so the summit's silhouette carves the beams.
      vec2 toSun = uSun - uv2;
      float ray = 0.0, wsum = 0.0;
      float j = hash(fc) * 0.9;
      for (int i = 0; i < 14; i++) {
        float f = (float(i) + j) / 14.0;
        vec2 su = uv2 + toSun * f * 0.75;
        vec4 d2 = texture(uDepth, su);
        float w = 1.0 - f * 0.75;
        ray += d2.b * w; wsum += w;
      }
      ray /= wsum;
      float shimmer = 0.75 + 0.25 * fbm(vec2(atan(toSun.y, toSun.x) * 9.0 + t * 0.12, length(toSun) * 2.0 - t * 0.05));
      float near = smoothstep(1.1, 0.25, length(toSun));
      vec3 rayC = vec3(1.0, 0.70, 0.46);
      col += rayC * ray * shimmer * near * (0.22 + 0.10 * sin(t * 0.3)) * (0.35 + 0.65 * (skyM + cloudM * 0.5));
      // the sun's own glow bleeding past the frame edge
      col += vec3(1.0, 0.62, 0.38) * exp(-length(toSun) * 3.2) * 0.35 * (0.9 + 0.1 * sin(t * 0.7));
      // snow motes: three parallax layers of slow drifting specks, sparse, only above the cloud sea
      for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float sc = 26.0 + fk * 18.0;
        vec2 mp = suv * vec2(uRes.x / uRes.y, 1.0) * sc + vec2(t * (0.35 + fk * 0.2), -t * (0.9 + fk * 0.5)) + m * (0.8 + fk * 0.6);
        vec2 cell = floor(mp); vec2 cf = fract(mp) - 0.5;
        vec2 off = vec2(hash(cell + 7.1 * fk), hash(cell + 3.3 + fk)) - 0.5;
        off += 0.18 * vec2(sin(t * 0.8 + cell.x), cos(t * 0.6 + cell.y));
        float on = step(0.955 - fk * 0.01, hash(cell + 11.0 * fk));
        float dd = length(cf - off * 0.7);
        float spot = smoothstep(0.08 - fk * 0.015, 0.0, dd) * on;
        col += spot * (0.22 - fk * 0.05) * vec3(1.0, 0.92, 0.85) * (1.0 - cloudM * 0.8) * smoothstep(0.25, 0.55, suv.y);
      }
    }
    return col;
  }

  void main(){
    vec2 fc = gl_FragCoord.xy;
    vec2 suv = fc / uRes;
    float t = uTime;
    float depth, cloudM, skyM;
    vec3 col = plate(suv, fc, t, depth, cloudM, skyM);
    // descending into the cloud sea: mist rises from the bottom of the frame first
    float mist = fbm(suv * vec2(2.6, 4.0) + vec2(t * 0.03, -uDive * 1.4));
    float rise = smoothstep(0.0, 0.55, uDive) * smoothstep(1.1 - uDive * 1.3, 0.1 - uDive * 0.4, suv.y);
    vec3 mistC = uMist * (0.8 + 0.4 * mist);
    col = mix(col, mistC, clamp(rise * (0.55 + 0.45 * mist), 0.0, 1.0) * 0.85);
    // under the cloud sea: the page itself. the plate stays beneath as a slow, dark ghost, so every section
    // sits on the same picture as the hero instead of on a different background
    float under = smoothstep(0.30, 0.90, uDive);
    float lum = dot(col, vec3(0.3, 0.5, 0.2));
    vec3 page = vec3(0.043, 0.051, 0.071);
    float w = fbm(suv * vec2(2.2, 3.6) + vec2(t * 0.012, -uDeep * 1.8 - t * 0.004));
    vec3 ghost = page * (0.80 + 0.45 * w) + lum * vec3(0.30, 0.34, 0.46) * 0.085 * (1.0 - 0.6 * uDeep);
    ghost += vec3(0.95, 0.52, 0.30) * 0.045 * pow(suv.y, 2.5) * (1.0 - uDeep);
    col = mix(col, ghost, under);
    // grain, vignette, fade-in
    float g = hash(fc + fract(t) * 100.0);
    col += (g - 0.5) * 0.028;
    vec2 v = suv - 0.5;
    col *= 1.0 - dot(v, v) * 0.55;
    col *= uFade;
    o = vec4(col, 1.0);
  }`;

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); throw new Error('shader'); } return s; }
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['uRes', 'uTime', 'uMouse', 'uDive', 'uDeep', 'uFade', 'uPlate', 'uDepth', 'uAnchor', 'uVeil', 'uMist', 'uSun', 'uRays'].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  gl.uniform1i(U.uPlate, 0); gl.uniform1i(U.uDepth, 1);

  // ---- textures ----
  let ready = 0, fadeStart = 0, fadeOutStart = 0, pending = null, current = [null, null];
  function texture(unit, src, mips, done) {
    const tex = gl.createTexture();
    const img = new Image();
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (mips) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      done(tex);
    };
    img.onerror = () => { console.error('plate failed to load', src); canvas.style.display = 'none'; document.documentElement.classList.add('no-gl'); };
    img.src = src;
  }
  function bind(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); if (current[unit]) gl.deleteTexture(current[unit]); current[unit] = tex; }
  function load(c) {
    let n = 0; const got = [null, null];
    const token = {};
    pending = token;
    texture(0, c.plate, true, (t) => { got[0] = t; if (++n === 2) finish(); });
    texture(1, c.depth, false, (t) => { got[1] = t; if (++n === 2) finish(); });
    function finish() {
      if (pending !== token) { got.forEach((t) => gl.deleteTexture(t)); return; }
      pending = null;
      const go = () => { bind(0, got[0]); bind(1, got[1]); cfg = c; applyCfg(); ready = 2; fadeStart = performance.now(); fadeOutStart = 0; document.documentElement.classList.add('scene-ready'); };
      // when swapping a live plate, let the old one fade out first
      if (ready === 2 && fadeOutStart) { const left = Math.max(0, 420 - (performance.now() - fadeOutStart)); setTimeout(go, left); } else go();
    }
  }
  function applyCfg() {
    gl.uniform2f(U.uAnchor, innerWidth < innerHeight ? Math.min(cfg.anchor[0] + 0.12, 0.72) : cfg.anchor[0], cfg.anchor[1]);
    gl.uniform3f(U.uVeil, cfg.veil[0], cfg.veil[1], cfg.veil[2]);
    gl.uniform3f(U.uMist, cfg.mist[0], cfg.mist[1], cfg.mist[2]);
    gl.uniform2f(U.uSun, cfg.sun ? cfg.sun[0] : 1.1, cfg.sun ? cfg.sun[1] : 0.4);
    gl.uniform1f(U.uRays, cfg.rays ? 1.0 : 0.0);
    if (summitTag) summitTag.style.display = cfg.peak ? '' : 'none';
    SUMMIT = cfg.summit; BASE = cfg.base; UNIT = cfg.unit;
    const lab = document.querySelector('.depth .d-lab'); if (lab) lab.textContent = cfg.label;
    onScroll();
  }
  window.HeroScene = {
    plates: PLATES,
    current: () => cfg,
    setPlate(name, opts) {
      const c = Object.assign({}, PLATES[name] || PLATES.massif, opts || {});
      if (ready === 2) fadeOutStart = performance.now();
      load(c);
    },
  };

  // ---- state ----
  let w = 0, h = 0, dpr = 1, mouse = [0.5, 0.5], ml = [0.5, 0.5], dive = 0, diveL = 0, deep = 0, deepL = 0, visible = true;
  const header = document.querySelector('.site-header');
  const depthVal = document.getElementById('depthVal'), depthPin = document.getElementById('depthPin'), depthEl = document.getElementById('depth');
  const heroCopy = document.querySelector('.hero-copy');
  const cue = document.querySelector('.scroll-cue');
  const summitTag = document.getElementById('summitTag');
  // plate uv -> screen px, the same cover-fit the shader uses (without parallax; the tag floats a touch instead)
  function toScreen(u, v, t) {
    const sa = innerWidth / innerHeight, PA = 16 / 9;
    let wx = sa > PA ? 1 : sa / PA, wy = sa > PA ? PA / sa : 1;
    const breathe = 1.045 + 0.025 * Math.sin(t * 0.09);
    const zoom = breathe * (1 + 0.55 * diveL);
    wx /= zoom; wy /= zoom;
    let cx = cfg.anchor[0] + (ml[0] - 0.5) * 0.012, cy = cfg.anchor[1] - 0.34 * diveL + (ml[1] - 0.5) * 0.008;
    cx = Math.min(Math.max(cx, wx * 0.5), 1 - wx * 0.5); cy = Math.min(Math.max(cy, wy * 0.5), 1 - wy * 0.5);
    return [((u - cx) / wx + 0.5) * innerWidth, (1 - ((v - cy) / wy + 0.5)) * innerHeight];
  }
  let SUMMIT = cfg.summit, BASE = cfg.base, UNIT = cfg.unit;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = Math.floor(innerWidth * dpr); h = Math.floor(innerHeight * dpr);
    canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h);
    // portrait screens crop the plate to its middle; slide the window toward the summit so it stays in frame
    gl.uniform2f(U.uAnchor, innerWidth < innerHeight ? Math.min(cfg.anchor[0] + 0.12, 0.72) : cfg.anchor[0], cfg.anchor[1]);
  }
  function onScroll() {
    const y = scrollY, vh = innerHeight;
    dive = Math.min(1, Math.max(0, y / (vh * 0.95)));
    const max = Math.max(1, document.documentElement.scrollHeight - vh * 2);
    deep = Math.min(1, Math.max(0, (y - vh) / max));
    if (header) header.classList.toggle('scrolled', y > 24);
    const fade = String(Math.max(0, 1 - y / (vh * 0.45)));
    if (heroCopy) { heroCopy.style.transform = 'translateY(' + (y * 0.22).toFixed(1) + 'px)'; heroCopy.style.opacity = fade; }
    if (cue) cue.style.opacity = fade;
    if (depthVal) {
      const alt = y < vh * 0.8 ? SUMMIT : Math.round(SUMMIT - (SUMMIT - BASE) * deep);
      depthVal.textContent = alt.toLocaleString('en-US') + UNIT;
      if (depthPin) depthPin.style.top = (deep * 100).toFixed(1) + '%';
      if (depthEl) depthEl.classList.toggle('on', y > vh * 0.6);
    }
  }
  addEventListener('resize', resize); resize();
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  applyCfg(); load(cfg);
  addEventListener('pointermove', (e) => { mouse = [e.clientX / innerWidth, 1 - e.clientY / innerHeight]; }, { passive: true });
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });

  const t0 = performance.now();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || ready < 2) return;
    const now = performance.now();
    const t = reduce ? 0 : (now - t0) / 1000;
    const fade = Math.min(1, (now - fadeStart) / 1600);
    let ease = 1 - Math.pow(1 - fade, 3);
    if (fadeOutStart) ease *= 1 - Math.min(1, (now - fadeOutStart) / 420);
    ml[0] += (mouse[0] - ml[0]) * 0.035; ml[1] += (mouse[1] - ml[1]) * 0.035;
    diveL += (dive - diveL) * 0.1; deepL += (deep - deepL) * 0.08;
    gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uTime, t); gl.uniform2f(U.uMouse, reduce ? 0.5 : ml[0], reduce ? 0.5 : ml[1]);
    gl.uniform1f(U.uDive, diveL); gl.uniform1f(U.uDeep, deepL); gl.uniform1f(U.uFade, ease);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (summitTag && cfg.peak) {
      const [x, y] = toScreen(cfg.peak[0], 1 - cfg.peak[1], t);
      summitTag.style.transform = 'translate(' + (x - 0.5 * summitTag.offsetWidth).toFixed(1) + 'px,' + (y - 10).toFixed(1) + 'px)';
      summitTag.style.opacity = String(ease * Math.max(0, 1 - diveL * 2.5));
    }
  }
  frame();
})();
