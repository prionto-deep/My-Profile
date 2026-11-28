/**
 * motion.js — Scroll choreography and pointer interactions.
 */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let started = false;
let lenis;
let lenisTicker;

function splitHeroName() {
  const heading = document.getElementById('hero-name');
  if (!heading || heading.querySelector('.hero-name-word')) return [];

  const label = heading.textContent.trim();
  if (!label) return [];
  heading.setAttribute('aria-label', label);
  heading.innerHTML = label.split(/\s+/).map((word) => `
    <span class="hero-name-word" aria-hidden="true">${
      Array.from(word).map((character) => `<span class="hero-name-char">${character}</span>`).join('')
    }</span>
  `).join(' ');

  return [...heading.querySelectorAll('.hero-name-char')];
}

function initSmoothScroll() {
  if (reducedMotion.matches || !window.Lenis || !window.gsap) return;

  lenis = new window.Lenis({
    autoRaf: false,
    smoothWheel: true,
    syncTouch: false,
    anchors: true,
  });
  lenis.on('scroll', window.ScrollTrigger.update);
  lenisTicker = (time) => lenis?.raf(time * 1000);
  window.gsap.ticker.add(lenisTicker);
  window.gsap.ticker.lagSmoothing(0);
}

function initCursorAndGrid() {
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const grid = document.querySelector('.grid-overlay');
  const gsap = window.gsap;
  let cursorDot;
  let cursorRing;

  if (finePointer && !reducedMotion.matches) {
    cursorDot = document.createElement('span');
    cursorDot.className = 'custom-cursor custom-cursor--dot';
    cursorRing = document.createElement('span');
    cursorRing.className = 'custom-cursor custom-cursor--ring';
    cursorDot.setAttribute('aria-hidden', 'true');
    cursorRing.setAttribute('aria-hidden', 'true');
    document.body.append(cursorRing, cursorDot);
    document.body.classList.add('has-custom-cursor');

    if (gsap) {
      gsap.set([cursorDot, cursorRing], { xPercent: -50, yPercent: -50 });
    }

    const pointerTargets = 'a, button, .project-card, .idea-card, .timeline-item, input, textarea';
    document.addEventListener('pointerover', (event) => {
      if (event.target.closest(pointerTargets)) cursorRing.classList.add('is-hover');
    });
    document.addEventListener('pointerout', (event) => {
      if (event.target.closest(pointerTargets) && !event.relatedTarget?.closest(pointerTargets)) {
        cursorRing.classList.remove('is-hover');
      }
    });

    window.addEventListener('pointermove', (event) => {
      if (reducedMotion.matches) return;
      if (gsap) {
        gsap.to(cursorDot, { x: event.clientX, y: event.clientY, duration: 0.08, overwrite: true });
        gsap.to(cursorRing, { x: event.clientX, y: event.clientY, duration: 0.2, ease: 'power2.out', overwrite: true });
      } else {
        cursorDot.style.left = `${event.clientX}px`;
        cursorDot.style.top = `${event.clientY}px`;
        cursorRing.style.left = `${event.clientX}px`;
        cursorRing.style.top = `${event.clientY}px`;
      }
    }, { passive: true });
  }

  if (!grid || reducedMotion.matches) return;
  let queued = false;
  let pointerX = 0;
  let pointerY = 0;

  window.addEventListener('pointermove', (event) => {
    if (reducedMotion.matches) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      const shiftX = (pointerX / window.innerWidth - 0.5) * -8;
      const shiftY = (pointerY / window.innerHeight - 0.5) * -8;
      grid.style.setProperty('--grid-shift-x', `${shiftX.toFixed(2)}px`);
      grid.style.setProperty('--grid-shift-y', `${shiftY.toFixed(2)}px`);
      grid.querySelectorAll('.grid-crosshair').forEach((crosshair) => {
        const bounds = crosshair.getBoundingClientRect();
        const distance = Math.hypot(pointerX - bounds.left, pointerY - bounds.top);
        crosshair.style.setProperty('--crosshair-light', `${Math.max(0, 1 - distance / 220)}`);
      });
      queued = false;
    });
  }, { passive: true });
}

function initCardInteractions() {
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!finePointer) return;

  const cards = document.querySelectorAll('.bento-card, .stat-card, .project-card, .idea-card');
  let queued = false;
  let activeCard;
  let pointerX = 0;
  let pointerY = 0;

  cards.forEach((card) => {
    card.addEventListener('pointerenter', () => {
      if (reducedMotion.matches) return;
      activeCard = card;
    });
    card.addEventListener('pointerleave', () => {
      if (reducedMotion.matches) return;
      if (activeCard === card) activeCard = null;
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
      card.style.setProperty('--spotlight-opacity', '0');
    });
    card.addEventListener('pointermove', (event) => {
      if (reducedMotion.matches) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        if (activeCard) {
          const bounds = activeCard.getBoundingClientRect();
          const x = (pointerX - bounds.left) / bounds.width;
          const y = (pointerY - bounds.top) / bounds.height;
          activeCard.style.setProperty('--mouse-x', `${(x * 100).toFixed(1)}%`);
          activeCard.style.setProperty('--mouse-y', `${(y * 100).toFixed(1)}%`);
          activeCard.style.setProperty('--tilt-x', `${((x - 0.5) * 4).toFixed(2)}deg`);
          activeCard.style.setProperty('--tilt-y', `${((0.5 - y) * 4).toFixed(2)}deg`);
          activeCard.style.setProperty('--spotlight-opacity', '1');
        }
        queued = false;
      });
    });
  });
}

function initMagneticInteractions() {
  const gsap = window.gsap;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!gsap || !finePointer || reducedMotion.matches) return;

  document.querySelectorAll('.nav-hire-btn, .btn--primary, .btn--ghost, .chatbot-toggle').forEach((element) => {
    if (element.matches(':disabled')) return;
    const moveX = gsap.quickTo(element, 'x', { duration: 0.35, ease: 'elastic.out(1, 0.45)' });
    const moveY = gsap.quickTo(element, 'y', { duration: 0.35, ease: 'elastic.out(1, 0.45)' });
    element.addEventListener('pointermove', (event) => {
      if (reducedMotion.matches) return;
      const bounds = element.getBoundingClientRect();
      moveX((event.clientX - bounds.left - bounds.width / 2) * 0.12);
      moveY((event.clientY - bounds.top - bounds.height / 2) * 0.12);
    });
    element.addEventListener('pointerleave', () => {
      if (reducedMotion.matches) return;
      moveX(0);
      moveY(0);
    });
  });
}

function revealCards(elements, stagger = 0.08) {
  if (!window.gsap || reducedMotion.matches) {
    elements.forEach((element) => element.classList.add('revealed'));
    return;
  }
  window.gsap.fromTo(elements,
    { y: 22, opacity: 0, scale: 0.985 },
    {
      y: 0,
      opacity: 1,
      scale: 1,
      duration: 0.65,
      stagger,
      ease: 'power3.out',
      clearProps: 'transform',
      scrollTrigger: { trigger: elements[0], start: 'top 88%', once: true },
      onComplete: () => elements.forEach((element) => element.classList.add('revealed')),
    });
}

function animateStatValues(cards, gsap) {
    cards.forEach((card) => {
      const value = card.querySelector('.stat-value');
      const original = value?.textContent.trim();
      const number = original?.match(/^([\d,]+(?:\.\d+)?)([kKmM]?)$/);
      if (!value || !number) return;
      const target = Number(number[1].replaceAll(',', ''));
      const suffix = number[2];
      if (!Number.isFinite(target)) return;

      const counter = { value: 0 };
      gsap.to(counter, {
        value: target,
        duration: 1.15,
        ease: 'power2.out',
        scrollTrigger: { trigger: value, start: 'top 90%', once: true },
        onUpdate: () => {
          value.textContent = `${suffix ? counter.value.toFixed(1) : Math.round(counter.value).toLocaleString()}${suffix}`;
        },
        onComplete: () => { value.textContent = original; },
      });
    });
}

function initScrollAnimations() {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (!gsap || !ScrollTrigger || reducedMotion.matches) {
    document.querySelectorAll('.reveal-section, .reveal-child').forEach((element) => {
      element.classList.add('revealed');
    });
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  document.querySelectorAll('.section-header').forEach((header) => {
    const title = header.querySelector('.section-title');
    const line = header.querySelector('.section-line');
    const timeline = gsap.timeline({
      scrollTrigger: { trigger: header, start: 'top 86%', once: true },
    });
    if (title) timeline.fromTo(title,
      { y: 20, opacity: 0, clipPath: 'inset(0 0 100% 0)' },
      { y: 0, opacity: 1, clipPath: 'inset(0 0 0% 0)', duration: 0.55, ease: 'power3.out' });
    if (line) timeline.fromTo(line,
      { scaleX: 0 },
      { scaleX: 1, duration: 0.7, ease: 'power2.inOut', transformOrigin: 'left center' }, '-=0.25');
  });

  document.querySelectorAll('.reveal-section:not(#hero)').forEach((section) => {
    gsap.fromTo(section,
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.7, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: section, start: 'top 88%', once: true } });
  });

  const statGrid = document.getElementById('stats-grid');
  if (statGrid) {
    const revealStats = () => {
      const cards = [...statGrid.querySelectorAll('.stat-card:not([data-motion-ready])')];
      cards.forEach((card) => card.setAttribute('data-motion-ready', 'true'));
      if (cards.length) {
        revealCards(cards, 0.1);
        animateStatValues(cards, gsap);
      }
    };
    new MutationObserver(revealStats).observe(statGrid, { childList: true });
    revealStats();
  }

  document.querySelectorAll('#projects-grid .project-card, #ideas-grid .idea-card').forEach((card) => {
    gsap.fromTo(card,
      { y: 24, opacity: 0, scale: 0.985 },
      { y: 0, opacity: 1, scale: 1, duration: 0.65, ease: 'power3.out', clearProps: 'transform',
        scrollTrigger: { trigger: card, start: 'top 90%', once: true } });
  });

  const timeline = document.querySelector('.timeline-container');
  if (timeline) {
    gsap.to(timeline, {
      '--timeline-progress': 1,
      ease: 'none',
      scrollTrigger: { trigger: timeline, start: 'top 60%', end: 'bottom 60%', scrub: true },
    });
    timeline.querySelectorAll('.timeline-item').forEach((item) => {
      ScrollTrigger.create({
        trigger: item,
        start: 'top 70%',
        onEnter: () => item.classList.add('is-active'),
        onEnterBack: () => item.classList.add('is-active'),
      });
      gsap.fromTo(item.querySelector('.timeline-desc'),
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out',
          scrollTrigger: { trigger: item, start: 'top 82%', once: true } });
    });
  }
}

function initProjectFilterMotion() {
  const grid = document.getElementById('projects-grid');
  const bar = document.getElementById('project-filter-bar');
  if (!grid || !bar || !window.gsap || reducedMotion.matches) return;

  bar.addEventListener('click', (event) => {
    if (!event.target.closest('.filter-btn')) return;
    const before = new Map([...grid.querySelectorAll('.project-card')].map((card) => [
      card,
      card.getBoundingClientRect(),
    ]));
    requestAnimationFrame(() => {
      grid.querySelectorAll('.project-card:not([data-hidden="true"])').forEach((card) => {
        const old = before.get(card);
        const next = card.getBoundingClientRect();
        if (!old || old.width === 0) {
          window.gsap.fromTo(card, { opacity: 0, y: 12, scale: 0.98 }, {
            opacity: 1, y: 0, scale: 1, duration: 0.35, ease: 'power2.out', clearProps: 'transform,opacity',
          });
          return;
        }
        window.gsap.fromTo(card, {
          x: old.left - next.left,
          y: old.top - next.top,
        }, { x: 0, y: 0, duration: 0.45, ease: 'power3.out', clearProps: 'transform' });
      });
    });
  }, true);
}

function initModalMotion() {
  if (!window.gsap || reducedMotion.matches) return;
  document.addEventListener('portfolio:modal-open', () => {
    const children = document.querySelectorAll('#modal-content > *');
    window.gsap.fromTo(children,
      { y: 14, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.4, stagger: 0.055, ease: 'power2.out', delay: 0.08 });
  });
}

function initHeroSequence() {
  const gsap = window.gsap;
  const nameCharacters = splitHeroName();
  const nav = document.querySelector('.site-nav');
  if (!gsap || reducedMotion.matches) return;

  const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
  if (nav) timeline.fromTo(nav, { y: -24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65 });
  if (nameCharacters.length) {
    timeline.fromTo(nameCharacters,
      { yPercent: 115, clipPath: 'inset(0 0 100% 0)' },
      { yPercent: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.72, stagger: 0.025, ease: 'power4.out' }, '-=0.25');
  }
  timeline.fromTo('.identity-avatar-wrap', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45 }, '-=0.3')
    .fromTo('.identity-tagline', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4 }, '-=0.2')
    .fromTo('#hero-bio', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, '-=0.18')
    .fromTo('#hero-actions', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45 }, '-=0.18')
    .fromTo('.bento-card--social, .bento-card--skills',
      { y: 20, scale: 0.97, opacity: 0 },
      { y: 0, scale: 1, opacity: 1, duration: 0.65, stagger: 0.1, ease: 'back.out(1.35)', clearProps: 'transform' },
      '-=0.45');
}

function disableMotion() {
  if (lenisTicker) window.gsap?.ticker.remove(lenisTicker);
  lenisTicker = undefined;
  lenis?.destroy();
  lenis = undefined;
  window.ScrollTrigger?.getAll().forEach((trigger) => trigger.kill());
  window.gsap?.globalTimeline.getChildren(true, true, true).forEach((tween) => tween.kill());
  window.gsap?.set([
    '.site-nav',
    '#hero-name .hero-name-char',
    '.identity-avatar-wrap',
    '.identity-tagline',
    '#hero-bio',
    '#hero-actions',
    '.bento-card--social',
    '.bento-card--skills',
    '.section-title',
    '.section-line',
    '.reveal-section',
    '.reveal-child',
    '.timeline-desc',
    '#modal-content > *',
  ], { clearProps: 'transform,opacity,clipPath' });
  document.body.classList.remove('motion-enabled', 'has-custom-cursor');
  document.querySelectorAll('.custom-cursor').forEach((cursor) => cursor.remove());
  document.querySelectorAll('.reveal-section, .reveal-child').forEach((element) => {
    element.classList.add('revealed');
  });
}

function start() {
  if (started) return;
  started = true;
  reducedMotion.addEventListener('change', (event) => {
    if (event.matches) disableMotion();
  });
  if (window.gsap && window.ScrollTrigger && !reducedMotion.matches) {
    document.body.classList.add('motion-enabled');
  }
  initSmoothScroll();
  initCursorAndGrid();
  initCardInteractions();
  initMagneticInteractions();
  initHeroSequence();
  initScrollAnimations();
  initProjectFilterMotion();
  initModalMotion();
}

document.addEventListener('portfolio:ready', start, { once: true });
window.setTimeout(start, 4000);
