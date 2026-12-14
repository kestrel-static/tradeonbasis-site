// Chain helpers for the terminal: keccak256, ABI calldata encoding, hex utilities and the ?mockwallet=1 fake
// provider. No dependencies; js/app.js reads everything from window.BASIS_CHAIN.
window.BASIS_CHAIN = (() => {
  const enc = new TextEncoder();
  const toBytes = (s) => (typeof s === 'string' ? (s.startsWith('0x') ? hexToBytes(s) : enc.encode(s)) : s);
  const hexToBytes = (h) => { h = h.replace(/^0x/, ''); if (h.length % 2) h = '0' + h; const out = new Uint8Array(h.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16); return out; };
  const bytesToHex = (b) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

  // ----- Keccak-256 (FIPS 202 permutation, 0x01 padding), BigInt lanes: a few hashes per session, speed is irrelevant -----
  const RC = ['1', '8082', '800000000000808a', '8000000080008000', '808b', '80000001', '8000000080008081', '8000000000008009', '8a', '88', '80008009', '8000000a', '8000808b', '800000000000008b', '8000000000008089', '8000000000008003', '8000000000008002', '8000000000000080', '800a', '800000008000000a', '8000000080008081', '8000000000008080', '80000001', '8000000080008008'].map((h) => BigInt('0x' + h));
  const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
  const M64 = (1n << 64n) - 1n, rotl = (x, n) => (n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64 : x);
  function keccakF(S) {
    for (let r = 0; r < 24; r++) {
      const C = [], D = [], B = [];
      for (let x = 0; x < 5; x++) C[x] = S[x] ^ S[x + 5] ^ S[x + 10] ^ S[x + 15] ^ S[x + 20];
      for (let x = 0; x < 5; x++) D[x] = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
      for (let i = 0; i < 25; i++) S[i] ^= D[i % 5];
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(S[x + 5 * y], ROT[x][y]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) S[x + 5 * y] = B[x + 5 * y] ^ (~B[((x + 1) % 5) + 5 * y] & M64 & B[((x + 2) % 5) + 5 * y]);
      S[0] ^= RC[r];
    }
  }
  function keccak256(input) {
    const msg = toBytes(input), rate = 136, S = new Array(25).fill(0n);
    const padded = new Uint8Array(Math.ceil((msg.length + 1) / rate) * rate); padded.set(msg); padded[msg.length] ^= 0x01; padded[padded.length - 1] ^= 0x80;
    for (let off = 0; off < padded.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) { let w = 0n; for (let b = 7; b >= 0; b--) w = (w << 8n) | BigInt(padded[off + i * 8 + b]); S[i] ^= w; }
      keccakF(S);
    }
    const out = new Uint8Array(32); for (let i = 0; i < 4; i++) { let w = S[i]; for (let b = 0; b < 8; b++) { out[i * 8 + b] = Number(w & 0xffn); w >>= 8n; } }
    return bytesToHex(out);
  }

  // ----- ABI: static types only (address, uintN, bytes32, bool), enough for approve() and buy() -----
  const selector = (sig) => keccak256(sig).slice(0, 10);
  function word(type, v) {
    if (type === 'address') return v.replace(/^0x/, '').toLowerCase().padStart(64, '0');
    if (type === 'bytes32') return v.replace(/^0x/, '').padEnd(64, '0').slice(0, 64);
    if (type === 'bool') return (v ? '1' : '0').padStart(64, '0');
    if (/^uint\d*$/.test(type)) { const n = BigInt(v); if (n < 0n) throw new Error('negative uint'); return n.toString(16).padStart(64, '0'); }
    throw new Error('abi: unsupported type ' + type);
  }
  const encodeCall = (sig, values) => { const types = sig.slice(sig.indexOf('(') + 1, -1).split(',').filter(Boolean); return selector(sig) + types.map((t, i) => word(t, values[i])).join(''); };
  const decodeWords = (data, types) => { const h = data.replace(/^0x/, '').slice(8); return types.map((t, i) => { const w = h.slice(i * 64, i * 64 + 64); return t === 'address' ? '0x' + w.slice(24) : t === 'bytes32' ? '0x' + w : BigInt('0x' + (w || '0')); }); };
  // "199.000000" USDC -> 199000000n (6 decimals); never floats
  const toUnits = (dec, decimals) => { const [i, f = ''] = String(dec).split('.'); return BigInt(i || '0') * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0'); };
  const hexInt = (n) => '0x' + BigInt(n).toString(16);
  const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');
  const refCode = (code) => (code && code.trim() ? keccak256(code.trim().toLowerCase()) : '0x' + '0'.repeat(64));
  // the engine's base URL: window.BASIS_API from the page; a dev page (no data-prod) may point elsewhere with ?api=http://host:port
  const apiBase = () => { let b = String(window.BASIS_API || 'http://localhost:8787'); try { const o = new URLSearchParams(location.search).get('api'); if (o && !document.documentElement.dataset.prod && /^https?:\/\/[^/]+$/.test(o)) b = o; } catch (e) {} return b.replace(/\/$/, ''); };

  // ----- ?mockwallet=1: a fake EIP-1193 provider for walking the flows without MetaMask. Test only. -----
  function installMockWallet(api) {
    const addr = '0x10a2b3c4d5e6f70819a2b3c4d5e6f70819a2b3c4'; let chainId = '0x1'; let n = 0; const receipts = {};
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const wallet = {
      isMock: true, isMetaMask: true, selectedAddress: addr, on() {}, removeListener() {},
      async request({ method, params = [] }) {
        switch (method) {
          case 'eth_requestAccounts': case 'eth_accounts': await sleep(150); return [addr];
          case 'eth_chainId': return chainId;
          case 'wallet_switchEthereumChain': case 'wallet_addEthereumChain': await sleep(200); chainId = params[0].chainId; return null;
          case 'personal_sign': await sleep(400); return '0x' + 'ab'.repeat(64) + '1b';
          case 'eth_call': {
            const data = (params[0] && params[0].data) || '', sel = data.slice(0, 10);
            if (sel === selector('allowance(address,address)')) return '0x' + '0'.repeat(64);
            if (sel === selector('balanceOf(address)')) return '0x' + (1000000n * 10n ** 6n).toString(16).padStart(64, '0');
            return '0x';
          }
          case 'eth_sendTransaction': {
            const tx = params[0] || {}, data = tx.data || '', hash = keccak256('mock-tx-' + (++n) + '-' + Date.now());
            await sleep(700);
            const credit = data.slice(0, 10) === selector('buyWithCredit(uint8,uint32,bytes32)');
            if (credit || data.slice(0, 10) === selector('buy(uint8,uint32,bytes32)')) {
              const [plan, size] = decodeWords(data, ['uint8', 'uint32', 'bytes32']);
              const name = ['instant', 'open', 'pro', 'swift'][Number(plan)] || 'open';
              fetch(api + '/mock/buy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: addr, plan: name, sizeUsd: Number(size), credit }) }).catch(() => {});
            }
            setTimeout(() => { receipts[hash] = { status: '0x1', transactionHash: hash, blockNumber: '0x' + (100 + n).toString(16) }; }, 900);
            return hash;
          }
          case 'eth_getTransactionReceipt': return receipts[params[0]] || null;
          default: throw Object.assign(new Error('mock wallet: ' + method + ' is not implemented'), { code: 4200 });
        }
      },
    };
    window.ethereum = wallet; return wallet;
  }

  return { keccak256, selector, encodeCall, decodeWords, toUnits, hexInt, short, refCode, hexToBytes, bytesToHex, installMockWallet, apiBase };
})();
