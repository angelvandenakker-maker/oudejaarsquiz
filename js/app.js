/* ==========================================================================
   KERSTQUIZ 2026 — Online 3-Role Webapp Controller
   Strict separation: Home Portal | Pure TV Cast | Pure Player | PIN Host
   ========================================================================== */

(function () {
  const { avatars, checkOpenAnswer } = window.KerstData;
  const Art = window.KerstArt;
  const Atmo = window.KerstAtmosphere;
  const Sync = window.KerstSync;
  const Editor = window.KerstEditor;

  // =========================================================================
  // URL ROLE & LOCAL CLIENT STATE
  // =========================================================================

  const params = new URLSearchParams(window.location.search);
  const initialRole = ['home', 'tv', 'player', 'host'].includes(params.get('role'))
    ? params.get('role')
    : 'home';
  const initialRoom = (params.get('room') || window.KerstConfig?.defaultRoomCode || 'NY2027')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '') || 'NY2027';

  const ui = {
    role: initialRole,        // 'home' | 'tv' | 'player' | 'host'
    roomCode: initialRoom,
    hostAuthed: sessionStorage.getItem('kerstquiz_host_auth') === 'ok',
    hostTab: 'live',          // 'live' | 'editor' | 'online'
    pinError: '',

    // Player identity persisted locally so phone screen-lock/refresh reconnects automatically
    playerId: null,
    playerName: '',
    playerAvatar: 'oliebol',
    playerEditingProfile: false,

    // Local display helpers
    timeLeft: 25,
    videoProgress: 20,
    videoPlaying: false,
    lastPhase: null
  };

  let room = null;
  let clockInterval = null;
  let countdownInterval = null;
  let videoInterval = null;
  let toastTimeout = null;

  // Restore saved player identity for this room
  function loadLocalPlayerIdentity() {
    const key = `kerstquiz2026_me_${ui.roomCode}`;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.id) {
        ui.playerId = saved.id;
        ui.playerName = saved.name || '';
        ui.playerAvatar = saved.avatar || 'reindeer';
        return;
      }
    } catch (_) {}
    ui.playerId = 'pl_' + Math.random().toString(36).slice(2, 9);
    ui.playerName = '';
    ui.playerAvatar = avatars[Math.floor(Math.random() * avatars.length)].id;
  }

  function saveLocalPlayerIdentity() {
    localStorage.setItem(`kerstquiz2026_me_${ui.roomCode}`, JSON.stringify({
      id: ui.playerId,
      name: ui.playerName,
      avatar: ui.playerAvatar
    }));
  }

  function navigateRole(nextRole, nextRoomCode) {
    const code = (nextRoomCode || ui.roomCode || 'KERST26').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'KERST26';
    ui.role = nextRole;
    ui.roomCode = code;
    loadLocalPlayerIdentity();

    const url = new URL(window.location.href);
    if (nextRole === 'home') {
      url.searchParams.delete('role');
    } else {
      url.searchParams.set('role', nextRole);
    }
    url.searchParams.set('room', code);
    window.history.replaceState({}, '', url.toString());

    Sync.connect(code);
    render();
  }

  // =========================================================================
  // SCORING & QUESTION EVALUATION ENGINE
  // =========================================================================

  function getQuestions() {
    return (room && Array.isArray(room.questions) && room.questions.length)
      ? room.questions
      : window.KerstData.questions;
  }

  function currentQuestion() {
    const qs = getQuestions();
    const idx = Math.max(0, Math.min(qs.length - 1, room?.questionIndex || 0));
    return qs[idx];
  }

  function getPlayersArray() {
    if (!room || !room.players) return [];
    return Object.values(room.players).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  }

  function evaluateQuestion(q) {
    const players = getPlayersArray();
    const qAnswers = (room?.answers && room.answers[q.id]) || {};
    const qOverrides = (room?.juryOverrides && room.juryOverrides[q.id]) || {};
    const scoringMode = room?.settings?.scoringMode || 'difficulty';

    const results = players.map((p) => {
      const ans = qAnswers[p.id];
      const hasAnswered = !!ans;
      let isCorrect = false;
      let fuzzyApproved = false;
      let partialMatches = null; // null | 0 | 1 | 2 for 2-part questions
      let displayAnswer = 'Niet geantwoord';
      let distance = Infinity;

      if (hasAnswered) {
        if (q.type === 'mc') {
          const idx = Number(ans.value);
          isCorrect = idx === q.correctIndex;
          const ltr = ['A', 'B', 'C', 'D'][idx];
          const txt = q.options && q.options[idx];
          displayAnswer = ltr ? (txt ? `${ltr} · ${txt}` : `Foto ${ltr}`) : 'Geen keuze';
        } else if (q.type === 'open') {
          displayAnswer = String(ans.value || '').trim() || 'Leeg';
          if (q.partialParts) {
            const partEval = window.KerstData.checkPartialOpenAnswer(ans.value, q.partialParts);
            partialMatches = partEval.matchedCount;
            isCorrect = partialMatches > 0;
            fuzzyApproved = partEval.fuzzyApproved;
            if (typeof qOverrides[p.id] === 'number') {
              partialMatches = qOverrides[p.id];
              isCorrect = partialMatches > 0;
            } else if (typeof qOverrides[p.id] === 'boolean') {
              partialMatches = qOverrides[p.id] ? 2 : 0;
              isCorrect = qOverrides[p.id];
            }
          } else {
            const auto = window.KerstData.checkOpenAnswer(ans.value, q.acceptedAnswers || [q.correctDisplay]);
            isCorrect = auto.correct;
            fuzzyApproved = auto.fuzzyApproved;
            if (typeof qOverrides[p.id] === 'boolean') {
              isCorrect = qOverrides[p.id];
              if (isCorrect && !auto.correct) fuzzyApproved = true;
            }
          }
        } else if (q.type === 'approx') {
          const num = Number(ans.value);
          displayAnswer = isNaN(num) ? 'Geen getal' : `${num}${q.unit ? ' ' + q.unit : ''}`;
          distance = isNaN(num) ? Infinity : Math.abs(num - Number(q.correctNumber));
        }
      }

      return {
        player: p,
        hasAnswered,
        rawValue: ans ? ans.value : '',
        speedRatio: ans?.speedRatio || 0.65,
        displayAnswer,
        isCorrect,
        fuzzyApproved,
        partialMatches,
        distance,
        approxRank: null,
        points: 0
      };
    });

    // Approximation: closest 2 players who answered win points!
    if (q.type === 'approx') {
      const answered = results.filter((r) => r.hasAnswered && isFinite(r.distance));
      if (answered.length > 0) {
        const sorted = [...answered].sort((a, b) => a.distance - b.distance);
        const bestDist = sorted[0].distance;
        const secondDist = sorted[1] ? sorted[1].distance : Infinity;
        answered.forEach((r) => {
          if (r.distance === bestDist) {
            r.isCorrect = true;
            r.approxRank = 1;
          } else if (answered.length >= 3 && r.distance === secondDist) {
            r.isCorrect = true;
            r.approxRank = 2;
          }
        });
      }
    }

    // Assign points
    results.forEach((r) => {
      if (!r.isCorrect) {
        r.points = 0;
        return;
      }
      if (q.partialParts && r.partialMatches !== null) {
        const ptsBoth = Number(q.partialParts.bothPoints) || 3;
        const ptsOne = Number(q.partialParts.onePoints) || 2;
        if (scoringMode === 'speed') {
          const baseSpeed = Math.round((450 + r.speedRatio * 550) / 10) * 10;
          r.points = r.partialMatches >= 2 ? baseSpeed : Math.round(baseSpeed * 0.65);
        } else {
          r.points = r.partialMatches >= 2 ? ptsBoth : ptsOne;
        }
        return;
      }
      const basePts = Number(q.difficulty) || 1;
      if (scoringMode === 'difficulty') {
        r.points = r.approxRank === 2 ? Math.max(1, basePts - 1) : basePts;
      } else if (scoringMode === 'speed') {
        const speedPts = Math.round((450 + r.speedRatio * 550) / 10) * 10;
        r.points = r.approxRank === 2 ? Math.round(speedPts * 0.65) : speedPts;
      } else {
        const bonus = r.speedRatio >= 0.78 ? 1 : 0;
        r.points = (r.approxRank === 2 ? Math.max(1, basePts - 1) : basePts) + bonus;
      }
    });

    return results;
  }

  function computeLeaderboard() {
    const players = getPlayersArray();
    const qs = getQuestions();
    const totals = {};
    players.forEach((p) => { totals[p.id] = 0; });

    qs.forEach((q) => {
      if (!room?.answers || !room.answers[q.id]) return;
      const res = evaluateQuestion(q);
      res.forEach((r) => {
        totals[r.player.id] = (totals[r.player.id] || 0) + r.points;
      });
    });

    return players
      .map((p) => ({ ...p, total: totals[p.id] || 0 }))
      .sort((a, b) => b.total - a.total);
  }

  // =========================================================================
  // UI HELPERS (AVATAR, MEDIA, CLOCK, TOAST)
  // =========================================================================

  function avatarHTML(avatarId, sizeClass = '') {
    const av = avatars.find((a) => a.id === avatarId) || avatars[0];
    const fallbackEncoded = encodeURIComponent(Art.avatarFallbackSVG(av.id));
    return `
      <div class="avatar-circle ${sizeClass}">
        <img src="${av.img}" alt="${av.label}"
             onerror="this.onerror=null; this.src='data:image/svg+xml;charset=utf-8,${fallbackEncoded}';" />
      </div>
    `;
  }

  function mediaHTML(q) {
    if (!q.mediaType) return '';
    const caption = escapeHtml(q.mediaCaption || (q.mediaType === 'photo' ? 'Foto-vraag' : 'Video-vraag'));

    // 1. PHOTO (Uploaded DataURL, external URL, or fallback SVG illustration)
    if (q.mediaType === 'photo') {
      const visual = q.mediaUrl
        ? `<img src="${escapeAttr(q.mediaUrl)}" alt="${caption}" />`
        : Art.mediaSVG(q.mediaKey || 'winter-olympics');
      return `
        <div class="media-showcase">
          <div class="media-frame">${visual}</div>
          <div class="media-caption-bar">📷 ${caption}</div>
        </div>
      `;
    }

    // 2. VIDEO (YouTube Embed, Direct MP4 <video>, or cozy interactive preview)
    if (q.mediaType === 'video') {
      const ytEmbed = q.mediaUrl ? Editor.parseYouTubeEmbed(q.mediaUrl, q.mediaStartSec) : null;
      if (ytEmbed) {
        return `
          <div class="media-showcase is-video">
            <div class="media-frame is-video">
              <iframe class="video-iframe" src="${ytEmbed}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>
            </div>
            <div class="media-caption-bar">🎬 ${caption}</div>
          </div>
        `;
      }
      if (q.mediaUrl) {
        return `
          <div class="media-showcase is-video">
            <div class="media-frame is-video">
              <video src="${escapeAttr(q.mediaUrl)}" controls playsinline></video>
            </div>
            <div class="media-caption-bar">🎬 ${caption}</div>
          </div>
        `;
      }
      return `
        <div class="media-showcase is-video">
          <div class="media-frame is-video">
            ${Art.mediaSVG(q.mediaKey || 'cozy-music-video')}
            <div class="video-controls-overlay">
              <button class="video-play-center ${ui.videoPlaying ? 'playing' : ''}" data-action="toggle-video" title="Speel / pauzeer voorbeeld">
                ${ui.videoPlaying ? '❚❚' : '▶'}
              </button>
              <div class="video-bar-row">
                <div class="video-eq ${ui.videoPlaying ? 'playing' : ''}">
                  <span></span><span></span><span></span><span></span>
                </div>
                <div class="video-progress-track">
                  <div class="video-progress-fill" style="width:${ui.videoProgress}%"></div>
                </div>
                <span class="tabular" style="font-size:12px; color:var(--gold-light); font-weight:700;">
                  0:${String(Math.floor((ui.videoProgress / 100) * 18)).padStart(2, '0')} / 0:18
                </span>
              </div>
            </div>
          </div>
          <div class="media-caption-bar">🎬 ${caption}</div>
        </div>
      `;
    }
    return '';
  }

  function difficultyBadge(diff) {
    if (Number(diff) === 1) return { label: '⭐ Makkelijk · 1 pt', stars: '★☆☆' };
    if (Number(diff) === 2) return { label: '⭐⭐ Middel · 2 pt', stars: '★★☆' };
    return { label: '⭐⭐⭐ Moeilijk · 3 pt', stars: '★★★' };
  }

  function showToast(msg) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.remove('show'), 3000);
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function getElapsedQuizSec() {
    if (!room || !room.quizStartedAt) return 0;
    return Math.min(1800, Math.floor((Date.now() - room.quizStartedAt) / 1000));
  }

  function updateClockDOM() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const hmEl = document.getElementById('live-clock-hm');
    const secEl = document.getElementById('live-clock-sec');
    const topEl = document.getElementById('topbar-clock');
    const nowPillEl = document.getElementById('countdown-now-time');
    if (hmEl) hmEl.textContent = `${hh}:${mm}`;
    if (secEl) secEl.textContent = `:${ss}`;
    if (topEl) topEl.textContent = `${hh}:${mm}`;
    if (nowPillEl) nowPillEl.textContent = `${hh}:${mm}:${ss}`;

    // Live Countdown to New Year 2027 (00:00:00 on 1 januari 2027)
    const cdDays = document.getElementById('cd-days');
    const cdHours = document.getElementById('cd-hours');
    const cdMins = document.getElementById('cd-mins');
    const cdSecs = document.getElementById('cd-secs');
    const cdDaysWrap = document.getElementById('cd-days-wrap');
    const cdDaysColon = document.getElementById('cd-days-colon');
    const cdHeadline = document.getElementById('cd-headline');
    if (cdHours && cdMins && cdSecs) {
      const targetYear = now.getMonth() === 0 && now.getDate() === 1 ? now.getFullYear() : now.getFullYear() + 1;
      const target = new Date(targetYear, 0, 1, 0, 0, 0, 0);
      const diffMs = target.getTime() - now.getTime();
      if (diffMs <= 0) {
        if (cdDays) cdDays.textContent = '00';
        cdHours.textContent = '00';
        cdMins.textContent = '00';
        cdSecs.textContent = '00';
        if (cdHeadline) cdHeadline.textContent = `🥂 Gelukkig Nieuwjaar ${targetYear}! 🎆`;
      } else {
        const totalSec = Math.floor(diffMs / 1000);
        const days = Math.floor(totalSec / 86400);
        const hours = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;

        if (cdDays) cdDays.textContent = String(days).padStart(2, '0');
        if (cdDaysWrap) cdDaysWrap.style.display = days > 0 ? 'flex' : 'none';
        if (cdDaysColon) cdDaysColon.style.display = days > 0 ? 'block' : 'none';
        cdHours.textContent = String(hours).padStart(2, '0');
        cdMins.textContent = String(mins).padStart(2, '0');
        cdSecs.textContent = String(secs).padStart(2, '0');
      }
    }

    // Sync live question countdown from room.timerStartedAt
    if (room && room.phase === 'question' && room.timerStartedAt) {
      const q = currentQuestion();
      const limit = Number(q.timeLimit) || 25;
      const elapsed = Math.floor((Date.now() - room.timerStartedAt) / 1000);
      ui.timeLeft = Math.max(0, limit - elapsed);

      const numEl = document.getElementById('tv-timer-num');
      const circleEl = document.getElementById('tv-timer-circle');
      const ringEl = document.getElementById('tv-timer-ring');
      if (numEl) numEl.textContent = ui.timeLeft;
      if (circleEl) {
        const circ = 2 * Math.PI * 22;
        circleEl.style.strokeDashoffset = circ * (1 - ui.timeLeft / limit);
      }
      if (ringEl) ringEl.classList.toggle('urgent', ui.timeLeft <= 5);
    }
  }

  // =========================================================================
  // ROLE 0: HOME PORTAL (CLEAR CHOICE: PLAYER vs TV vs QUIZMASTER)
  // =========================================================================

  function renderHomePortal() {
    const isCloud = Sync.isCloudActive();
    return `
      <div class="portal-screen">
        <div class="portal-hero">
          <div class="standby-badge">✨ De Grote Oudejaarsquiz ✨</div>
          <h1 class="portal-title">Kies jouw scherm</h1>
          <p class="portal-subtitle">
            Speel samen De Grote Oudejaarsquiz in de woonkamer — cast het TV-scherm
            met aftelklok &amp; gouden vuurwerk op de televisie en doe mee via je telefoon!
          </p>
        </div>

        <div class="portal-room-row">
          <span>🥂 Kamercode:</span>
          <input class="portal-room-input" id="portal-room-input" type="text" maxlength="10" value="${escapeAttr(ui.roomCode)}" />
          <span class="cloud-status-pill ${isCloud ? 'online' : 'local'}">
            ${isCloud ? '🟢 Online Cloud' : '🟡 Lokaal (Multi-Tab)'}
          </span>
        </div>

        <div class="portal-cards">
          <div class="portal-card">
            <div class="portal-card-icon">📱</div>
            <h2>Ik ben Deelnemer</h2>
            <p>
              Voor iedereen aan tafel! Vul je naam in, kies een leuk Oud &amp; Nieuw poppetje
              en geef live antwoorden op je telefoon.
            </p>
            <button class="btn-festive" style="width:100%;" data-action="enter-role" data-role="player">
              Doe mee als Speler →
            </button>
          </div>

          <div class="portal-card">
            <div class="portal-card-icon">📺</div>
            <h2>TV-Scherm (Cast)</h2>
            <p>
              Het sfeervolle grootbeeld-scherm voor op de televisie: aftelklok naar 2027,
              gouden vuurwerk, QR-code, foto's &amp; video's, scores en het eindpodium.
            </p>
            <button class="btn-gold" style="width:100%;" data-action="enter-role" data-role="tv">
              Open TV-Scherm →
            </button>
          </div>

          <div class="portal-card">
            <div class="portal-card-icon">🎙️</div>
            <h2>Ik ben Quizleider</h2>
            <p>
              Beveiligd met PIN-code. Bestuur live de voortgang van de quiz, keur typfouten goed
              en voeg eenvoudig je eigen 2026-vragen, foto's en filmpjes toe.
            </p>
            <button class="btn-glass" style="width:100%; border-color:var(--gold);" data-action="enter-role" data-role="host">
              🔒 Open Quizleider →
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // ROLE 1: PURE TV CAST SCREEN (NO SPOILERS, REAL SCANNABLE QR)
  // =========================================================================

  function renderTVScreen() {
    const qs = getQuestions();
    const q = currentQuestion();
    const players = getPlayersArray();
    const phase = room?.phase || 'standby';
    const scoreMode = room?.settings?.scoringMode || 'difficulty';
    const scoreLabel = scoreMode === 'speed' ? '⚡ Snelheid' : scoreMode === 'combo' ? '✨ Combi' : '⭐ 1/2/3 pt';

    let body = '';

    if (phase === 'standby') {
      const clockMode = room?.settings?.clockMode || 'countdown';
      if (clockMode === 'clock') {
        body = `
          <div class="standby-screen">
            <div class="standby-badge">✨ De Grote Oudejaarsquiz ✨</div>
            <div class="standby-clock-wrap">
              <div class="standby-time tabular">
                <span id="live-clock-hm">20:15</span><span class="standby-seconds" id="live-clock-sec">:00</span>
              </div>
            </div>
            <div class="standby-date">Oudejaarsavond · Op naar het nieuwe jaar 🥂</div>
            <p class="standby-greeting">
              Welkom bij De Grote Oudejaarsquiz! Pak een oliebol en een glaasje bubbels —
              zodra de quizleider de lobby opent, verschijnt hier de QR-code.
            </p>
          </div>
        `;
      } else {
        body = `
          <div class="standby-screen">
            <div class="standby-badge">✨ De Grote Oudejaarsquiz · Aftellen ✨</div>
            <div class="countdown-grid">
              <div class="countdown-tile" id="cd-days-wrap">
                <div class="countdown-num tabular" id="cd-days">23</div>
                <div class="countdown-label">Dagen</div>
              </div>
              <div class="countdown-colon" id="cd-days-colon">:</div>
              <div class="countdown-tile">
                <div class="countdown-num tabular" id="cd-hours">10</div>
                <div class="countdown-label">Uren</div>
              </div>
              <div class="countdown-colon">:</div>
              <div class="countdown-tile">
                <div class="countdown-num tabular" id="cd-mins">05</div>
                <div class="countdown-label">Minuten</div>
              </div>
              <div class="countdown-colon">:</div>
              <div class="countdown-tile is-seconds">
                <div class="countdown-num tabular" id="cd-secs">00</div>
                <div class="countdown-label">Seconden</div>
              </div>
            </div>
            <div class="standby-date" id="cd-headline">Tot Middernacht · Gelukkig Nieuwjaar 🥂</div>
            <div class="countdown-sub-pill">
              <span>🕒 Huidige tijd: <strong class="tabular" id="countdown-now-time" style="color:var(--gold-light);">20:15:00</strong></span>
              <span>·</span>
              <span>🎆 De Grote Oudejaarsquiz begint zo!</span>
            </div>
          </div>
        `;
      }
    } else if (phase === 'lobby') {
      const joinUrl = Sync.getJoinUrl();
      body = `
        <div class="lobby-grid">
          <div class="glass-card lobby-join-card">
            <span class="meta-pill gold">📱 Scan met je telefoon</span>
            <h1 class="lobby-title">De Grote Oudejaarsquiz!</h1>
            <p class="lobby-subtitle">
              Richt je camera op de QR-code om direct op je telefoon mee te spelen.
            </p>
            <div class="qr-frame">
              ${Art.qrCodeSVG(joinUrl)}
            </div>
            <div class="room-code-box">
              <span class="room-code-label">Kamercode</span>
              <div class="room-code-value">${escapeHtml(ui.roomCode)}</div>
            </div>
          </div>

          <div class="glass-card lobby-players-card">
            <div class="card-header-row">
              <div>
                <h2 class="card-heading">Gezellige Deelnemers</h2>
                <div style="font-size:13px; color:var(--silver); margin-top:2px;">
                  Wachten op de spelers aan tafel...
                </div>
              </div>
              <span class="meta-pill pine">✨ ${players.length} ingelogd</span>
            </div>

            ${players.length === 0 ? `
              <div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; gap:10px; padding:24px;">
                <div style="font-size:48px;">🥂</div>
                <div style="font-family:var(--font-display); font-size:22px; color:var(--gold-light);">
                  Scan de QR-code om als eerste in te loggen!
                </div>
                <div style="font-size:13px; color:var(--silver); max-width:360px;">
                  Zodra iemand zijn naam en Oud &amp; Nieuw poppetje kiest, verschijnt diegene hier direct!
                </div>
              </div>
            ` : `
              <div class="players-ornament-grid">
                ${players.map((p, i) => `
                  <div class="player-ornament" style="animation-delay:${i * 0.05}s">
                    ${avatarHTML(p.avatar)}
                    <div class="player-ornament-name">${escapeHtml(p.name)}</div>
                    <div class="player-ornament-status">● Klaar voor start</div>
                  </div>
                `).join('')}
              </div>
            `}

            <div class="lobby-footer-bar">
              <span>⏱️ ${qs.length} vragen · ca. ${Math.round(qs.length * 1.6)} minuten</span>
              <span>🎙️ De quizleider start de quiz</span>
            </div>
          </div>
        </div>
      `;
    } else if (phase === 'question') {
      const diff = difficultyBadge(q.difficulty);
      const qAnswers = (room?.answers && room.answers[q.id]) || {};
      const answeredCount = players.filter((p) => !!qAnswers[p.id]).length;
      const limit = Number(q.timeLimit) || 25;
      const circ = 2 * Math.PI * 22;
      const offset = circ * (1 - ui.timeLeft / limit);
      const icons = ['🥂', '⭐', '🎆', '🎉'];
      const letters = ['A', 'B', 'C', 'D'];

      body = `
        <div class="question-layout">
          <div class="glass-card question-main-card">
            <div class="question-top-row">
              <div class="question-badges">
                <span class="meta-pill gold">Vraag ${(room.questionIndex || 0) + 1} / ${qs.length}</span>
                <span class="meta-pill pine">${escapeHtml(q.category)}</span>
                <span class="meta-pill crimson">${diff.label}</span>
                ${q.type === 'open' ? `<span class="meta-pill">✨ Spellingsfouten toegestaan</span>` : ''}
              </div>
              ${room?.settings?.timerEnabled ? `
                <div class="timer-ring-wrap">
                  <div class="timer-ring ${ui.timeLeft <= 5 ? 'urgent' : ''}" id="tv-timer-ring">
                    <svg viewBox="0 0 52 52">
                      <circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4"/>
                      <circle id="tv-timer-circle" cx="26" cy="26" r="22" fill="none" stroke="#f4c46a"
                              stroke-width="4" stroke-linecap="round"
                              stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
                    </svg>
                    <span class="timer-ring-num tabular" id="tv-timer-num">${ui.timeLeft}</span>
                  </div>
                </div>
              ` : ''}
            </div>

            <div class="question-content-grid ${q.mediaType ? 'has-media' : ''} ${q.mediaType === 'video' ? 'is-video-layout' : ''}">
              ${q.mediaType ? mediaHTML(q) : ''}
              <div class="question-text-block ${q.mediaType ? 'has-media-card' : ''}">
                ${q.mediaType === 'video' ? `<span class="video-question-kicker">🎬 Kijk &amp; luister naar het fragment</span>` : ''}
                <h1 class="question-headline">${escapeHtml(q.text)}</h1>
                ${q.type === 'open' ? `
                  <div class="question-hint-banner">✍️ Typ je antwoord op je telefoon · Typfoutjes zijn geen probleem!</div>
                ` : ''}
                ${q.type === 'approx' ? `
                  <div class="question-hint-banner">🎯 Benaderingsvraag · Wie het dichtst bij het juiste getal (${escapeHtml(q.unit || '')}) zit, scoort!</div>
                ` : ''}
              </div>
            </div>

            ${q.type === 'mc' ? (() => {
              const optImgs = Array.isArray(q.optionImages) ? q.optionImages : [];
              const hasOptImgs = optImgs.some(Boolean);
              if (hasOptImgs) {
                return `
                  <div class="mc-options-grid mc-photo-grid">
                    ${[0, 1, 2, 3].map((idx) => {
                      const imgSrc = optImgs[idx];
                      const txt = (q.options && q.options[idx]) || '';
                      return `
                        <div class="mc-photo-card">
                          <div class="mc-photo-img-wrap">
                            ${imgSrc ? `<img src="${escapeAttr(imgSrc)}" alt="Optie ${letters[idx]}" />` : `<div style="height:100%; display:grid; place-items:center; color:var(--silver); font-size:14px;">Optie ${letters[idx]}</div>`}
                            <span class="mc-photo-badge opt-${idx}">${letters[idx]} ${icons[idx]}</span>
                          </div>
                          ${txt ? `<div class="mc-photo-caption">${escapeHtml(txt)}</div>` : ''}
                        </div>
                      `;
                    }).join('')}
                  </div>
                `;
              }
              return `
                <div class="mc-options-grid">
                  ${(q.options || []).map((opt, idx) => `
                    <div class="mc-option-card opt-${idx}">
                      <div class="mc-letter-badge">${letters[idx]}<span>${icons[idx]}</span></div>
                      <div class="mc-option-text">${escapeHtml(opt)}</div>
                    </div>
                  `).join('')}
                </div>
              `;
            })() : `
              <div class="tv-open-prompt">
                <div class="tv-open-prompt-left">
                  <div class="tv-open-icon">${q.type === 'open' ? '✍️' : '🎯'}</div>
                  <div>
                    <div style="font-weight:700; font-size:17px; color:var(--gold-light);">
                      ${q.type === 'open' ? 'Antwoorden komen live binnen...' : 'Schattingen komen live binnen...'}
                    </div>
                    <div style="font-size:13px; color:var(--silver);">Vul je antwoord in op je telefoon!</div>
                  </div>
                </div>
                <span class="meta-pill gold tabular">${answeredCount} / ${players.length} binnen</span>
              </div>
            `}
          </div>

          <div class="answered-strip">
            <div class="answered-avatars">
              ${players.length === 0
                ? `<span style="font-size:13px; color:var(--silver);">Wachten op deelnemers...</span>`
                : players.map((p) => {
                    const isDone = !!qAnswers[p.id];
                    return `
                      <div class="answered-chip ${isDone ? 'done' : ''}">
                        ${avatarHTML(p.avatar, 'xs')}
                        <span class="answered-chip-name">${escapeHtml(p.name)}</span>
                        <span style="font-size:11px; font-weight:700; color:${isDone ? '#96f2cc' : 'var(--silver)'};">${isDone ? '✅ Verstuurd' : '⏳ Bezig...'}</span>
                      </div>
                    `;
                  }).join('')}
            </div>
            <div class="answered-strip-actions">
              <span class="meta-pill gold tabular">${answeredCount}/${players.length} klaar</span>
            </div>
          </div>
        </div>
      `;
    } else if (phase === 'reveal') {
      const results = evaluateQuestion(q);
      let approxHTML = '';
      if (q.type === 'approx') {
        const min = Number(q.min) || 0;
        const max = Number(q.max) || 100;
        const span = Math.max(1, max - min);
        const toPct = (v) => Math.max(4, Math.min(96, ((Number(v) - min) / span) * 100));
        const targetPct = toPct(q.correctNumber);
        approxHTML = `
          <div class="glass-card approx-scale-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-weight:700; color:var(--gold-light); font-size:15px;">🎯 Wie zat er het dichtst bij?</span>
              <span style="font-size:12px; color:var(--silver);">Schaal: ${min} – ${max} ${escapeHtml(q.unit || '')}</span>
            </div>
            <div class="approx-track-wrap">
              <div class="approx-target-pin" style="left:${targetPct}%">
                <div class="approx-target-badge">✨ Exact: ${q.correctNumber}</div>
                <div class="approx-target-line"></div>
              </div>
              ${results.filter((r) => r.hasAnswered).map((r) => `
                <div class="approx-player-marker" style="left:${toPct(r.rawValue)}%">
                  ${avatarHTML(r.player.avatar, 'xs')}
                  <span class="approx-player-val tabular">${r.rawValue}</span>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }

      const revealImgSrc = q.revealImage || (q.mediaType === 'photo' ? q.mediaUrl : '');
      body = `
        <div style="display:flex; flex-direction:column; gap:14px;">
          <div class="reveal-answer-banner">
            <div class="reveal-answer-body">
              <div class="reveal-answer-label">✨ Het juiste antwoord · Vraag ${(room.questionIndex || 0) + 1}</div>
              <div class="reveal-answer-value">${escapeHtml(q.correctDisplay)}</div>
              ${q.funFact ? `<div class="reveal-answer-funfact">${escapeHtml(q.funFact)}</div>` : ''}
            </div>
            ${revealImgSrc ? `
              <div class="reveal-answer-photo-wrap">
                <img class="reveal-answer-photo" src="${escapeAttr(revealImgSrc)}" alt="${escapeAttr(q.correctDisplay)}" />
              </div>
            ` : ''}
          </div>

          ${approxHTML}

          <div class="qscore-grid">
            ${results.map((r) => `
              <div class="qscore-card ${r.isCorrect ? 'is-correct' : 'is-wrong'}">
                ${avatarHTML(r.player.avatar, 'md')}
                <div class="qscore-info">
                  <div class="qscore-name">
                    ${escapeHtml(r.player.name)}
                    ${r.isCorrect ? '<span style="color:#8ee0c1;">✓</span>' : '<span style="color:#f29498;">✗</span>'}
                  </div>
                  <div class="qscore-answer-text" title="${escapeAttr(r.displayAnswer)}">${escapeHtml(r.displayAnswer)}</div>
                  ${r.partialMatches === 2 ? `<span class="fuzzy-tag">🌟 Titel &amp; artiest goed!</span>` : ''}
                  ${r.partialMatches === 1 ? `<span class="fuzzy-tag">✨ 1 van 2 goed!</span>` : ''}
                  ${r.fuzzyApproved && r.partialMatches === null ? `<span class="fuzzy-tag">✨ Typfout / jury goedgekeurd</span>` : ''}
                  ${r.approxRank === 1 ? `<span class="fuzzy-tag">🎯 Het dichtst bij!</span>` : ''}
                  ${r.approxRank === 2 ? `<span class="fuzzy-tag">🥈 Op 1 na dichtst bij!</span>` : ''}
                </div>
                <div class="qscore-points tabular ${r.points > 0 ? 'plus' : 'zero'}">+${r.points}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (phase === 'leaderboard') {
      const board = computeLeaderboard();
      const maxScore = Math.max(1, board[0]?.total || 1);
      body = `
        <div class="glass-card leaderboard-card">
          <div class="card-header-row">
            <div>
              <span class="meta-pill gold" style="margin-bottom:6px;">🏆 Tussenstand · Na vraag ${(room.questionIndex || 0) + 1} van ${qs.length}</span>
              <h1 class="lobby-title">Algemeen Klassement</h1>
            </div>
          </div>
          <div class="leaderboard-list">
            ${board.map((p, idx) => {
              const rank = idx + 1;
              const pct = Math.max(12, Math.round((p.total / maxScore) * 100));
              return `
                <div class="lb-row ${rank === 1 ? 'rank-1' : ''}">
                  <div class="lb-rank">${rank === 1 ? '👑' : `#${rank}`}</div>
                  ${avatarHTML(p.avatar, 'sm')}
                  <div class="lb-name-wrap">
                    <span class="lb-name">${escapeHtml(p.name)}</span>
                  </div>
                  <div class="lb-bar-track">
                    <div class="lb-bar-fill" style="width:${pct}%"></div>
                  </div>
                  <div class="lb-score tabular">${p.total} <span style="font-size:13px; color:var(--silver);">pt</span></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (phase === 'podium') {
      const board = computeLeaderboard();
      const first = board[0];
      const second = board[1];
      const third = board[2];
      body = `
        <div class="podium-stage">
          <div style="text-align:center;">
            <span class="meta-pill gold">✨ De Grote Oudejaarsquiz · De Winnaars ✨</span>
            <h1 class="lobby-title" style="margin-top:8px; font-size:clamp(30px, 3.4vw, 46px);">
              ${first ? `Gefeliciteerd, ${escapeHtml(first.name)}!` : 'Gelukkig Nieuwjaar!'}
            </h1>
          </div>

          <div class="podium-columns">
            ${second ? `
              <div class="podium-col place-2">
                ${avatarHTML(second.avatar, 'md')}
                <div style="font-weight:700; font-size:17px;">${escapeHtml(second.name)}</div>
                <div class="podium-block">
                  <div class="podium-rank-num">2</div>
                  <div class="tabular" style="font-weight:700;">${second.total} pt</div>
                </div>
              </div>
            ` : ''}
            ${first ? `
              <div class="podium-col place-1">
                <div class="podium-crown">👑</div>
                ${avatarHTML(first.avatar, 'lg')}
                <div style="font-weight:800; font-size:21px; color:var(--gold-light);">${escapeHtml(first.name)}</div>
                <div class="podium-block">
                  <div class="podium-rank-num">1</div>
                  <div class="tabular" style="font-weight:800; font-size:19px; color:var(--gold-light);">${first.total} pt</div>
                </div>
              </div>
            ` : ''}
            ${third ? `
              <div class="podium-col place-3">
                ${avatarHTML(third.avatar, 'md')}
                <div style="font-weight:700; font-size:17px;">${escapeHtml(third.name)}</div>
                <div class="podium-block">
                  <div class="podium-rank-num">3</div>
                  <div class="tabular" style="font-weight:700;">${third.total} pt</div>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    } else if (phase === 'review') {
      body = `
        <div class="glass-card" style="display:flex; flex-direction:column; gap:14px;">
          <div>
            <span class="meta-pill gold">📋 Antwoordenoverzicht · Terugblik 2026</span>
            <h2 class="card-heading" style="margin-top:6px;">Alle vragen &amp; juiste antwoorden</h2>
          </div>
          <div class="review-list" style="max-height:none;">
            ${qs.map((item, i) => `
              <div class="review-item">
                <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--gold);">
                  <span>Vraag ${i + 1} · ${escapeHtml(item.category)}</span>
                  <span>${difficultyBadge(item.difficulty).stars}</span>
                </div>
                <div class="review-item-q">${escapeHtml(item.text)}</div>
                <div class="review-item-a">✓ ${escapeHtml(item.correctDisplay)}</div>
                ${item.funFact ? `<div class="review-item-note">${escapeHtml(item.funFact)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    return `
      <div class="tv-fullscreen-shell">
        ${phase !== 'standby' ? `
          <header class="tv-topbar">
            <div class="tv-brand">
              <div class="tv-brand-icon">🥂</div>
              <div>
                <div class="tv-brand-title">De Grote Oudejaarsquiz</div>
                <div class="tv-brand-sub">Kamer ${escapeHtml(ui.roomCode)} · ${players.length} spelers</div>
              </div>
            </div>
            <div class="tv-meta-pills">
              <span class="meta-pill gold">${scoreLabel}</span>
              <span class="meta-pill tabular">⏱️ ${formatDuration(getElapsedQuizSec())} / 30:00</span>
              <span class="meta-pill tabular" id="topbar-clock">20:15</span>
            </div>
          </header>
        ` : ''}
        <div class="tv-screen-body">${body}</div>
      </div>

      <div class="tv-corner-exit">
        <button class="btn-glass" style="padding:7px 13px; font-size:12px;" data-action="toggle-fullscreen">
          ⛶ Volledig scherm
        </button>
        <button class="btn-glass" style="padding:7px 13px; font-size:12px;" data-action="enter-role" data-role="home">
          ← Startscherm
        </button>
      </div>
    `;
  }

  // =========================================================================
  // ROLE 2: PURE PLAYER SCREEN (NO HOST ACCESS, NO SPOILERS)
  // =========================================================================

  function renderPlayerScreen() {
    const joinedPlayer = room?.players && room.players[ui.playerId];
    const phase = room?.phase || 'standby';

    if (!joinedPlayer || ui.playerEditingProfile) {
      return `
        <div class="player-standalone-shell">
          <div class="player-card-container">
            <div style="text-align:center;">
              <span class="meta-pill gold" style="font-size:12px;">📱 Deelnemer · Kamer ${escapeHtml(ui.roomCode)}</span>
              <h1 style="font-family:var(--font-display); font-size:26px; color:var(--gold-light); margin-top:10px;">
                De Grote Oudejaarsquiz
              </h1>
              <p style="font-size:13px; color:var(--silver); margin-top:4px;">
                Vul je naam in en kies jouw gezellige Oud &amp; Nieuw poppetje
              </p>
            </div>

            <div class="field-group">
              <label class="field-label">Jouw Naam</label>
              <input class="player-input" id="join-name-input" type="text" maxlength="16"
                     value="${escapeAttr(ui.playerName)}" placeholder="Bijv. Sanne, Bram, Opa Henk..." />
            </div>

            <div class="field-group">
              <label class="field-label">Kies je Oud &amp; Nieuw poppetje</label>
              <div class="avatar-picker-grid">
                ${avatars.map((av) => `
                  <button type="button" class="avatar-pick-btn ${ui.playerAvatar === av.id ? 'selected' : ''}"
                          data-action="pick-avatar" data-avatar="${av.id}">
                    ${avatarHTML(av.id, 'sm')}
                    <span class="avatar-pick-label">${av.label}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <button class="btn-festive" style="width:100%;" data-action="player-join">
              🥂 Doe mee met de quiz!
            </button>
          </div>
        </div>
      `;
    }

    const q = currentQuestion();
    const myAns = room?.answers?.[q.id]?.[ui.playerId];
    const board = computeLeaderboard();
    const myRank = Math.max(1, board.findIndex((p) => p.id === ui.playerId) + 1);
    const myTotal = board.find((p) => p.id === ui.playerId)?.total || 0;

    const header = `
      <div class="player-header-strip">
        <div style="display:flex; align-items:center; gap:10px;">
          ${avatarHTML(joinedPlayer.avatar, 'sm')}
          <div>
            <div style="font-weight:700; font-size:15px;">${escapeHtml(joinedPlayer.name)}</div>
            <div style="font-size:12px; color:var(--gold-light);">Plek #${myRank} · ${myTotal} pt</div>
          </div>
        </div>
        <button class="btn-glass" style="padding:6px 12px; font-size:12px;" data-action="player-edit-profile">
          ✏️ Profiel
        </button>
      </div>
    `;

    let inner = '';
    if (phase === 'standby' || phase === 'lobby') {
      inner = `
        <div class="glass-card" style="text-align:center; padding:28px 18px;">
          <div style="font-size:48px; margin-bottom:10px;">🥂</div>
          <h2 style="font-family:var(--font-display); font-size:24px; color:var(--gold-light);">Je doet mee!</h2>
          <p style="font-size:14px; color:var(--silver); margin-top:8px; line-height:1.55;">
            Kijk naar het grote TV-scherm. Zodra de quizleider de volgende vraag start, verschijnen hier automatisch je antwoordknoppen.
          </p>
        </div>
      `;
    } else if (phase === 'question') {
      const icons = ['🥂', '⭐', '🎆', '🎉'];
      const letters = ['A', 'B', 'C', 'D'];

      if (myAns) {
        inner = `
          <div class="glass-card" style="text-align:center; padding:26px 16px; border-color:rgba(110,224,184,0.7); background:rgba(20,54,44,0.78);">
            <div style="font-size:48px; margin-bottom:8px;">✅</div>
            <h2 style="font-family:var(--font-display); font-size:24px; color:#96f2cc;">Antwoord verstuurd!</h2>
            <p style="font-size:13.5px; color:var(--cream-soft); margin-top:6px;">
              Jouw antwoord is goed binnengekomen! Even wachten tot de quizleider het juiste antwoord op TV onthult...
            </p>
            <div class="meta-pill gold" style="margin-top:14px;">
              Jouw antwoord: ${q.type === 'mc' ? (q.options?.[myAns.value] ? `${letters[myAns.value]} · ${escapeHtml(q.options[myAns.value])}` : `Foto ${letters[myAns.value]}`) : escapeHtml(myAns.value)}
            </div>
          </div>
        `;
      } else {
        let controls = '';
        if (q.type === 'mc') {
          const optImgs = Array.isArray(q.optionImages) ? q.optionImages : [];
          const hasOptImgs = optImgs.some(Boolean);
          if (hasOptImgs) {
            controls = `
              <div class="mobile-mc-grid mobile-photo-grid">
                ${[0, 1, 2, 3].map((idx) => {
                  const imgSrc = optImgs[idx];
                  const txt = (q.options && q.options[idx]) || `Foto ${letters[idx]}`;
                  return `
                    <button class="mobile-mc-photo-btn" data-action="submit-mc" data-idx="${idx}">
                      <div class="mobile-mc-photo-thumb">
                        ${imgSrc ? `<img src="${escapeAttr(imgSrc)}" alt="Optie ${letters[idx]}" />` : ''}
                        <span class="mc-photo-badge opt-${idx}" style="top:6px; left:6px; padding:3px 8px; font-size:12px;">${letters[idx]}</span>
                      </div>
                      <div class="mobile-mc-photo-label">${escapeHtml(txt)}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            `;
          } else {
            controls = `
              <div class="mobile-mc-grid">
                ${(q.options || []).map((opt, idx) => `
                  <button class="mobile-mc-btn opt-${idx}" data-action="submit-mc" data-idx="${idx}">
                    <div class="mc-letter-badge" style="width:38px; height:38px; font-size:15px;">
                      ${letters[idx]}<span>${icons[idx]}</span>
                    </div>
                    <span>${escapeHtml(opt)}</span>
                  </button>
                `).join('')}
              </div>
            `;
          }
        } else if (q.type === 'open') {
          controls = `
            <div style="display:flex; flex-direction:column; gap:10px;">
              <div style="font-size:12px; color:#96f2cc; background:rgba(45,122,98,0.22); padding:9px 12px; border-radius:12px; border:1px solid rgba(110,224,184,0.3);">
                ✨ Kleine spellingsfoutjes zijn toegestaan!
              </div>
              <input class="player-input" id="open-answer-input" type="text" placeholder="Typ hier je antwoord..." autocomplete="off" />
              <button class="btn-festive" style="width:100%;" data-action="submit-open">Verstuur Antwoord ✨</button>
            </div>
          `;
        } else if (q.type === 'approx') {
          const min = Number(q.min) || 0;
          const max = Number(q.max) || 100;
          const mid = Math.round((min + max) / 2);
          controls = `
            <div style="display:flex; flex-direction:column; gap:12px;">
              <div style="text-align:center; padding:12px; border-radius:16px; background:rgba(244,196,106,0.12); border:1px solid rgba(244,196,106,0.32);">
                <div style="font-size:11px; color:var(--silver); text-transform:uppercase;">Jouw schatting</div>
                <div class="tabular" id="approx-preview-num" style="font-family:var(--font-display); font-size:34px; font-weight:700; color:var(--gold-light);">
                  ${mid} <span style="font-size:14px;">${escapeHtml(q.unit || '')}</span>
                </div>
              </div>
              <input class="approx-slider" id="approx-slider-input" type="range" min="${min}" max="${max}" step="${q.step || 1}" value="${mid}" />
              <input class="player-input tabular" id="approx-number-input" type="number" min="${min}" max="${max}" value="${mid}" />
              <button class="btn-festive" style="width:100%;" data-action="submit-approx">🎯 Schatting Insturen</button>
            </div>
          `;
        }

        inner = `
          <div style="padding:12px 14px; border-radius:16px; background:rgba(255,255,255,0.05); border:1px solid rgba(244,196,106,0.2);">
            <div style="font-size:11px; color:var(--gold); font-weight:700; margin-bottom:4px;">
              VRAAG ${(room.questionIndex || 0) + 1} · ${escapeHtml(q.category)}
            </div>
            <div style="font-size:14px; line-height:1.45; color:var(--cream);">${escapeHtml(q.text)}</div>
          </div>
          ${controls}
        `;
      }
    } else if (phase === 'reveal') {
      const results = evaluateQuestion(q);
      const myRes = results.find((r) => r.player.id === ui.playerId);
      inner = `
        <div class="glass-card" style="text-align:center; padding:24px 16px; border-color:${myRes?.isCorrect ? 'rgba(110,224,184,0.65)' : 'rgba(240,120,126,0.45)'};">
          <div style="font-size:48px; margin-bottom:8px;">${myRes?.isCorrect ? '🎉' : '❄️'}</div>
          <h2 style="font-family:var(--font-display); font-size:24px; color:${myRes?.isCorrect ? '#96f2cc' : '#ffc2c5'};">
            ${myRes?.isCorrect ? `Goed zo! +${myRes.points} pt` : 'Helaas, geen punten'}
          </h2>
          ${myRes?.fuzzyApproved ? `<div class="fuzzy-tag" style="margin-top:8px;">✨ Goedgekeurd ondanks typfout!</div>` : ''}
          <p style="font-size:13px; color:var(--silver); margin-top:10px;">
            Juiste antwoord: <strong style="color:var(--cream);">${escapeHtml(q.correctDisplay)}</strong>
          </p>
        </div>
      `;
    } else {
      inner = `
        <div class="glass-card" style="text-align:center; padding:26px 16px;">
          <div style="font-size:48px; margin-bottom:8px;">${myRank === 1 ? '👑' : '⭐'}</div>
          <h2 style="font-family:var(--font-display); font-size:24px; color:var(--gold-light);">
            ${phase === 'podium' ? `Je bent #${myRank} geworden!` : `Jouw positie: #${myRank}`}
          </h2>
          <p style="font-size:14px; color:var(--silver); margin-top:8px;">
            Totaalscore: <strong style="color:var(--cream);">${myTotal} punten</strong>. Kijk op de TV!
          </p>
        </div>
      `;
    }

    return `
      <div class="player-standalone-shell">
        <div class="player-card-container">
          ${header}
          ${inner}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // ROLE 3: PIN-PROTECTED QUIZMASTER PORTAL (LIVE REGIE + EDITOR + CLOUD)
  // =========================================================================

  function renderHostPinGate() {
    return `
      <div class="pin-gate-wrap">
        <div class="glass-card pin-gate-card">
          <div style="font-size:46px;">🔒</div>
          <h1 style="font-family:var(--font-display); font-size:28px; color:var(--gold-light);">Quizleider Toegang</h1>
          <p style="font-size:13.5px; color:var(--silver); line-height:1.5;">
            Voer de Quizleider-PIN in om de regie te starten of vragen toe te voegen.
            <br/><span style="color:var(--gold);">Standaard PIN: <strong>2026</strong></span> (kun je direct aanpassen)
          </p>
          <input class="player-input pin-input" id="host-pin-input" type="password" inputmode="numeric" maxlength="8" placeholder="••••" autofocus />
          ${ui.pinError ? `<div style="font-size:13px; color:#ff969b; font-weight:600;">${ui.pinError}</div>` : ''}
          <button class="btn-festive" style="width:100%;" data-action="unlock-host">
            🎙️ Inloggen als Quizleider
          </button>
          <button class="btn-glass" style="width:100%;" data-action="enter-role" data-role="home">
            ← Terug naar Startscherm
          </button>
        </div>
      </div>
    `;
  }

  function renderHostLiveTab() {
    const qs = getQuestions();
    const q = currentQuestion();
    const players = getPlayersArray();
    const results = evaluateQuestion(q);
    const phase = room?.phase || 'standby';
    const settings = room?.settings || {};
    const pacePct = Math.min(100, Math.round((getElapsedQuizSec() / 1800) * 100));

    // Smart Primary Next Step Button
    let nextLabel = '🥂 Open QR-Lobby op TV';
    let nextAction = 'host-phase';
    let nextPhase = 'lobby';
    if (phase === 'lobby') { nextLabel = '▶ Start Vraag 1'; nextAction = 'host-start-quiz'; }
    else if (phase === 'question') {
      nextLabel = settings.reviewMode === 'afterwards'
        ? '➡ Volgende Vraag (Antwoorden achteraf)'
        : '✨ Sluit & Onthul Score op TV';
      nextAction = settings.reviewMode === 'afterwards' ? 'host-next-q' : 'host-phase';
      nextPhase = 'reveal';
    } else if (phase === 'reveal') {
      nextLabel = '🏆 Toon Algemeen Klassement';
      nextAction = 'host-phase';
      nextPhase = 'leaderboard';
    } else if (phase === 'leaderboard') {
      nextLabel = (room.questionIndex || 0) < qs.length - 1 ? '➡ Start Volgende Vraag' : '🥇 Naar Eindpodium';
      nextAction = 'host-next-q';
    } else if (phase === 'podium') {
      nextLabel = '📋 Alle Antwoorden Doornemen';
      nextAction = 'host-phase';
      nextPhase = 'review';
    } else if (phase === 'review') {
      nextLabel = '⏱️ Terug naar Aftelklok';
      nextAction = 'host-phase';
      nextPhase = 'standby';
    }

    return `
      <div class="host-live-grid">
        <!-- LEFT: PACING, SCREEN LAUNCHERS & QUESTION SELECTOR -->
        <div style="display:flex; flex-direction:column; gap:14px;">
          <div class="host-panel">
            <div class="host-section-title">
              <span>📺 SCHERMEN OPENEN & CASTEN</span>
              <span class="tabular">Kamer ${escapeHtml(ui.roomCode)}</span>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn-gold" style="flex:1; padding:10px 14px; font-size:13px;" data-action="open-tv-tab">
                📺 Open TV-Scherm
              </button>
              <button class="btn-glass" style="flex:1; padding:10px 14px; font-size:13px;" data-action="open-player-tab">
                📱 Test-Deelnemer
              </button>
              <button class="btn-glass" style="padding:10px 14px; font-size:13px;" data-action="copy-join-link">
                🔗 Kopieer Link
              </button>
            </div>
          </div>

          <div class="host-panel">
            <div class="host-section-title">
              <span>🎙️ VOORTGANG & TEMPO (MAX 30 MIN)</span>
              <span class="tabular">⏱️ ${formatDuration(getElapsedQuizSec())} / 30:00</span>
            </div>
            <div class="lb-bar-track" style="height:8px;">
              <div class="lb-bar-fill" style="width:${pacePct}%"></div>
            </div>
            <button class="btn-festive" style="width:100%;" data-action="${nextAction}" ${nextPhase ? `data-phase="${nextPhase}"` : ''}>
              ${nextLabel}
            </button>

            <div class="host-nav-grid" style="grid-template-columns:repeat(3, 1fr);">
              <button class="host-step-btn ${phase === 'standby' ? 'active' : ''}" data-action="host-phase" data-phase="standby">⏱️ Aftelklok</button>
              <button class="host-step-btn ${phase === 'lobby' ? 'active' : ''}" data-action="host-phase" data-phase="lobby">🥂 QR Lobby</button>
              <button class="host-step-btn ${phase === 'question' ? 'active' : ''}" data-action="host-phase" data-phase="question">❓ Vraag ${(room.questionIndex || 0) + 1}</button>
              <button class="host-step-btn ${phase === 'reveal' ? 'active' : ''}" data-action="host-phase" data-phase="reveal">📊 Score</button>
              <button class="host-step-btn ${phase === 'leaderboard' ? 'active' : ''}" data-action="host-phase" data-phase="leaderboard">🏆 Stand</button>
              <button class="host-step-btn ${phase === 'podium' ? 'active' : ''}" data-action="host-phase" data-phase="podium">🥇 Podium</button>
            </div>
          </div>

          <div class="host-panel">
            <div class="host-section-title">
              <span>❓ SPRING NAAR VRAAG (${qs.length} VRAGEN)</span>
              <button class="mini-icon-btn" style="width:auto; padding:0 10px;" data-action="host-tab" data-tab="editor">✏️ Bewerk vragen</button>
            </div>
            <div class="host-q-pills">
              ${qs.map((item, idx) => {
                const icon = item.mediaType === 'photo' ? '📷' : item.mediaType === 'video' ? '🎬' : item.type === 'approx' ? '🎯' : item.type === 'open' ? '✍️' : '🔘';
                return `
                  <button class="host-q-pill ${(room.questionIndex || 0) === idx ? 'active' : ''}"
                          data-action="host-pick-q" data-qidx="${idx}" title="${escapeAttr(item.text)}">
                    ${icon} V${idx + 1}
                  </button>
                `;
              }).join('')}
            </div>
            <div style="font-size:13px; color:var(--cream-soft); padding:10px 12px; border-radius:12px; background:rgba(7,13,30,0.55); border:1px solid rgba(244,196,106,0.16);">
              <div style="font-size:11px; color:var(--gold); font-weight:700; margin-bottom:4px;">ACTIEVE VRAAG · ANTWOORD (ALLEEN VOOR JOU)</div>
              <div>${escapeHtml(q.text)}</div>
              <div style="margin-top:6px; color:#96f2cc; font-weight:700;">✓ Goed antwoord: ${escapeHtml(q.correctDisplay)}</div>
            </div>
          </div>
        </div>

        <!-- RIGHT: LIVE PLAYERS, SPELLING JURY & SETTINGS -->
        <div style="display:flex; flex-direction:column; gap:14px;">
          <div class="host-panel">
            <div class="host-section-title">
              <span>👥 DEELNEMERS (${players.length}) & LIVE ANTWOORDEN</span>
              <div style="display:flex; gap:6px;">
                <button class="mini-icon-btn" style="width:auto; padding:0 8px;" data-action="seed-demo" title="Voeg 6 test-spelers toe">✨ +6 Demo</button>
                <button class="mini-icon-btn danger" style="width:auto; padding:0 10px;" data-action="clear-players" title="Wis alle spelers, antwoorden en punten en begin schoon (vragen blijven staan)">🧹 Reset Spel</button>
              </div>
            </div>

            ${players.length === 0 ? `
              <div style="font-size:13px; color:var(--silver); text-align:center; padding:16px;">
                Nog geen spelers aangemeld. Open het TV-scherm (QR-code), open een Test-Deelnemer tabblad, of klik op <strong>✨ +6 Demo</strong>!
              </div>
            ` : `
              <div style="display:flex; flex-direction:column; gap:7px;">
                ${results.map((r) => `
                  <div class="jury-row">
                    ${avatarHTML(r.player.avatar, 'xs')}
                    <div class="jury-player">
                      <div class="jury-player-name">
                        <strong>${escapeHtml(r.player.name)}</strong>
                        ${r.fuzzyApproved ? ' · ✨ typfout OK' : ''}
                      </div>
                      <div class="jury-player-ans">
                        ${r.hasAnswered ? escapeHtml(r.displayAnswer) : '<span style="color:var(--muted);">Nog niet geantwoord...</span>'}
                      </div>
                    </div>
                    ${q.type === 'open' && r.hasAnswered ? `
                      <button class="jury-toggle ${r.isCorrect ? 'ok' : 'no'}"
                              data-action="toggle-jury" data-qid="${q.id}" data-pid="${r.player.id}">
                        ${q.partialParts
                          ? (r.partialMatches === 2 ? '🌟 Beide (3pt)' : r.partialMatches === 1 ? '⭐ 1 goed (2pt)' : '✗ Fout (0pt)')
                          : (r.isCorrect ? '✓ Goed' : '✗ Fout')}
                      </button>
                    ` : `
                      <span style="font-size:12px; font-weight:700; color:${r.hasAnswered ? (r.isCorrect ? '#96f2cc' : '#ff9ea3') : 'var(--muted)'};">
                        ${r.hasAnswered ? (r.isCorrect ? `+${r.points} pt` : '0 pt') : '…'}
                      </span>
                    `}
                    <button class="mini-icon-btn danger" title="Verwijder speler" data-action="kick-player" data-pid="${r.player.id}">✕</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div class="host-panel">
            <div class="host-section-title"><span>⚙️ QUIZ- & SFEERINSTELLINGEN</span></div>
            <div class="field-group">
              <label class="field-label">Puntentelling</label>
              <div class="seg-control">
                <button class="seg-btn ${settings.scoringMode === 'difficulty' ? 'active' : ''}" data-action="set-setting" data-key="scoringMode" data-val="difficulty">⭐ 1/2/3 pt</button>
                <button class="seg-btn ${settings.scoringMode === 'speed' ? 'active' : ''}" data-action="set-setting" data-key="scoringMode" data-val="speed">⚡ Snelheid</button>
                <button class="seg-btn ${settings.scoringMode === 'combo' ? 'active' : ''}" data-action="set-setting" data-key="scoringMode" data-val="combo">✨ Combi</button>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">Antwoorden doornemen</label>
              <div class="seg-control">
                <button class="seg-btn ${settings.reviewMode !== 'afterwards' ? 'active' : ''}" data-action="set-setting" data-key="reviewMode" data-val="immediate">Gelijk na elke vraag</button>
                <button class="seg-btn ${settings.reviewMode === 'afterwards' ? 'active' : ''}" data-action="set-setting" data-key="reviewMode" data-val="afterwards">Alles na afloop</button>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">Tijdslimiet per vraag</label>
              <div class="seg-control">
                <button class="seg-btn ${!settings.timerEnabled ? 'active' : ''}" data-action="set-bool-setting" data-key="timerEnabled" data-val="false">😌 Geen limiet (Quizleider bepaalt)</button>
                <button class="seg-btn ${settings.timerEnabled ? 'active' : ''}" data-action="set-bool-setting" data-key="timerEnabled" data-val="true">⏱️ Met timer</button>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">Achtergrondklok op TV</label>
              <div class="seg-control">
                <button class="seg-btn ${settings.clockMode !== 'clock' ? 'active' : ''}" data-action="set-setting" data-key="clockMode" data-val="countdown">⏱️ Aftellen naar 2027</button>
                <button class="seg-btn ${settings.clockMode === 'clock' ? 'active' : ''}" data-action="set-setting" data-key="clockMode" data-val="clock">🕒 Gewone klok</button>
              </div>
            </div>
            <div class="form-row-2">
              <div class="field-group">
                <label class="field-label">🎆 Gouden vuurwerk op TV</label>
                <div class="seg-control">
                  <button class="seg-btn ${settings.snowMode === 'off' ? 'active' : ''}" data-action="set-setting" data-key="snowMode" data-val="off">Uit</button>
                  <button class="seg-btn ${settings.snowMode === 'soft' ? 'active' : ''}" data-action="set-setting" data-key="snowMode" data-val="soft">Zacht</button>
                  <button class="seg-btn ${settings.snowMode === 'flurry' ? 'active' : ''}" data-action="set-setting" data-key="snowMode" data-val="flurry">Feest!</button>
                </div>
              </div>
              <div class="field-group">
                <label class="field-label">✨ Sterrenslinger &amp; Geluid</label>
                <div style="display:flex; gap:6px;">
                  <button class="host-step-btn ${settings.garlandOn !== false ? 'active' : ''}" style="flex:1;" data-action="toggle-setting" data-key="garlandOn">✨ Lichtjes</button>
                  <button class="host-step-btn ${settings.soundOn !== false ? 'active' : ''}" style="flex:1;" data-action="toggle-setting" data-key="soundOn">🔔 Geluid</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderHostOnlineTab() {
    const cfg = Sync.loadCloudConfig();
    const isCloud = Sync.isCloudActive();
    return `
      <div class="host-live-grid">
        <div class="host-panel">
          <div class="host-section-title">
            <span>🌐 ONLINE MULTIPLAYER (FIREBASE)</span>
            <span class="cloud-status-pill ${isCloud ? 'online' : 'local'}">
              ${isCloud ? '🟢 Online Cloud Actief' : '🟡 Lokaal (Multi-Tab)'}
            </span>
          </div>
          <p style="font-size:13.5px; color:var(--silver); line-height:1.55;">
            Zonder instellingen werkt de quiz direct op dit apparaat (open TV, Quizleider en Deelnemer in losse tabbladen).
            Wil je met <strong>6 echte telefoons + TV via internet</strong> spelen? Koppel dan in 2 minuten een gratis Firebase Realtime Database:
          </p>
          <ol style="font-size:13px; color:var(--cream-soft); line-height:1.65; padding-left:18px;">
            <li>Ga naar <strong>console.firebase.google.com</strong> en klik op <em>Project toevoegen</em> (gratis).</li>
            <li>Kies in het menu <em>Build → Realtime Database → Database maken</em> (kies <strong>Testmodus</strong>).</li>
            <li>Kopieer de Database-URL (eindigt op <code>.firebasedatabase.app</code>) en plak hem hieronder!</li>
          </ol>

          <div class="field-group">
            <label class="field-label">Firebase Realtime Database URL</label>
            <input class="field-input" id="cfg-firebase-url" type="url" value="${escapeAttr(cfg.firebaseDbUrl)}"
                   placeholder="https://mijn-kerstquiz-default-rtdb.europe-west1.firebasedatabase.app" />
          </div>

          <div class="form-row-2">
            <div class="field-group">
              <label class="field-label">Kamercode</label>
              <input class="field-input" id="cfg-room-code" type="text" maxlength="10" value="${escapeAttr(ui.roomCode)}" />
            </div>
            <div class="field-group">
              <label class="field-label">Quizleider PIN-code</label>
              <input class="field-input" id="cfg-host-pin" type="text" maxlength="8" value="${escapeAttr(cfg.hostPin)}" />
            </div>
          </div>

          <button class="btn-festive" data-action="save-cloud-config">
            💾 Instellingen Opslaan & Verbinden
          </button>
        </div>

        <div class="host-panel">
          <div class="host-section-title"><span>🚀 ONLINE ZETTEN (GRATIS HOSTING)</span></div>
          <p style="font-size:13.5px; color:var(--silver); line-height:1.55;">
            Deze hele webapp bestaat uit gewone HTML/CSS/JS-bestanden zonder zware server.
            Je zet hem in 30 seconden gratis online door de map <code>kerstquiz-2026</code> te slepen naar:
          </p>
          <ul style="font-size:13px; color:var(--cream-soft); line-height:1.7; padding-left:18px;">
            <li><strong>Netlify Drop</strong> (app.netlify.com/drop) — map slepen en je hebt direct een eigen HTTPS-link!</li>
            <li><strong>Cloudflare Pages</strong> of <strong>GitHub Pages</strong> — ook 100% gratis.</li>
          </ul>
          <div class="field-group">
            <label class="field-label">Huidige Deelnemer-link (zit automatisch in QR-code)</label>
            <input class="field-input" type="text" readonly value="${escapeAttr(Sync.getJoinUrl())}" />
          </div>
          <button class="btn-gold" data-action="copy-join-link">🔗 Kopieer Deelnemer-link</button>
        </div>
      </div>
    `;
  }

  function renderHostDashboard() {
    if (!ui.hostAuthed) return renderHostPinGate();
    const qs = getQuestions();
    const isCloud = Sync.isCloudActive();

    return `
      <div class="host-dashboard-shell">
        <header class="host-header-bar">
          <div class="tv-brand">
            <div class="tv-brand-icon">🎙️</div>
            <div>
              <div class="tv-brand-title">Quizleider Portaal</div>
              <div class="tv-brand-sub">Kamer ${escapeHtml(ui.roomCode)} · ${qs.length} vragen</div>
            </div>
          </div>

          <div class="host-main-tabs">
            <button class="host-tab-btn ${ui.hostTab === 'live' ? 'active' : ''}" data-action="host-tab" data-tab="live">🎙️ Live Regie</button>
            <button class="host-tab-btn ${ui.hostTab === 'editor' ? 'active' : ''}" data-action="host-tab" data-tab="editor">✏️ Vragen Beheren (${qs.length})</button>
            <button class="host-tab-btn ${ui.hostTab === 'online' ? 'active' : ''}" data-action="host-tab" data-tab="online">🌐 Online & PIN</button>
          </div>

          <div style="display:flex; align-items:center; gap:8px;">
            <span class="cloud-status-pill ${isCloud ? 'online' : 'local'}">${isCloud ? '🟢 Cloud' : '🟡 Lokaal'}</span>
            <button class="btn-glass" style="padding:7px 12px; font-size:12px;" data-action="lock-host">🔒 Uitloggen</button>
          </div>
        </header>

        <div class="host-workspace">
          ${ui.hostTab === 'live' ? renderHostLiveTab()
            : ui.hostTab === 'editor' ? Editor.render(qs)
            : renderHostOnlineTab()}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MAIN RENDER & ATMOSPHERE SYNC
  // =========================================================================

  function render() {
    const root = document.getElementById('role-root');
    if (!root || !room) return;

    // Clear browser tab title per role so open tabs are never confusing!
    if (ui.role === 'tv') {
      document.title = '📺 TV-Scherm · Oudejaarsquiz';
    } else if (ui.role === 'host') {
      document.title = '🎙️ Quizleider · Oudejaarsquiz';
    } else if (ui.role === 'player') {
      const me = room.players && room.players[ui.playerId];
      document.title = me ? `📱 ${me.name} · Oudejaarsquiz` : '📱 Speler · Oudejaarsquiz';
    } else {
      document.title = '🥂 De Grote Oudejaarsquiz';
    }

    // Sync TV atmosphere settings globally
    const settings = room.settings || {};
    Atmo.setSnowMode(settings.snowMode || 'soft');
    Atmo.setSoundEnabled(settings.soundOn !== false);
    document.getElementById('garland-layer')?.classList.toggle('hidden', settings.garlandOn === false);

    // Trigger celebration chimes/confetti on TV when phase transitions
    if (ui.role === 'tv' && ui.lastPhase && ui.lastPhase !== room.phase) {
      if (room.phase === 'question') Atmo.playChime('soft');
      if (room.phase === 'reveal') Atmo.playChime('reveal');
      if (room.phase === 'podium') {
        Atmo.playChime('podium');
        Atmo.burstConfetti(120);
      }
    }
    ui.lastPhase = room.phase;

    if (ui.role === 'home') root.innerHTML = renderHomePortal();
    else if (ui.role === 'tv') root.innerHTML = renderTVScreen();
    else if (ui.role === 'player') root.innerHTML = renderPlayerScreen();
    else if (ui.role === 'host') root.innerHTML = renderHostDashboard();

    // Bind interactive approximation slider/number sync for Player
    const slider = document.getElementById('approx-slider-input');
    const numInput = document.getElementById('approx-number-input');
    const preview = document.getElementById('approx-preview-num');
    if (slider && numInput && preview) {
      const unit = escapeHtml(currentQuestion().unit || '');
      slider.addEventListener('input', () => {
        numInput.value = slider.value;
        preview.innerHTML = `${slider.value} <span style="font-size:14px;">${unit}</span>`;
      });
      numInput.addEventListener('input', () => {
        slider.value = numInput.value;
        preview.innerHTML = `${numInput.value} <span style="font-size:14px;">${unit}</span>`;
      });
    }

    // Bind Editor file upload & JSON import inputs
    const photoInput = document.getElementById('ed-photo-file');
    if (photoInput) {
      photoInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        Editor.syncDraftFromDOM();
        try {
          const dataUrl = await Editor.compressImageFile(file);
          Editor.setDraftProp('mediaUrl', dataUrl);
          showToast('📷 Foto geladen! Vergeet niet op "Vraag Opslaan" te klikken.');
          render();
        } catch (_) {
          showToast('Kon foto niet lezen.');
        }
      });
    }

    // Bind Editor file upload for each MC photo option (A-D)
    document.querySelectorAll('.ed-opt-file').forEach((inputEl) => {
      inputEl.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const optIdx = Number(inputEl.dataset.optIdx);
        Editor.syncDraftFromDOM();
        try {
          const dataUrl = await Editor.compressImageFile(file);
          const d = Editor.getDraft();
          if (d) {
            if (!Array.isArray(d.optionImages)) d.optionImages = ['', '', '', ''];
            d.optionImages[optIdx] = dataUrl;
          }
          showToast(`📷 Foto voor optie ${['A', 'B', 'C', 'D'][optIdx]} geladen!`);
          render();
        } catch (_) {
          showToast('Kon foto niet lezen.');
        }
      });
    });

    // Bind Editor file upload for optional reveal/answer photo
    const revealPhotoInput = document.getElementById('ed-reveal-file');
    if (revealPhotoInput) {
      revealPhotoInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        Editor.syncDraftFromDOM();
        try {
          const dataUrl = await Editor.compressImageFile(file);
          Editor.setDraftProp('revealImage', dataUrl);
          showToast('📷 Antwoord-foto geladen! Vergeet niet op "Vraag Opslaan" te klikken.');
          render();
        } catch (_) {
          showToast('Kon foto niet lezen.');
        }
      });
    }

    const importInput = document.getElementById('editor-import-input');
    if (importInput) {
      importInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            if (!Array.isArray(parsed) || !parsed.length) throw new Error('Invalid');
            Sync.saveQuestions(parsed);
            Editor.clearSelection();
            showToast(`✅ ${parsed.length} vragen geïmporteerd!`);
            render();
          } catch (_) {
            showToast('Ongeldig JSON-bestand.');
          }
        };
        reader.readAsText(file);
      });
    }

    updateClockDOM();
  }

  // =========================================================================
  // EVENT HANDLERS (APP + QUESTION EDITOR)
  // =========================================================================

  function handleAction(btn) {
    const action = btn.dataset.action;
    if (!action) return;

    switch (action) {
      case 'enter-role': {
        const codeInput = document.getElementById('portal-room-input');
        const nextCode = codeInput ? codeInput.value : ui.roomCode;
        navigateRole(btn.dataset.role, nextCode);
        break;
      }

      case 'unlock-host': {
        const pin = (document.getElementById('host-pin-input')?.value || '').trim();
        const expected = Sync.loadCloudConfig().hostPin;
        if (pin === expected) {
          ui.hostAuthed = true;
          ui.pinError = '';
          sessionStorage.setItem('kerstquiz_host_auth', 'ok');
          Atmo.playChime('join');
          render();
        } else {
          ui.pinError = 'Onjuiste PIN-code. Probeer opnieuw (standaard: 2026).';
          render();
        }
        break;
      }

      case 'lock-host':
        ui.hostAuthed = false;
        sessionStorage.removeItem('kerstquiz_host_auth');
        navigateRole('home');
        break;

      case 'host-tab':
        if (ui.hostTab === 'editor') Editor.syncDraftFromDOM();
        ui.hostTab = btn.dataset.tab;
        render();
        break;

      case 'open-tv-tab':
        window.open(Sync.getRoleUrl('tv'), '_blank');
        break;

      case 'open-player-tab':
        window.open(Sync.getRoleUrl('player'), '_blank');
        break;

      case 'copy-join-link':
        navigator.clipboard?.writeText(Sync.getJoinUrl()).catch(() => {});
        showToast('🔗 Deelnemer-link gekopieerd!');
        break;

      // Host Live Pacing
      case 'host-phase': {
        const nextPhase = btn.dataset.phase;
        Sync.updateRoomState((draft) => {
          draft.phase = nextPhase;
          if (nextPhase === 'question') {
            draft.timerStartedAt = Date.now();
            if (!draft.quizStartedAt) draft.quizStartedAt = Date.now();
          }
        });
        break;
      }

      case 'host-start-quiz':
        Sync.updateRoomState((draft) => {
          draft.questionIndex = 0;
          draft.phase = 'question';
          draft.timerStartedAt = Date.now();
          draft.quizStartedAt = Date.now();
        });
        break;

      case 'host-next-q':
        Sync.updateRoomState((draft) => {
          if ((draft.questionIndex || 0) < draft.questions.length - 1) {
            draft.questionIndex = (draft.questionIndex || 0) + 1;
            draft.phase = 'question';
            draft.timerStartedAt = Date.now();
          } else {
            draft.phase = 'podium';
          }
        });
        break;

      case 'host-pick-q':
        Sync.updateRoomState((draft) => {
          draft.questionIndex = Number(btn.dataset.qidx);
          draft.phase = 'question';
          draft.timerStartedAt = Date.now();
          if (!draft.quizStartedAt) draft.quizStartedAt = Date.now();
        });
        break;

      case 'seed-demo':
        Sync.seedDemoPlayers();
        showToast('✨ 6 demo-spelers & antwoorden toegevoegd om direct te testen!');
        break;

      case 'clear-players':
        if (!window.confirm('Alle deelnemers, antwoorden en punten wissen en schoon opnieuw beginnen?\n\n(Alle 16 vragen en foto\'s blijven gewoon staan!)')) {
          return;
        }
        Sync.clearAllPlayersAndAnswers();
        showToast('🧹 Spel gereset — alle spelers en punten zijn gewist!');
        break;

      case 'kick-player':
        Sync.removePlayer(btn.dataset.pid);
        break;

      case 'toggle-jury': {
        const qid = btn.dataset.qid;
        const pid = btn.dataset.pid;
        const q = getQuestions().find((x) => x.id === qid);
        const cur = evaluateQuestion(q).find((r) => r.player.id === pid);
        Sync.updateRoomState((draft) => {
          if (!draft.juryOverrides[qid]) draft.juryOverrides[qid] = {};
          if (q.partialParts) {
            // Cycle: 2 (Beide = 3pt) -> 1 (1 goed = 2pt) -> 0 (Fout = 0pt) -> 2
            const curCount = cur?.partialMatches ?? 0;
            draft.juryOverrides[qid][pid] = curCount === 2 ? 1 : curCount === 1 ? 0 : 2;
          } else {
            draft.juryOverrides[qid][pid] = !(cur?.isCorrect);
          }
        });
        break;
      }

      case 'set-setting':
        Sync.updateRoomState((draft) => {
          draft.settings[btn.dataset.key] = btn.dataset.val;
        });
        break;

      case 'set-bool-setting':
        Sync.updateRoomState((draft) => {
          draft.settings[btn.dataset.key] = btn.dataset.val === 'true';
        });
        break;

      case 'toggle-setting':
        Sync.updateRoomState((draft) => {
          draft.settings[btn.dataset.key] = !(draft.settings[btn.dataset.key] !== false);
        });
        break;

      case 'save-cloud-config': {
        const fbUrl = document.getElementById('cfg-firebase-url')?.value || '';
        const newCode = (document.getElementById('cfg-room-code')?.value || ui.roomCode).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'NY2027';
        const newPin = document.getElementById('cfg-host-pin')?.value || '2026';
        Sync.saveCloudConfig({ firebaseDbUrl: fbUrl, hostPin: newPin });
        ui.roomCode = newCode;
        navigateRole('host', newCode);
        showToast(fbUrl.trim() ? '🟢 Online Cloud opgeslagen & verbonden!' : '✅ Instellingen opgeslagen (Lokaal Multi-Tab).');
        break;
      }

      // Player Interactions
      case 'pick-avatar': {
        const nameInput = document.getElementById('join-name-input');
        if (nameInput) ui.playerName = nameInput.value;
        ui.playerAvatar = btn.dataset.avatar;
        render();
        break;
      }

      case 'player-join': {
        const nameInput = document.getElementById('join-name-input');
        const name = (nameInput?.value || '').trim();
        if (!name) {
          showToast('✏️ Vul eerst even je naam in!');
          return;
        }
        ui.playerName = name;
        ui.playerEditingProfile = false;
        saveLocalPlayerIdentity();
        Sync.joinPlayer({ id: ui.playerId, name: ui.playerName, avatar: ui.playerAvatar });
        Atmo.playChime('join');
        showToast(`🥂 Welkom ${name}! Je staat op het TV-scherm!`);
        break;
      }

      case 'player-edit-profile':
        ui.playerEditingProfile = true;
        render();
        break;

      case 'submit-mc': {
        const q = currentQuestion();
        const limit = Number(q.timeLimit) || 25;
        Sync.submitPlayerAnswer(q.id, ui.playerId, {
          value: Number(btn.dataset.idx),
          speedRatio: Math.max(0.3, ui.timeLeft / limit)
        });
        Atmo.playChime('join');
        showToast('✅ Antwoord verstuurd!');
        break;
      }

      case 'submit-open': {
        const q = currentQuestion();
        const val = (document.getElementById('open-answer-input')?.value || '').trim();
        if (!val) {
          showToast('✍️ Typ eerst een antwoord in!');
          return;
        }
        const limit = Number(q.timeLimit) || 25;
        Sync.submitPlayerAnswer(q.id, ui.playerId, {
          value: val,
          speedRatio: Math.max(0.3, ui.timeLeft / limit)
        });
        Atmo.playChime('join');
        showToast('✅ Antwoord verstuurd!');
        break;
      }

      case 'submit-approx': {
        const q = currentQuestion();
        const val = Number(document.getElementById('approx-number-input')?.value);
        if (isNaN(val)) return;
        const limit = Number(q.timeLimit) || 25;
        Sync.submitPlayerAnswer(q.id, ui.playerId, {
          value: val,
          speedRatio: Math.max(0.3, ui.timeLeft / limit)
        });
        Atmo.playChime('join');
        showToast('✅ Schatting verstuurd!');
        break;
      }

      case 'toggle-fullscreen':
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
        break;

      case 'toggle-video':
        ui.videoPlaying = !ui.videoPlaying;
        Atmo.setVideoDim(ui.videoPlaying);
        clearInterval(videoInterval);
        if (ui.videoPlaying) {
          videoInterval = setInterval(() => {
            ui.videoProgress = ui.videoProgress >= 100 ? 0 : ui.videoProgress + 3;
            render();
          }, 450);
        }
        render();
        break;
    }
  }

  function handleEditorAction(el) {
    const act = el.dataset.editor;
    if (!act) return;
    const qs = getQuestions();

    switch (act) {
      case 'select': {
        const found = qs.find((x) => x.id === el.dataset.qid);
        if (found) {
          Editor.selectQuestion(found);
          render();
        }
        break;
      }
      case 'new':
        Editor.startNewQuestion();
        render();
        break;
      case 'set-type':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('type', el.dataset.val);
        render();
        break;
      case 'set-diff':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('difficulty', Number(el.dataset.val));
        render();
        break;
      case 'set-media':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('mediaType', el.dataset.val || null);
        render();
        break;
      case 'set-correct-mc':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('correctIndex', Number(el.dataset.idx));
        render();
        break;
      case 'clear-opt-img': {
        Editor.syncDraftFromDOM();
        const d = Editor.getDraft();
        if (d && Array.isArray(d.optionImages)) {
          d.optionImages[Number(el.dataset.idx)] = '';
        }
        render();
        break;
      }
      case 'clear-reveal-img': {
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('revealImage', '');
        render();
        break;
      }
      case 'save': {
        const res = Editor.saveCurrentDraft(qs);
        if (!res.ok) {
          showToast('⚠️ ' + res.error);
        } else {
          Atmo.playChime('join');
          showToast('💾 Vraag opgeslagen en direct actief in de quiz!');
        }
        break;
      }
      case 'delete': {
        if (qs.length <= 1) {
          showToast('⚠️ Laat minstens 1 vraag in de quiz staan.');
          return;
        }
        if (!window.confirm('Weet je zeker dat je deze vraag wilt verwijderen?')) {
          return;
        }
        const next = qs.filter((x) => x.id !== el.dataset.qid);
        Editor.clearSelection();
        Sync.saveQuestions(next);
        showToast('🗑️ Vraag verwijderd.');
        break;
      }
      case 'move-up':
      case 'move-down': {
        const i = Number(el.dataset.idx);
        const target = act === 'move-up' ? i - 1 : i + 1;
        if (target < 0 || target >= qs.length) return;
        const copy = [...qs];
        const [moved] = copy.splice(i, 1);
        copy.splice(target, 0, moved);
        Sync.saveQuestions(copy);
        break;
      }
      case 'export': {
        const blob = new Blob([JSON.stringify(qs, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `kerstquiz-2026-vragen.json`;
        a.click();
        showToast('⬇️ Vragenlijst gedownload als JSON-backup!');
        break;
      }
      case 'reset':
        if (!window.confirm('Weet je zeker dat je wilt resetten naar de standaard 16 vragen?\n\nEigen aanpassingen en zelf geüploade foto\'s worden dan overschreven!')) {
          return;
        }
        Sync.resetDefaultQuestions();
        Editor.clearSelection();
        showToast('↺ Standaard 2026 voorbeeldvragen hersteld!');
        break;
    }
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('garland-layer').innerHTML = Art.pineGarlandSVG();
    document.getElementById('village-layer').innerHTML = Art.winterVillageSVG();

    Atmo.init();
    loadLocalPlayerIdentity();

    Sync.subscribe((nextRoom) => {
      room = nextRoom;
      // Avoid blowing away typed editor fields on background ticks
      if (ui.role === 'host' && ui.hostAuthed && ui.hostTab === 'editor') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
          return;
        }
      }
      render();
    });

    Sync.connect(ui.roomCode);

    document.addEventListener('click', (e) => {
      const editorTarget = e.target.closest('[data-editor]');
      if (editorTarget) {
        e.stopPropagation();
        handleEditorAction(editorTarget);
        return;
      }
      const actionTarget = e.target.closest('[data-action]');
      if (actionTarget) handleAction(actionTarget);
    });

    // Support Enter key on PIN gate, Player Join, Open Answer, and Approx Answer
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const id = document.activeElement?.id;
      if (id === 'host-pin-input') {
        document.querySelector('[data-action="unlock-host"]')?.click();
      } else if (id === 'join-name-input') {
        document.querySelector('[data-action="player-join"]')?.click();
      } else if (id === 'open-answer-input') {
        document.querySelector('[data-action="submit-open"]')?.click();
      } else if (id === 'approx-number-input') {
        document.querySelector('[data-action="submit-approx"]')?.click();
      }
    });

    clockInterval = setInterval(updateClockDOM, 500);
  });
})();
