// Hyperliquid public data, read straight from the browser (the info endpoint allows it).
//   HL.load()  -> Promise<[{sym, px, chg, vol, lev}] | null>   every perp, sorted by 24h volume; cached
//   HL.mids()  -> Promise<{SYM: "price", ...}>                 live mids, for the simulator
// Nothing here places orders. It is prices only.
window.HL = (() => {
  const API = 'https://api.hyperliquid.xyz/info';
  const post = (body) => fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  let markets = null;
  const load = () => markets || (markets = post({ type: 'metaAndAssetCtxs' }).then(([meta, ctx]) => {
    const list = meta.universe.map((u, i) => {
      const c = ctx[i] || {}, px = Number(c.markPx), prev = Number(c.prevDayPx);
      return { sym: u.name, px, chg: prev > 0 ? (px / prev - 1) * 100 : 0, vol: Number(c.dayNtlVlm) || 0, lev: u.maxLeverage || 0, oi: (Number(c.openInterest) || 0) * px, fund: Number(c.funding) || 0, delisted: !!u.isDelisted };
    }).filter((m) => m.px > 0 && !m.delisted && m.vol > 0);
    list.sort((a, b) => b.vol - a.vol);
    return list;
  }).catch(() => null));
  const mids = (dex) => post(dex ? { type: 'allMids', dex } : { type: 'allMids' });
  const fmtPx = (p) => (p >= 10000 ? p.toLocaleString('en-US', { maximumFractionDigits: 0 }) : p >= 100 ? p.toFixed(1) : p >= 1 ? p.toFixed(2) : p >= 0.01 ? p.toFixed(4) : p.toPrecision(3));
  const icon = (sym) => 'https://app.hyperliquid.xyz/coins/' + encodeURIComponent(String(sym)) + '.svg';
  const img = (sym) => '<img src="' + icon(sym) + '" alt="" loading="lazy" onerror="this.remove()" onload="this.parentNode.classList.add(&quot;ok&quot;)">';
  const refresh = () => { markets = null; return load(); };
  // spot tokens: the app keeps unit tokens under their bare name (UBTC -> BTC.svg) and a few pairs under NAME_USDC
  const DS = 'https://dd.dexscreener.com/ds-data/tokens/hyperevm/';
  const spotImg = (sym, evm) => { const alts = []; if (/^U[A-Z0-9]{2,}$/.test(sym)) alts.push(icon(sym.slice(1))); alts.push(icon(sym + '_USDC')); if (evm && /^0x[0-9a-fA-F]{40}$/.test(evm)) alts.push(DS + evm.toLowerCase() + '.png'); return '<img src="' + icon(sym) + '" alt="" loading="lazy" data-alt="' + alts.join(' ') + '" onerror="var a=(this.dataset.alt||&quot;&quot;).trim().split(&quot; &quot;).filter(Boolean);if(a.length){this.dataset.alt=a.slice(1).join(&quot; &quot;);this.src=a[0]}else this.remove()" onload="this.parentNode.classList.add(&quot;ok&quot;)">'; };
  // spot pairs: ctx rows carry a coin name, so align by name rather than position
  const spot = () => post({ type: 'spotMetaAndAssetCtxs' }).then(([meta, ctx]) => {
    const tok = {}; meta.tokens.forEach((t) => { tok[t.index] = t; }); const by = {}; ctx.forEach((c) => { by[c.coin] = c; });
    return meta.universe.map((u) => { const c = by[u.name] || {}, b = tok[u.tokens[0]], q = tok[u.tokens[1]], px = Number(c.markPx), prev = Number(c.prevDayPx); return { sym: b ? b.name : u.name, q: q ? q.name : 'USDC', px, chg: prev > 0 ? (px / prev - 1) * 100 : 0, vol: Number(c.dayNtlVlm) || 0, evm: b && b.evmContract ? b.evmContract.address : '', tokenId: b ? b.tokenId : '' }; })
      .filter((m) => m.px > 0 && m.vol > 0).sort((a, b) => b.vol - a.vol);
  }).catch(() => null);
  // HIP-3 builder perps on the xyz dex: equities, indices, commodities
  const stocks = () => post({ type: 'metaAndAssetCtxs', dex: 'xyz' }).then(([meta, ctx]) => meta.universe.map((u, i) => { const c = ctx[i] || {}, px = Number(c.markPx), prev = Number(c.prevDayPx); return { sym: u.name.replace(/^xyz:/, ''), px, chg: prev > 0 ? (px / prev - 1) * 100 : 0, vol: Number(c.dayNtlVlm) || 0, lev: u.maxLeverage || 0, oi: (Number(c.openInterest) || 0) * px, fund: Number(c.funding) || 0, delisted: !!u.isDelisted }; }).filter((m) => m.px > 0 && !m.delisted && m.vol > 0).sort((a, b) => b.vol - a.vol)).catch(() => null);
  const candles = (coin, interval, n) => { const ms = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '1h': 36e5 }[interval] || 6e4, end = Date.now(); return post({ type: 'candleSnapshot', req: { coin, interval, startTime: end - ms * n, endTime: end } }).then((a) => a.map((k) => ({ t: Number(k.t), o: +k.o, h: +k.h, l: +k.l, c: +k.c }))).catch(() => null); };
  // order book, trades tape and predicted funding for the terminal page. Read-only, same endpoint.
  //   HL.book(coin)   -> Promise<{bids:[{px,sz,n}], asks:[...], time} | null>   20 levels a side, numbers
  //   HL.trades(coin) -> Promise<[{side:'B'|'A', px, sz, time, tid}] | null>     newest first
  //   HL.fundings()   -> Promise<{COIN: {rate, next, hours}} | null>             Hyperliquid venue only
  const lvl = (a) => (a || []).map((l) => ({ px: Number(l.px), sz: Number(l.sz), n: Number(l.n) || 0 }));
  const book = (coin) => post({ type: 'l2Book', coin }).then((b) => ({ bids: lvl(b.levels && b.levels[0]), asks: lvl(b.levels && b.levels[1]), time: Number(b.time) || Date.now() })).catch(() => null);
  const trades = (coin) => post({ type: 'recentTrades', coin }).then((a) => a.map((t) => ({ side: t.side, px: Number(t.px), sz: Number(t.sz), time: Number(t.time), tid: t.tid })).sort((x, y) => y.time - x.time)).catch(() => null);
  const fundings = () => post({ type: 'predictedFundings' }).then((a) => { const out = {}; a.forEach(([coin, venues]) => { const v = (venues || []).find((x) => x[0] === 'HlPerp'); if (v && v[1]) out[coin] = { rate: Number(v[1].fundingRate) || 0, next: Number(v[1].nextFundingTime) || 0, hours: Number(v[1].fundingIntervalHours) || 1 }; }); return out; }).catch(() => null);
  return { load, refresh, spot, stocks, candles, mids, fmtPx, icon, img, spotImg, book, trades, fundings };
})();
