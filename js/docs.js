// Docs: the sidebar follows the page, the table of contents follows the section, and the search box filters both.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const nav = $('#dnav'), art = $('#darticle'), toc = $('#tocList'); if (!nav || !art) return;
  const links = [...nav.querySelectorAll('.grp a')];
  const secs = [...art.querySelectorAll('.doc')];
  const headerH = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 56;

  // table of contents for the section in view
  let tocFor = null;
  function buildToc(sec) {
    if (!toc || tocFor === sec) return; tocFor = sec;
    const h2s = [...sec.querySelectorAll('h2')];
    toc.innerHTML = '<a href="#' + sec.id + '">' + (sec.querySelector('h1').dataset.title || sec.querySelector('h1').textContent) + '</a>' + h2s.map((h) => '<a class="sub" href="#' + h.id + '">' + h.textContent + '</a>').join('');
  }
  function spy() {
    const y = scrollY + headerH() + 80; let cur = secs[0];
    for (const s of secs) if (s.offsetTop <= y) cur = s;
    links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + cur.id));
    buildToc(cur);
    if (toc) { const hs = [cur, ...cur.querySelectorAll('h2')]; let h = hs[0]; for (const x of hs) if (x.offsetTop <= y) h = x; toc.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + h.id)); }
  }
  let t = false; addEventListener('scroll', () => { if (t) return; t = true; requestAnimationFrame(() => { spy(); t = false; }); }, { passive: true }); spy();

  // search: filter the sidebar and dim sections that do not match
  const q = $('#docSearch'); if (!q) return;
  const text = new Map(secs.map((s) => [s.id, s.textContent.toLowerCase()]));
  let nores = nav.querySelector('.nores'); if (!nores) { nores = document.createElement('div'); nores.className = 'nores'; nores.textContent = 'Nothing matches. Try a shorter word.'; nav.appendChild(nores); }
  function filter() {
    const v = q.value.trim().toLowerCase(); let hits = 0;
    links.forEach((a) => { const id = a.getAttribute('href').slice(1); const hit = !v || (text.get(id) || '').includes(v); a.classList.toggle('hide', !hit); if (hit) hits++; });
    nav.querySelectorAll('.grp').forEach((g) => g.classList.toggle('hide', ![...g.querySelectorAll('a')].some((a) => !a.classList.contains('hide'))));
    secs.forEach((s) => { s.style.display = !v || text.get(s.id).includes(v) ? '' : 'none'; });
    nores.classList.toggle('show', !!v && !hits);
  }
  q.addEventListener('input', filter);
  addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== q && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } if (e.key === 'Escape' && document.activeElement === q) { q.value = ''; filter(); q.blur(); } });
})();
