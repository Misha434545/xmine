'use strict';

// Mobile navigation
const navToggle = document.getElementById('navToggle');
const nav = document.getElementById('siteNav');
if (navToggle && nav) {
  navToggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
  });
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    nav.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  }));
}

// Scroll reveal (progressive enhancement)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const reveals = document.querySelectorAll('.reveal');
if (reduced || !('IntersectionObserver' in window)) {
  reveals.forEach(el => el.classList.add('in'));
} else {
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { threshold: .08, rootMargin: '0px 0px -30px 0px' });
  reveals.forEach(el => io.observe(el));
}

// Screenshot lightbox
const dialog = document.getElementById('lightbox');
const lbImg = document.getElementById('lightboxImg');
const closeBtn = document.getElementById('lightboxClose');
document.querySelectorAll('.shot').forEach(shot => {
  shot.setAttribute('tabindex', '0');
  shot.setAttribute('role', 'button');
  const open = () => {
    if (!dialog) return;
    lbImg.src = shot.dataset.src || shot.querySelector('img').src;
    lbImg.alt = shot.querySelector('img').alt;
    dialog.showModal();
  };
  shot.addEventListener('click', open);
  shot.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
});
if (dialog) {
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
}
