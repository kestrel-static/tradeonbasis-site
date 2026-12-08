// Basis type lab: sixteen bold display fonts, each paired with one headline effect.
// Shared by type.html (the gallery) and the three sites (?type=<id> on any of them).
//   id      the key used in ?type= and localStorage
//   url     the stylesheet that brings the font in (Google Fonts or Fontshare)
//   family  CSS font-family for headlines      body  optional body font (defaults to the site's own)
//   weight  headline weight                    track letter-spacing      scale   size multiplier
//   upper   force uppercase                    vs    font-variation-settings
//   fx      effect id, see css/type-fx.css
(() => {
  const G = (q) => `https://fonts.googleapis.com/css2?family=${q}&display=swap`;
  const F = (q) => `https://api.fontshare.com/v2/css?f[]=${q}&display=swap`;
  const TYPES = [
    { id: 'unbounded', name: 'Unbounded 900', url: G('Unbounded:wght@400;900'), family: '"Unbounded", sans-serif', weight: 900, track: '-.035em', scale: .78, fx: 'shimmer', note: 'Wide, blocky, built for huge sizes. A light sweeps across the letters.' },
    { id: 'syne', name: 'Syne 800', url: G('Syne:wght@400..800'), family: '"Syne", sans-serif', weight: 800, track: '-.02em', scale: .84, fx: 'chroma', note: 'Quirky extended grotesk. Red and green ghosts jitter like a bad feed.' },
    { id: 'spacegrotesk', name: 'Space Grotesk 700', url: G('Space+Grotesk:wght@400;500;700'), family: '"Space Grotesk", sans-serif', body: '"Space Grotesk", sans-serif', weight: 700, track: '-.045em', scale: 1, fx: 'decode', note: 'The classic crypto grotesk. The headline decodes from noise on load.' },
    { id: 'archivoblack', name: 'Archivo Black', url: G('Archivo+Black'), family: '"Archivo Black", sans-serif', weight: 400, track: '-.03em', scale: .92, fx: 'extrude', note: 'One weight, all of it heavy. Stacked shadows push it off the page.' },
    { id: 'bebas', name: 'Bebas Neue', url: G('Bebas+Neue'), family: '"Bebas Neue", sans-serif', weight: 400, track: '.02em', scale: 1.32, upper: true, fx: 'track', note: 'Condensed poster caps. Letter-spacing snaps tight as it lands.' },
    { id: 'anton', name: 'Anton', url: G('Anton'), family: '"Anton", sans-serif', weight: 400, track: '.01em', scale: 1.14, upper: true, fx: 'outline', note: 'Heavy condensed caps drawn as a glowing outline. Hover fills it in.' },
    { id: 'sora', name: 'Sora 800', url: G('Sora:wght@400;800'), family: '"Sora", sans-serif', body: '"Sora", sans-serif', weight: 800, track: '-.045em', scale: .96, fx: 'glow', note: 'Geometric, slightly techy. The headline is lit from inside.' },
    { id: 'intertight', name: 'Inter Tight 900', url: G('Inter+Tight:wght@500;900'), family: '"Inter Tight", sans-serif', weight: 900, track: '-.055em', scale: 1.02, fx: 'spot', note: 'Inter, squeezed and black. The cursor lights the letters it is near.' },
    { id: 'clash', name: 'Clash Display 700', url: F('clash-display@700'), family: '"Clash Display", sans-serif', weight: 700, track: '-.03em', scale: 1.04, fx: 'gradient', note: 'Fashion-grade display grotesk with a white-to-steel fade.' },
    { id: 'cabinet', name: 'Cabinet Grotesk 800', url: F('cabinet-grotesk@800'), family: '"Cabinet Grotesk", sans-serif', weight: 800, track: '-.04em', scale: 1.04, fx: 'wipe', note: 'Tight, sharp, Swiss. The headline wipes in behind a bright edge.' },
    { id: 'doto', name: 'Doto 900', url: G('Doto:wght@100..900'), family: '"Doto", monospace', weight: 900, track: '0', scale: .88, fx: 'scan', note: 'A dot-matrix board. Scanlines and flicker, like a departures screen.' },
    { id: 'silkscreen', name: 'Silkscreen 700', url: G('Silkscreen:wght@400;700'), family: '"Silkscreen", monospace', weight: 700, track: '0', scale: .62, upper: true, fx: 'pixel', note: 'Pixel caps on a CRT. Pure arcade.' },
    { id: 'bigshoulders', name: 'Big Shoulders 900', url: G('Big+Shoulders+Display:wght@100..900'), family: '"Big Shoulders Display", sans-serif', weight: 900, track: '-.005em', scale: 1.22, upper: true, fx: 'weight', note: 'Chicago-style condensed caps whose weight breathes from thin to black.' },
    { id: 'bricolage', name: 'Bricolage 800', url: G('Bricolage+Grotesque:opsz,wght@12..96,400..800'), family: '"Bricolage Grotesque", sans-serif', weight: 800, track: '-.045em', scale: 1, vs: '"opsz" 96', fx: 'inset', note: 'Characterful grotesk, pressed into the black like a stamp.' },
    { id: 'geist', name: 'Geist 900', url: G('Geist:wght@400;900'), family: '"Geist", sans-serif', body: '"Geist", sans-serif', weight: 900, track: '-.05em', scale: 1, fx: 'blur', note: 'Vercel-clean. Blurs into focus and tightens as it lands.' },
    { id: 'epilogue', name: 'Epilogue 900 Italic', url: G('Epilogue:ital,wght@0,400;0,900;1,900'), family: '"Epilogue", sans-serif', weight: 900, track: '-.04em', scale: .98, fx: 'italic', note: 'Black italic with motion ghosts. Speed.' },
  ];

  const links = new Set();
  const load = (url) => { if (links.has(url)) return; links.add(url); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url; document.head.appendChild(l); };

  // write a type's tokens onto an element (the <html> of a site, or a gallery panel)
  const style = (el, t, body, fx) => {
    el.style.setProperty('--font-display', t.family);
    el.style.setProperty('--display-weight', t.weight);
    el.style.setProperty('--hero-weight', t.weight);
    el.style.setProperty('--hero-track', t.track);
    el.style.setProperty('--display-track', t.track);
    el.style.setProperty('--hero-scale', t.scale || 1);
    el.style.setProperty('--hero-case', t.upper ? 'uppercase' : 'none');
    el.style.setProperty('--display-vs', t.vs || 'normal');
    if (body && t.body) el.style.setProperty('--font', t.body);
    el.dataset.fx = fx || t.fx; el.dataset.type = t.id;
  };

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
  const esc = (s) => s.replace(/[&<>]/g, (c) => ESC[c]);
  // headline resolves from noise, left to right
  const decode = (el, dur = 1300) => {
    const src = el.dataset.src || (el.dataset.src = el.innerHTML);
    // lines keep their own <br>; inside a line, a <span class="kw">…</span> (the logo) is one unit that never scrambles
    const parts = src.split(/(<br[^>]*>)/i).map((p) => (/^<br/i.test(p) ? p : [...p.matchAll(/(<span class="kw"[\s\S]*?<\/span>)|(<[^>]+>)|(&[a-z#0-9]+;)|([\s\S])/gi)].map((m) => (m[1] ? { h: m[1] } : m[2] ? null : m[3] ? { c: m[3] === '&amp;' ? '&' : ' ' } : { c: m[4] })).filter(Boolean)));
    const GL = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789$%#/+-=*';
    const total = Math.max(...parts.map((l) => (typeof l === 'string' ? 0 : l.length)));
    const t0 = performance.now();
    if (el._dec) cancelAnimationFrame(el._dec);
    const f = () => {
      const p = Math.min(1, (performance.now() - t0) / dur);
      const n = Math.floor(p * total * 1.15);
      el.innerHTML = parts.map((l) => (typeof l === 'string' ? l : l.map((u, i) => (u.h ? u.h : u.c === ' ' ? ' ' : i < n ? esc(u.c) : GL[(Math.random() * GL.length) | 0])).join(''))).join('');
      if (p < 1) el._dec = requestAnimationFrame(f); else { el.innerHTML = src; el._dec = 0; }
    };
    f();
  };

  // spot: the cursor lights the letters it is near; left alone (no .aim) the CSS animation wanders the light
  const spot = (el, area) => {
    if (!area || el._spot) return; el._spot = true;
    area.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--hx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); el.style.setProperty('--hy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); el.classList.add('aim'); });
    area.addEventListener('pointerleave', () => { el.classList.remove('aim'); el.style.removeProperty('--hx'); el.style.removeProperty('--hy'); });
  };

  const replay = (el) => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; };

  // run whatever the effect needs in JS. area: the element the pointer is tracked over
  const run = (h1, fx, area) => {
    if (fx === 'decode') decode(h1);
    if (fx === 'spot') spot(h1, area || h1.parentElement);
  };
  const again = (h1, fx) => { if (fx === 'decode') decode(h1); else if (['wipe', 'blur', 'track'].includes(fx)) replay(h1); };

  // apply a type to a whole site
  const apply = (t, fx) => { load(t.url); style(document.documentElement, t, true, fx); };

  window.BASIS_TYPES = TYPES;
  window.BASIS_TYPE = { load, style, apply, run, again, decode, spot };
})();
