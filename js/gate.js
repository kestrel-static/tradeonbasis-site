// The private-beta gate. Only production builds carry it: tools/build_dist.py puts the passphrase's SHA-256 on the
// html tag (data-gate) and a head snippet that hides the body until this browser has unlocked. The passphrase is
// kept in localStorage (basis-beta) and sent to the engine as X-Beta-Code, where sign-in checks it for real; the page
// hide is only a curtain for visitors, not a secret (the HTML is public on GitHub Pages).
(function () {
  const root = document.documentElement, want = root.dataset.gate; if (!want) return;
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  window.BASIS_BETA = () => store.get('basis-beta') || '';
  const hash = async (s) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
  const unlock = () => { root.classList.remove('gated'); const g = document.querySelector('.gate'); if (g) g.remove(); };
  const h = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
  async function start() {
    const have = store.get('basis-beta');
    if (have && (await hash(have)) === want) return unlock();
    root.classList.add('gated');
    const gate = h('div', 'gate'); gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-label', 'Private beta');
    const card = h('form', 'gate-card');
    const mark = h('div', 'gate-mark'); mark.innerHTML = '<svg viewBox="-0.4 -0.4 5 7.8" width="22" height="34" aria-hidden="true"><rect x="0.63" y="0.2" width="0.45" height="4.2" fill="#ff5a5a"/><rect x="0" y="1" width="1.7" height="2.4" fill="#ff5a5a"/><rect x="3.13" y="1.2" width="0.45" height="5.8" fill="#37d67a"/><rect x="2.5" y="2.4" width="1.7" height="4" fill="#37d67a"/></svg><b>BASIS</b>';
    const eyebrow = h('div', 'gate-eyebrow', 'Private beta');
    const lead = h('p', 'gate-lead', 'The firm is being tested behind a passphrase. If you have one, enter it; if not, come back when the door opens.');
    const row = h('div', 'gate-row');
    const input = h('input', 'gate-input'); input.type = 'password'; input.autocomplete = 'off'; input.spellcheck = false; input.placeholder = 'passphrase'; input.setAttribute('aria-label', 'Passphrase');
    const btn = h('button', 'gate-btn', 'Enter'); btn.type = 'submit';
    const err = h('div', 'gate-err'); err.hidden = true;
    row.append(input, btn); card.append(mark, eyebrow, lead, row, err); gate.append(card); document.body.append(gate);
    card.addEventListener('submit', async (e) => {
      e.preventDefault(); const v = input.value.trim(); if (!v) return;
      if ((await hash(v)) === want) { store.set('basis-beta', v); unlock(); }
      else { err.textContent = 'Not it.'; err.hidden = false; input.select(); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
    });
    setTimeout(() => input.focus(), 50);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
