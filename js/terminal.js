// The terminal page: a full market list on the left, the simulator's chart and ticket in the middle and right,
// a live L2 order book + trades tape beside the chart, and the account bar on top.
// Perps and stock perps chart live; launches and spot list live and chart later.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const rows = $('#tmRows'); if (!rows) return;
  const fmtPx = (p) => (window.HL ? HL.fmtPx(p) : p.toFixed(2));
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const fmt2 = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const usd = (n) => (n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(0) + 'K' : '$' + Math.round(n));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // book prices keep the venue's own precision; sizes get 0-4 decimals depending on magnitude
  const bkPx = (p) => (p >= 1000 ? p.toLocaleString('en-US', { maximumFractionDigits: 2 }) : p >= 1 ? p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : p.toPrecision(4));
  const bkSz = (s) => (s >= 1e6 ? (s / 1e6).toFixed(2) + 'M' : s >= 1e4 ? (s / 1e3).toFixed(1) + 'K' : s >= 100 ? s.toLocaleString('en-US', { maximumFractionDigits: 0 }) : s >= 1 ? s.toFixed(2) : s.toFixed(4));
  const hidden = () => document.visibilityState === 'hidden';
  const G = { perps: [], launches: [], spot: [], stocks: [] };
  let group = 'perps', q = '', current = { coin: 'HYPE', sym: 'HYPE', group: 'perps' };
  window.BASIS_TERM = { get coin() { return current.coin; }, get sym() { return current.sym; } };

  // ---------- market list ----------
  const av = (m) => '<span class="av">' + (m.img || (window.HL && m.coin ? HL.img(m.coin) : '')) + esc(m.sym.slice(0, 2)) + '</span>';
  function render() {
    const v = q.toLowerCase();
    const list = G[group].filter((m) => !v || m.sym.toLowerCase().includes(v) || (m.name || '').toLowerCase().includes(v));
    rows.innerHTML = list.map((m) => '<div class="mrow' + (m.coin && m.coin === current.coin ? ' on' : '') + '" data-coin="' + esc(m.coin || '') + '" data-sym="' + esc(m.sym) + '"><div class="sym">' + av(m) + '<div><b>' + esc(m.sym) + (m.isNew ? '<span class="new">NEW</span>' : '') + '</b><small>' + esc(m.q) + (m.lev ? ' · ' + m.lev + 'x' : '') + '</small></div></div><span class="px">' + fmtPx(m.px) + '</span><span class="chg ' + (m.chg >= 0 ? 'up' : 'down') + '">' + (m.chg >= 0 ? '+' : '') + m.chg.toFixed(1) + '%</span></div>').join('') || '<div class="empty">' + (G[group].length ? 'No market matches.' : 'Loading markets…') + '</div>';
    const c = $('#tmCount'); if (c) c.textContent = list.length + ' markets';
  }
  if (window.HL) {
    HL.load().then((list) => { if (!list) return; G.perps = list.map((m) => ({ sym: m.sym, q: 'PERP', px: m.px, chg: m.chg, vol: m.vol, lev: Math.min(20, m.lev || 20), oi: m.oi, fund: m.fund, coin: m.sym })); if (group === 'perps') render(); stats(); });
    HL.stocks().then((list) => { if (!list) return; G.stocks = list.map((m) => ({ sym: m.sym, q: 'PERP · xyz', px: m.px, chg: m.chg, vol: m.vol, lev: Math.min(10, m.lev || 10), oi: m.oi, fund: m.fund, coin: 'xyz:' + m.sym })); if (group === 'stocks') render(); });
    HL.spot().then((list) => { if (!list) return; G.spot = list.map((m) => ({ sym: m.sym, q: m.q + ' · spot', px: m.px, chg: m.chg, vol: m.vol, coin: '', img: HL.spotImg(m.sym, m.evm) })); if (group === 'spot') render(); });
  }
  if (window.MONTRA) MONTRA.load().then((list) => { if (!list) return; G.launches = list.map((t) => ({ sym: t.sym, q: t.q + ' · Montra', px: t.px, chg: t.chg, vol: t.vol, name: t.name, isNew: t.isNew, coin: '', img: MONTRA.img(t) })); if (group === 'launches') render(); });
  document.querySelectorAll('#tmTabs button').forEach((b) => b.addEventListener('click', () => { group = b.dataset.group; document.querySelectorAll('#tmTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); }));
  const search = $('#tmSearch'); if (search) search.addEventListener('input', () => { q = search.value.trim(); render(); });

  // ---------- ticker jump: one box on the account bar that finds a market in any group ----------
  const jump = $('#tmJump'), jumpList = $('#tmJumpList'); let jumpHits = [], jumpAt = 0;
  const GROUPN = { perps: 'Perp', stocks: 'Stock', launches: 'Launch', spot: 'Spot' };
  function jumpFind(v) {
    v = v.trim().toLowerCase(); if (!v) return [];
    const all = []; ['perps', 'stocks', 'launches', 'spot'].forEach((g) => G[g].forEach((m) => all.push({ m, g })));
    const score = (m) => { const s = m.sym.toLowerCase(), n = (m.name || '').toLowerCase(); return s === v ? 0 : s.startsWith(v) ? 1 : s.includes(v) ? 2 : n.startsWith(v) ? 3 : n.includes(v) ? 4 : 9; };
    return all.map((x) => ({ m: x.m, g: x.g, sc: score(x.m) })).filter((x) => x.sc < 9).sort((a, b) => a.sc - b.sc || (b.m.vol || 0) - (a.m.vol || 0)).slice(0, 6);
  }
  function jumpPaint() {
    if (!jumpList) return;
    if (!jumpHits.length) { jumpList.innerHTML = jump && jump.value.trim() ? '<div class="none">No market called ' + esc(jump.value.trim().toUpperCase()) + '.</div>' : ''; return; }
    jumpList.innerHTML = jumpHits.map((h, i) => '<button type="button" role="option" data-i="' + i + '"' + (i === jumpAt ? ' class="jpick"' : '') + '><b>' + esc(h.m.sym) + '</b><span class="px">' + fmtPx(h.m.px) + '</span><small>' + GROUPN[h.g] + '</small></button>').join('');
  }
  function jumpGo(h) {
    if (!h) return;
    if (h.g !== group) { group = h.g; document.querySelectorAll('#tmTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.group === group))); }
    if (search) { search.value = ''; q = ''; }
    render();
    const row = rows.querySelector('.mrow[data-sym="' + CSS.escape(h.m.sym) + '"]'); if (row) row.scrollIntoView({ block: 'nearest' });
    if (h.m.coin) select(h.m.coin, h.m.sym, h.g);
    else { const st = $('#simStatus'); if (st) { st.className = 'status'; st.textContent = h.m.sym + ' is on the list and priced live. Launch and spot charts land with the funded terminal; pick a perp or a stock to trade it here now.'; } }
    jumpHits = []; jumpAt = 0; if (jump) { jump.value = ''; jump.blur(); } jumpPaint();
  }
  if (jump) {
    jump.addEventListener('input', () => { jumpHits = jumpFind(jump.value); jumpAt = 0; jumpPaint(); });
    jump.addEventListener('focus', () => { jumpHits = jumpFind(jump.value); jumpAt = 0; jumpPaint(); });
    jump.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!jumpHits.length) return; e.preventDefault(); jumpAt = (jumpAt + (e.key === 'ArrowDown' ? 1 : jumpHits.length - 1)) % jumpHits.length; jumpPaint(); }
      else if (e.key === 'Enter') { e.preventDefault(); jumpGo(jumpHits[jumpAt]); }
      else if (e.key === 'Escape') { jump.value = ''; jumpHits = []; jumpPaint(); jump.blur(); }
    });
    jump.addEventListener('blur', () => setTimeout(() => { jumpHits = []; jumpPaint(); }, 150));
    if (jumpList) jumpList.addEventListener('mousedown', (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); jumpGo(jumpHits[Number(b.dataset.i)]); });
  }
  rows.addEventListener('click', (e) => {
    const r = e.target.closest('.mrow'); if (!r) return;
    const coin = r.dataset.coin, sym = r.dataset.sym;
    if (!coin) { const st = $('#simStatus'); if (st) { st.className = 'status'; st.textContent = sym + ' is on the list and priced live. Launch and spot charts land with the funded terminal; pick a perp or a stock to trade it here now.'; } return; }
    select(coin, sym, group);
  });
  function select(coin, sym, g) {
    current = { coin, sym, group: g };
    if (window.BASIS_SIM) BASIS_SIM.setCoin(coin);
    const a = $('#tmAv'); if (a) { a.classList.remove('ok'); a.innerHTML = (window.HL ? HL.img(coin) : '') + esc(sym.slice(0, 2)); }
    const s = $('#tmSym'); if (s) s.textContent = sym;
    const k = $('#tmKind'); if (k) k.innerHTML = (g === 'stocks' ? 'STOCK PERP · Hyperliquid xyz · ' : 'PERP · Hyperliquid · ') + '<i class="live">live</i>';
    const o = $('#tmOrderSym'); if (o) o.textContent = sym + ' · PERP';
    const bs = $('#bkSym'); if (bs) bs.textContent = sym;
    const win = $('#sim'); if (win) win.dataset.win = 'app.tradeonbasis.com/' + sym.toLowerCase() + '-perp · 1-step open · $25,000';
    rows.querySelectorAll('.mrow').forEach((x) => x.classList.toggle('on', x.dataset.coin === coin));
    stats(); book.reset(); tape.reset(); funding.paint();
  }
  function stats() {
    const m = [...G.perps, ...G.stocks].find((x) => x.coin === current.coin); if (!m) return;
    const set = (id, v, cls) => { const el = $(id); if (!el) return; el.textContent = v; el.className = cls || ''; };
    set('#tmMark', fmtPx(m.px)); set('#tmVol', usd(m.vol)); set('#tmOi', m.oi ? usd(m.oi) : '—'); set('#tmLev', m.lev + 'x');
    if (m.fund != null && !funding.has(current.coin)) set('#tmFund', (m.fund * 100).toFixed(4) + '% / 1h', m.fund >= 0 ? 'up' : 'down');
  }
  render();
  setInterval(() => { if (hidden()) return; if (window.HL && group === 'perps') HL.refresh().then((list) => { if (!list) return; const by = {}; list.forEach((m) => { by[m.sym] = m; }); G.perps.forEach((m) => { const n = by[m.sym]; if (n) { m.px = n.px; m.chg = n.chg; m.vol = n.vol; m.oi = n.oi; m.fund = n.fund; } }); render(); stats(); }); }, 20000);

  // ---------- order book (l2Book, 12 levels a side, polled every 1.5s while visible) ----------
  const book = (() => {
    const N = 12, asksEl = $('#bkAsks'), bidsEl = $('#bkBids'); if (!asksEl || !bidsEl) return { reset() {}, start() {} };
    const mk = (el) => { el.innerHTML = Array.from({ length: N }, () => '<div class="r"><span class="px">—</span><span class="sz"></span><span class="tt"></span><i></i><b></b></div>').join(''); return [...el.children]; };
    let A = mk(asksEl), B = mk(bidsEl), prev = {}, forCoin = current.coin, lastMid = 0, timer = 0, busy = false;
    const paintSide = (els, lv, side, scale) => {
      let cum = 0;
      els.forEach((el, i) => {
        const l = lv[i];
        if (!l) { el.style.visibility = 'hidden'; return; }
        el.style.visibility = '';
        cum += l.sz;
        const key = side + l.px, was = prev[key];
        el.children[0].textContent = bkPx(l.px); el.children[1].textContent = bkSz(l.sz); el.children[2].textContent = bkSz(cum);
        el.style.setProperty('--w', Math.min(100, (l.sz / scale) * 100).toFixed(1) + '%');
        el.style.setProperty('--c', Math.min(100, (cum / scale) * 100).toFixed(1) + '%');
        el.dataset.cum = bkSz(cum) + ' · ' + l.n + ' orders';
        if (was != null && Math.abs(was - l.sz) > 1e-12) { el.classList.remove('chg'); void el.offsetWidth; el.classList.add('chg'); }
        prev[key] = l.sz;
      });
      return cum;
    };
    const paint = (b) => {
      const asks = b.asks.slice(0, N), bids = b.bids.slice(0, N);
      if (!asks.length || !bids.length) return;
      let scale = 0, c = 0; asks.forEach((l) => { c += l.sz; scale = Math.max(scale, c); }); c = 0; bids.forEach((l) => { c += l.sz; scale = Math.max(scale, c); });
      // asks are painted bottom-up so the best ask sits against the spread
      const askTot = paintSide(A.slice().reverse(), asks, 'a', scale), bidTot = paintSide(B, bids, 'b', scale);
      const bid = bids[0].px, ask = asks[0].px, mid = (bid + ask) / 2, bps = ((ask - bid) / mid) * 1e4;
      const midEl = $('#bkMid'); if (midEl) { midEl.textContent = bkPx(mid); midEl.className = lastMid && mid !== lastMid ? (mid > lastMid ? 'tick-up' : 'tick-down') : ''; }
      lastMid = mid;
      const spr = $('#bkSpr'); if (spr) spr.textContent = parseFloat((ask - bid).toPrecision(3)) + ' · ' + (bps < 10 ? bps.toFixed(1) : Math.round(bps)) + 'bp';
      const pct = Math.round((bidTot / (bidTot + askTot || 1)) * 100);
      const bar = $('#bkImbBar'); if (bar) bar.style.width = pct + '%';
      const bp = $('#bkBidPct'); if (bp) bp.textContent = pct + '%'; const ap = $('#bkAskPct'); if (ap) ap.textContent = (100 - pct) + '%';
    };
    const tick = () => {
      if (hidden() || busy || !window.HL) return;
      busy = true; const coin = current.coin;
      HL.book(coin).then((b) => { busy = false; if (b && coin === current.coin) paint(b); });
    };
    const start = () => { clearInterval(timer); timer = setInterval(tick, 1500); tick(); };
    const reset = () => { prev = {}; lastMid = 0; forCoin = current.coin; [...A, ...B].forEach((el) => { el.classList.remove('chg'); el.children[0].textContent = '—'; el.children[1].textContent = ''; el.children[2].textContent = ''; el.style.setProperty('--w', '0%'); el.style.setProperty('--c', '0%'); }); const m = $('#bkMid'); if (m) { m.textContent = '—'; m.className = ''; } start(); };
    document.addEventListener('visibilitychange', () => { if (!hidden()) tick(); });
    return { reset, start };
  })();

  // ---------- trades tape (recentTrades every 2s, dedupe by tid, newest on top) ----------
  const tape = (() => {
    const el = $('#bkTrades'); if (!el) return { reset() {}, start() {} };
    const MAX = 24; let seen = new Set(), timer = 0, busy = false, first = true;
    const tm = (t) => { const d = new Date(t); return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':'); };
    const row = (t, fresh) => '<div class="t ' + (t.side === 'B' ? 'b' : 'a') + (fresh ? ' new' : '') + '" data-tid="' + esc(t.tid) + '"><span class="px">' + bkPx(t.px) + '</span><span class="sz">' + bkSz(t.sz) + '</span><span class="tm">' + tm(t.time) + '</span></div>';
    const paint = (list) => {
      const fresh = list.filter((t) => !seen.has(t.tid)); if (!fresh.length) return;
      fresh.forEach((t) => seen.add(t.tid));
      if (first) { el.innerHTML = list.slice(0, MAX).map((t) => row(t, false)).join(''); first = false; }
      else { el.insertAdjacentHTML('afterbegin', fresh.slice(0, MAX).map((t) => row(t, true)).join('')); while (el.children.length > MAX) el.lastElementChild.remove(); }
      if (seen.size > 2000) seen = new Set([...el.children].map((r) => r.dataset.tid));
    };
    const tick = () => { if (hidden() || busy || !window.HL) return; busy = true; const coin = current.coin; HL.trades(coin).then((a) => { busy = false; if (a && coin === current.coin) paint(a); }); };
    const start = () => { clearInterval(timer); timer = setInterval(tick, 2000); tick(); };
    const reset = () => { seen = new Set(); first = true; el.innerHTML = '<div class="empty">Waiting for prints…</div>'; start(); };
    return { reset, start };
  })();

  // ---------- predicted funding + countdown (predictedFundings every 60s, clock every second) ----------
  const funding = (() => {
    let map = {}, timer = 0;
    const fundEl = $('#tmFund'), inEl = $('#tmFundIn');
    const key = () => current.coin.replace(/^xyz:/, '');
    const has = (coin) => !!map[coin.replace(/^xyz:/, '')];
    const paint = () => {
      const f = map[key()]; if (!f || !fundEl) return;
      fundEl.textContent = (f.rate * 100).toFixed(4) + '% / ' + f.hours + 'h'; fundEl.className = f.rate >= 0 ? 'up' : 'down';
    };
    const clock = () => {
      if (!inEl) return;
      const f = map[key()];
      // Hyperliquid pays hourly on the hour; fall back to that when the coin is not in the predicted list
      let next = f && f.next ? f.next : Math.ceil(Date.now() / 36e5) * 36e5; const step = ((f && f.hours) || 1) * 36e5; while (next <= Date.now()) next += step;
      const s = Math.max(0, Math.round((next - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      inEl.textContent = (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
      inEl.classList.toggle('soon', s < 300);
    };
    const load = () => { if (hidden() || !window.HL || !HL.fundings) return; HL.fundings().then((m) => { if (m) { map = m; paint(); } }); };
    load(); setInterval(load, 60000); timer = setInterval(clock, 1000); clock();
    return { paint, has };
  })();
  book.start(); tape.start();

  // ---------- book / trades tabs ----------
  document.querySelectorAll('#bkTabs button').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('#bkTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); document.querySelectorAll('#book .bkbody > section').forEach((p) => p.classList.toggle('hidden', p.dataset.k !== b.dataset.k)); }));

  // ---------- timeframe, activity tabs ----------
  document.querySelectorAll('#tmTf button').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('#tmTf button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); if (window.BASIS_SIM) BASIS_SIM.setTF(b.dataset.tf); }));
  document.querySelectorAll('#tlTabs button').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('#tlTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); document.querySelectorAll('#tlog .tl').forEach((p) => p.classList.toggle('hidden', p.dataset.k !== b.dataset.k)); }));

  // ---------- keyboard: L long · S short · C close · 1/2/3 leverage · / search ----------
  const KEYS = { l: '#simLong', s: '#simShort', c: '#simClose', 1: '#simSize button[data-size="5"]', 2: '#simSize button[data-size="10"]', 3: '#simSize button[data-size="20"]' };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.key === '/' && !typing) { e.preventDefault(); if (search) { search.focus(); search.select(); } return; }
    if (e.key === 'Escape' && typing && t === search) { search.value = ''; q = ''; render(); search.blur(); return; }
    if (typing) return;
    const sel = KEYS[e.key.toLowerCase()]; if (!sel) return;
    const btn = $(sel); if (!btn || btn.disabled) return;
    e.preventDefault(); btn.click();
    const kbd = [...document.querySelectorAll('#tmKeys kbd')].find((k) => k.textContent.toLowerCase() === e.key.toLowerCase());
    if (kbd) { kbd.classList.add('hit'); setTimeout(() => kbd.classList.remove('hit'), 220); }
  });

  // ---------- account bar, position panel and price pulse follow the simulator ----------
  let lastPx = 0, pulseT = 0;
  addEventListener('basis:sim', (e) => {
    const s = e.detail, up = (n) => (n >= 0 ? 'up' : 'down');
    const set = (id, v, cls) => { const el = $(id); if (!el) return; el.textContent = v; if (cls !== undefined) el.className = el.className.replace(/\b(up|down)\b/g, '').trim() + (cls ? ' ' + cls : ''); };
    set('#acEq', fmt2(s.equity), up(s.equity - s.start)); set('#acPnl', (s.pnl >= 0 ? '+' : '') + fmt2(s.pnl), up(s.pnl));
    set('#acDaily', fmt(s.floors[0])); set('#acTotal', fmt(s.floors[1])); set('#acTarget', fmt(s.target));
    set('#acPct', ((s.equity / s.start - 1) * 100).toFixed(2) + '%', up(s.equity - s.start));
    const margin = s.balance * 0.25; set('#tmSize', fmt(margin) + ' margin · ' + fmt(margin * s.lev) + ' notional at ' + s.lev + 'x');
    set('#tmEntry', s.pos ? fmtPx(s.pos.entry) + ' · ' + (s.pos.dir > 0 ? 'long' : 'short') + ' ' + s.pos.lev + 'x' : '—');
    set('#tmTp', s.tp ? fmtPx(s.tp) : '—'); set('#tmSl', s.sl ? fmtPx(s.sl) : '—'); set('#tmLiq', s.liq ? fmtPx(s.liq) : '—');
    const pxEl = $('#simPx');
    if (pxEl && s.px && lastPx && s.px !== lastPx) { pxEl.classList.remove('tick-up', 'tick-down'); pxEl.classList.add(s.px > lastPx ? 'tick-up' : 'tick-down'); clearTimeout(pulseT); pulseT = setTimeout(() => pxEl.classList.remove('tick-up', 'tick-down'), 420); }
    if (s.px) lastPx = s.px;
  });
})();
