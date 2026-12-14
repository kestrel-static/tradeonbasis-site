// Rules page: renders GET /api/rules (the constants the engine enforces, plus the prohibited-conduct list) over the
// static copy that tools/build_sites.py bakes into the page as window.BASIS_RULES_FALLBACK. Every section renders
// from the fallback first, then again from the engine when it answers, so the page never waits on the API.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const root = $('#rules'); if (!root) return;
  const FB = window.BASIS_RULES_FALLBACK || {};
  const API = (() => { let b = window.BASIS_API ? String(window.BASIS_API) : ''; try { const o = new URLSearchParams(location.search).get('api'); if (o && !document.documentElement.dataset.prod && /^https?:\/\/[^/]+$/.test(o)) b = o; } catch (e) {} return b.replace(/\/$/, ''); })(); // dev pages may point at another engine with ?api=
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v) => (v == null || v === '' ? null : Number(v));
  const pct = (v) => { const n = num(v); return n == null ? '\u2014' : (Math.abs(n) <= 1 ? n * 100 : n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%'; };
  const usd = (v) => { const n = num(v); return n == null ? '\u2014' : '$' + Math.round(n).toLocaleString('en-US'); };
  const dur = (s) => { const n = num(s); return n == null ? '\u2014' : n >= 86400 ? Math.round(n / 86400) + ' day' + (n >= 172800 ? 's' : '') : n >= 3600 ? Math.round(n / 3600) + 'h' : n >= 60 ? Math.round(n / 60) + 'm' : n + 's'; };
  const NAMES = { instant: 'Instant', open: '1-Step Open', pro: '1-Step Pro', swift: '1-Step Swift' };
  const planList = (R) => { const p = R.plans; if (Array.isArray(p)) return p; if (p && typeof p === 'object') return Object.entries(p).map(([k, v]) => Object.assign({ plan: k }, v)); return []; };
  const payoutText = (p) => { const po = p.payout; if (!po) return '80% of gross, on demand'; if (typeof po === 'string') return po; return po.windowDays ? 'every ' + po.windowDays + ' days, ' + pct(po.minPctOfSize) + '\u2013' + pct(po.maxPctOfSize) + ' of size' : 'on demand once funded, from ' + usd(po.minGrossUsd != null ? po.minGrossUsd : 25) + ' gross'; };
  const get = (o, ...ks) => { for (const k of ks) if (o && o[k] != null) return o[k]; return null; };
  const dl = (rows) => rows.filter((r) => r[1] != null && r[1] !== '\u2014').map((r) => '<div><dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd></div>').join('');

  function render(R, source) {
    const C = R.constants || R, P = R.payouts || {}, A = R.allocation || {};
    $('#rulesVersion').textContent = 'v' + (R.version || R.rulesVersion || '?');
    $('#rulesSource').textContent = source === 'live' ? 'live from the engine' : 'static copy, built ' + (R.builtAt || 'with the site');
    $('#rulesSource').className = 'rsrc ' + source;
    const plans = planList(R);
    if (plans.length) $('#rulesPlans tbody').innerHTML = plans.map((p) => { const t = p.terms || p, target = get(t, 'target'), daily = get(t, 'daily', 'dailyLoss'), total = get(t, 'total', 'totalLoss'), life = get(t, 'lifetimeDays'); return '<tr><td>' + esc(p.name || NAMES[p.plan] || p.plan) + '</td><td>' + (num(target) ? pct(target) : 'none') + '</td><td>' + pct(daily) + '</td><td>' + pct(total) + '</td><td>' + (life ? life + ' days' : 'unlimited') + '</td><td>' + esc(payoutText(p)) + '</td></tr>'; }).join('');
    const mmr = num(get(C, 'MMR')), fee = num(get(C, 'FEE_BPS')), sv = num(get(C, 'MAX_NOTIONAL_PCT_OF_24H_VOL'));
    $('#rulesTrading').innerHTML = dl([
      ['Margin per position', get(C, 'MARGIN_PCT_MAX') != null ? pct(get(C, 'MARGIN_PCT_MAX')) + ' of balance, no more' : null],
      ['Leverage', get(C, 'LEV_MAX') != null ? get(C, 'LEV_MIN') + 'x to ' + get(C, 'LEV_MAX') + 'x on crypto' + (get(C, 'LEV_MAX_STOCK') != null ? ', ' + get(C, 'LEV_MAX_STOCK') + 'x on stock and index perps' : '') : null],
      ['Open positions', get(C, 'MAX_POSITIONS') != null ? get(C, 'MAX_POSITIONS') + ' at once, one per market' : null],
      ['Fees', fee != null ? (fee / 100).toLocaleString('en-US', { maximumFractionDigits: 4 }) + '% taker on every fill, plus simulated slippage' : null],
      ['Liquidation', mmr != null ? 'a position closes when its unrealised loss reaches ' + pct(mmr) + ' of its margin' : null],
      ['Minimum order', get(C, 'MIN_NOTIONAL_USD') != null ? usd(get(C, 'MIN_NOTIONAL_USD')) + ' of notional' : null],
      ['Rate limit', get(C, 'MAX_ORDERS_PER_MIN') != null ? get(C, 'MAX_ORDERS_PER_MIN') + ' orders a minute' : null],
      ['Size against the tape', sv != null ? 'an order above ' + pct(sv) + ' of 24h volume is refused' : null],
    ]);
    $('#rulesPayouts').innerHTML = dl([
      ['Your share', get(P, 'traderShare') != null ? pct(get(P, 'traderShare')) + ' of gross profit above initial size' : null],
      ['Minimum', get(P, 'minGrossUsd') != null ? usd(get(P, 'minGrossUsd')) + ' gross on 1-Step accounts' : null],
      ['Instant accounts', get(P, 'instantWindowDays') != null ? 'every ' + get(P, 'instantWindowDays') + ' days, ' + pct(get(P, 'instantMinPctOfSize')) + '\u2013' + pct(get(P, 'instantMaxPctOfSize')) + ' of size per request' : null],
      ['Challenge window', get(P, 'challengeWindowS') != null ? dur(get(P, 'challengeWindowS')) + ' in which anyone can dispute the request against its ledger root' : null],
      ['Order of payment', esc(get(P, 'queue') || 'first come, first paid: the keeper pays requests in order of when they became ready and never skips one it cannot cover')],
      ['Trader priority', esc(get(P, 'priority') || 'when the pool can cover your 80% but not the other shares, you are paid and the rest waits')],
      ['Account credit', get(P, 'credit') === false ? null : esc(typeof get(P, 'credit') === 'string' ? get(P, 'credit') : 'you can take a payout as credit instead of USDC and spend it on your next account')],
      ['Allocation caps', A.instantCombinedUsd != null ? 'Instant: ' + usd(A.instantCombinedUsd) + ' combined, ' + usd(A.instantSingleUsd) + ' max per account. Funded 1-Step: ' + usd(A.fundedCombinedUsd) + ' combined. Per identity.' : null],
    ]);
    const pro = Array.isArray(R.prohibited) ? R.prohibited : [];
    if (pro.length) $('#rulesProhibited').innerHTML = pro.map((x) => '<li id="rule-' + esc(x.id || '') + '"><b>' + esc(x.title || x.id) + '</b> ' + esc(x.text || x.detail || '') + (x.id ? '<code>' + esc(x.id) + '</code>' : '') + '</li>').join('');
    const rv = R.review, bans = R.bans;
    if (rv) $('#rulesReview').innerHTML = typeof rv === 'string' ? esc(rv) : esc(rv.text || '') + (rv.sample ? ' ' + esc(rv.sample) : '');
    if (bans) $('#rulesBans').innerHTML = typeof bans === 'string' ? esc(bans) : esc(bans.text || '') + (bans.appeals ? ' <b>Appeals.</b> ' + esc(bans.appeals) : '');
    const sub = $('#rulesSub'); if (sub) sub.textContent = (typeof R.summary === 'string' && R.summary ? R.summary : 'Two floors, one target, a public list of what gets you banned. Nothing else.');   // /api/rules.summary is an object of constants, not a sentence
  }
  const merge = (a, b) => { const o = Object.assign({}, a, b); ['constants', 'payouts', 'allocation', 'review', 'bans'].forEach((k) => { if (a[k] && b[k] && typeof a[k] === 'object' && typeof b[k] === 'object') o[k] = Object.assign({}, a[k], b[k]); }); if (!(Array.isArray(b.prohibited) && b.prohibited.length)) o.prohibited = a.prohibited; if (!(Array.isArray(b.plans) ? b.plans.length : b.plans)) o.plans = a.plans; return o; };
  render(FB, 'static');
  if (API) fetch(API + '/api/rules', { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && typeof j === 'object') render(merge(FB, j), 'live'); }).catch(() => {});
})();
