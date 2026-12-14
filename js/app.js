// Basis terminal wiring: wallet (EIP-1193), SIWE sign-in, real accounts from the engine, orders, the buy sheet and
// payouts. The demo path (js/sim.js) stays as it was: engine mode hands the chart an overlay (BASIS_SIM.overlay)
// and takes over the ticket, the position panel, the activity log and the account bar. API base: window.BASIS_API.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const term = $('#term'); if (!term || !window.BASIS_CHAIN) return;
  const CH = window.BASIS_CHAIN, API = CH.apiBase ? CH.apiBase() : String(window.BASIS_API || 'http://localhost:8787').replace(/\/$/, ''), PV = window.BASIS_PRIVY || null;
  if (new URLSearchParams(location.search).get('mockwallet') === '1') CH.installMockWallet(API);
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const fmt2 = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = (n) => (n >= 0 ? '+' : '') + fmt2(n);
  const fmtK = (n) => '$' + (n >= 1000 ? Math.round(n / 1000) + 'K' : Math.round(n));
  const fpx = (p) => (window.HL ? HL.fmtPx(p) : Number(p).toFixed(2));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v) => (v == null || v === '' ? 0 : Number(v));
  const clock = (t) => new Date(t || Date.now()).toISOString().slice(11, 19);
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  const PLAN = { instant: { name: 'Instant', short: 'Instant', index: 0, target: 0, total: 6 }, open: { name: '1-Step Open', short: 'Open', index: 1, target: 10, total: 6 }, pro: { name: '1-Step Pro', short: 'Pro', index: 2, target: 12, total: 5 }, swift: { name: '1-Step Swift', short: 'Swift', index: 3, target: 9, total: 3 } };
  const TRADABLE = ['active', 'funded', 'frozen'];
  // the engine's error codes, said the terminal's way
  const ERR = {
    feed_stale: '<b>Feed stale.</b> The venue has not ticked in 2.5 seconds, so nothing fills until it does.',
    frozen: '<b>Frozen.</b> A flag is open on this account: trading stays on, payouts wait for review.',
    account_inactive: '<b>Account inactive.</b> This account takes no orders any more; pick another or open a new one.',
    unauthorized: '<b>Signed out.</b> Connect the wallet again.',
    not_owner: '<b>Not yours.</b> That account belongs to another wallet.',
    offline: '<b>No engine.</b> Nothing answers at ' + esc(API) + '.',
    insufficient_depth: '<b>Thin book.</b> The order is bigger than the book can absorb right now.',
    margin_cap: '<b>Margin cap.</b> 25% of balance per position, no more.',
    max_positions: '<b>Position cap.</b> Eight open positions, one per coin.',
    rate_limited: '<b>Slow down.</b> Thirty orders a minute is the limit.',
    open_positions: '<b>Positions open.</b> Go flat before you request a payout.',
    below_min_payout: '<b>Under the minimum.</b> Payouts start at $25 gross.',
    payout_pending: '<b>Already in flight.</b> One payout request at a time.',
    payout_window: '<b>Not yet.</b> Instant accounts pay out every five days.',
    wallet_rejected: '<b>Cancelled in the wallet.</b> Nothing was sent.',
    // the engine's own rule and feed codes
    leverage: '<b>Leverage.</b> Outside the range for this market; stocks and indices stop at 10x.',
    min_notional: '<b>Too small.</b> Below the minimum notional for this market.',
    size_vs_volume: '<b>Too big for the tape.</b> The order is large against 24h volume.',
    market_closed: '<b>Market closed.</b> This market is not trading right now.',
    no_position: '<b>Nothing to close.</b> You are flat here.',
    daily: '<b>Daily floor.</b> This order would put you through today\'s floor.',
    total: '<b>Total floor.</b> This order would put you through the total floor.',
    payout_closed: '<b>Not yet.</b> Payouts open once the account is funded and in profit.',
    chain_error: '<b>Chain.</b> The engine could not reach the chain; try again in a moment.',
    bad_siwe: '<b>Sign-in refused.</b> The message or domain did not match; reconnect.',
    bad_signature: '<b>Sign-in refused.</b> The signature did not match the wallet.',
    negative_balance: '<b>Balance.</b> The account is under water; nothing more opens.',
    bad_tp_sl: '<b>TP and SL.</b> TP must be above and SL below the entry for a long; the reverse for a short.',
    no_price: '<b>No engine price.</b> The engine does not quote this market, so nothing fills here.',
    // v2: identities, allocation, credit, the pool cap, Privy
    identity_conflict: '<b>Wallet taken.</b> This wallet is bound to another identity; sign in with that one, or ask support to unlink it.',
    allocation: '<b>Over the allocation cap.</b> This identity already holds as much as it can on that plan.',
    banned: '<b>Banned.</b> This identity cannot buy accounts or request payouts. Appeals go through Discord.',
    not_allowed: '<b>Not open.</b> That plan and size is not available to this identity right now.',
    insufficient_credit: '<b>Not enough credit.</b> Pay in USDC, or pick a cheaper account.',
    pool_full: '<b>Pool at its cap.</b> The purchase would push the pool past its unaudited cap; try again later.',
    privy: '<b>Sign-in.</b> Privy could not complete the sign-in.',
    no_wallet: '<b>No wallet.</b> Nothing to sign with.',
  };
  const titleize = (code) => String(code || 'error').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  const explain = (e) => ERR[e.code] || '<b>' + esc(titleize(e.code)) + '.</b> ' + esc(e.error || e.message || 'Something went wrong.');
  const walletErr = (e) => (e && (e.code === 4001 || /rejected|denied/i.test(e.message || '')) ? { code: 'wallet_rejected' } : { code: e && e.code, error: e && (e.error || e.message) });

  // ---------- storage, device id, session ----------
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };
  let device = store.get('basis-device'); if (!device) { device = rid() + rid(); store.set('basis-device', device); }
  let token = store.get('basis-session');

  // ---------- api ----------
  async function api(path, opts = {}) {
    const h = { 'X-Device': device }; if (opts.body) h['Content-Type'] = 'application/json'; if (token) h.Authorization = 'Bearer ' + token; const beta = store.get('basis-beta'); if (beta) h['X-Beta-Code'] = beta;
    let r; try { r = await fetch(API + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined }); } catch (e) { throw { code: 'offline', error: 'offline' }; }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) { if (r.status === 401 && token) dropSession(); throw { code: (j && j.code) || 'http_' + r.status, error: (j && j.error) || 'The engine answered ' + r.status + '.', status: r.status }; }
    return j;
  }

  // ---------- wallet + SIWE ----------
  let address = null, chain = null, me = null, provider = null, identity = null, privyToken = null;
  const eth = () => provider || window.ethereum; // the Privy session's provider (embedded or external wallet) when there is one
  const usePrivy = () => !!(PV && PV.enabled());
  let restoring = null; // a returning Privy user: the provider and identity come back without the modal
  const ensureProvider = () => { if (provider || !usePrivy()) return Promise.resolve(); return restoring || (restoring = PV.restore().then((s) => { if (s) { provider = s.provider; identity = s.identity; privyToken = s.token; if (!address) address = s.address; paintWallet(); } }).catch(() => {}).finally(() => { restoring = null; })); };
  const getChain = async () => chain || (chain = await api('/api/chain'));
  const checksum = (a) => { const h = CH.keccak256(a.slice(2).toLowerCase()).slice(2); return '0x' + a.slice(2).split('').map((c, i) => (parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c.toLowerCase())).join(''); };
  async function ensureChain() {
    const c = await getChain(), want = CH.hexInt(c.chainId);
    const have = await eth().request({ method: 'eth_chainId' }); if (have && String(have).toLowerCase() === want) return;
    try { await eth().request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] }); }
    catch (e) { await eth().request({ method: 'wallet_addEthereumChain', params: [{ chainId: want, chainName: c.name || 'Basis local', rpcUrls: [c.rpc || 'http://127.0.0.1:8545'], nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 } }] }); }
  }
  async function signIn() {
    const c = await getChain(), { nonce } = await api('/api/auth/nonce?address=' + address);
    const msg = (c.siweDomain || location.host) + ' wants you to sign in with your Ethereum account:\n' + checksum(address) + '\n\nSign in to Basis.\n\nURI: ' + location.origin + '\nVersion: 1\nChain ID: ' + c.chainId + '\nNonce: ' + nonce + '\nIssued At: ' + new Date().toISOString();
    const signature = await eth().request({ method: 'personal_sign', params: [CH.bytesToHex(new TextEncoder().encode(msg)), address] });
    const r = await api('/api/auth/verify', { body: Object.assign({ message: msg, signature }, privyToken ? { privyToken } : {}) });
    token = r.token; store.set('basis-session', token); if (r.address) address = String(r.address).toLowerCase();
  }
  async function connect() {
    if (!usePrivy() && !eth()) { status('<b>No wallet.</b> Install MetaMask or Rabby, or open this page with ?mockwallet=1 to walk the flow.', 'loss'); return false; }
    const b = $('#acConnect'); b.disabled = true; b.textContent = 'Connecting…';
    try {
      if (usePrivy()) { await ensureProvider(); if (!provider) { const s = await PV.login(); provider = s.provider; address = s.address; privyToken = s.token; identity = s.identity; } }
      else { const accs = await eth().request({ method: 'eth_requestAccounts' }); address = String(accs[0]).toLowerCase(); }
      try { await ensureChain(); } catch (e) { if (!usePrivy()) throw e; } // an embedded wallet may not know the chain yet; buying asks again
      if (!token) { b.textContent = 'Sign in…'; await signIn(); }
      await loadMe(); status('<b>Connected.</b> ' + (me.accounts.length ? 'Pick an account above, or open a new one.' : 'No accounts on this wallet yet; + New opens one.'));
      return true;
    } catch (e) { status(explain(walletErr(e)), 'loss'); return false; }
    finally { b.disabled = false; paintWallet(); }
  }
  async function signOut() { try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (e) {} if (usePrivy()) { try { await PV.logout(); } catch (e) {} } provider = null; identity = null; privyToken = null; dropSession(); status('Signed out. The demo is yours.'); }
  async function loadMe() { me = await api('/api/me'); if (me.address) address = String(me.address).toLowerCase(); paintWallet(); paintPicker(); if (selected !== 'demo' && !me.accounts.some((a) => a.id === selected)) selectDemo(); }
  function dropSession() { token = null; store.del('basis-session'); me = null; paintWallet(); paintPicker(); if (selected !== 'demo') selectDemo(); }
  function paintWallet() { const b = $('#acConnect'); if (!b) return; const label = identity && identity.label ? identity.label : CH.short(address); b.textContent = me ? label : 'Connect'; b.title = me ? 'Signed in as ' + (identity && identity.email ? identity.email + ' · ' : '') + address + ' · click to sign out' : usePrivy() ? 'Sign in with email, Google or a wallet' : 'Connect a wallet'; b.classList.toggle('signed', !!me); b.classList.toggle('pid', !!(me && identity && identity.email)); }
  if (eth() && eth().on) { eth().on('accountsChanged', (a) => { const n = a && a[0] ? String(a[0]).toLowerCase() : null; if (me && n !== address) { dropSession(); status('<b>Wallet changed.</b> Connect again to sign in with ' + (n ? CH.short(n) : 'the new account') + '.'); } }); }

  // ---------- account picker + mode ----------
  let selected = 'demo', acct = null, lastPx = 0, curCoin = (window.BASIS_TERM && BASIS_TERM.coin) || 'HYPE', statusKey = '', logSeen = new Set(), feesTotal = 0;
  const status = (html, cls) => { const el = $('#simStatus'); if (!el) return; el.className = 'status' + (cls ? ' ' + cls : ''); el.innerHTML = html; };
  function paintPicker() {
    const pick = $('#acctPick'); if (!pick) return; const accts = me ? me.accounts : [];
    pick.innerHTML = '<button data-acct="demo"' + (selected === 'demo' ? ' aria-pressed="true"' : '') + '>Demo $25K</button>'
      + accts.map((a) => '<button data-acct="' + a.id + '"' + (selected === a.id ? ' aria-pressed="true"' : '') + ' title="#' + a.id + ' · ' + esc((PLAN[a.plan] || { name: a.plan }).name) + ' · ' + esc(a.status) + '"><i class="st ' + esc(a.status) + '"></i>' + fmtK(num(a.sizeUsd)) + ' · ' + esc((PLAN[a.plan] || { short: a.plan }).short) + (a.status && a.status !== 'active' ? '<em>' + esc(a.status) + '</em>' : '') + '</button>').join('')
      + '<button id="acNew"' + (me ? ' title="Open a new account"' : ' disabled title="Connect a wallet to open accounts"') + '>+ New</button>';
  }
  $('#acctPick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.id === 'acNew') { openBuy(); return; } const id = b.dataset.acct; if (id === 'demo') selectDemo(); else if (id) select(Number(id)); });
  $('#acConnect').addEventListener('click', () => (me ? signOut() : connect()));
  function paintMode() {
    const k = $('#acMode'), sub = $('#acModeSub'); if (!k) return;
    if (acct) { k.innerHTML = '<i class="live"></i>Live · #' + acct.id; sub.textContent = (PLAN[acct.plan] || { name: acct.plan }).name + ' · ' + fmt(num(acct.sizeUsd)) + ' · ' + acct.status; }
    else { k.innerHTML = '<i class="live"></i>Demo'; sub.textContent = 'Simulated · fills off the Hyperliquid book'; }
  }
  async function select(id) {
    if (selected === id) return;
    closeWs(); selected = id; acct = null; statusKey = ''; logSeen = new Set(); feesTotal = 0; const log = $('#simLog'); if (log) log.innerHTML = '';
    term.classList.add('engine'); paintPicker(); status('Loading account #' + id + '…');
    pollHealth(); clearInterval(healthTimer); healthTimer = setInterval(() => { if (live() && document.visibilityState !== 'hidden') pollHealth(); }, 30000);
    try { applyAccount(await api('/api/accounts/' + id)); } catch (e) { status(explain(e), 'loss'); }
    if (selected === id) { openWs(id); loadFills(id); } // even after a failed load: the socket retries with backoff and the poll picks the account up when the engine answers
  }
  function selectDemo() {
    closeWs(); selected = 'demo'; acct = null; term.classList.remove('engine'); paintPicker(); paintMode(); paintPayoutBtn();
    const ap = $('#apPositions'); if (ap) ap.hidden = true;
    if (window.BASIS_SIM && BASIS_SIM.overlay) BASIS_SIM.overlay(null);
    clearInterval(healthTimer); pushMark();
    status('Back on the demo: $25,000 simulated, fills off the Hyperliquid book. Long or short when you like the look of it.');
  }

  // ---------- engine mode: paint the server's account ----------
  const set = (id, v, cls) => { const el = $(id); if (!el) return; el.textContent = v; if (cls !== undefined) el.className = el.className.replace(/\b(up|down)\b/g, '').trim() + (cls ? ' ' + cls : ''); };
  // ---------- engine prices: the chart, ticker, MARK and chips follow what the engine fills at, not the browser's Hyperliquid feed ----------
  let prices = {}, feedMode = '', healthTimer = 0;
  const engMark = (c) => { const q = prices[c]; return q ? num(q.mark) || num(q.mid) : 0; };
  const live = () => !!acct && selected !== 'demo';
  function paintFeed() { const i = $('#tmKind .live'); if (!i) return; const synth = live() && feedMode === 'synthetic'; i.textContent = synth ? 'synthetic' : 'live'; i.classList.toggle('synth', synth); i.title = synth ? 'The engine is on its synthetic feed: this is the price it fills at, not the venue' : ''; }
  function pushMark() { const m = live() ? engMark(curCoin) : 0; if (window.BASIS_SIM && BASIS_SIM.mark) BASIS_SIM.mark(live() ? m : null); if (m) set('#tmMark', fpx(m)); paintFeed(); }
  function pollHealth() { api('/api/health').then((h) => { feedMode = h && h.feed ? String(h.feed.mode || '') : ''; paintFeed(); }).catch(() => { feedMode = ''; paintFeed(); }); }
  function pollMarkets() { api('/api/markets').then((l) => { if (!Array.isArray(l)) return; const m = {}; l.forEach((x) => { m[x.coin] = x; }); prices = m; pushMark(); }).catch(() => {}); }
  const pnlAt = (p, price) => p.dir * (price - p.entry) / p.entry * p.notional - p.notional * 0.00035;
  function applyAccount(a) {
    if (selected !== a.id) return; acct = a; paintLog(a);
    const coin = curCoin, positions = a.positions || [], p = positions.find((x) => x.coin === coin) || null;
    const balance = num(a.balance), equity = num(a.equity), pnl = num(a.upnl), start = num(a.sizeUsd) || num(a.initial) || balance;
    const target = a.target != null && a.target !== '' ? num(a.target) : NaN, floors = [num(a.dailyFloor), num(a.totalFloor)];
    const fees = a.feesPaid != null ? num(a.feesPaid) : feesTotal; // the engine has no running total: it is summed from the fills
    const pos = p ? { dir: p.side === 'long' ? 1 : -1, entry: num(p.entry), notional: num(p.notional), margin: num(p.margin), lev: num(p.lev) || 1, liq: num(p.liq), coin } : null;
    const live = TRADABLE.includes(a.status);
    if (window.BASIS_SIM && BASIS_SIM.overlay) BASIS_SIM.overlay({ pos, tp: p && p.tp ? num(p.tp) : null, sl: p && p.sl ? num(p.sl) : null, balance, equity, pnl, fees, start, target, floors, liq: pos ? pos.liq : null, ended: !live });
    set('#simEq', fmt2(equity), equity >= start ? 'up' : 'down'); set('#simPnl', signed(pnl), pnl >= 0 ? 'up' : 'down');
    set('#simPos', pos ? fmt(pos.notional) + (pos.dir > 0 ? ' long' : ' short') + ' · ' + pos.lev + 'x' : positions.length ? positions.length + ' open · flat on ' + coin.replace(/^xyz:/, '') : 'Flat');
    set('#simFees', fmt2(fees));
    const top = isNaN(target) ? start * 1.1 : target, pin = $('#simPin'); if (pin) pin.style.left = (Math.max(0, Math.min(1, (equity - floors[1]) / (top - floors[1]))) * 100) + '%';
    set('#simRoom', 'room: ' + fmt(Math.max(0, equity - Math.max(floors[0], floors[1]))) + ' down' + (isNaN(target) ? '' : ' · ' + fmt(Math.max(0, target - equity)) + ' up'));
    const L = $('#simLong'), S = $('#simShort'), C = $('#simClose'); if (L) { L.disabled = S.disabled = !live; C.disabled = !live || !pos; }
    // the rules tab reads the plan's numbers
    const t = PLAN[a.plan], rules = document.querySelectorAll('#tlog .rules > div');
    if (t && rules.length >= 3) { rules[1].innerHTML = '<b>Total floor</b> ' + (100 - t.total) + '% of initial size. Static, never trails.'; rules[2].innerHTML = t.target ? '<b>Target</b> ' + t.target + '% above initial size. Hit it with positions open and you are funded on the spot.' : '<b>Target</b> None. Instant accounts are funded from day one and pay out every five days.'; }
    const win = $('#sim'); if (win && t) win.dataset.win = 'app.tradeonbasis.com/' + coin.replace(/^xyz:/, '').toLowerCase() + '-perp · ' + t.name.toLowerCase() + ' · ' + fmt(start);
    paintPositions(positions); paintMode(); paintPayoutBtn();
    // the status line follows the position, not every tick, so an error stays readable until something changes
    const key = a.status + '|' + coin + '|' + (p ? [p.entry, p.tp, p.sl, p.notional].join(',') : 'flat');
    if (key !== statusKey) {
      statusKey = key;
      if (!live) status(a.status === 'suspended' ? '<b>Floor hit.</b> Positions closed, account #' + a.id + ' is suspended. No further charges; + New opens a fresh evaluation.' : a.status === 'passed' ? '<b>Target hit. You are funded.</b> The funded account sits next to this one in the picker.' : '<b>Account ' + esc(a.status) + '.</b> It takes no orders; pick another or open a new one.', a.status === 'passed' ? 'win' : 'loss');
      else if (pos) status((pos.dir > 0 ? 'Long' : 'Short') + ' <b>' + fmt(pos.notional) + '</b> ' + esc(coin.replace(/^xyz:/, '')) + ' @ ' + fpx(pos.entry) + ', ' + pos.lev + 'x on ' + fmt(pos.margin) + ' margin. ' + (p.tp ? '<b>TP ' + fpx(num(p.tp)) + '</b> (' + signed(pnlAt(pos, num(p.tp))) + ')' : '<b>No TP</b>') + ' · ' + (p.sl ? '<b>SL ' + fpx(num(p.sl)) + '</b> (' + signed(pnlAt(pos, num(p.sl))) + ')' : '<b>No SL</b>') + ' · liq ' + fpx(pos.liq) + '. Drag the lines or use the chips.' + (a.status === 'frozen' ? ' ' + ERR.frozen : ''));
      else status('Flat on ' + esc(coin.replace(/^xyz:/, '')) + '. 25% of balance goes in as margin at the leverage you pick; TP and SL chips apply at entry.' + (a.status === 'frozen' ? ' ' + ERR.frozen : ''));
    }
  }
  function paintPositions(list) {
    const el = $('#apPositions'); if (!el) return; el.hidden = !list.length; if (!list.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="aph"><span>Open positions</span><span>Entry</span><span>Mark</span><span>Unrealised</span><span></span></div>' + list.map((p) => { const u = num(p.upnl); return '<div class="apr"><span><b>' + esc(p.coin.replace(/^xyz:/, '')) + '</b> <em class="' + (p.side === 'long' ? 'up' : 'down') + '">' + esc(p.side) + ' ' + num(p.lev) + 'x</em> ' + fmt(num(p.notional)) + '</span><span>' + fpx(num(p.entry)) + '</span><span>' + fpx(num(p.mark)) + '</span><span class="' + (u >= 0 ? 'up' : 'down') + '">' + signed(u) + '</span><button class="btn small ghost" data-close="' + esc(p.coin) + '">Close</button></div>'; }).join('');
  }
  $('#tlog').addEventListener('click', (e) => { const b = e.target.closest('button[data-close]'); if (b) closePosition(b.dataset.close); });
  function logLine(text, ts) { const log = $('#simLog'); if (!log) return; const d = document.createElement('div'); d.textContent = clock(ts) + '  ' + text; log.prepend(d); while (log.children.length > 8) log.lastChild.remove(); }
  const fillText = (f) => { const k = f.kind || f.reason; return (k && !/^(open|fill|order)$/.test(k) ? String(k).toUpperCase() : (f.side || '').toUpperCase()); }; const fillTail = (f) => ' ' + fmt(num(f.notional)) + ' ' + String(f.coin || '').replace(/^xyz:/, '') + ' @ ' + fpx(num(f.px)) + (num(f.pnl) ? '  pnl ' + signed(num(f.pnl)) : '');
  function noteFill(f) { if (!f) return; const k = f.id || f.ts; if (logSeen.has(k)) return; logSeen.add(k); feesTotal += num(f.fee); logLine(fillText(f) + fillTail(f), f.ts); }
  function paintLog(a) { (a.fills || []).slice().sort((x, y) => x.ts - y.ts).forEach(noteFill); }
  // the engine keeps fills out of the account document: fetch them once per selection for the log and the fee total
  async function loadFills(id) { try { const r = await api('/api/accounts/' + id + '/fills?limit=200'); if (selected !== id) return; (Array.isArray(r) ? r : (r && r.fills) || []).slice().sort((x, y) => x.ts - y.ts).forEach(noteFill); if (acct) applyAccount(acct); } catch (e) {} }
  function onEvent(ev) {
    if (!ev || (ev.accountId && ev.accountId !== selected)) return;
    const K = { suspended: 'FLOOR HIT', passed: 'TARGET HIT', liquidated: 'LIQUIDATED ' + (ev.coin || ''), tp: 'TP ' + (ev.coin || ''), sl: 'SL ' + (ev.coin || ''), payout: 'PAYOUT ' + (ev.stage || '').toLowerCase() };
    logLine(K[ev.kind] || String(ev.kind).toUpperCase());
    if (ev.kind === 'liquidated') status('<b>Liquidated.</b> The ' + esc(ev.coin || '') + ' position lost its whole margin.', 'loss');
    if (ev.kind === 'payout') { if (/^paid$/i.test(ev.stage || '')) { status('<b>Paid.</b> ' + (ev.to === 'credit' ? 'Credited to your account for the next purchase' : 'USDC is in the wallet') + '; balance back to initial size.', 'win'); loadMe().catch(() => {}); } if (!$('#paySheet').hidden) { poolAt = 0; paintPay(); } }
    if (ev.kind === 'passed') loadMe().catch(() => {});
  }
  addEventListener('basis:sim', (e) => { const s = e.detail; if (s.px) lastPx = s.px; if (s.coin && s.coin !== curCoin) { curCoin = s.coin; statusKey = ''; if (acct) { applyAccount(acct); pushMark(); } } if (acct && isNaN(s.target)) set('#acTarget', '—'); });
  const refresh = () => api('/api/accounts/' + selected).then(applyAccount).catch(() => {});

  // ---------- account channel: WebSocket with backoff, polling while it is down ----------
  let ws = null, wsTimer = 0, pollTimer = 0, pingTimer = 0, backoff = 1000;
  function openWs(id) {
    closeWs(); if (!token) return;
    let sock; try { sock = new WebSocket(API.replace(/^http/, 'ws') + '/ws'); } catch (e) { startPoll(); return; }
    ws = sock;
    sock.onopen = () => { backoff = 1000; stopPoll(); sock.send(JSON.stringify({ op: 'sub', ch: 'account', id, token })); sock.send(JSON.stringify({ op: 'sub', ch: 'prices' })); pingTimer = setInterval(() => { if (sock.readyState === 1) sock.send(JSON.stringify({ op: 'ping' })); }, 20000); term.classList.remove('polling'); };
    sock.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.ch === 'account' && m.data) applyAccount(m.data); else if (m.ch === 'prices' && m.data) { prices = m.data; pushMark(); } else if (m.ch === 'fill' && m.data && (!m.data.accountId || m.data.accountId === selected)) noteFill(m.data); else if (m.ch === 'event') onEvent(m.data); else if (m.ch === 'error' && m.data) status(explain(m.data), 'loss'); };
    sock.onclose = () => { if (sock !== ws) return; clearInterval(pingTimer); ws = null; if (selected !== id) return; term.classList.add('polling'); startPoll(); wsTimer = setTimeout(() => { if (selected === id) openWs(id); }, backoff); backoff = Math.min(backoff * 2, 15000); };
    sock.onerror = () => {};
  }
  function closeWs() { clearTimeout(wsTimer); clearInterval(pingTimer); stopPoll(); term.classList.remove('polling'); if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) {} } }
  function startPoll() { stopPoll(); pollTimer = setInterval(() => { if (selected !== 'demo' && document.visibilityState !== 'hidden') { refresh(); pollMarkets(); } }, 2000); }
  function stopPoll() { clearInterval(pollTimer); pollTimer = 0; }

  // ---------- orders: the same buttons, chips and keys, posted to the engine ----------
  const sheetOpen = () => !$('#buySheet').hidden || !$('#paySheet').hidden;
  const pressedN = (sel, key) => { const b = $(sel + ' button[aria-pressed="true"]'); return b ? Number(b.dataset[key]) : 0; };
  const ticket = () => ({ lev: pressedN('#simSize', 'size') || 10, tpPct: pressedN('#simLv .chips[data-k="tp"]', 'pct'), slPct: pressedN('#simLv .chips[data-k="sl"]', 'pct') });
  let sending = false, marginUnit = 100; // marginPct is a percent (25); an engine that reads it as a fraction answers margin_cap with a cap <= 1, so we retry once with 0.25 and remember
  async function sendOrder(body) {
    const b = Object.assign({}, body, { marginPct: body.marginPct * marginUnit / 100 });
    try { return await api('/api/accounts/' + acct.id + '/orders', { body: b }); }
    catch (e) { const cap = e.code === 'margin_cap' && /\(0,\s*([0-9.]+)\]/.exec(e.error || ''); if (cap && Number(cap[1]) <= 1 && marginUnit === 100) { marginUnit = 1; return sendOrder(body); } throw e; }
  }
  async function place(side) {
    if (!acct || sending || sheetOpen()) return;
    const t = ticket(), d = side === 'long' ? 1 : -1, coin = curCoin, px = engMark(coin); // the engine's mark, never the chart's own feed
    if (!px) { status(ERR.no_price, 'loss'); return; }
    const body = { clientId: rid(), coin, side, type: 'market', leverage: t.lev, marginPct: 25, tp: t.tpPct && px ? px * (1 + d * t.tpPct / 100) : null, sl: t.slPct && px ? px * (1 - d * t.slPct / 100) : null };
    sending = true; status('Sending ' + side + ' on ' + esc(coin.replace(/^xyz:/, '')) + ' at ' + t.lev + 'x…');
    try { const r = await sendOrder(body); if (r && r.fill) noteFill(r.fill); else if (r && r.order) logLine((r.order.type || 'order').toUpperCase() + ' ' + side.toUpperCase() + ' ' + coin + ' resting'); statusKey = ''; await refresh(); }
    catch (e) { status(explain(e), 'loss'); }
    finally { sending = false; }
  }
  async function closePosition(coin) {
    if (!acct || sending) return; sending = true; status('Closing ' + esc(coin.replace(/^xyz:/, '')) + '…');
    try { const r = await api('/api/accounts/' + acct.id + '/positions/' + encodeURIComponent(coin) + '/close', { method: 'POST', body: {} }); const f = r && r.fill; if (f) { noteFill(f); statusKey = ''; await refresh(); status('Closed ' + esc(coin.replace(/^xyz:/, '')) + ' at ' + fpx(num(f.px)) + ' for <b>' + signed(num(f.pnl)) + '</b> after fees. Equity ' + fmt2(num(acct.equity)) + '.', num(f.pnl) >= 0 ? 'win' : 'loss'); } else { statusKey = ''; await refresh(); } }
    catch (e) { status(explain(e), 'loss'); }
    finally { sending = false; }
  }
  async function patchLines(coin, body) {
    if (!acct) return; try { await api('/api/accounts/' + acct.id + '/positions/' + encodeURIComponent(coin), { method: 'PATCH', body }); statusKey = ''; await refresh(); } catch (e) { status(explain(e), 'loss'); }
  }
  $('#simLong').addEventListener('click', () => { if (acct) place('long'); });
  $('#simShort').addEventListener('click', () => { if (acct) place('short'); });
  $('#simClose').addEventListener('click', () => { if (acct) closePosition(curCoin); });
  document.querySelectorAll('#simLv .chips').forEach((row) => row.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !acct) return;
    const p = (acct.positions || []).find((x) => x.coin === curCoin); if (!p) return;
    const k = row.dataset.k, pct = Number(b.dataset.pct), d = p.side === 'long' ? 1 : -1, entry = num(p.entry);
    patchLines(curCoin, { [k]: pct ? entry * (1 + d * (k === 'tp' ? pct : -pct) / 100) : null });
  }));
  addEventListener('basis:drag', (e) => { if (acct) patchLines(curCoin, { tp: e.detail.tp || null, sl: e.detail.sl || null }); });

  // ---------- buy sheet: plan x size, referral code, approve then buy, then wait for the indexer ----------
  let plans = null, buySel = { plan: 'open', size: 25000 }, buying = false, payWay = 'usdc';
  const sheet = (id, open) => { const s = $(id); s.hidden = !open; document.body.classList.toggle('sheet-open', open); };
  const normalizePlans = (j) => { const list = Array.isArray(j) ? j : Array.isArray(j.plans) ? j.plans : Object.entries(j.plans || j).map(([k, v]) => Object.assign({ plan: k }, v)); return list.map((p) => { const key = String(p.plan || p.name || p.id || '').toLowerCase().replace(/^1-step /, ''), prices = {}, cells = {}; if (Array.isArray(p.prices)) p.prices.forEach((x) => { const s = num(x.sizeUsd || x.size); prices[s] = x.price != null ? x.price : x.usdc; if (x.allowed === false) cells[s] = { allowed: false, reason: x.reason || 'Not open to this identity' }; }); else Object.entries(p.prices || {}).forEach(([s, v]) => { prices[num(s)] = v && typeof v === 'object' ? v.price : v; if (v && typeof v === 'object' && v.allowed === false) cells[num(s)] = { allowed: false, reason: v.reason || 'Not open to this identity' }; }); if (p.allowed === false) Object.keys(prices).forEach((s) => { cells[s] = { allowed: false, reason: p.reason || 'Not open to this identity' }; }); const t = p.terms || p; return { plan: key, index: p.index != null ? Number(p.index) : p.enum != null ? Number(p.enum) : (PLAN[key] || {}).index, name: p.name || (PLAN[key] || {}).name || key, target: t.target, daily: t.daily != null ? t.daily : t.dailyLoss, total: t.total != null ? t.total : t.totalLoss, lifetimeDays: t.lifetimeDays, payout: payoutText(t.payout || p.payout), enabled: p.enabled !== false, prices, cells }; }).filter((p) => p.index != null); };
  const pct = (v) => (v == null ? null : (Number(v) <= 1 ? Number(v) * 100 : Number(v)));
  const payoutText = (po) => (!po ? '' : typeof po === 'string' ? po : po.windowDays ? 'every ' + po.windowDays + ' days, ' + pct(po.minPctOfSize) + '-' + pct(po.maxPctOfSize) + '% of size' : 'on demand once funded, >= $' + (po.minGrossUsd || 25));
  async function openBuy() {
    if (!me && !(await connect())) return;
    sheet('#buySheet', true); $('#buyStatus').className = 'status'; $('#buyStatus').textContent = 'Loading plans…';
    try { plans = normalizePlans(await api('/api/plans')); paintBuy(); $('#buyStatus').textContent = me && num(me.credit) > 0 ? 'One fee. Pay in USDC (approve, then buy) or spend your account credit (one prompt).' : 'One fee, paid in USDC, two wallet prompts: approve, then buy.'; }
    catch (e) { $('#buyStatus').className = 'status loss'; $('#buyStatus').innerHTML = explain(e); }
  }
  function paintBuy() {
    const sizes = [...new Set(plans.flatMap((p) => Object.keys(p.prices).map(Number)))].sort((a, b) => a - b);
    if (!plans.some((p) => p.plan === buySel.plan)) buySel.plan = plans[0].plan; if (!sizes.includes(buySel.size)) buySel.size = sizes[Math.min(2, sizes.length - 1)];
    $('#buyGrid').innerHTML = '<div class="gh"><span></span>' + sizes.map((s) => '<span>' + fmtK(s) + '</span>').join('') + '</div>' + plans.map((p) => '<div class="gr"><span class="gn">' + esc(p.name) + '</span>' + sizes.map((s) => { const v = p.prices[s], c = p.cells[s]; if (v == null || !p.enabled) return '<button disabled>—</button>'; if (c && c.allowed === false) return '<button class="na" aria-disabled="true" data-plan="' + esc(p.plan) + '" data-size="' + s + '" data-reason="' + esc(c.reason) + '" title="' + esc(c.reason) + '">' + Math.round(num(v)) + '</button>'; return '<button data-plan="' + esc(p.plan) + '" data-size="' + s + '"' + (buySel.plan === p.plan && buySel.size === s ? ' aria-pressed="true"' : '') + '>' + Math.round(num(v)) + '</button>'; }).join('') + '</div>').join('');
    const p = plans.find((x) => x.plan === buySel.plan), price = p ? p.prices[buySel.size] : null, closed = p && p.cells[buySel.size] && p.cells[buySel.size].allowed === false ? p.cells[buySel.size] : null;
    const cap = $('#buyCap'); if (cap) cap.innerHTML = closed ? '<b>' + esc(p.name) + ' ' + fmtK(buySel.size) + ':</b> ' + esc(closed.reason) : plans.some((x) => Object.values(x.cells).some((y) => y.allowed === false)) ? 'Struck-through cells are closed to this identity; hover one for the reason.' : '';
    // pay with credit: offered when the account credit covers the price (buyWithCredit on Checkout, one prompt, no approval)
    const credit = me ? num(me.credit) : 0, way = $('#buyWay'); if (way) { way.hidden = !(credit > 0); const cb = way.querySelector('[data-way="credit"]'); cb.disabled = price == null || credit < num(price); cb.textContent = 'Pay with credit · ' + fmt2(credit); cb.title = cb.disabled ? 'Your credit covers up to ' + fmt2(credit) : 'Spend ' + Math.round(num(price)) + ' of your ' + fmt2(credit) + ' credit'; if (cb.disabled && payWay === 'credit') payWay = 'usdc'; way.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.way === payWay ? 'true' : 'false')); }
    $('#buyTerms').textContent = p ? [pct(p.target) ? 'target ' + pct(p.target) + '%' : 'no target', 'daily ' + (pct(p.daily) || 3) + '%', 'total ' + (pct(p.total) || 6) + '%', p.lifetimeDays ? p.lifetimeDays + ' days' : 'unlimited', p.payout || '80/20'].join(' · ') : '';
    $('#buyTotal').textContent = price != null ? Math.round(num(price)).toLocaleString('en-US') + ' USDC' : '—';
    $('#buyGo').disabled = price == null || buying || !!closed; $('#buyGo').textContent = payWay === 'credit' ? 'Buy with credit' : 'Approve ' + (price != null ? Math.round(num(price)) : '') + ' USDC';
  }
  const showReason = (b) => { const cap = $('#buyCap'); if (cap && b && b.dataset.reason) cap.innerHTML = '<b>' + esc((plans.find((x) => x.plan === b.dataset.plan) || { name: b.dataset.plan }).name) + ' ' + fmtK(Number(b.dataset.size)) + ':</b> ' + esc(b.dataset.reason); };
  $('#buyGrid').addEventListener('click', (e) => { const b = e.target.closest('button[data-plan]'); if (!b || buying) return; if (b.classList.contains('na')) { showReason(b); return; } buySel = { plan: b.dataset.plan, size: Number(b.dataset.size) }; paintBuy(); });
  $('#buyGrid').addEventListener('mouseover', (e) => { const b = e.target.closest('button.na'); if (b && !buying) showReason(b); });
  const buyWay = $('#buyWay'); if (buyWay) buyWay.addEventListener('click', (e) => { const b = e.target.closest('button[data-way]'); if (!b || b.disabled || buying) return; payWay = b.dataset.way; paintBuy(); });
  const step = (box, k) => { const all = [...box.querySelectorAll('span')], at = k ? all.findIndex((x) => x.dataset.s.toLowerCase() === String(k).toLowerCase()) : -1; all.forEach((s, i) => { s.classList.toggle('now', i === at); s.classList.toggle('done', at >= 0 && i < at); }); };
  const stageOf = (p) => String((p && p.stage) || '').toLowerCase(); // the engine writes stages in lower case, the spec in Title case
  async function waitReceipt(hash) { for (let i = 0; i < 180; i++) { const r = await eth().request({ method: 'eth_getTransactionReceipt', params: [hash] }); if (r) { if (r.status === '0x1' || r.status === 1) return r; throw { code: 'reverted', error: 'The transaction reverted (' + hash.slice(0, 10) + ').' }; } await new Promise((r) => setTimeout(r, 1000)); } throw { code: 'timeout', error: 'No receipt after three minutes.' }; }
  async function buy() {
    if (buying || !plans) return; const p = plans.find((x) => x.plan === buySel.plan), price = p && p.prices[buySel.size]; if (price == null) return;
    const st = $('#buyStatus'), say = (h, c) => { st.className = 'status' + (c ? ' ' + c : ''); st.innerHTML = h; };
    buying = true; $('#buyGo').disabled = true; $('#buyGrid').classList.add('locked');
    try {
      await ensureProvider(); const c = await getChain(); await ensureChain();
      const amount = CH.toUnits(price, c.usdcDecimals != null ? c.usdcDecimals : 6), code = $('#buyCode').value.trim();
      const credit = payWay === 'credit' && me && num(me.credit) >= num(price); // buyWithCredit: the pool debits creditOf[trader], no USDC moves
      if (!credit) {
        step($('#buySteps'), 'approve'); say('Checking the USDC allowance…');
        const al = await eth().request({ method: 'eth_call', params: [{ to: c.usdc, data: CH.encodeCall('allowance(address,address)', [address, c.checkout]) }, 'latest'] });
        if (BigInt(al && al !== '0x' ? al : 0) < amount) { say('Approve <b>' + Math.round(num(price)) + ' USDC</b> in the wallet…'); const h = await eth().request({ method: 'eth_sendTransaction', params: [{ from: address, to: c.usdc, data: CH.encodeCall('approve(address,uint256)', [c.checkout, amount]) }] }); say('Approval sent (' + h.slice(0, 10) + '…), waiting for the block…'); await waitReceipt(h); }
      }
      step($('#buySteps'), 'buy'); $('#buyGo').textContent = 'Buying…'; say('Confirm the purchase in the wallet: <b>' + esc(p.name) + ' ' + fmtK(buySel.size) + '</b> for ' + Math.round(num(price)) + (credit ? ' of account credit' : ' USDC') + (code ? ' with code ' + esc(code) : '') + '.');
      const before = new Set((me ? me.accounts : []).map((a) => a.id));
      const data = CH.encodeCall(credit ? 'buyWithCredit(uint8,uint32,bytes32)' : 'buy(uint8,uint32,bytes32)', [p.index, buySel.size, CH.refCode(code)]);
      const h = await eth().request({ method: 'eth_sendTransaction', params: [{ from: address, to: c.checkout, data }] });
      say('Purchase sent (' + h.slice(0, 10) + '…), waiting for the block…'); const rc = await waitReceipt(h);
      step($('#buySteps'), 'index'); say('Mined in block ' + parseInt(rc.blockNumber, 16) + '. Waiting for the indexer to open the account…');
      let fresh = null; for (let i = 0; i < 40 && !fresh; i++) { await new Promise((r) => setTimeout(r, 1500)); try { me = await api('/api/me'); } catch (e) {} fresh = (me ? me.accounts : []).find((a) => !before.has(a.id)); }
      if (!fresh) throw { code: 'indexer', error: 'The purchase is onchain but the engine has not picked it up yet. It will appear in the picker when it does.' };
      step($('#buySteps'), null); paintPicker(); say('<b>Account #' + fresh.id + ' is open.</b> ' + esc((PLAN[fresh.plan] || { name: fresh.plan }).name) + ', ' + fmt(num(fresh.sizeUsd)) + '.', 'win');
      setTimeout(() => { sheet('#buySheet', false); select(fresh.id); }, 900);
    } catch (e) { say(explain(walletErr(e)), 'loss'); step($('#buySteps'), null); }
    finally { buying = false; $('#buyGrid').classList.remove('locked'); paintBuy(); }
  }
  $('#buyGo').addEventListener('click', buy);
  $('#buyClose').addEventListener('click', () => sheet('#buySheet', false)); $('#buyCancel').addEventListener('click', () => sheet('#buySheet', false));
  $('#buyCode').addEventListener('input', () => { $('#buyHint').textContent = $('#buyCode').value.trim() ? 'A valid code takes 5% off your first purchase; the contract applies it.' : ''; });

  // ---------- payout sheet ----------
  let payTimer = 0, payTo = 'wallet', poolQueue = null, poolAt = 0;
  function paintPayoutBtn() { const b = $('#acPayout'); if (!b) return; const pend = acct && acct.pendingPayout; b.hidden = !acct || !(num(acct.payoutAvailable) > 0 || pend); b.textContent = pend ? 'Payout · ' + (stageOf(pend) || 'pending') : 'Payout'; }
  const dur = (s) => (s >= 86400 ? Math.round(s / 86400) + 'd' : s >= 3600 ? Math.round(s / 3600) + 'h' : s >= 60 ? Math.round(s / 60) + 'm' : Math.max(0, Math.round(s)) + 's');
  async function openPay() { if (!acct) return; sheet('#paySheet', true); try { await getChain(); } catch (e) {} poolAt = 0; paintPay(); clearInterval(payTimer); payTimer = setInterval(paintPay, 1000); }
  // the queue from GET /api/pool: position and the estimated flag for the pending request (also on the request itself when the engine sends them)
  function pollQueue() { if (Date.now() - poolAt < 8000) return; poolAt = Date.now(); api('/api/pool').then((p) => { poolQueue = p && Array.isArray(p.queue) ? p.queue : []; if (!$('#paySheet').hidden) paintPay(); }).catch(() => {}); }
  function paintPay() {
    if (!acct || $('#paySheet').hidden) { clearInterval(payTimer); return; }
    const pend = acct.pendingPayout, gross = pend ? num(pend.gross) : num(acct.payoutAvailable), win = pend && pend.readyAt && pend.requestedAt ? (pend.readyAt - pend.requestedAt) / 1000 : (chain && chain.challengeWindow) || 86400;
    $('#payAcct').textContent = '#' + acct.id + ' · ' + (PLAN[acct.plan] || { name: acct.plan }).name;
    $('#payGross').textContent = fmt2(gross); $('#payNet').textContent = fmt2(gross * 0.8); $('#payWindow').textContent = dur(win);
    const st0 = stageOf(pend), stage = pend ? st0.replace(/^\w/, (c) => c.toUpperCase()) : 'Not requested'; $('#payStage').textContent = stage + (st0 === 'requested' && pend.readyAt ? ' · ' + dur((pend.readyAt - Date.now()) / 1000) + ' left' : '');
    step($('#paySteps'), st0 === 'resolved' ? 'verified' : st0 || null);
    const to = pend ? (pend.to || 'wallet') : payTo, way = $('#payTo'); if (way) way.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.to === to ? 'true' : 'false'); b.disabled = !!pend; });
    const where = $('#payWhere'); if (where) where.textContent = to === 'credit' ? 'account credit' : CH.short(address);
    const q = pend ? ((poolQueue || []).find((x) => String(x.id) === String(pend.id)) || (pend.position != null ? pend : null)) : null, qe = $('#payQueue');
    if (qe) qe.innerHTML = q ? '#' + esc(q.position) + (poolQueue && poolQueue.length ? ' of ' + poolQueue.length : '') + '<em class="' + (q.estimated ? 'est' : 'firm') + '">' + (q.estimated ? 'estimated' : 'covered') + '</em>' : pend ? (st0 === 'paid' || st0 === 'finalized' ? 'paid' : '—') : 'not queued';
    if (pend && (st0 === 'requested' || st0 === 'resolved')) pollQueue();
    $('#payGo').hidden = !!pend; $('#payCancel').hidden = !pend || st0 === 'paid' || st0 === 'finalized';
    const st = $('#payStatus'); if (!st.dataset.err) { st.className = 'status'; st.innerHTML = pend ? (st0 === 'requested' ? 'Requested' + (q ? ', <b>#' + esc(q.position) + ' in the queue</b>' + (q.estimated ? ' (estimated: the pool does not yet cover everything ahead of it)' : '') : '') + '. Anyone can dispute it inside the window; when it closes clean the keeper pays <b>' + fmt2(gross * 0.8) + '</b> ' + (to === 'credit' ? 'as account credit' : 'to ' + CH.short(address)) + ', in queue order, as the pool allows.' : st0 === 'disputed' ? '<b>Disputed.</b> A reviewer decides; nothing moves until then.' : st0 === 'verified' || st0 === 'resolved' ? '<b>Cleared.</b> The keeper pays on its next pass, in queue order.' : st0 === 'paid' || st0 === 'finalized' ? '<b>Paid.</b> ' + fmt2(num(pend.net) || gross * 0.8) + (to === 'credit' ? ' is on your account as credit: spend it on the next account.' : ' went to ' + CH.short(address) + (pend.tx ? ' (' + esc(String(pend.tx).slice(0, 10)) + '\u2026)' : '') + '.') : 'Stage ' + esc(stage) + '.') : gross > 0 ? 'Gross profit above initial size, closed only. 80% is yours; 20% goes to referral, insurance and the team. ' + (payTo === 'credit' ? 'As <b>credit</b> it stays in the pool and pays for your next account; no USDC moves.' : 'Paid in <b>USDC on Arbitrum</b> to ' + CH.short(address) + ', in queue order.') + ' The balance resets to initial size when it pays.' : 'Nothing to pay out yet: close profit above initial size first.'; }
  }
  async function payGo() { const st = $('#payStatus'); st.dataset.err = ''; try { $('#payGo').disabled = true; const r = await api('/api/accounts/' + acct.id + '/payout', { method: 'POST', body: { to: payTo } }); await refresh(); if (r && r.request && acct && acct.pendingPayout && r.request.position != null) acct.pendingPayout = Object.assign({}, acct.pendingPayout, { position: r.request.position, estimated: !!r.request.estimated }); poolAt = 0; paintPay(); } catch (e) { st.dataset.err = '1'; st.className = 'status loss'; st.innerHTML = explain(e); } finally { $('#payGo').disabled = false; } }
  async function payCancel() { const st = $('#payStatus'); st.dataset.err = ''; try { await api('/api/accounts/' + acct.id + '/payout', { method: 'DELETE' }); await refresh(); paintPay(); } catch (e) { st.dataset.err = '1'; st.className = 'status loss'; st.innerHTML = explain(e); } }
  $('#acPayout').addEventListener('click', openPay); $('#payGo').addEventListener('click', payGo); $('#payCancel').addEventListener('click', payCancel);
  const payToEl = $('#payTo'); if (payToEl) payToEl.addEventListener('click', (e) => { const b = e.target.closest('button[data-to]'); if (!b || b.disabled) return; payTo = b.dataset.to; paintPay(); });
  const closePay = () => { sheet('#paySheet', false); clearInterval(payTimer); $('#payStatus').dataset.err = ''; };
  $('#payClose').addEventListener('click', closePay); $('#payDone').addEventListener('click', closePay);
  document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s && !buying) { sheet('#' + s.id, false); clearInterval(payTimer); } }));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen() && !buying) { sheet('#buySheet', false); closePay(); } }, true);

  // ---------- boot: restore the session, else stay on the demo ----------
  paintPicker(); paintMode(); paintWallet();
  if (token) loadMe().then(() => status('<b>Signed in</b> as ' + (identity && identity.label ? esc(identity.label) : CH.short(address)) + '. ' + (me.accounts.length ? 'Pick an account above or stay on the demo.' : '+ New opens your first account.'))).catch((e) => { if (e.code !== 'unauthorized') status(explain(e), 'loss'); });
  // Privy: finish a Google redirect (connect runs the SIWE step), or quietly restore a returning user's provider and identity
  if (usePrivy()) { if (PV.pendingOAuth()) connect(); else ensureProvider(); }
})();
