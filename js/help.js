// The Help button on every page: a chat with the assistant (Claude when the engine has a key, the manual otherwise),
// "Talk to a person" which turns the chat into a ticket, and the visitor's tickets with the team's replies.
// Talks to the engine at window.BASIS_API (or the production API on a data-prod page). Anonymous tickets keep a
// secret key in localStorage so the same browser can come back to them; a signed-in trader (the terminal keeps the
// session token) also sees every ticket tied to their wallet or identity. No dependencies; every class is prefixed hb-.
(function () {
  if (window.__basisHelp) return; window.__basisHelp = true;
  const API = (() => { let b = window.BASIS_API ? String(window.BASIS_API) : (document.documentElement.dataset.prod ? 'https://api.tradeonbasis.com' : 'http://localhost:8787'); try { const o = new URLSearchParams(location.search).get('api'); if (o && !document.documentElement.dataset.prod && /^https?:\/\/[^/]+$/.test(o)) b = o; } catch (e) {} return b.replace(/\/$/, ''); })();
  const KEY = 'basis-help';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get: () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }, set: (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} } };
  const token = () => { try { return localStorage.getItem('basis-session') || ''; } catch (e) { return ''; } };
  let state = Object.assign({ chatId: null, tickets: [], chat: [] }, store.get());
  const save = () => store.set({ chatId: state.chatId, tickets: state.tickets.slice(0, 30), chat: state.chat.slice(-30) });
  const FALLBACK_Q = ['Do I need KYC?', 'How much does an account cost?', 'How do the two loss lines work?', 'When do I get paid?', 'What is not allowed?', 'When does Basis open?'];
  let faq = { questions: FALLBACK_Q, assistant: null, kinds: ['question', 'account', 'payout', 'fairplay', 'bug', 'other'] };
  let online = null, view = 'chat', busy = false, openTicket = null, pollTimer = 0, peekTimer = 0, lastFocus = null;

  // ---------- dom helpers ----------
  const h = (tag, attrs, ...kids) => { const el = document.createElement(tag); if (attrs) for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined || v === false) continue; if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v); else if (k === 'dataset') Object.assign(el.dataset, v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) { if (c === null || c === undefined || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); } return el; };
  const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  const replace = (el, ...kids) => { clear(el); for (const c of kids.flat()) if (c) el.append(c); return el; };
  const ago = (ts) => { const d = Date.now() - ts; if (d < 60e3) return 'just now'; if (d < 3600e3) return Math.round(d / 60e3) + 'm ago'; if (d < 86400e3) return Math.round(d / 3600e3) + 'h ago'; return Math.round(d / 86400e3) + 'd ago'; };
  const STATUS = { open: 'open', pending: 'answered', solved: 'solved', closed: 'closed' };

  async function call(method, path, body, auth = true) {
    const headers = { 'Content-Type': 'application/json' }; const t = auth ? token() : ''; if (t) headers.Authorization = 'Bearer ' + t;
    const r = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (e) { json = { error: text }; }
    if (!r.ok) { const e = new Error(json.error || ('http ' + r.status)); e.code = json.code || 'http_' + r.status; e.status = r.status; throw e; }
    return json;
  }

  // ---------- shell ----------
  const mark = () => h('svg', { viewBox: '-0.4 -0.4 5 7.8', width: '12', height: '12', 'aria-hidden': 'true', html: '<rect x="0.63" y="0.2" width="0.45" height="4.2" fill="var(--down,#ff5a5a)"/><rect x="0" y="1" width="1.7" height="2.4" fill="var(--down,#ff5a5a)"/><rect x="3.13" y="1.2" width="0.45" height="5.8" fill="var(--up,#37d67a)"/><rect x="2.5" y="2.4" width="1.7" height="4" fill="var(--up,#37d67a)"/>' });
  const launch = h('button', { class: 'hb-launch', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'hbPanel' }, mark(), h('span', 'Help'), h('i', { class: 'hb-badge', hidden: true }));
  const status = h('span', { class: 'hb-status' }, h('i'), h('span', 'connecting'));
  const tabChat = h('button', { class: 'hb-tab', type: 'button', 'aria-selected': 'true', onClick: () => show('chat') }, 'Chat');
  const tabTickets = h('button', { class: 'hb-tab', type: 'button', 'aria-selected': 'false', onClick: () => show('tickets') }, 'Tickets', h('i', { class: 'hb-tbadge', hidden: true }));
  const body = h('div', { class: 'hb-body' });
  const panel = h('section', { class: 'hb-panel', id: 'hbPanel', role: 'dialog', 'aria-label': 'Basis help', hidden: true },
    h('div', { class: 'hb-head' }, h('div', { class: 'hb-title' }, h('b', 'Basis help'), status), h('div', { class: 'hb-tabs', role: 'tablist' }, tabChat, tabTickets), h('button', { class: 'hb-x', type: 'button', 'aria-label': 'Close help', onClick: () => close() }, '×')),
    body);
  document.body.append(launch, panel);

  function open(v) {
    lastFocus = document.activeElement; panel.hidden = false; launch.setAttribute('aria-expanded', 'true'); document.documentElement.classList.add('hb-open');
    if (!reduce) { panel.classList.remove('hb-in'); void panel.offsetWidth; panel.classList.add('hb-in'); }
    show(v || view); ping();
  }
  function close() { panel.hidden = true; launch.setAttribute('aria-expanded', 'false'); document.documentElement.classList.remove('hb-open'); clearInterval(pollTimer); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  launch.addEventListener('click', () => (panel.hidden ? open() : close()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  document.addEventListener('click', (e) => { const a = e.target.closest('a[href="#help"], [data-help]'); if (!a) return; e.preventDefault(); open(a.dataset.help === 'tickets' ? 'tickets' : 'chat'); });
  if (location.hash === '#help') setTimeout(() => open(), 400);

  async function ping() {
    try { faq = await call('GET', '/api/support/faq', undefined, false); online = true; }
    catch (e) { online = false; }
    replace(status, h('i', { class: online ? 'on' : 'off' }), h('span', online ? (faq.assistant === 'claude' ? 'assistant online' : 'answers from the manual') : 'help desk offline'));
    if (view === 'chat' && !body.querySelector('.hb-thread')) renderChat();
  }

  function show(v) {
    view = v; clearInterval(pollTimer);
    tabChat.setAttribute('aria-selected', String(v === 'chat' || v === 'form')); tabTickets.setAttribute('aria-selected', String(v === 'tickets' || v === 'ticket'));
    if (v === 'chat') renderChat(); else if (v === 'form') renderForm(); else if (v === 'tickets') renderTickets(); else if (v === 'ticket') renderTicket();
  }

  // ---------- chat ----------
  let thread, composer, input;
  function bubble(m) {
    const el = h('div', { class: 'hb-msg ' + (m.role === 'user' ? 'me' : 'them') + (m.pending ? ' pending' : '') },
      m.role === 'user' ? null : h('span', { class: 'hb-who' }, m.source === 'claude' ? 'Assistant' : m.source === 'manual' ? 'From the manual' : 'Assistant'),
      h('div', { class: 'hb-text' }, m.pending ? h('span', { class: 'hb-dots' }, h('i'), h('i'), h('i')) : m.body));
    return el;
  }
  function renderChat() {
    thread = h('div', { class: 'hb-thread', 'aria-live': 'polite' });
    input = h('textarea', { class: 'hb-input', rows: 1, placeholder: online === false ? 'The help desk is offline. Try again in a minute.' : 'Ask about plans, lines, payouts, the pool...', 'aria-label': 'Your question', maxlength: 1500, disabled: online === false || null });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });
    composer = h('div', { class: 'hb-composer' }, input, h('button', { class: 'hb-send', type: 'button', 'aria-label': 'Send', onClick: () => send() }, h('svg', { viewBox: '0 0 24 24', width: '16', height: '16', 'aria-hidden': 'true', html: '<path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/>' })));
    replace(body, thread, h('div', { class: 'hb-foot' }, composer, h('div', { class: 'hb-foot-row' }, h('button', { class: 'hb-link', type: 'button', onClick: () => show('form') }, 'Talk to a person'), state.chat.length ? h('button', { class: 'hb-link dim', type: 'button', onClick: () => { state.chat = []; state.chatId = null; save(); renderChat(); } }, 'New chat') : null)));
    if (!state.chat.length) {
      thread.append(bubble({ role: 'assistant', body: 'Hi. Ask me anything about Basis: plans, the two loss lines, payouts, the pool, the rules. For your own account or a payout that looks wrong, tap "Talk to a person" and a human answers here.' }));
      thread.append(h('div', { class: 'hb-chips' }, faq.questions.slice(0, 6).map((q) => h('button', { class: 'hb-chip', type: 'button', onClick: () => { input.value = q; send(); } }, q))));
    } else {
      for (const m of state.chat) thread.append(bubble(m));
      const lastA = [...state.chat].reverse().find((m) => m.role === 'assistant');
      if (lastA && lastA.escalate) thread.append(escalateBar());
      if (lastA && lastA.id && !state.rated) thread.append(rateBar());
    }
    thread.scrollTop = thread.scrollHeight;
    if (!/Mobi|Android/i.test(navigator.userAgent)) setTimeout(() => input.focus(), reduce ? 0 : 250);
  }
  const escalateBar = () => h('div', { class: 'hb-esc' }, h('span', 'Need a person on this?'), h('button', { class: 'hb-btn', type: 'button', onClick: () => show('form') }, 'Open a ticket'));
  const rateBar = () => { const el = h('div', { class: 'hb-rate' }, h('span', 'Did that help?'), h('button', { class: 'hb-link', type: 'button', onClick: () => rate(true, el) }, 'Yes'), h('button', { class: 'hb-link', type: 'button', onClick: () => rate(false, el) }, 'No')); return el; };
  async function rate(helpful, el) {
    state.rated = true; save(); replace(el, h('span', { class: 'dim' }, helpful ? 'Thanks.' : 'Sorry about that. A person can take it from here: tap "Talk to a person".'));
    try { if (state.chatId) await call('POST', '/api/support/chat/' + state.chatId + '/rate', { helpful }, false); } catch (e) {}
  }
  async function send() {
    const text = input.value.trim(); if (!text || busy) return;
    busy = true; input.value = ''; input.style.height = 'auto'; composer.classList.add('busy');
    thread.querySelectorAll('.hb-chips, .hb-esc, .hb-rate').forEach((n) => n.remove());
    state.chat.push({ role: 'user', body: text, ts: Date.now() }); thread.append(bubble({ role: 'user', body: text }));
    const wait = bubble({ role: 'assistant', pending: true }); thread.append(wait); thread.scrollTop = thread.scrollHeight;
    try {
      const r = await call('POST', '/api/support/chat', { chatId: state.chatId, message: text, page: location.pathname });
      state.chatId = r.chatId; state.rated = false;
      const m = { role: 'assistant', body: r.reply, source: r.source, escalate: r.escalate, id: r.messageId, ts: Date.now() };
      state.chat.push(m); save(); wait.replaceWith(bubble(m));
      if (r.escalate) thread.append(escalateBar());
      thread.append(rateBar());
      online = true;
    } catch (e) {
      state.chat.pop(); save();
      const msg = e.code === 'rate_limited' ? 'Slow down a little; try again in a minute.' : e.code === 'chat_full' ? 'This chat is long enough. Open a ticket to continue with a person.' : e.status ? e.message : 'The help desk is not reachable right now. Try again in a minute, or come back later.';
      wait.replaceWith(h('div', { class: 'hb-msg them err' }, h('div', { class: 'hb-text' }, msg)));
      if (!e.status) { online = false; ping(); }
    }
    busy = false; composer.classList.remove('busy'); thread.scrollTop = thread.scrollHeight; input.focus();
  }

  // ---------- ticket form ----------
  function renderForm() {
    const lastQ = [...state.chat].reverse().find((m) => m.role === 'user');
    const subject = h('input', { class: 'hb-field', type: 'text', maxlength: 120, placeholder: 'What is it about?', value: lastQ ? lastQ.body.slice(0, 100) : '', 'aria-label': 'Subject' });
    const kind = h('select', { class: 'hb-field', 'aria-label': 'Kind' }, [['question', 'A question'], ['account', 'My account'], ['payout', 'A payout'], ['fairplay', 'A flag or a ban'], ['bug', 'Something is broken'], ['other', 'Something else']].map(([v, l]) => h('option', { value: v }, l)));
    const account = h('input', { class: 'hb-field', type: 'text', inputmode: 'numeric', maxlength: 12, placeholder: 'Account id (optional)', 'aria-label': 'Account id' });
    const contact = h('input', { class: 'hb-field', type: 'text', maxlength: 120, placeholder: 'Email, Discord or X handle (optional)', 'aria-label': 'How to reach you' });
    const details = h('textarea', { class: 'hb-field', rows: 5, maxlength: 4000, placeholder: 'What happened, what you expected, and when. Account and request ids help.', 'aria-label': 'Details' });
    const err = h('div', { class: 'hb-err', hidden: true });
    const btn = h('button', { class: 'hb-btn primary', type: 'submit' }, 'Send to the team');
    const form = h('form', { class: 'hb-form', onSubmit: async (e) => {
      e.preventDefault(); if (busy) return; err.hidden = true;
      const s = subject.value.trim(), d = details.value.trim();
      if (!s) { subject.focus(); return; } if (!d) { details.focus(); return; }
      busy = true; btn.disabled = true; btn.textContent = 'Sending...';
      try {
        const payload = { subject: s, body: d, kind: kind.value, contact: contact.value.trim() || null, accountId: account.value.trim() ? Number(account.value.trim()) : null, page: location.pathname };
        const hasChat = state.chatId && state.chat.length;
        let r;
        try { r = hasChat ? await call('POST', '/api/support/chat/' + state.chatId + '/escalate', payload) : await call('POST', '/api/support/tickets', payload); }
        catch (x) { if (x.code === 'already_escalated' || x.code === 'not_found') r = await call('POST', '/api/support/tickets', payload); else throw x; }
        remember(r.ticket, r.key);
        state.chat = []; state.chatId = null; state.rated = false; save();
        openTicket = { ref: r.ticket.ref, key: r.key, fresh: true }; show('ticket');
      } catch (x) {
        err.textContent = x.code === 'rate_limited' ? 'You have opened several tickets in a short time. Reply inside one of them instead.' : x.status ? x.message : 'The help desk is not reachable right now. Your text is still here; try again in a minute.';
        err.hidden = false;
      }
      busy = false; btn.disabled = false; btn.textContent = 'Send to the team';
    } },
      h('p', { class: 'hb-lead' }, state.chat.length ? 'A person will pick this up with the chat above attached. ' : 'A person reads every ticket. ', 'You get a ticket code to come back to; replies land here', token() ? ' and in the terminal.' : '.'),
      subject, h('div', { class: 'hb-two' }, kind, account), contact, details, err,
      h('div', { class: 'hb-foot-row' }, h('button', { class: 'hb-link', type: 'button', onClick: () => show('chat') }, '← Back to the chat'), btn));
    replace(body, h('div', { class: 'hb-scroll' }, form));
    setTimeout(() => (subject.value ? details : subject).focus(), reduce ? 0 : 200);
  }
  function remember(t, key) {
    const i = state.tickets.findIndex((x) => x.ref === t.ref);
    const row = { ref: t.ref, key: key || (i >= 0 ? state.tickets[i].key : null), subject: t.subject, status: t.status, updatedAt: t.updatedAt, unread: t.unread || 0 };
    if (i >= 0) state.tickets[i] = Object.assign(state.tickets[i], row); else state.tickets.unshift(row);
    state.tickets.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); save(); badges();
  }

  // ---------- tickets ----------
  async function myTickets() {
    const list = state.tickets.slice();
    if (token()) { try { const r = await call('GET', '/api/support/tickets'); for (const t of r.tickets) { const i = list.findIndex((x) => x.ref === t.ref); const row = { ref: t.ref, subject: t.subject, status: t.status, updatedAt: t.updatedAt, unread: t.unread, key: i >= 0 ? list[i].key : null, mine: true }; if (i >= 0) list[i] = Object.assign(list[i], row); else list.push(row); } } catch (e) {} }
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return list;
  }
  async function renderTickets() {
    const host = h('div', { class: 'hb-scroll' }, h('p', { class: 'hb-lead dim' }, 'Loading...'));
    replace(body, host, h('div', { class: 'hb-foot' }, h('div', { class: 'hb-foot-row' }, h('button', { class: 'hb-btn primary', type: 'button', onClick: () => show('form') }, 'New ticket'), h('button', { class: 'hb-link', type: 'button', onClick: () => lookup() }, 'Have a code?'))));
    const list = await myTickets(); if (view !== 'tickets') return;
    if (!list.length) { replace(host, h('div', { class: 'hb-empty' }, h('b', 'No tickets yet.'), h('span', 'Ask the assistant first; if it cannot help, "Talk to a person" opens one. Tickets opened in this browser show up here' + (token() ? ', and so do the ones tied to your wallet.' : '. Sign in on the terminal to see the ones tied to your wallet.')))); return; }
    replace(host, h('div', { class: 'hb-list' }, list.map((t) => h('button', { class: 'hb-row', type: 'button', onClick: () => { openTicket = { ref: t.ref, key: t.key }; show('ticket'); } },
      h('span', { class: 'hb-ref' }, t.ref, t.unread ? h('i', { class: 'hb-dot' }) : null), h('span', { class: 'hb-sub' }, t.subject), h('span', { class: 'hb-meta' }, h('em', { class: 'st ' + t.status }, STATUS[t.status] || t.status), h('span', ago(t.updatedAt)))))));
  }
  function lookup() {
    const ref = h('input', { class: 'hb-field', placeholder: 'BS-XXXX', maxlength: 12, 'aria-label': 'Ticket code' }); const key = h('input', { class: 'hb-field', placeholder: 'Key (from the device that opened it)', maxlength: 64, 'aria-label': 'Ticket key' });
    const err = h('div', { class: 'hb-err', hidden: true });
    replace(body, h('div', { class: 'hb-scroll' }, h('form', { class: 'hb-form', onSubmit: async (e) => { e.preventDefault(); err.hidden = true; try { const r = await call('GET', '/api/support/tickets/' + encodeURIComponent(ref.value.trim().toUpperCase()) + (key.value.trim() ? '?key=' + encodeURIComponent(key.value.trim()) : '')); remember(r.ticket, key.value.trim() || null); openTicket = { ref: r.ticket.ref, key: key.value.trim() || null }; show('ticket'); } catch (x) { err.textContent = x.status === 401 ? 'That code needs its key, or the wallet that opened it signed in on the terminal.' : x.status === 404 ? 'No ticket with that code.' : x.message; err.hidden = false; } } },
      h('p', { class: 'hb-lead' }, 'Open a ticket from another device with its code and key. If your wallet opened it, signing in on the terminal is enough.'), ref, key, err,
      h('div', { class: 'hb-foot-row' }, h('button', { class: 'hb-link', type: 'button', onClick: () => show('tickets') }, '← Back'), h('button', { class: 'hb-btn primary', type: 'submit' }, 'Open')))));
    ref.focus();
  }
  async function renderTicket() {
    if (!openTicket) return show('tickets');
    const host = h('div', { class: 'hb-scroll' }, h('p', { class: 'hb-lead dim' }, 'Loading ' + openTicket.ref + '...'));
    const reply = h('textarea', { class: 'hb-input', rows: 1, placeholder: 'Reply to the team', maxlength: 4000, 'aria-label': 'Your reply' });
    reply.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } });
    reply.addEventListener('input', () => { reply.style.height = 'auto'; reply.style.height = Math.min(120, reply.scrollHeight) + 'px'; });
    const sendBtn = h('button', { class: 'hb-send', type: 'button', 'aria-label': 'Send reply', onClick: () => sendReply() }, h('svg', { viewBox: '0 0 24 24', width: '16', height: '16', 'aria-hidden': 'true', html: '<path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/>' }));
    const solveBtn = h('button', { class: 'hb-link', type: 'button', onClick: async () => { try { const r = await call('POST', '/api/support/tickets/' + openTicket.ref + '/solve', { key: openTicket.key }); remember(r.ticket, openTicket.key); load(); } catch (e) {} } }, 'Mark solved');
    replace(body, host, h('div', { class: 'hb-foot' }, h('div', { class: 'hb-composer' }, reply, sendBtn), h('div', { class: 'hb-foot-row' }, h('button', { class: 'hb-link', type: 'button', onClick: () => show('tickets') }, '← All tickets'), solveBtn)));
    let lastCount = -1;
    async function load() {
      let r;
      try { r = await call('GET', '/api/support/tickets/' + openTicket.ref + (openTicket.key ? '?key=' + encodeURIComponent(openTicket.key) : '')); }
      catch (e) { if (view === 'ticket') replace(host, h('div', { class: 'hb-err' }, e.status === 401 ? 'This ticket was opened on another device. Sign in on the terminal with the same wallet, or enter its key under "Have a code?".' : e.message)); return; }
      if (view !== 'ticket' || !openTicket || r.ticket.ref !== openTicket.ref) return;
      remember(r.ticket, openTicket.key);
      solveBtn.hidden = r.ticket.status === 'solved' || r.ticket.status === 'closed';
      if (r.messages.length === lastCount && host.querySelector('.hb-thread')) { host.querySelector('.hb-tstat em').className = 'st ' + r.ticket.status; host.querySelector('.hb-tstat em').textContent = STATUS[r.ticket.status]; return; }
      lastCount = r.messages.length;
      const th = h('div', { class: 'hb-thread static', 'aria-live': 'polite' }, r.messages.map((m) => h('div', { class: 'hb-msg ' + (m.sender === 'trader' ? 'me' : m.sender === 'system' ? 'sys' : 'them') },
        m.sender === 'trader' ? null : h('span', { class: 'hb-who' }, m.sender === 'agent' ? (m.author || 'Basis') + ' · team' : m.sender === 'ai' ? 'Assistant' : 'Note'), h('div', { class: 'hb-text' }, m.body), h('span', { class: 'hb-when' }, ago(m.ts)))));
      replace(host, h('div', { class: 'hb-thead' }, h('div', { class: 'hb-tstat' }, h('b', r.ticket.ref), h('em', { class: 'st ' + r.ticket.status }, STATUS[r.ticket.status] || r.ticket.status)), h('div', { class: 'hb-tsub' }, r.ticket.subject),
        openTicket.fresh ? h('div', { class: 'hb-note' }, 'Keep the code ', h('b', r.ticket.ref), '. This browser remembers it; from another device you need the code and the key, which only this browser has, or the wallet that opened it.') : null), th);
      openTicket.fresh = false; host.scrollTop = host.scrollHeight;
    }
    async function sendReply() {
      const text = reply.value.trim(); if (!text || busy) return; busy = true; reply.value = ''; reply.style.height = 'auto';
      try { await call('POST', '/api/support/tickets/' + openTicket.ref + '/messages', { key: openTicket.key, body: text }); lastCount = -1; await load(); } catch (e) { reply.value = text; }
      busy = false;
    }
    await load();
    clearInterval(pollTimer); pollTimer = setInterval(() => { if (!document.hidden && view === 'ticket') load(); }, 10000);
  }

  // ---------- unread badges (a cheap peek, read flags untouched) ----------
  function badges() {
    const n = state.tickets.reduce((s, t) => s + (t.unread || 0), 0);
    launch.querySelector('.hb-badge').hidden = !n; launch.querySelector('.hb-badge').textContent = n ? String(n) : '';
    tabTickets.querySelector('.hb-tbadge').hidden = !n;
  }
  async function peek() {
    const open = state.tickets.filter((t) => t.key && t.status !== 'closed').slice(0, 5);
    for (const t of open) { try { const r = await call('GET', '/api/support/tickets/' + t.ref + '?key=' + encodeURIComponent(t.key) + '&peek=1', undefined, false); Object.assign(t, { status: r.ticket.status, updatedAt: r.ticket.updatedAt, unread: r.ticket.unread, subject: r.ticket.subject }); } catch (e) {} }
    if (token()) { try { const r = await call('GET', '/api/support/tickets'); for (const t of r.tickets) { const i = state.tickets.findIndex((x) => x.ref === t.ref); if (i >= 0) Object.assign(state.tickets[i], { status: t.status, updatedAt: t.updatedAt, unread: t.unread }); else state.tickets.push({ ref: t.ref, key: null, subject: t.subject, status: t.status, updatedAt: t.updatedAt, unread: t.unread, mine: true }); } } catch (e) {} }
    save(); badges();
  }
  badges();
  if (state.tickets.length || token()) { setTimeout(peek, 1500); peekTimer = setInterval(() => { if (!document.hidden) peek(); }, 60000); }
})();
