// Massif v3 fx: the cursor-lit backgrounds shared by the three sites.
//   .spot            a section whose --x/--y follow the pointer (the .lit layer inside it is masked around that point)
//   .spot.sweep      the light wanders on its own while the pointer is idle (always, on touch screens)
//   .tiles.mk        gets filled with a wall of market tiles
//   canvas.heat      gets a seeded heatmap drawn on it (data-live="1" keeps it drifting)
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = !matchMedia('(hover: hover)').matches;
  const css = (v, fb) => (getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb);
  const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const UP = hex(css('--up', '#37d67a')), DOWN = hex(css('--down', '#ff5a5a'));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // header: solid once the page has moved
  const header = document.getElementById('header');
  const onScroll = () => { if (header) header.classList.toggle('scrolled', scrollY > 24); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // pointer → --x/--y, in the section's own pixels
  document.querySelectorAll('.spot').forEach((sec) => {
    sec.addEventListener('pointermove', (e) => { const r = sec.getBoundingClientRect(); sec.style.setProperty('--x', (e.clientX - r.left) + 'px'); sec.style.setProperty('--y', (e.clientY - r.top) + 'px'); sec.dataset.idle = Date.now(); }, { passive: true });
  });

  // the light wanders when nobody is steering it
  const wander = [...document.querySelectorAll('.spot.sweep')].concat(touch ? [...document.querySelectorAll('.spot:not(.sweep)')] : []);
  if (wander.length && !reduce) {
    const loop = (t) => {
      requestAnimationFrame(loop);
      wander.forEach((sec, i) => {
        if (Date.now() - Number(sec.dataset.idle || 0) < 1500) return;
        const r = sec.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
        const p = i * 1.9;
        sec.style.setProperty('--x', (r.width * (0.5 + 0.42 * Math.sin(t / 2600 + p))) + 'px');
        sec.style.setProperty('--y', (r.height * (0.5 + 0.3 * Math.sin(t / 1900 + 1 + p))) + 'px');
      });
    };
    requestAnimationFrame(loop);
  }

  // market tiles + tape: Hyperliquid perps by volume once the feed answers, a static wall until then. Always enough to fill the hero.
  const fmtPx = (p) => (window.HL ? HL.fmtPx(p) : p.toFixed(2));
  const STATIC = ['BTC', 'ETH', 'SOL', 'HYPE', 'XRP', 'DOGE', 'SUI', 'WIF', 'ARB', 'OP', 'AVAX', 'LINK', 'TIA', 'APT', 'SEI', 'PEPE', 'ONDO', 'ENA', 'JUP', 'TAO', 'INJ', 'STRK', 'LDO', 'AAVE', 'UNI', 'NEAR', 'ATOM', 'DOT', 'ADA', 'BLUR', 'DYDX', 'ZK']
    .map((sym, i) => ({ sym, q: 'PERP', px: Math.abs(Math.cos(i * 1.7)) * (i < 2 ? 40000 : 300) + 0.4, chg: Math.sin(i * 7.3) * 4.2 }));
  const LAUNCH = [['PEONY', 'MONTRA', 0.0412, 310.2], ['VALLEY', 'HYPE', 1.84, 42.1], ['MOONCAT', 'MONTRA', 0.0091, 118.0], ['LONGCAT', 'HYPE', 0.62, 54.8], ['HMT', 'HYPE', 211.1, 21.5], ['YTR', 'HYPE', 3.07, -9.7], ['CAMELLIA', 'KNTQ', 0.118, 77.0], ['UNSEEN', 'HYPE', 0.0455, 12.9]]
    .map(([sym, q, px, chg]) => ({ sym, q, px, chg }));
  const logo = (m) => (m.img && window.MONTRA ? MONTRA.img(m) : window.HL && m.q === 'PERP' ? HL.img(m.sym) : '');
  let perps = STATIC, launches = LAUNCH;
  const tile = (m) => `<div class="${m.chg >= 0 ? 'u' : 'd'}"><span>${logo(m)}${m.sym} <small>/ ${m.q}</small></span><em>${fmtPx(m.px)} <small>${m.isNew && m.noChg ? 'NEW' : (m.chg >= 0 ? '+' : '') + m.chg.toFixed(1) + '%'}</small></em></div>`;
  const wall = (list) => { const out = []; for (let i = 0; out.length < 180; i++) out.push(list[i % list.length]); return out.map(tile).join(''); };
  const mix = (list) => { const out = []; list.forEach((m, i) => { out.push(m); if (i % 5 === 4) out.push(launches[Math.floor(i / 5) % launches.length]); }); return out; };
  const paintTiles = (list) => document.querySelectorAll('.tiles.mk').forEach((t) => { t.innerHTML = wall(mix(list)); });
  const paintTape = (list) => {
    const track = document.querySelector('.tape .track'); if (!track) return;
    const html = mix(list).slice(0, 36).map((m) => `<span>${logo(m)}<b>${m.sym}</b>/${m.q} <i class="${m.chg >= 0 ? 'u' : 'd'}">${m.chg >= 0 ? '+' : ''}${m.chg.toFixed(1)}%</i></span>`).join('');
    track.innerHTML = html + html;
  };
  const repaint = () => { paintTiles(perps); paintTape(perps); };
  repaint();
  if (window.HL) HL.load().then((list) => { if (!list || list.length < 10) return; perps = list.slice(0, 64).map((m) => ({ sym: m.sym, q: 'PERP', px: m.px, chg: m.chg })); repaint(); });
  if (window.MONTRA) MONTRA.load().then((list) => { if (!list || list.length < 4) return; launches = list.slice(0, 16); repaint(); });

  // heatmaps: every .heat canvas in a section shares one field of values; the dim one is grey, the lit one green and red
  document.querySelectorAll('[data-fx="heat"]').forEach((sec) => {
    const cs = sec.querySelectorAll('canvas.heat'); if (!cs.length) return;
    const live = sec.dataset.live === '1' && !reduce;
    const s = Number(sec.dataset.cell || 22); let vals = null, cols = 0, rows = 0, seed = Number(sec.dataset.seed || 7);
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const init = () => {
      cols = Math.ceil(sec.clientWidth / s); rows = Math.ceil(sec.clientHeight / s);
      vals = Float32Array.from({ length: cols * rows }, () => rnd() * 2 - 1);
      cs.forEach((cv) => { cv.width = cv.clientWidth; cv.height = cv.clientHeight; });
      paint();
    };
    const paint = () => {
      cs.forEach((cv) => {
        const k = cv.classList.contains('lit'), ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const v = vals[r * cols + c], a = Math.abs(v);
          ctx.fillStyle = k ? (v > 0 ? rgba(UP, .12 + a * .88) : rgba(DOWN, .12 + a * .88)) : `rgba(255,255,255,${.02 + a * .05})`;
          ctx.fillRect(c * s + 1, r * s + 1, s - 2, s - 2);
        }
      });
    };
    init(); addEventListener('resize', init);
    if (live) {
      const tick = () => {
        const r = sec.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) { for (let i = 0; i < vals.length; i++) { vals[i] += (Math.random() - .5) * .25; vals[i] = Math.max(-1, Math.min(1, vals[i])); } paint(); }
        setTimeout(tick, 420);
      }; tick();
    }
  });

  // borders that light where the cursor is
  if (!touch) document.querySelectorAll('.plan, .step, .promise .item, .stage, .panel').forEach((el) => {
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
  });

  // type lab: ?type=<id> swaps the display font, ?fx=<effect> the headline effect (both remembered).
  // Without either, the site's own default applies: Sweep carries data-fx="decode" on <html> with Bebas Neue in its CSS.
  const TL = window.BASIS_TYPE, TYPES = window.BASIS_TYPES || [], root = document.documentElement;
  const q = new URLSearchParams(location.search);
  const pref = (key, store) => { let v = q.get(key); if (v === 'off' || v === 'default') { localStorage.removeItem(store); return null; } if (v) localStorage.setItem(store, v); else v = localStorage.getItem(store); return v; };
  const tid = pref('type', 'basis-type'), fxo = pref('fx', 'basis-fx');
  const type = TYPES.find((t) => t.id === tid);
  if (type && TL) TL.apply(type, fxo); else if (fxo) root.dataset.fx = fxo;
  const fx = root.dataset.fx;
  if (fx && fx !== 'none' && TL) {
    const h1 = document.querySelector('.hero h1');
    const fam = type ? type.family : css('--font-display', 'sans-serif');
    const ready = (document.fonts && document.fonts.load) ? document.fonts.load(`${type ? type.weight : 400} 40px ${fam}`).catch(() => {}) : Promise.resolve();
    if (h1) ready.then(() => TL.run(h1, fx, document.querySelector('.hero')));
    if (fx === 'decode' && !reduce) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); TL.decode(e.target, 900); } }), { threshold: .4 });
      document.querySelectorAll('.section-head h2, .closing h2').forEach((el) => io.observe(el));
    }
  }
  // the logotype in the headline glitches for half a second every few seconds (the decode swaps the nodes, so look it up each time)
  if (!reduce) { const go = () => { document.querySelectorAll('.gl').forEach((gl) => { gl.classList.remove('on'); void gl.offsetWidth; gl.classList.add('on'); setTimeout(() => gl.classList.remove('on'), 1050); }); setTimeout(go, 3200 + Math.random() * 3600); }; setTimeout(go, Math.max(2600, (window.__splashUntil || 0) - Date.now() + 1500)); }
  const pick = document.getElementById('typepick');
  if (pick && !/(^|\.)tradeonbasis\.com$/.test(location.hostname)) {
    const base = root.dataset.typeName || 'Default';
    const label = (type ? type.name : base) + (fxo && fxo !== (type ? type.fx : root.dataset.fx) ? ' · ' + fxo : '');
    const cur = document.createElement('a'); cur.href = '../type.html'; cur.className = 'on'; cur.textContent = label; cur.title = 'Open the type lab';
    pick.appendChild(cur);
    if (type || fxo) { const off = document.createElement('a'); off.href = '?type=off&fx=off'; off.textContent = 'Reset'; pick.appendChild(off); }
  }

  // hero copy drifts up and fades as the page scrolls
  const copy = document.querySelector('.hero .copy');
  if (copy && !reduce) {
    let last = -1;
    const f = () => { requestAnimationFrame(f); const y = scrollY; if (y === last || y > innerHeight) return; last = y; copy.style.transform = `translate3d(0, ${(y * .18).toFixed(1)}px, 0)`; copy.style.opacity = String(Math.max(0, 1 - y / innerHeight * 1.4)); };
    f();
  }
})();
