// Hero lab v2/v3: live hero directions in the idiom of the references (one lit brand object on a dark canvas
// that keeps going under the whole page). All render live at device resolution, so they are crisp at any size:
//   mark  - the Massif mark as two glass gradient sails (Ascend's idiom)
//   sea   - a sea of particles with a swell, lit from the edge (unseen's idiom)
//   prism - a glass monolith refracting a dawn, with dispersion
//   dawn  - an eclipse rim over a starfield
// window.HeroLab.set(name) swaps live. Scroll fades the object and keeps the field under the page.
(function () {
  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { canvas.style.display = 'none'; document.documentElement.classList.add('no-gl'); return; }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const HEAD = `#version 300 es
  precision highp float;
  out vec4 o;
  uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uDive; uniform float uDeep; uniform float uFade; uniform float uShift;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // a slow starfield: three sizes, a little drift, a twinkle
  vec3 stars(vec2 uv, float t, float dens){
    vec3 c = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float sc = 16.0 + fi * 13.0;
      vec2 p = uv * sc + vec2(t * (0.012 + fi * 0.008), t * 0.005) + fi * 31.7;
      vec2 cell = floor(p), f = fract(p) - 0.5;
      vec2 off = vec2(hash(cell + fi), hash(cell + 7.3 + fi)) - 0.5;
      float on = step(1.0 - dens * (0.07 - fi * 0.012), hash(cell + 3.1 * fi));
      float d = length(f - off * 0.8);
      float tw = 0.55 + 0.45 * sin(t * (0.8 + hash(cell)) * 1.6 + hash(cell) * 6.28);
      c += smoothstep(0.05 - fi * 0.012, 0.0, d) * on * tw * (0.55 - fi * 0.12);
    }
    return c;
  }
  // drifting dust: sparse bright specks rising slowly, weighted toward a point
  vec3 dust(vec2 uv, float t, vec2 at, vec3 tint){
    vec3 c = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      float sc = 7.0 + fi * 6.0;
      vec2 p = uv * sc + vec2(t * 0.02 * (1.0 + fi), -t * (0.05 + fi * 0.03)) + fi * 11.3;
      vec2 cell = floor(p), f = fract(p) - 0.5;
      vec2 off = (vec2(hash(cell + 2.0 * fi), hash(cell + 9.1 + fi)) - 0.5) * 0.8;
      off += 0.12 * vec2(sin(t * 0.7 + cell.y), cos(t * 0.5 + cell.x));
      float on = step(0.93, hash(cell + 5.7 * fi));
      float d = length(f - off);
      float tw = pow(0.5 + 0.5 * sin(t * 1.3 + hash(cell) * 6.28), 3.0);
      c += smoothstep(0.06, 0.0, d) * on * (0.4 + 0.9 * tw) * (0.9 - fi * 0.3);
    }
    return c * tint * (0.35 + 0.65 * exp(-length(uv - at) * 1.1));
  }
  vec3 finish(vec3 col, vec2 suv, vec2 fc, float t){
    float g = hash(fc + fract(t) * 100.0);
    col += (g - 0.5) * 0.025;
    vec2 v = suv - 0.5; col *= 1.0 - dot(v, v) * 0.5;
    return col * uFade;
  }
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
  `;

  // ---------------- mark: the Massif mark as glass gradient sails ----------------
  const MARK = HEAD + `
  float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2){
    vec2 e0 = p1-p0, e1 = p2-p1, e2 = p0-p2; vec2 v0 = p-p0, v1 = p-p1, v2 = p-p2;
    vec2 pq0 = v0 - e0*clamp(dot(v0,e0)/dot(e0,e0), 0.0, 1.0);
    vec2 pq1 = v1 - e1*clamp(dot(v1,e1)/dot(e1,e1), 0.0, 1.0);
    vec2 pq2 = v2 - e2*clamp(dot(v2,e2)/dot(e2,e2), 0.0, 1.0);
    float s = sign(e0.x*e2.y - e0.y*e2.x);
    vec2 d = min(min(vec2(dot(pq0,pq0), s*(v0.x*e0.y-v0.y*e0.x)), vec2(dot(pq1,pq1), s*(v1.x*e1.y-v1.y*e1.x))), vec2(dot(pq2,pq2), s*(v2.x*e2.y-v2.y*e2.x)));
    return -sqrt(d.x)*sign(d.y);
  }
  float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5*(b-a)/k, 0.0, 1.0); return mix(b, a, h) - k*h*(1.0-h); }
  float blade(vec3 p, vec2 a, vec2 b, vec2 c, float th, float twist){
    p.xz *= rot(twist * p.y);
    p.z += 0.10 * p.x * p.x;
    float d2 = sdTri(p.xy, a, b, c);
    vec2 w = vec2(d2, abs(p.z) - th);
    return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - 0.09;
  }
  float map(vec3 p){
    p /= 0.6;
    float a = 0.55 + 0.20 * sin(uTime * 0.21) + (uMouse.x - 0.5) * 0.35;
    p.xz *= rot(a);
    p.y -= 0.05 * sin(uTime * 0.5);
    float d1 = blade(p - vec3(-0.46, 0.0, 0.0), vec2(-0.72, -1.05), vec2(0.0, 1.25), vec2(0.60, -1.05), 0.15, 0.42);
    float d2 = blade(p - vec3(0.70, -0.30, 0.16), vec2(-0.58, -0.75), vec2(0.06, 0.78), vec2(0.62, -0.75), 0.14, -0.30);
    return smin(d1, d2, 0.10) * 0.6;
  }
  vec3 nrm(vec3 p){ vec2 e = vec2(0.0015, 0.0); return normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx))); }
  vec3 env(vec3 r){
    vec3 c = mix(vec3(0.07, 0.06, 0.12), vec3(0.95, 0.80, 0.85), smoothstep(-0.2, 0.9, r.y));
    c += vec3(1.0, 0.75, 0.55) * pow(clamp(dot(r, normalize(vec3(-0.6, 0.7, 0.4))), 0.0, 1.0), 6.0) * 0.8;
    c += vec3(0.45, 0.55, 1.0) * pow(clamp(dot(r, normalize(vec3(0.8, -0.3, 0.3))), 0.0, 1.0), 5.0) * 0.5;
    return c;
  }
  vec3 shade(vec3 p, vec3 n, vec3 rd){
    float h = clamp(p.y * 0.70 + 0.55, 0.0, 1.0);
    vec3 top = vec3(1.0, 0.74, 0.52), mid = vec3(0.98, 0.52, 0.66), bot = vec3(0.46, 0.52, 1.0);
    vec3 base = h < 0.5 ? mix(bot, mid, h * 2.0) : mix(mid, top, (h - 0.5) * 2.0);
    vec3 L = normalize(vec3(-0.55, 0.8, 0.55));
    float dif = clamp(dot(n, L), 0.0, 1.0);
    float fre = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.5);
    vec3 R = reflect(rd, n);
    vec3 col = base * (0.42 + 0.62 * dif) + base * env(R) * 0.18 + fre * vec3(0.95, 0.88, 1.0) * 0.30;
    col += vec3(1.0) * pow(clamp(dot(R, L), 0.0, 1.0), 48.0) * 1.1;
    col += vec3(0.55, 0.62, 1.0) * pow(clamp(dot(n, normalize(vec3(0.7, -0.4, 0.5))), 0.0, 1.0), 3.0) * 0.35;
    return col;
  }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    vec2 ouv = uv - vec2(uShift, 0.02 + 0.9 * uDive);
    vec3 col = vec3(0.030, 0.030, 0.055);
    col = mix(col, vec3(0.055, 0.045, 0.095), smoothstep(-0.6, 0.6, uv.y));
    col += stars(uv + vec2(0.0, uDive * 0.25), t, 1.0) * 0.9;
    // the glow behind the mark
    float gl0 = exp(-length(ouv * vec2(0.85, 1.0)) * 1.5);
    col += mix(vec3(0.95, 0.45, 0.55), vec3(0.45, 0.40, 1.0), smoothstep(-0.8, 0.8, ouv.y)) * gl0 * 0.26 * (1.0 - uDive);
    // the mark
    vec3 ro = vec3(0.0, 0.0, 6.4), rd = normalize(vec3(ouv, -1.95));
    float tt = 0.0, glow = 10.0; bool hit = false;
    for (int i = 0; i < 110; i++) { vec3 p = ro + rd * tt; float d = map(p); glow = min(glow, d); if (d < 0.0012) { hit = true; break; } tt += d * 0.5; if (tt > 9.0) break; }
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    if (hit) { vec3 p = ro + rd * tt; vec3 n = nrm(p); col = mix(col, shade(p, n, rd), keep); }
    col += vec3(1.0, 0.70, 0.80) * exp(-glow * 7.0) * 0.22 * keep;
    col += dust(uv, t, vec2(uShift, 0.0), vec3(1.0, 0.85, 0.80)) * (0.6 + 0.4 * keep);
    col = aces(col * 1.05);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- prism: a glass monolith refracting a dawn ----------------
  const PRISM = HEAD + `
  float sdRBox(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
  float map(vec3 p){
    p /= 0.6;
    p.xz *= rot(0.5 + 0.25 * sin(uTime * 0.17) + (uMouse.x - 0.5) * 0.4);
    p.xy *= rot(0.10);
    p.y -= 0.05 * sin(uTime * 0.45);
    return sdRBox(p, vec3(0.40, 1.22, 0.09), 0.10) * 0.6;
  }
  vec3 nrm(vec3 p){ vec2 e = vec2(0.0015, 0.0); return normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx))); }
  vec3 bg(vec3 rd, float strength){
    vec3 c = vec3(0.028, 0.028, 0.055);
    float x = rd.x, y = rd.y;
    float band = exp(-pow((y + 0.08) * 3.6, 2.0));
    vec3 warm = vec3(1.0, 0.60, 0.38), vio = vec3(0.55, 0.38, 1.0), cy = vec3(0.30, 0.72, 1.0);
    vec3 bc = mix(mix(cy, warm, smoothstep(-0.7, 0.05, x)), vio, smoothstep(0.05, 0.8, x));
    c += bc * band * 0.95 * strength;
    c += vec3(0.40, 0.30, 0.65) * exp(-pow((y - 0.4) * 2.6, 2.0)) * 0.07;
    return c;
  }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    vec2 ouv = uv - vec2(uShift, 0.0 + 0.9 * uDive);
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 ro = vec3(0.0, 0.0, 7.2), rd = normalize(vec3(ouv, -2.0));
    vec3 col = bg(normalize(vec3(ouv * 0.9, -1.0)), 0.55 * (1.0 - 0.6 * uDive)) ;
    col += stars(uv + vec2(0.0, uDive * 0.25), t, 0.9) * 0.8;
    float tt = 0.0, glow = 10.0; bool hit = false;
    for (int i = 0; i < 80; i++) { vec3 p = ro + rd * tt; float d = map(p); glow = min(glow, d); if (d < 0.0012) { hit = true; break; } tt += d * 0.95; if (tt > 9.0) break; }
    if (hit) {
      vec3 p = ro + rd * tt; vec3 n = nrm(p);
      float fre = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 5.0);
      vec3 refl = bg(reflect(rd, n), 1.2);
      vec3 tr = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        float ior = 1.43 + 0.035 * float(i);
        vec3 m = vec3(float(i == 0), float(i == 1), float(i == 2));
        vec3 rr = refract(rd, n, 1.0 / ior);
        vec3 q = p + rr * 0.03; float dist = 0.0;
        for (int k = 0; k < 36; k++) { float d = -map(q); if (d < 0.002) break; float s = max(d, 0.012); q += rr * s; dist += s; }
        vec3 n2 = -nrm(q);
        vec3 ou = refract(rr, n2, ior);
        if (dot(ou, ou) < 0.001) ou = reflect(rr, n2);
        tr += bg(ou, 1.3) * m * exp(-dist * 0.18);
      }
      vec3 glass = mix(tr, refl, fre);
      glass += vec3(1.0) * pow(clamp(dot(reflect(rd, n), normalize(vec3(-0.5, 0.8, 0.5))), 0.0, 1.0), 60.0) * 0.8;
      col = mix(col, glass, keep);
    }
    col += vec3(0.75, 0.60, 1.0) * exp(-glow * 9.0) * 0.18 * keep;
    col += dust(uv, t, vec2(uShift, 0.0), vec3(0.85, 0.85, 1.0)) * (0.6 + 0.4 * keep);
    col = aces(col * 1.1);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- dawn: an eclipse rim over a starfield ----------------
  const DAWN = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    vec2 m = (uMouse - 0.5) * 0.03;
    vec3 col = vec3(0.022, 0.024, 0.045);
    col += stars(uv + m * 2.0 + vec2(0.0, uDive * 0.2), t, 1.0) * 0.95;
    // the body: a huge disc rising from below the frame, sliding down as the page scrolls
    vec2 pc = vec2(0.26 + m.x, -1.40 - 0.9 * uDive + m.y) ;
    float R = 1.30;
    float d = length(uv - pc) - R;
    float keep = 1.0 - smoothstep(0.4, 1.0, uDive);
    vec3 dawn = mix(vec3(1.0, 0.56, 0.30), vec3(0.72, 0.36, 0.88), smoothstep(-0.9, 0.9, uv.x - pc.x));
    // rays: angular noise fanning out from the rim
    float ang = atan(uv.y - pc.y, uv.x - pc.x);
    float rays = fbm(vec2(ang * 7.0, t * 0.06)) * 0.6 + 0.4;
    float glow = exp(-max(d, 0.0) * (2.0 + 1.5 * rays)) ;
    col += dawn * glow * 0.9 * keep * (0.92 + 0.08 * sin(t * 0.4));
    col += dawn * exp(-max(d, 0.0) * 9.0) * 0.6 * keep;
    col += vec3(1.0, 0.88, 0.72) * exp(-abs(d) * 80.0) * 2.2 * keep;
    if (d < 0.0) { col = vec3(0.018, 0.018, 0.032) + dawn * exp(d * 10.0) * 0.5 * keep; }
    col += dust(uv, t, vec2(0.2, -0.3), vec3(1.0, 0.85, 0.75)) * 0.9;
    col = aces(col * 1.05);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- sea: a sea of particles, a swell, light from the edge ----------------
  const SEA_BG = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    vec3 col = mix(vec3(0.012, 0.045, 0.062), vec3(0.020, 0.030, 0.055), smoothstep(-0.3, 0.6, uv.y));
    col += stars(uv + vec2(0.0, uDive * 0.2), t, 0.7) * 0.6;
    // the sun, low and off right, behind the swell
    vec2 sp = vec2(0.72, -0.05 - 0.9 * uDive);
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    col += vec3(1.0, 0.62, 0.38) * exp(-length(uv - sp) * 2.4) * 0.45 * keep;
    col += vec3(0.25, 0.75, 0.85) * exp(-length((uv - sp) * vec2(0.6, 1.4)) * 1.3) * 0.12 * keep;
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;
  const SEA_VS = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uDive; uniform float uDeep; uniform float uShift; uniform vec2 uGrid;
  out vec3 vCol; out float vA;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }
  float height(vec2 q, float t){
    float h = 0.22 * sin(q.x * 0.55 - t * 0.35 + 0.8 * sin(q.y * 0.3 + t * 0.2));
    h += 0.10 * sin(q.y * 0.9 + q.x * 0.4 + t * 0.5);
    h += 0.40 * (fbm(q * 0.35 + vec2(t * 0.05, t * 0.02)) - 0.5);
    h += 0.07 * (fbm(q * 1.7 - vec2(t * 0.12, 0.0)) - 0.5);
    vec2 d = q - vec2(2.4 + 0.3 * sin(t * 0.15), 3.2);
    h += 1.75 * exp(-dot(d * vec2(0.8, 1.0), d * vec2(0.8, 1.0)) / 5.5) * (0.85 + 0.15 * sin(t * 0.6));
    return h;
  }
  void main(){
    float id = float(gl_VertexID);
    float ix = mod(id, uGrid.x), iz = floor(id / uGrid.x);
    vec2 q = vec2((ix / (uGrid.x - 1.0) - 0.5) * 16.0, (iz / (uGrid.y - 1.0)) * 14.0);
    q += (vec2(hash(vec2(ix, iz)), hash(vec2(iz, ix) + 3.3)) - 0.5) * vec2(15.0 / uGrid.x, 11.0 / uGrid.y) * 0.9;
    float t = uTime;
    float h = height(q, t);
    float e = 0.06;
    vec3 n = normalize(vec3(height(q - vec2(e, 0.0), t) - height(q + vec2(e, 0.0), t), 2.0 * e, height(q - vec2(0.0, e), t) - height(q + vec2(0.0, e), t)));
    vec3 wp = vec3(q.x + uShift * 2.0, h, -q.y);
    vec3 ro = vec3((uMouse.x - 0.5) * 0.5, 2.15 + (uMouse.y - 0.5) * 0.25, 2.6);
    vec3 ta = vec3(0.9, 0.25, -4.5);
    vec3 f = normalize(ta - ro), r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f);
    vec3 rel = wp - ro;
    vec3 v = vec3(dot(rel, r), dot(rel, u), dot(rel, f));
    float asp = uRes.x / uRes.y;
    vec2 ndc = vec2(v.x / asp, v.y) * 1.45 / max(v.z, 0.05);
    ndc.y -= uDive * 1.9;
    gl_Position = (v.z < 0.08) ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(ndc, 0.0, 1.0);
    gl_PointSize = clamp(6.8 * (uRes.y / 900.0) / v.z, 1.2, 8.0);
    vec3 L = normalize(vec3(0.75, 0.30, -0.55));
    float dif = clamp(dot(n, L), 0.0, 1.0);
    float fres = pow(1.0 - clamp(dot(n, normalize(-rel)), 0.0, 1.0), 2.0);
    vec3 deep = vec3(0.03, 0.20, 0.28), teal = vec3(0.32, 0.86, 0.95), sun = vec3(1.0, 0.70, 0.42);
    vec3 c = mix(deep, teal, clamp(dif * 0.85 + 0.25 * h, 0.0, 1.0)) + sun * pow(dif, 7.0) * 1.3 + teal * fres * 0.35;
    float fog = exp(-v.z * 0.15);
    vCol = c; vA = fog * (1.0 - smoothstep(0.35, 0.95, uDive));
  }`;
  const SEA_FS = `#version 300 es
  precision highp float;
  in vec3 vCol; in float vA; out vec4 o;
  void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.12, length(d)); o = vec4(vCol * a * vA * 1.5, 1.0); }`;


  // light-canvas finish: no vignette, lighter grain
  const HEADL = HEAD + `
  vec3 finishL(vec3 col, vec2 fc, float t){ float g = hash(fc + fract(t) * 100.0); col += (g - 0.5) * 0.012; return mix(vec3(0.953, 0.945, 0.925), col, uFade); }
  vec3 envL(vec3 r){
    vec3 c = mix(vec3(0.70, 0.72, 0.78), vec3(1.0), smoothstep(-0.3, 0.8, r.y));
    c += vec3(1.0) * pow(clamp(dot(r, normalize(vec3(-0.4, 0.9, 0.5))), 0.0, 1.0), 8.0) * 0.9;
    c += vec3(0.95, 0.90, 0.85) * pow(clamp(dot(r, normalize(vec3(0.7, 0.2, 0.6))), 0.0, 1.0), 5.0) * 0.35;
    return c;
  }`;

  // ---------------- coins: glossy coins rolling along a silver ribbon (Bullo's idiom, light canvas) ----------------
  const COINS = HEADL + `
  float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2){
    vec2 e0 = p1-p0, e1 = p2-p1, e2 = p0-p2; vec2 v0 = p-p0, v1 = p-p1, v2 = p-p2;
    vec2 pq0 = v0 - e0*clamp(dot(v0,e0)/dot(e0,e0), 0.0, 1.0);
    vec2 pq1 = v1 - e1*clamp(dot(v1,e1)/dot(e1,e1), 0.0, 1.0);
    vec2 pq2 = v2 - e2*clamp(dot(v2,e2)/dot(e2,e2), 0.0, 1.0);
    float s = sign(e0.x*e2.y - e0.y*e2.x);
    vec2 d = min(min(vec2(dot(pq0,pq0), s*(v0.x*e0.y-v0.y*e0.x)), vec2(dot(pq1,pq1), s*(v1.x*e1.y-v1.y*e1.x))), vec2(dot(pq2,pq2), s*(v2.x*e2.y-v2.y*e2.x)));
    return -sqrt(d.x)*sign(d.y);
  }
  float f(float x){ return 0.40 * sin(x * 0.95 + 0.6) - 0.06 * x; }
  float sdRibbon(vec3 p){
    vec2 q = vec2(abs(p.y - f(p.x)) - 0.06, abs(p.z) - 1.15);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - 0.05;
  }
  vec3 coinPos(int k, float t){
    float fk = float(k);
    float x = mod(t * 0.42 + fk * 2.9 + 1.5, 8.6) - 4.3;
    float r = k == 1 ? 0.42 : 0.50;
    return vec3(x, f(x) + 0.11 + r, (fk - 1.0) * 0.32);
  }
  float sdCoin(vec3 p, int k, float t){
    vec3 c = coinPos(k, t);
    float r = k == 1 ? 0.42 : 0.50, th = 0.07;
    vec3 q = p - c;
    q.xy *= rot(-c.x / r);
    vec2 d = vec2(length(q.xy) - r, abs(q.z) - th);
    float coin = min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - 0.02;
    // the mark, pressed into both faces
    float tri = min(sdTri(q.xy, vec2(-0.30, -0.22), vec2(-0.05, 0.30), vec2(0.18, -0.22)), sdTri(q.xy, vec2(0.02, -0.22), vec2(0.20, 0.10), vec2(0.34, -0.22)));
    float cut = max(tri, (th - 0.018) - abs(q.z));
    return max(coin, -cut);
  }
  float map(vec3 p){
    float d = sdRibbon(p);
    for (int k = 0; k < 3; k++) d = min(d, sdCoin(p, k, uTime));
    return d;
  }
  vec3 nrm(vec3 p){ vec2 e = vec2(0.002, 0.0); return normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx))); }
  float ao(vec3 p, vec3 n){ float o = 0.0, w = 0.5; for (int i = 1; i <= 4; i++) { float h = 0.05 * float(i); o += w * (h - map(p + n * h)); w *= 0.6; } return clamp(1.0 - 2.2 * o, 0.0, 1.0); }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    vec2 ouv = uv + vec2(0.0, 0.62 + 0.45 * step(uRes.x, uRes.y) - 0.9 * uDive);
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 bg = vec3(0.953, 0.945, 0.925);
    vec3 col = bg + vec3(-0.06, -0.03, 0.03) * exp(-length((ouv - vec2(0.0, -0.35)) * vec2(0.7, 1.2)) * 1.6) * keep;
    vec3 ro = vec3(0.0, 2.4, 8.4), ta = vec3(0.0, -0.55, 0.0);
    vec3 fw = normalize(ta - ro), rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0))), up = cross(rt, fw);
    vec3 rd = normalize(fw * 2.1 + rt * ouv.x + up * ouv.y);
    float tt = 0.0; bool hit = false;
    for (int i = 0; i < 120; i++) { vec3 p = ro + rd * tt; float d = map(p); if (d < 0.0015) { hit = true; break; } tt += d * 0.55; if (tt > 16.0) break; }
    if (hit) {
      vec3 p = ro + rd * tt; vec3 n = nrm(p); vec3 R = reflect(rd, n);
      float nv = clamp(dot(n, -rd), 0.0, 1.0);
      float occ = ao(p, n);
      vec3 c;
      float dr = sdRibbon(p);
      float dc = 10.0; int which = 0;
      for (int k = 0; k < 3; k++) { float d = sdCoin(p, k, t); if (d < dc) { dc = d; which = k; } }
      if (dr < dc) {
        vec3 base = vec3(0.80, 0.84, 0.92);
        float grooves = max(smoothstep(0.035, 0.0, abs(fract(p.x * 2.2 + 0.5) - 0.5) - 0.44), smoothstep(0.035, 0.0, abs(fract(p.z * 2.2 + 0.5) - 0.5) - 0.44));
        float dif = 0.55 + 0.45 * clamp(dot(n, normalize(vec3(-0.4, 0.9, 0.5))), 0.0, 1.0);
        c = mix(base * dif, envL(R) * base, 0.5) * (1.0 - 0.12 * grooves);
      } else {
        vec3 base = which == 0 ? vec3(0.82, 0.58, 0.40) : (which == 1 ? vec3(0.68, 0.64, 0.92) : vec3(0.92, 0.50, 0.40));
        vec3 F = base + (1.0 - base) * pow(1.0 - nv, 5.0);
        c = F * envL(R) * 0.95 + base * 0.12 * (0.5 + 0.5 * n.y);
      }
      c *= 0.55 + 0.45 * occ;
      col = mix(col, c, keep);
    }
    o = vec4(finishL(col, fc, t), 1.0);
  }`;

  // ---------------- globe: a dotted globe with payout arcs (Snap's idiom, light canvas) ----------------
  const GLOBE = HEADL + `
  vec2 proj(vec3 p, float a, vec2 gc, float R, out float z){ p.xz = rot(a) * p.xz; z = p.z; return gc + p.xy * R; }
  float segd(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 bg = vec3(0.953, 0.945, 0.925);
    vec2 gc = vec2(0.0 + (uMouse.x - 0.5) * 0.03, -1.12 - 0.55 * step(uRes.x, uRes.y) - 0.9 * uDive);
    float R = 0.98;
    vec2 d = uv - gc; float r = length(d);
    vec3 col = bg + vec3(-0.08, -0.04, 0.04) * exp(-max(r - R, 0.0) * 3.0) * 0.9 * keep;
    float a = t * 0.07;
    if (r < R) {
      float z = sqrt(R * R - r * r);
      vec3 sp = vec3(d.x, d.y, z) / R;
      vec3 body = mix(vec3(0.985, 0.985, 0.99), vec3(0.90, 0.92, 0.96), smoothstep(0.3, 1.0, r / R));
      body *= 0.92 + 0.08 * sp.y;
      vec3 q = sp; q.xz = rot(-a) * q.xz;
      float lat = asin(clamp(q.y, -1.0, 1.0)), lon = atan(q.z, q.x);
      vec2 ll = vec2(lon, lat) / 0.052;
      vec2 cell = floor(ll), f = fract(ll) - 0.5;
      vec2 cc = (cell + 0.5) * 0.052;
      float land = smoothstep(0.50, 0.54, fbm(vec2(cc.x * 1.3, cc.y * 2.0) + 4.0));
      float limb = smoothstep(0.0, 0.35, sp.z);
      float dot1 = smoothstep(0.34, 0.26, length(f * vec2(cos(lat), 1.0))) * land;
      float dot2 = smoothstep(0.16, 0.10, length(f * vec2(cos(lat), 1.0))) * (1.0 - land);
      vec3 c = body;
      c = mix(c, vec3(0.78, 0.84, 0.95), dot2 * limb * 0.9);
      c = mix(c, vec3(0.30, 0.50, 0.96), dot1 * limb * 0.9);
      col = mix(col, c, keep);
    }
    // payout arcs between cities, with a pulse travelling along each
    vec3 pts[6] = vec3[6](vec3(-0.55, 0.45, 0.70), vec3(0.75, 0.30, 0.59), vec3(-0.15, 0.10, 0.98), vec3(0.62, -0.25, 0.74), vec3(-0.82, -0.10, 0.56), vec3(0.20, 0.60, 0.77));
    for (int k = 0; k < 3; k++) {
      float za, zb;
      vec2 A = proj(normalize(pts[k * 2]), a, gc, R, za), B = proj(normalize(pts[k * 2 + 1]), a, gc, R, zb);
      float vis = smoothstep(-0.05, 0.25, min(za, zb)) * keep;
      if (vis <= 0.0) continue;
      vec2 M = (A + B) * 0.5; vec2 C = M + normalize(M - gc) * (0.25 + 0.25 * length(A - B));
      float dmin = 10.0; vec2 prev = A; float ph = fract(t * 0.22 + float(k) * 0.37); vec2 pulse = A; 
      for (int i = 1; i <= 20; i++) { float s = float(i) / 20.0; vec2 P = (1.0 - s) * (1.0 - s) * A + 2.0 * (1.0 - s) * s * C + s * s * B; dmin = min(dmin, segd(uv, prev, P)); prev = P; }
      pulse = (1.0 - ph) * (1.0 - ph) * A + 2.0 * (1.0 - ph) * ph * C + ph * ph * B;
      float line = smoothstep(0.004, 0.0, dmin - 0.001);
      col = mix(col, vec3(0.20, 0.42, 0.95), line * 0.55 * vis);
      col = mix(col, vec3(1.0, 0.65, 0.35), smoothstep(0.016, 0.0, length(uv - pulse)) * vis);
      col = mix(col, vec3(0.20, 0.42, 0.95), smoothstep(0.012, 0.0, length(uv - A)) * vis);
      col = mix(col, vec3(0.20, 0.42, 0.95), smoothstep(0.012, 0.0, length(uv - B)) * vis);
    }
    o = vec4(finishL(col, fc, t), 1.0);
  }`;

  // ---------------- terminal: charcoal, a spectral glow behind the product (Tappy's idiom) ----------------
  const TERMINAL = HEAD + `
  vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    float keep = 1.0 - smoothstep(0.3, 0.9, uDive);
    vec3 col = vec3(0.050, 0.051, 0.060);
    vec2 c0 = vec2((uMouse.x - 0.5) * 0.05, -0.75 - 0.9 * uDive);
    vec2 d = uv - c0; float r = length(d); float ang = atan(d.y, d.x);
    float ring = exp(-pow((r - 0.86) / 0.13, 2.0));
    float hue = fract(ang / 6.2832 + 0.55 + t * 0.015);
    vec3 spec = hsv2rgb(vec3(hue, 0.80, 1.0));
    float upper = smoothstep(-0.15, 0.35, d.y / max(r, 0.001));
    col += spec * ring * 0.42 * upper * keep;
    col += spec * exp(-r * 1.8) * 0.06 * keep;
    col += vec3(0.9, 0.7, 0.6) * exp(-length(uv - vec2(0.0, 0.3 - 0.9 * uDive)) * 2.2) * 0.05 * keep;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- cards: charcoal with a lime glow and a faint grid; the product floats in the DOM (OKX's idiom) ----------------
  const CARDS = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; float t = uTime;
    vec2 uv = (fc - 0.5 * uRes) / uRes.y;
    float keep = 1.0 - smoothstep(0.3, 0.9, uDive);
    vec3 col = vec3(0.055, 0.060, 0.056);
    col += vec3(0.78, 1.0, 0.24) * exp(-length((uv - vec2(0.0, 0.62 - 0.9 * uDive)) * vec2(0.8, 1.3)) * 1.8) * 0.11 * keep;
    float g = smoothstep(0.045, 0.0, length(fract(uv * 12.0 + vec2(0.0, uDive * 2.0)) - 0.5) - 0.012);
    col += g * 0.045 * (0.6 + 0.4 * keep);
    col += stars(uv + vec2(0.0, uDive * 0.2), t, 0.35) * 0.25;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ================= v3: eight more directions, none of them "one object on a plinth" =================
  // ---------------- contour: the massif as a topographic drawing ----------------
  const CONTOUR = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    vec2 m = uMouse - 0.5;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec2 p = uv * 1.15 + vec2(0.30, 0.12) + m * 0.05 + vec2(0.0, 0.45 * uDive);
    vec2 summit = vec2(0.86, 0.08);
    float hgt = fbm(p * 1.5 + vec2(t * 0.012, t * 0.006)) * 0.9;
    hgt += 0.62 * exp(-length((p - summit) * vec2(1.0, 1.45)) * 1.5);
    hgt += 0.22 * exp(-length((p - vec2(0.15, -0.35)) * vec2(0.8, 1.2)) * 1.8);
    float lv = hgt * 24.0;
    float f = fract(lv);
    float px = (fwidth(lv) + 1e-4);
    float d = min(f, 1.0 - f) / px;
    float major = step(mod(floor(lv) + 0.5, 5.0), 1.0);
    float line = (1.0 - smoothstep(0.0, 1.0 + 0.6 * major, d)) * (0.55 + 0.45 * major);
    float sweep = pow(0.5 + 0.5 * sin(hgt * 9.0 - t * 0.9), 10.0);
    float near = smoothstep(1.1, 0.15, length(p - summit));
    vec3 ink = mix(vec3(0.44, 0.48, 0.60), vec3(1.0, 0.70, 0.48), near * 0.9);
    float vis = 0.18 + 0.82 * smoothstep(-0.85, 0.05, uv.x);
    vec3 page = vec3(0.043, 0.051, 0.071);
    vec3 col = page;
    col += ink * line * vis * (0.30 + 0.55 * near + 0.9 * sweep * near) * (0.12 + 0.88 * keep);
    col += vec3(1.0, 0.70, 0.48) * exp(-length((uv - vec2(0.48, -0.02 - 0.9 * uDive)) * vec2(0.9, 1.3)) * 2.2) * 0.07 * keep;
    col += dust(uv + vec2(0.0, 0.9 * uDive), t, vec2(0.5, 0.0), vec3(1.0, 0.8, 0.6)) * 0.35 * keep;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- mesh: a Stripe-style gradient mesh on an ivory canvas ----------------
  const MESH = HEADL + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 bg = vec3(0.953, 0.945, 0.925);
    vec2 q = uv + vec2(0.0, 0.55 * uDive);
    vec2 w = vec2(fbm(q * 1.1 + t * 0.04), fbm(q * 1.1 - t * 0.035 + 5.0)) - 0.5;
    vec2 r = q + w * 1.1 + (uMouse - 0.5) * 0.10;
    vec3 c1 = vec3(1.0, 0.58, 0.40), c2 = vec3(0.52, 0.48, 1.0), c3 = vec3(0.40, 0.78, 1.0), c4 = vec3(1.0, 0.84, 0.40), c5 = vec3(1.0, 0.45, 0.62);
    float b1 = exp(-length(r - vec2(0.62, 0.22 + 0.10 * sin(t * 0.30))) * 2.0);
    float b2 = exp(-length(r - vec2(-0.25, 0.52 + 0.10 * cos(t * 0.26))) * 1.9);
    float b3 = exp(-length(r - vec2(1.05, -0.10 + 0.08 * sin(t * 0.22))) * 2.2);
    float b4 = exp(-length(r - vec2(0.15, -0.05)) * 2.6);
    float b5 = exp(-length(r - vec2(0.30, 0.62)) * 2.4);
    vec3 col = bg;
    col = mix(col, c1, b1 * 0.95); col = mix(col, c2, b2 * 0.80); col = mix(col, c3, b3 * 0.75); col = mix(col, c4, b4 * 0.45); col = mix(col, c5, b5 * 0.55);
    float silk = 0.5 + 0.5 * sin((r.x * 2.6 + r.y * 1.8 + w.x * 5.0) * 2.4 + t * 0.2);
    col = mix(col, col * 1.08 + 0.03, silk * 0.35);
    float band = smoothstep(-0.62, -0.12, uv.y + uv.x * 0.22 + 0.9 * uDive);
    col = mix(bg, col, band * (0.18 + 0.82 * keep));
    o = vec4(finishL(col, fc, t), 1.0);
  }`;

  // ---------------- silk: a lit fabric fold, like a product render ----------------
  const SILK = HEAD + `
  float silk(vec2 p, float t){
    float a = fbm(p * 0.45 + vec2(t * 0.03, -t * 0.02));
    float v = sin(p.x * 1.6 + a * 2.6 + t * 0.20) * 0.55;
    v += sin((p.x * 0.7 + p.y * 1.4) + a * 2.0 - t * 0.14) * 0.42;
    v += sin(p.y * 2.4 + a * 1.4 + t * 0.10) * 0.22;
    v += sin((p.x * 3.4 - p.y * 2.2) + a * 3.0 + t * 0.3) * 0.05;
    return v;
  }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec2 p = uv * 1.6 + vec2(0.4, 0.0) + vec2(0.0, 0.9 * uDive) + (uMouse - 0.5) * 0.12;
    float e = 0.0035;
    float h0 = silk(p, t), hx = silk(p + vec2(e, 0.0), t), hy = silk(p + vec2(0.0, e), t);
    vec3 n = normalize(vec3(-(hx - h0) / e * 0.75, -(hy - h0) / e * 0.75, 1.0));
    vec3 L = normalize(vec3(0.55, 0.55, 0.55)), V = vec3(0.0, 0.0, 1.0), H = normalize(L + V);
    float dif = max(dot(n, L), 0.0);
    float spec = pow(max(dot(n, H), 0.0), 90.0);
    float sheen = pow(max(dot(n, normalize(vec3(-0.6, 0.75, 0.45))), 0.0), 7.0);
    float fres = pow(1.0 - max(n.z, 0.0), 3.0);
    vec3 base = mix(vec3(0.05, 0.035, 0.07), vec3(0.52, 0.15, 0.22), 0.5 + 0.5 * h0 * 0.6);
    vec3 col = base * (0.18 + 1.05 * dif) + vec3(1.0, 0.74, 0.52) * spec * 1.4 + vec3(0.95, 0.45, 0.55) * sheen * 0.28 + vec3(0.55, 0.38, 0.65) * fres * 0.45;
    vec3 page = vec3(0.043, 0.051, 0.071);
    float vis = smoothstep(-0.80, 0.10, uv.x) * smoothstep(-0.62, -0.30, uv.y + 0.9 * uDive * 0.3);
    col = mix(page, col, vis * (0.14 + 0.86 * keep));
    col += dust(uv + vec2(0.0, 0.9 * uDive), t, vec2(0.55, 0.0), vec3(1.0, 0.8, 0.6)) * 0.3 * keep;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- aurora: curtains of light over a dark sky ----------------
  const AURORA = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 col = vec3(0.028, 0.032, 0.052);
    col += stars(uv + vec2(0.0, uDive * 0.25), t, 0.55) * 0.55;
    vec2 q = uv + vec2((uMouse.x - 0.5) * 0.06, 0.6 * uDive);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float x = q.x * 1.25 + fi * 0.9;
      float sway = (fbm(vec2(x * 1.4 + t * 0.045 * (1.0 + fi * 0.3), fi * 3.1 + t * 0.02)) - 0.5) * 0.9;
      float yb = -0.08 + fi * 0.10 + sway;
      float ht = 0.62 + 0.40 * fbm(vec2(x * 2.0 - t * 0.04, fi * 7.0));
      float band = smoothstep(yb - 0.04, yb + 0.14, q.y) * (1.0 - smoothstep(yb + ht * 0.45, yb + ht, q.y));
      float str = pow(noise(vec2(x * 16.0 + fi * 4.0 + t * 0.12, q.y * 0.5)), 2.2);
      float str2 = noise(vec2(x * 42.0 - t * 0.2, fi));
      float v = clamp((q.y - yb) / ht, 0.0, 1.0);
      vec3 cA = vec3(0.30, 0.95, 0.72), cB = vec3(0.50, 0.42, 1.0), cC = vec3(1.0, 0.55, 0.50);
      vec3 c = mix(cA, cB, smoothstep(0.10, 0.70, v)); c = mix(c, cC, smoothstep(0.72, 1.0, v) * 0.7);
      acc += c * band * (0.35 + 0.65 * str) * (0.7 + 0.3 * str2) * (0.60 - fi * 0.14);
    }
    col += acc * (0.22 + 0.78 * keep) * 1.05;
    col += vec3(0.30, 0.9, 0.75) * 0.05 * smoothstep(-0.2, -0.75, uv.y + 0.9 * uDive) * keep;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- chrome: liquid metal, studio lit ----------------
  const CHROME = HEAD + `
  float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float map(vec3 p){
    float t = uTime;
    vec3 a = vec3(sin(t * 0.50) * 0.55, cos(t * 0.40) * 0.42, sin(t * 0.30) * 0.30);
    vec3 b = vec3(cos(t * 0.35) * 0.62, sin(t * 0.55) * 0.50, cos(t * 0.45) * 0.30);
    vec3 c = vec3(sin(t * 0.42 + 2.0) * 0.58, cos(t * 0.33 + 1.0) * 0.56, sin(t * 0.5 + 1.0) * 0.25);
    float d = length(p) - 0.50;
    d = smin(d, length(p - a) - 0.50, 0.42);
    d = smin(d, length(p - b) - 0.44, 0.42);
    d = smin(d, length(p - c) - 0.40, 0.42);
    return d;
  }
  vec3 nrm(vec3 p){ vec2 e = vec2(0.002, 0.0); return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }
  vec3 env(vec3 r){
    float y = r.y;
    vec3 c = mix(vec3(0.10, 0.08, 0.11), vec3(0.26, 0.28, 0.36), smoothstep(-1.0, 1.0, y));
    c = mix(c, vec3(0.03, 0.03, 0.05), smoothstep(0.0, 0.35, abs(y - 0.1)) * 0.5);
    float box1 = smoothstep(0.08, 0.0, abs(y - 0.42) - 0.14) * smoothstep(1.0, 0.1, abs(r.x));
    float box2 = smoothstep(0.04, 0.0, abs(y + 0.30) - 0.035);
    float side = smoothstep(0.35, 0.0, length(vec2(r.x - 0.75, y - 0.05)));
    float lines = pow(0.5 + 0.5 * sin(y * 22.0 + r.x * 2.0), 40.0) * smoothstep(-0.1, 0.5, y) * 0.5;
    c += vec3(1.0, 0.96, 0.92) * box1 * 1.8 + vec3(1.0, 0.70, 0.48) * box2 * 1.0 + vec3(0.62, 0.56, 1.0) * side * 1.1 + vec3(0.9) * lines;
    return c;
  }
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec2 ouv = uv - vec2(uShift, 0.02 + 0.9 * uDive);
    vec2 m = (uMouse - 0.5) * 0.25;
    vec3 ro = vec3(0.0, 0.0, 5.8), rd = normalize(vec3(ouv, -1.9));
    ro.xy += m; rd.xy -= m * 0.2;
    vec3 page = vec3(0.043, 0.051, 0.071);
    vec3 col = page + vec3(0.55, 0.45, 0.9) * 0.06 * exp(-length(ouv) * 1.6) * keep;
    col += dust(ouv, t, vec2(0.0), vec3(1.0, 0.85, 0.7)) * 0.4 * keep;
    float tt = 0.0; bool hit = false; vec3 p = ro;
    for (int i = 0; i < 90; i++) { p = ro + rd * tt; float d = map(p); if (d < 0.0015) { hit = true; break; } if (tt > 12.0) break; tt += d * 0.85; }
    if (hit) {
      vec3 n = nrm(p), R = reflect(rd, n);
      float ndv = clamp(dot(-rd, n), 0.0, 1.0);
      float F = 0.06 + 0.94 * pow(1.0 - ndv, 5.0);
      vec3 tint = mix(vec3(0.80, 0.82, 0.88), vec3(1.0), F);
      vec3 c = env(R) * tint;
      c += vec3(1.0, 0.70, 0.48) * pow(1.0 - ndv, 3.0) * 0.30;
      c += vec3(1.0) * pow(clamp(dot(R, normalize(vec3(0.3, 0.9, 0.4))), 0.0, 1.0), 90.0) * 1.4;
      col = mix(col, c, keep);
    }
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- ink: a plume of warm ink in black water ----------------
  const INK = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec2 src = vec2(0.62, -0.62 - 0.9 * uDive);
    vec2 p = (uv - src) * 1.7 + (uMouse - 0.5) * 0.10;
    p.y -= t * 0.035;
    vec2 q = vec2(fbm(p + vec2(0.0, t * 0.05)), fbm(p + vec2(5.2, 1.3) - t * 0.03));
    vec2 r = vec2(fbm(p + 4.0 * q + vec2(1.7, 9.2) + t * 0.07), fbm(p + 4.0 * q + vec2(8.3, 2.8) - t * 0.05));
    float f = fbm(p + 3.6 * r);
    float mask = exp(-length((uv - src) * vec2(1.15, 0.52)) * 1.25);
    vec3 page = vec3(0.043, 0.051, 0.071);
    vec3 ink = vec3(0.0);
    ink = mix(ink, vec3(0.40, 0.10, 0.16), smoothstep(0.28, 0.58, f));
    ink = mix(ink, vec3(1.0, 0.52, 0.34), smoothstep(0.55, 0.80, f));
    ink = mix(ink, vec3(1.0, 0.90, 0.78), smoothstep(0.80, 0.98, f));
    ink *= 0.4 + 0.6 * length(q);
    vec3 col = page + ink * mask * (0.16 + 0.84 * keep) * 1.25;
    col += vec3(1.0, 0.55, 0.35) * 0.05 * mask * keep;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- type: editorial. the headline is the hero; the canvas is grain and a slow light ----------------
  const TYPE = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 page = vec3(0.043, 0.051, 0.071);
    vec3 col = page;
    vec2 lp = vec2((uMouse.x - 0.5) * 0.2, 0.12 - 0.9 * uDive);
    col += vec3(1.0, 0.72, 0.50) * 0.11 * exp(-length((uv - lp) * vec2(0.65, 1.5)) * 1.5) * keep;
    float sw = exp(-pow((uv.x - uv.y * 0.45 - sin(t * 0.12) * 1.3) * 1.6, 2.0));
    col += sw * vec3(1.0, 0.92, 0.85) * 0.035 * keep;
    float g = hash(fc + fract(t) * 100.0);
    col += (g - 0.5) * 0.05;
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  // ---------------- bento: product first. soft light behind a grid of live tiles ----------------
  const BENTO = HEAD + `
  void main(){
    vec2 fc = gl_FragCoord.xy; vec2 suv = fc / uRes; vec2 uv = (fc - 0.5 * uRes) / uRes.y; float t = uTime;
    float keep = 1.0 - smoothstep(0.35, 0.95, uDive);
    vec3 page = vec3(0.043, 0.051, 0.071);
    vec3 col = page;
    vec2 c0 = vec2(uShift + (uMouse.x - 0.5) * 0.06, 0.0 - 0.9 * uDive);
    col += vec3(1.0, 0.70, 0.48) * 0.16 * exp(-length((uv - c0) * vec2(0.9, 1.1)) * 1.6) * keep;
    col += vec3(0.55, 0.48, 1.0) * 0.07 * exp(-length((uv - c0 - vec2(0.5, 0.4)) * vec2(0.9, 1.1)) * 1.9) * keep;
    vec2 g = fract(uv * 14.0 + vec2(0.0, uDive * 2.0)) - 0.5;
    float dot1 = smoothstep(0.05, 0.0, length(g) - 0.014);
    col += dot1 * 0.05 * (0.3 + 0.7 * exp(-length(uv - c0) * 1.2)) * (0.5 + 0.5 * keep);
    col = aces(col);
    o = vec4(finish(col, suv, fc, t), 1.0);
  }`;

  const SCENES = {
    contour: { fs: CONTOUR, accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ffb27a 50%, #8f9bff 100%)', shift: 0.0 },
    mesh:  { fs: MESH, light: true, accent: '#d2694a', accent2: '#2a2f3a', grad: 'linear-gradient(90deg, #ff8a5c 0%, #8f8cff 50%, #6cc9ff 100%)', shift: 0.0 },
    silk:  { fs: SILK, accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ffb27a 50%, #d86a8a 100%)', shift: 0.0 },
    aurora: { fs: AURORA, accent: '#7ff2c8', accent2: '#d6fff0', grad: 'linear-gradient(90deg, #e2fff4 0%, #7ff2c8 50%, #8f8cff 100%)', shift: 0.0 },
    chrome: { fs: CHROME, accent: '#ffb27a', accent2: '#eef0f6', grad: 'linear-gradient(90deg, #ffffff 0%, #c9ccd6 50%, #ffb27a 100%)', shift: 0.46 },
    ink:   { fs: INK, accent: '#ff9a6a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ff9a6a 50%, #a3304a 100%)', shift: 0.0 },
    type:  { fs: TYPE, accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ffb27a 50%, #ff8a5c 100%)', shift: 0.0 },
    bento: { fs: BENTO, accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ffb27a 50%, #8f8cff 100%)', shift: 0.42 },
    mark:  { fs: MARK,  accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #ffe1c8 0%, #ff9aa8 50%, #8f8cff 100%)', shift: 0.46 },
    sea:   { fs: SEA_BG, points: true, accent: '#7fe0f2', accent2: '#c9f4fb', grad: 'linear-gradient(90deg, #d9fbff 0%, #7fe0f2 50%, #ffb27a 100%)', shift: 0.0 },
    prism: { fs: PRISM, accent: '#c9b8ff', accent2: '#e8e0ff', grad: 'linear-gradient(90deg, #ffffff 0%, #c9b8ff 50%, #ff9a6a 100%)', shift: 0.46 },
    dawn:  { fs: DAWN,  accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ffb27a 50%, #c47cff 100%)', shift: 0.0 },
    coins: { fs: COINS, light: true, accent: '#d2694a', accent2: '#2a2f3a', grad: 'linear-gradient(90deg, #d2694a 0%, #e9a27e 50%, #8f8cff 100%)', shift: 0.0 },
    globe: { fs: GLOBE, light: true, accent: '#2d5df0', accent2: '#2a2f3a', grad: 'linear-gradient(90deg, #2d5df0 0%, #7fa0ff 50%, #ffb27a 100%)', shift: 0.0 },
    terminal: { fs: TERMINAL, moveShot: true, accent: '#ffb27a', accent2: '#ffd9bd', grad: 'linear-gradient(90deg, #fff1e6 0%, #ffb27a 50%, #ff8a5c 100%)', shift: 0.0 },
    cards: { fs: CARDS, accent: '#c6ff3d', accent2: '#e6ffa6', grad: 'linear-gradient(90deg, #f3ffd6 0%, #c6ff3d 50%, #6ee7a0 100%)', shift: 0.0 },
  };
  const VS = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); throw new Error('shader'); } return s; }
  function program(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); throw new Error('link'); } const U = {}; ['uRes', 'uTime', 'uMouse', 'uDive', 'uDeep', 'uFade', 'uShift', 'uGrid'].forEach((n) => (U[n] = gl.getUniformLocation(p, n))); return { p, U }; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const quadVAO = gl.createVertexArray(), ptsVAO = gl.createVertexArray();
  const built = {};
  function build(name) {
    if (built[name]) return built[name];
    const s = SCENES[name];
    const q = program(VS, s.fs);
    gl.bindVertexArray(quadVAO); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const loc = gl.getAttribLocation(q.p, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const pts = s.points ? program(SEA_VS, SEA_FS) : null;
    return (built[name] = { q, pts });
  }
  const GRID = [440, 270];

  // ---- state ----
  let cur = null, name = null, fadeStart = 0, w = 0, h = 0, dpr = 1, mouse = [0.5, 0.5], ml = [0.5, 0.5], dive = 0, diveL = 0, deep = 0, deepL = 0, visible = true;
  const header = document.querySelector('.site-header'), heroCopy = document.querySelector('.hero-copy');
  function applyPalette(s) {
    const r = document.documentElement.style;
    r.setProperty('--accent', s.accent); r.setProperty('--accent-2', s.accent2); r.setProperty('--grad', s.grad);
    r.setProperty('--accent-soft', s.accent + '1f');
  }
  const shot = document.getElementById('shot'), shotHome = shot && shot.parentElement, shotNext = shot && shot.nextSibling, heroWrap = document.querySelector('.hero > .wrap');
  function set(n) {
    if (!SCENES[n]) n = 'mark';
    name = n; cur = build(n); applyPalette(SCENES[n]); fadeStart = performance.now();
    document.documentElement.dataset.hero = n;
    document.documentElement.dataset.theme = SCENES[n].light ? 'light' : 'dark';
    if (shot && heroWrap) { if (SCENES[n].moveShot) heroWrap.appendChild(shot); else if (shot.parentElement !== shotHome) shotHome.insertBefore(shot, shotNext); }
    document.querySelectorAll('[data-hero-pick]').forEach((b) => b.classList.toggle('on', b.dataset.heroPick === n));
    try { history.replaceState(null, '', '?hero=' + n + location.hash); } catch (e) {}
  }
  window.HeroLab = { set, scenes: Object.keys(SCENES), current: () => name };

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.25);
    w = Math.floor(innerWidth * dpr); h = Math.floor(innerHeight * dpr);
    canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h);
  }
  function onScroll() {
    const y = scrollY, vh = innerHeight;
    dive = Math.min(1, Math.max(0, y / (vh * 0.95)));
    const max = Math.max(1, document.documentElement.scrollHeight - vh * 2);
    deep = Math.min(1, Math.max(0, (y - vh) / max));
    if (header) header.classList.toggle('scrolled', y > 24);
    const fade = String(Math.max(0, 1 - y / (vh * 0.45)));
    if (heroCopy) { heroCopy.style.transform = 'translateY(' + (y * 0.22).toFixed(1) + 'px)'; heroCopy.style.opacity = fade; }
  }
  addEventListener('resize', resize); resize();
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  addEventListener('pointermove', (e) => { mouse = [e.clientX / innerWidth, 1 - e.clientY / innerHeight]; }, { passive: true });
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
  set(new URLSearchParams(location.search).get('hero') || canvas.dataset.hero || 'mark');

  const t0 = performance.now();
  function setU(U, t, ease, shift) {
    gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uTime, t); gl.uniform2f(U.uMouse, reduce ? 0.5 : ml[0], reduce ? 0.5 : ml[1]);
    gl.uniform1f(U.uDive, diveL); gl.uniform1f(U.uDeep, deepL); gl.uniform1f(U.uFade, ease); gl.uniform1f(U.uShift, shift);
    if (U.uGrid) gl.uniform2f(U.uGrid, GRID[0], GRID[1]);
  }
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || !cur) return;
    const now = performance.now();
    const t = reduce ? 0 : (now - t0) / 1000;
    const fade = Math.min(1, (now - fadeStart) / 1400);
    const ease = 1 - Math.pow(1 - fade, 3);
    ml[0] += (mouse[0] - ml[0]) * 0.035; ml[1] += (mouse[1] - ml[1]) * 0.035;
    diveL += (dive - diveL) * 0.1; deepL += (deep - deepL) * 0.08;
    const portrait = innerWidth < innerHeight || innerWidth < 900;
    const shift = portrait ? 0.0 : SCENES[name].shift;
    gl.disable(gl.BLEND);
    gl.useProgram(cur.q.p); gl.bindVertexArray(quadVAO); setU(cur.q.U, t, ease, shift);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (cur.pts) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(cur.pts.p); gl.bindVertexArray(ptsVAO); setU(cur.pts.U, t, ease, shift);
      gl.drawArrays(gl.POINTS, 0, GRID[0] * GRID[1]);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    if (name === 'bento') {
      const px = (ml[0] - 0.5) * 2, py = (ml[1] - 0.5) * 2;
      const grid = document.querySelector('.bento');
      if (grid) grid.style.transform = 'translate(' + (px * -8).toFixed(1) + 'px, ' + (py * 6 + diveL * 60).toFixed(1) + 'px)';
    }
    if (name === 'cards') {
      const px = (ml[0] - 0.5) * 2, py = (ml[1] - 0.5) * 2;
      document.querySelectorAll('.float-cards .fc').forEach((el, i) => {
        const depth = 0.6 + (i % 3) * 0.25, bob = Math.sin(t * 0.9 + i * 1.7) * 5;
        el.style.transform = 'translate(calc(var(--x) + ' + (px * 14 * depth).toFixed(1) + 'px), calc(var(--y) + ' + (-py * 10 * depth + bob).toFixed(1) + 'px)) rotate(var(--r)) scale(' + (1 - diveL * 0.2).toFixed(3) + ')';
        el.style.opacity = String(Math.max(0, 1 - diveL * 2.2));
      });
    }
  }
  frame();
})();
