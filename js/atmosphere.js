/* ==========================================================================
   OUD & NIEUW QUIZ 2026 — Sterrenhemel, Zacht Gouden Vuurwerk, Confetti & Geluid
   ========================================================================== */

window.KerstAtmosphere = (function () {
  let starCanvas, starCtx;
  let snowCanvas, snowCtx;
  let confettiCanvas, confettiCtx;

  let stars = [];
  let shootingStars = [];
  let sparkles = [];      // Soft rising golden champagne stardust
  let fireworks = [];     // Soft golden fireworks bursts
  let confettiPieces = [];

  let effectMode = 'soft'; // 'off' | 'soft' | 'flurry' (feestelijk vuurwerk)
  let soundEnabled = true;
  let audioCtx = null;
  let lastTime = 0;
  let fireworkCooldown = 1.4;

  function init() {
    starCanvas = document.getElementById('starfield-canvas');
    snowCanvas = document.getElementById('snow-canvas');
    confettiCanvas = document.getElementById('confetti-canvas');
    if (!starCanvas || !snowCanvas || !confettiCanvas) return;

    starCtx = starCanvas.getContext('2d');
    snowCtx = snowCanvas.getContext('2d');
    confettiCtx = confettiCanvas.getContext('2d');

    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(loop);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;

    [starCanvas, snowCanvas, confettiCanvas].forEach((c) => {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    });

    seedStars(w, h);
    seedSparkles(w, h);
  }

  function seedStars(w, h) {
    const count = Math.min(220, Math.floor((w * h) / 6200));
    stars = [];
    for (let i = 0; i < count; i++) {
      const warm = Math.random() < 0.62;
      stars.push({
        x: Math.random() * w,
        y: Math.random() * h * 0.80,
        r: Math.random() * 1.9 + 0.45,
        baseAlpha: Math.random() * 0.65 + 0.25,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 1.9 + 0.5,
        color: warm ? '255, 228, 168' : '222, 236, 255',
        sparkle: Math.random() < 0.18
      });
    }
  }

  function seedSparkles(w, h) {
    const count = effectMode === 'flurry' ? 90 : 52;
    sparkles = [];
    for (let i = 0; i < count; i++) {
      const depth = Math.random();
      sparkles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.9 + depth * 2.5,
        speedY: 12 + depth * 28, // Gently rising champagne-gold stardust
        drift: 0.5 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.18 + depth * 0.52,
        warm: Math.random() < 0.8
      });
    }
  }

  /**
   * Spawns a gentle, chic golden New Year's firework burst in the upper sky
   */
  function spawnGoldenFirework(w, h, customX, customY) {
    const cx = customX !== undefined ? customX : w * (0.14 + Math.random() * 0.72);
    const cy = customY !== undefined ? customY : h * (0.14 + Math.random() * 0.32);
    const palette = [
      '255, 236, 179', // champagne light gold
      '244, 196, 106', // warm antique gold
      '255, 212, 128', // soft amber spark
      '255, 248, 230'  // bright starlight white
    ];
    const particleCount = effectMode === 'flurry' ? 42 : 30;
    const particles = [];

    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.16;
      const speed = 38 + Math.random() * 78;
      particles.push({
        x: cx,
        y: cy,
        prevX: cx,
        prevY: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.4 + Math.random() * 1.8,
        color: palette[i % palette.length],
        life: 1,
        decay: 0.42 + Math.random() * 0.28
      });
    }

    fireworks.push({
      cx,
      cy,
      flash: 0.85,
      particles
    });
  }

  function setSnowMode(mode) {
    const prev = effectMode;
    effectMode = mode;
    document.body.classList.toggle('snow-off', mode === 'off');
    if (mode !== 'off' && (prev !== mode || sparkles.length === 0)) {
      seedSparkles(window.innerWidth, window.innerHeight);
    }
  }

  function setVideoDim(isDim) {
    document.body.classList.toggle('snow-dim', !!isDim);
  }

  function setSoundEnabled(val) {
    soundEnabled = !!val;
  }

  function burstConfetti(count = 95) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const colors = ['#ffe7b3', '#f4c46a', '#e09f3e', '#faf3e0', '#d4a373'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 160 + Math.random() * 340;
      confettiPieces.push({
        x: w * (0.22 + Math.random() * 0.56),
        y: h * 0.30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 180,
        size: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
        life: 1
      });
    }
    // Also launch 3 celebratory golden fireworks!
    spawnGoldenFirework(w, h, w * 0.25, h * 0.24);
    setTimeout(() => spawnGoldenFirework(w, h, w * 0.74, h * 0.22), 260);
    setTimeout(() => spawnGoldenFirework(w, h, w * 0.50, h * 0.18), 520);
  }

  function maybeSpawnShootingStar(w, h, dt) {
    if (shootingStars.length < 1 && Math.random() < dt * 0.18) {
      shootingStars.push({
        x: w * (0.15 + Math.random() * 0.7),
        y: h * (0.05 + Math.random() * 0.24),
        vx: 360 + Math.random() * 220,
        vy: 110 + Math.random() * 90,
        len: 80 + Math.random() * 55,
        life: 1
      });
    }
  }

  function loop(ts) {
    const dt = Math.min((ts - lastTime) / 1000 || 0.016, 0.05);
    lastTime = ts;
    const t = ts / 1000;
    const w = window.innerWidth;
    const h = window.innerHeight;

    // 1. Twinkling Stars & Shooting Stars
    starCtx.clearRect(0, 0, w, h);
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const alpha = s.baseAlpha * (0.52 + 0.48 * Math.sin(t * s.speed + s.phase));
      starCtx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
      starCtx.beginPath();
      starCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      starCtx.fill();

      if (s.sparkle && alpha > 0.62) {
        starCtx.strokeStyle = `rgba(${s.color}, ${(alpha * 0.6).toFixed(3)})`;
        starCtx.lineWidth = 0.85;
        const arm = s.r * 3.3;
        starCtx.beginPath();
        starCtx.moveTo(s.x - arm, s.y);
        starCtx.lineTo(s.x + arm, s.y);
        starCtx.moveTo(s.x, s.y - arm);
        starCtx.lineTo(s.x, s.y + arm);
        starCtx.stroke();
      }
    }

    maybeSpawnShootingStar(w, h, dt);
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const sh = shootingStars[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt * 1.1;
      if (sh.life <= 0) {
        shootingStars.splice(i, 1);
        continue;
      }
      const grad = starCtx.createLinearGradient(sh.x, sh.y, sh.x - sh.len, sh.y - sh.len * 0.32);
      grad.addColorStop(0, `rgba(255, 244, 210, ${sh.life})`);
      grad.addColorStop(1, 'rgba(255, 244, 210, 0)');
      starCtx.strokeStyle = grad;
      starCtx.lineWidth = 2;
      starCtx.beginPath();
      starCtx.moveTo(sh.x, sh.y);
      starCtx.lineTo(sh.x - sh.len, sh.y - sh.len * 0.32);
      starCtx.stroke();
    }

    // 2. Soft Golden Fireworks & Champagne Stardust on Foreground Layer
    snowCtx.clearRect(0, 0, w, h);
    if (effectMode !== 'off') {
      // Periodic gentle golden fireworks
      fireworkCooldown -= dt;
      const maxBursts = effectMode === 'flurry' ? 4 : 2;
      if (fireworkCooldown <= 0 && fireworks.length < maxBursts) {
        spawnGoldenFirework(w, h);
        fireworkCooldown = effectMode === 'flurry'
          ? 0.9 + Math.random() * 1.2
          : 2.4 + Math.random() * 2.6;
      }

      // Render active golden fireworks
      for (let fIdx = fireworks.length - 1; fIdx >= 0; fIdx--) {
        const fw = fireworks[fIdx];
        if (fw.flash > 0.02) {
          const halo = snowCtx.createRadialGradient(fw.cx, fw.cy, 2, fw.cx, fw.cy, 62);
          halo.addColorStop(0, `rgba(255, 240, 195, ${(fw.flash * 0.45).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(244, 196, 106, 0)');
          snowCtx.fillStyle = halo;
          snowCtx.beginPath();
          snowCtx.arc(fw.cx, fw.cy, 62, 0, Math.PI * 2);
          snowCtx.fill();
          fw.flash *= Math.pow(0.08, dt);
        }

        let alive = 0;
        for (let pIdx = 0; pIdx < fw.particles.length; pIdx++) {
          const p = fw.particles[pIdx];
          if (p.life <= 0) continue;
          p.prevX = p.x;
          p.prevY = p.y;
          p.vx *= Math.pow(0.32, dt);
          p.vy = p.vy * Math.pow(0.36, dt) + 36 * dt; // soft golden willow gravity
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= p.decay * dt;
          if (p.life <= 0) continue;
          alive++;

          const twinkle = 0.65 + 0.35 * Math.sin(t * 14 + pIdx);
          const a = Math.max(0, p.life * 0.85 * twinkle);

          // Delicate golden trail
          snowCtx.strokeStyle = `rgba(${p.color}, ${(a * 0.55).toFixed(3)})`;
          snowCtx.lineWidth = p.size * 0.85;
          snowCtx.beginPath();
          snowCtx.moveTo(p.prevX, p.prevY);
          snowCtx.lineTo(p.x, p.y);
          snowCtx.stroke();

          // Glowing spark tip
          snowCtx.fillStyle = `rgba(${p.color}, ${a.toFixed(3)})`;
          snowCtx.beginPath();
          snowCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          snowCtx.fill();
        }
        if (alive === 0) fireworks.splice(fIdx, 1);
      }

      // Soft rising golden champagne stardust particles
      const speedMult = effectMode === 'flurry' ? 1.4 : 1;
      for (let i = 0; i < sparkles.length; i++) {
        const sp = sparkles[i];
        sp.y -= sp.speedY * speedMult * dt;
        sp.x += Math.sin(t * sp.drift + sp.phase) * 14 * dt;
        if (sp.y < -10) {
          sp.y = h + 10;
          sp.x = Math.random() * w;
        }
        const shimmer = 0.55 + 0.45 * Math.sin(t * 2.6 + sp.phase);
        const col = sp.warm ? '255, 224, 152' : '250, 243, 224';
        snowCtx.fillStyle = `rgba(${col}, ${(sp.alpha * shimmer).toFixed(3)})`;
        snowCtx.beginPath();
        snowCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        snowCtx.fill();
      }
    }

    // 3. Celebratory Gold Confetti
    if (confettiPieces.length > 0) {
      confettiCtx.clearRect(0, 0, w, h);
      for (let i = confettiPieces.length - 1; i >= 0; i--) {
        const c = confettiPieces[i];
        c.vy += 400 * dt;
        c.vx *= 0.99;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vRot * dt;
        c.life -= dt * 0.4;
        if (c.life <= 0 || c.y > h + 30) {
          confettiPieces.splice(i, 1);
          continue;
        }
        confettiCtx.save();
        confettiCtx.globalAlpha = Math.max(0, c.life);
        confettiCtx.translate(c.x, c.y);
        confettiCtx.rotate(c.rot);
        confettiCtx.fillStyle = c.color;
        confettiCtx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.65);
        confettiCtx.restore();
      }
    } else if (confettiCtx) {
      confettiCtx.clearRect(0, 0, w, h);
    }

    requestAnimationFrame(loop);
  }

  function playChime(type = 'soft') {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const chords = {
        soft: [523.25, 659.25],
        join: [587.33, 783.99, 987.77],
        reveal: [523.25, 659.25, 783.99, 1046.5],
        podium: [523.25, 659.25, 783.99, 1046.5, 1318.5]
      };
      const notes = chords[type] || chords.soft;

      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.08 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.55);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.6);
      });
    } catch (_) {}
  }

  return {
    init,
    setSnowMode,
    setVideoDim,
    setSoundEnabled,
    burstConfetti,
    spawnGoldenFirework,
    playChime
  };
})();
