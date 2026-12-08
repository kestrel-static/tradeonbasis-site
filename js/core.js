// Massif v3 core: live-style markets, trade simulator, pricing, calculator, payouts feed, counters, scroll reveal.
// Every colour drawn on a canvas is read from the theme's custom properties, so the same file serves all three sites.
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const fmt2 = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const css = (v, fb) => (getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb);
  const C = { accent: css('--accent', '#fff'), accent2: css('--accent-2', '#fff'), up: css('--up', '#37d67a'), down: css('--down', '#ff5a5a'), sun: css('--sun', '#ffd27a'), muted: css('--muted', '#777'), grid: css('--chart-grid', 'rgba(255,255,255,.07)'), sparkDim: css('--spark-dim', 'rgba(255,255,255,.22)'), mono: css('--font-mono', 'monospace') };
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  // ---------- plans and indicative fees (USDC) ----------
  const PLANS = {
    instant: { name: 'Instant', target: null, fees: { 5000: 149, 10000: 299, 25000: 699, 50000: 1349 }, note: 'Instant pays five days after your first trade, then every five days. Each request is between 1% and 5% of initial size.' },
    open:    { name: '1-Step Open', target: 10, fees: { 5000: 39, 10000: 79, 25000: 199, 50000: 379 }, note: 'Open pays on demand once funded, from $25 of gross profit. Each payout resets the balance to initial size.' },
    pro:     { name: '1-Step Pro', target: 12, fees: { 5000: 29, 10000: 59, 25000: 139, 50000: 259 }, note: 'Pro pays on demand once funded, from $25 of gross profit. Total drawdown is 5%.' },
    swift:   { name: '1-Step Swift', target: 9, fees: { 5000: 17, 10000: 42, 25000: 99, 50000: 189 }, note: 'Swift pays on demand once funded, from $25 of gross profit. Total drawdown is 3%, so size positions carefully.' },
  };

  // ---------- splash: the terminal boots once per session, then the page is there ----------
  (function splash() {
    const el = document.getElementById('splash'); if (!el) return;
    if (document.documentElement.classList.contains('nosplash') || reduce) { el.remove(); return; }
    try { sessionStorage.setItem('basis-splash', '1'); } catch (e) { /* private mode */ }
    const cmd = el.querySelector('.cmd'), gl = el.querySelector('.gl');
    window.__splashUntil = Date.now() + 1900;
    const glitch = () => { if (!gl) return; gl.classList.remove('on'); void gl.offsetWidth; gl.classList.add('on'); setTimeout(() => gl.classList.remove('on'), 1050); };
    const say = (t) => { if (cmd) cmd.textContent = t; };
    setTimeout(() => { el.classList.add('logo'); glitch(); say('basis://'); }, 380);
    setTimeout(() => say('connecting to hyperliquid'), 900);
    setTimeout(() => { glitch(); say('pools online'); }, 1250);
    setTimeout(() => el.classList.add('out'), 1800);
    setTimeout(() => el.remove(), 2400);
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

  // ---------- promise strips: a payout queue, an equity pin between the floors, and the chain receipts ----------
  (function promiseViz() {
    const pay = document.querySelector('#vizPay .rows'), fl = document.getElementById('vizFloors'), ch = document.getElementById('vizChain');
    if (!pay || !fl || !ch) return;
    const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
    const addr = () => '0x' + hex(4) + '\u2026' + hex(4);
    const USDC = '<svg class="usdc" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#2775ca"/><path fill="#fff" d="M20.4 18.5c0-2.3-1.4-3.1-4.2-3.4-2-.3-2.4-.8-2.4-1.7s.7-1.5 2-1.5c1.2 0 1.9.4 2.2 1.4.1.2.3.3.5.3h1.1c.2 0 .4-.2.4-.5v-.1c-.3-1.5-1.5-2.6-3-2.8V8.6c0-.3-.2-.5-.5-.5h-1c-.3 0-.5.2-.5.5v1.6c-2 .3-3.3 1.6-3.3 3.3 0 2.2 1.3 3 4.1 3.4 1.9.3 2.5.7 2.5 1.7s-.9 1.7-2.1 1.7c-1.6 0-2.2-.7-2.4-1.6-.1-.3-.3-.4-.5-.4h-1.1c-.2 0-.4.2-.4.5v.1c.3 1.7 1.4 2.9 3.6 3.2v1.6c0 .3.2.5.5.5h1c.3 0 .5-.2.5-.5v-1.6c2-.4 3.4-1.7 3.4-3.6z"/><path fill="#fff" d="M12.6 25.5c-5.2-1.9-7.9-7.7-6-12.9 1-2.8 3.2-4.9 6-5.9.3-.1.4-.3.4-.6v-.9c0-.3-.1-.4-.4-.4h-.1C6.2 6.8 2.7 13.6 4.8 19.9c1.2 3.8 4.1 6.7 7.8 7.9.3.1.5 0 .6-.3v-.9c0-.2-.2-.5-.5-.7zm6.9-20.7c-.3-.1-.5 0-.6.3v.9c0 .2.2.5.5.7 5.2 1.9 7.9 7.7 6 12.9-1 2.8-3.2 4.9-6 5.9-.3.1-.4.3-.4.6v.9c0 .3.1.4.4.4h.1c6.3-2 9.8-8.8 7.7-15.1-1.2-3.8-4.1-6.7-7.8-7.9z"/></svg>';
    const STAGES = ['Requested', 'Verified', 'Paid', 'Finalized'];
    let on = false, tPay, tChain, tFloor, tBlock;
    // payout queue: rows advance a stage, the top row is a fresh request
    const queue = [];
    function paintPay() {
      pay.innerHTML = queue.slice(0, 3).map((r) => '<div class="row"><span class="who">' + r.who + '</span><span class="amt">+' + r.amt.toLocaleString('en-US') + USDC + '</span><span class="st ' + r.st + (r.flash ? ' flash' : '') + '">' + r.st + '</span></div>').join('');
      queue.forEach((r) => { r.flash = false; });
    }
    function tickPay() {
      const i = queue.findIndex((r) => r.st !== 'Finalized');
      if (queue.length < 3 || Math.random() < 0.45) queue.unshift({ who: addr(), amt: Math.round((120 + Math.random() * 2400) / 5) * 5, st: 'Requested', flash: true });
      else if (i >= 0) { const r = queue[i]; r.st = STAGES[Math.min(3, STAGES.indexOf(r.st) + 1)]; r.flash = true; if (r.st === 'Paid') receipt(r); }
      queue.splice(5); paintPay();
      tPay = setTimeout(tickPay, 1700 + Math.random() * 1400);
    }
    // chain receipts: a block counter and a transfer line per paid request
    const lines = ch.querySelector('.lines'), blk = ch.querySelector('.blk b'); let block = 18204311;
    function receipt(r) {
      const ln = document.createElement('div'); ln.className = 'ln typing'; ln.innerHTML = '<span class="fn">USDC.transfer</span>(' + r.who + ', ' + r.amt.toLocaleString('en-US') + ')';
      lines.prepend(ln); while (lines.children.length > 3) lines.lastChild.remove();
      setTimeout(() => { ln.classList.remove('typing'); ln.innerHTML += ' <span class="ok">\u2713</span>'; }, 900 + Math.random() * 600);
    }
    function tickBlock() { block += 1; blk.textContent = block.toLocaleString('en-US'); tBlock = setTimeout(tickBlock, 900 + Math.random() * 400); }
    // the equity pin: a slow random walk between the total floor and the target, pulled back toward zero
    const pin = fl.querySelector('.pin'), eq = fl.querySelector('.eq'); let e = 0.8;
    function tickFloor() {
      e = Math.max(-5.4, Math.min(9.6, e * 0.93 + (Math.random() - 0.46) * 2.4));
      const x = (e + 6) / 16 * 100; pin.style.setProperty('--x', x.toFixed(1) + '%'); pin.className = 'pin ' + (e > 0.05 ? 'up' : e < -0.05 ? 'down' : '');
      eq.textContent = (e >= 0 ? '+' : '\u2212') + Math.abs(e).toFixed(1) + '%'; eq.className = 'eq ' + (e > 0.05 ? 'up' : e < -0.05 ? 'down' : '');
      tFloor = setTimeout(tickFloor, 1100 + Math.random() * 900);
    }
    function start() { if (on || reduce) return; on = true; if (!queue.length) { queue.push({ who: addr(), amt: 960, st: 'Verified' }, { who: addr(), amt: 1280, st: 'Paid' }, { who: addr(), amt: 455, st: 'Finalized' }); receipt(queue[2]); receipt(queue[1]); } tickPay(); tickBlock(); tickFloor(); }
    function stop() { on = false; [tPay, tChain, tFloor, tBlock].forEach(clearTimeout); }
    if (reduce) { queue.push({ who: addr(), amt: 960, st: 'Paid' }, { who: addr(), amt: 1280, st: 'Verified' }, { who: addr(), amt: 455, st: 'Requested' }); paintPay(); receipt(queue[0]); return; }
    const vo = new IntersectionObserver((es) => es.forEach((en) => (en.isIntersecting ? start() : stop())), { threshold: 0.15 });
    vo.observe(document.getElementById('promise'));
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
      ctx.fillStyle = last ? C.accent : C.sparkDim;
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
  if (window.MONTRA) MONTRA.stats().then((st) => {
    if (!st || !st.tokensLaunched) return;
    const n = document.getElementById('stPools'), sub = document.getElementById('stPools24');
    if (n) { n.dataset.count = st.tokensLaunched; if (n.textContent !== '0') n.textContent = Number(st.tokensLaunched).toLocaleString('en-US'); }
    if (sub && st.launched24h) sub.textContent = '+' + Number(st.launched24h).toLocaleString('en-US') + ' launched in 24h';
  });

  // ---------- live-style markets panel ----------
  (function markets() {
    const rows = $('#mrows'); if (!rows) return;
    const GROUPS = {
      perps: [['BTC', 'PERP', 97420, 1.8], ['ETH', 'PERP', 3412, 2.4], ['SOL', 'PERP', 218.4, -1.2], ['HYPE', 'PERP', 62.7, 11.15], ['XRP', 'PERP', 2.41, 0.6], ['DOGE', 'PERP', 0.3182, -2.1], ['SUI', 'PERP', 4.02, 3.3], ['WIF', 'PERP', 2.86, -4.4]],
      launches: [['PEONY', 'MONTRA', 0.0412, 310.2, true], ['VALLEY', 'HYPE', 1.84, 42.1, true], ['MOONCAT', 'MONTRA', 0.0091, 118.0, true], ['LONGCAT', 'HYPE', 0.62, 54.8], ['HMT', 'HYPE', 211.1, 21.5], ['YTR', 'HYPE', 3.07, -9.7], ['CAMELLIA', 'KNTQ', 0.118, 77.0, true], ['UNSEEN', 'HYPE', 0.0455, 12.9]],
      quotes: [['HYPE', 'USDC', 62.7, 11.15], ['MONTRA', 'USDC', 0.1178, 21.5], ['KNTQ', 'HYPE', 0.0381, 3.4]],
      stocks: [['wNVDAx', 'USDC', 135.4, 2.56], ['wSPYx', 'USDC', 727.8, 0.55], ['wQQQx', 'USDC', 612.3, 1.1], ['EQTSLA', 'USDC', 409.9, 1.63], ['NVDA3L', 'USDC', 18.42, 7.7], ['ANT3L', 'USDC', 4.11, -4.4]],
    };
    let group = 'perps', live = [];
    const liveGroups = {};
    const top8 = (list) => list.slice(0, 16).map((m) => [m.sym, 'PERP', m.px, Number(m.chg.toFixed(2))]);
    if (window.HL) HL.load().then((list) => { if (!list || list.length < 8) return; GROUPS.perps = top8(list); liveGroups.perps = true; if (group === 'perps') render(); });
    if (window.MONTRA) MONTRA.load().then((list) => {
      if (!list || list.length < 4) return;
      GROUPS.launches = list.slice(0, 16).map((t) => [t.sym, t.q, t.px, Number(t.chg.toFixed(2)), t.isNew, MONTRA.img(t), MONTRA.esc(t.name) + ' · ' + MONTRA.usd(t.mcap) + ' mcap · ' + MONTRA.usd(t.vol) + ' 24h']);
      liveGroups.launches = true; if (group === 'launches') render();
    });
    if (window.HL) {
      HL.spot().then((list) => { if (!list || list.length < 4) return; GROUPS.quotes = list.slice(0, 16).map((m) => [m.sym, m.q, m.px, Number(m.chg.toFixed(2)), false, HL.spotImg(m.sym, m.evm), 'spot · Hyperliquid']); liveGroups.quotes = true; if (group === 'quotes') render(); });
      HL.stocks().then((list) => { if (!list || list.length < 4) return; GROUPS.stocks = list.slice(0, 16).map((m) => [m.sym, 'PERP', m.px, Number(m.chg.toFixed(2)), false, HL.img('xyz:' + m.sym), 'stock perp · Hyperliquid xyz · up to ' + m.lev + 'x']); liveGroups.stocks = true; if (group === 'stocks') render(); });
    }
    const colors = [C.accent, C.sun, C.up, C.accent2, C.muted, C.accent, C.sun, C.up];
    function sparkPath(h) { const n = h.length, min = Math.min(...h), max = Math.max(...h), rng = max - min || 1; return h.map((v, i) => (i ? 'L' : 'M') + (i / (n - 1) * 100).toFixed(1) + ' ' + (30 - (v - min) / rng * 26 + 2).toFixed(1)).join(' '); }
    function decimals(p) { return p >= 100 ? 1 : p >= 1 ? 2 : 4; }
    const fmtP = (p) => (window.HL ? HL.fmtPx(p) : p.toFixed(decimals(p)));
    function render() {
      live = GROUPS[group].map((m, i) => { const hist = []; let p = m[2]; for (let k = 0; k < 40; k++) { hist.push(p); p *= Math.exp(gauss() * (group === 'launches' ? 0.02 : 0.004)); } return { sym: m[0], q: m[1], px: m[2], chg: m[3], isNew: !!m[4], img: m[5] || '', sub: m[6] || '', hist, color: colors[i % colors.length] }; });
      rows.innerHTML = live.map((m, i) => '<div class="mrow" data-i="' + i + '" style="--i:' + i + '"><div class="sym"><span class="av" style="background:' + m.color + '">' + (m.img || (window.HL && (group === 'perps' || group === 'quotes') ? HL.img(m.sym) : '')) + m.sym.slice(0, 2) + '</span><div><b>' + m.sym + '<small style="color:var(--muted);font-weight:400"> /' + m.q + '</small>' + (m.isNew ? '<span class="new">NEW</span>' : '') + '</b><small>' + (m.sub || (group === 'launches' ? 'pool fee 1% · liq $' + (25 + ((i * 37) % 180)) + 'K' : group === 'perps' ? 'perp · Hyperliquid' : group === 'quotes' ? 'quote asset' : 'tokenized stock')) + '</small></div></div><svg class="spark" viewBox="0 0 100 34" preserveAspectRatio="none"><path d="' + sparkPath(m.hist) + '" fill="none" stroke="' + (m.chg >= 0 ? C.up : C.down) + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg><div class="px">' + fmtP(m.px) + '</div><div class="chg ' + (m.chg >= 0 ? 'up' : 'down') + '">' + (m.chg >= 0 ? '+' : '') + m.chg.toFixed(2) + '%</div></div>').join('');
    }
    function paintRow(i, m, old) {
      const row = rows.querySelector('[data-i="' + i + '"]'); if (!row) return;
      const px = row.querySelector('.px'), chg = row.querySelector('.chg');
      px.textContent = fmtP(m.px); px.classList.remove('flash-up', 'flash-down'); if (m.px !== old) { void px.offsetWidth; px.classList.add(m.px >= old ? 'flash-up' : 'flash-down'); }
      chg.textContent = (m.chg >= 0 ? '+' : '') + m.chg.toFixed(2) + '%'; chg.className = 'chg ' + (m.chg >= 0 ? 'up' : 'down');
      const sp = row.querySelector('.spark path'); if (sp) { sp.setAttribute('d', sparkPath(m.hist)); sp.setAttribute('stroke', m.chg >= 0 ? C.up : C.down); }
    }
    // live groups refresh from the source every 15s instead of random-walking
    setInterval(() => {
      if (group === 'perps' && liveGroups.perps && window.HL) HL.refresh().then((list) => { if (!list || list.length < 8 || group !== 'perps') return; GROUPS.perps = top8(list); live.forEach((m, i) => { const n = GROUPS.perps[i]; if (!n || n[0] !== m.sym) return; const old = m.px; m.px = n[2]; m.chg = n[3]; m.hist.push(m.px); m.hist.shift(); paintRow(i, m, old); }); });
    }, 15000);
    function tick() {
      if (reduce || liveGroups[group]) return;
      live.forEach((m, i) => {
        const r = gauss() * (group === 'launches' ? 0.012 : 0.0025);
        const old = m.px; m.px *= Math.exp(r); m.chg += r * 100; m.hist.push(m.px); m.hist.shift();
        const row = rows.querySelector('[data-i="' + i + '"]'); if (!row) return;
        const px = row.querySelector('.px'), chg = row.querySelector('.chg');
        px.textContent = fmtP(m.px); px.classList.remove('flash-up', 'flash-down'); void px.offsetWidth; px.classList.add(m.px >= old ? 'flash-up' : 'flash-down');
        chg.textContent = (m.chg >= 0 ? '+' : '') + m.chg.toFixed(2) + '%'; chg.className = 'chg ' + (m.chg >= 0 ? 'up' : 'down');
        row.querySelector('path').setAttribute('d', sparkPath(m.hist)); row.querySelector('path').setAttribute('stroke', m.chg >= 0 ? C.up : C.down);
      });
      const vol = $('#mvol'); if (vol) vol.textContent = '$' + (6.31 + (Date.now() % 100000) / 1e6).toFixed(2) + 'M';
    }
    document.querySelectorAll('#mtabs button').forEach((b) => b.addEventListener('click', () => { group = b.dataset.group; document.querySelectorAll('#mtabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); }));
    render(); setInterval(tick, 900);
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

  // ---------- menu + scroll wiring ----------
  const header = $('#header'), toggle = $('#menuToggle');
  if (toggle) { toggle.addEventListener('click', () => { const open = header.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); }); header.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', () => header.classList.remove('open'))); }
  let ticking = false;
  // product shot flattens as it scrolls into view
  const shot = $('#shot');
  function updateShot() { if (!shot) return; const r = shot.getBoundingClientRect(); const p = Math.max(0, Math.min(1, (innerHeight * 0.9 - r.top) / (innerHeight * 0.55))); const e = 1 - Math.pow(1 - p, 3); shot.style.setProperty('--tilt', (-24 + 24 * e).toFixed(2) + 'deg'); shot.style.setProperty('--zoom', (0.74 + 0.26 * e).toFixed(3)); shot.style.setProperty('--rise', (70 - 70 * e).toFixed(1) + 'px'); const lap = shot.querySelector('.laptop'); if (lap) { lap.style.setProperty('--tilt', shot.style.getPropertyValue('--tilt')); lap.style.setProperty('--zoom', shot.style.getPropertyValue('--zoom')); lap.style.setProperty('--rise', shot.style.getPropertyValue('--rise')); } }
  addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { updateShot(); ticking = false; }); }, { passive: true });
  updateShot();
  // the laptop boots when it comes into view: screen on, the logotype glitches, the markets land. Boots again after a long absence.
  (function boot() {
    const screen = shot && shot.querySelector('.laptop .screen'); if (!screen) return;
    const cmd = document.getElementById('bootCmd'), gl = screen.querySelector('.boot .gl');
    const lines = ['basis://terminal', 'connecting to hyperliquid', 'pools online'];
    let timers = [], booted = false, away = null;
    const stage = (k) => { screen.dataset.boot = k; };
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    const glitch = () => { if (!gl) return; gl.classList.remove('on'); void gl.offsetWidth; gl.classList.add('on'); later(() => gl.classList.remove('on'), 1050); };
    function run() {
      if (booted) return; booted = true;
      if (reduce) { screen.classList.add('lit', 'done'); stage('ready'); return; }
      screen.classList.remove('lit', 'done'); stage('on');
      later(() => { stage('logo'); if (cmd) cmd.textContent = lines[0]; }, 520);
      later(glitch, 760);
      later(() => { if (cmd) cmd.textContent = lines[1]; }, 1250);
      later(glitch, 1700);
      later(() => { if (cmd) cmd.textContent = lines[2]; }, 2050);
      later(() => { stage('ready'); screen.classList.add('lit'); }, 2500);
      later(() => screen.classList.add('done'), 3200);
    }
    function reset() { timers.forEach(clearTimeout); timers = []; booted = false; screen.classList.remove('lit', 'done'); stage('off'); if (cmd) cmd.textContent = ''; }
    stage('off');
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { clearTimeout(away); away = null; run(); }
      else if (booted && !away) away = setTimeout(reset, 9000);
    }), { threshold: 0.45 });
    io.observe(screen);
  })();
})();
