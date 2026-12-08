// Massif: underwater hero, live-style markets, trade simulator, pricing, calculator, payouts feed.
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const fmt2 = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  // ---------- plans and indicative fees (USDC) ----------
  const PLANS = {
    instant: { name: 'Instant', target: null, fees: { 5000: 149, 10000: 299, 25000: 699, 50000: 1349 }, note: 'Instant pays five days after your first trade, then every five days. Each request is between 1% and 5% of initial size.' },
    open:    { name: '1-Step Open', target: 10, fees: { 5000: 39, 10000: 79, 25000: 199, 50000: 379 }, note: 'Open pays on demand once funded, from $25 of gross profit. Each payout resets the balance to initial size.' },
    pro:     { name: '1-Step Pro', target: 12, fees: { 5000: 29, 10000: 59, 25000: 139, 50000: 259 }, note: 'Pro pays on demand once funded, from $25 of gross profit. Total drawdown is 5%.' },
    swift:   { name: '1-Step Swift', target: 9, fees: { 5000: 17, 10000: 42, 25000: 99, 50000: 189 }, note: 'Swift pays on demand once funded, from $25 of gross profit. Total drawdown is 3%, so size positions carefully.' },
  };

  // ---------- hero: under the surface ----------
  (function water() {
    const c = $('#water'); if (!c) return;
    const ctx = c.getContext('2d');
    let w, h, dpr, mx = 0.5, my = 0.3;
    const bubbles = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 4, v: 0.0004 + Math.random() * 0.0012, o: Math.random() * 6 }));
    const motes = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.6 + 0.4, o: Math.random() * 6 }));
    function resize() { dpr = Math.min(devicePixelRatio || 1, 2); w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function draw(t) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0d3a48'); bg.addColorStop(0.45, '#083040'); bg.addColorStop(1, '#06171d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // surface shimmer band
      const sh = ctx.createLinearGradient(0, 0, 0, h * 0.35);
      sh.addColorStop(0, 'rgba(255,217,189,.22)'); sh.addColorStop(1, 'rgba(255,217,189,0)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h * 0.35);
      // light shafts, leaning toward the cursor
      const lean = (mx - 0.5) * 220;
      for (let i = 0; i < 9; i++) {
        const base = w * (0.08 + i * 0.11) + Math.sin(t * 0.00025 + i * 1.3) * 40;
        const width = 50 + (i % 3) * 40;
        const g = ctx.createLinearGradient(base, 0, base + lean, h);
        const a = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.0006 + i));
        g.addColorStop(0, 'rgba(255,217,189,' + (a * 2.2) + ')'); g.addColorStop(0.5, 'rgba(255,178,122,' + a + ')'); g.addColorStop(1, 'rgba(255,178,122,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(base, -20); ctx.lineTo(base + width, -20); ctx.lineTo(base + width * 2.6 + lean, h); ctx.lineTo(base - width * 0.6 + lean, h); ctx.closePath(); ctx.fill();
      }
      // caustic ripples near the surface
      for (let i = 0; i < 14; i++) {
        const px = ((i * 173) % 100) / 100 * w + Math.sin(t * 0.0004 + i) * 50, py = h * 0.04 + ((i * 97) % 100) / 100 * h * 0.3;
        const r = 60 + ((i * 53) % 80);
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(255,217,189,.10)'); g.addColorStop(1, 'rgba(255,217,189,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, r * 1.8, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      }
      // motes drift with the cursor (parallax)
      ctx.fillStyle = 'rgba(255,236,224,.55)';
      for (const m of motes) {
        const x = (m.x + (mx - 0.5) * 0.03 * m.s) * w, y = (m.y + (my - 0.5) * 0.03 * m.s) * h + Math.sin(t * 0.0005 + m.o) * 6;
        ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.001 + m.o)); ctx.fillRect(x, y, m.s, m.s);
      }
      ctx.globalAlpha = 1;
      // bubbles
      for (const b of bubbles) {
        b.y -= b.v; if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); }
        const x = b.x * w + Math.sin(t * 0.0015 + b.o) * 6, y = b.y * h;
        ctx.strokeStyle = 'rgba(255,236,224,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, b.r, 0, Math.PI * 2); ctx.stroke();
      }
      // vignette for text legibility, left side
      const vg = ctx.createLinearGradient(0, 0, w * 0.7, 0);
      vg.addColorStop(0, 'rgba(6,23,29,.55)'); vg.addColorStop(1, 'rgba(6,23,29,0)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    }
    function loop(t) { draw(t); if (!reduce) requestAnimationFrame(loop); }
    resize(); addEventListener('resize', () => { resize(); draw(0); });
    addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; }, { passive: true });
    requestAnimationFrame(loop);
  })();

  // ---------- hero headline rise ----------
  (function rise() {
    const h1 = $('#heroTitle'); if (!h1) return;
    let i = 0;
    h1.querySelectorAll('.l1, .l2').forEach((line) => {
      const words = line.textContent.trim().split(' ');
      line.innerHTML = words.map((wd) => '<span class="word"><span style="animation-delay:' + (i++ * 80 + 80) + 'ms">' + wd + '</span></span>').join(' ');
    });
  })();

  // ---------- scroll reveal: one motion for the whole page ----------
  (function reveal() {
    const groups = ['.section-head > *', '.shot', '.promise .item', '.quote', '.links', '.step', '.pricing-controls', '.plan', '.pricing-foot', '.calc', '.sim', '.proof > .panel', '.stage', '.faq details', '.closing > .wrap > *'];
    const els = [];
    groups.forEach((sel) => document.querySelectorAll(sel).forEach((el) => { if (!el.classList.contains('rv')) { el.classList.add('rv'); els.push(el); } }));
    const seen = new Map();
    els.forEach((el) => { const p = el.parentElement, i = seen.get(p) || 0; seen.set(p, i + 1); el.style.transitionDelay = Math.min(i, 6) * 70 + 'ms'; });
    if (reduce || !('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('in')); return; }
    const ro = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    els.forEach((el) => ro.observe(el));
  })();

  // ---------- strip sparklines ----------
  document.querySelectorAll('canvas.spark').forEach((c) => {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth || 84, h = c.clientHeight || 26;
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = 22, bw = w / n; let v = 0.45;
    for (let i = 0; i < n; i++) {
      v = Math.max(0.15, Math.min(1, v + (Math.random() - 0.42) * 0.3));
      const bh = 3 + v * (h - 3), last = i >= n - 4;
      ctx.fillStyle = last ? '#ffb27a' : 'rgba(255,255,255,.22)';
      ctx.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
  });

  // ---------- counters and on-scroll effects ----------
  function countUp(el) {
    const target = Number(el.dataset.count), start = performance.now(), dur = 1400;
    if (reduce) { el.textContent = target.toLocaleString('en-US'); return; }
    (function step(now) { const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(target * e).toLocaleString('en-US'); if (p < 1) requestAnimationFrame(step); })(start);
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target;
      if (el.dataset.count) countUp(el);
      if (el.id === 'stages') el.querySelectorAll('.stage').forEach((s, i) => setTimeout(() => s.classList.add('lit'), 300 + i * 450));
      io.unobserve(el);
    });
  }, { threshold: 0.3 });
  document.querySelectorAll('[data-count], #stages').forEach((el) => io.observe(el));

  // ---------- live-style markets panel ----------
  (function markets() {
    const rows = $('#mrows'); if (!rows) return;
    const GROUPS = {
      launches: [['PEONY', 'MONTRA', 0.0412, 310.2, true], ['VALLEY', 'HYPE', 1.84, 42.1, true], ['MOONCAT', 'MONTRA', 0.0091, 118.0, true], ['LONGCAT', 'HYPE', 0.62, 54.8], ['HMT', 'HYPE', 211.1, 21.5], ['YTR', 'HYPE', 3.07, -9.7], ['CAMELLIA', 'KNTQ', 0.118, 77.0, true], ['UNSEEN', 'HYPE', 0.0455, 12.9]],
      quotes: [['HYPE', 'USDC', 62.7, 11.15], ['MONTRA', 'USDC', 0.1178, 21.5], ['KNTQ', 'HYPE', 0.0381, 3.4]],
      stocks: [['wNVDAx', 'USDC', 135.4, 2.56], ['wSPYx', 'USDC', 727.8, 0.55], ['wQQQx', 'USDC', 612.3, 1.1], ['EQTSLA', 'USDC', 409.9, 1.63], ['NVDA3L', 'USDC', 18.42, 7.7], ['ANT3L', 'USDC', 4.11, -4.4]],
    };
    let group = 'launches', live = [];
    const colors = ['#ffb27a', '#f0cf7a', '#3ee6a0', '#ff8a6a', '#a6e9f4', '#c9a8ff', '#ff6b7a', '#9fe3c6'];
    function sparkPath(h) { const n = h.length, min = Math.min(...h), max = Math.max(...h), rng = max - min || 1; return h.map((v, i) => (i ? 'L' : 'M') + (i / (n - 1) * 100).toFixed(1) + ' ' + (30 - (v - min) / rng * 26 + 2).toFixed(1)).join(' '); }
    function decimals(p) { return p >= 100 ? 1 : p >= 1 ? 2 : 4; }
    function render() {
      live = GROUPS[group].map((m, i) => { const hist = []; let p = m[2]; for (let k = 0; k < 40; k++) { hist.push(p); p *= Math.exp(gauss() * (group === 'launches' ? 0.02 : 0.004)); } return { sym: m[0], q: m[1], px: m[2], chg: m[3], isNew: !!m[4], hist, color: colors[i % colors.length] }; });
      rows.innerHTML = live.map((m, i) => '<div class="mrow" data-i="' + i + '"><div class="sym"><span class="av" style="background:' + m.color + '">' + m.sym.slice(0, 2) + '</span><div><b>' + m.sym + '<small style="color:var(--muted);font-weight:400"> /' + m.q + '</small>' + (m.isNew ? '<span class="new">NEW</span>' : '') + '</b><small>' + (group === 'launches' ? 'pool fee 1% · liq $' + (25 + ((i * 37) % 180)) + 'K' : group === 'quotes' ? 'quote asset' : 'tokenized stock') + '</small></div></div><svg class="spark" viewBox="0 0 100 34" preserveAspectRatio="none"><path d="' + sparkPath(m.hist) + '" fill="none" stroke="' + (m.chg >= 0 ? '#3ee6a0' : '#ff6b7a') + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg><div class="px">' + m.px.toFixed(decimals(m.px)) + '</div><div class="chg ' + (m.chg >= 0 ? 'up' : 'down') + '">' + (m.chg >= 0 ? '+' : '') + m.chg.toFixed(2) + '%</div></div>').join('');
    }
    function tick() {
      if (reduce) return;
      live.forEach((m, i) => {
        const r = gauss() * (group === 'launches' ? 0.012 : 0.0025);
        const old = m.px; m.px *= Math.exp(r); m.chg += r * 100; m.hist.push(m.px); m.hist.shift();
        const row = rows.querySelector('[data-i="' + i + '"]'); if (!row) return;
        const px = row.querySelector('.px'), chg = row.querySelector('.chg');
        px.textContent = m.px.toFixed(decimals(m.px)); px.classList.remove('flash-up', 'flash-down'); void px.offsetWidth; px.classList.add(m.px >= old ? 'flash-up' : 'flash-down');
        chg.textContent = (m.chg >= 0 ? '+' : '') + m.chg.toFixed(2) + '%'; chg.className = 'chg ' + (m.chg >= 0 ? 'up' : 'down');
        row.querySelector('path').setAttribute('d', sparkPath(m.hist)); row.querySelector('path').setAttribute('stroke', m.chg >= 0 ? '#3ee6a0' : '#ff6b7a');
      });
      const vol = $('#mvol'); if (vol) vol.textContent = '$' + (6.31 + (Date.now() % 100000) / 1e6).toFixed(2) + 'M';
    }
    document.querySelectorAll('#mtabs button').forEach((b) => b.addEventListener('click', () => { group = b.dataset.group; document.querySelectorAll('#mtabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); }));
    render(); setInterval(tick, 900);
  })();

  // ---------- trade simulator ----------
  (function sim() {
    const chart = $('#simChart'); if (!chart) return;
    const ctx = chart.getContext('2d');
    const START = 25000, TARGET = START * 1.10, TOTAL_FLOOR = START * 0.94, DAILY_FLOOR = START * 0.97, FEE = 0.01;
    let px = 0.0412, hist = [], balance = START, pos = null, fees = 0, sizePct = 25, ended = false, startedAt = 0;
    const el = { px: $('#simPx'), chg: $('#simChg'), eq: $('#simEq'), pnl: $('#simPnl'), pos: $('#simPos'), fees: $('#simFees'), pin: $('#simPin'), room: $('#simRoom'), status: $('#simStatus'), log: $('#simLog'), buy: $('#simBuy'), sell: $('#simSell') };
    function log(s) { const d = document.createElement('div'); d.textContent = new Date().toISOString().slice(11, 19) + '  ' + s; el.log.prepend(d); while (el.log.children.length > 6) el.log.lastChild.remove(); }
    function equity() { return balance + (pos ? pos.units * px : 0); }
    function resize() { const dpr = Math.min(devicePixelRatio || 1, 2); chart.width = chart.clientWidth * dpr; chart.height = chart.clientHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function draw() {
      const w = chart.clientWidth, h = chart.clientHeight; ctx.clearRect(0, 0, w, h);
      const n = hist.length, min = Math.min(...hist) * 0.995, max = Math.max(...hist) * 1.005, rng = max - min || 1;
      const X = (i) => 12 + i / (n - 1) * (w - 70), Y = (v) => 14 + (1 - (v - min) / rng) * (h - 28);
      ctx.strokeStyle = 'rgba(255,236,224,.07)'; ctx.lineWidth = 1;
      for (let k = 0; k <= 4; k++) { const y = 14 + k * (h - 28) / 4; ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(w - 58, y); ctx.stroke(); ctx.fillStyle = '#717886'; ctx.font = '10px JetBrains Mono, monospace'; ctx.textAlign = 'left'; ctx.fillText((max - k * rng / 4).toFixed(4), w - 52, y + 3); }
      const up = hist[n - 1] >= hist[0];
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, up ? 'rgba(62,230,160,.28)' : 'rgba(255,107,122,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.beginPath(); hist.forEach((v, i) => i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))); ctx.lineTo(X(n - 1), h); ctx.lineTo(X(0), h); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); hist.forEach((v, i) => i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))); ctx.strokeStyle = up ? '#3ee6a0' : '#ff6b7a'; ctx.lineWidth = 1.8; ctx.stroke();
      if (pos) { const y = Y(pos.entry); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#f0cf7a'; ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(w - 58, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#f0cf7a'; ctx.textAlign = 'left'; ctx.fillText('entry ' + pos.entry.toFixed(4), 16, y - 4); }
      const ly = Y(hist[n - 1]); ctx.fillStyle = '#ffb27a'; ctx.beginPath(); ctx.arc(X(n - 1), ly, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    function update() {
      const eq = equity(), pnl = pos ? pos.units * px - pos.cost : 0;
      el.px.textContent = px.toFixed(4);
      const chg = (px / hist[0] - 1) * 100; el.chg.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(1) + '%'; el.chg.className = chg >= 0 ? 'up' : 'down';
      el.eq.textContent = fmt2(eq); el.eq.className = 'v ' + (eq >= START ? 'up' : 'down');
      el.pnl.textContent = (pnl >= 0 ? '+' : '') + fmt2(pnl); el.pnl.className = 'v ' + (pnl >= 0 ? 'up' : 'down');
      el.pos.textContent = pos ? fmt(pos.cost) + ' long' : 'Flat'; el.fees.textContent = fmt2(fees);
      const p = Math.max(0, Math.min(1, (eq - TOTAL_FLOOR) / (TARGET - TOTAL_FLOOR))); el.pin.style.left = (p * 100) + '%';
      el.room.textContent = 'room: ' + fmt(Math.max(0, eq - Math.max(TOTAL_FLOOR, DAILY_FLOOR))) + ' down · ' + fmt(Math.max(0, TARGET - eq)) + ' up';
      if (!ended) {
        if (eq <= DAILY_FLOOR || eq <= TOTAL_FLOOR) { ended = true; el.status.className = 'status loss'; el.status.innerHTML = '<b>' + (eq <= TOTAL_FLOOR ? 'Total floor hit.' : 'Daily floor hit.') + '</b> Positions closed, account forfeited. No further charges. In the real terminal you would buy a new evaluation; here, hit Reset.'; log('FLOOR HIT at ' + fmt2(eq)); el.buy.disabled = el.sell.disabled = true; }
        else if (eq >= TARGET) { ended = true; el.status.className = 'status win'; el.status.innerHTML = '<b>Target hit. You are funded.</b> A fresh $25,000 funded account opens at full size. From here, 80% of what you make is yours, on demand.'; log('TARGET HIT at ' + fmt2(eq)); el.buy.disabled = el.sell.disabled = true; }
      }
      draw();
    }
    function tick() {
      if (reduce && hist.length > 60) return;
      // launch-style vol: fat tails, occasional pumps
      let r = gauss() * 0.008; if (Math.random() < 0.03) r += (Math.random() < 0.6 ? 1 : -1) * (0.02 + Math.random() * 0.04);
      px *= Math.exp(r); hist.push(px); if (hist.length > 140) hist.shift();
      update();
    }
    function reset() {
      px = 0.0412; hist = [px]; for (let i = 0; i < 60; i++) { px *= Math.exp(gauss() * 0.01); hist.push(px); }
      balance = START; pos = null; fees = 0; ended = false; el.log.innerHTML = ''; el.status.className = 'status';
      el.status.textContent = 'Flat. Price moves every tick. Buy when you like the look of it.'; el.buy.disabled = false; el.sell.disabled = true; update();
    }
    el.buy.addEventListener('click', () => {
      if (pos || ended) return;
      const cost = balance * sizePct / 100, fee = cost * FEE; fees += fee;
      pos = { cost, entry: px * (1 + 0.002), units: (cost - fee) / (px * (1 + 0.002)) }; // 0.2% impact on a thin pool
      balance -= cost; el.buy.disabled = true; el.sell.disabled = false;
      el.status.className = 'status'; el.status.innerHTML = 'Long <b>' + fmt(cost) + '</b> of PEONY at ' + pos.entry.toFixed(4) + '. Pool fee ' + fmt2(fee) + ', 0.2% impact. Sell to close.';
      log('BUY ' + fmt(cost) + ' @ ' + pos.entry.toFixed(4)); update();
    });
    el.sell.addEventListener('click', () => {
      if (!pos || ended) return;
      const exit = px * (1 - 0.002), gross = pos.units * exit, fee = gross * FEE; fees += fee;
      const pnl = gross - fee - pos.cost; balance += gross - fee;
      el.status.className = 'status ' + (pnl >= 0 ? 'win' : 'loss'); el.status.innerHTML = 'Closed at ' + exit.toFixed(4) + ' for <b>' + (pnl >= 0 ? '+' : '') + fmt2(pnl) + '</b>. Equity ' + fmt2(balance) + '.';
      log('SELL @ ' + exit.toFixed(4) + '  pnl ' + (pnl >= 0 ? '+' : '') + fmt2(pnl)); pos = null; el.buy.disabled = false; el.sell.disabled = true; update();
    });
    $('#simReset').addEventListener('click', reset);
    document.querySelectorAll('#simSize button').forEach((b) => b.addEventListener('click', () => { sizePct = Number(b.dataset.size); document.querySelectorAll('#simSize button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
    resize(); addEventListener('resize', () => { resize(); draw(); }); reset(); setInterval(tick, 700);
  })();

  // ---------- pricing: size + split ----------
  let size = 25000, split = 80;
  function priceFor(plan, s, sp) { return Math.round(PLANS[plan].fees[s] * (sp === 90 ? 1.2 : 1)); }
  function setSize(s) {
    size = s;
    document.querySelectorAll('#sizes button[data-size], #calcSizes button[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.size) === s)));
    renderPrices(); const out = $('#calcSizeOut'); if (out) out.textContent = fmt(s); calc();
  }
  function renderPrices() {
    document.querySelectorAll('.plan[data-plan]').forEach((card) => {
      const p = priceFor(card.dataset.plan, size, split), amt = card.querySelector('[data-price]');
      amt.textContent = fmt(p); amt.classList.add('bump'); setTimeout(() => amt.classList.remove('bump'), 260);
      card.querySelector('[data-split]').textContent = 'one-time, ' + split + '/' + (100 - split) + ' split';
      card.querySelector('[data-upg]').textContent = split === 90 ? 'Standard 80/20 split: ' + fmt(priceFor(card.dataset.plan, size, 80)) : 'Upgrade to 90/10 split: ' + fmt(priceFor(card.dataset.plan, size, 90));
    });
  }
  document.querySelectorAll('#sizes button[data-size], #calcSizes button[data-size]').forEach((b) => b.addEventListener('click', () => setSize(Number(b.dataset.size))));
  const splitToggle = $('#splitToggle');
  function setSplit(sp) {
    split = sp; if (splitToggle) splitToggle.checked = sp === 90;
    document.querySelectorAll('#calcSplit button').forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.split) === sp)));
    const o = $('#calcSplitOut'); if (o) o.textContent = sp + ' / ' + (100 - sp);
    renderPrices(); calc();
  }
  if (splitToggle) splitToggle.addEventListener('change', () => setSplit(splitToggle.checked ? 90 : 80));
  document.querySelectorAll('#calcSplit button').forEach((b) => b.addEventListener('click', () => setSplit(Number(b.dataset.split))));

  // ---------- calculator ----------
  let plan = 'open';
  const profitEl = $('#calcProfit');
  function calc() {
    if (!profitEl) return;
    const P = PLANS[plan], pct = Number(profitEl.value), fee = priceFor(plan, size, split);
    let gross = size * pct / 100, note = P.note;
    if (plan === 'instant' && gross > size * 0.05) { gross = size * 0.05; note = 'Instant pays at most 5% of initial size per request, so this is your first payout. Request again five days later.'; }
    const you = gross * split / 100, firm = gross - you, net = you - fee;
    $('#calcProfitOut').textContent = pct + '%'; $('#calcPlanOut').textContent = P.name;
    $('#calcPayout').innerHTML = fmt(you) + '<small>USDC</small>';
    $('#calcGross').textContent = fmt(gross); $('#calcFirm').textContent = fmt(firm) + ' (' + (100 - split) + '%)'; $('#calcFee').textContent = fmt(fee);
    const netEl = $('#calcNet'); netEl.textContent = (net >= 0 ? '+' : '−') + fmt(Math.abs(net)); netEl.style.color = net >= 0 ? 'var(--up)' : 'var(--down)';
    $('#calcRoi').textContent = (you / fee).toFixed(1) + '×'; $('#calcNote').textContent = note;
  }
  document.querySelectorAll('#calcPlans button').forEach((b) => b.addEventListener('click', () => {
    plan = b.dataset.plan; document.querySelectorAll('#calcPlans button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (PLANS[plan].target && profitEl) profitEl.value = PLANS[plan].target; calc();
  }));
  if (profitEl) profitEl.addEventListener('input', calc);
  setSize(25000);

  // ---------- payouts feed ----------
  (function feed() {
    const f = $('#feed'); if (!f) return;
    const names = ['peonymaxi', '0xvalley', 'snipeless', 'kntq_andy', 'longcat', 'driftwood', 'reefrat', 'mooncat_io', 'hypeleon', 'saltwater'];
    const plans = ['25K Open', '10K Instant', '50K Pro', '5K Swift', '25K Pro', '10K Open'];
    const hex = () => '0x' + Math.random().toString(16).slice(2, 6) + '…' + Math.random().toString(16).slice(2, 6);
    function item(ago) { const amt = 40 + Math.round(Math.random() * Math.random() * 2400); return '<div class="row"><div><b>' + names[Math.floor(Math.random() * names.length)] + '</b> · ' + plans[Math.floor(Math.random() * plans.length)] + '<small>' + hex() + ' · HyperEVM · ' + ago + '</small></div><div class="amt">+' + amt.toLocaleString('en-US') + '<small> USDC</small></div></div>'; }
    f.innerHTML = ['2m ago', '9m ago', '27m ago', '1h ago', '3h ago'].map(item).join('');
    if (!reduce) setInterval(() => { f.insertAdjacentHTML('afterbegin', item('just now')); while (f.children.length > 5) f.lastChild.remove(); }, 5200);
  })();

  // ---------- closing: deeper water ----------
  (function deep() {
    const c = $('#deepCanvas'); if (!c) return;
    const ctx = c.getContext('2d'); let w, h, dpr, running = false;
    const bubbles = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), r: 2 + Math.random() * 6, v: 0.0006 + Math.random() * 0.0012, o: Math.random() * 6 }));
    function resize() { dpr = Math.min(devicePixelRatio || 1, 2); w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      const g0 = ctx.createRadialGradient(w / 2, h, 0, w / 2, h, w * 0.8); g0.addColorStop(0, 'rgba(255,178,122,.14)'); g0.addColorStop(1, 'rgba(255,178,122,0)'); ctx.fillStyle = g0; ctx.fillRect(0, 0, w, h);
      for (const b of bubbles) { b.y -= b.v; if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); } const x = b.x * w + Math.sin(t * 0.002 + b.o) * 8, y = b.y * h; ctx.strokeStyle = 'rgba(255,236,224,.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, b.r, 0, Math.PI * 2); ctx.stroke(); }
    }
    const obs = new IntersectionObserver((en) => { running = en[0].isIntersecting; if (running) requestAnimationFrame(loop); });
    function loop(t) { draw(t); if (running && !reduce) requestAnimationFrame(loop); }
    resize(); addEventListener('resize', resize); obs.observe(c); draw(0);
  })();

  // ---------- menu + scroll wiring ----------
  const header = $('#header'), toggle = $('#menuToggle');
  if (toggle) { toggle.addEventListener('click', () => { const open = header.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); }); header.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', () => header.classList.remove('open'))); }
  let ticking = false;
  // product shot flattens as it scrolls into view
  const shot = $('#shot');
  function updateShot() { if (!shot) return; const r = shot.getBoundingClientRect(); const p = Math.max(0, Math.min(1, (innerHeight * 0.85 - r.top) / (innerHeight * 0.5))); shot.style.setProperty('--tilt', (14 - 14 * p).toFixed(2) + 'deg'); }
  addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { updateShot(); ticking = false; }); }, { passive: true });
  updateShot();
})();
