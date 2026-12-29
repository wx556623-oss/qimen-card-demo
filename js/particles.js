/**
 * particles.js - 國風水彩氛圍畫布粒子（宣紙墨霧、浮動金箔微塵、輕盈水彩花瓣）
 */

const MOOD_PALETTES = {
  calm: ['#c7deda', '#e6cf94', '#a5c2cf', '#f7efe1'],
  joy: ['#f3cf7a', '#f7e5bc', '#efb9a3', '#a6d4c3'],
  thoughtful: ['#9fb6cc', '#d8be82', '#c3ccd9', '#839eb3'],
  daji: ['#f5d27d', '#fbe8bd', '#e9a980', '#9ec8b9']
};

export function createWatercolorParticles(canvasEl) {
  if (!canvasEl || !canvasEl.getContext) {
    return { setMood() {}, destroy() {} };
  }
  const ctx = canvasEl.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let palette = MOOD_PALETTES.calm;
  let rafId = null;
  let alive = true;

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = prefersReduced ? 12 : (window.innerWidth < 640 ? 22 : 34);

  const particles = Array.from({ length: count }, (_, i) => spawnParticle(i % 5 === 0));

  function spawnParticle(isPetal = false, startRandomY = true) {
    const type = isPetal ? 'petal' : (Math.random() < 0.3 ? 'mist' : 'gold');
    return {
      type,
      x: Math.random(),
      y: startRandomY ? Math.random() : 1.08,
      r: type === 'mist' ? (46 + Math.random() * 68) : type === 'petal' ? (4 + Math.random() * 5) : (1.2 + Math.random() * 2.6),
      vx: (Math.random() - 0.5) * 0.00018,
      vy: type === 'petal' ? -(0.00012 + Math.random() * 0.00018) : -(0.00008 + Math.random() * 0.00016),
      alpha: type === 'mist' ? (0.045 + Math.random() * 0.04) : (0.22 + Math.random() * 0.45),
      phase: Math.random() * Math.PI * 2,
      swayAmp: 0.0004 + Math.random() * 0.0006,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.008,
      colorIdx: Math.floor(Math.random() * 4)
    };
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvasEl.width = Math.floor(width * dpr);
    canvasEl.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let t = 0;
  function tick() {
    if (!alive) return;
    t += 0.014;
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx + Math.sin(t + p.phase) * p.swayAmp;
      p.y += p.vy;
      p.rot += p.vrot;

      if (p.y < -0.14 || p.x < -0.12 || p.x > 1.12) {
        particles[i] = spawnParticle(p.type === 'petal', false);
        continue;
      }

      const px = p.x * width;
      const py = p.y * height;
      const color = palette[p.colorIdx % palette.length];
      const breathe = 0.78 + 0.22 * Math.sin(t * 1.4 + p.phase);

      ctx.save();
      ctx.globalAlpha = p.alpha * breathe;

      if (p.type === 'mist') {
        const grad = ctx.createRadialGradient(px, py, 0, px, py, p.r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'petal') {
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    rafId = requestAnimationFrame(tick);
  }

  resize();
  window.addEventListener('resize', resize);
  if (!prefersReduced) {
    rafId = requestAnimationFrame(tick);
  } else {
    tick();
  }

  return {
    setMood(moodKey) {
      palette = MOOD_PALETTES[moodKey] || MOOD_PALETTES.calm;
    },
    destroy() {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    }
  };
}
