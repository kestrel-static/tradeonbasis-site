// Payout pool page: balance chart with crosshair, flow-of-funds sankeys, analytics, the request ledger, the leaderboard
// and the contracts strip. Example data, deterministic, shaped like the real thing so the page reads as live until the
// contracts are deployed.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const css = (v, d) => (getComputedStyle(document.documentElement).getPropertyValue(v).trim() || d);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seed = 20261207; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const fmtK = (n) => (n >= 1000 ? '$' + (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : '$' + Math.round(n));
  const hex = (n) => { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(rnd() * 16).toString(16); return s; };
  const short = (h) => h.slice(0, 6) + '…' + h.slice(-4);
  const POOL = 184320, RESERVE = 30000, QUEUE = 6120, INSURANCE = 30000;
  const bus = new EventTarget();
  const C = () => ({ ink: css('--ink', '#fff'), ink2: css('--ink-2', '#a3a3a3'), up: css('--up', '#37d67a'), down: css('--down', '#ff5a5a'), muted: css('--muted', '#777'), line: css('--line-3', '#4a4a4a'), line2: css('--line-2', '#262626'), grid: css('--chart-grid', 'rgba(255,255,255,.07)'), mono: css('--font-mono', 'monospace') });
  const setupCanvas = (cv) => { const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight, ctx = cv.getContext('2d'); cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); return { ctx, w, h }; };

  // one history for the whole page: walk backwards from today's balance so the last point matches the headline number
  const series = (n) => {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const bal = new Array(n), out = new Array(n), fees = new Array(n); let b = POOL;
    for (let i = n - 1; i >= 0; i--) {
      bal[i] = b; const pay = r() < 0.72 ? Math.round(300 + r() * r() * 5200) : 0; out[i] = pay;
      const fee = Math.round(900 + r() * 3400) * (n > 100 ? 0.8 : 1); fees[i] = Math.round(fee);
      b = b - fee + pay + (r() - 0.5) * 600; b = Math.max(42000, b);
    }
    return { bal, out, fees };
  };

  // ---------- balance chart ----------
  (function chart() {
    const cv = $('#poolChart'); if (!cv) return;
    const tip = $('#poolTip'), box = cv.parentElement;
    let days = 30, hover = -1, data = series(days), geo = null;
    function draw() {
      const K = C(), { ctx, w, h } = setupCanvas(cv), { bal, out, fees } = data, P = { l: 14, r: 68, t: 22, b: 26 };
      const max = Math.max(...bal) * 1.06, min = Math.min(RESERVE, ...bal) * 0.92;
      const x = (i) => P.l + (i / (bal.length - 1)) * (w - P.l - P.r), y = (v) => P.t + (1 - (v - min) / (max - min)) * (h - P.t - P.b);
      geo = { x, y, P, w, h };
      ctx.font = '10px ' + K.mono; ctx.textBaseline = 'middle';
      for (let k = 0; k <= 4; k++) { const v = min + (max - min) * k / 4, yy = y(v); ctx.strokeStyle = K.grid; ctx.beginPath(); ctx.moveTo(P.l, yy); ctx.lineTo(w - P.r, yy); ctx.stroke(); ctx.fillStyle = K.muted; ctx.textAlign = 'left'; ctx.fillText('$' + Math.round(v / 1000) + 'k', w - P.r + 8, yy); }
      // fees in (faint, up from the baseline) and payouts (solid) as paired bars
      const maxBar = Math.max(...out, ...fees, 1), bw = Math.max(2, (w - P.l - P.r) / bal.length * 0.62), scale = (h - P.t - P.b) * 0.3;
      fees.forEach((v, i) => { if (!v) return; const bh = (v / maxBar) * scale; ctx.fillStyle = K.ink; ctx.globalAlpha = hover === i ? .4 : .14; ctx.fillRect(x(i) - bw / 2, h - P.b - bh, bw, bh); });
      out.forEach((v, i) => { if (!v) return; const bh = (v / maxBar) * scale; ctx.fillStyle = K.up; ctx.globalAlpha = hover === i ? 1 : .6; ctx.fillRect(x(i) - bw / 2, h - P.b - bh, Math.max(2, bw * 0.55), bh); });
      ctx.globalAlpha = 1;
      // reserve
      ctx.setLineDash([4, 4]); ctx.strokeStyle = K.down; ctx.beginPath(); ctx.moveTo(P.l, y(RESERVE)); ctx.lineTo(w - P.r, y(RESERVE)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = K.down; ctx.textAlign = 'left'; ctx.fillText('RESERVE', P.l + 4, y(RESERVE) - 8);
      // balance area + line
      const g = ctx.createLinearGradient(0, P.t, 0, h - P.b); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath(); bal.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v)))); ctx.lineTo(x(bal.length - 1), h - P.b); ctx.lineTo(x(0), h - P.b); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); bal.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v)))); ctx.strokeStyle = K.ink; ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 1;
      // last point
      const lx = x(bal.length - 1), ly = y(bal[bal.length - 1]); ctx.fillStyle = K.ink; ctx.beginPath(); ctx.arc(lx, ly, 3, 0, 7); ctx.fill();
      if (hover < 0) { ctx.textAlign = 'right'; ctx.fillText(fmt(POOL), lx - 8, ly - 10); }
      // time labels
      ctx.fillStyle = K.muted; ctx.textAlign = 'center'; const step = days > 100 ? Math.round(days / 6) : days > 40 ? 15 : 5;
      for (let i = 0; i < bal.length; i += step) { const d = new Date(Date.now() - (bal.length - 1 - i) * 864e5); ctx.fillText(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), x(i), h - 9); }
      // crosshair
      if (hover >= 0) {
        const hx = x(hover), hy = y(bal[hover]);
        ctx.strokeStyle = K.line; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(hx, P.t - 6); ctx.lineTo(hx, h - P.b); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = K.ink; ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, 7); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 7); ctx.fill();
      }
    }
    function showTip(i, px) {
      if (!tip) return; const { bal, out, fees } = data, d = new Date(Date.now() - (bal.length - 1 - i) * 864e5);
      tip.innerHTML = '<b>' + d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + '</b><span>Balance <i>' + fmt(bal[i]) + '</i></span><span>Payouts <i class="up">' + (out[i] ? '-' + fmt(out[i]) : '—') + '</i></span><span>Fees in <i>+' + fmt(fees[i]) + '</i></span>';
      tip.hidden = false; const tw = tip.offsetWidth, left = px + 14 + tw > geo.w - geo.P.r ? px - tw - 14 : px + 14; tip.style.left = left + 'px'; tip.style.top = Math.max(8, geo.y(bal[i]) - 20) + 'px';
    }
    box.addEventListener('pointermove', (e) => { if (!geo) return; const r = cv.getBoundingClientRect(), px = e.clientX - r.left; if (px < geo.P.l || px > geo.w - geo.P.r) return leave(); const i = Math.round((px - geo.P.l) / (geo.w - geo.P.l - geo.P.r) * (data.bal.length - 1)); if (i !== hover) { hover = i; draw(); } showTip(i, geo.x(i)); });
    const leave = () => { if (hover >= 0) { hover = -1; draw(); } if (tip) tip.hidden = true; };
    box.addEventListener('pointerleave', leave);
    function stats() { const { out, fees, bal } = data, n = Math.min(7, out.length); let i = 0, o = 0; for (let k = out.length - n; k < out.length; k++) { i += fees[k]; o += out[k]; } const el = (id, v) => { const e = $(id); if (e) e.textContent = v; }; el('#poolIn', '+' + fmt(i)); el('#poolOut', '-' + fmt(o)); el('#poolNet', (i - o >= 0 ? '+' : '-') + fmt(Math.abs(i - o))); const net = $('#poolNet'); if (net) net.className = i - o >= 0 ? 'up' : 'down'; void bal; }
    draw(); stats(); addEventListener('resize', draw);
    $$('#poolRange button').forEach((b) => b.addEventListener('click', () => { days = Number(b.dataset.days); data = series(days); hover = -1; $$('#poolRange button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); stats(); }));
    const cover = $('#poolCover'); if (cover) cover.textContent = ((POOL - RESERVE) / QUEUE).toFixed(1) + '×';
  })();

  // ---------- flow of funds: two small sankeys ----------
  (function flows() {
    const MAXW = 58; // px, the width of a 100% ribbon
    function build(root, spec) {
      const cols = $('.cols', root), svg = $('.ribbons', root); if (!cols || !svg) return null;
      cols.innerHTML = spec.cols.map((c) => '<div class="col">' + c.map((n) => '<div class="node ' + (n.tone || '') + (n.w === 0 ? ' off' : '') + '" data-id="' + n.id + '"><span class="pct">' + n.pct + '</span><b>' + n.label + '</b><small>' + (n.sub || '') + '</small><em class="v" data-v="' + (n.val || 0) + '">' + (n.val != null ? fmt(n.val) : '') + '</em></div>').join('') + '</div>').join('');
      const svgNS = 'http://www.w3.org/2000/svg';
      function draw() {
        const R = cols.getBoundingClientRect(); if (!R.width) return;
        svg.setAttribute('viewBox', '0 0 ' + R.width + ' ' + R.height); svg.style.width = R.width + 'px'; svg.style.height = R.height + 'px';
        const rect = (id) => { const el = cols.querySelector('[data-id="' + id + '"]'); const r = el.getBoundingClientRect(); return { x1: r.left - R.left, x2: r.right - R.left, yc: r.top - R.top + r.height / 2, h: r.height }; };
        // fan links out so they do not all leave from one point
        const outs = {}, ins = {};
        spec.links.forEach((l) => { (outs[l.from] = outs[l.from] || []).push(l); (ins[l.to] = ins[l.to] || []).push(l); });
        // thin schematic lines, 1.5 to 6.5px by share, leaving and arriving at distinct points on each box edge
        const width = (l) => 1.5 + l.w * 5;
        const offs = (groups) => { const o = {}; Object.keys(groups).forEach((k) => { const ls = groups[k], step = 14; ls.forEach((l, i) => { o[k + '>' + l.from + '>' + l.to] = (i - (ls.length - 1) / 2) * step; }); }); return o; };
        const oo = offs(outs), io = offs(ins);
        const elbow = (x1, y1, x2, y2) => {
          const xm = Math.round((x1 + x2) / 2), dy = y2 - y1;
          if (Math.abs(dy) < 1) return 'M' + x1 + ' ' + y1 + ' H' + x2;
          const r = Math.min(12, Math.abs(dy) / 2, (x2 - x1) / 2), sg = dy > 0 ? 1 : -1;
          return 'M' + x1 + ' ' + y1 + ' H' + (xm - r) + ' Q' + xm + ' ' + y1 + ' ' + xm + ' ' + (y1 + sg * r) + ' V' + (y2 - sg * r) + ' Q' + xm + ' ' + y2 + ' ' + (xm + r) + ' ' + y2 + ' H' + x2;
        };
        svg.innerHTML = '';
        spec.links.forEach((l) => {
          const a = rect(l.from), b = rect(l.to), w = width(l);
          const ya = Math.round(a.yc + oo[l.from + '>' + l.from + '>' + l.to]), yb = Math.round(b.yc + io[l.to + '>' + l.from + '>' + l.to]);
          const x1 = Math.round(a.x2), x2 = Math.round(b.x1);
          const d = elbow(x1, ya, x2, yb);
          const p = document.createElementNS(svgNS, 'path'); p.setAttribute('d', d); p.setAttribute('class', 'rib ' + (l.tone || '') + (l.w === 0 ? ' off' : '')); p.setAttribute('stroke-width', w); p.dataset.from = l.from; p.dataset.to = l.to; svg.appendChild(p);
          [[x1, ya], [x2, yb]].forEach(([cx, cy]) => { const c = document.createElementNS(svgNS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', 2.6); c.setAttribute('class', 'dot ' + (l.tone || '') + (l.w === 0 ? ' off' : '')); c.dataset.from = l.from; c.dataset.to = l.to; svg.appendChild(c); });
          const f = document.createElementNS(svgNS, 'path'); f.setAttribute('d', d); f.setAttribute('class', 'flow' + (l.w === 0 ? ' off' : '')); f.setAttribute('stroke-width', Math.max(1.5, w * 0.6)); f.style.animationDuration = (1.2 + (1 - l.w) * 1.6).toFixed(2) + 's'; f.dataset.from = l.from; f.dataset.to = l.to; svg.appendChild(f);
        });
      }
      $$('.node', cols).forEach((n) => {
        n.addEventListener('pointerenter', () => { root.classList.add('focus'); $$('path, circle', svg).forEach((p) => p.classList.toggle('hi', p.dataset.from === n.dataset.id || p.dataset.to === n.dataset.id)); n.classList.add('hi'); });
        n.addEventListener('pointerleave', () => { root.classList.remove('focus'); $$('.hi', svg).forEach((p) => p.classList.remove('hi')); n.classList.remove('hi'); });
      });
      draw(); addEventListener('resize', draw); if (document.fonts) document.fonts.ready.then(draw); setTimeout(draw, 400); setTimeout(draw, 1400);
      if (window.ResizeObserver) new ResizeObserver(() => draw()).observe(cols); root.closest('.panel')?.addEventListener('transitionend', draw);
      // value tick with a short count and a pulse
      function tick(id, delta) {
        const el = cols.querySelector('[data-id="' + id + '"] .v'); if (!el) return; const from = Number(el.dataset.v || 0), to = from + delta; el.dataset.v = to;
        const node = el.closest('.node'); node.classList.remove('tick'); void node.offsetWidth; node.classList.add('tick');
        if (reduce) { el.textContent = fmt(to); return; }
        const t0 = performance.now(); (function step(t) { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); })(t0);
      }
      return { draw, tick, root, cols };
    }

    // today's fee intake so far (seeded), so the counters start somewhere believable
    const PRICES = [49, 99, 199, 349, 599, 999];
    let today = { n: 0, fee: 0, pool: 0, ref: 0, proto: 0 }; { let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 41; i++) { const f = PRICES[Math.floor(r() * PRICES.length)], refd = r() < 0.3; today.n++; today.fee += f; today.proto += f * 0.03; if (refd) { today.ref += f * 0.15; today.pool += f * 0.82; } else today.pool += f * 0.97; } }
    const feeSpec = (mode) => {
      const ref = mode === 'ref';
      return {
        cols: [
          [{ id: 'fee', label: 'Evaluation fee', pct: '100%', sub: 'paid in USDC at checkout', val: today.fee }],
          [{ id: 'pool', label: 'Payout pool', pct: ref ? '82%' : '97%', sub: 'the money traders are paid from', tone: 'up', val: today.pool, w: ref ? .82 : .97 },
           { id: 'ref', label: 'Referrer', pct: ref ? '15%' : '0%', sub: ref ? 'paid at purchase, in USDC' : 'no referral code used', val: today.ref, w: ref ? .15 : 0 },
           { id: 'proto', label: 'Protocol', pct: '3%', sub: 'gas · indexer · oracles', tone: 'dim', val: today.proto, w: .03 }],
        ],
        links: [{ from: 'fee', to: 'pool', w: ref ? .82 : .97, tone: 'up' }, { from: 'fee', to: 'ref', w: ref ? .15 : 0 }, { from: 'fee', to: 'proto', w: .03, tone: 'dim' }],
      };
    };
    // payouts today (seeded): referrer first (a quarter of the 20% when the trader was referred), insurance 15% of what is left, team the rest
    let paid = { gross: 0, trader: 0, basis: 0, ref: 0, ins: 0, team: 0 }; { let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) splitPay(Math.round((200 + r() * r() * 3000) / 5) * 5, r() < 0.3, paid); }
    function splitPay(g, refd, acc) { const t = g * 0.8, b = g * 0.2, rf = refd ? b * 0.25 : 0, rest = b - rf, ins = rest * 0.15, team = rest - ins; acc.gross += g; acc.trader += t; acc.basis += b; acc.ref += rf; acc.ins += ins; acc.team += team; return { t, b, rf, ins, team }; }
    const paySpec = () => ({
      cols: [
        [{ id: 'gross', label: 'Gross profit', pct: '100%', sub: 'on a funded account, at request', val: paid.gross }],
        [{ id: 'trader', label: 'Trader', pct: '80%', sub: 'USDC to your wallet, paid first', tone: 'up', val: paid.trader, w: .8 },
         { id: 'basis', label: 'Basis', pct: '20%', sub: 'split three ways, pool before team', val: paid.basis, w: .2 }],
        [{ id: 'pref', label: 'Referrer', pct: 'first', sub: 'a quarter of the 20%, if referred', val: paid.ref, w: .05 },
         { id: 'pins', label: 'Insurance', pct: '15%', sub: 'of what is left, until it holds 20% of the pool', tone: 'up', val: paid.ins, w: .0225 },
         { id: 'pteam', label: 'Team', pct: 'the rest', sub: 'waits whenever the pool is under reserve', tone: 'dim', val: paid.team, w: .1275 }],
      ],
      links: [{ from: 'gross', to: 'trader', w: .8, tone: 'up' }, { from: 'gross', to: 'basis', w: .2 }, { from: 'basis', to: 'pref', w: .05 }, { from: 'basis', to: 'pins', w: .0225, tone: 'up' }, { from: 'basis', to: 'pteam', w: .1275, tone: 'dim' }],
    });

    const feeRoot = $('#flowFee .sk'), payRoot = $('#flowPay .sk');
    let fee = feeRoot && build(feeRoot, feeSpec('direct')), pay = payRoot && build(payRoot, paySpec());
    const feeToday = $('#feeToday'); const sayToday = () => { if (feeToday) feeToday.textContent = today.n + ' fees · ' + fmt(today.fee) + ' in, ' + fmt(today.pool) + ' to the pool'; };
    sayToday();
    $$('#feeMode button').forEach((b) => b.addEventListener('click', () => { $$('#feeMode button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fee = build(feeRoot, feeSpec(b.dataset.mode)); }));
    // a fee lands every so often
    if (!reduce && fee) setInterval(() => {
      if (document.hidden) return; const f = PRICES[Math.floor(Math.random() * PRICES.length)], refd = Math.random() < 0.3;
      today.n++; today.fee += f; const pr = f * 0.03, rf = refd ? f * 0.15 : 0, pl = f - pr - rf; today.proto += pr; today.ref += rf; today.pool += pl;
      fee.tick('fee', f); fee.tick('pool', pl); fee.tick('proto', pr); if (rf) fee.tick('ref', rf); sayToday();
      bus.dispatchEvent(new CustomEvent('fee', { detail: { f } }));
    }, 7400);
    // the ledger tells us when a request is paid
    bus.addEventListener('paid', (e) => { if (!pay) return; const { t, b, rf, ins, team } = splitPay(e.detail.gross, e.detail.refd, paid); pay.tick('gross', e.detail.gross); pay.tick('trader', t); pay.tick('basis', b); if (rf) pay.tick('pref', rf); pay.tick('pins', ins); pay.tick('pteam', team); });
  })();

  // ---------- analytics ----------
  (function analytics() {
    const K = C(), d30 = series(30);
    // payouts by plan
    const pb = $('#planBars'); if (pb) {
      const rows = [['25K Open', 21300, 17], ['50K Pro', 24800, 9], ['25K Pro', 14100, 11], ['10K Instant', 12600, 22], ['10K Open', 8900, 15], ['50K Open', 6200, 3], ['5K Swift', 3400, 12], ['25K Swift', 2900, 6]].sort((a, b) => b[1] - a[1]);
      const max = rows[0][1];
      pb.innerHTML = rows.map(([p, v, n], i) => '<div class="hb" style="--i:' + i + '"><span class="k">' + p + '</span><div class="tr"><i style="width:' + (v / max * 100).toFixed(1) + '%"></i></div><span class="v">' + fmt(v) + '<small>' + n + ' payouts</small></span></div>').join('');
    }
    // request → paid histogram
    const ttp = $('#ttpChart'); if (ttp) {
      const bins = [4, 19, 31, 22, 14, 9, 6, 4, 3, 2, 1, 1]; // 2h bins, 0–24h
      const total = bins.reduce((a, b) => a + b, 0); let acc = 0, medBin = 0; for (let i = 0; i < bins.length; i++) { acc += bins[i]; if (acc >= total / 2) { medBin = i + (0.5 - (acc - total / 2) / bins[i]) ; break; } }
      const medH = Math.max(0, medBin) * 2 + 1; const mh = Math.floor(medH), mm = Math.round((medH - mh) * 60); const ml = $('#ttpMedian'); if (ml) ml.textContent = 'Median ' + mh + 'h ' + String(mm).padStart(2, '0') + 'm';
      const draw = () => {
        const { ctx, w, h } = setupCanvas(ttp), P = { l: 10, r: 10, t: 14, b: 22 }, max = Math.max(...bins), n = bins.length, gap = 3, bw = (w - P.l - P.r - gap * (n - 1)) / n;
        ctx.font = '10px ' + K.mono; ctx.textBaseline = 'middle';
        bins.forEach((v, i) => { const bh = (v / max) * (h - P.t - P.b), x = P.l + i * (bw + gap); ctx.fillStyle = i <= medBin ? K.ink : K.line2; ctx.fillRect(x, h - P.b - bh, bw, bh); if (v >= 9) { ctx.fillStyle = i <= medBin ? '#000' : K.ink2; ctx.textAlign = 'center'; ctx.fillText(v, x + bw / 2, h - P.b - 10); } });
        const mx = P.l + (medH / 24) * (w - P.l - P.r); ctx.strokeStyle = K.ink; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(mx, P.t - 4); ctx.lineTo(mx, h - P.b); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = K.ink; ctx.textAlign = mx > w * 0.7 ? 'right' : 'left'; ctx.fillText('MEDIAN', mx + (mx > w * 0.7 ? -6 : 6), P.t);
        ctx.fillStyle = K.muted; ctx.textAlign = 'center'; [0, 6, 12, 18, 24].forEach((hh) => ctx.fillText(hh + 'h', P.l + (hh / 24) * (w - P.l - P.r), h - 8));
      };
      draw(); addEventListener('resize', draw);
    }
    // composition ring
    const ring = $('#ringChart'); if (ring) {
      const segs = [['Free to pay', POOL - INSURANCE - QUEUE, K.ink], ['Insurance', INSURANCE, K.line], ['Queued for traders', QUEUE, K.up]]; const tot = segs.reduce((a, s) => a + s[1], 0);
      const lg = $('#ringLegend'); if (lg) lg.innerHTML = segs.map(([k, v, c]) => '<li><i style="background:' + c + '"></i><span>' + k + '</span><b>' + fmt(v) + '</b><small>' + (v / tot * 100).toFixed(1) + '%</small></li>').join('');
      const draw = () => {
        const { ctx, w, h } = setupCanvas(ring), r = Math.min(w, h) / 2 - 8, cx = w / 2, cy = h / 2; let a = -Math.PI / 2;
        ctx.lineWidth = 14; ctx.lineCap = 'butt';
        segs.forEach(([, v, c]) => { const sw = (v / tot) * Math.PI * 2; ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(cx, cy, r, a + 0.012, a + sw - 0.012); ctx.stroke(); a += sw; });
        ctx.fillStyle = K.ink; ctx.font = '500 18px ' + K.mono; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(fmtK(tot), cx, cy - 7);
        ctx.fillStyle = K.muted; ctx.font = '9.5px ' + K.mono; ctx.fillText('IN THE POOL', cx, cy + 12);
      };
      draw(); addEventListener('resize', draw);
    }
    // fees in vs payouts out, as two small areas
    const spark = (cv, arr, color, max) => { const { ctx, w, h } = setupCanvas(cv), n = arr.length, x = (i) => 6 + i / (n - 1) * (w - 12), y = (v) => 10 + (1 - v / max) * (h - 16); ctx.beginPath(); arr.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v)))); ctx.lineTo(x(n - 1), h - 4); ctx.lineTo(x(0), h - 4); ctx.closePath(); ctx.fillStyle = color; ctx.globalAlpha = .12; ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); arr.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v)))); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x(n - 1), y(arr[n - 1]), 2.5, 0, 7); ctx.fill(); };
    const si = $('#inSpark'), so = $('#outSpark'); if (si && so) {
      const max = Math.max(...d30.fees, ...d30.out) * 1.1, sum = (a) => a.reduce((x, y) => x + y, 0);
      const draw = () => { spark(si, d30.fees, K.up, max); spark(so, d30.out, K.ink2, max); }; draw(); addEventListener('resize', draw);
      const it = $('#inTotal'), ot = $('#outTotal'), pd = $('#posDays'); if (it) it.textContent = '+' + fmt(sum(d30.fees)); if (ot) ot.textContent = '-' + fmt(sum(d30.out)); if (pd) pd.textContent = d30.fees.filter((f, i) => f > d30.out[i]).length;
    }
  })();

  // ---------- contracts ----------
  (function contracts() {
    const tb = $('#contractRows'); if (!tb) return;
    const rows = [
      ['PayoutPool', 'Holds the pool. Only pay(requestId) moves USDC, only to the trader on the request.', fmt(POOL)],
      ['Insurance', 'The reserve. Draws only when the pool is under it and a request is due.', fmt(INSURANCE)],
      ['Checkout', 'Takes fees, routes 97% / 99% to the pool, the rest to the treasury, commissions to referrers.', '$0'],
      ['LedgerRegistry', 'One ledger root per request. The hosted ledger file hashes to it.', '—'],
      ['Treasury', '3-of-4 Safe behind a 48h timelock. Parameter changes are announced with calldata first.', '$5,529'],
    ];
    tb.innerHTML = rows.map(([n, d, b]) => { const a = '0x' + hex(40); return '<tr><td><b>' + n + '</b></td><td class="does">' + d + '</td><td class="addr"><a href="#" title="' + a + ' · example address until deployment" onclick="return false">' + short(a) + '</a></td><td class="mono">' + b + '</td><td><a class="btn small ghost" aria-disabled="true" href="#">Explorer</a></td></tr>'; }).join('');
  })();

  // ---------- ledger ----------
  (function ledger() {
    const tb = $('#ledgerRows'); if (!tb) return;
    const names = ['peonymaxi', '0xvalley', 'snipeless', 'kntq_andy', 'longcat', 'driftwood', 'reefrat', 'mooncat_io', 'hypeleon', 'saltwater', 'bidwall', 'quietfill', 'tapeworm', 'delta_nine', 'orbital'];
    const plans = ['25K Open', '10K Instant', '50K Pro', '5K Swift', '25K Pro', '10K Open', '50K Open', '25K Swift'];
    const stages = ['Finalized', 'Finalized', 'Finalized', 'Paid', 'Verified', 'Requested'];
    let id = 1284, all = [];
    const ago = (m) => (m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago');
    const make = (mins, stage) => { const gross = Math.round((40 + rnd() * rnd() * 3200) / 5) * 5; return { id: id--, who: names[Math.floor(rnd() * names.length)], plan: plans[Math.floor(rnd() * plans.length)], gross, stage: stage || stages[Math.floor(rnd() * stages.length)], root: '0x' + hex(64), tx: '0x' + hex(64), mins, refd: rnd() < 0.3 }; };
    let mins = 2; for (let i = 0; i < 60; i++) { const st = i < 2 ? 'Requested' : i < 5 ? 'Verified' : i < 9 ? 'Paid' : i === 23 ? 'Disputed' : 'Finalized'; all.push(make(mins, st)); mins += 4 + Math.round(rnd() * rnd() * 240); }
    let filter = 'all', shown = 12, freshId = null, movedId = null;
    const row = (r) => '<tr class="' + (r.id === freshId ? 'fresh' : r.id === movedId ? 'moved' : '') + '"><td class="mono">#' + r.id + '</td><td><b>' + r.who + '</b></td><td class="mono">' + r.plan + '</td><td class="mono">' + fmt(r.gross) + '</td><td class="mono up">' + fmt(r.gross * 0.8) + '</td><td><span class="tag ' + r.stage + '">' + r.stage + '</span></td><td class="hash"><b>' + short(r.root) + '</b>' + (r.stage === 'Paid' || r.stage === 'Finalized' ? short(r.tx) : r.stage === 'Disputed' ? 'under review' : 'window open') + '</td><td class="when">' + ago(r.mins) + '</td></tr>';
    const count = $('#ledgerCount');
    function render() {
      const list = all.filter((r) => filter === 'all' || r.stage === filter);
      tb.innerHTML = list.slice(0, shown).map(row).join('') || '<tr><td colspan="8" class="does">Nothing at this stage right now.</td></tr>';
      if (count) count.textContent = 'Showing ' + Math.min(shown, list.length) + ' of ' + (filter === 'all' ? '1,284' : list.length) + ' requests';
      freshId = movedId = null;
    }
    $$('#ledgerTabs button').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.stage; shown = 12; $$('#ledgerTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); }));
    const more = $('#ledgerMore'); if (more) more.addEventListener('click', (e) => { e.preventDefault(); shown += 12; render(); });
    render();
    if (!reduce) setInterval(() => {
      if (document.hidden) return;
      all.forEach((r) => { r.mins += 1; });
      // a request moves on, or a new one arrives
      if (Math.random() < 0.55) {
        const r = all.find((x) => x.stage === 'Requested' && x.mins > 30) || all.find((x) => x.stage === 'Verified') || all.find((x) => x.stage === 'Paid');
        if (r) { r.stage = r.stage === 'Requested' ? 'Verified' : r.stage === 'Verified' ? 'Paid' : 'Finalized'; movedId = r.id; if (r.stage === 'Paid') bus.dispatchEvent(new CustomEvent('paid', { detail: { gross: r.gross, refd: r.refd } })); }
        render();
      } else { id = Math.max(id, 1284) + 1; const r = make(0, 'Requested'); r.id = id; all.unshift(r); freshId = r.id; render(); const win = $('.ledger[data-win]'); if (win) win.dataset.win = 'tradeonbasis.com/pool/ledger · ' + id.toLocaleString('en-US') + ' requests'; }
    }, 9000);
  })();

  // ---------- leaderboard ----------
  (function lb() {
    const tb = $('#lbRows'); if (!tb) return;
    const mk = (syms) => '<span class="mk">' + syms.map((s) => '<span>' + (window.HL ? HL.img(s) : '') + s.replace('xyz:', '').slice(0, 2) + '</span>').join('') + '</span>';
    const DATA = {
      month: [['peonymaxi', 3, 6, 4210, 1180, ['HYPE', 'BTC', 'SOL']], ['0xvalley', 2, 4, 3480, 920, ['ETH', 'HYPE']], ['kntq_andy', 4, 5, 2905, 760, ['BTC', 'xyz:NVDA']], ['longcat', 1, 3, 2140, 980, ['SOL', 'WIF', 'DOGE']], ['snipeless', 2, 2, 1980, 1320, ['HYPE']], ['driftwood', 1, 3, 1660, 540, ['BTC', 'ETH']], ['reefrat', 2, 2, 1410, 610, ['xyz:TSLA', 'xyz:NVDA']], ['hypeleon', 1, 4, 1255, 380, ['HYPE', 'PURR']], ['mooncat_io', 3, 2, 990, 450, ['SUI', 'SEI']], ['saltwater', 1, 1, 820, 820, ['BTC']]],
      life: [['peonymaxi', 5, 31, 18460, 1980, ['HYPE', 'BTC', 'SOL']], ['0xvalley', 3, 22, 14912, 1640, ['ETH', 'HYPE']], ['snipeless', 4, 19, 11305, 1320, ['HYPE', 'ETH']], ['kntq_andy', 6, 17, 9870, 1105, ['BTC', 'xyz:NVDA']], ['longcat', 2, 14, 8114, 980, ['SOL', 'WIF', 'DOGE']], ['driftwood', 3, 12, 6990, 840, ['BTC', 'ETH']], ['reefrat', 2, 9, 5230, 760, ['xyz:TSLA', 'xyz:NVDA']], ['hypeleon', 2, 11, 4870, 610, ['HYPE', 'PURR']], ['mooncat_io', 4, 8, 3360, 450, ['SUI', 'SEI']], ['tapeworm', 1, 6, 2910, 520, ['XRP', 'DOGE']]],
    };
    const render = (k) => { const max = DATA[k][0][3]; tb.innerHTML = DATA[k].map((r, i) => '<tr style="--i:' + i + '"><td class="rank">#' + (i + 1) + '</td><td class="who"><b>' + r[0] + '</b><small>0x' + hex(4) + '…' + hex(4) + '</small></td><td class="mono">' + r[1] + '</td><td class="mono">' + r[2] + '</td><td class="mono up earned"><span>' + fmt(r[3]) + '</span><i style="width:' + (r[3] / max * 100).toFixed(1) + '%"></i></td><td class="mono">' + fmt(r[4]) + '</td><td>' + mk(r[5]) + '</td></tr>').join(''); };
    $$('#lbTabs button').forEach((b) => b.addEventListener('click', () => { $$('#lbTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(b.dataset.k); }));
    render('month');
  })();
  // ---------- v2: the payout queue from GET /api/pool (example rows while the engine is not reachable) ----------
  (function queue() {
    const tb = $('#qRows'); if (!tb) return;
    const API = (() => { let b = window.BASIS_API ? String(window.BASIS_API) : ''; try { const o = new URLSearchParams(location.search).get('api'); if (o && !document.documentElement.dataset.prod && /^https?:\/\/[^/]+$/.test(o)) b = o; } catch (e) {} return b.replace(/\/$/, ''); })(); // dev pages may point at another engine with ?api=
    const n = (v) => (v == null || v === '' ? null : Number(v));
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const money = (v) => (n(v) == null ? '\u2014' : '$' + Math.round(n(v)).toLocaleString('en-US'));
    const when = (t) => { if (!t) return '\u2014'; const d = (Number(t) - Date.now()) / 1000; return d <= 0 ? 'ready' : 'in ' + (d >= 86400 ? Math.round(d / 86400) + 'd' : d >= 3600 ? Math.round(d / 3600) + 'h' : Math.max(1, Math.round(d / 60)) + 'm'); };
    function paint(P, src) {
      const q = Array.isArray(P.queue) ? P.queue : [], cap = n(P.maxPoolBalance) || 0, bal = n(P.balance);
      $('#qCap').textContent = cap ? money(cap) : 'no cap yet';
      $('#qAvail').textContent = money(P.available); $('#qMax').textContent = cap ? money(cap) : 'unlimited';
      $('#qMaxSub').textContent = cap && bal != null ? Math.round(bal / cap * 100) + '% used \u00b7 ' + money(bal) + ' in the pool' : 'cap while unaudited';
      $('#qDeferred').textContent = money(P.deferred); $('#qCredit').textContent = money(P.creditLiability);
      const toTraders = q.reduce((s, r) => s + (n(r.net) != null ? n(r.net) : (n(r.gross) || 0) * 0.8), 0);
      $('#qCount').textContent = q.length ? q.length + ' waiting \u00b7 ' + money(toTraders) + ' to traders' : 'empty';
      tb.innerHTML = q.length ? q.map((r, i) => '<tr><td class="pos">' + (r.position || i + 1) + '</td><td class="mono">#' + esc(r.id) + '</td><td class="mono">#' + esc(r.accountId) + '</td><td class="mono">' + money(r.gross) + '</td><td class="mono up">' + money(r.net != null ? r.net : (n(r.gross) || 0) * 0.8) + '</td><td class="when">' + when(r.readyAt) + '</td><td><span class="tag ' + (r.estimated ? 'estimated' : 'firm') + '" title="' + (r.estimated ? 'The pool does not cover everything ahead of this request yet; the time is an estimate' : 'The pool covers this request and everything ahead of it') + '">' + (r.estimated ? 'estimated' : 'covered') + '</span>' + (r.to === 'credit' ? '<span class="tag credit">credit</span>' : '') + '</td></tr>').join('') : '<tr><td class="empty" colspan="7">Nothing waiting. The next request pays as soon as its window closes.</td></tr>';
      const s = $('#qSrc'); s.textContent = src === 'live' ? 'LIVE FROM THE ENGINE' : 'EXAMPLE DATA \u00b7 ENGINE NOT REACHABLE'; s.className = 'src ' + src;
    }
    const example = () => { const t = Date.now(); return { balance: POOL, available: POOL - INSURANCE - 1200, maxPoolBalance: 250000, deferred: 860, creditLiability: 1200, queue: [[9001, 7001, 1840, 2], [9002, 7002, 620, 5], [9003, 7003, 3120, 9], [9004, 7004, 210, 11]].map(([id, accountId, gross, h], i) => ({ id, accountId, gross, net: gross * 0.8, readyAt: t + h * 3600e3, position: i + 1, estimated: i === 3, to: i === 1 ? 'credit' : 'wallet' })) }; };
    paint(example(), 'example');
    const load = () => { if (!API) return; fetch(API + '/api/pool').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && typeof j === 'object') paint(j, 'live'); }).catch(() => {}); };
    load(); setInterval(() => { if (document.visibilityState !== 'hidden') load(); }, 15000);
  })();
})();
