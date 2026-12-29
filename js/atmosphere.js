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
    // Unlock Web Audio on first user interaction so TV fanfare plays reliably during casting
    const unlockAudio = () => {
      try {
        if (!audioCtx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (Ctx) audioCtx = new Ctx();
        }
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      } catch (_) {}
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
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

  function burstConfetti(count = 95, originX = null, originY = null) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const colors = ['#ffe7b3', '#f4c46a', '#e09f3e', '#faf3e0', '#d4a373', '#ff7b82', '#7be3be'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 180 + Math.random() * 420;
      const ox = originX !== null ? w * originX : w * (0.18 + Math.random() * 0.64);
      const oy = originY !== null ? h * originY : h * 0.28;
      confettiPieces.push({
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 220,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        life: 1.25
      });
    }
    // Also launch 3 celebratory golden fireworks!
    spawnGoldenFirework(w, h, w * 0.25, h * 0.24);
    setTimeout(() => spawnGoldenFirework(w, h, w * 0.74, h * 0.22), 260);
    setTimeout(() => spawnGoldenFirework(w, h, w * 0.50, h * 0.18), 520);
  }

  let celebrationTimers = [];
  function celebrateWinner() {
    celebrationTimers.forEach((id) => clearTimeout(id));
    celebrationTimers = [];
    const w = window.innerWidth;
    const h = window.innerHeight;

    // Play drumroll -> grand fanfare + applause
    playPodiumFanfare();

    // Launch staged fireworks & multi-wave confetti synchronized with the 2.1s winner drop!
    const schedule = (ms, fn) => {
      const id = setTimeout(fn, ms);
      celebrationTimers.push(id);
    };
    schedule(550, () => spawnGoldenFirework(w, h, w * 0.78, h * 0.28));
    schedule(1200, () => spawnGoldenFirework(w, h, w * 0.22, h * 0.26));
    schedule(2100, () => {
      burstConfetti(150, 0.5, 0.34);
      burstConfetti(90, 0.15, 0.45);
      burstConfetti(90, 0.85, 0.45);
      spawnGoldenFirework(w, h, w * 0.50, h * 0.16);
      spawnGoldenFirework(w, h, w * 0.30, h * 0.22);
      spawnGoldenFirework(w, h, w * 0.70, h * 0.22);
    });
    schedule(3100, () => {
      burstConfetti(110, 0.5, 0.24);
      spawnGoldenFirework(w, h, w * 0.18, h * 0.18);
      spawnGoldenFirework(w, h, w * 0.82, h * 0.18);
    });
    schedule(4300, () => {
      spawnGoldenFirework(w, h, w * 0.42, h * 0.19);
      spawnGoldenFirework(w, h, w * 0.58, h * 0.19);
    });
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

  function ensureAudioCtx() {
    if (!soundEnabled) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playNoiseBurst(ctx, startTime, duration, freq, qVal, peakGain) {
    const sampleRate = ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = (Math.random() * 2 - 1);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(qVal, startTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + Math.min(0.04, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  function playPodiumFanfare() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + 0.04;

      // 1. Exciting snare drumroll building up from 0.0s to 2.05s
      for (let i = 0; i < 24; i++) {
        const hitTime = now + i * 0.082;
        const progress = i / 23;
        const hitGain = 0.025 + progress * 0.075;
        playNoiseBurst(ctx, hitTime, 0.065, 1100 + progress * 450, 1.8, hitGain);
      }

      // Subtle chimes for 3rd place (0.55s) & 2nd place (1.2s)
      [
        { t: 0.55, freq: 523.25 },
        { t: 1.20, freq: 659.25 }
      ].forEach(({ t, freq }) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + t);
        g.gain.setValueAtTime(0.0001, now + t);
        g.gain.exponentialRampToValueAtTime(0.09, now + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.45);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + t);
        osc.stop(now + t + 0.48);
      });

      // 2. Festive Brass Trumpet Fanfare at 2.08s: Ta-da-da-DAAAA! (C5 - E5 - G5 - C6)
      const fanfareNotes = [
        { t: 2.08, dur: 0.16, freq: 523.25, vol: 0.13 },
        { t: 2.24, dur: 0.16, freq: 659.25, vol: 0.14 },
        { t: 2.40, dur: 0.16, freq: 783.99, vol: 0.15 },
        { t: 2.58, dur: 1.45, freq: 1046.50, vol: 0.18 },
        // Harmony chord under final note (E5 + G5 + C5)
        { t: 2.58, dur: 1.40, freq: 783.99, vol: 0.11 },
        { t: 2.58, dur: 1.40, freq: 659.25, vol: 0.10 },
        { t: 2.58, dur: 1.40, freq: 523.25, vol: 0.09 }
      ];
      fanfareNotes.forEach((n) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(n.freq, now + n.t);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now + n.t);
        gain.gain.setValueAtTime(0.0001, now + n.t);
        gain.gain.exponentialRampToValueAtTime(n.vol, now + n.t + 0.03);
        gain.gain.setValueAtTime(n.vol * 0.85, now + n.t + n.dur * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.dur + 0.05);
      });

      // 3. Champagne sparkle shimmer + warm cheering applause wash (2.1s - 4.4s)
      const sparklesNotes = [1046.5, 1318.5, 1567.98, 2093.0, 1567.98, 2093.0];
      sparklesNotes.forEach((freq, idx) => {
        const st = now + 2.65 + idx * 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, st);
        gain.gain.setValueAtTime(0.0001, st);
        gain.gain.exponentialRampToValueAtTime(0.065, st + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.48);
      });

      // Warm festive applause shimmer
      for (let k = 0; k < 10; k++) {
        playNoiseBurst(ctx, now + 2.15 + k * 0.22, 0.55, 1600 + (k % 3) * 400, 0.9, 0.055);
      }
    } catch (_) {}
  }

  function playChime(type = 'soft') {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const chords = {
        soft: [523.25, 659.25],
        join: [587.33, 783.99, 987.77],
        reveal: [523.25, 659.25, 783.99, 1046.5],
        podium: [523.25, 659.25, 783.99, 1046.5, 1318.5]
      };
      const notes = chords[type] || chords.soft;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.08 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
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
    celebrateWinner,
    spawnGoldenFirework,
    playPodiumFanfare,
    playChime
  };
})();
