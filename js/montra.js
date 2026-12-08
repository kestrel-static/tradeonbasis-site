// Montra Markets public API (CORS open, no auth): trending launches, their logos, and protocol stats.
window.MONTRA = (() => {
  const API = 'https://api.montramarkets.xyz/api';
  const get = (path) => fetch(API + path).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  let cache = null;
  const shape = (t) => ({
    sym: t.symbol || '?', name: t.name || '', q: (t.quote && t.quote.symbol) || 'HYPE', addr: t.address,
    px: Number(t.priceUsd) || 0, chg: t.change24hPct == null ? 0 : Number(t.change24hPct), noChg: t.change24hPct == null,
    mcap: Number(t.marketCapUsd) || 0, vol: Number(t.volume24hUsd) || 0, holders: Number(t.holders) || 0,
    img: typeof t.imageUrl === 'string' && /^https?:\/\//.test(t.imageUrl) ? t.imageUrl : '',
    isNew: Date.now() - Number(t.launchedAt || 0) < 864e5,
  });
  // top launches by 24h volume: the ones with a market, not the ones minted a minute ago
  const load = () => cache || (cache = get('/tokens?sort=volume&limit=40').then((j) => (j.tokens || []).map(shape).filter((t) => t.px > 0 && t.vol > 0)).catch(() => null));
  const stats = () => get('/stats').catch(() => null);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const img = (t) => (t.img ? '<img src="' + esc(t.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" onload="this.parentNode.classList.add(&quot;ok&quot;)">' : '');
  const usd = (n) => (n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'K' : '$' + Math.round(n));
  return { load, stats, img, usd, esc };
})();
