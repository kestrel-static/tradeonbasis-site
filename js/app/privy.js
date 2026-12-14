// Privy sign-in for the terminal. Wraps @privy-io/js-sdk-core (pinned; esm.sh in dev, js/vendor/privy.js in the
// production build) behind one small object, window.BASIS_PRIVY:
//   enabled()        true when window.BASIS_PRIVY_APP_ID is set (or ?mockprivy=1 on a dev page)
//   login()          opens the modal (email code / Google / external wallet) and resolves to a session:
//                    { provider (EIP-1193 for the active wallet), address, token (Privy access token), identity }
//   restore()        resolves the session of a returning user (or finishes a Google redirect), else null
//   logout()
// js/app.js takes the provider and runs its usual SIWE sign-in with the engine, sending `privyToken`.
// With no app id nothing here loads and the Connect button falls back to window.ethereum / ?testwallet= as before.
window.BASIS_PRIVY = (() => {
  const q = new URLSearchParams(location.search), PROD = !!document.documentElement.dataset.prod;
  const MOCK = !PROD && q.get('mockprivy') === '1';
  const APP_ID = String(window.BASIS_PRIVY_APP_ID || '').trim(), CLIENT_ID = String(window.BASIS_PRIVY_CLIENT_ID || '').trim();
  // dev: esm.sh bundles the SDK and resolves its viem peer at runtime (esm.sh cannot build the SDK with viem pinned
  // through ?deps, so the pin lives in the production build: tools/build_dist.py vendors this SDK version with
  // viem 2.58.13 and checks every file against a checksum, and sets window.BASIS_PRIVY_SDK to the vendored file)
  const SDK_VERSION = '0.82.2';
  const SDK_URL = window.BASIS_PRIVY_SDK || ('https://esm.sh/@privy-io/js-sdk-core@' + SDK_VERSION + '?bundle');
  const CH = window.BASIS_CHAIN, API = CH && CH.apiBase ? CH.apiBase() : String(window.BASIS_API || 'http://localhost:8787').replace(/\/$/, '');
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const short = (a) => (a ? a.slice(0, 6) + '\u2026' + a.slice(-4) : '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const enabled = () => MOCK || !!APP_ID;
  const pendingOAuth = () => enabled() && !!q.get('privy_oauth_code');
  const fail = (code, error) => Object.assign(new Error(error), { code, error });

  // ---------- the modal: one sheet in the terminal's own chrome ----------
  let box = null, done = null, busy = false;
  function build() {
    if (box) return box;
    box = document.createElement('div'); box.className = 'sheet pvy'; box.id = 'pvySheet'; box.hidden = true;
    box.innerHTML = '<div class="sheetbox panel" role="dialog" aria-modal="true" aria-label="Sign in">'
      + '<div class="head"><h3>Sign in</h3><span class="eyebrow"><span class="live">' + (MOCK ? 'mock privy' : 'Privy') + '</span></span><button class="xbtn" id="pvyClose" aria-label="Close">&#215;</button></div>'
      + '<div class="sheetbody">'
      + '<div class="k">Email</div>'
      + '<div class="pvyrow"><input id="pvyEmail" type="email" placeholder="you@example.com" autocomplete="email" spellcheck="false"><button class="btn primary" id="pvySend">Send code</button></div>'
      + '<div class="pvyrow" id="pvyCodeRow" hidden><input id="pvyCode" inputmode="numeric" placeholder="6-digit code" autocomplete="one-time-code" maxlength="6"><button class="btn primary" id="pvyVerify">Sign in</button></div>'
      + '<div class="pvyor"><span>or</span></div>'
      + '<div class="pvybtns"><button class="btn" id="pvyGoogle"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z"/><path fill="currentColor" opacity=".7" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="currentColor" opacity=".5" d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z"/><path fill="currentColor" opacity=".85" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.8 9.4 6 12 6z"/></svg>Continue with Google</button>'
      + '<button class="btn" id="pvyWallet"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h5M3 10h18"/></svg>Connect a wallet</button></div>'
      + '<div class="status" id="pvyStatus">One sign-in, no KYC. Email and Google get a wallet made for you; your own wallet signs for itself.</div>'
      + '<div class="pvyfoot">By signing in you agree to the <a href="../terms/" target="_blank" rel="noopener">terms</a> and the <a href="../privacy/" target="_blank" rel="noopener">privacy notice</a> (drafts).</div>'
      + '</div></div>';
    document.body.appendChild(box);
    const say = (h, c) => { const s = $('#pvyStatus'); s.className = 'status' + (c ? ' ' + c : ''); s.innerHTML = h; };
    const run = async (fn) => { if (busy) return; busy = true; box.classList.add('busy'); try { const s = await fn(); if (s) finish(null, s); } catch (e) { say('<b>' + esc(e && e.code === 'wallet_rejected' ? 'Cancelled.' : 'Sign-in failed.') + '</b> ' + esc((e && (e.error || e.message)) || 'Try again.'), 'loss'); } finally { busy = false; box.classList.remove('busy'); } };
    $('#pvyClose').addEventListener('click', () => finish(fail('wallet_rejected', 'Sign-in closed.')));
    box.addEventListener('click', (e) => { if (e.target === box && !busy) finish(fail('wallet_rejected', 'Sign-in closed.')); });
    $('#pvySend').addEventListener('click', () => run(async () => { const email = $('#pvyEmail').value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('<b>Email.</b> Type the address the code should go to.', 'loss'); return null; } say('Sending a code to <b>' + esc(email) + '</b>\u2026'); await impl.sendCode(email); $('#pvyCodeRow').hidden = false; $('#pvyCode').focus(); say('Code sent to <b>' + esc(email) + '</b>. Type it here.' + (MOCK ? ' (mock: any six digits)' : '')); return null; }));
    $('#pvyVerify').addEventListener('click', () => run(async () => { const email = $('#pvyEmail').value.trim(), code = $('#pvyCode').value.trim(); if (!/^\d{6}$/.test(code)) { say('<b>Code.</b> Six digits.', 'loss'); return null; } say('Checking the code\u2026'); return impl.loginEmail(email, code, say); }));
    $('#pvyCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#pvyVerify').click(); });
    $('#pvyEmail').addEventListener('keydown', (e) => { if (e.key === 'Enter') ($('#pvyCodeRow').hidden ? $('#pvySend') : $('#pvyVerify')).click(); });
    $('#pvyGoogle').addEventListener('click', () => run(async () => { say('Opening Google\u2026'); return impl.loginGoogle(say); }));
    $('#pvyWallet').addEventListener('click', () => run(async () => { say('Connect and sign in the wallet\u2026'); return impl.loginWallet(say); }));
    return box;
  }
  function finish(err, session) { const d = done; done = null; if (box) { box.hidden = true; document.body.classList.remove('sheet-open'); } if (!d) return; if (err) d.reject(err); else d.resolve(session); }
  function login() {
    if (!enabled()) return Promise.reject(fail('privy_off', 'Privy is not configured on this page.'));
    build(); if (done) finish(fail('wallet_rejected', 'Sign-in restarted.'));
    $('#pvyCodeRow').hidden = true; $('#pvyCode').value = ''; const s = $('#pvyStatus'); s.className = 'status'; s.innerHTML = 'One sign-in, no KYC. Email and Google get a wallet made for you; your own wallet signs for itself.';
    box.hidden = false; document.body.classList.add('sheet-open'); setTimeout(() => $('#pvyEmail').focus(), 50);
    return new Promise((resolve, reject) => { done = { resolve, reject }; });
  }

  // ---------- identity from a Privy user document (snake_case from js-sdk-core; camelCase tolerated) ----------
  function identityOf(user, address, kind) {
    const accs = (user && (user.linked_accounts || user.linkedAccounts)) || [];
    const email = (accs.find((a) => a.type === 'email') || {}).address || (accs.find((a) => a.type === 'google_oauth') || {}).email || '';
    return { id: (user && user.id) || '', kind, email, label: email || short(address), address };
  }

  // ---------- the real SDK ----------
  let sdk = null, privy = null, frameReady = null;
  async function boot() {
    if (privy) return privy;
    sdk = await import(SDK_URL);
    const info = await fetch(API + '/api/chain').then((r) => r.json()).catch(() => ({}));
    const chain = { id: Number(info.chainId) || 42161, name: info.name || 'Arbitrum One', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [info.rpc || 'https://arb1.arbitrum.io/rpc'] } } };
    const Privy = sdk.default; privy = new Privy({ appId: APP_ID, clientId: CLIENT_ID || undefined, storage: new sdk.LocalStorage(), supportedChains: [chain] });
    await privy.initialize();
    // the embedded wallet lives in Privy's iframe; the SDK talks to it through postMessage
    const iframe = document.createElement('iframe'); iframe.src = privy.embeddedWallet.getURL(); iframe.style.display = 'none'; iframe.setAttribute('aria-hidden', 'true'); iframe.title = 'Privy wallet';
    frameReady = new Promise((r) => { iframe.onload = () => r(); setTimeout(r, 8000); });
    document.body.appendChild(iframe); privy.setMessagePoster(iframe.contentWindow);
    addEventListener('message', (e) => { if (e.source !== iframe.contentWindow) return; let d = e.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (x) { return; } } try { privy.embeddedWallet.onMessage(d); } catch (x) {} });
    return privy;
  }
  async function embeddedSession(user) {
    await frameReady;
    let w = sdk.getUserEmbeddedEthereumWallet(user);
    if (!w) { const r = typeof privy.embeddedWallet.createEthereumWallet === 'function' ? await privy.embeddedWallet.createEthereumWallet({}) : await privy.embeddedWallet.create({}); user = r.user || user; w = r.wallet || sdk.getUserEmbeddedEthereumWallet(user); }
    if (!w) throw fail('privy', 'No embedded wallet on this Privy account.');
    const ent = sdk.getEntropyDetailsFromUser(user);
    const provider = await privy.embeddedWallet.getEthereumProvider({ wallet: w, entropyId: ent.entropyId, entropyIdVerifier: ent.entropyIdVerifier });
    const address = String(w.address).toLowerCase();
    return { provider, address, token: await privy.getAccessToken(), identity: identityOf(user, address, 'embedded') };
  }
  async function externalSession(user, provider, address) { return { provider, address, token: await privy.getAccessToken(), identity: identityOf(user, address, 'wallet') }; }
  const real = {
    async sendCode(email) { await boot(); await privy.auth.email.sendCode(email); },
    async loginEmail(email, code, say) { await boot(); const r = await privy.auth.email.loginWithCode(email, code); say('Signed in. Opening your wallet\u2026'); return embeddedSession(r.user); },
    async loginGoogle() { await boot(); const back = location.origin + location.pathname + (location.search || ''); const r = await privy.auth.oauth.generateURL('google', back); location.assign(typeof r === 'string' ? r : r.url); await sleep(30000); return null; },
    async loginWallet(say) {
      const eth = window.ethereum; if (!eth) throw fail('no_wallet', 'No browser wallet found. Use email or Google instead.');
      await boot(); const accs = await eth.request({ method: 'eth_requestAccounts' }), address = String(accs[0]).toLowerCase();
      const cid = parseInt(await eth.request({ method: 'eth_chainId' }), 16) || 1, wallet = { address: accs[0], chainId: 'eip155:' + cid };
      const { message } = await privy.auth.siwe.init(wallet, location.host, location.origin);
      say('Sign the message in the wallet to prove it is yours\u2026');
      const signature = await eth.request({ method: 'personal_sign', params: [message, accs[0]] });
      const r = await privy.auth.siwe.loginWithSiwe(signature, wallet, message, 'login-or-sign-up');
      return externalSession(r.user, eth, address);
    },
    async restore() {
      await boot();
      let user = null;
      if (q.get('privy_oauth_code')) {
        const r = await privy.auth.oauth.loginWithCode(q.get('privy_oauth_code'), q.get('privy_oauth_state') || '');
        user = r.user; const u = new URL(location.href); ['privy_oauth_code', 'privy_oauth_state', 'privy_oauth_provider'].forEach((k) => u.searchParams.delete(k)); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
      } else { try { user = (await privy.user.get()).user; } catch (e) { user = null; } }
      if (!user) return null;
      if (sdk.getUserEmbeddedEthereumWallet(user)) return embeddedSession(user);
      const accs = user.linked_accounts || user.linkedAccounts || [], ext = accs.find((a) => a.type === 'wallet' && (a.chain_type || a.chainType || 'ethereum') === 'ethereum');
      if (ext && window.ethereum) return externalSession(user, window.ethereum, String(ext.address).toLowerCase());
      return embeddedSession(user);
    },
    async logout() { if (!privy) return; try { const u = await privy.user.get(); await privy.auth.logout({ userId: u && u.user ? u.user.id : undefined }); } catch (e) {} },
  };

  // ---------- ?mockprivy=1: the same modal, the mock wallet, a fake token ----------
  const mockWallet = () => { if (!window.ethereum && CH && CH.installMockWallet) CH.installMockWallet(API); return window.ethereum; };
  const mockSession = async (kind, email) => {
    const eth = mockWallet(); if (!eth) throw fail('no_wallet', 'No wallet to sign with; add ?mockwallet=1.');
    const accs = await eth.request({ method: 'eth_requestAccounts' }), address = String(accs[0]).toLowerCase();
    const s = { address, token: 'mock-privy-' + Math.random().toString(36).slice(2), identity: { id: 'did:privy:mock' + address.slice(2, 10), kind, email: email || '', label: email || short(address), address } };
    try { sessionStorage.setItem('basis-mockprivy', JSON.stringify(s)); } catch (e) {}
    return Object.assign({ provider: eth }, s);
  };
  const mock = {
    async sendCode() { await sleep(500); },
    async loginEmail(email) { await sleep(600); return mockSession('email', email); },
    async loginGoogle(say) { await sleep(700); say('Google says yes.'); return mockSession('google', 'trader@gmail.com'); },
    async loginWallet() { await sleep(400); return mockSession('wallet', ''); },
    async restore() { if (q.get('privy_oauth_code')) return mockSession('google', 'trader@gmail.com'); let s = null; try { s = JSON.parse(sessionStorage.getItem('basis-mockprivy') || 'null'); } catch (e) {} if (!s) return null; const eth = mockWallet(); return eth ? Object.assign({ provider: eth }, s) : null; },
    async logout() { try { sessionStorage.removeItem('basis-mockprivy'); } catch (e) {} },
  };
  const impl = MOCK ? mock : real;

  const restore = () => (enabled() ? impl.restore() : Promise.resolve(null));
  const logout = () => (enabled() ? impl.logout() : Promise.resolve());
  return { enabled, mock: MOCK, login, restore, logout, pendingOAuth, sdkUrl: SDK_URL, appId: APP_ID };
})();
