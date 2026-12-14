// Docs. Two modules: the docs page itself (everything below renders from one data object, DOCS, then gets richer
// when the engine answers), and the shared sidebar module at the end (scroll-spy, table of contents, search) that
// the rules, terms and privacy pages load too. Both bail out when their elements are not on the page.

// ---------- the one data object: every number on the docs page comes from here, or from the engine when it is up ----------
window.BASIS_DOCS = {
  version: '2.0.0',
  chain: { name: 'Arbitrum One', id: 42161, usdc: '0xaf88d065e77c8cc2239327c5edb3a432268e5831', explorer: 'https://arbiscan.io', priceSource: 'Hyperliquid' },
  sizes: [5000, 10000, 25000, 50000],
  plans: [
    { id: 'instant', name: 'Instant', target: null, daily: 0.03, total: 0.06, lifetimeDays: 90, protocolFee: 0.01, prices: { 5000: 149, 10000: 299, 25000: 699, 50000: 1349 }, payout: 'every 5 days, 1% to 5% of size' },
    { id: 'open', name: '1-Step Open', target: 0.10, daily: 0.03, total: 0.06, lifetimeDays: null, protocolFee: 0.03, prices: { 5000: 39, 10000: 79, 25000: 199, 50000: 379 }, payout: 'on demand once funded, from $25 gross' },
    { id: 'pro', name: '1-Step Pro', target: 0.12, daily: 0.03, total: 0.05, lifetimeDays: null, protocolFee: 0.03, prices: { 5000: 29, 10000: 59, 25000: 139, 50000: 259 }, payout: 'on demand once funded, from $25 gross' },
    { id: 'swift', name: '1-Step Swift', target: 0.09, daily: 0.03, total: 0.03, lifetimeDays: null, protocolFee: 0.03, prices: { 5000: 17, 10000: 42, 25000: 99, 50000: 189 }, payout: 'on demand once funded, from $25 gross' },
  ],
  fees: { referralOfPrice: 0.15, referredDiscount: 0.05 },
  payout: { trader: 0.80, referrerOfGross: 0.12, insuranceOfRemainder: 0.15, minGrossUsd: 25, challengeWindowH: 24, dailyCapOfPool: 0.25, instantWindowDays: 5, instantMinPct: 0.01, instantMaxPct: 0.05 },
  trading: { marginPctMax: 0.25, levMin: 1, levMax: 20, levMaxStock: 10, maxPositions: 8, feeBps: 3.5, mmr: 0.9, minNotionalUsd: 10, maxOrdersPerMin: 30, maxNotionalPctOf24hVol: 0.5, staleMs: 2500, fundingEvery: 'hour', tickMs: 500 },
  allocation: { instantCombinedUsd: 50000, instantSingleUsd: 25000, fundedCombinedUsd: 200000 },
  token: { buyTax: 0.03, sellTax: 0.03, maxTax: 0.10, poolShare: 0.70, bounty: 0.005, maxBounty: 0.02, router: 'Uniswap V2 on Arbitrum', pairQuote: 'USDC' },
  abuse: { hedgeWindowS: 600, hedgeRepeat: 3, copyWindowS: 15, copyRepeat: 5, sharedDeviceWindowH: 24, cyclingMinAccounts: 3, cyclingDays: 2, driftFills: 20, driftRatio: 3, scalpHoldS: 15, scalpRatio: 0.5, staleArbMs: 300, staleArbJump: 0.003 },
  admin: { timelockH: 48, insuranceWithdrawDays: 7, rootIntervalH: 1 },
  pool: { initialCapNote: 'the cap starts low and rises with the pool' },
  // the ten prohibited items, the same text the rules page bakes in; /api/rules replaces it when the engine is up
  prohibited: [
    { id: 'stale_arb', title: 'Exploiting stale prices', text: 'Trading against a price the engine has not updated, or any error in the fill engine.' },
    { id: 'wash', title: 'Wash trading', text: 'Trading in a way that only works because the fill is simulated.' },
    { id: 'hedge', title: 'Hedging across accounts', text: 'Opposite positions in the same or a correlated market across any two accounts, here or at another firm, inside the hedge window.' },
    { id: 'copy', title: 'Copy trading', text: 'Mirroring another identity: same market, same side, within seconds and size, repeatedly.' },
    { id: 'shared_device', title: 'Shared accounts, devices or networks', text: 'One device or network behind two identities, or one account used by two people.' },
    { id: 'cycling', title: 'Account cycling', text: 'Buying accounts to take maximum-risk bets with the expectation that one survives.' },
    { id: 'insider', title: 'Inside information', text: 'Trading on information that is not public, including a launcher trading their own token.' },
    { id: 'frontrun', title: 'Front-running launches', text: 'Trading a Montra launch with knowledge of an upcoming deploy.' },
    { id: 'drift', title: 'Strategy drift', text: 'On a 1-Step account, trading the funded account in a way the evaluation never tested.' },
    { id: 'self_referral', title: 'Self-referral', text: 'Referring your own identity.' },
  ],
  review: 'Every payout request re-checks the full history against every rule. Funded accounts are sampled at random; a review flag is visible on the account and does not freeze anything by itself.',
  bans: 'A confirmed breach ends the accounts involved and blocks their payouts; the identity behind them cannot buy accounts or request payouts.',
  appeals: 'Through Discord, with a person on the other side. A reversed ban restores the accounts and their payout rights.',
  detectors: [
    { id: 'hedge', pattern: 'Opposite side in one coin or a correlated pair across any two accounts, opened within {hedgeWindowS}s, notional within 30%, {hedgeRepeat} or more times. Linked accounts raise the score.', effect: 'Payouts frozen on both until reviewed' },
    { id: 'copy', pattern: 'Same coin, side, within {copyWindowS}s and 20% of size across different identities, {copyRepeat} or more times in 7 days.', effect: 'Frozen until reviewed' },
    { id: 'shared_device', pattern: 'One device id or IP hash behind two or more identities within {sharedDeviceWindowH}h.', effect: 'Score 0.5 each time; 1 when a payout is pending' },
    { id: 'cycling', pattern: 'The last {cyclingMinAccounts} evaluations each ended suspended within {cyclingDays} days with the first position at the margin cap.', effect: 'Funded account goes to review' },
    { id: 'drift', pattern: 'Funded profile (hold time, leverage, coin set) differs from the evaluation by more than {driftRatio}x over the first {driftFills} fills. 1-Step only.', effect: 'Score 0.6: review, no freeze on its own' },
    { id: 'scalp', pattern: 'More than half of profit from holds under {scalpHoldS}s.', effect: 'Payouts frozen' },
    { id: 'rate', pattern: 'More than 30 orders a minute, or orders under $10.', effect: 'Order refused (rate_limited, min_notional)' },
    { id: 'stale_arb', pattern: 'Orders landing within {staleArbMs}ms of a jump over 0.3%, repeatedly. A snapshot older than 2.5s refuses the order outright.', effect: 'Flag; the stale order never fills' },
  ],
  roadmap: [
    { phase: 'Private chain build', when: 'done', status: 'built', text: 'Contracts, engine, terminal, admin console and CLI run end to end on a local Hardhat chain. 106 chain tests at 100% line coverage.' },
    { phase: 'ICE-parity v2', when: 'done', status: 'built', text: 'No KYC, Privy sign-in, pool and token on Arbitrum One, trader priority, credit payouts, the v2 detectors and the rules endpoint.' },
    { phase: 'Test plan', when: 'now', status: 'testing', text: 'Every row of the test plan green on the private chain: the lines, liquidation, pass, payout, dispute, deferred shares, credit, harvest.' },
    { phase: 'Fork rehearsal', when: 'next', status: 'next', text: 'The same deploy against a fork of Arbitrum: real USDC contract, real Uniswap V2 router, fake balances. Then Privy, a Safe, hot keys and the API host.' },
    { phase: 'Token launch', when: 'T minus 3 weeks', status: 'next', text: 'Pool, registry, Checkout (paused), token and vault deploy in one script. The USDC pair goes live and harvest() is open to anyone.' },
    { phase: 'Opening soon', when: 'T minus 3 weeks to T', status: 'later', text: 'Site live with the pool page, rules, terms and privacy. Sign in works, plans show an opening date, referral codes mint at first sign-in.' },
    { phase: 'Soft open', when: 'T', status: 'later', text: 'Checkout unpaused for 1-Step at $5,000 and $10,000. Instant off. Low pool cap, daily cap 25% of the pool, 24-hour window. Admin on the console daily.' },
    { phase: 'Scale', when: 'T plus 2 and 6 weeks', status: 'later', text: 'Raise the cap, enable $25,000 and $50,000, then Instant. Audit from treasury revenue, bug bounty in the token meanwhile, KMS signers and a 48-hour timelock.' },
  ],
  campaign: [
    { n: 1, name: 'teaser', len: '11s', job: 'The mark glitches out of black. BASIS settles. "Proof, not promises." The domain.', status: 'built' },
    { n: 2, name: 'rules', len: '30s', job: 'Four cards: 3% daily, 6% total, no time limit, 80/20.', status: 'built' },
    { n: 3, name: 'pool', len: '30s', job: 'The pool as a live counter: fees in, a harvest, payouts out in order, the root posting.', status: 'built' },
    { n: 4, name: 'payout', len: '15s', job: 'One payout as a receipt: request, window, pay(), USDC transfer, done.', status: 'built' },
    { n: 5, name: 'every-coin', len: '20s', job: 'A ticker wall of every Hyperliquid perp, then launches, then stocks.', status: 'built' },
    { n: 6, name: 'token', len: '20s', job: 'A buy, 3% peels off into the vault, anyone presses harvest, USDC lands in the pool.', status: 'built' },
    { n: 7, name: 'harvest-bounty', len: '10s', job: 'Call harvest(). Get paid. Fill the pool.', status: 'built' },
    { n: 8, name: 'opening-soon', len: '15s', job: 'The pool balance ticking up and OPENING SOON decoding in, for the weeks between token and prop.', status: 'built' },
    { n: 9, name: 'launch-sequence', len: '12s', job: 'Three stages lit in order: TOKEN, POOL, OPEN. The third stays dark with a caret.', status: 'built' },
    { n: 10, name: 'statements', len: '7s each', job: 'One line each, teaser language: no KYC, simulated capital, paid by a contract, every hour a root, 80%.', status: 'built' },
    { n: 11, name: 'soon-loop', len: '6s', job: 'A seamless loop for banners and pinned posts: the mark ticks, SOON with a caret.', status: 'built' },
    { n: 12, name: 'walkthrough', len: '60-75s', job: 'The real terminal: sign in, buy, long HYPE, the lines on the chart, target hit, paid onchain.', status: 'next' },
    { n: 13, name: 'launch', len: '30s', job: 'The teaser language plus the date and Open now.', status: 'later' },
  ],
  api: {
    Public: [
      ['GET', '/api/health', '{ ok, feed: { mode, markets, running }, chain: { chainId, indexer }, rulesVersion, now }'],
      ['GET', '/api/chain', '{ chainId, rpc, usdc, checkout, payoutPool, ledgerRegistry, token, taxVault, treasury, challengeWindow, siweDomain }'],
      ['GET', '/api/markets', '[{ coin, mid, mark, funding, oi, volume24h, maxLeverage, tradable }]'],
      ['GET', '/api/markets/:coin/book', '{ bids: [[px, sz]], asks: [[px, sz]], ts }'],
      ['GET', '/api/plans', '{ plans: [{ plan, enabled, target, daily, total, lifetimeDays, prices: [{ sizeUsd, price, allowed, reason }] }] }'],
      ['GET', '/api/pool', '{ balance, available, reserved, insurance, maxPoolBalance, deferred, creditLiability, queue: [{ id, accountId, gross, net, readyAt, position, estimated }], inflows, outflows, roots }'],
      ['GET', '/api/rules', '{ version, constants, allocation, plans, payouts, prohibited: [{ id, title, text }], review, bans }'],
      ['GET', '/api/requests', '[{ id, accountId, gross, net, stage, readyAt, tx }]'],
      ['GET', '/api/roots', '[{ hour, root, accounts, tx, ts }]'],
    ],
    Trader: [
      ['GET', '/api/auth/nonce?address=', '{ nonce }'],
      ['POST', '/api/auth/verify', '{ message, signature, privyToken? } -> { token, address, expiresAt, identityId }'],
      ['POST', '/api/auth/logout', '{}'],
      ['GET', '/api/me', '{ address, identityId, accounts: [AccountSummary], referralCode, credit, wallets, limits, flags }'],
      ['POST', '/api/me/referral', '{ code }'],
      ['GET', '/api/accounts/:id', 'AccountFull: summary + positions, orders, fills (last 50), feesPaid, pendingPayout, payoutBlockedBy'],
      ['GET', '/api/accounts/:id/fills | /orders | /equity?from=', 'arrays'],
      ['POST', '/api/accounts/:id/orders', '{ clientId, coin, side: long|short, type: market|limit|stop, leverage, marginPct?, notional?, px?, triggerPx?, tp?, sl?, reduceOnly? } -> { order, fill?, account }'],
      ['DELETE', '/api/accounts/:id/orders/:orderId', '{}'],
      ['POST', '/api/accounts/:id/positions/:coin/close', '{ fill, account }'],
      ['PATCH', '/api/accounts/:id/positions/:coin', '{ tp, sl }'],
      ['POST', '/api/accounts/:id/payout', '{ to?: wallet|credit } -> { request: { id, gross, net, readyAt, position, estimated } }'],
      ['DELETE', '/api/accounts/:id/payout', 'cancel a request that has not paid'],
      ['GET', '/api/accounts/:id/proof', '{ hour, root, index, leaf, proof: [] }'],
      ['GET', '/api/accounts/:id/history', '{ fills, hash }'],
    ],
    Admin: [
      ['GET', '/admin/overview | /accounts | /accounts/:id | /payouts?stage | /flags?open=1 | /queue | /identities?q | /treasury | /rules | /universe | /feed | /audit', 'header X-Admin-Key; wrappers { accounts, total }, { payouts, now }, { flags }'],
      ['POST', '/admin/accounts/:id/{suspend|reinstate|freeze|unfreeze|close|reset|adjust|flatten|note}', '{ reason } required on anything destructive'],
      ['POST', '/admin/payouts/:id/{hold|release|reject|pay}', '{ reason }'],
      ['POST', '/admin/payouts/{keeper|settle}', 'run the keeper or settle deferred shares now'],
      ['POST', '/admin/flags/:id/resolve', '{ outcome: cleared|upheld, reason }'],
      ['POST', '/admin/identities/:id/{unlink|limits|ban|unban}', '{ reason }'],
      ['POST', '/admin/review/sample', '{ n } opens n review flags at score 0'],
      ['POST', '/admin/treasury/{price|splits|dailyCap|maxPool|fund|insurance|pause|unpause|challengeWindow|treasuryAddress}', 'every call writes audit'],
      ['POST', '/admin/feed/{mode|shock|freeze}', '{ mode } | { coin, pct } | { coin, px|null }  (synthetic feed only)'],
      ['POST', '/admin/roots/post', 'post the hourly root now'],
    ],
  },
  ws: 'client  {op:"sub", ch:"prices"}   {op:"sub", ch:"account", id, token}   {op:"unsub", ...}   {op:"ping"}\nserver  {ch:"prices",  data:{BTC:{mid, mark}, ...}}        at most every 500ms\n        {ch:"account", data:AccountFull}                     on any change, at least every 2s with a position open\n        {ch:"fill",    data:Fill}\n        {ch:"event",   data:{kind:"suspended"|"passed"|"liquidated"|"payout", ...}}',
  errors: ['unauthorized', 'not_owner', 'account_inactive', 'feed_stale', 'market_closed', 'insufficient_depth', 'margin_cap', 'max_positions', 'leverage', 'min_notional', 'size_vs_volume', 'rate_limited', 'frozen', 'open_positions', 'below_min_payout', 'payout_pending', 'payout_window', 'payout_closed', 'no_position', 'daily', 'total', 'bad_tp_sl', 'not_funded', 'negative_balance', 'bad_siwe', 'bad_signature', 'bad_privy_token', 'identity_conflict', 'pool_full', 'insufficient_credit', 'insufficient_liquidity', 'daily_cap', 'paused', 'chain_error', 'reason_required'],
  cli: 'npm run basis -- status | accounts [--status x] | account <id>\nnpm run basis -- suspend|reinstate|freeze|unfreeze|close|reset <id> [reason]\nnpm run basis -- payouts | payout hold|release|reject|pay <id> | queue | keeper | settle\nnpm run basis -- flags | flag resolve <id> cleared|upheld | review <n>\nnpm run basis -- identities | identity <id> | identity ban|unban|unlink|limits <id>\nnpm run basis -- treasury | price <plan> <size> <usdc> | splits <t> <r> <i> | cap <usdc> | maxpool <usdc> | fund <usdc> | window <seconds>\nnpm run basis -- rules [key value] | universe [coin on|off] | feed hl|synthetic | shock <coin> <pct> | freeze <coin> [px]\nnpm run basis -- root | audit | mine <seconds|+24h> | mint <address> <usd> | buy <traderIndex> <plan> <size> [code]',
  faq: [
    ['Do I need KYC?', 'No. Not to buy, not to trade, not to get paid. You sign in through Privy with an email, Google or a wallet. The rules, the detectors and random reviews do the work identity checks do elsewhere.'],
    ['What chain is this on?', 'The pool, the payouts and the token are on Arbitrum One (chain id 42161), in native USDC. Hyperliquid is the price source only; nothing is sent there.'],
    ['What wallet do I need?', 'Any wallet that speaks EIP-1193 (MetaMask, Rabby, Coinbase Wallet) or none: an email sign-in gets an embedded wallet so payouts have somewhere to land. You need a little ETH on Arbitrum for the approve and buy transactions.'],
    ['How is the simulation priced?', 'Market orders walk the real Hyperliquid L2 book from the top, level by level. Equity, the lines, the target and liquidation use the venue mark price, never the last trade. A snapshot older than 2.5 seconds refuses the order.'],
    ['Why is my payout queued?', 'The pool pays in order from what it holds. If the requests ahead of you add up to more than "available", yours waits. The queue is public; your position and an estimate are in GET /api/pool and on the pool page. You are never skipped.'],
    ['Can I hold over the weekend?', 'Yes. No news lock, no overnight or weekend restriction. Funding is charged at the venue rate every hour on open perp notional, and the lines apply at every tick, 24/7.'],
    ['What counts as hedging?', 'Opposite positions in the same coin, or a correlated pair, across any two accounts inside the hedge window (10 minutes), with similar size, three or more times. Across firms counts too. Same direction on several of your own accounts is fine.'],
    ['What happens if the feed is stale?', 'Orders are refused with feed_stale until the next tick lands. Nothing fills against an old price. The lines and liquidation are checked on the last good mark.'],
    ['Is the pool audited?', 'Not yet. That is why maxPoolBalance exists: it bounds what the unaudited contract can hold, and it rises as treasury revenue pays for the audit. The cap is on the pool page.'],
    ['What is the minimum payout?', '$25 of gross profit on a 1-Step account. Instant accounts pay 1% to 5% of size per request, every five days.'],
    ['How long until I am paid?', 'The challenge window is 24 hours. If the pool covers you when the window closes, the keeper pays on its next pass, within a minute. If not, you are in the queue.'],
    ['Does evaluation profit get paid?', 'No. When equity touches the target the evaluation closes and a funded account opens at initial size next to it. The funded account is what pays.'],
    ['Is there a consistency rule or minimum days?', 'No consistency rule, no minimum trading days, no mandatory stop loss. One day can be all of your profit.'],
    ['Can I talk to a person?', 'Yes. The Help button on every page opens a chat that answers most questions from this manual on its own. If it cannot, or you ask for a person, it opens a ticket and one of us replies in the same thread.'],
    ['What leverage can I use?', '1x to 20x on crypto perps, 1x to 10x on stock perps, with margin per position capped at 25% of balance and 8 open positions at once, one per coin.'],
    ['Can I take a payout as credit?', 'Yes. Choose credit when you request. Your 80% stays in the pool in your name and buys your next account at the same price. No referral commission on credit buys.'],
    ['What is the referral deal?', '15% of every purchase your referrals make and 12% of their payouts on Open and Pro, out of the firm\'s 20%. They get 5% off their first purchase. You cannot refer yourself.'],
    ['What does the token do for the pool?', '3% of every DEX buy and sell goes to a vault. Anyone can call harvest(): 70% of the USDC goes to the pool, 0.5% to the caller, the rest to the treasury. The pool never depends on it; it is extra.'],
    ['What can an admin do to my account?', 'Suspend, freeze, hold a payout, adjust with a reason, or ban the identity, every action in a public audit log. An admin cannot move pool money: only pay() can, only to the trader on a request, only after the window.'],
    ['Where do appeals go?', 'A Discord ticket with the account id. A person reads the full fill history. A reversed ban restores the accounts and their payout rights.'],
  ],
  glossary: [
    ['Size', 'The nominal balance an account starts with: $5,000 to $50,000. The lines and the target are measured against it.'],
    ['Equity', 'Balance plus open P&L at the mark price, net of fees and funding so far.'],
    ['Mark price', 'The venue\'s oracle-blended mark. Used for P&L, the lines, the target and liquidation. Never the last trade.'],
    ['Daily line', 'The daily loss limit: 3% under the balance at 00:00 UTC, counting payouts received that day. Equity at or under it suspends the account. The API calls it the daily floor.'],
    ['Hard line', 'The total loss limit: a fixed share of size (6%, 5% or 3% under it by plan), drawn once. It never moves. The API calls it the total floor.'],
    ['Target', 'The equity level that turns an evaluation into a funded account: initial size plus 9%, 10% or 12%.'],
    ['Funded account', 'The account that pays. Opens at initial size when an evaluation passes, or from day one on Instant.'],
    ['Gross', 'Balance above initial size on a funded account at the moment you request, with every position flat.'],
    ['Net', 'Your 80% of gross.'],
    ['Pool', 'The PayoutPool contract on Arbitrum. Holds fees and harvested tax. Only pay() moves money out, only to the trader on a request.'],
    ['Available', 'Pool balance minus insurance, held dispute bonds and credit liability. What the keeper can pay with right now.'],
    ['Reserved', 'The sum of requests in the queue that the pool already covers.'],
    ['Deferred shares', 'The referrer, insurance and treasury shares of a payout that was paid to the trader while the pool was short. Settled later in order.'],
    ['Credit', 'A payout kept in the pool in your name, spendable on your next account.'],
    ['Challenge window', 'The 24 hours between a request and the earliest it can pay. Anyone can dispute in it with a bond.'],
    ['Ledger root', 'The hourly Merkle root over every account leaf, posted to LedgerRegistry.'],
    ['Leaf', 'keccak256 of (accountId, balance, equity, status, rules version hash) for one account.'],
    ['Path', 'The sibling hashes from your leaf up to the root (a Merkle proof). Check one in chapter 08.'],
    ['Keeper', 'The engine key that calls pay() and settleDeferred() in queue order. It cannot do anything else.'],
    ['Operator', 'The engine key that posts roots and queues or cancels requests. It cannot move money.'],
    ['Flag', 'A detector signal on an account with a kind, a score and a detail. Score 1 freezes payouts until an admin resolves it.'],
    ['Frozen', 'Trading on, payouts off, pending review.'],
    ['Harvest', 'TaxVault.harvest(): swap the taxed tokens to USDC and split them 70% pool, 0.5% bounty, rest treasury.'],
    ['Identity', 'The Privy subject behind your wallets and accounts. Allocation caps and detectors apply per identity.'],
    ['Instant', 'The plan with no evaluation, a 90-day life and a five-day payout cycle.'],
    ['1-Step', 'Open, Pro and Swift: one target, no time limit, payouts on demand once funded.'],
  ],
  examplePool: { balance: 184320, available: 131200, reserved: 38120, insurance: 15000, maxPoolBalance: 250000, deferred: 0, creditLiability: 0, totalPaid: 96400, queue: [{ id: 41, accountId: 118, net: 1984, position: 1, estimated: false }, { id: 42, accountId: 77, net: 640, position: 2, estimated: false }, { id: 43, accountId: 203, net: 3120, position: 3, estimated: true }] },
};

// ---------- the manual ----------
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const root = $('#docs[data-docs="v3"]'); if (!root) return;
  const D = window.BASIS_DOCS;
  const API = (() => { let b = window.BASIS_API ? String(window.BASIS_API) : ''; try { const o = new URLSearchParams(location.search).get('api'); if (o && !document.documentElement.dataset.prod && /^https?:\/\/[^/]+$/.test(o)) b = o; } catch (e) {} return b.replace(/\/$/, ''); })();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const usd = (n, d = 0) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (f, d = 0) => (f * 100).toLocaleString('en-US', { maximumFractionDigits: d }) + '%';
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const api = (path, ms = 4000) => { if (!API) return Promise.resolve(null); const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); return fetch(API + path, { headers: { accept: 'application/json' }, signal: c.signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null).finally(() => clearTimeout(t)); };
  const money = (v) => (v == null ? null : Number(v));
  const planById = (id) => D.plans.find((p) => p.id === id);
  let livePool = null, liveChain = null;

  // payout split: trader first, then (of the fee) the referrer, then insurance from the remainder, treasury gets the rest
  function split(gross, referred) {
    const P = D.payout, trader = gross * P.trader, fee = gross - trader;
    const referrer = referred ? Math.min(gross * P.referrerOfGross, fee) : 0, rem = fee - referrer;
    const insurance = rem * P.insuranceOfRemainder, treasury = rem - insurance;
    return { gross, trader, fee, referrer, insurance, treasury };
  }
  function feeSplit(price, plan, referred) {
    const treasury = price * plan.protocolFee, referrer = referred ? price * D.fees.referralOfPrice : 0;
    return { price, treasury, referrer, pool: price - treasury - referrer };
  }

  // ----- status strip -----
  function status(h) {
    const dot = $('#stDot'); if (!dot) return;
    if (!h) { dot.className = 'dot off'; $('#stEngine').textContent = API ? 'not reachable, showing the baked copy' : 'static copy'; $('#stFeed').textContent = D.chain.priceSource + ' (static)'; $('#stRules').textContent = 'v' + D.version; return; }
    dot.className = 'dot ' + (h.ok ? 'ok' : 'off');
    $('#stEngine').textContent = h.ok ? 'up' + (h.uptimeS != null ? ', ' + Math.round(h.uptimeS / 60) + 'm' : '') : 'degraded';
    const f = h.feed || {}; $('#stFeed').textContent = (f.mode || 'unknown') + (f.markets != null ? ', ' + f.markets + ' markets' : '') + (f.running === false ? ', stopped' : '');
    const c = h.chain || {}; $('#stChain').textContent = c.chainId ? (c.chainId === D.chain.id ? D.chain.name + ' · ' + c.chainId : 'local chain · ' + c.chainId) : 'chain off';
    $('#stRules').textContent = 'v' + (h.rulesVersion || D.version);
  }

  // ----- 00: the spec panel -----
  function renderSpec() {
    const el = $('#dxSpec'); if (!el) return;
    const rows = [
      ['capital', 'simulated, ' + usd(D.sizes[0] / 1000) + 'K to ' + usd(D.sizes[D.sizes.length - 1] / 1000) + 'K'],
      ['prices', D.chain.priceSource + ' order book, live'],
      ['your share', pct(D.payout.trader) + ' of profit above size'],
      ['paid in', 'USDC on ' + D.chain.name],
      ['paid by', 'PayoutPool.pay(), after a ' + D.payout.challengeWindowH + 'h public window'],
      ['identity', 'none required; email, Google or wallet'],
      ['loss limits', pct(D.plans[0].daily) + ' a day, ' + pct(D.plans[3].total) + ' to ' + pct(D.plans[0].total) + ' in total by plan'],
      ['clock', 'none on 1-Step; ' + D.plans[0].lifetimeDays + ' days on Instant'],
      ['the fine print', 'no consistency rule, no minimum days, no stop-loss rule, no weekend lock'],
    ];
    el.innerHTML = rows.map((r) => '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>').join('');
  }

  // ----- 01: the loop -----
  const STEPS = [
    ['Sign in', 'Email, Google or a wallet, through Privy. You get an identity and, if you need one, an embedded wallet on Arbitrum. One signature binds the wallet to your session. No form, no document.'],
    ['Buy an account in USDC', 'Pick a plan and a size on the buy sheet. Approve USDC, then Checkout.buy(plan, size, referralCode). The account opens when the indexer sees AccountPurchased, in the same block.', 'fee'],
    ['The price splits onchain', 'Checkout sends {protocol} to the treasury, the referral commission ({ref} of the price, if any) to the referrer, and the rest into the pool. The split is an event anyone can read.', 'fee'],
    ['Trade', 'Every Hyperliquid perp and stock perp on one screen. Fills walk the live book; equity updates every tick; the two lines and the target are drawn on the chart.'],
    ['Hit the target', 'Equity at or above size plus the target, on any tick, positions open or closed. The evaluation closes and a funded account opens at the same size. Instant skips this stop.'],
    ['Trade funded', 'Same lines, same markets, same leverage. Profit above size is yours to request from {min}. No minimum days, no cooldown.'],
    ['Ask for a payout', 'Flatten every position, press Payout, choose wallet or credit. The engine re-runs every rule over your whole history and queues the request with your ledger root.', 'pay'],
    ['Wait a day', 'The request is public for {win} hours. Anyone can dispute it against the root with a bond. A clean window makes it ready; the keeper pays in order.', 'pay'],
    ['Get paid', 'PayoutPool.pay sends {trader} of gross to your wallet in USDC. The other {fee} goes to the referrer, insurance and the treasury, or waits if the pool is short. Your balance resets to size.', 'pay'],
  ];
  let stepOpen = 2, diagMode = 'fee';
  function renderSteps() {
    const ol = $('#dxSteps'); if (!ol) return;
    const vars = { protocol: pct(planById('open').protocolFee), ref: pct(D.fees.referralOfPrice), min: usd(D.payout.minGrossUsd), trader: pct(D.payout.trader), fee: pct(1 - D.payout.trader), win: D.payout.challengeWindowH };
    ol.innerHTML = STEPS.map((s, i) => '<li class="' + (i === stepOpen ? 'open' : '') + '"><button type="button" aria-expanded="' + (i === stepOpen) + '" data-i="' + i + '"><span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="t">' + esc(s[0]) + '</span><span class="chev"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M6 9l6 6 6-6"/></svg></span></button><div class="d"><p>' + esc(fill(s[1], vars)) + '</p></div></li>').join('');
    ol.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.i; stepOpen = stepOpen === i ? -1 : i; if (STEPS[i] && STEPS[i][2]) diagMode = STEPS[i][2]; renderSteps(); renderDiagram(); }));
  }
  function renderDiagram() {
    const box = $('#dxDiagSvg'); if (!box) return;
    const referred = $('#dxRef').checked, plan = planById('open'), size = 10000;
    let title, note, source, outs;
    if (diagMode === 'fee') {
      const f = feeSplit(plan.prices[size], plan, referred);
      title = 'A ' + usd(size) + ' ' + plan.name + ' account: ' + usd(f.price);
      source = { label: 'Checkout.buy', value: usd(f.price) };
      outs = [{ label: 'PayoutPool', v: f.pool, cls: 'up' }, { label: 'Treasury', v: f.treasury, cls: 'ink' }];
      if (referred) outs.splice(1, 0, { label: 'Referrer', v: f.referrer, cls: 'ink2' });
      note = 'Checkout keeps nothing. ' + pct(plan.protocolFee) + ' to the treasury (' + pct(planById('instant').protocolFee) + ' on Instant), ' + (referred ? pct(D.fees.referralOfPrice) + ' of the price to the referrer, ' : '') + 'and the rest, ' + usd(f.pool) + ', into the pool. FeeSplit(accountId, toPool, toTreasury, toReferrer) is the receipt.';
    } else {
      const g = 1000, s = split(g, referred);
      title = 'A ' + usd(g) + ' payout';
      source = { label: 'PayoutPool.pay', value: usd(g) };
      outs = [{ label: 'You, ' + pct(D.payout.trader), v: s.trader, cls: 'up' }];
      if (referred) outs.push({ label: 'Referrer', v: s.referrer, cls: 'ink2' });
      outs.push({ label: 'Insurance', v: s.insurance, cls: 'ink2' }, { label: 'Treasury', v: s.treasury, cls: 'ink' });
      note = 'Your ' + pct(D.payout.trader) + ' is paid first. Of the other ' + pct(1 - D.payout.trader) + ': ' + (referred ? 'up to ' + pct(D.payout.referrerOfGross) + ' of gross to the referrer, then ' : '') + pct(D.payout.insuranceOfRemainder) + ' of what is left to insurance and the rest to the treasury. When the pool is short, those shares wait (SharesDeferred) and you are still paid.';
    }
    $('#dxDiagTitle').textContent = title; $('#dxDiagNote').textContent = note;
    const W = 640, H = 60 + outs.length * 58, total = outs.reduce((a, o) => a + o.v, 0), x0 = 170, x1 = 430, ymid = H / 2;
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="dxmoney" role="img" aria-label="' + esc(title) + '">';
    svg += '<rect x="12" y="' + (ymid - 26) + '" width="' + (x0 - 12) + '" height="52" rx="3" class="box"/><text x="' + ((x0 + 12) / 2) + '" y="' + (ymid - 5) + '" class="lab" text-anchor="middle">' + esc(source.label) + '</text><text x="' + ((x0 + 12) / 2) + '" y="' + (ymid + 15) + '" class="val" text-anchor="middle">' + esc(source.value) + '</text>';
    let yacc = 30;
    outs.forEach((o) => {
      const share = o.v / total, y = yacc + 22, w = Math.max(2, Math.round(2 + share * 22)); yacc += 58;
      const mid = (x0 + x1) / 2;
      svg += '<path class="fl ' + o.cls + '" d="M' + x0 + ' ' + ymid + ' C ' + mid + ' ' + ymid + ', ' + mid + ' ' + y + ', ' + x1 + ' ' + y + '" style="stroke-width:' + w + '"/>';
      svg += '<rect x="' + x1 + '" y="' + (y - 20) + '" width="' + (W - x1 - 12) + '" height="40" rx="3" class="box ' + o.cls + '"/><text x="' + (x1 + 12) + '" y="' + (y - 3) + '" class="lab">' + esc(o.label) + '</text><text x="' + (x1 + 12) + '" y="' + (y + 13) + '" class="val">' + esc(usd(o.v, 2)) + ' · ' + esc(pct(share, 1)) + '</text>';
    });
    svg += '</svg>';
    box.innerHTML = svg;
  }

  // ----- 02: accounts -----
  function renderPlanTable(src) {
    const tb = $('#dxPlanTable tbody'); if (!tb) return;
    const short = (p) => (p.target ? 'on demand, from ' + usd(D.payout.minGrossUsd) : 'every ' + D.payout.instantWindowDays + ' days, ' + pct(D.payout.instantMinPct) + ' to ' + pct(D.payout.instantMaxPct) + ' of size');
    tb.innerHTML = D.plans.map((p) => '<tr><td>' + esc(p.name) + '</td><td>' + (p.target ? pct(p.target) : 'none') + '</td><td>' + pct(p.daily) + '</td><td>' + pct(p.total) + '</td><td>' + (p.lifetimeDays ? p.lifetimeDays + ' days' : 'none') + '</td><td class="pay">' + esc(short(p)) + '</td>' + D.sizes.map((s) => '<td class="num">' + (p.prices[s] != null ? usd(p.prices[s]) : 'n/a') + '</td>').join('') + '</tr>').join('');
    const el = $('#plansSource'); if (el) { el.textContent = src === 'live' ? 'live from the engine' : 'static copy'; el.className = 'rsrc ' + (src || 'static'); }
  }
  let pick = { plan: 'open', size: 10000 };
  function renderPicker() {
    const pp = $('#dxPickPlan'), ps = $('#dxPickSize'), out = $('#dxPickOut'); if (!pp) return;
    pp.innerHTML = D.plans.map((p) => '<button type="button" aria-pressed="' + (p.id === pick.plan) + '" data-plan="' + p.id + '">' + esc(p.name) + '</button>').join('');
    ps.innerHTML = D.sizes.map((s) => '<button type="button" aria-pressed="' + (s === pick.size) + '" data-size="' + s + '">' + usd(s / 1000) + 'K</button>').join('');
    pp.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { pick.plan = b.dataset.plan; renderPicker(); renderLines(); readout(); }));
    ps.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { pick.size = +b.dataset.size; renderPicker(); renderLines(); readout(); }));
    const p = planById(pick.plan), S = pick.size, price = p.prices[S];
    const daily = S * (1 - p.daily), total = S * (1 - p.total), target = p.target ? S * (1 + p.target) : null;
    const rows = [
      ['Price', usd(price) + ' USDC, once' + (price != null ? ' (' + pct(price / S, 2) + ' of size)' : '')],
      ['Daily line, day one', usd(daily) + ' (redrawn at 00:00 UTC from that day\'s balance)'],
      ['Hard line', usd(total) + ' (drawn once, never moves)'],
      ['Room above the hard line', usd(S - total) + ', that is ' + pct(p.total) + ' of size'],
      ['Clock', p.lifetimeDays ? p.lifetimeDays + ' days' : 'none'],
      ['Pays', p.payout],
    ];
    const pass = target ? '<div class="dxpass"><b>To pass:</b> equity of ' + usd(target) + ', which is <b>' + usd(target - S) + '</b> (' + pct(p.target) + ') above size, on any tick, positions open or closed. Then a funded ' + usd(S) + ' account opens next to it.</div>' : '<div class="dxpass"><b>Nothing to pass.</b> Instant is funded from the first trade. Each payout is between ' + usd(S * D.payout.instantMinPct) + ' and ' + usd(S * D.payout.instantMaxPct) + ' (' + pct(D.payout.instantMinPct) + ' to ' + pct(D.payout.instantMaxPct) + ' of size), one every ' + D.payout.instantWindowDays + ' days, for ' + p.lifetimeDays + ' days.</div>';
    out.innerHTML = '<dl class="rdl">' + rows.map((r) => '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>').join('') + '</dl>' + pass;
  }
  function renderCalc() {
    const g = Math.max(0, Number($('#dxGross').value) || 0), referred = $('#dxCalcRef').checked, s = split(g, referred), out = $('#dxCalcOut');
    const bar = (lab, v, cls) => '<div class="r"><span>' + esc(lab) + '</span><i><b class="' + cls + '" style="width:' + (g ? (v / g * 100).toFixed(2) : 0) + '%"></b></i><span class="num">' + usd(v, 2) + '</span></div>';
    out.innerHTML = bar('You (' + pct(D.payout.trader) + ')', s.trader, 'up') + (referred ? bar('Referrer (up to ' + pct(D.payout.referrerOfGross) + ')', s.referrer, 'ink2') : '') + bar('Insurance', s.insurance, 'ink2') + bar('Treasury', s.treasury, 'ink') + '<p>' + (g < D.payout.minGrossUsd ? 'Under the ' + usd(D.payout.minGrossUsd) + ' minimum for a 1-Step payout. ' : '') + usd(s.trader, 2) + ' USDC to your wallet after the ' + D.payout.challengeWindowH + '-hour window; the balance goes back to size.</p>';
  }
  function renderCaps() {
    const A = D.allocation, el = $('#dxCaps'); if (!el) return;
    el.innerHTML = 'Per identity: Instant <b>' + usd(A.instantCombinedUsd) + '</b> combined and no single Instant account above <b>' + usd(A.instantSingleUsd) + '</b>; funded 1-Step <b>' + usd(A.fundedCombinedUsd) + '</b> combined. Evaluations are not capped. Buy over a cap and the account opens frozen with an <code>allocation</code> flag; the buy sheet tells you before you pay (<code>allowed</code> and <code>reason</code> per cell in <code>/api/plans</code>).';
  }

  // ----- 03: the risk lines chart -----
  // a seeded intraday equity path (96 ticks) that is bent to end at the slider value
  const PATH = (() => { let a = 7; const r = () => { a = (a * 48271) % 2147483647; return a / 2147483647; }; const pts = [0]; for (let i = 1; i < 96; i++) pts.push(pts[i - 1] + (r() - .5) * .9); const last = pts[95]; return pts.map((v, i) => v - last * i / 95); })();
  function renderLines() {
    const box = $('#dxLinesSvg'); if (!box) return;
    const p = planById(pick.plan), S = pick.size;
    const eqSlider = Number($('#dxEq').value) / 1000, paid = Number($('#dxPaid').value) / 1000 * S * .05;
    const lo = S * (1 - p.total) - S * .02, hi = S * (1 + (p.target || .08)) + S * .02;
    const eq = lo + (hi - lo) * eqSlider;
    const open = S, daily = (open + paid) * (1 - p.daily), hard = S * (1 - p.total), target = p.target ? S * (1 + p.target) : null;
    $('#dxEqV').textContent = usd(eq, 0); $('#dxPaidV').textContent = usd(paid, 0);
    $('#dxLinesTitle').textContent = 'A ' + usd(S) + ' ' + p.name + ' account, one day';
    const state = eq <= hard ? ['suspended: hard line', 'down'] : eq <= daily ? ['suspended: daily line', 'down'] : target && eq >= target ? ['passed: funded account opens', 'up'] : ['trading', 'ink'];
    const st = $('#dxLinesState'); st.textContent = state[0]; st.className = 'dxlines-state ' + state[1];
    const W = 640, H = 240, L = 54, R = 16, T = 14, B = 26, y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const amp = Math.min(S * .06, Math.abs(eq - open) + S * .012);
    const pts = PATH.map((v, i) => [L + (W - L - R) * i / 95, y(open + (eq - open) * i / 95 + v * amp * .35)]);
    const d = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
    const line = (v, cls, lab) => '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="ln ' + cls + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + esc(lab) + '</text>';
    const hrs = [0, 6, 12, 18, 24].map((h) => '<text x="' + (L + (W - L - R) * h / 24).toFixed(1) + '" y="' + (H - 8) + '" class="lab" text-anchor="middle">' + String(h).padStart(2, '0') + ':00</text>').join('');
    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="dxlsvg" role="img" aria-label="Equity against the daily line and the hard line">' + hrs +
      (target ? line(target, 'tg', 'target ' + usd(target / 1000, 1) + 'K') : '') + line(open, 'op', 'open ' + usd(open / 1000, 0) + 'K') + line(daily, 'dl', 'daily ' + usd(daily / 1000, 2) + 'K') + line(hard, 'hd', 'hard ' + usd(hard / 1000, 2) + 'K') +
      '<path d="' + d + '" class="eq ' + state[1] + '"/><circle cx="' + pts[95][0].toFixed(1) + '" cy="' + pts[95][1].toFixed(1) + '" r="4" class="dot ' + state[1] + '"/></svg>';
    const out = $('#dxLinesOut');
    const rows = [['room to the daily line', eq - daily], ['room to the hard line', eq - hard]]; if (target) rows.push(['to the target', target - eq]);
    out.innerHTML = rows.map((r) => '<span><small>' + esc(r[0]) + '</small><b class="' + (r[1] < 0 ? 'down' : '') + '">' + (r[1] < 0 ? '−' : '') + usd(Math.abs(r[1])) + '</b></span>').join('') + '<span><small>the daily line today</small><b>' + usd(daily) + (paid ? ' <i>(' + usd(open) + ' + ' + usd(paid) + ' paid) × ' + (1 - p.daily).toFixed(2) + '</i>' : ' <i>' + usd(open) + ' × ' + (1 - p.daily).toFixed(2) + '</i>') + '</b></span>';
  }
  function renderWorked() {
    const w = $('#dxWorked'); if (!w) return;
    const S = 10000, b1 = 10400, pay = 300;
    w.innerHTML = '<pre><code>daily line = 0.97 x balance at 00:00 UTC (+ anything paid out today)\n' +
      'day 1   balance ' + usd(S) + '            line ' + usd(S * 0.97) + '\n' +
      'day 2   balance ' + usd(b1) + ' (up ' + usd(b1 - S) + ')   line ' + usd(b1 * 0.97) + '    the line follows the balance\n' +
      'day 3   balance ' + usd(S) + ' after a ' + usd(pay) + ' payout and reset\n' +
      '        line = 0.97 x (' + usd(S) + ' + ' + usd(pay) + ' paid today) = ' + usd((S + pay) * 0.97) + '    a payout cannot lower the line\n' +
      'hard line (Open) = 0.94 x ' + usd(S) + ' = ' + usd(S * 0.94) + '    every day, whatever the balance</code></pre>';
  }

  // ----- 04 + 05: execution and fair play, from the rules source -----
  function renderRules(R, src) {
    const T = D.trading, C = (R && R.constants) || {};
    const get = (k, d) => (C[k] != null ? C[k] : d);
    const dl = (rows) => rows.map((r) => '<div><dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd></div>').join('');
    const m = $('#dxMargin'); if (m) m.innerHTML = dl([
      ['Margin per position', pct(get('MARGIN_PCT_MAX', T.marginPctMax)) + ' of balance at entry, isolated. The rest of the balance is not at risk for that position.'],
      ['Leverage', get('LEV_MIN', T.levMin) + 'x to ' + get('LEV_MAX', T.levMax) + 'x on crypto perps, ' + get('LEV_MAX_STOCK', T.levMaxStock) + 'x on stock and index perps. Notional = margin x leverage.'],
      ['Open positions', get('MAX_POSITIONS', T.maxPositions) + ' at once, one per coin. A same-coin order adds to or reduces the position.'],
      ['Smallest order', usd(get('MIN_NOTIONAL_USD', T.minNotionalUsd)) + ' of notional.'],
      ['Rate limit', get('MAX_ORDERS_PER_MIN', T.maxOrdersPerMin) + ' orders a minute per account.'],
      ['Size against the tape', 'an order above ' + pct(get('MAX_NOTIONAL_PCT_OF_24H_VOL', T.maxNotionalPctOf24hVol)) + ' of the venue\'s 24h volume is refused (size_vs_volume).'],
    ]);
    const feeBps = get('FEE_BPS', T.feeBps), f = $('#dxFees'); if (f) f.innerHTML = 'A taker fee of <b>' + (feeBps / 100).toLocaleString('en-US', { maximumFractionDigits: 4 }) + '%</b> of notional on every fill, plus whatever slippage the book gives you. Funding is charged and paid on open perp notional at the venue\'s own rate, every hour on the hour. Stock perps follow their session rules. Fees round against you, P&amp;L rounds toward zero, and every amount is an integer in micro-USD.';
    const mmr = get('MMR', T.mmr), l = $('#dxLiq'); if (l) l.innerHTML = 'A position closes at simulated market when its unrealised loss reaches <b>' + pct(mmr) + ' of its margin</b>. At 10x that is a ' + pct(mmr / 10, 0) + ' move against you; at 20x, ' + pct(mmr / 20, 1) + '. A liquidation is a loss like any other and counts against both lines. Checked every tick, on the mark price.';
    const pro = (R && Array.isArray(R.prohibited) && R.prohibited.length) ? R.prohibited : D.prohibited, pl = $('#dxProhibited');
    if (pl) pl.innerHTML = pro.map((x) => '<li id="rule-' + esc(x.id || '') + '"><b>' + esc(x.title || x.id) + '</b> ' + esc(x.text || x.detail || '') + (x.id ? '<code>' + esc(x.id) + '</code>' : '') + '</li>').join('');
    const rv = R && R.review, bn = R && R.bans;
    $('#dxReview').innerHTML = esc(typeof rv === 'string' ? rv : (rv && rv.text) || D.review);
    $('#dxBans').innerHTML = esc(typeof bn === 'string' ? bn : (bn && bn.text) || D.bans) + ' <b>Appeals.</b> ' + esc((bn && bn.appeals) || D.appeals);
    const el = $('#rulesSource'); if (el) { el.textContent = src === 'live' ? 'live from the engine' : 'static copy'; el.className = 'rsrc ' + (src || 'static'); }
  }
  function renderDetectors() {
    const tb = $('#dxDetectors tbody'); if (!tb) return;
    tb.innerHTML = D.detectors.map((d) => '<tr><td><code>' + esc(d.id) + '</code></td><td>' + esc(fill(d.pattern, D.abuse)) + '</td><td>' + esc(d.effect) + '</td></tr>').join('');
    const u = $('#dxUnaudited'); if (u) u.textContent = 'Until an audit is paid for from treasury revenue, the pool holds no more than maxPoolBalance, purchases are limited to the sizes the cap allows, and payouts are capped per day at ' + pct(D.payout.dailyCapOfPool) + ' of the pool. A bug bounty runs meanwhile.';
  }

  // ----- 06: the receipt -----
  function renderReceipt() {
    const ol = $('#dxReceipt'); if (!ol) return;
    const P = D.payout, rows = [
      ['request', 'The engine re-checks every rule over your full history, computes gross as balance above size, and calls request(...) with your ledger root and a hash of every fill.', 'requested'],
      ['window', P.challengeWindowH + ' hours. Anyone can dispute the request against the posted root by putting up a bond. A dispute freezes it for review. A bond behind a failed dispute goes to insurance.', 'requested'],
      ['ready', 'The window closes clean. The request joins the line at its ready time.', 'ready'],
      ['pay', 'The keeper reaches it with enough in the pool and calls pay(). ' + pct(P.trader) + ' of gross goes to your wallet; the rest splits, or waits if the pool is short.', 'paid'],
      ['reset', 'The indexer sees Paid and resets the account to size. Trade on.', 'paid'],
    ];
    ol.innerHTML = rows.map((r) => '<li><b>' + esc(r[0]) + '</b><p>' + esc(r[1]) + '</p><code>' + esc(r[2]) + '</code></li>').join('');
  }

  // ----- 07: the pool widget -----
  function renderPool(p, live) {
    const grid = $('#dxPoolGrid'), q = $('#dxPoolQueue'); if (!grid) return;
    const src = $('#dxPoolSrc'); src.textContent = live ? 'live' : 'example'; src.className = 'rsrc ' + (live ? 'live' : 'example');
    $('#dxPoolWhen').textContent = live ? 'from /api/pool, ' + new Date().toLocaleTimeString('en-GB') : 'example numbers; the engine is not reachable from this page';
    const bal = money(p.balance), av = money(p.available), cap = money(p.maxPoolBalance), queue = Array.isArray(p.queue) ? p.queue : [];
    const stat = (k, v, sub, cls) => '<div class="stat"><span class="label">' + esc(k) + '</span><div class="row"><span class="value ' + (cls || '') + '">' + v + '</span></div>' + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</div>';
    grid.innerHTML = stat('In the pool', usd(bal) + '<small>USDC</small>', 'fees + harvested tax') + stat('Can pay now', usd(av) + '<small>USDC</small>', 'minus insurance, bonds, credit', 'up') + stat('Ceiling', cap ? usd(cap) + '<small>USDC</small>' : 'none', cap ? pct(bal / cap) + ' used, unaudited contract' : 'maxPoolBalance = 0') + stat('In line', String(queue.length), queue.length ? usd(queue.reduce((a, r) => a + (money(r.net) || 0), 0)) + ' waiting' : 'nobody waiting');
    const extra = [['reserved', p.reserved], ['insurance', p.insurance], ['deferred shares', p.deferred != null ? p.deferred : p.deferredTotal], ['credit liability', p.creditLiability], ['paid all time', p.totalPaid]].filter((r) => r[1] != null);
    q.innerHTML = '<div class="dxpool-extra">' + extra.map((r) => '<span>' + esc(r[0]) + ' <b>' + usd(money(r[1])) + '</b></span>').join('') + '</div>' + (queue.length ? '<table><thead><tr><th>#</th><th>Request</th><th>Account</th><th>Net</th><th>Covered</th></tr></thead><tbody>' + queue.slice(0, 8).map((r) => '<tr><td>' + esc(r.position) + '</td><td class="num">' + esc(r.id) + '</td><td class="num">' + esc(r.accountId) + '</td><td class="num">' + usd(money(r.net) || 0, 2) + '</td><td>' + (r.estimated ? 'waiting for liquidity' : 'yes, pays after its window') + '</td></tr>').join('') + '</tbody></table>' : '');
    const a = $('#dxAvailable'); if (a) a.innerHTML = '<code>available = balance - insurance - bondsHeld - creditLiability</code>. That is what the keeper can pay with this tick. The pool page shows it next to the balance' + (bal != null ? ': with ' + usd(bal) + ' in the pool and ' + usd(av) + ' available, a request of ' + usd(1000) + ' net is covered at once, and a request of ' + usd(Math.round(av + 5000)) + ' waits for the next sale or harvest' : '') + '. Reserved is the part of available that requests in line already claim. Insurance is never spent on payouts.';
    if (live) livePool = p; readout();
  }

  // ----- 08: keccak-256 (same port as js/app/chain.js), the sorted-pair tree, the checker -----
  const hexToBytes = (h) => { h = h.replace(/^0x/, ''); if (h.length % 2) h = '0' + h; const out = new Uint8Array(h.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16); return out; };
  const bytesToHex = (b) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const RC = ['1', '8082', '800000000000808a', '8000000080008000', '808b', '80000001', '8000000080008081', '8000000000008009', '8a', '88', '80008009', '8000000a', '8000808b', '800000000000008b', '8000000000008089', '8000000000008003', '8000000000008002', '8000000000000080', '800a', '800000008000000a', '8000000080008081', '8000000000008080', '80000001', '8000000080008008'].map((h) => BigInt('0x' + h));
  const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
  const M64 = (1n << 64n) - 1n, rotl = (x, n) => (n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64 : x);
  function keccakF(S) {
    for (let r = 0; r < 24; r++) {
      const C = [], Dd = [], B = [];
      for (let x = 0; x < 5; x++) C[x] = S[x] ^ S[x + 5] ^ S[x + 10] ^ S[x + 15] ^ S[x + 20];
      for (let x = 0; x < 5; x++) Dd[x] = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
      for (let i = 0; i < 25; i++) S[i] ^= Dd[i % 5];
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(S[x + 5 * y], ROT[x][y]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) S[x + 5 * y] = B[x + 5 * y] ^ (~B[((x + 1) % 5) + 5 * y] & M64 & B[((x + 2) % 5) + 5 * y]);
      S[0] ^= RC[r];
    }
  }
  function keccak256(input) {
    const msg = typeof input === 'string' ? (input.startsWith('0x') ? hexToBytes(input) : new TextEncoder().encode(input)) : input, rate = 136, S = new Array(25).fill(0n);
    const padded = new Uint8Array(Math.ceil((msg.length + 1) / rate) * rate); padded.set(msg); padded[msg.length] ^= 0x01; padded[padded.length - 1] ^= 0x80;
    for (let off = 0; off < padded.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) { let w = 0n; for (let b = 7; b >= 0; b--) w = (w << 8n) | BigInt(padded[off + i * 8 + b]); S[i] ^= w; }
      keccakF(S);
    }
    const out = new Uint8Array(32); for (let i = 0; i < 4; i++) { let w = S[i]; for (let b = 0; b < 8; b++) { out[i * 8 + b] = Number(w & 0xffn); w >>= 8n; } }
    return bytesToHex(out);
  }
  const isHash = (h) => /^0x[0-9a-fA-F]{64}$/.test(h);
  const hashPair = (a, b) => { const [x, y] = a.toLowerCase() <= b.toLowerCase() ? [a, b] : [b, a]; return keccak256('0x' + x.slice(2) + y.slice(2)); };
  function buildTree(leaves) { const layers = [leaves.slice()]; while (layers[layers.length - 1].length > 1) { const prev = layers[layers.length - 1], next = []; for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i]); layers.push(next); } return { root: layers[layers.length - 1][0], layers }; }
  function proofFor(layers, index) { const proof = []; let i = index; for (let d = 0; d < layers.length - 1; d++) { const sib = i ^ 1; if (sib < layers[d].length) proof.push(layers[d][sib]); i = Math.floor(i / 2); } return proof; }
  const word = (n) => { let v = BigInt(n); if (v < 0n) v = (1n << 256n) + v; return v.toString(16).padStart(64, '0'); };
  const leafHash = (accountId, balanceMicro, equityMicro, statusCode, rulesVersion) => keccak256('0x' + word(accountId) + word(balanceMicro) + word(equityMicro) + word(statusCode) + keccak256(rulesVersion).slice(2));
  function parseProof(s) { s = s.trim(); if (!s) return []; if (s[0] === '[') { try { return JSON.parse(s).map(String); } catch (e) { return null; } } return s.split(/[\s,]+/).filter(Boolean); }
  function verifyUI() {
    const out = $('#dxVerifyOut'), leaf = $('#dxLeaf').value.trim(), rootH = $('#dxRoot').value.trim(), proof = parseProof($('#dxProof').value);
    out.className = 'dxverify-out';
    if (!isHash(leaf)) { out.textContent = 'The leaf must be a 32-byte hex hash (0x + 64 hex characters).'; return; }
    if (!proof || proof.some((p) => !isHash(p))) { out.textContent = 'Every path entry must be a 32-byte hex hash, one per line or a JSON array.'; return; }
    if (!isHash(rootH)) { out.textContent = 'The root must be a 32-byte hex hash.'; return; }
    let h = leaf; const steps = []; for (const p of proof) { const n = hashPair(h, p); steps.push(h.toLowerCase() <= p.toLowerCase() ? 'keccak(' + h.slice(0, 10) + '.. ++ ' + p.slice(0, 10) + '..) = ' + n.slice(0, 14) + '..' : 'keccak(' + p.slice(0, 10) + '.. ++ ' + h.slice(0, 10) + '..) = ' + n.slice(0, 14) + '..'); h = n; }
    const ok = h.toLowerCase() === rootH.toLowerCase();
    out.className = 'dxverify-out ' + (ok ? 'ok' : 'bad');
    out.innerHTML = '<b>' + (ok ? 'Root matches.' : 'Root does not match.') + '</b> Recomputed ' + esc(h) + (steps.length ? '<br>' + steps.map(esc).join('<br>') : '<br>(an empty path means the tree had one leaf: the leaf is the root)');
  }
  function exampleUI() {
    const leaves = [1, 2, 3, 4, 5].map((id) => leafHash(id, 10000000000 + id * 1000000, 10000000000 + id * 1500000, 2, D.version));
    const t = buildTree(leaves), i = 2;
    $('#dxLeaf').value = leaves[i]; $('#dxProof').value = proofFor(t.layers, i).join('\n'); $('#dxRoot').value = t.root;
    $('#dxVerifyOut').className = 'dxverify-out'; $('#dxVerifyOut').textContent = 'Five example leaves built in your browser (accounts 1 to 5, rules v' + D.version + '), leaf 3 selected. Press Check.';
  }
  const micro = (s) => { s = String(s).trim(); const neg = s.startsWith('-'); if (neg) s = s.slice(1); const [i, f = ''] = s.split('.'); if (!/^\d*$/.test(i) || !/^\d*$/.test(f)) throw new Error('not a decimal'); const v = BigInt(i || '0') * 1000000n + BigInt((f + '000000').slice(0, 6)); return neg ? -v : v; };
  function leafUI() { const form = $('#dxLeafForm'); form.hidden = !form.hidden; if (!form.hidden) $('#dxLfId').focus(); }
  function leafCompute() {
    const id = $('#dxLfId').value, bal = $('#dxLfBal').value, eq = $('#dxLfEq').value, st = $('#dxLfSt').value, rv = $('#dxLfRv').value || D.version, out = $('#dxVerifyOut');
    try { const h = leafHash(id.trim(), micro(bal), micro(eq), st.trim(), rv.trim()); $('#dxLeaf').value = h; out.className = 'dxverify-out'; out.textContent = 'Leaf hash for account ' + id + ' under rules v' + rv + ': ' + h + '. It must equal leaf.hash in /api/accounts/' + id + '/proof. Paste that path and root, then Check.'; } catch (e) { out.className = 'dxverify-out bad'; out.textContent = 'Could not encode those fields: ' + e.message; }
  }
  const CONTRACTS = [['usdc', 'USDC', 'The payment and payout asset. Native USDC, 6 decimals.'], ['checkout', 'Checkout', 'buy(plan, size, referralCode) and buyWithCredit. Splits the price and emits FeeSplit.'], ['payoutPool', 'PayoutPool', 'Holds the pool. request, dispute, resolve, pay, settleDeferred, payAsCredit, fund. maxPoolBalance and the daily cap live here.'], ['ledgerRegistry', 'LedgerRegistry', 'postRoot(hour, root, accounts, rulesVersion). One root per hour, immutable.'], ['token', 'BasisToken', 'ERC-20 with a 3% tax on registered pairs. No blacklist, no mint, no pause.'], ['taxVault', 'TaxVault', 'harvest(minUsdcOut): swap to USDC, 70% to the pool, bounty to the caller, rest to the treasury.'], ['treasury', 'Treasury', 'The Safe that receives the protocol share. Admin role, moving behind a 48-hour timelock.']];
  function renderContracts(c) {
    const tb = $('#dxContracts tbody'); if (!tb) return;
    const onArb = c && c.chainId === D.chain.id, link = (a) => (onArb ? '<a href="' + D.chain.explorer + '/address/' + esc(a) + '" target="_blank" rel="noopener">' + esc(a.slice(0, 8) + '…' + a.slice(-6)) + '</a>' : '<span title="' + esc(a) + '">' + esc(a.slice(0, 8) + '…' + a.slice(-6)) + '</span>');
    tb.innerHTML = CONTRACTS.map((r) => { const a = c && c[r[0]]; return '<tr><td><code>' + r[1] + '</code></td><td>' + esc(r[2]) + '</td><td class="addr">' + (a ? link(a) : (r[0] === 'usdc' ? '<a href="' + D.chain.explorer + '/address/' + D.chain.usdc + '" target="_blank" rel="noopener">' + esc(D.chain.usdc.slice(0, 8) + '…' + D.chain.usdc.slice(-6)) + '</a>' : '<span class="muted">at launch</span>')) + '</td></tr>'; }).join('');
    const note = c ? (onArb ? 'Live on ' + D.chain.name + '. Every address links to Arbiscan.' : 'The engine is on a local chain (id ' + c.chainId + '). These are test addresses with no explorer; on ' + D.chain.name + ' they link to Arbiscan.') : 'The engine is not reachable from this page. Addresses are published at launch and always come from /api/chain. Pattern: ' + D.chain.explorer + '/address/<address>.';
    const p = $('#dxContracts').previousElementSibling; if (p && p.tagName === 'P') p.textContent = note;
    if (c) liveChain = c;
  }

  // ----- 09: the harvest slider -----
  function renderHarvest() {
    const vol = Number($('#dxVol').value) || 0, T = D.token, tax = vol * T.buyTax, bounty = tax * T.bounty, pool = tax * T.poolShare, treasury = tax - pool - bounty;
    $('#dxVolV').textContent = usd(vol);
    const bar = (lab, v, cls) => '<div class="r"><span>' + esc(lab) + '</span><i><b class="' + cls + '" style="width:' + (tax ? (v / tax * 100).toFixed(2) : 0) + '%"></b></i><span class="num">' + usd(v, 2) + '</span></div>';
    $('#dxHarvestOut').innerHTML = '<p>' + pct(T.buyTax) + ' of ' + usd(vol) + ' is <b>' + usd(tax, 2) + '</b> of tokens in the vault (at the price they were taxed). One harvest() swaps them to USDC and splits:</p>' + bar('Pool (' + pct(T.poolShare) + ')', pool, 'up') + bar('Whoever pressed it (' + pct(T.bounty, 1) + ')', bounty, 'ink2') + bar('Treasury', treasury, 'ink') + '<p>Anyone can press it; the bounty covers the gas and a bit more. Buys and sells are both taxed at ' + pct(T.sellTax) + '. The contract caps the tax at ' + pct(T.maxTax) + ' and the bounty at ' + pct(T.maxBounty) + '.</p>';
  }

  // ----- 11: build log -----
  const CHIP = { built: 'Built', testing: 'Testing', next: 'Next', later: 'Later', scripted: 'Scripted' };
  function renderRoadmap() {
    const ol = $('#dxTimeline'); if (ol) ol.innerHTML = D.roadmap.map((r) => '<li class="' + esc(r.status) + '"><i></i><div><div class="h"><b>' + esc(r.phase) + '</b><span class="chip ' + esc(r.status) + '">' + esc(CHIP[r.status] || r.status) + '</span><small>' + esc(r.when) + '</small></div><p>' + esc(r.text) + '</p></div></li>').join('');
    const tb = $('#dxSlate tbody'); if (tb) tb.innerHTML = D.campaign.map((c) => '<tr><td class="num">' + c.n + '</td><td><code>' + esc(c.name) + '</code></td><td class="num">' + esc(c.len) + '</td><td>' + esc(c.job) + '</td><td><span class="chip ' + esc(c.status) + '">' + esc(CHIP[c.status] || c.status) + '</span></td></tr>').join('');
  }

  // ----- 12: api -----
  let apiTab = 'Public';
  function renderApi() {
    const tabs = $('#dxApiTabs'), tb = $('#dxApi tbody'); if (!tabs) return;
    tabs.innerHTML = Object.keys(D.api).map((k) => '<button type="button" role="tab" aria-pressed="' + (k === apiTab) + '" aria-selected="' + (k === apiTab) + '" data-tab="' + k + '">' + k + '</button>').join('');
    tabs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { apiTab = b.dataset.tab; renderApi(); }));
    tb.innerHTML = D.api[apiTab].map((r) => '<tr><td><code>' + esc(r[0]) + '</code></td><td><code>' + esc(r[1]) + '</code></td><td class="shape">' + esc(r[2]) + '</td></tr>').join('');
    $('#dxWs').textContent = D.ws;
    $('#dxErrors').innerHTML = D.errors.map((e) => '<code>' + esc(e) + '</code>').join('');
    $('#dxCli').textContent = D.cli;
  }

  // ----- 13: questions + terms -----
  function renderFaq() {
    const f = $('#dxFaq'); if (f) f.innerHTML = D.faq.map((q, i) => '<details' + (i === 0 ? ' open' : '') + '><summary>' + esc(q[0]) + ' <span class="chev"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M6 9l6 6 6-6"/></svg></span></summary><div class="body">' + esc(q[1]) + '</div></details>').join('');
    const g = $('#dxTerms'); if (g) g.innerHTML = D.glossary.map((r) => '<div><b>' + esc(r[0]) + '</b><p>' + esc(r[1]) + '</p></div>').join('');
  }

  // ----- the readout: the right rail shows the numbers that matter for the chapter in view -----
  let chapter = 'start';
  function readout() {
    const kv = $('#dreadKv'), n = $('#dreadN'); if (!kv) return;
    const sec = document.getElementById(chapter); if (n && sec) n.textContent = sec.dataset.n || '';
    const p = planById(pick.plan), S = pick.size, P = D.payout, T = D.token, A = D.allocation;
    const live = livePool;
    const R = {
      start: [['share', pct(P.trader)], ['kyc', 'none'], ['chain', String(D.chain.id)], ['window', P.challengeWindowH + 'h']],
      loop: [['stops', '9'], ['to pool', pct(1 - planById('open').protocolFee)], ['window', P.challengeWindowH + 'h'], ['split', pct(P.trader)]],
      accounts: [['picked', p.name], ['size', usd(S / 1000) + 'K'], ['price', usd(p.prices[S])], ['target', p.target ? pct(p.target) : 'none']],
      lines: [['daily', pct(p.daily)], ['hard', pct(p.total)], ['checked', 'every tick'], ['resets', '00:00 UTC']],
      execution: [['fee', (D.trading.feeBps / 100) + '%'], ['leverage', 'to ' + D.trading.levMax + 'x'], ['margin', pct(D.trading.marginPctMax)], ['stale', D.trading.staleMs + 'ms']],
      fairplay: [['rules', String(D.prohibited.length)], ['detectors', String(D.detectors.length)], ['freeze at', 'score 1'], ['appeals', 'a person']],
      payouts: [['min', usd(P.minGrossUsd)], ['window', P.challengeWindowH + 'h'], ['order', 'ready time'], ['daily cap', pct(P.dailyCapOfPool) + ' of pool']],
      pool: live ? [['balance', usd(money(live.balance))], ['can pay', usd(money(live.available))], ['in line', String((live.queue || []).length)], ['ceiling', money(live.maxPoolBalance) ? usd(money(live.maxPoolBalance)) : 'none']] : [['source', 'example'], ['pays', 'in order'], ['insurance', 'never spent'], ['ceiling', 'while unaudited']],
      ledger: [['root', 'hourly'], ['leaf', '5 fields'], ['hash', 'keccak-256'], ['runs', 'in your browser']],
      token: [['tax', pct(T.buyTax) + ' / ' + pct(T.sellTax)], ['to pool', pct(T.poolShare)], ['bounty', pct(T.bounty, 1)], ['max tax', pct(T.maxTax)]],
      identity: [['kyc', 'none'], ['sign-in', 'Privy'], ['instant cap', usd(A.instantCombinedUsd / 1000) + 'K'], ['funded cap', usd(A.fundedCombinedUsd / 1000) + 'K']],
      buildlog: [['built', String(D.roadmap.filter((r) => r.status === 'built').length)], ['testing', String(D.roadmap.filter((r) => r.status === 'testing').length)], ['pieces', String(D.campaign.filter((c) => c.status === 'built').length) + ' of ' + D.campaign.length], ['order', 'token, pool, open']],
      api: [['rest', '/api'], ['socket', '/ws'], ['auth', 'SIWE'], ['money', 'strings']],
      questions: [['answers', String(D.faq.length)], ['terms', String(D.glossary.length)], ['help', 'every page'], ['appeals', 'a ticket']],
    };
    kv.innerHTML = (R[chapter] || []).map((r) => '<span><small>' + esc(r[0]) + '</small><b>' + esc(r[1]) + '</b></span>').join('');
  }
  document.addEventListener('docs:chapter', (e) => { if (e.detail && e.detail !== chapter) { chapter = e.detail; readout(); } });

  // ----- mobile: the chapter list collapses to a select -----
  function jump() {
    const sel = $('#docJump'); if (!sel) return;
    const links = [...root.querySelectorAll('.chapters a[href^="#"]')];
    sel.innerHTML = links.map((a) => '<option value="' + a.getAttribute('href') + '">' + esc(a.textContent.replace(/^(\d\d)/, '$1 ')) + '</option>').join('');
    sel.addEventListener('change', () => { const t = $(sel.value); if (t) { t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); history.replaceState(null, '', sel.value); } });
    addEventListener('scroll', () => requestAnimationFrame(() => { const on = root.querySelector('.chapters a.on'); if (on && sel.value !== on.getAttribute('href')) sel.value = on.getAttribute('href'); }), { passive: true });
  }

  // ----- first render from the data object -----
  if (!API) status(null);
  renderSpec();
  renderSteps(); renderDiagram();
  renderPlanTable('static'); renderPicker(); renderCalc(); renderCaps();
  renderLines(); renderWorked();
  renderRules(null, 'static'); renderDetectors();
  renderReceipt();
  renderPool(D.examplePool, false);
  renderContracts(null);
  renderHarvest();
  renderRoadmap(); renderApi(); renderFaq(); jump(); readout();
  $('#dxRef').addEventListener('change', renderDiagram);
  $('#dxGross').addEventListener('input', renderCalc); $('#dxCalcRef').addEventListener('change', renderCalc);
  $('#dxEq').addEventListener('input', renderLines); $('#dxPaid').addEventListener('input', renderLines);
  $('#dxVol').addEventListener('input', renderHarvest);
  $('#dxVerifyBtn').addEventListener('click', verifyUI); $('#dxExampleBtn').addEventListener('click', exampleUI); $('#dxLeafBtn').addEventListener('click', leafUI); $('#dxLfGo').addEventListener('click', leafCompute);
  $('#dxProof').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) verifyUI(); });

  // ----- then richer from the engine, if it answers -----
  if (API) {
    api('/api/health').then((h) => { status(h); if (h && h.ok) { const r = $('#stRoot'); api('/api/roots').then((rs) => { if (Array.isArray(rs) && rs.length && r) r.textContent = rs[0].root.slice(0, 10) + '… hour ' + rs[0].hour; }); } });
    api('/api/rules').then((R) => { if (R && typeof R === 'object') renderRules(R, 'live'); });
    api('/api/plans').then((j) => {
      const plans = j && Array.isArray(j.plans) ? j.plans : null; if (!plans) return;
      let changed = false;
      plans.forEach((lp) => { const p = planById(lp.plan); if (!p || !Array.isArray(lp.prices)) return; lp.prices.forEach((c) => { if (c.sizeUsd && c.price != null) { p.prices[c.sizeUsd] = Number(c.price); changed = true; } }); });
      if (changed) { renderPlanTable('live'); renderPicker(); renderDiagram(); readout(); }
    });
    api('/api/chain').then((c) => { if (c && c.chainId) renderContracts(c); });
    const pool = () => api('/api/pool').then((p) => { if (p && p.balance != null) renderPool(p, true); });
    pool(); setInterval(pool, 20000);
  }
})();

// ---------- shared sidebar: the sidebar follows the page, the table of contents follows the section, and the search box filters both ----------
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const nav = $('#dnav'), art = $('#darticle'), toc = $('#tocList'); if (!nav || !art) return;
  const links = [...nav.querySelectorAll('.grp a[href^="#"]')];
  const secs = [...art.querySelectorAll('.doc')];
  const headerH = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 56;

  // table of contents for the section in view
  let tocFor = null, lastChapter = null;
  function buildToc(sec) {
    if (!toc || tocFor === sec) return; tocFor = sec;
    const h2s = [...sec.querySelectorAll('h2')];
    toc.innerHTML = '<a href="#' + sec.id + '">' + (sec.querySelector('h1').dataset.title || sec.querySelector('h1').textContent).replace(/\.$/, '') + '</a>' + h2s.map((h) => '<a class="sub" href="#' + h.id + '">' + h.textContent + '</a>').join('');
  }
  function spy() {
    const y = scrollY + headerH() + 80; let cur = secs[0];
    for (const s of secs) if (s.offsetTop <= y) cur = s;
    links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + cur.id));
    buildToc(cur);
    if (cur.id !== lastChapter) { lastChapter = cur.id; document.dispatchEvent(new CustomEvent('docs:chapter', { detail: cur.id })); }
    const rail = $('#railFill'), pp = $('#dprogPct');
    if (rail || pp) { const max = document.documentElement.scrollHeight - innerHeight; const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 1; if (rail) rail.style.height = (p * 100).toFixed(1) + '%'; if (pp) pp.textContent = Math.round(p * 100) + '%'; }
    if (toc) { const hs = [cur, ...cur.querySelectorAll('h2')]; let h = hs[0]; for (const x of hs) if (x.offsetTop <= y) h = x; toc.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + h.id)); }
  }
  let t = false; addEventListener('scroll', () => { if (t) return; t = true; requestAnimationFrame(() => { spy(); t = false; }); }, { passive: true }); spy();

  // search: filter the sidebar and hide sections that do not match
  const q = $('#docSearch'); if (!q) return;
  const text = () => new Map(secs.map((s) => [s.id, s.textContent.toLowerCase()]));
  let nores = nav.querySelector('.nores'); if (!nores) { nores = document.createElement('div'); nores.className = 'nores'; nores.textContent = 'Nothing matches. Try a shorter word.'; nav.appendChild(nores); }
  function filter() {
    const v = q.value.trim().toLowerCase(), tx = text(); let hits = 0;
    links.forEach((a) => { const id = a.getAttribute('href').slice(1); const hit = !v || (tx.get(id) || '').includes(v); a.classList.toggle('hide', !hit); if (hit) hits++; });
    nav.querySelectorAll('.grp').forEach((g) => g.classList.toggle('hide', ![...g.querySelectorAll('a')].some((a) => !a.classList.contains('hide'))));
    secs.forEach((s) => { s.style.display = !v || tx.get(s.id).includes(v) ? '' : 'none'; });
    nores.classList.toggle('show', !!v && !hits);
    if (!v) spy();
  }
  q.addEventListener('input', filter);
  addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== q && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } if (e.key === 'Escape' && document.activeElement === q) { q.value = ''; filter(); q.blur(); } });
})();
