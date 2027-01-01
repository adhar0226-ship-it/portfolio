/* =========================================================
   ALL PROJECTS PAGE - behaviour layer
   Same interaction language as the landing page:
   loader, cursor, particles, spotlight, reveal, magnetic,
   ripple, tilt + the browser-chrome status over each project.
   ========================================================= */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const TAU = Math.PI * 2;

  document.documentElement.classList.add('js');

  /* ---------- loader ---------- */
  (() => {
    const loader = $('#loader');
    if (!loader) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      loader.classList.add('hidden');
      document.documentElement.classList.add('ready');
      setTimeout(() => loader.remove(), 900);
    };
    window.addEventListener('load', () => setTimeout(finish, RM ? 60 : 650));
    setTimeout(finish, 4000);
  })();

  /* ---------- year ---------- */
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- particles ---------- */
  (() => {
    const canvas = $('#particles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const N = window.innerWidth < 700 ? 26 : 46;
    const parts = Array.from({ length: N }, () => ({
      x: Math.random(), y: Math.random(),
      r: 0.6 + Math.random() * 1.7,
      vx: (Math.random() - 0.5) * 0.00007,
      vy: -(0.00003 + Math.random() * 0.0001),
      a: 0.1 + Math.random() * 0.38,
      c: Math.random() > 0.72 ? '200,223,218' : '141,182,176'
    }));
    const ptr = { x: -9999, y: -9999 };
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { ptr.x = e.clientX; ptr.y = e.clientY; } }, { passive: true });

    let W = 0, H = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.width = Math.floor(window.innerWidth * dpr);
      H = canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        if (!RM) {
          p.x += p.vx; p.y += p.vy;
          if (p.y < -0.03) { p.y = 1.03; p.x = Math.random(); }
          if (p.x < -0.03) p.x = 1.03;
          if (p.x > 1.03) p.x = -0.03;
        }
        let px = p.x * W, py = p.y * H;
        if (!RM) {
          const dx = px - ptr.x * dpr, dy = py - ptr.y * dpr;
          const d2 = dx * dx + dy * dy;
          if (d2 < 15000 * dpr * dpr && d2 > 0.01) {
            const f = (1 - d2 / (15000 * dpr * dpr)) * 10 * dpr;
            const d = Math.sqrt(d2);
            px += (dx / d) * f; py += (dy / d) * f;
          }
        }
        ctx.beginPath();
        ctx.arc(px, py, p.r * dpr, 0, TAU);
        ctx.fillStyle = `rgba(${p.c},${p.a})`;
        ctx.fill();
      }
      if (!RM) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  })();

  /* ---------- custom cursor + mouse glow ---------- */
  if (FINE) {
    const dot = $('.cursor-dot'), ring = $('.cursor-ring'), glow = $('.mouse-glow');
    if (dot && ring && glow) {
      let mx = window.innerWidth / 2, my = window.innerHeight / 2;
      let rx = mx, ry = my, gx = mx, gy = my;
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        mx = e.clientX; my = e.clientY;
        dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`;
        document.body.classList.add('cursor-on');
      }, { passive: true });
      document.documentElement.addEventListener('mouseleave', () => document.body.classList.remove('cursor-on'));
      (function loop() {
        rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
        gx += (mx - gx) * 0.08; gy += (my - gy) * 0.08;
        ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
        glow.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%)`;
        requestAnimationFrame(loop);
      })();
      const HOVER = 'a, button, .project-card, .index-row, .skill-tab, .glass';
      document.addEventListener('pointerover', (e) => {
        const t = e.target.closest && e.target.closest(HOVER);
        ring.classList.toggle('hover', !!t);
        dot.classList.toggle('hover', !!t);
      });
    }
  }

  /* ---------- spotlight on surfaces ---------- */
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const c = e.target.closest && e.target.closest('.glass, .project-card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ---------- nav + mobile menu ---------- */
  (() => {
    const nav = $('#nav'), burger = $('#hamburger'), menu = $('#mobileMenu'), backdrop = $('#menuBackdrop');
    const setMenu = (open) => {
      if (!menu || !burger) return;
      menu.classList.toggle('open', open);
      if (backdrop) backdrop.classList.toggle('show', open);
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.setAttribute('aria-hidden', String(!open));
      document.body.classList.toggle('menu-open', open);
    };
    if (burger) burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
    if (backdrop) backdrop.addEventListener('click', () => setMenu(false));
    if (menu) $$('a', menu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
    const onScroll = () => { if (nav) nav.classList.toggle('scrolled', window.scrollY > 24); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  })();

  /* ---------- reveal on scroll ---------- */
  (() => {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window) || RM) { items.forEach((el) => el.classList.add('visible')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('visible');
        io.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
  })();

  /* ---------- magnetic buttons, tilt + ripple ---------- */
  if (FINE && !RM) {
    $$('.magnetic').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.2}px ${(e.clientY - r.top - r.height / 2) * 0.25}px`;
      });
      btn.addEventListener('mouseleave', () => { btn.style.translate = ''; });
    });
    $$('.project-card').forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const rx = ((e.clientY - r.top) / r.height - 0.5) * -5;
        const ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
        card.style.transform = `translateY(-6px) perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg)`;
      });
      card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });
  }
  $$('.btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const r = btn.getBoundingClientRect();
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      const size = Math.max(r.width, r.height);
      ripple.style.width = ripple.style.height = size + 'px';
      ripple.style.left = (e.clientX - r.left - size / 2) + 'px';
      ripple.style.top = (e.clientY - r.top - size / 2) + 'px';
      btn.appendChild(ripple);
      setTimeout(() => ripple.remove(), 700);
    });
  });

  /* ---------- cards: hover edge light + browser chrome ---------- */
  const cards = $$('.project-card');
  cards.forEach((card) => {
    const edge = document.createElement('i');
    edge.className = 'cx-edge';
    edge.setAttribute('aria-hidden', 'true');
    card.prepend(edge);

    const th = $('.project-thumb', card);
    const link = $('.project-actions a[href]', card);
    if (!th) return;
    let host = '', live = false;
    if (link) {
      try { host = new URL(link.href).host; live = true; } catch (_) { /* ignore */ }
    }
    if (!live) host = card.dataset.status === 'paused' ? 'paused - restarting soon' : 'in progress';

    const chrome = document.createElement('div');
    chrome.className = 'cx-chrome';
    chrome.setAttribute('aria-hidden', 'true');
    const dots = document.createElement('span');
    dots.className = 'cx-dots';
    dots.innerHTML = '<i></i><i></i><i></i>';
    const url = document.createElement('span');
    url.className = 'cx-url';
    url.textContent = host;
    chrome.append(dots, url);
    if (live || card.dataset.status === 'paused') {
      const stat = document.createElement('span');
      stat.className = 'cx-stat ' + (live ? 'live' : 'wip');
      const b = document.createElement('b');
      stat.append(b, document.createTextNode(live ? 'live' : 'paused'));
      chrome.append(stat);
    }
    th.append(chrome);
  });

  /* ---------- filters + quick index ---------- */
  const tabs = $$('.filter-tab');
  const applyFilter = (filter) => {
    tabs.forEach((t) => {
      const on = t.dataset.filter === filter;
      t.classList.toggle('active', on);
      t.setAttribute('aria-pressed', String(on));
    });
    let shown = 0;
    cards.forEach((card) => {
      const show = filter === 'all' || card.dataset.status === filter;
      card.hidden = !show;
      if (!show) { card.style.transform = ''; return; }
      shown++;
      card.classList.remove('visible');
      card.style.animationDelay = (Math.min(shown - 1, 2) * 0.07) + 's';
      void card.offsetWidth;
      card.classList.add('visible');
    });
  };
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => applyFilter(tab.dataset.filter || 'all'));
  });

  $$('.index-row').forEach((row) => {
    row.addEventListener('click', () => {
      const id = (row.getAttribute('href') || '').slice(1);
      const target = id && document.getElementById(id);
      if (target && target.hidden) applyFilter('all');
      if (target) target.classList.add('visible');
      row.blur();
    });
  });

  /* ---------- back to top ---------- */
  (() => {
    const btn = $('#toTop');
    if (!btn) return;
    const onScroll = () => btn.classList.toggle('show', window.scrollY > 480);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }));
  })();
})();
