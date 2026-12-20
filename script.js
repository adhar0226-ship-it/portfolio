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
  let rx = mx, ry = my, gx = mx, gy = my;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX; my = e.clientY;
    pointer.x = mx; pointer.y = my;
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

  // hover state for interactive elements (delegated, so dynamic nodes work too)
  const HOVER_SEL = 'a, button, input, textarea, .project-card, .gallery-item, .service-card, .skill-card, .blog-card, .award-card, .cert-card, .soft-skill, .testi-card, .contact-item, .skill-tab, .map-wrap, .rd-hit';
  document.addEventListener('pointerover', (e) => {
    const on = !!(e.target.closest && e.target.closest(HOVER_SEL));
    dot.classList.toggle('hover', on);
    ring.classList.toggle('hover', on);
  }, { passive: true });
}

/* spotlight position on surfaces */
(() => {
  const SPOT = '.glass, .project-card, .award-card, .blog-card';
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const c = e.target.closest && e.target.closest(SPOT);
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });
})();

/* =========================================================
   4. PARTICLES (Canvas) - drift away from the cursor
   ========================================================= */
(() => {
  const canvas = $('#particles');
  const ctx = canvas.getContext('2d');
  let w, h;
  const particles = [];
  const COUNT = window.innerWidth < 768 ? 36 : 80;

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  for (let i = 0; i < COUNT; i++) {
    particles.push({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 1.6 + 0.4, a: Math.random() * 0.5 + 0.2
    });
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    particles.forEach(p => {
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
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200, 205, 207, ${p.a})`;
      ctx.fill();
    });
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 13000) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(141, 182, 176, ${0.12 * (1 - d2 / 13000)})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(draw);
  }
  if (!reduceMotion) draw();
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

  let lastY = window.scrollY;
  scrollFns.push(() => {
    const y = window.scrollY;
    const menuOpen = hamburger.classList.contains('open');
    if (y > 200 && !menuOpen) {
      if (y > lastY + 4) nav.classList.add('hidden');
      else if (y < lastY - 4) nav.classList.remove('hidden');
    } else nav.classList.remove('hidden');
    nav.classList.toggle('scrolled', y > 30);
    lastY = y;

    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;

    // active section
    const line = window.innerHeight / 3;
    let cur = sections[0].id, navCur = sections[0].id;
    sections.forEach(s => {
      if (s.getBoundingClientRect().top <= line) {
        cur = s.id;
        if (navIds.has(s.id)) navCur = s.id;
      }
    });
    if (window.innerHeight + y >= document.documentElement.scrollHeight - 4) {
      cur = sections[sections.length - 1].id;
      navCur = 'contact';
    }
    navState.current = cur;
    links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + navCur));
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
  $$('.project-card, .service-card, .skill-card, .award-card, .blog-card').forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const rx = ((y / r.height) - 0.5) * -6;
      const ry = ((x / r.width) - 0.5) * 6;
      card.style.transform = `translateY(-6px) perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    card.addEventListener('mouseleave', () => { card.style.transform = ''; });
  });
}

/* =========================================================
   12. MAGNETIC BUTTONS (uses the `translate` property so it never fights other transforms)
   ========================================================= */
if (!isTouch && !reduceMotion) {
  $$('.magnetic').forEach(btn => {
    btn.addEventListener('mousemove', (e) => {
      const r = btn.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      btn.style.translate = `${x * 0.2}px ${y * 0.25}px`;
    });
    btn.addEventListener('mouseleave', () => { btn.style.translate = ''; });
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

/* =========================================================
   16. CONTACT FORM (frontend validation)
   ========================================================= */
(() => {
  const form = $('#contactForm');
  const success = $('#formSuccess');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let valid = true;
    $$('.form-group', form).forEach(g => g.classList.remove('error'));

    const name = $('#name'), email = $('#email'), message = $('#message');
    if (!name.value.trim()) { name.closest('.form-group').classList.add('error'); valid = false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { email.closest('.form-group').classList.add('error'); valid = false; }
    if (!message.value.trim()) { message.closest('.form-group').classList.add('error'); valid = false; }

    if (valid) {
      success.classList.add('show');
      form.reset();
      setTimeout(() => success.classList.remove('show'), 5000);
    }
  });
})();

/* =========================================================
   17. AMBIENT SOUND (Web Audio API - soft pad)
   ========================================================= */
(() => {
  const btn = $('#musicToggle');
  const icon = $('#musicIcon');
  let ctx, masterGain, started = false, playing = false;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;
    filter.Q.value = 0.4;
    filter.connect(masterGain);

    const freqs = [110, 164.81, 220, 277.18, 329.63];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.value = 0.18 / freqs.length;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.05 + i * 0.03;
      lfoGain.gain.value = f * 0.008;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      osc.connect(g);
      g.connect(filter);
      osc.start();
      lfo.start();
    });
  }

  function play() {
    if (!started) { build(); started = true; }
    if (ctx.state === 'suspended') ctx.resume();
    masterGain.gain.cancelScheduledValues(ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 1.5);
    playing = true;
    btn.classList.add('playing');
    icon.className = 'fa-solid fa-music';
  }
  function stop() {
    if (!started) return;
    masterGain.gain.cancelScheduledValues(ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
    playing = false;
    btn.classList.remove('playing');
    icon.className = 'fa-solid fa-volume-xmark';
  }

  btn.addEventListener('click', () => playing ? stop() : play());
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
})();

/* =========================================================
   18. PARALLAX (subtle) - uses `translate` so reveal/animations are untouched
   ========================================================= */
(() => {
  if (isTouch || reduceMotion) return;
  const portrait = $('#portraitWrap');
  const blobs = $$('.bg-blob');
  let mx = 0, my = 0, fx = 0, fy = 0;
  window.addEventListener('mousemove', (e) => {
    mx = (e.clientX / window.innerWidth - 0.5) * 2;
    my = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });
  (function loop() {
    fx += (mx - fx) * 0.06;
    fy += (my - fy) * 0.06;
    if (portrait) portrait.style.translate = `${fx * 12}px ${fy * 12}px`;
    blobs.forEach((b, i) => { const k = (i + 1) * 8; b.style.translate = `${fx * k}px ${fy * k}px`; });
    requestAnimationFrame(loop);
  })();
})();

/* =========================================================
   19. FOOTER YEAR
   ========================================================= */
$('#year').textContent = new Date().getFullYear();

/* =========================================================
   20. HIRE ME button - opens contact
   ========================================================= */
$('#hireMeBtn')?.addEventListener('click', (e) => {
  e.preventDefault();
  document.querySelector('#contact').scrollIntoView({ behavior: 'smooth' });
});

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
  draw();
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(host);
  else window.addEventListener('resize', draw);

  const move = (e) => {
    const r = host.getBoundingClientRect();
    hud.classList.add('active');
    place(e.clientX - r.left, e.clientY - r.top);
  };
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerdown', move);
  host.addEventListener('pointerleave', () => hud.classList.remove('active'));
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
  name.addEventListener('pointermove', (e) => {
    chars.forEach(c => {
      const r = c.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      c.style.setProperty('--k', clamp(1 - d / 120, 0, 1).toFixed(3));
    });
  });
  name.addEventListener('pointerleave', () => chars.forEach(c => c.style.setProperty('--k', 0)));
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
  const prog = svgEl('line', { class: 'tl-prog', x1: 12, x2: 12, y1: 0, y2: '100%', pathLength: 1 }, svg);
  const head = svgEl('circle', { class: 'tl-head', cx: 12, cy: 0, r: 5 }, svg);

  const update = () => {
    const r = wrap.getBoundingClientRect();
    const line = window.innerHeight * 0.55;
    const p = clamp((line - r.top) / r.height, 0, 1);
    prog.style.strokeDashoffset = 1 - p;
    head.setAttribute('cy', (p * r.height).toFixed(1));
    items.forEach(it => {
      const d = $('.dot', it).getBoundingClientRect();
      it.classList.toggle('reached', d.top + 9 < line);
    });
  };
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
    ['home', 'Home'], ['about', 'About'], ['skills', 'Skills'], ['timeline', 'Journey'],
    ['services', 'Services'], ['projects', 'Work'], ['gallery', 'Gallery'],
    ['certifications', 'Certs'], ['awards', 'Awards'], ['blog', 'Blog'], ['contact', 'Contact']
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
    const open = p.weekday !== 'Sun' && hour >= 9 && hour < 20;
    status.classList.toggle('on', open);
    status.textContent = open ? 'Online now' : 'Away - back 9 AM IST, Mon-Sat';
  };
  tick();
  setInterval(tick, 1000);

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
    return { g, halo, core, b: 0, since: 999, moved: false };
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
    beam.style.transform = `rotate(${(ang + jit - BEAM_AT).toFixed(2)}deg)`;
    beam.style.opacity = inten > 0.12 ? (1 - Math.random() * inten * 0.55).toFixed(2) : '1';
    scope.setAttribute('transform', inten > 0.12 ? `translate(${((Math.random() - 0.5) * inten * 7).toFixed(1)} 0)` : '');

    // contacts
    blips.forEach(bl => {
      const since = (((ang - bl.b) % 360) + 360) % 360;
      if (since < bl.since - 180) bl.moved = false;           // beam just swept it
      bl.since = since;
      const op = Math.exp(-since / 80);
      bl.core.style.opacity = op.toFixed(3);
      bl.halo.style.opacity = (op * 0.6).toFixed(3);
      bl.halo.setAttribute('r', (3 + (since / 360) * 11).toFixed(1));
      // quietly relocate while it is dark, so the sky keeps changing
      if (!bl.moved && since > 300 && since < 350 && Math.random() < 0.012) {
        place(bl, (ang - since + 720) % 360);
        bl.moved = true;
      }
    });

    // interference layer (~30fps is plenty)
    if ((frameN++ & 1) === 0) {
      const p = inten * 0.9 + 0.02, w = vis.x1 - vis.x0, h = vis.y1 - vis.y0;
      for (const n of noise) {
        if (Math.random() < p) {
          n.setAttribute('x', (vis.x0 + Math.random() * w).toFixed(1));
          n.setAttribute('y', (vis.y0 + Math.random() * h).toFixed(1));
          n.setAttribute('width', (1 + Math.random() * 3).toFixed(1));
          n.style.opacity = (Math.random() * (0.25 + inten * 0.7)).toFixed(2);
        } else n.style.opacity = '0';
      }
      for (const b of bands) {
        if (inten > 0.22 && Math.random() < inten * 0.6) {
          const bw = rnd(60, w * 0.9);
          b.setAttribute('x', (vis.x0 + Math.random() * (w - bw)).toFixed(1));
          b.setAttribute('y', (vis.y0 + Math.random() * h).toFixed(1));
          b.setAttribute('width', bw.toFixed(1));
          b.setAttribute('height', rnd(0.8, 3.2).toFixed(1));
          b.style.opacity = (rnd(0.05, 0.22) * inten).toFixed(2);
        } else b.style.opacity = '0';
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
   ========================================================= */
(() => {
  if (isTouch || reduceMotion) return;
  const root = document.documentElement;
  let target = 0, pos = 0, raf = 0, last = 0;
  const maxY = () => Math.max(0, root.scrollHeight - window.innerHeight);

  const frame = (now) => {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    pos += (target - pos) * (1 - Math.pow(0.9, dt * 60));
    if (Math.abs(target - pos) < 0.5) pos = target;
    window.scrollTo(0, pos);
    if (pos === target) { raf = 0; root.style.scrollBehavior = ''; return; }
    raf = requestAnimationFrame(frame);
  };

  window.addEventListener('wheel', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (document.body.classList.contains('menu-open')) return;    // mobile menu / lightbox open
    if (e.target.closest && e.target.closest('textarea')) return;  // let the message box scroll itself
    e.preventDefault();
    if (!raf) {
      pos = target = window.scrollY;
      root.style.scrollBehavior = 'auto';
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? window.innerHeight : 1;
    target = clamp(target + e.deltaY * unit, 0, maxY());
  }, { passive: false });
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

  /* PROJECTS - a page that assembles itself while a cursor clicks through it */
  (() => {
    const sk = (x, y, w, h, i, c = '') => `<rect class="sk ${c}" style="--i:${i}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`;
    corner('projects',
      '<rect class="draw" pathLength="1" x="10" y="12" width="180" height="136" rx="9"/>' +
      '<path class="draw m" pathLength="1" style="--d:.3s" d="M10 34H190"/>' +
      '<circle class="f" cx="22" cy="23" r="2.4"/><circle class="ft" cx="31" cy="23" r="2.4"/><circle class="ft" cx="40" cy="23" r="2.4"/>' +
      sk(54, 19, 100, 8, 0) + sk(22, 44, 98, 9, 1) + sk(22, 58, 70, 5, 2) + sk(22, 67, 34, 13, 3, 'btn') +
      sk(130, 44, 48, 36, 4) + sk(22, 96, 48, 38, 5) + sk(76, 96, 48, 38, 6) + sk(130, 96, 48, 38, 7) +
      '<circle class="ring sv thin" cx="39" cy="73" r="8"/>' +
      '<g class="cur"><path d="M0 0l11 5-4.5 1.6L4.6 11z"/></g>');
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

  /* CONTACT - antenna broadcasting, a paper plane en route */
  (() => {
    const arc = (r, s) => { const a = 40 * Math.PI / 180, x = Math.cos(a) * r, y = Math.sin(a) * r; return `M${f1(100 + s * x)} ${f1(52 - y)}A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${f1(100 + s * x)} ${f1(52 + y)}`; };
    const waves = [0, .9, 1.8].map(d => `<path class="wave" style="--d:${d}s" d="${arc(24, 1)}"/><path class="wave" style="--d:${d}s" d="${arc(24, -1)}"/>`).join('');
    const route = 'M8 146C40 100 70 128 104 104S170 80 194 112';
    const el = corner('contact',
      '<path class="draw" pathLength="1" d="M100 148 88 66M100 148l12-82M91 112h18M94 92h12M89 130h22M88 66h24"/>' +
      '<circle class="f" cx="100" cy="52" r="4.5"/>' + waves +
      `<path class="m dim thin" stroke-dasharray="2 6" d="${route}"/>` +
      `<path class="plane" d="M0 0-13-6-9 0-13 6z"><animateMotion dur="7s" repeatCount="indefinite" rotate="auto" path="${route}"/></path>`);
    if (!el) return;
    const s = el.querySelector('svg');
    if (RM) { el.querySelector('animateMotion').remove(); el.querySelector('.plane').setAttribute('transform', 'translate(100 104)'); return; }
    el.addEventListener('sx:idle', () => s.pauseAnimations());
    el.addEventListener('sx:live', () => s.unpauseAnimations());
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
      '<path class="m" d="M140 662v16M1060 662v16M140 670H1060"/><text class="txt" x="600" y="660" text-anchor="middle">TOLERANCE ±0 PX · 1:1</text>' +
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
  const step = () => {
    raf = 0;
    px += (tx - px) * .09; py += (ty - py) * .09;
    if (bg) bg.style.translate = `${f1(px * -14)}px ${f1(py * -10)}px`;
    const vh = innerHeight, rects = new Map();
    flItems.forEach(o => {
      let r = rects.get(o.sec);
      if (!r) { const b = o.sec.getBoundingClientRect(); r = b.bottom < -300 || b.top > vh + 300 ? null : b.top + b.height / 2 - vh / 2; rects.set(o.sec, r === null ? false : r); }
      if (r === false || r === null) return;
      o.el.style.translate = `${f1(px * 10 * o.k * 10)}px ${f1(-r * o.k + py * 10 * o.k * 10)}px`;
    });
    if (Math.abs(tx - px) > .002 || Math.abs(ty - py) > .002) raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
  if (!TOUCH) window.addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2; kick(); }, { passive: true });
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);
  kick();
})();
