// Massif v2.1 "Mesa": the rendered landscape moves a little, the way Iceberg's does. Hero plate drifts with the cursor and
// sinks on scroll; the copy rises away; each photo band slides slowly against its frame.
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const far = document.getElementById('heroFar'), near = document.getElementById('heroNear'), stage = document.getElementById('heroStage'), header = document.getElementById('header');
  const bands = Array.from(document.querySelectorAll('.band .pl, .site-footer.night .pl'));
  let mx = 0, my = 0, tx = 0, ty = 0, lastY = -1;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  function frame() {
    requestAnimationFrame(frame);
    const y = scrollY, vh = innerHeight;
    if (header) header.classList.toggle('scrolled', y > 24);
    if (reduce) return;
    tx += (mx - tx) * 0.04; ty += (my - ty) * 0.04;
    if (y < vh * 1.2) {
      // two rendered planes: the near mesas slide more than the far wall, the way Iceberg's berg parts from its sky
      if (near) near.style.transform = 'translate3d(' + (-tx * 18).toFixed(1) + 'px, ' + (y * 0.26 - ty * 12).toFixed(1) + 'px, 0)';
      if (far) far.style.transform = 'translate3d(' + (-tx * 7).toFixed(1) + 'px, ' + (y * 0.16 - ty * 4).toFixed(1) + 'px, 0)';
    }
    if (stage && y < vh * 1.2) { const p = Math.min(1, y / vh); stage.style.transform = 'translate3d(0, ' + (y * 0.14).toFixed(1) + 'px, 0)'; stage.style.opacity = String(Math.max(0, 1 - p * 1.5)); }
    if (y !== lastY) {
      lastY = y;
      bands.forEach((el) => {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const c = (r.top + r.height / 2 - vh / 2) / vh;
        el.style.transform = 'translate3d(0, ' + (c * -70).toFixed(1) + 'px, 0)';
      });
    }
  }
  frame();
})();
