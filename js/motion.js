/**
 * motion.js — Lightweight page transitions and scroll reveals.
 */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let started = false;
let lenis;
let lenisTicker;

function initSmoothScroll(gsap, ScrollTrigger) {
  if (!window.Lenis || reducedMotion.matches) return;

  lenis = new window.Lenis({
    autoRaf: false,
    smoothWheel: true,
    syncTouch: false,
    anchors: true,
  });
  lenis.on('scroll', ScrollTrigger.update);
  lenisTicker = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(lenisTicker);
  gsap.ticker.lagSmoothing(0);
}

function animateHero(gsap) {
  const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
  timeline
    .fromTo('.hero-portrait-column', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65 })
    .fromTo('.hero-copy > *', { y: 18, opacity: 0 }, {
      y: 0,
      opacity: 1,
      duration: 0.55,
      stagger: 0.08,
      clearProps: 'transform,opacity',
    }, '-=0.4')
    .fromTo('.hero-rail > *', { y: 14, opacity: 0 }, {
      y: 0,
      opacity: 1,
      duration: 0.5,
      stagger: 0.09,
      clearProps: 'transform,opacity',
    }, '-=0.35');
}

function initReveals(gsap, ScrollTrigger) {
  gsap.utils.toArray('.section-header, .stat-card, .project-card, .idea-card, .timeline-item, .bento-card--map, .bento-card--contact')
    .forEach((element) => {
      gsap.fromTo(element,
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: element,
            start: 'top 90%',
            once: true,
          },
        });
    });

  const timeline = document.getElementById('timeline-container');
  if (timeline) {
    gsap.fromTo(timeline,
      { '--timeline-progress': 0 },
      {
        '--timeline-progress': 1,
        ease: 'none',
        scrollTrigger: {
          trigger: timeline,
          start: 'top 72%',
          end: 'bottom 55%',
          scrub: true,
        },
      });
  }

  const stats = document.getElementById('stats-grid');
  if (stats) {
    const countValues = () => {
      stats.querySelectorAll('.stat-card:not([data-counted]) .stat-value').forEach((element) => {
        const match = element.textContent.trim().match(/^([\d,]+(?:\.\d+)?)([kKmM]?)$/);
        if (!match) return;
        const target = Number(match[1].replaceAll(',', ''));
        if (!Number.isFinite(target) || target <= 0) return;

        element.closest('.stat-card')?.setAttribute('data-counted', 'true');
        const counter = { value: 0 };
        gsap.to(counter, {
          value: target,
          duration: 1,
          ease: 'power2.out',
          scrollTrigger: { trigger: element, start: 'top 85%', once: true },
          onUpdate: () => {
            const value = match[2] ? counter.value.toFixed(1) : Math.round(counter.value).toLocaleString();
            element.textContent = `${value}${match[2]}`;
          },
          onComplete: () => { element.textContent = `${match[1]}${match[2]}`; },
        });
      });
    };
    new MutationObserver(countValues).observe(stats, { childList: true });
    countValues();
  }
  ScrollTrigger.refresh();
}

function initProjectFilterMotion(gsap) {
  const grid = document.getElementById('projects-grid');
  const bar = document.getElementById('project-filter-bar');
  if (!grid || !bar) return;

  bar.addEventListener('click', (event) => {
    if (!event.target.closest('.filter-btn')) return;
    const previousRects = new Map([...grid.querySelectorAll('.project-card')].map((card) => [
      card,
      card.getBoundingClientRect(),
    ]));

    requestAnimationFrame(() => {
      grid.querySelectorAll('.project-card:not([data-hidden="true"])').forEach((card) => {
        const previous = previousRects.get(card);
        const current = card.getBoundingClientRect();
        if (!previous || !previous.width) {
          gsap.fromTo(card, { y: 12, opacity: 0 }, {
            y: 0, opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'transform,opacity',
          });
          return;
        }
        gsap.fromTo(card, {
          x: previous.left - current.left,
          y: previous.top - current.top,
        }, {
          x: 0,
          y: 0,
          duration: 0.4,
          ease: 'power2.out',
          clearProps: 'transform',
        });
      });
    });
  }, true);
}

function initModalMotion(gsap) {
  document.addEventListener('portfolio:modal-open', () => {
    const content = document.querySelectorAll('#modal-content > *');
    gsap.fromTo(content, { y: 12, opacity: 0 }, {
      y: 0,
      opacity: 1,
      duration: 0.35,
      stagger: 0.05,
      ease: 'power2.out',
      clearProps: 'transform,opacity',
    });
  });
}

function stopMotion() {
  if (lenisTicker) window.gsap?.ticker.remove(lenisTicker);
  lenisTicker = undefined;
  lenis?.destroy();
  lenis = undefined;
  window.ScrollTrigger?.getAll().forEach((trigger) => trigger.kill());
  window.gsap?.globalTimeline.getChildren(true, true, true).forEach((tween) => tween.kill());
  document.body.classList.remove('motion-ready');
  window.gsap?.set([
    '.hero-portrait-column',
    '.hero-copy > *',
    '.hero-rail > *',
    '.section-header',
    '.stat-card',
    '.project-card',
    '.idea-card',
    '.timeline-item',
    '.bento-card--map',
    '.bento-card--contact',
    '#modal-content > *',
  ], { clearProps: 'transform,opacity' });
}

function start() {
  if (started) return;
  started = true;
  reducedMotion.addEventListener('change', (event) => {
    if (event.matches) stopMotion();
  });

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  if (!gsap || !ScrollTrigger || reducedMotion.matches) return;

  gsap.registerPlugin(ScrollTrigger);
  document.body.classList.add('motion-ready');
  initSmoothScroll(gsap, ScrollTrigger);
  animateHero(gsap);
  initReveals(gsap, ScrollTrigger);
  initProjectFilterMotion(gsap);
  initModalMotion(gsap);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

document.addEventListener('portfolio:ready', start, { once: true });
window.setTimeout(start, 4000);
