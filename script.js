/* =========================================================
   1. UTILITIES
   ========================================================= */
document.documentElement.classList.add('js');

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attrs = {}, parent) => {
  const e = document.createElementNS(SVGNS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};

// shared pointer position (used by particles)
const pointer = { x: -9999, y: -9999 };

// one rAF-throttled scroll/resize dispatcher
const scrollFns = [];
(() => {
  let ticking = false;
  const run = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; scrollFns.forEach(f => f()); });
  };
  window.addEventListener('scroll', run, { passive: true });
  window.addEventListener('resize', run);
})();

// true only while the wheel-inertia loop is driving the page; read by the particle field so it can
// drop to every-other-frame redraws for the length of the gesture and keep main-thread frames free
const scrollPerf = { wheel: false };

/* =========================================================
   2. LOADING SCREEN
   ========================================================= */
(() => {
  const loader = $('#loader');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    loader.classList.add('hidden');
    document.documentElement.classList.add('ready');
    window.dispatchEvent(new Event('portfolio:ready'));
  };
  window.addEventListener('load', () => setTimeout(finish, 1100));
  setTimeout(finish, 6000); // safety net if a slow asset delays "load"
})();

/* =========================================================
   3. CUSTOM CURSOR + MOUSE GLOW
   ========================================================= */
if (!isTouch) {
  const dot = $('.cursor-dot');
  const ring = $('.cursor-ring');
  const glow = $('.mouse-glow');
  let mx = window.innerWidth / 2, my = window.innerHeight / 2;
  let rx = mx, ry = my, gx = mx, gy = my, raf = 0;

  // The easing loop only runs while the ring / glow still have to catch up with the pointer.
  // Once they settle it parks itself, so an idle page costs zero cursor frames per second.
  const loop = () => {
    raf = 0;
    rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
    gx += (mx - gx) * 0.08; gy += (my - gy) * 0.08;
    const done = Math.abs(mx - rx) < 0.05 && Math.abs(my - ry) < 0.05 && Math.abs(mx - gx) < 0.1 && Math.abs(my - gy) < 0.1;
    if (done) { rx = mx; ry = my; gx = mx; gy = my; }
    ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
    glow.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%)`;
    if (!done) raf = requestAnimationFrame(loop);
  };

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX; my = e.clientY;
    pointer.x = mx; pointer.y = my;
    dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`;
    document.body.classList.add('cursor-on');
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => document.body.classList.remove('cursor-on'));

  // hover state for interactive elements (delegated, so dynamic nodes work too)
  const HOVER_SEL = 'a, button, input, textarea, .fruit, .insp-item, .gallery-item, .service-card, .skill-card, .blog-card, .award-card, .cert-card, .soft-skill, .testi-card, .contact-item, .skill-tab, .map-wrap, .rd-hit';
  document.addEventListener('pointerover', (e) => {
    const on = !!(e.target.closest && e.target.closest(HOVER_SEL));
    dot.classList.toggle('hover', on);
    ring.classList.toggle('hover', on);
  }, { passive: true });
}

/* spotlight position on surfaces (one coalesced write per frame, cached rect) */
(() => {
  const SPOT = '.glass, .award-card, .blog-card';
  let cur = null, rect = null, qx = 0, qy = 0, has = false, raf = 0;
  const flush = () => {
    raf = 0;
    if (!cur || !has) return;
    if (!rect) rect = cur.getBoundingClientRect();
    cur.style.setProperty('--mx', (qx - rect.left) + 'px');
    cur.style.setProperty('--my', (qy - rect.top) + 'px');
  };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const c = e.target.closest && e.target.closest(SPOT);
    if (!c) { cur = null; has = false; return; }
    if (c !== cur) { cur = c; rect = null; }
    qx = e.clientX; qy = e.clientY; has = true;
    if (!raf) raf = requestAnimationFrame(flush);
  }, { passive: true });
  scrollFns.push(() => { rect = null; });
})();

/* =========================================================
   4. PARTICLES (Canvas) - drift away from the cursor
   (batched drawing: a handful of fills / strokes per frame instead of one per dot and per link)
   ========================================================= */
(() => {
  const canvas = $('#particles');
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, raf = 0, running = false;
  const particles = [];
  const COUNT = window.innerWidth < 768 ? 36 : 80;
  const TAU = Math.PI * 2;
  const LINK2 = 13000;

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  let rz = 0;
  window.addEventListener('resize', () => {
    if (rz) return;
    rz = requestAnimationFrame(() => { rz = 0; resize(); });
  });
  resize();

  for (let i = 0; i < COUNT; i++) {
    const a = Math.random() * 0.5 + 0.2;
    particles.push({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 1.6 + 0.4,
      fill: 'rgba(200, 205, 207, ' + (Math.round(a * 20) / 20) + ')'
    });
  }

  const buckets = [[], [], [], [], [], []];
  let half = false;
  function draw() {
    raf = 0;
    if (!running) return;
    // during the wheel-inertia gesture the slow drifting field redraws on alternate frames only;
    // nobody can see a 0.2px/frame drift at 30fps, and it frees the main thread at the exact moment it matters
    if (scrollPerf.wheel && (half = !half)) { raf = requestAnimationFrame(draw); return; }
    ctx.clearRect(0, 0, w, h);
    const n = particles.length;

    for (let i = 0; i < n; i++) {
      const p = particles[i];
      if (!isTouch) {
        const dx = p.x - pointer.x, dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14400 && d2 > 1) {
          const d = Math.sqrt(d2);
          p.x += (dx / d) * 0.9; p.y += (dy / d) * 0.9;
        }
      }
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
    }

    // dots: grouped by colour so each distinct alpha is one fill call
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const p = particles[i];
      let g = groups.get(p.fill);
      if (!g) { g = []; groups.set(p.fill, g); }
      g.push(p);
    }
    groups.forEach((g, fill) => {
      ctx.beginPath();
      for (let i = 0; i < g.length; i++) {
        const p = g[i];
        ctx.moveTo(p.x + p.r, p.y);
        ctx.arc(p.x, p.y, p.r, 0, TAU);
      }
      ctx.fillStyle = fill;
      ctx.fill();
    });

    // links: six alpha steps, one stroke per step instead of one stroke per pair
    for (let k = 0; k < 6; k++) buckets[k].length = 0;
    for (let i = 0; i < n; i++) {
      const a = particles[i];
      for (let j = i + 1; j < n; j++) {
        const b = particles[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < LINK2) {
          const k = Math.min(5, (6 * (1 - d2 / LINK2)) | 0);
          buckets[k].push(a.x, a.y, b.x, b.y);
        }
      }
    }
    ctx.lineWidth = 0.6;
    for (let k = 0; k < 6; k++) {
      const b = buckets[k];
      if (!b.length) continue;
      ctx.beginPath();
      for (let q = 0; q < b.length; q += 4) { ctx.moveTo(b[q], b[q + 1]); ctx.lineTo(b[q + 2], b[q + 3]); }
      ctx.strokeStyle = 'rgba(141, 182, 176, ' + (0.12 * ((k + 0.5) / 6)).toFixed(4) + ')';
      ctx.stroke();
    }
    raf = requestAnimationFrame(draw);
  }

  const start = () => { if (running || reduceMotion) return; running = true; if (!raf) raf = requestAnimationFrame(draw); };
  const stop = () => { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  if (!document.hidden) start();
})();

/* =========================================================
   5. TYPING ANIMATION (starts when the loader leaves)
   ========================================================= */
(() => {
  const roles = ['Perfectionist', 'Web Developer', 'AI Integrator', 'Problem Solver', 'Fast Learner', 'Builder of Dreams'];
  const el = $('#typing');
  let roleIdx = 0, charIdx = 0, deleting = false;

  function tick() {
    const role = roles[roleIdx];
    el.textContent = role.substring(0, charIdx);
    if (!deleting) {
      charIdx++;
      if (charIdx > role.length) { deleting = true; setTimeout(tick, 1600); return; }
      setTimeout(tick, 70 + Math.random() * 50);
    } else {
      charIdx--;
      if (charIdx < 0) { deleting = false; roleIdx = (roleIdx + 1) % roles.length; setTimeout(tick, 400); return; }
      setTimeout(tick, 35);
    }
  }
  window.addEventListener('portfolio:ready', () => setTimeout(tick, 500), { once: true });
})();

/* =========================================================
   6. NAVIGATION - hide on scroll, active section, mobile menu
   ========================================================= */
const navState = { current: 'home' };
(() => {
  const nav = $('#nav');
  const links = $$('.nav-links a');
  const hamburger = $('#hamburger');
  const mobileMenu = $('#mobileMenu');
  const bar = $('#scrollBar');
  const sections = $$('header.hero, section[id]');
  const navIds = new Set(links.map(a => a.getAttribute('href').slice(1)));

  const backdrop = document.createElement('div');
  backdrop.className = 'menu-backdrop';
  document.body.appendChild(backdrop);

  const setMenu = (open) => {
    hamburger.classList.toggle('open', open);
    mobileMenu.classList.toggle('open', open);
    backdrop.classList.toggle('show', open);
    document.body.classList.toggle('menu-open', open);
    hamburger.setAttribute('aria-expanded', open);
    hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mobileMenu.setAttribute('aria-hidden', !open);
    mobileMenu.inert = !open;
    if (open) nav.classList.remove('hidden');
  };
  setMenu(false);
  hamburger.addEventListener('click', () => setMenu(!hamburger.classList.contains('open')));
  backdrop.addEventListener('click', () => setMenu(false));
  mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  window.matchMedia('(min-width: 960px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });

  // Section offsets are measured once per layout change and kept in document space, so a scroll
  // frame only does arithmetic + class toggles that actually changed (no getBoundingClientRect).
  const tops = new Float64Array(sections.length);
  let layoutH = 0, viewH = window.innerHeight, geomValid = false;
  const measure = () => {
    const sy = window.scrollY;
    for (let i = 0; i < sections.length; i++) tops[i] = sections[i].getBoundingClientRect().top + sy;
    geomValid = true;
  };
  const invalidate = () => { geomValid = false; layoutH = 0; };
  window.addEventListener('resize', invalidate);
  window.addEventListener('load', invalidate);
  window.addEventListener('portfolio:ready', invalidate);
  if ('ResizeObserver' in window) new ResizeObserver(invalidate).observe(document.body);

  let lastY = window.scrollY, lastHidden = null, lastScrolled = null, lastBar = '', lastActive = '';
  const first = sections[0].id, lastId = sections[sections.length - 1].id;
  scrollFns.push(() => {
    const y = window.scrollY;
    const menuOpen = hamburger.classList.contains('open');
    let hidden = lastHidden === true;
    if (y > 200 && !menuOpen) {
      if (y > lastY + 4) hidden = true;
      else if (y < lastY - 4) hidden = false;
    } else hidden = false;
    if (hidden !== lastHidden) { nav.classList.toggle('hidden', hidden); lastHidden = hidden; }
    const scrolled = y > 30;
    if (scrolled !== lastScrolled) { nav.classList.toggle('scrolled', scrolled); lastScrolled = scrolled; }
    lastY = y;

    if (!geomValid) {
      layoutH = document.documentElement.scrollHeight; viewH = window.innerHeight;
      measure();
    }
    const max = layoutH - viewH;
    const prog = max > 0 ? clamp(y / max, 0, 1) : 0;
    const barT = 'scaleX(' + Math.round(prog * 10000) / 10000 + ')';
    if (barT !== lastBar) { bar.style.transform = barT; lastBar = barT; }

    // active section
    const line = viewH / 3;
    let cur = first, navCur = first;
    for (let i = 0; i < sections.length; i++) {
      if (tops[i] - y <= line) {
        const id = sections[i].id;
        cur = id;
        if (navIds.has(id)) navCur = id;
      }
    }
    if (viewH + y >= layoutH - 4) {
      cur = lastId;
      navCur = 'contact';
    }
    navState.current = cur;
    if (navCur !== lastActive) {
      lastActive = navCur;
      links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + navCur));
    }
  });
  scrollFns.forEach(f => f());
})();

/* =========================================================
   7. SCROLL REVEAL (starts after the loader)
   ========================================================= */
(() => {
  const start = () => {
    const items = $$('.reveal, .timeline-item');
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    items.forEach(i => io.observe(i));
  };
  window.addEventListener('portfolio:ready', start, { once: true });
})();

/* =========================================================
   8. SKILL CIRCLE PROGRESS (animate on view)
   ========================================================= */
(() => {
  const circles = $$('.skill-circle .fill');
  const C = 2 * Math.PI * 56;
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const fill = e.target;
      const pct = parseInt(fill.getAttribute('data-pct'), 10);
      const offset = C - (pct / 100) * C;
      fill.style.strokeDashoffset = C;
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.strokeDashoffset = offset; }));
      const num = fill.closest('.skill-circle').querySelector('.pct');
      const dur = 1400, start = performance.now();
      function step(now) {
        const t = Math.min((now - start) / dur, 1);
        num.textContent = Math.round(pct * (1 - Math.pow(1 - t, 3))) + '%';
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
      io.unobserve(fill);
    });
  }, { threshold: 0.4 });
  circles.forEach(c => io.observe(c));
})();

/* =========================================================
   9. COUNTER ANIMATION
   ========================================================= */
(() => {
  const counters = $$('.counter');
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const target = parseInt(el.dataset.target, 10);
      const dur = 1600, start = performance.now();
      function step(now) {
        const t = Math.min((now - start) / dur, 1);
        el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3))) + (target === 100 ? '%' : '+');
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
      io.unobserve(el);
    });
  }, { threshold: 0.4 });
  counters.forEach(c => io.observe(c));
})();

/* =========================================================
   10. SKILL TABS + INTERACTIVE RADAR (SVG)
   ========================================================= */
(() => {
  const host = $('#skillsRadar');
  const layout = $('.skills-layout');
  const tabs = $$('.skill-tab');
  let cat = 'tech';
  let inView = false;

  const lines = (name) => {
    const w = name.split(' ');
    if (name.length <= 12 || w.length < 2) return [name];
    const h = Math.ceil(w.length / 2);
    return [w.slice(0, h).join(' '), w.slice(h).join(' ')];
  };
  const groupCards = (c) => { const g = $(`[data-group="${c}"]`); return g ? $$('.skill-card', g) : []; };

  function highlight(i) {
    $$('.rd-dot, .rd-lab', host).forEach(e => e.classList.toggle('on', +e.dataset.i === i));
    const cards = groupCards(cat);
    cards.forEach((c, k) => c.classList.toggle('linked', k === i));
    const k = $('.rd-k', host), v = $('.rd-v', host);
    if (!k) return;
    if (i < 0) { k.textContent = isTouch ? 'Tap a point' : 'Hover a point'; v.textContent = ''; return; }
    k.textContent = $('.skill-name', cards[i]).textContent;
    v.textContent = cards[i].querySelector('.fill').dataset.pct + '%';
  }

  function build() {
    const cards = groupCards(cat);
    layout.classList.toggle('no-radar', !cards.length);
    if (!cards.length) { host.innerHTML = ''; return; }

    const W = 420, H = 340, cx = 210, cy = 168, R = 108, n = cards.length;
    const pt = (i, r) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / n;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    };
    const fmt = (p) => p.map(v => v.toFixed(1)).join(',');
    const rings = [.25, .5, .75, 1].map(k =>
      `<polygon class="rd-ring${k === 1 ? ' outer' : ''}" points="${cards.map((_, i) => fmt(pt(i, R * k))).join(' ')}"/>`).join('');
    const axes = cards.map((_, i) => { const p = pt(i, R); return `<line class="rd-axis" x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}"/>`; }).join('');
    const vals = cards.map(c => +c.querySelector('.fill').dataset.pct);
    const area = `<polygon class="rd-area" points="${vals.map((v, i) => fmt(pt(i, R * v / 100))).join(' ')}"/>`;
    const dots = vals.map((v, i) => {
      const p = pt(i, R * v / 100);
      return `<circle class="rd-dot" data-i="${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4"/>` +
             `<circle class="rd-hit" data-i="${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="16"/>`;
    }).join('');
    const labels = cards.map((c, i) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / n;
      const p = pt(i, R + 22);
      const cos = Math.cos(a);
      const anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
      const ls = lines($('.skill-name', c).textContent);
      const y0 = p[1] - (ls.length - 1) * 6 + 4;
      const spans = ls.map((t, k) => `<tspan x="${p[0].toFixed(1)}" dy="${k ? 13 : 0}">${t.replace(/&/g, '&amp;')}</tspan>`).join('');
      return `<text class="rd-lab" data-i="${i}" x="${p[0].toFixed(1)}" y="${y0.toFixed(1)}" text-anchor="${anchor}">${spans}</text>`;
    }).join('');

    host.innerHTML =
      `<svg class="rd" viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar chart of ${cards.length} skills">` +
      rings + axes + `<g class="rd-data">${area}${dots}</g>` + labels + `</svg>` +
      `<figcaption class="rd-cap"><span class="rd-k"></span><span class="rd-v"></span></figcaption>`;
    highlight(-1);
    const svg = $('.rd', host);
    if (inView) requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add('in')));
  }

  host.addEventListener('pointerover', (e) => {
    const h = e.target.closest && e.target.closest('.rd-hit');
    if (h) highlight(+h.dataset.i);
  });
  host.addEventListener('pointerout', (e) => {
    if (e.target.closest && e.target.closest('.rd-hit')) highlight(-1);
  });

  // cards drive the radar too
  $$('.skill-card').forEach(card => {
    card.addEventListener('pointerenter', () => {
      const g = card.closest('[data-group]');
      if (!g || g.dataset.group !== cat) return;
      highlight($$('.skill-card', g).indexOf(card));
    });
    card.addEventListener('pointerleave', () => highlight(-1));
  });

  tabs.forEach(tab => {
    tab.setAttribute('aria-pressed', tab.classList.contains('active'));
    tab.addEventListener('click', () => {
      tabs.forEach(t => { t.classList.remove('active'); t.setAttribute('aria-pressed', 'false'); });
      tab.classList.add('active');
      tab.setAttribute('aria-pressed', 'true');
      cat = tab.dataset.cat;
      $$('[data-group]').forEach(g => { g.style.display = g.dataset.group === cat ? '' : 'none'; });
      build();
    });
  });

  new IntersectionObserver((entries, io) => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      inView = true;
      const svg = $('.rd', host);
      if (svg) requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add('in')));
      io.disconnect();
    });
  }, { threshold: 0.25 }).observe(host);

  build();
})();

/* =========================================================
   11. 3D TILT on cards
   ========================================================= */
if (!isTouch && !reduceMotion) {
  $$('.service-card, .skill-card, .award-card, .blog-card').forEach(card => {
    let r = null, raf = 0, px = 0, py = 0, has = false;
    card.addEventListener('mouseenter', () => { r = null; });
    card.addEventListener('mousemove', (e) => {
      px = e.clientX; py = e.clientY; has = true;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0; if (!has) return;
        if (!r) r = card.getBoundingClientRect();
        const x = px - r.left, y = py - r.top;
        const rx = ((y / r.height) - 0.5) * -6;
        const ry = ((x / r.width) - 0.5) * 6;
        card.style.transform = `translateY(-6px) perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg)`;
      });
    }, { passive: true });
    card.addEventListener('mouseleave', () => { has = false; card.style.transform = ''; });
    scrollFns.push(() => { r = null; });
  });
}

/* =========================================================
   12. MAGNETIC BUTTONS (uses the `translate` property so it never fights other transforms)
   ========================================================= */
if (!isTouch && !reduceMotion) {
  $$('.magnetic').forEach(btn => {
    let r = null, raf = 0, px = 0, py = 0, has = false;
    btn.addEventListener('mouseenter', () => { r = null; });
    btn.addEventListener('mousemove', (e) => {
      px = e.clientX; py = e.clientY; has = true;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0; if (!has) return;
        if (!r) r = btn.getBoundingClientRect();
        const x = px - r.left - r.width / 2;
        const y = py - r.top - r.height / 2;
        btn.style.translate = `${x * 0.2}px ${y * 0.25}px`;
      });
    }, { passive: true });
    btn.addEventListener('mouseleave', () => { has = false; btn.style.translate = ''; });
    scrollFns.push(() => { r = null; });
  });
}

/* =========================================================
   13. RIPPLE EFFECT on .btn
   ========================================================= */
$$('.btn').forEach(btn => {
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

/* =========================================================
   14. TESTIMONIALS CAROUSEL (inactive while the section is commented out)
   ========================================================= */
(() => {
  const track = $('#testiTrack');
  const prev = $('#testiPrev');
  const next = $('#testiNext');
  if (!track) return;
  let offset = 0;
  const cards = $$('.testi-card', track);
  function step(dir) {
    const card = cards[0];
    const w = card.offsetWidth + 24;
    const visible = Math.max(1, Math.floor(track.parentElement.offsetWidth / w));
    const max = Math.max(0, cards.length - visible);
    offset = Math.max(0, Math.min(max, offset + dir));
    track.style.transform = `translateX(${-offset * w}px)`;
  }
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  window.addEventListener('resize', () => { offset = 0; track.style.transform = 'translateX(0)'; });
})();

/* =========================================================
   15. BACK TO TOP
   ========================================================= */
(() => {
  const btn = $('#toTop');
  scrollFns.push(() => btn.classList.toggle('show', window.scrollY > 600));
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
})();

/* 16. CONTACT FORM: handled by contact.js */


/* =========================================================
   18. PARALLAX (subtle) - uses `translate` so reveal/animations are untouched
   (eases only while the pointer has actually moved, then parks)
   ========================================================= */
(() => {
  if (isTouch || reduceMotion) return;
  const portrait = $('#portraitWrap');
  const blobs = $$('.bg-blob');
  let mx = 0, my = 0, fx = 0, fy = 0, raf = 0;
  const loop = () => {
    raf = 0;
    fx += (mx - fx) * 0.06;
    fy += (my - fy) * 0.06;
    const done = Math.abs(mx - fx) < 0.004 && Math.abs(my - fy) < 0.004;
    if (done) { fx = mx; fy = my; }
    if (portrait) portrait.style.translate = `${fx * 12}px ${fy * 12}px`;
    for (let i = 0; i < blobs.length; i++) { const k = (i + 1) * 8; blobs[i].style.translate = `${fx * k}px ${fy * k}px`; }
    if (!done) raf = requestAnimationFrame(loop);
  };
  window.addEventListener('mousemove', (e) => {
    mx = (e.clientX / window.innerWidth - 0.5) * 2;
    my = (e.clientY / window.innerHeight - 0.5) * 2;
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
})();

/* =========================================================
   19. FOOTER YEAR
   ========================================================= */
$('#year').textContent = new Date().getFullYear();

/* =========================================================
   21. HERO HUD (interactive SVG viewfinder over the portrait)
   ========================================================= */
(() => {
  const hud = $('#hud'), host = $('#portrait');
  if (!hud || !host) return;
  const corners = $$('.hud-corners path', hud);
  const minor = $('.rt-minor', hud), major = $('.rt-major', hud), mark = $('.rt-mark', hud);
  const hv = $('.hv', hud), hh = $('.hh', hud), hc = $('.hc', hud), hd = $('.hd', hud);
  const read = $('.hud-read', hud);
  let w = 0, h = 0, x = 0, y = 0;

  function place(px, py) {
    x = clamp(px, 0, w); y = clamp(py, 0, h);
    hv.setAttribute('x1', x); hv.setAttribute('x2', x); hv.setAttribute('y1', 0); hv.setAttribute('y2', h);
    hh.setAttribute('y1', y); hh.setAttribute('y2', y); hh.setAttribute('x1', 0); hh.setAttribute('x2', w);
    hc.setAttribute('cx', x); hc.setAttribute('cy', y);
    hd.setAttribute('cx', x); hd.setAttribute('cy', y);
    mark.setAttribute('d', `M${x - 4} 0 L${x + 4} 0 L${x} 7 Z M0 ${y - 4} L0 ${y + 4} L7 ${y} Z`);
    read.textContent = `X ${String(Math.round(x)).padStart(3, '0')}  Y ${String(Math.round(y)).padStart(3, '0')}`;
  }

  function draw() {
    const r = host.getBoundingClientRect();
    w = r.width; h = r.height;
    if (!w || !h) return;
    hud.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const p = 14, l = 22;
    const ds = [
      `M${p} ${p + l} V${p} H${p + l}`,
      `M${w - p - l} ${p} H${w - p} V${p + l}`,
      `M${p} ${h - p - l} V${h - p} H${p + l}`,
      `M${w - p - l} ${h - p} H${w - p} V${h - p - l}`
    ];
    corners.forEach((c, i) => c.setAttribute('d', ds[i]));
    let mi = '', ma = '';
    for (let i = 0; i * 10 <= w; i++) { const v = i * 10; if (i % 5 === 0) ma += `M${v} 0 V9 `; else mi += `M${v} 0 V4 `; }
    for (let i = 0; i * 10 <= h; i++) { const v = i * 10; if (i % 5 === 0) ma += `M0 ${v} H9 `; else mi += `M0 ${v} H4 `; }
    minor.setAttribute('d', mi); major.setAttribute('d', ma);
    read.setAttribute('x', p + 4); read.setAttribute('y', h - p - 8);
    place(w / 2, h / 2);
  }
  let rect = null, qx = 0, qy = 0, has = false, raf = 0;
  draw();
  if ('ResizeObserver' in window) new ResizeObserver(() => { rect = null; draw(); }).observe(host);
  else window.addEventListener('resize', () => { rect = null; draw(); });
  scrollFns.push(() => { rect = null; });

  const flush = () => {
    raf = 0;
    if (!has) return;
    if (!rect) rect = host.getBoundingClientRect();
    hud.classList.add('active');
    place(qx - rect.left, qy - rect.top);
  };
  // one HUD move per frame, measured from a cached box instead of re-measuring per event
  const move = (e) => {
    qx = e.clientX; qy = e.clientY; has = true;
    if (!raf) raf = requestAnimationFrame(flush);
  };
  host.addEventListener('pointermove', move, { passive: true });
  host.addEventListener('pointerdown', move, { passive: true });
  host.addEventListener('pointerleave', () => { has = false; hud.classList.remove('active'); });
  host.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') hud.classList.remove('active'); });
})();

/* =========================================================
   22. HERO NAME - letters react to the cursor
   ========================================================= */
(() => {
  if (isTouch || reduceMotion) return;
  const name = $('#heroName');
  if (!name) return;
  const chars = $$('.char', name);
  const last = new Array(chars.length).fill(-1);
  let centers = null, px = 0, py = 0, raf = 0;

  // letter centres are cached: re-measured after scroll / resize, never inside pointermove
  const measure = () => {
    centers = chars.map(c => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  };
  const flush = () => {
    raf = 0;
    if (!centers) measure();
    for (let i = 0; i < chars.length; i++) {
      const c = centers[i];
      const d = Math.hypot(px - c[0], py - c[1]);
      const k = clamp(1 - d / 120, 0, 1).toFixed(3);
      if (k !== last[i]) { chars[i].style.setProperty('--k', k); last[i] = k; }
    }
  };
  name.addEventListener('pointermove', (e) => {
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(flush);
  }, { passive: true });
  name.addEventListener('pointerleave', () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    chars.forEach((c, i) => { if (last[i] !== 0) { c.style.setProperty('--k', 0); last[i] = 0; } });
  });
  scrollFns.push(() => { centers = null; });
})();

/* =========================================================
   23. TIMELINE - SVG line draws with scroll, dots light up
   ========================================================= */
(() => {
  const wrap = $('.timeline-wrap');
  if (!wrap) return;
  const items = $$('.timeline-item', wrap);
  const svg = svgEl('svg', { class: 'tl-svg', 'aria-hidden': 'true' }, wrap);
  svgEl('line', { class: 'tl-base', x1: 12, x2: 12, y1: 0, y2: '100%' }, svg);
  // soft glow as a wider translucent stroke (cheaper than an SVG drop-shadow filter that re-rasterises every frame)
  const glow = svgEl('line', { class: 'tl-glow', x1: 12, x2: 12, y1: 0, y2: '100%', pathLength: 1 }, svg);
  const prog = svgEl('line', { class: 'tl-prog', x1: 12, x2: 12, y1: 0, y2: '100%', pathLength: 1 }, svg);
  const head = svgEl('circle', { class: 'tl-head', cx: 12, cy: 0, r: 5 }, svg);

  // geometry is cached in document space; only invalidated when the layout really changes
  let top = 0, height = 0, dots = [], reached = [], valid = false, lastDash = -1;
  const measure = () => {
    const sy = window.scrollY;
    const r = wrap.getBoundingClientRect();
    top = r.top + sy; height = r.height;
    dots = items.map(it => { const d = $('.dot', it).getBoundingClientRect(); return d.top + sy + 9; });
    reached = items.map(it => it.classList.contains('reached'));
    valid = true;
  };
  const update = () => {
    if (!valid) measure();
    if (!height) return;
    const y = window.scrollY, line = window.innerHeight * 0.55;
    const p = clamp((line - (top - y)) / height, 0, 1);
    if (Math.abs(p - lastDash) > 0.0002) {
      lastDash = p;
      const off = 1 - p;
      prog.style.strokeDashoffset = off;
      glow.style.strokeDashoffset = off;
      head.setAttribute('cy', (p * height).toFixed(1));
    }
    for (let i = 0; i < items.length; i++) {
      const on = dots[i] < line + y;
      if (on !== reached[i]) { items[i].classList.toggle('reached', on); reached[i] = on; }
    }
  };
  const invalidate = () => { valid = false; };
  window.addEventListener('resize', invalidate);
  window.addEventListener('portfolio:ready', invalidate);
  if ('ResizeObserver' in window) new ResizeObserver(() => { invalidate(); update(); }).observe(wrap);
  scrollFns.push(update);
  update();
})();

/* =========================================================
   24. SECTION RAIL (interactive SVG index)
   ========================================================= */
(() => {
  const rail = $('#rail');
  if (!rail) return;
  const defs = [
    ['home', 'Home'], ['projects', 'Work'], ['about', 'About'], ['skills', 'Skills'], ['timeline', 'Journey'],
    ['services', 'Services'], ['certifications', 'Certs'], ['awards', 'Awards'], ['blog', 'Blog'],
    ['gallery', 'Gallery'], ['contact', 'Contact']
  ].filter(d => document.getElementById(d[0]));
  const n = defs.length, gap = 26, W = 110, x = 100, H = (n - 1) * gap + 16;
  const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, rail);
  svgEl('line', { class: 'rail-base', x1: x, x2: x, y1: 8, y2: H - 8 }, svg);
  const prog = svgEl('line', { class: 'rail-prog', x1: x, x2: x, y1: 8, y2: H - 8, pathLength: 1 }, svg);
  const items = defs.map(([id, label], i) => {
    const cy = 8 + i * gap;
    const a = svgEl('a', { class: 'rail-i', href: '#' + id, 'aria-label': label }, svg);
    svgEl('rect', { x: 0, y: cy - 13, width: W, height: 26, fill: 'transparent' }, a);
    const t = svgEl('text', { class: 'rail-t', x: x - 12, y: cy + 3.5, 'text-anchor': 'end' }, a);
    t.textContent = label;
    svgEl('circle', { cx: x, cy, r: 4 }, a);
    return { id, a };
  });
  const update = () => {
    const idx = Math.max(0, items.findIndex(i => i.id === navState.current));
    items.forEach((it, k) => {
      it.a.classList.toggle('active', k === idx);
      if (k === idx) it.a.setAttribute('aria-current', 'true'); else it.a.removeAttribute('aria-current');
    });
    prog.style.strokeDashoffset = 1 - (n > 1 ? idx / (n - 1) : 0);
  };
  scrollFns.push(update);
  update();
})();

/* =========================================================
   25. CONTACT RADAR - live IST clock, real sweep, interference, click to ping
   ========================================================= */
(() => {
  const wrap = $('#mapWrap'), svg = $('#radar'), pings = $('#radarPings');
  const clock = $('#mapClock'), status = $('#mapStatus');
  if (!wrap || !svg) return;

  /* ---- clock + availability (unchanged behaviour) ---- */
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
  const tick = () => {
    if (document.hidden) return;
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value]));
    const hour = parseInt(p.hour, 10) % 24;
    clock.textContent = `${p.hour}:${p.minute}:${p.second}`;
    const open = p.weekday !== 'Sun' && hour >= 8 && hour < 20;
    status.classList.toggle('on', open);
    status.textContent = open ? 'Online now' : 'Away - back 8 AM IST, Mon-Sat';
  };
  let clockOn = true;
  tick();
  setInterval(() => { if (clockOn) tick(); }, 1000);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => { clockOn = es[0].isIntersecting; if (clockOn) tick(); }, { threshold: 0.01 }).observe(wrap);
  }

  /* ---- click / tap to ping ---- */
  const ping = (e) => {
    if (reduceMotion) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = pt.matrixTransform(m.inverse());
    const c = svgEl('circle', { class: 'ping', cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 4 }, pings);
    c.style.transformOrigin = `${p.x}px ${p.y}px`;
    c.addEventListener('animationend', () => c.remove());
  };
  wrap.addEventListener('pointerdown', ping);

  /* ---- scope engine ---- */
  const beam = $('#radarBeam'), scope = $('#radarScope');
  const blipsG = $('#radarBlips'), fx = $('#radarFx');
  const CX = 200, CY = 100, R = 150, BEAM_AT = 340, SPEED = 72; // deg/s -> 5s per revolution
  const rnd = (a, b) => a + Math.random() * (b - a);

  // bearing ticks around the outer ring
  let td = '';
  for (let a = 0; a < 360; a += 5) {
    const rr = R - (a % 30 === 0 ? 9 : 4), rad = (a - 90) * Math.PI / 180;
    td += `M${(CX + Math.cos(rad) * R).toFixed(1)} ${(CY + Math.sin(rad) * R).toFixed(1)}L${(CX + Math.cos(rad) * rr).toFixed(1)} ${(CY + Math.sin(rad) * rr).toFixed(1)}`;
  }
  svgEl('path', { d: td }, svgEl('g', { class: 'radar-ticks' }, scope));

  // visible region of the viewBox (the svg uses "slice")
  let vis = { x0: 0, x1: 400, y0: 0, y1: 200 };
  const measure = () => {
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.max(r.width / 400, r.height / 200);
    wrap.style.setProperty('--rs', (R * 2 * s).toFixed(1) + 'px');
    const hw = r.width / s / 2, hh = r.height / s / 2;
    vis = { x0: CX - hw, x1: CX + hw, y0: CY - hh, y1: CY + hh };
  };
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(wrap);
  else window.addEventListener('resize', measure);

  // contacts: only visible after the beam passes, then decay like phosphor
  const blips = Array.from({ length: 6 }, () => {
    const g = svgEl('g', { class: 'radar-blip' }, blipsG);
    const halo = svgEl('circle', { class: 'halo', r: 3 }, g);
    const core = svgEl('circle', { class: 'core', r: 2.2 }, g);
    return { g, halo, core, b: 0, since: 999, moved: false, op: -1, r: 0 };
  });
  const place = (bl, bearing) => {
    for (let k = 0; k < 10; k++) {
      const b = bearing == null ? rnd(0, 360) : bearing;
      const rr = rnd(30, 138), rad = (b - 90) * Math.PI / 180;
      const x = CX + Math.cos(rad) * rr, y = CY + Math.sin(rad) * rr;
      if (x > vis.x0 + 10 && x < vis.x1 - 10 && y > vis.y0 + 10 && y < vis.y1 - 10) {
        bl.b = b;
        bl.core.setAttribute('cx', x.toFixed(1)); bl.core.setAttribute('cy', y.toFixed(1));
        bl.halo.setAttribute('cx', x.toFixed(1)); bl.halo.setAttribute('cy', y.toFixed(1));
        return;
      }
    }
  };
  blips.forEach(bl => place(bl));

  // interference: speckle, torn scanlines, jitter. Intensity wanders over time in random bursts.
  const noise = Array.from({ length: 70 }, () => svgEl('rect', { height: 1 }, fx));
  const bands = Array.from({ length: 3 }, () => svgEl('rect', { class: 'band' }, fx));

  let ang = rnd(0, 360), last = performance.now(), frameN = 0;
  let lastRot = '', lastBeamOp = '', lastScope = null;
  let inten = 0, target = 0, retarget = 0, peak = 0;
  let burstEnd = 0, nextBurst = last + rnd(2500, 5500);

  function render(dt, now) {
    ang = (ang + SPEED * dt) % 360;

    if (!reduceMotion) {
      if (now >= nextBurst && now >= burstEnd) {
        burstEnd = now + rnd(350, 1600);
        peak = rnd(0.35, 1);
        nextBurst = burstEnd + rnd(2200, 7500);
      }
      const bursting = now < burstEnd;
      if (bursting) {
        if (now >= retarget) { target = peak * rnd(0.35, 1); retarget = now + rnd(50, 190); }
      } else target = 0.035;
      inten += (target - inten) * Math.min(1, dt * 14);
    }

    const jit = inten > 0.08 ? (Math.random() - 0.5) * inten * 6 : 0;
    const rot = `rotate(${(ang + jit - BEAM_AT).toFixed(2)}deg)`;
    if (rot !== lastRot) { beam.style.transform = rot; lastRot = rot; }
    const bop = inten > 0.12 ? (1 - Math.random() * inten * 0.55).toFixed(2) : '1';
    if (bop !== lastBeamOp) { beam.style.opacity = bop; lastBeamOp = bop; }
    const jx = inten > 0.12 ? `translate(${((Math.random() - 0.5) * inten * 7).toFixed(1)} 0)` : '';
    if (jx !== lastScope) { scope.setAttribute('transform', jx); lastScope = jx; }

    // contacts (written only when the displayed value actually changes)
    for (let i = 0; i < blips.length; i++) {
      const bl = blips[i];
      const since = (((ang - bl.b) % 360) + 360) % 360;
      if (since < bl.since - 180) bl.moved = false;           // beam just swept it
      bl.since = since;
      const op = Math.exp(-since / 80);
      if (Math.abs(op - bl.op) > 0.003) {
        bl.op = op;
        bl.core.style.opacity = op.toFixed(3);
        bl.halo.style.opacity = (op * 0.6).toFixed(3);
      }
      const hr = 3 + (since / 360) * 11;
      if (Math.abs(hr - bl.r) > 0.05) { bl.r = hr; bl.halo.setAttribute('r', hr.toFixed(1)); }
      // quietly relocate while it is dark, so the sky keeps changing
      if (!bl.moved && since > 300 && since < 350 && Math.random() < 0.012) {
        place(bl, (ang - since + 720) % 360);
        bl.moved = true;
      }
    }

    // interference layer (~30fps is plenty); idle rects are cleared once instead of rewritten every frame
    if ((frameN++ & 1) === 0) {
      const p = inten * 0.9 + 0.02, w = vis.x1 - vis.x0, h = vis.y1 - vis.y0;
      for (let i = 0; i < noise.length; i++) {
        const n = noise[i];
        if (Math.random() < p) {
          n.setAttribute('x', (vis.x0 + Math.random() * w).toFixed(1));
          n.setAttribute('y', (vis.y0 + Math.random() * h).toFixed(1));
          n.setAttribute('width', (1 + Math.random() * 3).toFixed(1));
          n.style.opacity = (Math.random() * (0.25 + inten * 0.7)).toFixed(2);
          n._on = true;
        } else if (n._on) { n.style.opacity = '0'; n._on = false; }
      }
      for (let i = 0; i < bands.length; i++) {
        const b = bands[i];
        if (inten > 0.22 && Math.random() < inten * 0.6) {
          const bw = rnd(60, w * 0.9);
          b.setAttribute('x', (vis.x0 + Math.random() * (w - bw)).toFixed(1));
          b.setAttribute('y', (vis.y0 + Math.random() * h).toFixed(1));
          b.setAttribute('width', bw.toFixed(1));
          b.setAttribute('height', rnd(0.8, 3.2).toFixed(1));
          b.style.opacity = (rnd(0.05, 0.22) * inten).toFixed(2);
          b._on = true;
        } else if (b._on) { b.style.opacity = '0'; b._on = false; }
      }
    }
  }

  if (reduceMotion) { ang = 40; render(0, performance.now()); return; }

  let raf = 0, onScreen = false;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    render(dt, now);
    raf = requestAnimationFrame(loop);
  };
  const sync = () => {
    const run = onScreen && !document.hidden;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; sync(); }, { threshold: 0.01 }).observe(wrap);
  document.addEventListener('visibilitychange', sync);
})();

/* =========================================================
   26. GALLERY LIGHTBOX
   ========================================================= */
(() => {
  const items = $$('.gallery-item');
  if (!items.length) return;
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Image viewer');
  lb.inert = true;
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  lb.innerHTML =
    `<button class="lb-btn lb-close" aria-label="Close">${icon('M6 6l12 12M18 6L6 18')}</button>` +
    `<button class="lb-btn lb-prev" aria-label="Previous image">${icon('M15 5l-7 7 7 7')}</button>` +
    `<figure><img alt=""><figcaption></figcaption></figure>` +
    `<button class="lb-btn lb-next" aria-label="Next image">${icon('M9 5l7 7-7 7')}</button>`;
  document.body.appendChild(lb);
  const img = $('img', lb), cap = $('figcaption', lb);
  let idx = 0, opener = null;

  const show = (i) => {
    idx = (i + items.length) % items.length;
    const src = $('img', items[idx]);
    img.src = src.currentSrc || src.src;
    img.alt = src.alt;
    cap.textContent = $('.cap', items[idx]).textContent;
  };
  const open = (i) => {
    opener = document.activeElement;
    show(i);
    lb.inert = false;
    lb.classList.add('show');
    document.body.classList.add('menu-open');
    $('.lb-close', lb).focus();
  };
  const close = () => {
    lb.classList.remove('show');
    lb.inert = true;
    document.body.classList.remove('menu-open');
    if (opener) opener.focus();
  };

  items.forEach((it, i) => {
    it.addEventListener('click', () => open(i));
    it.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); } });
  });
  $('.lb-close', lb).addEventListener('click', close);
  $('.lb-prev', lb).addEventListener('click', () => show(idx - 1));
  $('.lb-next', lb).addEventListener('click', () => show(idx + 1));
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('show')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(idx - 1);
    else if (e.key === 'ArrowRight') show(idx + 1);
  });
})();
/* =========================================================
   27. SMOOTH WHEEL SCROLL (mouse-wheel inertia; touch keeps native momentum)
   Same curve, easing factor, settle threshold and guards as the original, so the
   feel is identical. What changed is how cheap every step is:
   - the wheel listener is a few arithmetic ops: it only moves a target value;
   - each frame does one eased multiply, one scroll write (skipped when the rounded
     position did not change) and nothing else, then parks itself the instant the
     motion settles;
   - the scroll write never toggles scroll-behavior when the browser supports
     { behavior: 'instant' } (no style recalc at gesture start/end); older engines
     fall back to the original inline override;
   - max scroll depth is cached per gesture instead of re-measured on every tick;
   - wheels over anything that scrolls on its own (message box, command palette
     list, inspector sheet, mobile menu) are left to that element;
   - the gesture yields immediately to every other form of input or scripted scroll:
     touch, any pointer press / click (nav links, buttons, "back to top", palette),
     any key press, and any scroll offset the loop did not write itself.
   Everything else on the page is already idle or cached during these frames, so
   the loop never becomes the bottleneck that the original was.
   ========================================================= */
(() => {
  if (isTouch || reduceMotion) return;
  const root = document.documentElement;

  // does this engine understand the explicit 'instant' scroll behavior? (avoids touching inline styles)
  let instant = false;
  try { window.scrollTo({ top: window.scrollY, left: 0, behavior: 'instant' }); instant = true; } catch (e) { instant = false; }

  let target = 0, pos = 0, raf = 0, last = 0, maxCached = -1, lastWritten = -1, prevWritten = -1;

  const maxY = () => {
    if (maxCached < 0) maxCached = Math.max(0, root.scrollHeight - window.innerHeight);
    return maxCached;
  };
  const invalidate = () => { maxCached = -1; };
  window.addEventListener('resize', invalidate, { passive: true });
  window.addEventListener('load', invalidate);
  window.addEventListener('portfolio:ready', invalidate);
  if ('ResizeObserver' in window) new ResizeObserver(invalidate).observe(document.body);

  // true when an ancestor between the pointer and <body> scrolls vertically on its own
  const selfScrolls = (node) => {
    for (let el = node; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (el.nodeType !== 1) continue;
      if (el.scrollHeight > el.clientHeight + 1) {
        const oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
    }
    return false;
  };

  // stop the gesture where it is and hand scrolling back to the browser
  const stop = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    scrollPerf.wheel = false;
    if (!instant) root.style.scrollBehavior = '';
  };

  const frame = (now) => {
    raf = 0;
    // if the page sits anywhere other than where this loop last put it (anchor jump, back-to-top,
    // scrollbar drag, keyboard, other script), the user has taken over: park immediately.
    // (comparing against the previous write too tolerates engines that report scrollY one frame late)
    if (lastWritten >= 0) {
      const sy = window.scrollY;
      if (Math.abs(sy - lastWritten) > 1.5 && Math.abs(sy - prevWritten) > 1.5) { stop(); lastWritten = prevWritten = -1; return; }
    }
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    pos += (target - pos) * (1 - Math.pow(0.9, dt * 60));
    if (Math.abs(target - pos) < 0.5) pos = target;
    const y = Math.round(pos * 100) / 100;
    if (y !== lastWritten) {
      prevWritten = lastWritten;
      lastWritten = y;
      if (instant) window.scrollTo({ top: pos, left: 0, behavior: 'instant' });
      else window.scrollTo(0, pos);
    }
    if (pos === target) { scrollPerf.wheel = false; if (!instant) root.style.scrollBehavior = ''; lastWritten = prevWritten = -1; return; }
    raf = requestAnimationFrame(frame);
  };

  window.addEventListener('wheel', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (document.body.classList.contains('menu-open') || document.body.classList.contains('sheet-open')) return;
    const t = e.target;
    if (t && t.nodeType === 1 && (t.closest('textarea') || selfScrolls(t))) return;   // let the element scroll itself
    e.preventDefault();
    if (!raf) {
      pos = target = window.scrollY;
      lastWritten = prevWritten = -1;
      maxCached = -1;                                              // depth may have changed since the last gesture
      if (!instant) root.style.scrollBehavior = 'auto';            // our frames are the animation; don't let CSS smooth double-animate
      scrollPerf.wheel = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? window.innerHeight : 1;
    target = clamp(target + e.deltaY * unit, 0, maxY());
  }, { passive: false });

  // yield to every other input path straight away: touch, pointer press (nav anchors, quick-jump,
  // back-to-top, buttons, text selection), click activation and any key (keyboard scroll, shortcuts)
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('pointerdown', stop, { passive: true });
  window.addEventListener('click', stop, { capture: true, passive: true });
  window.addEventListener('keydown', stop, { passive: true });
})();

/* =========================================================
   28. SVG ART LAYER  (additive - paste at the END of script.js)
   Injects decorative + interactive SVGs into the existing
   sections. No existing markup, style or code is changed.
   ========================================================= */
(() => {
  'use strict';
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const byId = (id) => document.getElementById(id);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const all = [];
  const f1 = (n) => n.toFixed(1);

  const put = (host, kind, html, cls = '', style = '') => {
    if (typeof host === 'string') host = byId(host) || document.querySelector(host);
    if (!host) return null;
    const d = document.createElement('div');
    d.className = `sx-x ${kind} ${cls}`.trim();
    d.setAttribute('aria-hidden', 'true');
    if (style) d.style.cssText = style;
    d.innerHTML = html;
    host.appendChild(d);
    all.push(d);
    return d;
  };
  const corner = (id, svg, cls = '') => put(id, 'sx', `<svg viewBox="0 0 200 160">${svg}</svg>`, cls);

  /* ---------- glyph library (24x24) ---------- */
  const G = {
    code:  '<path d="M8 7 3 12l5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    brace: '<path d="M9 3C6 3 6 6 6 8s-1 4-3 4c2 0 3 2 3 4s0 5 3 5M15 3c3 0 3 3 3 5s1 4 3 4c-2 0-3 2-3 4s0 5-3 5"/>',
    chip:  '<rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/><rect x="10" y="10" width="4" height="4"/>',
    atom:  '<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/><circle cx="12" cy="12" r="1.4"/>',
    bolt:  '<path d="M13 2 5 14h6l-1 8 9-13h-6z"/>',
    wave:  '<path d="M2 12C5 4 8 4 11 12s6 8 11 0"/>',
    hash:  '<path d="M9 3 7 21M17 3l-2 18M4 9h17M3 15h17"/>',
    plus:  '<path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="7"/>',
    nodes: '<circle cx="5" cy="6" r="2.2"/><circle cx="19" cy="9" r="2.2"/><circle cx="9" cy="19" r="2.2"/><path d="m7 7 10 1.5M6 8l3 9.5M17.5 11 11 17.5"/>',
    prompt:'<path d="m4 7 6 5-6 5M12 18h8"/>',
    cube:  '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    cursor:'<path d="M5 3l14 7-6 2-2 6z"/>'
  };
  const glyph = (k) => `<svg viewBox="0 0 24 24">${G[k]}</svg>`;

  /* ---------- generators ---------- */
  const gearPath = (cx, cy, ro, rr, n) => {
    const t = 2 * Math.PI / n, P = (a, r) => `${f1(cx + Math.cos(a) * r)} ${f1(cy + Math.sin(a) * r)}`;
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = i * t;
      d += (i ? 'L' : 'M') + P(a - .3 * t, rr) + 'L' + P(a - .17 * t, ro) + 'L' + P(a + .17 * t, ro) + 'L' + P(a + .3 * t, rr);
      d += `A${rr} ${rr} 0 0 1 ${P(a + .7 * t, rr)}`;
    }
    return d + 'Z';
  };

  /* =====================================================
     CORNER ARTS  (200 x 160 viewBox, one per section)
     ===================================================== */

  /* ABOUT - a wall built brick by brick (click to rebuild) */
  (() => {
    let s = '', k = 0;
    const bw = 34, bh = 15, g = 3;
    [5, 4, 3, 2, 1].forEach((n, r) => {
      const y = 140 - (r + 1) * (bh + g) + g, x0 = 100 - (n * (bw + g) - g) / 2;
      for (let i = 0; i < n; i++) s += `<rect class="brick${r === 4 ? ' top' : ''}" style="--i:${k++}" x="${f1(x0 + i * (bw + g))}" y="${y}" width="${bw}" height="${bh}" rx="2"/>`;
    });
    s += '<path class="draw m dim" pathLength="1" d="M6 143.5H194"/><path class="draw dim thin" pathLength="1" style="--d:.6s" d="M100 8v34" stroke-dasharray="1"/>';
    const el = corner('about', s, 'sx-i');
    if (!el) return;
    el.title = 'Click to rebuild';
    el.addEventListener('click', () => { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); });
  })();

  /* SKILLS - neural net; hover a node to trace its connections */
  (() => {
    const layers = [3, 4, 4, 2], xs = [24, 78, 132, 180], nodes = [];
    layers.forEach((n, l) => { for (let i = 0; i < n; i++) nodes.push({ l, id: nodes.length, x: xs[l], y: 80 + (i - (n - 1) / 2) * (n === 2 ? 52 : 38) }); });
    let e = '', c = '', k = 0;
    nodes.forEach(a => nodes.forEach(b => {
      if (b.l !== a.l + 1) return;
      const d = `M${a.x} ${f1(a.y)}L${b.x} ${f1(b.y)}`;
      e += `<path class="edge thin" data-a="${a.id}" data-b="${b.id}" d="${d}"/>`;
      if (k++ % 4 === 0) c += `<path class="comet" pathLength="1" style="--d:${f1(rnd(0, 3))}s;--t:${f1(rnd(2.4, 4))}s" d="${d}"/>`;
    }));
    const n = nodes.map(o => `<circle class="node" style="--l:${o.l}" data-id="${o.id}" cx="${o.x}" cy="${f1(o.y)}" r="5.5"/><circle class="hit" data-id="${o.id}" cx="${o.x}" cy="${f1(o.y)}" r="12"/>`).join('');
    const el = corner('skills', e + c + n, 'sx-i');
    if (!el) return;
    const mark = (id) => {
      el.querySelectorAll('.node').forEach(x => x.classList.toggle('hot', +x.dataset.id === id));
      el.querySelectorAll('.edge').forEach(x => x.classList.toggle('hot', id >= 0 && (+x.dataset.a === id || +x.dataset.b === id)));
    };
    el.addEventListener('pointerover', (ev) => { const h = ev.target.closest('.hit'); if (h) mark(+h.dataset.id); });
    el.addEventListener('pointerout', (ev) => { if (ev.target.closest('.hit')) mark(-1); });
  })();

  /* JOURNEY - a git history: main, a feature branch, a merge */
  corner('timeline',
    '<path class="draw m" pathLength="1" d="M12 110H190"/>' +
    '<path class="draw" pathLength="1" style="--d:.5s" d="M50 110C62 110 64 50 80 50H130C142 50 140 110 150 110"/>' +
    '<path class="comet" pathLength="1" style="--t:4s" d="M12 110H190"/>' +
    '<path class="comet" pathLength="1" style="--t:4s;--d:1.4s" d="M50 110C62 110 64 50 80 50H130C142 50 140 110 150 110"/>' +
    [[12, 110], [50, 110], [95, 110], [150, 110]].map((p, i) => `<circle class="commit" style="--i:${i}" cx="${p[0]}" cy="${p[1]}" r="5.5"/>`).join('') +
    [[80, 50], [105, 50], [130, 50]].map((p, i) => `<circle class="commit" style="--i:${i + 4}" cx="${p[0]}" cy="${p[1]}" r="5.5"/>`).join('') +
    '<circle class="commit head" style="--i:7" cx="190" cy="110" r="6"/>' +
    '<text class="lbl" x="12" y="130">main</text><text class="lbl" x="80" y="36">feature/ai</text><text class="lbl" x="160" y="96">v1.0</text>');

  /* SERVICES - meshing gears and a bug that crawls the rim (click it to fix it) */
  (() => {
    const bx = 62, by = 100, sx = 116, sy = 62;
    const big = gearPath(bx, by, 48, 38, 14), small = gearPath(sx, sy, 29, 20, 8);
    const hub = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/><circle class="f" cx="${x}" cy="${y}" r="2.4"/>`;
    const bug = '<g class="bug"><ellipse class="bb" cx="0" cy="0" rx="6.5" ry="4.4"/><circle cx="8" cy="0" r="2.8"/><path d="M9.5-2c2-3 4-3 5-3M9.5 2c2 3 4 3 5 3"/><g class="legs"><path d="M-2-3.8-4-8M1-4 2-9M4-3.6 7-7M-2 3.8-4 8M1 4 2 9M4 3.6 7 7"/></g></g>';
    const svg =
      '<path class="draw m dim thin" pathLength="1" d="M116 100A54 54 0 1 1 8 100A54 54 0 1 1 116 100"/>' +
      `<g transform="rotate(-35 ${bx} ${by})"><g class="spin" style="--t:14s"><path class="gear" d="${big}"/>${hub(bx, by, 11)}<path class="thin" d="M${bx} ${by - 11}V${by - 30}M${bx + 9.5} ${by + 5.5}L${bx + 26} ${by + 15}M${bx - 9.5} ${by + 5.5}L${bx - 26} ${by + 15}"/></g></g>` +
      `<g transform="rotate(32.5 ${sx} ${sy})"><g class="spin rev" style="--t:8s"><path class="gear" d="${small}"/>${hub(sx, sy, 7)}</g></g>` +
      `<g id="sxBugHost"><g>${bug}<animateMotion dur="9s" repeatCount="indefinite" rotate="auto" path="M116 100A54 54 0 1 1 8 100A54 54 0 1 1 116 100"/></g></g>` +
      '<path class="ok bold" pathLength="1" d="M150 126l8 8 16-18"/>';
    const el = corner('services', svg, 'sx-i');
    if (!el) return;
    const bugEl = el.querySelector('.bug'), svgEl = el.querySelector('svg');
    let busy = false;
    bugEl.style.pointerEvents = 'all'; bugEl.style.cursor = 'pointer';
    if (RM) { svgEl.querySelector('animateMotion').remove(); bugEl.parentNode.setAttribute('transform', 'translate(8 100)'); return; }
    bugEl.addEventListener('pointerdown', () => {
      if (busy) return; busy = true;
      svgEl.pauseAnimations();
      bugEl.classList.add('dead');
      el.querySelector('.ok').style.strokeDashoffset = 0;
      setTimeout(() => { bugEl.classList.remove('dead'); el.querySelector('.ok').style.strokeDashoffset = ''; svgEl.unpauseAnimations(); busy = false; }, 2300);
    });
    el.addEventListener('sx:idle', () => { if (!busy) svgEl.pauseAnimations(); });
    el.addEventListener('sx:live', () => { if (!busy) svgEl.unpauseAnimations(); });
  })();

  /* GALLERY - aperture that breathes; click to take the shot */
  (() => {
    const cx = 100, cy = 80, R = 60;
    const el = corner('gallery',
      `<circle class="draw" pathLength="1" cx="${cx}" cy="${cy}" r="${R}"/><circle class="m dim thin" cx="${cx}" cy="${cy}" r="${R + 10}" stroke-dasharray="2 6"/>` +
      '<g class="spin" style="--t:50s"><circle class="thin m" cx="100" cy="80" r="70" stroke-dasharray="1 11"/></g>' +
      '<g id="sxBlades"></g><polygon id="sxHex" class="fa"/>' +
      '<circle class="ap-flash" cx="100" cy="80" r="58"/>' +
      '<path class="thin m" d="M12 22V10h12M188 22V10h-12M12 138v12h12M188 138v12h-12"/>' +
      '<text class="fs mono" x="14" y="156" style="font-size:8px">f/1.8  1/250</text>' +
      `<circle class="ap-hit" cx="${cx}" cy="${cy}" r="${R}"/>`, 'sx-i');
    if (!el) return;
    const blades = el.querySelector('#sxBlades'), hex = el.querySelector('#sxHex'), flash = el.querySelector('.ap-flash');
    const lines = [];
    for (let i = 0; i < 6; i++) lines.push(blades.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path')));
    let snapT = -1, base = 0;
    const draw = (r, rot) => {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = rot + i * Math.PI / 3, b = a + 1.3;
        const ix = cx + Math.cos(a) * r, iy = cy + Math.sin(a) * r;
        pts.push(f1(ix) + ',' + f1(iy));
        lines[i].setAttribute('d', `M${f1(ix)} ${f1(iy)}L${f1(cx + Math.cos(b) * R)} ${f1(cy + Math.sin(b) * R)}`);
      }
      hex.setAttribute('points', pts.join(' '));
    };
    draw(26, 0);
    if (RM) { el.addEventListener('click', () => {}); return; }
    let raf = 0, t0 = performance.now();
    const loop = (now) => {
      let r = 26 + 5 * Math.sin(now / 900);
      if (snapT >= 0) {
        const p = (now - snapT) / 520;
        if (p >= 1) snapT = -1; else r = 3 + (r - 3) * Math.abs(Math.cos(p * Math.PI)) ** 0.7;
      }
      draw(r, (now - t0) / 7000);
      raf = requestAnimationFrame(loop);
    };
    el.addEventListener('sx:live', () => { if (!raf) raf = requestAnimationFrame(loop); });
    el.addEventListener('sx:idle', () => { cancelAnimationFrame(raf); raf = 0; });
    el.addEventListener('pointerdown', () => {
      snapT = performance.now();
      flash.classList.add('go');
      setTimeout(() => flash.classList.remove('go'), 90);
    });
  })();

  /* CERTIFICATIONS - a seal that stamps itself */
  (() => {
    let ticks = '';
    for (let a = 0; a < 360; a += 10) {
      const r = a % 30 ? 41 : 37, rad = a * Math.PI / 180;
      ticks += `M${f1(100 + Math.cos(rad) * 44)} ${f1(80 + Math.sin(rad) * 44)}L${f1(100 + Math.cos(rad) * r)} ${f1(80 + Math.sin(rad) * r)}`;
    }
    corner('certifications',
      '<circle class="draw" pathLength="1" cx="100" cy="80" r="68"/><circle class="draw m" pathLength="1" style="--d:.2s" cx="100" cy="80" r="46"/>' +
      '<g class="spin" style="--t:34s"><path id="sxSealP" d="M100 80m-56 0a56 56 0 1 1 112 0a56 56 0 1 1-112 0" style="stroke:none"/>' +
      '<text class="seal-t"><textPath href="#sxSealP" textLength="344" lengthAdjust="spacing">CERTIFIED · ALWAYS LEARNING · VERIFIED · </textPath></text></g>' +
      `<path class="m thin" d="${ticks}"/>` +
      '<path class="draw bold sv" pathLength="1" style="--d:1s" d="M80 82l14 14 28-32"/>', 'sx-i');
  })();

  /* AWARDS - trophy with a rotating burst and twinkling stars */
  (() => {
    let rays = '';
    for (let a = 0; a < 360; a += 15) { const rad = a * Math.PI / 180; rays += `M${f1(100 + Math.cos(rad) * 72)} ${f1(70 + Math.sin(rad) * 72)}L${f1(100 + Math.cos(rad) * (a % 30 ? 80 : 90))} ${f1(70 + Math.sin(rad) * (a % 30 ? 80 : 90))}`; }
    const star = (x, y, s, d) => `<path class="tw" style="--d:${d}s" d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z"/>`;
    corner('awards',
      `<g class="spin" style="--t:60s"><path class="m dim thin" d="${rays}"/></g>` +
      '<path class="draw fa" pathLength="1" d="M72 36h56v32c0 22-12 34-28 34S72 90 72 68z"/>' +
      '<path class="draw" pathLength="1" style="--d:.3s" d="M72 44H58c-4 0-6 4-6 8 0 14 9 22 20 24M128 44h14c4 0 6 4 6 8 0 14-9 22-20 24"/>' +
      '<path class="draw" pathLength="1" style="--d:.5s" d="M100 102v18M82 120h36v12H82zM74 132h52v8H74z"/>' +
      '<path class="draw sv" pathLength="1" style="--d:.9s" d="M100 50l5 10 11 1.5-8 7.5 2 11-10-5.5-10 5.5 2-11-8-7.5 11-1.5z"/>' +
      star(36, 36, 8, 0) + star(168, 52, 6, .9) + star(150, 22, 5, 1.7) + star(30, 110, 5, 2.1));
  })();

  /* BLOG - a terminal that types the philosophy */
  (() => {
    const L = [['$ think --deep', 58, ''], ['$ build --perfect', 76, ''], ['$ git push origin main', 94, ''], ['✓ shipped. no shortcuts.', 112, 'g']];
    const clips = L.map((l, i) => `<clipPath id="sxClip${i}" class="clip" style="--d:${i * 1.4}s"><rect x="18" y="${l[1] - 12}" height="16"/></clipPath>`).join('');
    const txt = L.map((l, i) => `<text class="tx ${l[2]}" x="22" y="${l[1]}" clip-path="url(#sxClip${i})">${l[0]}</text>`).join('');
    corner('blog',
      `<defs>${clips}</defs>` +
      '<rect class="draw" pathLength="1" x="8" y="12" width="184" height="136" rx="9"/><path class="draw m" pathLength="1" style="--d:.3s" d="M8 34H192"/>' +
      '<circle class="f" cx="20" cy="23" r="2.4"/><circle class="ft" cx="29" cy="23" r="2.4"/><circle class="ft" cx="38" cy="23" r="2.4"/>' +
      txt + '<text class="tx" x="22" y="134">$</text><rect class="caret" x="32" y="125" width="7" height="11"/>');
  })();


  /* =====================================================
     HERO BLUEPRINT - dial, circuit traces, dimension lines
     ===================================================== */
  (() => {
    let ticks = '';
    for (let a = 0; a < 360; a += 5) {
      const r0 = a % 30 ? 238 : 228, rad = a * Math.PI / 180;
      ticks += `M${f1(900 + Math.cos(rad) * 250)} ${f1(350 + Math.sin(rad) * 250)}L${f1(900 + Math.cos(rad) * r0)} ${f1(350 + Math.sin(rad) * r0)}`;
    }
    const trace = (d, pad, t, dl) =>
      `<path class="m" d="${d}"/><path class="comet" pathLength="1" style="--t:${t}s;--d:${dl}s" d="${d}"/>` +
      `<circle class="pad" style="--d:${dl}s" cx="${pad[0]}" cy="${pad[1]}" r="5"/><circle class="m" cx="${pad[0]}" cy="${pad[1]}" r="11"/>`;
    const svg =
      '<svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">' +
      '<g class="grp"><g class="spin" style="--t:140s"><circle class="m" cx="900" cy="350" r="300" stroke-dasharray="2 10"/></g>' +
      `<g class="spin rev" style="--t:100s"><path class="m" d="${ticks}"/></g>` +
      '<circle class="m" cx="900" cy="350" r="200"/><path class="m" d="M900 20V680M560 350H1200" stroke-dasharray="3 7"/>' +
      '<text class="txt" x="906" y="44">0°</text><text class="txt" x="1170" y="342">90°</text></g>' +
      '<g class="grp">' +
      trace('M0 560H180L230 610H420L450 580H640', [640, 580], 4.2, 0) +
      trace('M1200 120H1010L970 80H800L770 110H600', [600, 110], 4.8, 1.2) +
      trace('M0 230H120L150 260H300', [300, 260], 3.6, .6) +
      trace('M1200 640H1060L1030 610H900', [900, 610], 3.8, 2) +
      '<path class="m" d="M140 662v16M1060 662v16M140 670H1060"/>' +
      '<path class="m" d="M1166 130h14M1166 570h14M1173 130V570"/>' +
      '<path class="m" d="M28 40h24M40 28v24M1148 40h24M1160 28v24M28 660h24M40 648v24M1148 660h24M1160 648v24"/></g></svg>';
    put('home', 'sx-bg', svg);
  })();

  /* =====================================================
     FLOATING GLYPHS - small, spread through the whole page
     [section, glyph, left%, top%, size, rotation, parallax, opacity, extra]
     ===================================================== */
  const floats = [
    ['home', 'code', 3, 72, 40, -10, .06, .32], ['home', 'brace', 46, 6, 30, 8, .1, .26, 'xl'], ['home', 'hash', 92, 82, 34, 12, .08, .28],
    ['about', 'prompt', 3, 38, 36, 0, .07, .28], ['about', 'plus', 94, 55, 30, 0, .05, .26, 'xl'], ['about', 'nodes', 48, 94, 34, 10, .09, .24],
    ['skills', 'atom', 2, 60, 42, 0, .08, .3], ['skills', 'bolt', 95, 86, 30, 14, .06, .28, 'xl'], ['skills', 'wave', 45, 4, 40, 0, .05, .22],
    ['timeline', 'chip', 4, 22, 38, 0, .07, .3], ['timeline', 'code', 93, 70, 34, 8, .09, .26], ['timeline', 'hash', 5, 88, 28, -8, .05, .24, 'xl'],
    ['services', 'cube', 94, 14, 40, 0, .06, .28], ['services', 'brace', 3, 52, 34, -6, .08, .26], ['services', 'plus', 50, 96, 28, 0, .05, .22, 'xl'],
    ['projects', 'prompt', 3, 16, 36, 0, .06, .28], ['projects', 'cursor', 95, 60, 32, 0, .09, .3], ['projects', 'nodes', 6, 90, 36, 0, .05, .24, 'xl'],
    ['gallery', 'atom', 95, 20, 36, 0, .07, .26], ['gallery', 'wave', 4, 72, 40, 0, .06, .24, 'xl'],
    ['certifications', 'chip', 3, 30, 34, 0, .07, .26], ['certifications', 'bolt', 95, 80, 28, 10, .06, .26, 'xl'],
    ['awards', 'hash', 4, 66, 30, 8, .07, .26], ['awards', 'code', 94, 36, 36, -6, .08, .28],
    ['blog', 'brace', 94, 70, 38, 0, .07, .28], ['blog', 'prompt', 3, 28, 32, 0, .06, .26, 'xl'],
    ['contact', 'cube', 3, 12, 36, 0, .07, .26], ['contact', 'wave', 92, 90, 40, 0, .06, .24, 'xl']
  ];
  const flItems = floats.map(([sec, g, l, t, s, r, k, o, x]) => {
    const host = byId(sec); if (!host) return null;
    const d = put(host, 'sx-fl', glyph(g), x || '', `left:${l}%;top:${t}%;--s:${s}px;--r:${r}deg;--o:${o};--t:${f1(rnd(6, 10))}s;--d:-${f1(rnd(0, 6))}s`);
    return { el: d, sec: host, k };
  }).filter(Boolean);

  /* =====================================================
     DIVIDERS (a different tiny icon between every section)
     ===================================================== */
  [['about', 'code'], ['skills', 'bolt'], ['timeline', 'nodes'], ['services', 'cube'], ['projects', 'prompt'], ['gallery', 'atom'],
   ['certifications', 'plus'], ['awards', 'hash'], ['blog', 'brace'], ['contact', 'wave']]
    .forEach(([id, g]) => put(id, 'sx-div', `<i></i>${glyph(g)}<i></i>`));

  /* footer: a live signal running along the top edge */
  (() => {
    const foot = document.querySelector('footer.footer');
    if (!foot) return;
    let d = 'M0 23';
    for (let x = 0; x <= 1200; x += 10) d += `L${x} ${f1(23 + Math.sin(x / 38) * 9 * Math.sin(x / 260 + 1) + Math.sin(x / 11) * 2)}`;
    put(foot, 'sx-wave', `<svg viewBox="0 0 1200 46" preserveAspectRatio="none"><path class="m" style="stroke:var(--muted-teal);opacity:.6" d="${d}" vector-effect="non-scaling-stroke"/><path class="comet" pathLength="1" d="${d}" vector-effect="non-scaling-stroke" style="stroke-dasharray:.05 .95"/></svg>`);
  })();

  /* =====================================================
     CLICK SPARKS - every click leaves a tiny circuit burst
     ===================================================== */
  if (!RM) document.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    let l = '';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + .4;
      l += `<path class="l" d="M${f1(32 + Math.cos(a) * 9)} ${f1(32 + Math.sin(a) * 9)}L${f1(32 + Math.cos(a) * (i % 2 ? 15 : 21))} ${f1(32 + Math.sin(a) * (i % 2 ? 15 : 21))}"/>`;
    }
    const s = document.createElement('div');
    s.className = 'sx-spark';
    s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px';
    s.innerHTML = `<svg viewBox="0 0 64 64"><circle class="r" cx="32" cy="32" r="12"/>${l}</svg>`;
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }, { passive: true });

  /* =====================================================
     VISIBILITY - draw in once, run animations only on screen
     ===================================================== */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const t = e.target;
    if (e.isIntersecting) { t.classList.add('in', 'live'); t.dispatchEvent(new Event('sx:live')); }
    else { t.classList.remove('live'); t.dispatchEvent(new Event('sx:idle')); }
  }), { rootMargin: '0px 0px -8% 0px' });
  const start = () => all.forEach(a => io.observe(a));
  if (document.documentElement.classList.contains('ready')) start();
  else window.addEventListener('portfolio:ready', start, { once: true });

  /* =====================================================
     PARALLAX - glyphs drift with scroll, blueprint with the mouse
     ===================================================== */
  if (RM) return;
  const bg = document.querySelector('.sx-bg svg');
  let px = 0, py = 0, tx = 0, ty = 0, raf = 0;
  // Section geometry is cached in document space: no getBoundingClientRect on scroll frames.
  let geom = null;
  const measureGeom = () => {
    const sy = window.scrollY;
    geom = flItems.map(o => {
      const b = o.sec.getBoundingClientRect();
      return { o, top: b.top + sy, h: b.height };
    });
  };
  const dropGeom = () => { geom = null; };
  window.addEventListener('load', dropGeom);
  window.addEventListener('portfolio:ready', dropGeom);
  if ('ResizeObserver' in window) new ResizeObserver(dropGeom).observe(document.body);
  const step = () => {
    raf = 0;
    px += (tx - px) * .09; py += (ty - py) * .09;
    if (bg) bg.style.translate = `${f1(px * -14)}px ${f1(py * -10)}px`;
    const vh = innerHeight, y = scrollY;
    if (!geom) measureGeom();
    for (let i = 0; i < geom.length; i++) {
      const g = geom[i];
      const top = g.top - y;
      if (top + g.h < -300 || top > vh + 300) continue;
      const r = top + g.h / 2 - vh / 2;
      g.o.el.style.translate = `${f1(px * 10 * g.o.k * 10)}px ${f1(-r * g.o.k + py * 10 * g.o.k * 10)}px`;
    }
    if (Math.abs(tx - px) > .002 || Math.abs(ty - py) > .002) raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
  if (!TOUCH) window.addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2; kick(); }, { passive: true });
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);
  kick();
})();






/* =========================================================
   29. COOL LAYER  (additive - paste at the VERY END of script.js)
   Injects new interactive pieces into the existing sections.
   No existing markup, style or script is changed, and nothing
   inside your commented-out blocks is touched.
   Needs style-addon.css pasted at the end of style.css.
   ========================================================= */
(() => {
  'use strict';

  const q  = (s, c = document) => c.querySelector(s);
  const qa = (s, c = document) => [...c.querySelectorAll(s)];
  const RM    = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = matchMedia('(hover: none), (pointer: coarse)').matches;
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc  = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const whenReady = (fn) => {
    if (document.documentElement.classList.contains('ready')) fn();
    else addEventListener('portfolio:ready', fn, { once: true });
  };

  /* ---------- reveal for everything this layer adds ---------- */
  const rvIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('cx-in'); rvIO.unobserve(e.target); }
  }), { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  const pending = [];
  const rv = (n) => { n.classList.add('cx-rv'); pending.push(n); return n; };
  whenReady(() => pending.forEach((n) => rvIO.observe(n)));

  /* ---------- tiny toast ---------- */
  let toastT;
  const toast = (msg) => {
    let t = q('.cx-toast');
    if (!t) { t = el('div', 'cx-toast'); t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2200);
  };

  const copyText = async (txt) => {
    try { await navigator.clipboard.writeText(txt); return true; }
    catch (_) {
      const t = el('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
      t.remove(); return ok;
    }
  };

  /* =====================================================
     1. LOADER - boot log
     ===================================================== */
  (() => {
    const loader = q('#loader'); if (!loader) return;
    const lines = ['mount interface', 'load palette', 'warm up particles', 'ready'];
    loader.appendChild(el('div', 'cx-boot', lines.map((t, i) =>
      `<span style="--i:${i}"><b>&gt;</b>${t}<em>[ ok ]</em></span>`).join('')));
  })();

  /* =====================================================
     2. MARQUEE - tech ticker under the hero
     ===================================================== */
  (() => {
    const hero = q('header.hero'); if (!hero) return;
    const items = [
      ['fa-brands fa-html5', 'HTML5'], ['fa-brands fa-css3-alt', 'CSS3'], ['fa-brands fa-js', 'JavaScript'],
      ['fa-brands fa-python', 'Python'], ['fa-solid fa-brain', 'AI Integration'], ['fa-solid fa-bug-slash', 'Debugging'],
      ['fa-solid fa-globe', 'Website Building'], ['fa-solid fa-palette', 'UI / UX'],
      ['fa-solid fa-bolt', 'Rapid Learning'], ['fa-solid fa-wand-magic-sparkles', 'Custom Solutions']
    ];
    const one = items.concat(items).map(([ic, t]) => `<span class="cx-item"><i class="${ic}"></i>${t}</span>`).join('');
    const m = el('div', 'cx-marquee', `<div class="cx-track"><div class="cx-group">${one}</div><div class="cx-group" aria-hidden="true">${one}</div></div>`);
    m.setAttribute('aria-hidden', 'true');
    hero.after(m);
  })();

  /* =====================================================
     3. HERO - glare follows the cursor over the portrait
     ===================================================== */
  (() => {
    const por = q('#portrait');
    if (!por || TOUCH) return;
    let r = null, raf = 0, px = 0, py = 0, has = false;
    por.addEventListener('pointerenter', () => { r = null; });
    por.addEventListener('pointermove', (e) => {
      px = e.clientX; py = e.clientY; has = true;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0; if (!has) return;
        if (!r) r = por.getBoundingClientRect();
        por.style.setProperty('--gx', (px - r.left) + 'px');
        por.style.setProperty('--gy', (py - r.top) + 'px');
      });
    }, { passive: true });
    por.addEventListener('pointerleave', () => { has = false; });
    scrollFns.push(() => { r = null; });
  })();

  /* =====================================================
     4. SECTION HEADS - ghost numerals + decoding eyebrows
     ===================================================== */
  (() => {
    qa('.section-head').forEach((h, i) => h.setAttribute('data-cx-n', pad2(i + 1)));
    if (RM) return;
    const GL = '01<>/{}[]#$%*+=_~';
    const run = (e) => {
      const fin = e.dataset.cxTxt; let f = 0; const total = 18;
      const id = setInterval(() => {
        f++;
        const shown = Math.floor(fin.length * f / total);
        e.textContent = fin.split('').map((c, i) => (c === ' ' || i < shown) ? c : GL[(Math.random() * GL.length) | 0]).join('');
        if (f >= total) { clearInterval(id); e.textContent = fin; }
      }, 40);
    };
    const io = new IntersectionObserver((es) => es.forEach((x) => {
      if (!x.isIntersecting) return;
      io.unobserve(x.target);
      setTimeout(() => run(x.target), 220);
    }), { threshold: 0.9 });
    qa('.eyebrow').forEach((e) => { e.dataset.cxTxt = e.textContent.trim(); io.observe(e); });
  })();

  /* =====================================================
     5. ABOUT - the source-code card
     ===================================================== */
  (() => {
    const grid = q('#about .about-grid'); if (!grid) return;
    const L = [
      '<span class="cx-c">// about.js - big dreams, built brick by brick</span>',
      '<span class="cx-k">const</span> <span class="cx-v">abhigyan</span> = {',
      '  <span class="cx-p">roles</span>: [<span class="cx-s">"Web Developer"</span>, <span class="cx-s">"AI Integrator"</span>],',
      '  <span class="cx-p">mindset</span>: <span class="cx-s">"Real problem, solved properly."</span>,',
      '  <span class="cx-p">stack</span>: [<span class="cx-s">"HTML5"</span>, <span class="cx-s">"CSS3"</span>, <span class="cx-s">"JavaScript"</span>, <span class="cx-s">"Python"</span>],',
      '  <span class="cx-p">education</span>: <span class="cx-s">"Diploma in Electronics &amp; Telecommunication"</span>,',
      '  <span class="cx-p">location</span>: <span class="cx-s">"India"</span>,',
      '  <span class="cx-p">curious</span>: <span class="cx-b">true</span>,',
      '  <span class="cx-p">currently</span>: <span class="cx-s">"Intern at UptoSkills"</span>,',
      '  <span class="cx-k">build</span>() { <span class="cx-k">return</span> <span class="cx-s">"brick by brick"</span>; }',
      '};',
      '',
      '<span class="cx-v">abhigyan</span>.<span class="cx-k">build</span>(); <span class="cx-c">// "brick by brick"</span>'
    ];
    const card = rv(el('div', 'cx-code glass',
      `<div class="cx-code-bar"><span class="cx-dots"><i></i><i></i><i></i></span><span class="cx-file">about.js</span>` +
      `<button type="button" class="cx-copy" aria-label="Copy code"><i class="fa-regular fa-copy"></i><span>copy</span></button></div>` +
      `<pre class="cx-pre" tabindex="0"><code>${L.map((l, i) => `<span class="cx-ln" style="--i:${i}">${l || ' '}</span>`).join('')}</code></pre>` +
      `<div class="cx-code-foot"><span>UTF-8</span><span>JavaScript</span><span class="cx-live"><b></b>interning</span></div>`));
    grid.after(card);

    const btn = q('.cx-copy', card), label = q('span', btn);
    btn.addEventListener('click', async () => {
      const ok = await copyText(qa('.cx-ln', card).map((n) => n.textContent).join('\n'));
      btn.classList.toggle('done', ok);
      label.textContent = ok ? 'copied' : 'press ctrl+c';
      setTimeout(() => { btn.classList.remove('done'); label.textContent = 'copy'; }, 1600);
    });
  })();

  /* =====================================================
     7. JOURNEY - every card gets a commit hash
     ===================================================== */
  (() => {
    const hash = (s) => {
      let h = 2166136261;
      for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
    };
    qa('.timeline-item').forEach((it, i) => {
      const d = q('.timeline-date', it), t = q('h4', it);
      if (!d || !t) return;
      d.after(el('span', 'cx-hash' + (i === 0 ? ' head' : ''),
        `<i class="fa-solid fa-code-commit"></i>${hash(t.textContent + d.textContent)}${i === 0 ? '<em>HEAD → main</em>' : ''}`));
    });
  })();

  /* =====================================================
     8. CARDS - hover edge light, service numbers
     (prepended so :last-child rules on .cert-card keep working)
     ===================================================== */
  (() => {
    qa('#services .service-card, .award-card, .cert-card, .blog-card')
      .forEach((c) => c.prepend(el('i', 'cx-edge')));
    qa('#services .service-card').forEach((c, i) => c.append(el('span', 'cx-idx', pad2(i + 1))));
  })();

  /* =====================================================
     10. GALLERY - frame counters
     ===================================================== */
  qa('.gallery-item').forEach((g, i) => g.setAttribute('data-cx-fn', 'IMG_' + String(i + 1).padStart(3, '0')));

  /* =====================================================
     12. QUICK JUMP - command palette (Ctrl/Cmd + K, or "/")
     ===================================================== */
  const rain = () => {
    if (RM) { toast('Rain skipped - reduced motion is on'); return; }
    if (q('.cx-rain')) return;
    const c = el('canvas', 'cx-rain'); c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    const ctx = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    const size = 16 * dpr, drops = Array.from({ length: Math.ceil(W / size) }, () => Math.random() * -40);
    const chars = '01{}[]<>/=;$#abcdef';
    const t0 = performance.now();
    requestAnimationFrame(() => c.classList.add('show'));
    const frame = (now) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,.09)'; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.font = `${size}px ui-monospace, Menlo, monospace`;
      drops.forEach((y, i) => {
        ctx.fillStyle = Math.random() > 0.96 ? '#C8CDCF' : '#8DB6B0';
        ctx.fillText(chars[(Math.random() * chars.length) | 0], i * size, y * size);
        drops[i] = (y * size > H && Math.random() > 0.975) ? 0 : y + 0.55;
      });
      if (now - t0 < 6500) requestAnimationFrame(frame);
      else { c.classList.remove('show'); setTimeout(() => c.remove(), 700); }
    };
    requestAnimationFrame(frame);
    toast('Wake up… the rain is on.');
  };

  (() => {
    const go = (id) => () => {
      const t = document.getElementById(id);
      if (t) t.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' });
    };
    const secs = [
      ['home', 'Home', 'fa-solid fa-house'],
      ['projects', 'Work', 'fa-solid fa-rocket'],
      ['about', 'About', 'fa-solid fa-user'],
      ['skills', 'Skills', 'fa-solid fa-bolt'],
      ['timeline', 'Journey', 'fa-solid fa-timeline'],
      ['services', 'Services', 'fa-solid fa-grip'],
      ['certifications', 'Certifications', 'fa-solid fa-certificate'],
      ['awards', 'Awards', 'fa-solid fa-trophy'],
      ['blog', 'Blog', 'fa-solid fa-pen'],
      ['gallery', 'Gallery', 'fa-solid fa-image'],
      ['contact', 'Contact', 'fa-solid fa-envelope']
    ].filter((s) => document.getElementById(s[0]));

    const cmds = secs.map(([id, name, icon]) => ({ label: 'Go to ' + name, icon, tag: 'jump', kw: id, run: go(id) }));

    [['GitHub', 'fa-brands fa-github'], ['LinkedIn', 'fa-brands fa-linkedin-in']].forEach(([n, icon]) => {
      const a = q(`.hero-socials a[aria-label="${n}"]`);
      if (a) cmds.push({ label: 'Open ' + n, icon, tag: 'link', kw: 'social profile', run: () => window.open(a.href, '_blank', 'noopener') });
    });
    cmds.push(
      { label: 'Back to top', icon: 'fa-solid fa-arrow-up', tag: 'action', kw: 'scroll up', run: () => scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }) },
      { label: 'Copy page link', icon: 'fa-solid fa-link', tag: 'action', kw: 'share url', run: async () => { toast((await copyText(location.href.split('#')[0])) ? 'Link copied' : 'Could not copy link'); } },
      { label: 'Run matrix rain', icon: 'fa-solid fa-terminal', tag: 'easter egg', kw: 'matrix konami fun', run: rain }
    );

    const mac = /Mac|iPhone|iPad/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
    const pill = el('button', 'cx-pal-pill', `<i class="fa-solid fa-terminal"></i>Quick jump<kbd>${mac ? '⌘K' : 'Ctrl K'}</kbd>`);
    pill.type = 'button'; pill.setAttribute('aria-label', 'Open quick jump');
    document.body.appendChild(pill);
    whenReady(() => pill.classList.add('cx-on'));

    const pal = el('div', 'cx-pal',
      `<div class="cx-pal-box" role="dialog" aria-modal="true" aria-label="Quick jump">` +
      `<div class="cx-pal-in"><i class="fa-solid fa-angle-right"></i><input type="text" placeholder="Jump to a section, open a project…" autocomplete="off" spellcheck="false" aria-label="Search commands" role="combobox" aria-expanded="true" aria-controls="cxPalList"></div>` +
      `<ul class="cx-pal-list" id="cxPalList" role="listbox"></ul>` +
      `<div class="cx-pal-foot"><span>↑↓ navigate</span><span>↵ select</span><span>esc close</span></div></div>`);
    pal.inert = true;
    document.body.appendChild(pal);
    const input = q('input', pal), list = q('.cx-pal-list', pal);
    let shown = [], sel = 0, opener = null;

    const score = (needle, hay) => {
      needle = needle.toLowerCase(); hay = hay.toLowerCase();
      if (!needle) return 1;
      const at = hay.indexOf(needle); if (at >= 0) return 100 - at;
      let k = 0, s = 0;
      for (const ch of hay) if (ch === needle[k]) { k++; s++; }
      return k === needle.length ? s : 0;
    };
    const render = () => {
      const v = input.value.trim();
      shown = cmds.map((c) => ({ c, s: score(v, c.label + ' ' + c.kw) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.c);
      list.innerHTML = shown.length
        ? shown.map((c, i) => `<li role="presentation"><button type="button" role="option" class="cx-pal-item" id="cxOpt${i}" data-i="${i}" aria-selected="${i === 0}"><i class="${c.icon}"></i><span>${esc(c.label)}</span><small>${c.tag}</small></button></li>`).join('')
        : `<li class="cx-pal-none">Nothing matches “${esc(v)}”</li>`;
      sel = 0;
      input.setAttribute('aria-activedescendant', shown.length ? 'cxOpt0' : '');
    };
    const setSel = (i) => {
      const its = qa('.cx-pal-item', list); if (!its.length) return;
      sel = (i + its.length) % its.length;
      its.forEach((b, k) => b.setAttribute('aria-selected', k === sel));
      its[sel].scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', its[sel].id);
    };
    const isOpen = () => pal.classList.contains('show');
    const open = () => {
      if (isOpen() || q('.lightbox.show') || q('.mobile-menu.open')) return;
      opener = document.activeElement;
      input.value = ''; render();
      pal.inert = false; pal.classList.add('show');
      document.body.classList.add('menu-open');
      input.focus();
    };
    const close = () => {
      if (!isOpen()) return;
      pal.classList.remove('show'); pal.inert = true;
      document.body.classList.remove('menu-open');
      if (opener && opener.focus) opener.focus();
    };
    const choose = (i) => { const c = shown[i]; if (!c) return; close(); setTimeout(c.run, 140); };

    pill.addEventListener('click', open);
    input.addEventListener('input', render);
    list.addEventListener('click', (e) => { const b = e.target.closest('.cx-pal-item'); if (b) choose(+b.dataset.i); });
    list.addEventListener('pointermove', (e) => {
      const b = e.target.closest('.cx-pal-item');
      if (b && +b.dataset.i !== sel) {
        qa('.cx-pal-item', list).forEach((x, k) => x.setAttribute('aria-selected', k === +b.dataset.i));
        sel = +b.dataset.i;
      }
    });
    pal.addEventListener('pointerdown', (e) => { if (e.target === pal) close(); });
    pal.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSel(sel + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(sel - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
      else if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { close(); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); isOpen() ? close() : open(); return; }
      const t = e.target;
      const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); open(); }
    });
  })();

  /* =====================================================
     13. EASTER EGG - Konami code
     ===================================================== */
  (() => {
    const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let i = 0;
    addEventListener('keydown', (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      i = k === seq[i] ? i + 1 : (k === seq[0] ? 1 : 0);
      if (i === seq.length) { i = 0; rain(); }
    });
  })();

  /* =====================================================
     14. CONSOLE - a hello for people who look under the hood
     ===================================================== */
  console.log(
    '%c Abhigyan Dhar %c looking under the hood? try Ctrl/Cmd + K, or the Konami code. ',
    'background:#8DB6B0;color:#081A27;font:700 12px monospace;padding:4px 8px;border-radius:4px 0 0 4px',
    'background:#081A27;color:#8DB6B0;font:12px monospace;padding:4px 8px;border-radius:0 4px 4px 0'
  );
})();






/* =========================================================
   30. COOL LAYER 2  (additive - paste at the VERY END of script.js,
   AFTER script-addon.js). Needs style-addon-2.css.
   No existing markup, style or script is changed.
   ========================================================= */
(() => {
  'use strict';

  const q  = (s, c = document) => c.querySelector(s);
  const qa = (s, c = document) => [...c.querySelectorAll(s)];
  const RM    = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = matchMedia('(hover: none), (pointer: coarse)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2  = (n) => String(n).padStart(2, '0');
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const whenReady = (fn) => {
    if (document.documentElement.classList.contains('ready')) fn();
    else addEventListener('portfolio:ready', fn, { once: true });
  };
  const inView = (node, fn, threshold = 0.4) => {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { io.unobserve(e.target); fn(e.target); }
    }), { threshold });
    io.observe(node);
  };

  /* =====================================================
     1. LOADER - live percentage
     ===================================================== */
  (() => {
    const loader = q('#loader'); if (!loader) return;
    const pct = el('div', 'cx-pct', '0%');
    loader.insertBefore(pct, q('.loader-text', loader) || null);
    let v = 0, done = false;
    const t = setInterval(() => { v += (92 - v) * 0.06; if (!done) pct.textContent = Math.round(v) + '%'; }, 50);
    whenReady(() => { done = true; clearInterval(t); pct.textContent = '100%'; });
  })();

  /* =====================================================
     2. BACKGROUND - the grid lights up around the cursor
     ===================================================== */
  (() => {
    if (TOUCH || RM) return;
    const g = el('div', 'cx-gridlit'); g.setAttribute('aria-hidden', 'true');
    document.body.appendChild(g);
    let x = -999, y = -999, cx = x, cy = y, raf = 0;
    const tick = () => {
      cx += (x - cx) * 0.18; cy += (y - cy) * 0.18;
      g.style.setProperty('--cx-x', cx.toFixed(1) + 'px');
      g.style.setProperty('--cx-y', cy.toFixed(1) + 'px');
      raf = (Math.abs(x - cx) > 0.5 || Math.abs(y - cy) > 0.5) ? requestAnimationFrame(tick) : 0;
    };
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (cx < -900) { cx = e.clientX; cy = e.clientY; }
      x = e.clientX; y = e.clientY;
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });
  })();

  /* =====================================================
     3. HERO - depth: the whole block drifts and fades as you scroll away
     ===================================================== */
  (() => {
    const grid = q('.hero-grid');
    if (!grid || TOUCH || RM) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const y = scrollY, h = innerHeight;
      if (y > h * 1.2) { grid.style.translate = ''; grid.style.opacity = ''; return; }
      grid.style.translate = `0 ${(y * 0.12).toFixed(1)}px`;
      grid.style.opacity = clamp(1 - y / (h * 0.85), 0, 1).toFixed(3);
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(apply); }, { passive: true });
    apply();
  })();

  /* =====================================================
     4. TICKER - speeds up with your scroll speed
     ===================================================== */
  (() => {
    const track = q('.cx-track');
    if (!track || RM || !track.getAnimations) return;
    let anim = null, last = scrollY, v = 0, raf = 0;
    const loop = () => {
      anim = anim || track.getAnimations()[0];
      if (!anim) { raf = 0; return; }
      v *= 0.92;
      anim.playbackRate = 1 + Math.min(v / 6, 9);
      if (v > 0.05) raf = requestAnimationFrame(loop);
      else { anim.playbackRate = 1; raf = 0; }
    };
    addEventListener('scroll', () => {
      const d = Math.abs(scrollY - last); last = scrollY;
      v = Math.min(60, v * 0.6 + d);
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
  })();

  /* =====================================================
     5. CERTIFICATIONS - stat chips that count up
     ===================================================== */
  (() => {
    const grid = q('.cert-grid'); if (!grid) return;
    const cards = qa('.cert-card', grid); if (!cards.length) return;
    const certs = cards.reduce((n, c) => n + (qa('li', c).length || 1), 0);
    const row = el('div', 'cx-chips',
      `<span class="cx-chip"><b data-to="${certs}">0</b>certificates</span>` +
      `<span class="cx-chip"><b data-to="${cards.length}">0</b>providers</span>`);
    grid.before(row);
    qa('b', row).forEach((b) => inView(b, () => {
      const to = +b.dataset.to, t0 = performance.now(), dur = 1400;
      const step = (now) => {
        const t = Math.min((now - t0) / dur, 1);
        b.textContent = Math.round(to * (1 - Math.pow(1 - t, 3)));
        if (t < 1) requestAnimationFrame(step);
      };
      RM ? (b.textContent = to) : requestAnimationFrame(step);
    }));
  })();

  /* =====================================================
     6. GALLERY - 3D tilt on each photo + lightbox frame counter
     ===================================================== */
  (() => {
    const items = qa('.gallery-item');
    if (!TOUCH && !RM) items.forEach((g) => {
      let r = null, raf = 0, px = 0, py = 0, has = false;
      g.addEventListener('pointerenter', () => { r = null; });
      g.addEventListener('pointermove', (e) => {
        px = e.clientX; py = e.clientY; has = true;
        if (!raf) raf = requestAnimationFrame(() => {
          raf = 0; if (!has) return;
          if (!r) r = g.getBoundingClientRect();
          const x = (px - r.left) / r.width - 0.5, y = (py - r.top) / r.height - 0.5;
          g.style.transform = `perspective(900px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateY(-4px)`;
        });
      }, { passive: true });
      g.addEventListener('pointerleave', () => { has = false; g.style.transform = ''; });
      scrollFns.push(() => { r = null; });
    });

    const lb = q('.lightbox'); if (!lb || !items.length) return;
    const img = q('img', lb), fig = q('figure', lb); if (!img || !fig) return;
    const n = el('div', 'cx-lb-n'); fig.appendChild(n);
    const upd = () => {
      const i = items.findIndex((it) => { const s = q('img', it); return s && (s.currentSrc || s.src) === img.src; });
      n.textContent = i < 0 ? '' : `${pad2(i + 1)} / ${pad2(items.length)}`;
    };
    new MutationObserver(upd).observe(img, { attributes: true, attributeFilter: ['src'] });
  })();

  /* =====================================================
     7. AWARDS - click one for a confetti burst
     ===================================================== */
  (() => {
    if (RM) return;
    const colors = ['#8DB6B0', '#C8CDCF', '#5D8383'];
    qa('.award-card').forEach((c) => c.addEventListener('click', (e) => {
      for (let i = 0; i < 22; i++) {
        const p = el('i', 'cx-conf'), s = 3 + Math.random() * 5;
        p.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;width:${s}px;height:${s * (Math.random() > 0.5 ? 1 : 2.2)}px;background:${colors[i % 3]}`;
        document.body.appendChild(p);
        const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 110;
        p.animate([
          { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
          { transform: `translate(${(Math.cos(a) * d).toFixed(0)}px,${(Math.sin(a) * d + 70).toFixed(0)}px) rotate(${(Math.random() * 540) | 0}deg)`, opacity: 0 }
        ], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => p.remove();
      }
    }));
  })();

  /* =====================================================
     8. CTA BAND - their own words, big, before Contact
     ===================================================== */
  (() => {
    const contact = q('#contact'); if (!contact) return;
    const band = el('section', 'cx-cta',
      `<a href="#contact" class="cx-cta-link">` +
      `<span class="cx-cta-k">// next up</span>` +
      `<span class="cx-cta-t">Real problem, solved properly.</span>` +
      `<span class="cx-cta-s">Start a conversation <i class="fa-solid fa-arrow-right"></i></span></a>`);
    band.setAttribute('aria-label', 'Get in touch');
    contact.before(band);
  })();

  /* =====================================================
     9. FOOTER - giant wordmark
     ===================================================== */
  (() => {
    const foot = q('footer.footer'); if (!foot) return;
    const name = 'ABHIGYAN DHAR';
    const mark = el('div', 'cx-mark', [...name].map((c) => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join(''));
    mark.setAttribute('aria-hidden', 'true');
    foot.appendChild(mark);
  })();

  /* =====================================================
     10. TAB TITLE - a nudge when you switch away
     ===================================================== */
  (() => {
    const base = document.title;
    document.addEventListener('visibilitychange', () => {
      document.title = document.hidden ? '_ come back soon' : base;
    });
  })();
})();




/* =========================================================
   31. QUICK JUMP BUTTON + LANDLINE PHONE
   (additive - paste at the VERY END of script.js, AFTER script-addon-2.js)
   Needs style-addon-3.css at the end of style.css.
   No existing markup, style or script is changed, and nothing
   inside your commented-out blocks is touched.
   ========================================================= */

/* ---------------------------------------------------------
   A. QUICK JUMP - a round button where the music toggle was.
      It opens the same Ctrl/Cmd + K palette as before.
   --------------------------------------------------------- */
(() => {
  const mac = /Mac|iPhone|iPad/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'qj-btn';
  btn.id = 'quickJumpBtn';
  btn.setAttribute('aria-label', 'Open quick jump');
  btn.innerHTML =
    '<i class="fa-solid fa-terminal" aria-hidden="true"></i>' +
    `<span class="qj-tip" aria-hidden="true">Quick jump<kbd>${mac ? '⌘K' : 'Ctrl K'}</kbd></span>`;
  document.body.appendChild(btn);
  btn.addEventListener('click', () => {
    const pill = document.querySelector('.cx-pal-pill');
    if (pill) pill.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  });
})();

/* ---------------------------------------------------------
   C. CONTACT ART - an old rotary landline. The handset pops
      out of its cradle, rattles as it rings (the coiled cord
      swings and stretches with it), then drops back into the
      same spot. Loops forever; pauses while off-screen.
      Replaces only the old arrow / antenna drawing, inside
      the same box, so size and position stay as they were.
   --------------------------------------------------------- */
(() => {
  let host = document.querySelector('#contact > .sx');
  if (!host) {
    // the old arrow / antenna art has been deleted: build the same kind of box ourselves
    const sec = document.getElementById('contact');
    if (!sec) return;
    host = document.createElement('div');
    host.className = 'sx-x sx';
    host.setAttribute('aria-hidden', 'true');
    host.innerHTML = '<svg viewBox="0 0 200 160"></svg>';
    sec.appendChild(host);
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { host.classList.add('in', 'live'); host.dispatchEvent(new Event('sx:live')); }
      else { host.classList.remove('live'); host.dispatchEvent(new Event('sx:idle')); }
    }), { rootMargin: '0px 0px -8% 0px' });
    const watch = () => io.observe(host);
    if (document.documentElement.classList.contains('ready')) watch();
    else window.addEventListener('portfolio:ready', watch, { once: true });
  }
  const svg = host.querySelector('svg');
  if (!svg) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const CX = 72, HY = 78;                 // handset rest position
  const BX = 134.5, BY = 130;             // where the cord meets the base
  const LEN = 100, COILS = 13, PTS = 112, T = 7.2;
  const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2);

  let holes = '';
  for (let i = 0; i < 10; i++) {
    const a = (46 + i * 27) * Math.PI / 180;
    holes += `<circle class="m thin" cx="${f1(72 + Math.cos(a) * 13.4)}" cy="${f1(127 + Math.sin(a) * 13.4)}" r="2.7"/>`;
  }

  svg.innerHTML =
    '<g id="phRoot">' +
      '<path id="phCord" class="ph-cord sv" d="M0 0"/>' +
      '<path class="draw fa" pathLength="1" d="M6 152H138L132 116Q130 100 114 100H30Q14 100 12 116Z"/>' +
      '<path class="m dim thin" d="M16 144H128"/>' +
      '<circle class="draw" pathLength="1" style="--d:.3s" cx="72" cy="127" r="20"/>' +
      '<circle class="m thin" cx="72" cy="127" r="7.5"/><circle class="f" cx="72" cy="127" r="1.5"/>' +
      holes +
      '<path class="sv thin" d="M88 134.1L93.9 136.8"/>' +
      '<rect class="fa" x="61" y="77" width="6" height="23" rx="2.4"/><rect class="fa" x="77" y="77" width="6" height="23" rx="2.4"/>' +
      `<circle class="fs" cx="${BX}" cy="${BY}" r="2.2"/>` +
      '<g id="phHand">' +
        '<path class="draw fa sv" pathLength="1" style="--d:.5s" d="M-48 22V4Q-48 -14 -30 -14H30Q48 -14 48 4V22H22V6Q22 -2 14 -2H-14Q-22 -2 -22 6V22Z"/>' +
        '<path class="sv thin dim" d="M-26 -8H26"/>' +
        '<circle class="fs" cx="48" cy="12" r="2"/>' +
        '<g id="phMk" class="ph-mk"><path class="sv thin" d="M-54 -6L-63 -10M-56 3L-66 3M-54 12L-63 16M54 -6L63 -10M56 3L66 3M54 12L63 16"/></g>' +
      '</g>' +
    '</g>' +
    '<text id="phTx" class="fs mono ph-tx" x="10" y="159" style="font-size:8px">incoming call…</text>';

  const root = svg.querySelector('#phRoot'), hand = svg.querySelector('#phHand');
  const cord = svg.querySelector('#phCord'), mk = svg.querySelector('#phMk'), tx = svg.querySelector('#phTx');

  const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const outBack = (p) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const win = (x, a, b, e) => sm((x - a) / e) * sm((b - x) / e);

  // the cord's middle control point is a damped spring, so it lags, swings and settles
  let sx = 0, sy = 0, vx = 0, vy = 0, seeded = false;

  const render = (t, dt) => {
    const tt = Math.max(0, t), w = tt * 2 * Math.PI;
    let dx = 0, dy = 0, rot = 0, env = 0, bx = 0, by = 0, label = false;

    if (tt >= 0.9 && tt < 1.7) {                       // pops out of the cradle
      const e = outBack((tt - 0.9) / 0.8); dy = -34 * e; rot = -7 * e; label = true;
    } else if (tt >= 1.7 && tt < 4.9) {                // hovers and rings: ring-ring ... ring-ring
      dy = -34; rot = -7; label = true;
      const x = (tt - 1.7) % 1.6;
      env = Math.max(win(x, 0, 0.4, 0.05), win(x, 0.55, 0.95, 0.05));
      dy += 1.4 * Math.sin(w * 0.9) * sm((tt - 1.7) / 0.3) * sm((4.9 - tt) / 0.3);
    } else if (tt >= 4.9 && tt < 5.8) {                // lowered back into the same spot
      const e = inOut((tt - 4.9) / 0.9); dy = -34 * (1 - e); rot = -7 * (1 - e); label = tt < 5.3;
    } else if (tt >= 5.8 && tt < 6.2) {                // the little "clack" of the body
      const q = (tt - 5.8) / 0.4; by = 1.6 * Math.sin(Math.PI * q) * (1 - q);
    }
    if (env > 0) {
      rot += env * 3.6 * Math.sin(w * 13);
      dx  += env * 1.3 * Math.sin(w * 13 + 1.3);
      dy  += env * 1.0 * Math.sin(w * 26);
      bx   = env * 0.8 * Math.sin(w * 13 + 0.6);
      by  += env * 0.5 * Math.sin(w * 26 + 1);
    }

    hand.setAttribute('transform', `translate(${f2(CX + dx)} ${f2(HY + dy)}) rotate(${f2(rot)})`);
    root.setAttribute('transform', `translate(${f2(bx)} ${f2(by)})`);
    mk.style.opacity = f2(env);
    tx.style.opacity = label ? f2(0.35 + 0.65 * env) : '0';

    // cord: handset anchor -> base anchor, slack depends on how far apart they are
    const r = rot * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    const ax = CX + dx + cs * 48 - sn * 12, ay = HY + dy + sn * 48 + cs * 12;
    const ux = BX - ax, uy = BY - ay, d = Math.hypot(ux, uy) || 1;
    const sag = Math.sqrt(Math.max(0, 3 * d * (LEN - d) / 8));
    const tx_ = (ax + BX) / 2 + (uy / d) * 2 * sag, ty_ = (ay + BY) / 2 + (-ux / d) * 2 * sag;
    if (!seeded) { sx = tx_; sy = ty_; seeded = true; }
    for (let rem = dt; rem > 0;) {
      const h = Math.min(rem, 1 / 120); rem -= h;
      vx += ((tx_ - sx) * 150 - vx * 8) * h; vy += ((ty_ - sy) * 150 - vy * 8) * h;
      sx += vx * h; sy += vy * h;
    }

    let dstr = '';
    for (let i = 0; i <= PTS; i++) {
      const s = i / PTS, u = 1 - s;
      const x = u * u * ax + 2 * u * s * sx + s * s * BX, y = u * u * ay + 2 * u * s * sy + s * s * BY;
      let gx = 2 * u * (sx - ax) + 2 * s * (BX - sx), gy = 2 * u * (sy - ay) + 2 * s * (BY - sy);
      const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      const k = sm(s / 0.07) * sm((1 - s) / 0.07);                      // straight ends, coiled middle
      const th = 2 * Math.PI * COILS * s;
      const rr = 4.2 * k * (1 + 0.2 * env * Math.sin(w * 13 + s * 18));
      const px = x + (-gy) * rr * Math.cos(th) + gx * rr * 0.9 * Math.sin(th);
      const py = y + gx * rr * Math.cos(th) + gy * rr * 0.9 * Math.sin(th);
      dstr += (i ? 'L' : 'M') + f1(px) + ' ' + f1(py);
    }
    cord.setAttribute('d', dstr);
  };

  render(0, 0);
  if (RM) return;

  let raf = 0, last = 0, clock = -1.4;     // start a little early so the drawing finishes first
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    clock += dt; if (clock >= T) clock -= T;
    render(clock, dt);
    raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  host.addEventListener('sx:live', start);
  host.addEventListener('sx:idle', () => { cancelAnimationFrame(raf); raf = 0; });
  if (host.classList.contains('live')) start();
})();

/* =========================================================
   PROJECT TREE FIG  -  ported from project-tree/tree.js (Part B)
   Grows the interactive tree figure inside the landing page's
   #projects section: roots + root chips, foliage, vines, apples
   built from #project-data, falling leaves, and the hover / pin /
   tap fruit inspector. Page chrome (loader, cursor, reveal, nav,
   magnetic, ripple, spotlight, to-top) is handled by script.js.
   ========================================================= */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const TAU = Math.PI * 2;
  const NS = 'http://www.w3.org/2000/svg';

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const svgEl = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) {
      if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(n);
    return n;
  };

  const svg = $('#treeSvg');
  const dataHost = $('#project-data');
  if (!svg || !dataHost) return;

  // Every CSS animation inside the tree pauses while the tree is off screen (see style.css).
  if ('IntersectionObserver' in window) {
    const treeSec = svg.closest('section') || svg;
    new IntersectionObserver((es) => { treeSec.classList.toggle('perf-live', es[0].isIntersecting); }, { threshold: 0.01 }).observe(svg);
  } else treeSec.classList.add('perf-live');

  const layer = {
    stars: $('#stars'),
    roots: $('#rootSystem'),
    crownMass: $('#crownMass'),
    foliageBack: $('#foliageBack'),
    vines: $('#vines'),
    foliageMid: $('#foliageMid'),
    fruits: $('#fruits'),
    foliageFront: $('#foliageFront'),
    motes: $('#motes'),
    rootLabels: $('#rootLabels'),
    falling: $('#fallingLeaves')
  };
  const inspector = $('#inspector');
  const inspBody = $('#inspBody');
  const inspState = $('#inspState');
  const inspClose = $('#inspClose');
  const sheetBackdrop = $('#sheetBackdrop');
  const desktopMQ = window.matchMedia('(min-width: 1040px)');

  /* ---------- read the repeatable project blocks ---------- */
  const text = (el) => (el ? el.textContent.trim() : '');
  const projects = $$('.project', dataHost).map((el) => ({
    name: el.dataset.name || 'Untitled project',
    slug: el.dataset.slug || '',
    logo: el.dataset.logo || '',
    url: el.dataset.url || '',
    status: el.dataset.status === 'paused' ? 'paused' : 'live',
    tech: (el.dataset.tech || '').split(',').map((s) => s.trim()).filter(Boolean),
    tagline: el.dataset.tagline || '',
    desc: text($('.pf-desc', el)),
    more: $('.pf-more', el) ? $('.pf-more', el).innerHTML.trim() : '',
    extra: text($('.pf-extra', el)),
    note: text($('.pf-note', el))
  }));
  if (!projects.length) return;


  const initials = (name) => {
    const words = String(name).replace(/[^A-Za-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  };
  const hostOf = (url) => {
    try { return new URL(url, window.location.href).host.replace(/^www\./, ''); } catch (_) { return ''; }
  };

  const mobileMQ = window.matchMedia('(max-width: 700px)');
  let drawRootLabels = () => {};

  /* ---------- static random sky + roots + root vocabulary chips ---------- */
  (() => {
    // stars
    for (let i = 0; i < 42; i++) {
      const c = svgEl('circle', {
        class: 'star' + (Math.random() > 0.55 ? ' tw' : ''),
        cx: rand(40, 1160).toFixed(1), cy: rand(20, 540).toFixed(1),
        r: rand(0.7, 2.1).toFixed(2), opacity: rand(0.18, 0.6).toFixed(2)
      }, layer.stars);
      c.style.setProperty('--d', (-rand(0, 4)).toFixed(2) + 's');
    }

    // roots - glowing teal/silver lines fanning from the trunk base
    const roots = [
      ['M 586 758 C 520 782 448 792 360 826 C 300 848 236 858 168 862', 11],
      ['M 580 760 C 490 802 388 816 286 862 C 262 872 236 882 206 888', 8],
      ['M 592 764 C 540 808 480 838 404 872 C 388 880 372 886 352 890', 6.5],
      ['M 566 766 C 500 774 428 776 360 790', 5],
      ['M 598 768 C 566 810 520 856 458 884', 4.5],
      ['M 614 758 C 680 782 752 792 840 826 C 900 848 964 858 1032 862', 11],
      ['M 620 760 C 710 802 812 816 914 862 C 938 872 964 882 994 888', 8],
      ['M 608 764 C 660 808 720 838 796 872 C 812 880 828 886 848 890', 6.5],
      ['M 634 766 C 700 774 772 776 840 790', 5],
      ['M 602 768 C 634 810 680 856 742 884', 4.5],
      ['M 556 772 C 512 788 470 806 440 830', 3.2],
      ['M 644 772 C 688 788 730 806 760 830', 3.2]
    ];
    roots.forEach(([d, w], i) => {
      svgEl('path', { class: 'root', d, 'stroke-width': w, opacity: (1 - i * 0.015).toFixed(2) }, layer.roots);
      if (i < 10) {
        svgEl('path', { class: 'root-light', d, 'stroke-width': Math.max(1, w * 0.22), transform: 'translate(0 -2)' }, layer.roots);
      }
    });
    // flowing pulses along the four main roots
    [roots[0][0], roots[1][0], roots[5][0], roots[6][0]].forEach((d, i) => {
      const p = svgEl('path', { class: 'root-vein', d, pathLength: 1 }, layer.roots);
      p.style.animationDelay = (-i * 1.4) + 's';
    });
    // root tip nodes
    [[168, 862], [206, 888], [352, 890], [360, 790], [458, 884], [1032, 862], [994, 888], [848, 890], [840, 790], [742, 884], [440, 830], [760, 830]]
      .forEach(([x, y], i) => svgEl('circle', { class: 'root-node', cx: x, cy: y, r: i < 2 ? 3.6 : 2.6, opacity: 0.75 - (i % 3) * 0.14 }, layer.roots));

    // root vocabulary chips - two centred rows sitting on the roots.
    // On small screens they are drawn larger so the root words stay readable.
    const rows = [
      ['AI', 'TECH', 'PYTHON', 'ML', 'WIN'],
      ['HTML', 'CSS', 'JS', 'WEB', 'ACHIEVE']
    ];
    drawRootLabels = (big) => {
      layer.rootLabels.innerHTML = '';
      const FS = big ? 44 : 19, H = big ? 64 : 34, PAD = 15, GAP = big ? 12 : 13, TICK = big ? 11 : 8;
      const RX = big ? 15 : 10;
      const widthOf = (s) => Math.round(s.length * FS * 0.64 + PAD * 2 + TICK + 8);
      rows.forEach((row, r) => {
        const ws = row.map(widthOf);
        const total = ws.reduce((a, b) => a + b, 0) + GAP * (row.length - 1);
        let x = 600 - total / 2;
        const cy = big ? (r === 0 ? 790 : 858) : (r === 0 ? 806 : 850);
        row.forEach((word, i) => {
          const w = ws[i];
          const g = svgEl('g', { class: 'root-chip' }, layer.rootLabels);
          svgEl('rect', { class: 'chip-bg', x: x.toFixed(1), y: cy - H / 2, width: w, height: H, rx: RX }, g);
          svgEl('rect', { class: 'chip-tick', x: (x + PAD).toFixed(1), y: cy - TICK / 2, width: TICK, height: TICK, rx: 2 }, g);
          const t = svgEl('text', {
            class: 'chip-text', x: (x + PAD + TICK + 8).toFixed(1), y: cy + FS * 0.35, textLength: w - PAD * 2 - TICK - 8,
            lengthAdjust: 'spacing'
          }, g);
          t.style.fontSize = FS + 'px';
          t.textContent = word;
          x += w + GAP;
        });
      });
    };
    drawRootLabels(mobileMQ.matches);
  })();

  /* ---------- foliage, vines, motes (regenerated on every placement) ---------- */
  const CANOPY = { cx: 600, cy: 288, rx: 478, ry: 276 };
  const pointInCanopy = (minR = 0, maxR = 1) => {
    const a = Math.random() * TAU;
    const rr = Math.sqrt(rand(minR * minR, maxR * maxR));
    return { x: CANOPY.cx + Math.cos(a) * rr * CANOPY.rx, y: CANOPY.cy + Math.sin(a) * rr * CANOPY.ry, a };
  };
  const clearOfTrunk = (x, y) => !(Math.abs(x - 600) < 112 && y > 505);

  function growLeaves(group, count, opts) {
    const fills = opts.fills;
    for (let i = 0; i < count; i++) {
      let pt, guard = 0;
      do { pt = pointInCanopy(opts.minR, opts.maxR); guard++; } while (!clearOfTrunk(pt.x, pt.y) && guard < 30);
      const scale = rand(opts.minS, opts.maxS);
      const deg = (pt.a * 180) / Math.PI + rand(-55, 55) + (opts.bias || 0);
      const g = svgEl('g', {
        transform: `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${deg.toFixed(1)})`,
        opacity: rand(opts.minO, opts.maxO).toFixed(2)
      }, group);
      const fill = pick(fills);
      svgEl('use', { href: '#leaf', transform: `scale(${scale.toFixed(2)})`, fill }, g);
      if (opts.veins && scale > 0.62) {
        svgEl('use', { href: '#leafVein', transform: `scale(${scale.toFixed(2)})`, fill: 'none', stroke: 'rgba(5,22,31,.4)', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, g);
      }
    }
  }

  function drawCrownMass() {
    layer.crownMass.innerHTML = '';
    // radial-gradient blobs only (no blur filter) so the swaying crown stays smooth on low-end phones
    const mass = svgEl('g', {}, layer.crownMass);
    for (let i = 0; i < 24; i++) {
      let pt, guard = 0;
      do { pt = pointInCanopy(0, 0.86); guard++; } while (!clearOfTrunk(pt.x, pt.y - 36) && guard < 20);
      svgEl('ellipse', {
        cx: pt.x.toFixed(1), cy: (pt.y - 6).toFixed(1),
        rx: rand(78, 136).toFixed(1), ry: rand(58, 102).toFixed(1),
        fill: 'url(#gCrownMass)', opacity: rand(0.26, 0.5).toFixed(2)
      }, mass);
    }
  }

  const VINE_ANCHORS = [
    [350, 344], [392, 402], [344, 484], [432, 527], [468, 466], [502, 356], [548, 458],
    [580, 236], [566, 300], [598, 424], [640, 322], [670, 440], [696, 370], [758, 354],
    [772, 248], [782, 384], [822, 428], [848, 340], [878, 388], [920, 352], [778, 554], [838, 526]
  ];
  function growVines() {
    layer.vines.innerHTML = '';
    const anchors = shuffle(VINE_ANCHORS).slice(0, 14);
    anchors.forEach(([ax, ay]) => {
      const len = rand(74, 152);
      const dir = Math.random() > 0.5 ? 1 : -1;
      const ex = ax + dir * rand(4, 20), ey = ay + len;
      const d = `M ${ax} ${ay} C ${ax + dir * 22} ${ay + len * 0.32}, ${ax - dir * 24} ${ay + len * 0.66}, ${ex} ${ey}`;
      const g = svgEl('g', { class: 'vine' }, layer.vines);
      g.style.setProperty('--ox', ax + 'px');
      g.style.setProperty('--oy', ay + 'px');
      g.style.setProperty('--dur', rand(5.2, 8.6).toFixed(2) + 's');
      g.style.setProperty('--delay', (-rand(0, 6)).toFixed(2) + 's');
      g.style.setProperty('--amp', rand(1.6, 3.4).toFixed(2) + 'deg');

      svgEl('circle', { class: 'vine-halo', cx: ex, cy: ey, r: 13, opacity: 0.5 }, g);
      svgEl('path', { class: 'vine-line', d }, g);
      const pulse = svgEl('path', { class: 'vine-pulse', d, pathLength: 1 }, g);
      pulse.style.setProperty('--pd', (-rand(0, 4.8)).toFixed(2) + 's');
      // a couple of slim leaves riding the vine
      const nLeaves = 2 + (Math.random() > 0.5 ? 1 : 0);
      for (let i = 0; i < nLeaves; i++) {
        const t = rand(0.28, 0.94);
        const lx = ax + dir * 22 * t + (ex - ax - dir * 22 * t) * t;
        const ly = ay + len * t;
        const side = Math.random() > 0.5 ? 1 : -1;
        const lg = svgEl('g', { transform: `translate(${(lx + side * 3).toFixed(1)} ${ly.toFixed(1)}) rotate(${(side > 0 ? 22 : 158) + rand(-18, 18)} )` }, g);
        svgEl('use', { href: '#leafSlim', transform: `scale(${rand(0.5, 0.78).toFixed(2)})`, fill: pick(['url(#gLeafB)', 'url(#gLeafD)', 'url(#gLeafA)']), opacity: rand(0.72, 0.95).toFixed(2) }, lg);
      }
      svgEl('circle', { class: 'vine-dew', cx: ex, cy: ey, r: rand(2.4, 3.8).toFixed(1) }, g);
    });
  }

  function growMotes() {
    layer.motes.innerHTML = '';
    for (let i = 0; i < 20; i++) {
      const pt = pointInCanopy(0.15, 0.95);
      const c = svgEl('circle', { class: 'mote', cx: pt.x.toFixed(1), cy: pt.y.toFixed(1), r: rand(1.4, 3.1).toFixed(1) }, layer.motes);
      c.style.setProperty('--dur', rand(6, 11).toFixed(1) + 's');
      c.style.setProperty('--delay', (-rand(0, 9)).toFixed(2) + 's');
      c.style.setProperty('--dx', rand(-10, 10).toFixed(1) + 'px');
    }
  }

  function growStaticFoliage() {
    layer.foliageBack.innerHTML = '';
    layer.foliageMid.innerHTML = '';
    layer.foliageFront.innerHTML = '';
    layer.vines.innerHTML = '';
    layer.motes.innerHTML = '';
    drawCrownMass();
    growLeaves(layer.foliageBack, 92, { minR: 0, maxR: 0.95, minS: 0.74, maxS: 1.3, fills: ['url(#gLeafC)', 'url(#gLeafC)', 'url(#gLeafA)', 'url(#gLeafB)'], minO: 0.5, maxO: 0.9, veins: true });
    growLeaves(layer.foliageMid, 54, { minR: 0.2, maxR: 1.0, minS: 0.56, maxS: 0.94, fills: ['url(#gLeafB)', 'url(#gLeafA)', 'url(#gLeafD)', 'url(#gLeafC)'], minO: 0.72, maxO: 0.96, veins: true });
    growVines();
    layer.foliageFront.innerHTML = '';
    growMotes();
  }

  // Foreground leaves are placed AFTER the fruit positions are known, and only
  // where they cannot cover an apple, its logo plate or its name.
  function drawFrontLeaves(placed) {
    layer.foliageFront.innerHTML = '';
    const fills = ['url(#gLeafD)', 'url(#gLeafB)', 'url(#gLeafA)'];
    let added = 0, tries = 0;
    while (added < 22 && tries < 800) {
      tries++;
      const pt = pointInCanopy(0.5, 1.03);
      if (!clearOfTrunk(pt.x, pt.y)) continue;
      let blocked = false;
      for (const f of placed) {
        const dx = (pt.x - f.x) / (0.8 * f.s);
        const dy = (pt.y - f.y - 0.05 * f.s) / (0.9 * f.s);
        if (dx * dx + dy * dy < 1) { blocked = true; break; }
      }
      if (blocked) continue;
      const scale = rand(0.46, 0.74);
      const deg = (pt.a * 180) / Math.PI + rand(-55, 55);
      const g = svgEl('g', {
        transform: `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${deg.toFixed(1)})`,
        opacity: rand(0.82, 0.98).toFixed(2)
      }, layer.foliageFront);
      svgEl('use', { href: '#leaf', transform: `scale(${scale.toFixed(2)})`, fill: pick(fills) }, g);
      added++;
    }
  }

  /* ---------- fruit artwork ---------- */
  const APPLE_D = 'M 0 -32 C -10 -46 -32 -50 -44 -36 C -60 -18 -59 12 -48 31 C -40 45 -25 55 -11 49 C -6 47 -2 44 0 44 C 2 44 6 47 11 49 C 25 55 40 45 48 31 C 59 12 60 -18 44 -36 C 32 -50 10 -46 0 -32 Z';
  const PLATE = { x: -26, y: -30, w: 52, h: 52, rx: 12.5 };
  const fruitDefs = svgEl('defs', { id: 'fruitDefs' });
  svg.insertBefore(fruitDefs, svg.firstChild);

  let fruitSeq = 0;
  const fruitNodes = [];
  let lastPlacement = [];
  let lastScale = 0;

  function nameFontSize(name) {
    const n = name.length;
    if (n > 18) return 8.0;
    if (n > 14) return 8.6;
    if (n > 10) return 9.2;
    return 9.8;
  }

  function makeFruit(p, i, total, pos, defsParent) {
    const k = pos.s / 100;
    const clipId = `plateClip-${fruitSeq++}`;
    const cp = svgEl('clipPath', { id: clipId }, defsParent);
    svgEl('rect', { x: PLATE.x, y: PLATE.y, width: PLATE.w, height: PLATE.h, rx: PLATE.rx }, cp);

    const g = svgEl('g', { class: 'fruit' + (p.status === 'paused' ? ' is-paused' : ''), 'data-index': i, tabindex: 0, role: 'button', 'aria-pressed': 'false' }, layer.fruits);
    g.setAttribute('transform', `translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)}) rotate(${pos.rot.toFixed(2)}) scale(${k.toFixed(4)})`);
    g.setAttribute('aria-label', `${p.name}, fruit ${i + 1} of ${total}. ${p.tech.join(', ')}.${p.status === 'paused' ? ' Paused.' : ' Live.'}`);
    g.style.setProperty('--bob', (-rand(0, 7)).toFixed(2) + 's');
    g.style.setProperty('--bdur', rand(6.2, 9.2).toFixed(2) + 's');

    const bob = svgEl('g', { class: 'fruit-bob' }, g);
    const inner = svgEl('g', { class: 'fruit-inner' }, bob);

    // halo, ping, HUD
    svgEl('ellipse', { class: 'fruit-halo', cx: 0, cy: -4, rx: 84, ry: 78, fill: 'url(#gHalo)' }, inner);
    svgEl('circle', { class: 'fruit-ping', cx: 0, cy: -2, r: 62 }, inner);
    const hud = svgEl('g', { class: 'fruit-hud' }, inner);
    ['M -60 -44 V -58 H -46', 'M 46 -58 H 60 V -44', 'M -60 40 V 54 H -46', 'M 46 54 H 60 V 40'].forEach((d) => {
      svgEl('path', { class: 'hud-corner', d }, hud);
    });
    const idT = svgEl('text', { class: 'fruit-id', x: -60, y: -64 }, hud);
    idT.textContent = String(i + 1).padStart(2, '0');

    // body
    const body = svgEl('g', { class: 'fruit-body' }, inner);
    svgEl('path', { d: APPLE_D, fill: 'url(#gApple)' }, body);
    svgEl('path', { d: APPLE_D, fill: 'url(#gAppleShade)' }, body);
    svgEl('path', { class: 'apple-rim', d: APPLE_D }, body);
    svgEl('ellipse', { class: 'apple-gloss', cx: -45, cy: -13, rx: 5.2, ry: 13.5, transform: 'rotate(24 -45 -13)' }, body);

    // stem + leaf
    svgEl('path', { d: 'M 0 -32 C -1 -44 3 -55 9 -62', fill: 'none', stroke: 'url(#gStem)', 'stroke-width': 5.4, 'stroke-linecap': 'round' }, body);
    const leafG = svgEl('g', { class: 'fruit-leaf-group' }, body);
    svgEl('path', { d: 'M 6 -52 C 16 -70 38 -75 51 -64 C 41 -48 20 -44 6 -52 Z', fill: 'url(#gLeafFruit)' }, leafG);
    svgEl('path', { d: 'M 12 -54 C 24 -58 37 -63 46 -64', fill: 'none', stroke: 'rgba(6,26,36,.42)', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, leafG);

    // logo plate: clipped rounded square, never overflows
    svgEl('rect', { x: PLATE.x, y: PLATE.y, width: PLATE.w, height: PLATE.h, rx: PLATE.rx, fill: 'url(#gPlate)' }, body);
    const fb = svgEl('text', { class: 'fruit-fallback', x: 0, y: 7, 'text-anchor': 'middle', 'font-size': 21 }, body);
    fb.textContent = initials(p.name);

    if (p.logo) {
      const img = svgEl('image', {
        x: PLATE.x, y: PLATE.y, width: PLATE.w, height: PLATE.h,
        preserveAspectRatio: 'xMidYMid slice',
        'clip-path': `url(#${clipId})`,
        class: 'fruit-logo'
      }, body);
      img.addEventListener('error', () => img.remove());
      img.setAttribute('href', p.logo);
    }
    svgEl('rect', { x: PLATE.x, y: PLATE.y, width: PLATE.w, height: PLATE.h, rx: PLATE.rx, fill: 'none', stroke: 'rgba(208,238,232,.42)', 'stroke-width': 1.3 }, body);

    // small, quiet name under the logo
    const nameT = svgEl('text', { class: 'fruit-name', x: 0, y: 41, 'text-anchor': 'middle', 'font-size': nameFontSize(p.name) }, body);
    nameT.textContent = p.name;

    // generous invisible hit target
    svgEl('ellipse', { class: 'fruit-hit', cx: 0, cy: -6, rx: 60, ry: 62 }, inner);

    return g;
  }

  /* ---------- random, overlap-free placement ---------- */
  const PLACE = { cx: 600, cy: 288, rx: 482, ry: 294, top: 0.74, side: 0.6, bottom: 0.55 };
  const MIN_S = 88;

  function tryPlace(order, s, tries) {
    const out = [];
    const rxH = PLACE.side * s;
    const xLim = PLACE.rx - rxH - 6;
    const yMin = Math.max(PLACE.cy - PLACE.ry + PLACE.top * s + 12, PLACE.top * s + 15);
    const yMax = PLACE.cy + PLACE.ry - PLACE.bottom * s;
    const yC = (yMin + yMax) / 2, yR = (yMax - yMin) / 2;
    for (const idx of order) {
      let ok = false, best = null, bestPen = Infinity;
      for (let t = 0; t < tries; t++) {
        const a = Math.random() * TAU, rr = Math.sqrt(Math.random());
        const x = PLACE.cx + Math.cos(a) * rr * xLim;
        const y = yC + Math.sin(a) * rr * yR;
        // keep the trunk corridor clear
        if (y > 466 && Math.abs(x - 600) < 118 + 0.28 * s) continue;
        let pen = 0;
        for (const f of out) {
          const dx = x - f.x, dy = y - f.y;
          const d = Math.hypot(dx / (0.56 * (s + f.s)), dy / (0.59 * (s + f.s)));
          if (d < 1.045) pen = Math.max(pen, 1.045 - d);
        }
        if (pen === 0) { out.push({ index: idx, x, y, s, rot: rand(-7, 7) }); ok = true; break; }
        if (pen < bestPen) { bestPen = pen; best = { index: idx, x, y, s, rot: rand(-7, 7) }; }
      }
      if (!ok) {
        if (best && bestPen <= 0.13) out.push(best);
        else return null;
      }
    }
    return out;
  }

  function placeAll(order) {
    let s = 144;
    for (let attempt = 0; attempt < 18 && s >= MIN_S; attempt++) {
      const res = tryPlace(order, s, 1500);
      if (res) return res;
      s *= 0.955;
    }
    // last resort: greedy with smallest allowed size and a mildly soft collision
    const res = tryPlace(order, MIN_S, 4000);
    if (res) return res;
    const out = [];
    for (const idx of order) {
      let best = null, bestPen = Infinity;
      for (let t = 0; t < 6000; t++) {
        const a = Math.random() * TAU, rr = Math.sqrt(Math.random());
        const x = PLACE.cx + Math.cos(a) * rr * (PLACE.rx - 0.6 * MIN_S - 6);
        const y = 300 + Math.sin(a) * rr * (PLACE.ry - 0.55 * MIN_S - 14);
        if (y > 466 && Math.abs(x - 600) < 118 + 0.28 * MIN_S) continue;
        let pen = 0;
        for (const f of out) pen = Math.max(pen, 1.045 - Math.hypot((x - f.x) / (0.56 * (MIN_S + f.s)), (y - f.y) / (0.59 * (MIN_S + f.s))));
        if (pen < bestPen) { bestPen = pen; best = { index: idx, x, y, s: MIN_S, rot: rand(-7, 7) }; if (pen <= 0) break; }
      }
      out.push(best);
    }
    return out;
  }

  /* ---------- inspector state ---------- */
  const state = { pinned: null, preview: null };

  // The inspector lives in the stage grid on desktop. On small screens the pinned
  // sheet and its backdrop are re-parented to <body> so they escape the stage's
  // stacking context and layer above the fixed nav / cursor chrome.
  const inspHome = inspector.parentNode;
  const inspNext = inspector.nextSibling;
  const backdropHome = sheetBackdrop ? sheetBackdrop.parentNode : null;
  function syncSheet() {
    const pinned = state.pinned !== null;
    const mobile = !desktopMQ.matches;
    const open = pinned && mobile;
    if (open) {
      if (sheetBackdrop && sheetBackdrop.parentNode !== document.body) document.body.append(sheetBackdrop);
      if (inspector.parentNode !== document.body) document.body.append(inspector);
    } else {
      if (sheetBackdrop && backdropHome && sheetBackdrop.parentNode !== backdropHome) backdropHome.append(sheetBackdrop);
      if (inspector.parentNode !== inspHome) inspHome.insertBefore(inspector, inspNext && inspNext.parentNode === inspHome ? inspNext : null);
    }
    if (open) void inspector.offsetWidth; // let the sheet transition run after being re-parented
    inspector.classList.toggle('open', open);
    if (sheetBackdrop) sheetBackdrop.classList.toggle('show', open);
    document.body.classList.toggle('sheet-open', open);
  }

  function setPinned(i) {
    state.pinned = (state.pinned === i) ? null : i;
    state.preview = null;
    render();
  }
  function clearAll() {
    if (state.pinned === null && state.preview === null) return;
    state.pinned = null;
    state.preview = null;
    render();
  }
  function setPreview(i) {
    if (!FINE || state.pinned !== null) return;
    if (state.preview === i) return;
    state.preview = i;
    render();
  }
  function clearPreview(i) {
    if (state.preview === null) return;
    if (i !== undefined && state.preview !== i) return;
    state.preview = null;
    render();
  }

  function fillLogo(box, p) {
    box.textContent = '';
    if (p.logo) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        img.remove();
        const s = document.createElement('span');
        s.textContent = initials(p.name);
        box.append(s);
      });
      img.src = p.logo;
      box.append(img);
    } else {
      const s = document.createElement('span');
      s.textContent = initials(p.name);
      box.append(s);
    }
  }

  function renderEmpty() {
    inspBody.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'insp-empty';
    wrap.innerHTML = `<div class="insp-empty-ico"><i class="fa-solid fa-apple-whole" aria-hidden="true"></i></div>
      <h3>Pick a fruit</h3>
      <p>${FINE ? 'Hover a fruit for a quick look, click it to pin the details here.' : 'Tap any apple on the tree to pin its story, stack and live link here.'}</p>`;
    const list = document.createElement('div');
    list.className = 'insp-list';
    const head = document.createElement('div');
    head.className = 'insp-list-h';
    head.innerHTML = `<span>All fruits</span><b>${String(projects.length).padStart(2, '0')}</b>`;
    list.append(head);
    projects.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'insp-item';
      b.dataset.index = String(i);
      const num = document.createElement('span'); num.className = 'ii-num'; num.textContent = String(i + 1).padStart(2, '0');
      const nm = document.createElement('span'); nm.className = 'ii-name'; nm.textContent = p.name;
      const dot = document.createElement('i'); dot.className = 'ii-dot ' + p.status; dot.setAttribute('aria-hidden', 'true');
      b.append(num, nm, dot);
      b.addEventListener('click', () => { state.pinned = i; state.preview = null; render(); });
      list.append(b);
    });
    wrap.append(list);
    inspBody.append(wrap);
  }

  function renderActive(i) {
    const p = projects[i];
    const pinned = state.pinned === i;
    inspBody.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'insp-active';

    const top = document.createElement('div');
    top.className = 'insp-top';
    const logo = document.createElement('div');
    logo.className = 'insp-logo';
    fillLogo(logo, p);
    const titles = document.createElement('div');
    titles.className = 'insp-titles';
    const nm = document.createElement('div');
    nm.className = 'insp-name';
    nm.textContent = p.name;
    titles.append(nm);
    if (p.tagline) {
      const tl = document.createElement('div');
      tl.className = 'insp-tagline';
      tl.textContent = p.tagline;
      titles.append(tl);
    }
    const st = document.createElement('div');
    st.className = 'insp-status ' + p.status;
    const b = document.createElement('b');
    st.append(b, document.createTextNode(p.status === 'paused' ? 'Paused - starting again soon' : 'Live demo available'));
    titles.append(st);
    top.append(logo, titles);
    wrap.append(top);

    const addP = (cls, html, asHTML) => {
      if (!html) return;
      const el = document.createElement('p');
      el.className = cls;
      if (asHTML) el.innerHTML = html; else el.textContent = html;
      wrap.append(el);
    };
    addP('insp-desc', p.desc, false);
    addP('insp-more', p.more, true);
    addP('insp-extra', p.extra, false);
    if (p.note) addP('insp-note', p.note, false);

    if (p.tech.length) {
      const tech = document.createElement('div');
      tech.className = 'insp-tech';
      p.tech.forEach((t) => { const s = document.createElement('span'); s.textContent = t; tech.append(s); });
      wrap.append(tech);
    }

    const actions = document.createElement('div');
    actions.className = 'insp-actions';
    if (p.url) {
      const a = document.createElement('a');
      a.className = 'btn btn-primary btn-sm';
      a.href = p.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.innerHTML = '<i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> Open Live Demo';
      actions.append(a);
    } else {
      const span = document.createElement('span');
      span.className = 'btn btn-ghost btn-sm';
      span.style.opacity = '.7';
      span.style.cursor = 'default';
      span.innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i> Paused - starting again soon';
      actions.append(span);
    }
    const all = document.createElement('a');
    all.className = 'btn btn-ghost btn-sm';
    all.href = 'project/index.html#project-' + (p.slug || slug(p.name));
    all.innerHTML = '<i class="fa-solid fa-layer-group" aria-hidden="true"></i> All projects';
    actions.append(all);
    wrap.append(actions);

    const meta = document.createElement('div');
    meta.className = 'insp-meta';
    const m1 = document.createElement('span'); m1.innerHTML = `Fruit <b>${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}</b>`;
    const m2 = document.createElement('span');
    m2.innerHTML = p.url ? `<b>${hostOf(p.url)}</b>` : `<b>${p.status}</b>`;
    const m3 = document.createElement('span');
    m3.textContent = pinned ? 'pinned' : 'preview';
    meta.append(m1, m2, m3);
    wrap.append(meta);

    inspBody.append(wrap);
  }

  function slug(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }

  function render() {
    const pinned = state.pinned;
    fruitNodes.forEach((f) => {
      const isPin = pinned === f.index;
      f.node.classList.toggle('is-pinned', isPin);
      f.node.classList.toggle('is-preview', pinned === null && state.preview === f.index);
      f.node.setAttribute('aria-pressed', isPin ? 'true' : 'false');
    });
    svg.classList.toggle('has-pin', pinned !== null);
    inspector.classList.toggle('pinned', pinned !== null);

    const active = pinned !== null ? pinned : state.preview;
    if (active !== null && projects[active]) {
      inspState.textContent = pinned !== null ? 'pinned' : 'preview';
      inspState.className = 'insp-state ' + (pinned !== null ? 'pinned' : projects[active].status);
      renderActive(active);
    } else {
      inspState.textContent = 'idle';
      inspState.className = 'insp-state';
      renderEmpty();
    }
    syncSheet();
  }

  /* ---------- grow (or re-grow) the fruits ---------- */
  function rebuildFruits() {
    layer.fruits.innerHTML = '';
    fruitDefs.innerHTML = '';
    fruitNodes.length = 0;
    growStaticFoliage();

    const order = shuffle(projects.map((_, i) => i));
    const placed = placeAll(order) || [];
    // keep array ordered by project index so fruitNodes[i] is project i
    const byIndex = new Map(placed.map((f) => [f.index, f]));
    lastPlacement = placed;
    lastScale = placed.length ? placed[0].s : 0;
    drawFrontLeaves(placed);

    projects.forEach((p, i) => {
      const pos = byIndex.get(i) || { x: 600, y: 300, s: 110, rot: 0 };
      const node = makeFruit(p, i, projects.length, pos, fruitDefs);
      fruitNodes[i] = { node, index: i };

      node.addEventListener('click', (e) => {
        e.stopPropagation();
        setPinned(i);
      });
      node.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        setPreview(i);
      });
      node.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'touch') return;
        clearPreview(i);
      });
      node.addEventListener('focus', () => { setPreview(i); });
      node.addEventListener('blur', () => { clearPreview(i); });
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          setPinned(i);
        }
      });
    });

    if (state.pinned !== null && !projects[state.pinned]) state.pinned = null;
    render();
  }

  /* ---------- events: sheet, backdrop, Esc, empty canvas ---------- */
  if (inspClose) inspClose.addEventListener('click', () => { state.pinned = null; state.preview = null; render(); });
  if (sheetBackdrop) sheetBackdrop.addEventListener('click', () => { state.pinned = null; render(); });
  svg.addEventListener('click', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('.fruit')) return;
    if (state.pinned !== null) { state.pinned = null; render(); }
    else if (state.preview !== null) { state.preview = null; render(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (state.pinned !== null) { state.pinned = null; render(); }
    else if (state.preview !== null) { state.preview = null; render(); }
  });

  /* ---------- regenerate when crossing a layout breakpoint ---------- */
  const onBP = () => {
    state.preview = null;
    drawRootLabels(mobileMQ.matches);
    rebuildFruits();
  };
  if (desktopMQ.addEventListener) {
    desktopMQ.addEventListener('change', onBP);
    mobileMQ.addEventListener('change', onBP);
  } else if (desktopMQ.addListener) {
    desktopMQ.addListener(onBP);
    mobileMQ.addListener(onBP);
  }

  // touch-first devices get tap wording in the captions
  if (!FINE) {
    const cap = $('#treeHelp');
    if (cap) cap.innerHTML = '<span><i class="fa-solid fa-hand-pointer" aria-hidden="true"></i> Tap a fruit to inspect &middot; tap again or tap the backdrop to release</span>';
    const foot = $('.stage-foot-text');
    if (foot) foot.innerHTML = '<i class="fa-solid fa-circle-info" aria-hidden="true"></i> Tap a fruit to pin its details. Tap it again, or tap the backdrop, to release it.';
  }

  /* ---------- falling leaves (continuous, palette gradients only) ---------- */
  (() => {
    if (RM || !layer.falling) return;
    const MAX = 11;
    const leaves = [];
    const fills = ['url(#gLeafB)', 'url(#gLeafD)', 'url(#gLeafA)', 'url(#gLeafC)', 'url(#gLeafB)'];
    const spawn = (prewarm) => {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.92;
      const g = svgEl('g', { class: 'fall-leaf', opacity: 0 }, layer.falling);
      svgEl('use', { href: '#leafSlim', fill: pick(fills), transform: `translate(-17 -5) scale(${rand(0.5, 0.9).toFixed(2)})` }, g);
      const life = rand(6.5, 10.5);
      leaves.push({
        g, life,
        t: prewarm ? -rand(0.2, 5) : 0,
        x0: CANOPY.cx + Math.cos(a) * rr * 430,
        y0: CANOPY.cy + Math.sin(a) * rr * 235 - 30,
        x: 0, y: 0,
        vy: rand(20, 38),
        amp: rand(16, 46), freq: rand(0.45, 0.95), phase: rand(0, TAU),
        rot: rand(0, 360), vr: rand(-60, 60), drift: rand(-20, 20)
      });
    };
    for (let i = 0; i < 5; i++) spawn(true);

    let last = 0, acc = 0, inView = false, onScreen = !document.hidden, raf = 0;

    const frame = (ts) => {
      raf = 0;
      if (!inView || !onScreen) { last = 0; return; }
      if (!last) { last = ts; raf = requestAnimationFrame(frame); return; }
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;

      acc += dt;
      const gap = 0.62;
      while (acc > gap) {
        acc -= gap;
        if (leaves.length < MAX) spawn(false);
      }
      if (acc > gap) acc = 0;

      for (let i = leaves.length - 1; i >= 0; i--) {
        const l = leaves[i];
        l.t += dt;
        l.y = l.y0 + l.vy * l.t;
        l.x = l.x0 + Math.sin(l.t * l.freq * Math.PI + l.phase) * l.amp + l.drift * l.t;
        l.rot += l.vr * dt;
        const fadeIn = Math.min(1, Math.max(0, l.t / 0.9));
        const fadeOut = Math.min(1, Math.max(0, (l.life - l.t) / 1.3));
        const op = Math.min(fadeIn, fadeOut) * 0.85;
        if (l.t > 0) {
          l.g.setAttribute('transform', `translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.rot.toFixed(1)})`);
          l.g.setAttribute('opacity', op.toFixed(2));
        }
        if (l.t > l.life || l.y > 915) {
          l.g.remove();
          leaves.splice(i, 1);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    // run only while the tree is actually on screen; the loop is parked otherwise
    const sync = () => {
      if (inView && onScreen) { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => { inView = entries[0].isIntersecting; sync(); }, { threshold: 0.02 }).observe(svg);
    } else inView = true;
    document.addEventListener('visibilitychange', () => { onScreen = !document.hidden; sync(); });
    sync();
  })();

  /* ---------- go ---------- */
  rebuildFruits();
})();
