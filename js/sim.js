// Trade simulator: the live HYPE perp as 1-minute candles from Hyperliquid, long or short, with draggable
// take-profit / stop-loss lines and the account's floors. Falls back to a synthetic tape when the API is unreachable.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const chart = $('#simChart'); if (!chart) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (v, d) => (getComputedStyle(document.documentElement).getPropertyValue(v).trim() || d);
  const C = { up: css('--up', '#37d67a'), down: css('--down', '#ff5a5a'), sun: css('--sun', '#ffd27a'), muted: css('--muted', '#777'), ink: css('--ink', '#fff'), grid: css('--chart-grid', 'rgba(255,255,255,.07)'), mono: css('--font-mono', 'monospace'), well: css('--well', '#050505') };
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const fmt2 = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = (n) => (n >= 0 ? '+' : '') + fmt2(n);
  const fpx = (p) => (window.HL ? HL.fmtPx(p) : p.toFixed(2));
  const ctx = chart.getContext('2d');
  const START = 25000; let TARGET = START * 1.10, TOTAL_FLOOR = START * 0.94, DAILY_FLOOR = START * 0.97;
  let ov = null, stash = null, engFeed = false; // engine overlay (js/app.js): the server's position on the chart; the ticket and account DOM belong to app.js
  const FEE = 0.00035, SLIP = 0.0002, MARGIN = 0.25, MMR = 0.9; // taker fee, slippage, margin cap, liquidation at 90% of margin lost
  let SPAN = 60000, coin = 'HYPE', tf = '1m', switching = false; const KEEP = 110, PAD = { l: 10, r: 66, t: 14, b: 22 };
  let px = 62.7, candles = [], balance = START, pos = null, fees = 0, lev = 10, ended = false, liveFeed = false;
  let tp = null, sl = null, drag = null, view = null, cross = null, tpPct = 1, slPct = 0.5;
  const liqEl = $('#simLiq');
  const el = { px: $('#simPx'), chg: $('#simChg'), eq: $('#simEq'), pnl: $('#simPnl'), pos: $('#simPos'), fees: $('#simFees'), pin: $('#simPin'), room: $('#simRoom'), status: $('#simStatus'), log: $('#simLog'), long: $('#simLong'), short: $('#simShort'), close: $('#simClose') };
  function log(s) { const d = document.createElement('div'); d.textContent = new Date().toISOString().slice(11, 19) + '  ' + s; el.log.prepend(d); while (el.log.children.length > 6) el.log.lastChild.remove(); }
  const upnl = () => (pos ? pos.dir * (px - pos.entry) / pos.entry * pos.notional : 0);
  const pnlAt = (p) => (pos ? pos.dir * (p - pos.entry) / pos.entry * pos.notional - pos.notional * FEE : 0);
  const equity = () => balance + upnl();
  function buttons() { if (ov) return; el.long.disabled = el.short.disabled = !!pos || ended; el.close.disabled = !pos || ended; chart.style.touchAction = pos ? 'none' : ''; }
  function resize() { const dpr = Math.min(devicePixelRatio || 1, 2); chart.width = chart.clientWidth * dpr; chart.height = chart.clientHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }

  // ----- tape -----
  function pushPrice(p, t) {
    px = p; const last = candles[candles.length - 1];
    if (!last || t - last.t >= SPAN) { candles.push({ t: last ? last.t + SPAN * Math.max(1, Math.floor((t - last.t) / SPAN)) : t - (t % SPAN), o: p, h: p, l: p, c: p }); if (candles.length > KEEP) candles.shift(); }
    else { last.c = p; if (p > last.h) last.h = p; if (p < last.l) last.l = p; }
  }
  function seed() {
    candles = []; let p = 62.7; const t0 = Date.now() - 90 * SPAN;
    for (let i = 0; i < 90; i++) { const o = p; let h = p, l = p; for (let k = 0; k < 8; k++) { p *= Math.exp(gauss() * 0.0011); h = Math.max(h, p); l = Math.min(l, p); } candles.push({ t: t0 + i * SPAN, o, h, l, c: p }); }
    px = p;
  }

  // ----- chart -----
  function hline(v, color, label, dash, alpha, handle, pin) {
    if (!(v > 0)) return;
    const { Y, w, ph } = view; let y = Math.round(Y(v)) + .5, off = 0;
    if (y < PAD.t - 2) { if (!pin) return; off = -1; y = PAD.t + 9; } else if (y > PAD.t + ph + 2) { if (!pin) return; off = 1; y = PAD.t + ph - 9; }
    ctx.save(); ctx.globalAlpha = alpha; ctx.font = '10px ' + C.mono; ctx.textAlign = 'left';
    if (off) { const t = (label || '') + ' ' + fpx(v) + (off < 0 ? ' \u2191' : ' \u2193'), lw = ctx.measureText(t).width + 12; ctx.fillStyle = C.well; ctx.fillRect(PAD.l + 6, y - 9, lw, 17); ctx.strokeStyle = color; ctx.setLineDash([2, 2]); ctx.strokeRect(PAD.l + 6.5, y - 8.5, lw - 1, 16); ctx.fillStyle = color; ctx.fillText(t, PAD.l + 12, y + 3.5); ctx.restore(); return; }
    ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PAD.l, y); ctx.lineTo(w - PAD.r, y); ctx.stroke(); ctx.setLineDash([]);
    const t = fpx(v), tw = ctx.measureText(t).width + 10; ctx.fillStyle = color; ctx.fillRect(w - PAD.r + 2, y - 8, tw, 16); ctx.fillStyle = C.well; ctx.fillText(t, w - PAD.r + 7, y + 3.5);
    if (label) { const lw = ctx.measureText(label).width + 12; ctx.fillStyle = C.well; ctx.fillRect(PAD.l + 6, y - 9, lw, 17); ctx.strokeStyle = color; ctx.strokeRect(PAD.l + 6.5, y - 8.5, lw - 1, 16); ctx.fillStyle = color; ctx.fillText(label, PAD.l + 12, y + 3.5); }
    if (handle) { const hx = w - PAD.r - 12; ctx.fillStyle = C.well; ctx.beginPath(); ctx.arc(hx, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = color; [-2.5, -.5, 1.5].forEach((dy) => ctx.fillRect(hx - 2.5, y + dy, 5, 1)); }
    ctx.restore();
  }
  function draw() {
    const w = chart.clientWidth, h = chart.clientHeight; ctx.clearRect(0, 0, w, h);
    const n = candles.length; if (!n) return;
    let lo = Infinity, hi = -Infinity; candles.forEach((k) => { if (k.l < lo) lo = k.l; if (k.h > hi) hi = k.h; });
    const priceAt = (E) => (pos ? pos.entry * (1 + pos.dir * (E - balance) / pos.notional) : null); // the price where equity meets an account level
    if (pos) [pos.entry, tp, sl, priceAt(DAILY_FLOOR)].forEach((v) => { if (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
    const pad = (hi - lo) * 0.12 || px * 0.002; lo -= pad; hi += pad;
    const rng = hi - lo, pw = w - PAD.l - PAD.r, ph = h - PAD.t - PAD.b, cw = pw / n;
    const X = (i) => PAD.l + (i + 0.5) * cw, Y = (v) => PAD.t + (1 - (v - lo) / rng) * ph, V = (y) => lo + (1 - (y - PAD.t) / ph) * rng;
    view = { X, Y, V, w, h, pw, ph };
    ctx.font = '10px ' + C.mono; ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const y = Math.round(PAD.t + k * ph / 4) + .5; ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(PAD.l, y); ctx.lineTo(w - PAD.r, y); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = 'left'; ctx.fillText(fpx(hi - k * rng / 4), w - PAD.r + 8, y + 3); }
    ctx.fillStyle = C.muted; ctx.textAlign = 'center';
    for (let i = n - 1; i >= 0; i -= 20) { const d = new Date(candles[i].t); ctx.fillText(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), X(i), h - 7); }
    const bw = Math.max(2, Math.floor(cw * 0.62));
    candles.forEach((k, i) => {
      const up = k.c >= k.o, x = Math.round(X(i)) + .5; ctx.strokeStyle = ctx.fillStyle = up ? C.up : C.down;
      ctx.beginPath(); ctx.moveTo(x, Y(k.h)); ctx.lineTo(x, Y(k.l)); ctx.stroke();
      const y1 = Y(Math.max(k.o, k.c)), y2 = Y(Math.min(k.o, k.c)); ctx.fillRect(x - bw / 2 - .5, y1, bw, Math.max(1, y2 - y1));
    });
    hline(px, C.ink, null, [2, 3], .55, false);
    if (pos) {
      hline(pos.entry, C.sun, (pos.dir > 0 ? 'LONG ' : 'SHORT ') + fmt(pos.notional) + ' @ ' + fpx(pos.entry), [4, 4], 1, false);
      hline(pos.liq, C.down, 'LIQ', [2, 4], .8, false, true);
      hline(priceAt(DAILY_FLOOR), C.muted, 'DAILY FLOOR ' + fmt(DAILY_FLOOR), [1, 3], .9, false);
      hline(priceAt(TOTAL_FLOOR), C.muted, 'TOTAL FLOOR ' + fmt(TOTAL_FLOOR), [1, 3], .9, false, true);
      hline(priceAt(TARGET), C.sun, 'TARGET ' + fmt(TARGET), [1, 3], .9, false, true);
      if (tp) hline(tp, C.up, 'TP ' + signed(pnlAt(tp)), [6, 3], 1, true);
      if (sl) hline(sl, C.down, 'SL ' + signed(pnlAt(sl)), [6, 3], 1, true);
    } else if (!ended) {
      // flat: ghost levels for a long at this price, so the toggles move something before you commit
      const liqL = px * (1 - MMR / lev), liqS = px * (1 + MMR / lev);
      if (tpPct) hline(px * (1 + tpPct / 100), C.up, 'TP IF LONG +' + tpPct + '%', [1, 4], .45, false, true);
      if (slPct) hline(px * (1 - slPct / 100), C.down, 'SL IF LONG -' + slPct + '%', [1, 4], .45, false, true);
      hline(liqL, C.down, 'LIQ IF LONG ' + lev + 'x', [1, 4], .4, false, true);
      hline(liqS, C.down, 'LIQ IF SHORT ' + lev + 'x', [1, 4], .4, false, true);
    }
    if (cross && !drag) {
      const { x, y } = cross; if (x >= PAD.l && x <= w - PAD.r && y >= PAD.t && y <= PAD.t + ph) {
        ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = C.muted; ctx.globalAlpha = .8; ctx.lineWidth = 1;
        const i = Math.max(0, Math.min(n - 1, Math.floor((x - PAD.l) / cw))), cx = Math.round(X(i)) + .5, cy = Math.round(y) + .5;
        ctx.beginPath(); ctx.moveTo(cx, PAD.t); ctx.lineTo(cx, PAD.t + ph); ctx.moveTo(PAD.l, cy); ctx.lineTo(w - PAD.r, cy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        ctx.font = '10px ' + C.mono; ctx.textAlign = 'left';
        const pt = fpx(V(y)), pw2 = ctx.measureText(pt).width + 10; ctx.fillStyle = C.ink; ctx.fillRect(w - PAD.r + 2, cy - 8, pw2, 16); ctx.fillStyle = C.well; ctx.fillText(pt, w - PAD.r + 7, cy + 3.5);
        const k = candles[i], d = new Date(k.t), tt = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), tw2 = ctx.measureText(tt).width + 10;
        ctx.textAlign = 'center'; ctx.fillStyle = C.ink; ctx.fillRect(cx - tw2 / 2, h - PAD.b + 3, tw2, 15); ctx.fillStyle = C.well; ctx.fillText(tt, cx, h - PAD.b + 14);
        ctx.textAlign = 'left'; ctx.fillStyle = k.c >= k.o ? C.up : C.down; ctx.fillText('O ' + fpx(k.o) + '  H ' + fpx(k.h) + '  L ' + fpx(k.l) + '  C ' + fpx(k.c), PAD.l + 6, PAD.t - 3);
        ctx.restore();
      }
    }
  }

  // ----- dragging the TP / SL lines -----
  const pt = (e) => { const r = chart.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const near = (y) => { if (!pos || !view) return null; const d = (v) => (v ? Math.abs(view.Y(v) - y) : 1e9), a = d(tp), b = d(sl); if (Math.min(a, b) > 10) return null; return a <= b ? 'tp' : 'sl'; };
  function setLine(k, v) {
    if (!pos) return; const d = pos.dir;
    if (k === 'tp') tp = d > 0 ? Math.max(v, px * 1.0005) : Math.min(v, px * 0.9995);
    else { sl = d > 0 ? Math.min(v, px * 0.9995) : Math.max(v, px * 1.0005); sl = d > 0 ? Math.max(sl, pos.liq * 1.001) : Math.min(sl, pos.liq * 0.999); }
  }
  chart.addEventListener('pointerdown', (e) => { const k = near(pt(e).y); if (!k) return; drag = k; chart.setPointerCapture(e.pointerId); e.preventDefault(); });
  chart.addEventListener('pointermove', (e) => { const p = pt(e); if (drag) { setLine(drag, view.V(p.y)); draw(); return; } cross = e.pointerType === 'touch' ? null : p; chart.style.cursor = near(p.y) ? 'ns-resize' : ''; draw(); });
  chart.addEventListener('pointerleave', () => { cross = null; draw(); });
  const endDrag = () => { if (!drag) return; if (ov) { drag = null; dispatchEvent(new CustomEvent('basis:drag', { detail: { tp, sl } })); return; } document.querySelectorAll('#simLv .chips[data-k="' + drag + '"] button').forEach((b) => b.removeAttribute('aria-pressed')); drag = null; posStatus(); };
  chart.addEventListener('pointerup', endDrag); chart.addEventListener('pointercancel', endDrag);

  // ----- account -----
  function posStatus() {
    if (!pos) return; el.status.className = 'status';
    el.status.innerHTML = (pos.dir > 0 ? 'Long' : 'Short') + ' <b>' + fmt(pos.notional) + '</b> HYPE @ ' + fpx(pos.entry) + ', ' + pos.lev + 'x on ' + fmt(pos.margin) + ' margin. ' + (tp ? '<b>TP ' + fpx(tp) + '</b> (' + signed(pnlAt(tp)) + ')' : '<b>No TP</b>') + ' · ' + (sl ? '<b>SL ' + fpx(sl) + '</b> (' + signed(pnlAt(sl)) + ')' : '<b>No SL</b>') + ' · liq ' + fpx(pos.liq) + '. Drag the lines or use the chips.';
  }
  function flatten(exitPx) {
    const fee = pos.notional * FEE, pnl = pos.dir * (exitPx - pos.entry) / pos.entry * pos.notional;
    fees += fee; balance += pnl - fee; pos = null; tp = sl = null; return { pnl: pnl - fee, exitPx };
  }
  function exitAt(p, why) {
    const was = pos.dir > 0 ? 'Long' : 'Short', exit = p * (1 - pos.dir * SLIP), r = flatten(exit);
    el.status.className = 'status ' + (r.pnl >= 0 ? 'win' : 'loss');
    el.status.innerHTML = '<b>' + (why === 'TP' ? 'Take profit hit.' : 'Stop loss hit.') + '</b> ' + was + ' closed at ' + fpx(exit) + ' for <b>' + signed(r.pnl) + '</b> after fees. Equity ' + fmt2(balance) + '.';
    log(why + ' @ ' + fpx(exit) + '  pnl ' + signed(r.pnl)); buttons();
  }
  function update() {
    if (ov) { el.px.textContent = fpx(px); const c = candles.length ? (px / candles[0].o - 1) * 100 : 0; el.chg.textContent = (c >= 0 ? '+' : '') + c.toFixed(2) + '%'; el.chg.className = c >= 0 ? 'up' : 'down'; draw(); dispatchEvent(new CustomEvent('basis:sim', { detail: Object.assign({}, ov, { px, coin, lev, pos, tp, sl }) })); return; }
    if (pos && !ended) {
      if (tp && pos.dir * (px - tp) >= 0) exitAt(tp, 'TP');
      else if (sl && pos.dir * (px - sl) <= 0) exitAt(sl, 'SL');
      else if (-upnl() >= pos.margin * MMR) {
        const was = pos.dir > 0 ? 'long' : 'short', r = flatten(px); balance = Math.max(balance, 0);
        el.status.className = 'status loss'; el.status.innerHTML = '<b>Liquidated.</b> The ' + was + ' lost ' + fmt2(-r.pnl) + ', its whole margin, at ' + fpx(px) + '. Equity ' + fmt2(balance) + '.';
        log('LIQUIDATED @ ' + fpx(px) + '  pnl ' + signed(r.pnl)); buttons();
      }
    }
    const eq = equity(), pnl = upnl();
    el.px.textContent = fpx(px);
    const chg = candles.length ? (px / candles[0].o - 1) * 100 : 0; el.chg.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%'; el.chg.className = chg >= 0 ? 'up' : 'down';
    el.eq.textContent = fmt2(eq); el.eq.className = 'v ' + (eq >= START ? 'up' : 'down');
    el.pnl.textContent = signed(pnl); el.pnl.className = 'v ' + (pnl >= 0 ? 'up' : 'down');
    el.pos.textContent = pos ? fmt(pos.notional) + (pos.dir > 0 ? ' long' : ' short') + ' · ' + pos.lev + 'x' : 'Flat'; el.fees.textContent = fmt2(fees);
    const p = Math.max(0, Math.min(1, (eq - TOTAL_FLOOR) / (TARGET - TOTAL_FLOOR))); el.pin.style.left = (p * 100) + '%';
    el.room.textContent = 'room: ' + fmt(Math.max(0, eq - Math.max(TOTAL_FLOOR, DAILY_FLOOR))) + ' down · ' + fmt(Math.max(0, TARGET - eq)) + ' up';
    if (!ended) {
      if (eq <= DAILY_FLOOR || eq <= TOTAL_FLOOR) { ended = true; if (pos) flatten(px); el.status.className = 'status loss'; el.status.innerHTML = '<b>' + (eq <= TOTAL_FLOOR ? 'Total floor hit.' : 'Daily floor hit.') + '</b> Positions closed, account forfeited. No further charges. In the real terminal you would buy a new evaluation; here, hit Reset.'; log('FLOOR HIT at ' + fmt2(eq)); buttons(); }
      else if (eq >= TARGET) { ended = true; el.status.className = 'status win'; el.status.innerHTML = '<b>Target hit. You are funded.</b> A fresh $25,000 funded account opens at full size. From here, 80% of what you make is yours, on demand.'; log('TARGET HIT at ' + fmt2(eq)); buttons(); }
    }
    draw();
    dispatchEvent(new CustomEvent('basis:sim', { detail: { balance, equity: eq, pnl, pos, px, tp, sl, fees, lev, coin, ended, start: START, target: TARGET, floors: [DAILY_FLOOR, TOTAL_FLOOR], liq: pos ? pos.entry * (1 - pos.dir * MMR / pos.lev) : null } }));
  }
  function tick() {
    if (liveFeed || switching || (reduce && candles.length > 60)) return;
    let r = gauss() * 0.0012; if (Math.random() < 0.02) r += (Math.random() < 0.5 ? 1 : -1) * (0.003 + Math.random() * 0.008);
    pushPrice(px * Math.exp(r), Date.now()); update();
  }
  let autoOpened = false;
  function autoOpen() { if (autoOpened || pos || ended) return; autoOpened = true; open(1); }
  function reset(withLong) {
    if (ov) return;
    if (!liveFeed) seed();
    balance = START; pos = null; tp = sl = null; fees = 0; ended = false; el.log.innerHTML = ''; el.status.className = 'status';
    el.status.textContent = 'Flat. Live ' + coin.replace(/^xyz:/, '') + ' price, 25% of balance goes in as margin. Long or short when you like the look of it, then drag your TP and SL.'; buttons(); update();
    if (withLong) open(1);
  }
  function open(dir) {
    if (pos || ended || ov) return;
    const margin = balance * MARGIN, notional = margin * lev, fee = notional * FEE; fees += fee; balance -= fee;
    const entry = px * (1 + dir * SLIP), liq = entry * (1 - dir * MMR / lev);
    pos = { dir, entry, notional, margin, lev, liq };
    tp = tpPct ? entry * (1 + dir * tpPct / 100) : null; sl = slPct ? entry * (1 - dir * slPct / 100) : null; if (sl) setLine('sl', sl);
    buttons(); posStatus(); log((dir > 0 ? 'LONG ' : 'SHORT ') + fmt(notional) + ' @ ' + fpx(entry) + '  ' + lev + 'x'); update();
  }
  el.long.addEventListener('click', () => open(1));
  el.short.addEventListener('click', () => open(-1));
  el.close.addEventListener('click', () => {
    if (!pos || ended || ov) return;
    const exit = px * (1 - pos.dir * SLIP), r = flatten(exit);
    el.status.className = 'status ' + (r.pnl >= 0 ? 'win' : 'loss'); el.status.innerHTML = 'Closed at ' + fpx(exit) + ' for <b>' + signed(r.pnl) + '</b> after fees. Equity ' + fmt2(balance) + '.';
    log('CLOSE @ ' + fpx(exit) + '  pnl ' + signed(r.pnl)); buttons(); update();
  });
  $('#simReset').addEventListener('click', () => reset(true));
  function liqText() { if (liqEl) liqEl.textContent = '-' + (MMR / lev * 100).toFixed(1) + '% from entry at ' + lev + 'x'; }
  document.querySelectorAll('#simSize button').forEach((b) => b.addEventListener('click', () => { lev = Number(b.dataset.size); document.querySelectorAll('#simSize button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); liqText(); draw(); }));
  function applyPct(k) {
    if (!pos || ov) return; const d = pos.dir, pct = k === 'tp' ? tpPct : slPct;
    if (k === 'tp') tp = pct ? pos.entry * (1 + d * pct / 100) : null;
    else { sl = pct ? pos.entry * (1 - d * pct / 100) : null; if (sl) setLine('sl', sl); }
    posStatus(); draw();
  }
  document.querySelectorAll('#simLv .chips').forEach((row) => row.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    const k = row.dataset.k, pct = Number(b.dataset.pct); if (k === 'tp') tpPct = pct; else slPct = pct;
    row.querySelectorAll('button').forEach((x) => { if (x === b) x.setAttribute('aria-pressed', 'true'); else x.removeAttribute('aria-pressed'); });
    applyPct(k); draw();
  })));
  liqText();
  resize(); addEventListener('resize', () => { resize(); draw(); }); reset(false); setInterval(tick, 700);
  setTimeout(() => { if (!liveFeed) autoOpen(); }, 3000);

  // ----- live feed: real 1m candles, then the mid every 2s -----
  if (window.HL) {
    let booting = false;
    const dex = () => (coin.includes(':') ? coin.split(':')[0] : undefined);
    const mid = (j) => Number(j && (j[coin] != null ? j[coin] : j[coin.split(':').pop()]));
    const poll = () => HL.mids(dex()).then((j) => {
      const m = mid(j); if (!(m > 0)) return;
      if (liveFeed) { if (!engFeed) pushPrice(m, Date.now()); update(); return; }
      if (booting) return; booting = true;
      const want = coin + tf;
      return HL.candles(coin, tf, KEEP).then((ks) => {
        if (want !== coin + tf) { booting = false; return; }
        if (ks && ks.length > 10) candles = ks; else { const r = m / px; candles.forEach((k) => { k.o *= r; k.h *= r; k.l *= r; k.c *= r; }); }
        liveFeed = true; switching = false; if (!engFeed) pushPrice(m, Date.now()); update(); autoOpen();
      });
    }).catch(() => { booting = false; });
    poll(); setInterval(poll, 2000);
    const reload = () => { liveFeed = false; booting = false; switching = true; poll(); };
    window.BASIS_SIM = {
      setCoin(sym) { if (!sym || sym === coin) return; if (pos && !ended) el.close.click(); coin = sym; tp = sl = null; engFeed = false; autoOpened = true; if (!ended && !ov) { el.status.className = 'status'; el.status.textContent = 'Loading ' + coin.replace(/^xyz:/, '') + '…'; } reload(); },
      setTF(t) { const ms = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '1h': 36e5 }[t]; if (!ms || t === tf) return; tf = t; SPAN = ms; reload(); },
      get coin() { return coin; }, get tf() { return tf; },
      // engine mode: o = {pos:{dir,entry,notional,margin,lev,liq}|null, tp, sl, balance, floors:[daily,total], target, start, equity, pnl, fees, liq, ended}; null restores the demo
      overlay(o) {
        if (o && !ov) stash = { pos, tp, sl, balance, TARGET, TOTAL_FLOOR, DAILY_FLOOR };
        ov = o; if (!o) engFeed = false;
        if (o) { pos = o.pos || null; tp = o.tp || null; sl = o.sl || null; balance = o.balance; DAILY_FLOOR = o.floors[0]; TOTAL_FLOOR = o.floors[1]; TARGET = o.target; }
        else if (stash) { ({ pos, tp, sl, balance, TARGET, TOTAL_FLOOR, DAILY_FLOOR } = stash); stash = null; autoOpened = true; buttons(); update(); }
        draw();
      },
      // engine mode: the engine's mark for the current coin drives the tape; null hands the tape back to the Hyperliquid mid
      mark(p) { if (!ov) return; if (p > 0) { engFeed = true; pushPrice(p, Date.now()); update(); } else engFeed = false; },
    };
  }
})();
