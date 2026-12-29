/* ==========================================================================
   KERSTQUIZ 2026 — Online 3-Role Webapp Controller (v2 Reliability Upgrade)
   Strict separation: Home Portal | Pure TV Cast | Pure Player | PIN Host
   ========================================================================== */

(function () {
  const { avatars } = window.KerstData;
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
    .replace(/[^A-Z0-9_-]/g, '') || 'NY2027';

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
    joinStatus: 'idle',       // 'idle' | 'sending' | 'error'
    joinError: '',

    // Non-destructive player rendering & delivery tracking
    lastPlayerViewKey: null,
    lastRenderedRole: null,
    lastRenderedHtml: null,
    lastTvStageKey: null,
    submittingKey: null,
    closedRejection: null,    // { gameId, qId, reason }
    recoveredConfirmedKey: null, // `${gameId}:${qId}` if recovered via lost-ACK check
    reconcilingPending: false,

    // Host pre-reveal missing-player confirmation card
    hostCloseWarning: null,   // { qId, targetAction, targetPhase, missingNames }
    autoClosedKey: null,

    // Local display helpers
    timeLeft: 25,
    videoProgress: 20,
    videoPlaying: false,
    lastPhase: null,
    lastGameId: null
  };

  let room = null;
  let clockInterval = null;
  let videoInterval = null;
  let toastTimeout = null;

  // =========================================================================
  // LOCAL STORAGE HELPERS (IDENTITY, DRAFTS, PENDING SUBMISSIONS)
  // =========================================================================

  function safeParse(str) {
    try { return str ? JSON.parse(str) : null; } catch (_) { return null; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function safeRemove(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  }

  function loadLocalPlayerIdentity() {
    const key = `kerstquiz2026_me_${ui.roomCode}`;
    const saved = safeParse(localStorage.getItem(key));
    if (saved && saved.id) {
      ui.playerId = saved.id;
      ui.playerName = saved.name || '';
      const validAv = avatars.some((a) => a.id === saved.avatar);
      ui.playerAvatar = validAv ? saved.avatar : avatars[0].id;
      return;
    }
    ui.playerId = 'pl_' + Math.random().toString(36).slice(2, 10);
    ui.playerName = '';
    ui.playerAvatar = avatars[Math.floor(Math.random() * avatars.length)].id;
    saveLocalPlayerIdentity();
  }

  function saveLocalPlayerIdentity() {
    safeSet(`kerstquiz2026_me_${ui.roomCode}`, {
      id: ui.playerId,
      name: ui.playerName,
      avatar: ui.playerAvatar
    });
  }

  function draftKey(gameId, qId) {
    return `kerstquiz2026_draft_${ui.roomCode}_${gameId}_${ui.playerId}_${qId}`;
  }

  function pendingKey(gameId, qId) {
    return `kerstquiz2026_pending_${ui.roomCode}_${gameId}_${ui.playerId}_${qId}`;
  }

  function loadDraft(gameId, qId) {
    if (!gameId || !qId || !ui.playerId) return null;
    return safeParse(localStorage.getItem(draftKey(gameId, qId)));
  }

  function saveDraft(gameId, qId, data) {
    if (!gameId || !qId || !ui.playerId) return;
    safeSet(draftKey(gameId, qId), { ...data, savedAt: Date.now() });
  }

  function clearDraft(gameId, qId) {
    if (!gameId || !qId || !ui.playerId) return;
    safeRemove(draftKey(gameId, qId));
  }

  function loadPending(gameId, qId) {
    if (!gameId || !qId || !ui.playerId) return null;
    return safeParse(localStorage.getItem(pendingKey(gameId, qId)));
  }

  function savePending(gameId, qId, data) {
    if (!gameId || !qId || !ui.playerId) return;
    safeSet(pendingKey(gameId, qId), data);
  }

  function clearPending(gameId, qId) {
    if (!gameId || !qId || !ui.playerId) return;
    safeRemove(pendingKey(gameId, qId));
  }

  function cleanupStalePlayerStorage(activeGameId) {
    if (!activeGameId || !ui.playerId) return;
    const draftPrefix = `kerstquiz2026_draft_${ui.roomCode}_`;
    const pendPrefix = `kerstquiz2026_pending_${ui.roomCode}_`;
    const keepDraftPrefix = `kerstquiz2026_draft_${ui.roomCode}_${activeGameId}_`;
    const keepPendPrefix = `kerstquiz2026_pending_${ui.roomCode}_${activeGameId}_`;
    try {
      const toDelete = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (k.startsWith(draftPrefix) && !k.startsWith(keepDraftPrefix)) toDelete.push(k);
        if (k.startsWith(pendPrefix) && !k.startsWith(keepPendPrefix)) toDelete.push(k);
      }
      toDelete.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
  }

  function navigateRole(nextRole, nextRoomCode) {
    const code = (nextRoomCode || ui.roomCode || 'NY2027').toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'NY2027';
    ui.role = nextRole;
    ui.roomCode = code;
    ui.lastPlayerViewKey = null;
    ui.hostCloseWarning = null;
    ui.joinStatus = 'idle';
    ui.joinError = '';
    loadLocalPlayerIdentity();

    const url = new URL(window.location.href);
    if (nextRole === 'home') {
      url.searchParams.delete('role');
    } else {
      url.searchParams.set('role', nextRole);
    }
    url.searchParams.set('room', code);
    window.history.replaceState({}, '', url.toString());

    Sync.connect(code, nextRole);
    if (nextRole === 'host' && ui.hostAuthed) {
      Sync.ensureHostRoomSeeded();
    }
    render(true);
  }

  // =========================================================================
  // QUESTION, TIMER, CLOSING & SUBMISSION COUNT HELPERS (SINGLE SOURCE OF TRUTH)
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

  function getQuestionRemainingMs() {
    if (!room || room.phase !== 'question') return 0;
    if (!room.settings?.timerEnabled || !room.questionClosesAt) return Infinity;
    return Math.max(0, Number(room.questionClosesAt) - Sync.getServerNow());
  }

  function isTimerExpired() {
    if (!room || room.phase !== 'question') return false;
    if (!room.settings?.timerEnabled || !room.questionClosesAt) return false;
    return Sync.getServerNow() > Number(room.questionClosesAt);
  }

  function isQuestionClosed() {
    if (!room || room.phase !== 'question') return true;
    if (room.questionOpen === false) return true;
    return isTimerExpired();
  }

  function getConfirmedSubmissionStats(q) {
    const players = getPlayersArray();
    const qAnswers = (room?.answers && q && room.answers[q.id]) || {};
    const confirmedPlayers = [];
    const missingPlayers = [];
    players.forEach((p) => {
      const ans = qAnswers[p.id];
      const validForGame = ans && (!ans.gameId || !room?.gameId || ans.gameId === room.gameId);
      if (validForGame) confirmedPlayers.push(p);
      else missingPlayers.push(p);
    });
    return {
      total: players.length,
      confirmedCount: confirmedPlayers.length,
      confirmedPlayers,
      missingPlayers
    };
  }

  function hasAnyAnswersInCurrentGame() {
    if (!room || !room.answers) return false;
    return Object.values(room.answers).some((byPlayer) => byPlayer && Object.keys(byPlayer).length > 0);
  }

  function isScoreHiddenByAfterwardsMode() {
    if (!room) return false;
    return room.settings?.reviewMode === 'afterwards' &&
      room.phase !== 'podium' &&
      room.phase !== 'review';
  }

  function isQuestionScoreReleased(q) {
    if (!room || !q) return false;
    if (room.settings?.reviewMode === 'afterwards') {
      return room.phase === 'podium' || room.phase === 'review' || Boolean(room.revealedQuestions?.[q.id]);
    }
    if (room.phase === 'podium' || room.phase === 'review') return true;
    if (room.revealedQuestions && room.revealedQuestions[q.id]) return true;
    // Current reveal phase always counts the currently revealed question
    const curQ = currentQuestion();
    if (room.phase === 'reveal' && curQ && curQ.id === q.id) return true;
    return false;
  }

  // =========================================================================
  // SCORING & QUESTION EVALUATION ENGINE (JURY ALWAYS HAS PRECEDENCE)
  // =========================================================================

  function evaluateQuestion(q) {
    const players = getPlayersArray();
    const qAnswers = (room?.answers && room.answers[q.id]) || {};
    const qOverrides = (room?.juryOverrides && room.juryOverrides[q.id]) || {};
    const scoringMode = room?.settings?.scoringMode || 'difficulty';

    const results = players.map((p) => {
      const ans = qAnswers[p.id];
      const hasAnswered = Boolean(ans && (!ans.gameId || !room?.gameId || ans.gameId === room.gameId));
      let isCorrect = false;
      let fuzzyApproved = false;
      let borderline = false;
      let juryStatus = null; // null | 'approved' | 'rejected' | 'partial_1' | 'partial_2'
      let partialMatches = null;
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
            fuzzyApproved = partEval.fuzzyApproved && isCorrect;
            borderline = partEval.borderline;
            // Manual jury override ALWAYS takes full precedence in points, label & color!
            if (typeof qOverrides[p.id] === 'number') {
              partialMatches = qOverrides[p.id];
              isCorrect = partialMatches > 0;
              fuzzyApproved = false;
              borderline = false;
              juryStatus = partialMatches >= 2 ? 'partial_2' : partialMatches === 1 ? 'partial_1' : 'rejected';
            } else if (typeof qOverrides[p.id] === 'boolean') {
              partialMatches = qOverrides[p.id] ? 2 : 0;
              isCorrect = qOverrides[p.id];
              fuzzyApproved = false;
              borderline = false;
              juryStatus = isCorrect ? 'partial_2' : 'rejected';
            }
          } else {
            const auto = window.KerstData.checkOpenAnswer(ans.value, q.acceptedAnswers || [q.correctDisplay]);
            isCorrect = auto.correct;
            fuzzyApproved = auto.fuzzyApproved && auto.correct;
            borderline = auto.borderline;
            // Manual jury override ALWAYS takes full precedence — never leave conflicting fuzzyApproved!
            if (typeof qOverrides[p.id] === 'boolean') {
              isCorrect = qOverrides[p.id];
              fuzzyApproved = false;
              borderline = false;
              juryStatus = isCorrect ? 'approved' : 'rejected';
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
        borderline,
        juryStatus,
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

  function computeLeaderboard({ onlyRevealed = false } = {}) {
    const players = getPlayersArray();
    const qs = getQuestions();
    const totals = {};
    players.forEach((p) => { totals[p.id] = 0; });

    qs.forEach((q) => {
      if (!room?.answers || !room.answers[q.id]) return;
      if (onlyRevealed && !isQuestionScoreReleased(q)) return;
      const res = evaluateQuestion(q);
      res.forEach((r) => {
        totals[r.player.id] = (totals[r.player.id] || 0) + r.points;
      });
    });

    const sorted = players
      .map((p) => ({ ...p, total: totals[p.id] || 0 }))
      .sort((a, b) => b.total - a.total);

    // Competition ranking with shared ranks (e.g. 1, 1, 3, 4)
    let curRank = 1;
    sorted.forEach((p, idx) => {
      if (idx > 0 && p.total < sorted[idx - 1].total) {
        curRank = idx + 1;
      }
      p.rank = curRank;
    });
    const countsByRank = {};
    sorted.forEach((p) => { countsByRank[p.rank] = (countsByRank[p.rank] || 0) + 1; });
    sorted.forEach((p) => { p.isTied = countsByRank[p.rank] > 1; });
    return sorted;
  }

  function renderResultBadgeHTML(r) {
    if (r.juryStatus === 'rejected') {
      return `<span class="jury-tag-rejected">✗ Afgekeurd door jury</span>`;
    }
    if (r.juryStatus === 'approved') {
      return `<span class="fuzzy-tag">✨ Goedgekeurd door jury</span>`;
    }
    if (r.juryStatus === 'partial_2') {
      return `<span class="fuzzy-tag">🌟 Beide goed (jury)</span>`;
    }
    if (r.juryStatus === 'partial_1') {
      return `<span class="fuzzy-tag">⭐ 1 van 2 goed (jury)</span>`;
    }
    if (r.partialMatches === 2) {
      return `<span class="fuzzy-tag">🌟 Titel &amp; artiest goed!</span>`;
    }
    if (r.partialMatches === 1) {
      return `<span class="fuzzy-tag">✨ 1 van 2 goed!</span>`;
    }
    if (r.isCorrect && r.fuzzyApproved) {
      return `<span class="fuzzy-tag">✨ Goedgekeurd ondanks typfout!</span>`;
    }
    if (r.approxRank === 1) {
      return `<span class="fuzzy-tag">🎯 Het dichtst bij!</span>`;
    }
    if (r.approxRank === 2) {
      return `<span class="fuzzy-tag">🥈 Op 1 na dichtst bij!</span>`;
    }
    return '';
  }

  // =========================================================================
  // UI HELPERS (AVATAR, MEDIA, CONNECTION PILL, CLOCK, TOAST)
  // =========================================================================

  function connectionBadgeInfo() {
    const cs = Sync.getConnectionState();
    if (cs.mode === 'firebase') {
      if (cs.connected) return { cls: 'online', text: '🟢 Cloud verbonden' };
      if (cs.status === 'connecting' || cs.status === 'reconnecting') return { cls: 'local', text: '🔄 Verbinden...' };
      return { cls: 'local', text: '🔴 Geen verbinding' };
    }
    if (cs.mode === 'local-server') {
      if (cs.connected) return { cls: 'online', text: '🟢 Lokale testserver' };
      return { cls: 'local', text: '🔴 Server offline' };
    }
    return { cls: 'local', text: '🔴 Offline' };
  }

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
    toastTimeout = setTimeout(() => el.classList.remove('show'), 3200);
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
    return Math.min(1800, Math.max(0, Math.floor((Sync.getServerNow() - room.quizStartedAt) / 1000)));
  }

  function updateClockDOM() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const hmEl = document.getElementById('live-clock-hm');
    const secEl = document.getElementById('live-clock-sec');
    const topEl = document.getElementById('topbar-clock');
    const elapsedEl = document.getElementById('topbar-elapsed');
    const nowPillEl = document.getElementById('countdown-now-time');
    const hmText = `${hh}:${mm}`;
    const secText = `:${ss}`;
    const hmsText = `${hh}:${mm}:${ss}`;
    if (hmEl && hmEl.textContent !== hmText) hmEl.textContent = hmText;
    if (secEl && secEl.textContent !== secText) secEl.textContent = secText;
    if (topEl && topEl.textContent !== hmText) topEl.textContent = hmText;
    if (elapsedEl) {
      const nextElapsed = `⏱️ ${formatDuration(getElapsedQuizSec())} / 30:00`;
      if (elapsedEl.textContent !== nextElapsed) elapsedEl.textContent = nextElapsed;
    }
    if (nowPillEl && nowPillEl.textContent !== hmsText) nowPillEl.textContent = hmsText;

    // Live Countdown to New Year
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

    // Shared server-time countdown & automatic timer close
    if (room && room.phase === 'question' && room.settings?.timerEnabled && room.questionClosesAt) {
      const q = currentQuestion();
      const limit = Number(q.timeLimit) || 25;
      const remMs = getQuestionRemainingMs();
      const prevTimeLeft = ui.timeLeft;
      ui.timeLeft = Math.ceil(remMs / 1000);

      const numEl = document.getElementById('tv-timer-num');
      const circleEl = document.getElementById('tv-timer-circle');
      const ringEl = document.getElementById('tv-timer-ring');
      if (numEl) numEl.textContent = ui.timeLeft;
      if (circleEl) {
        const circ = 2 * Math.PI * 22;
        circleEl.style.strokeDashoffset = circ * (1 - Math.min(1, ui.timeLeft / limit));
      }
      if (ringEl) ringEl.classList.toggle('urgent', ui.timeLeft <= 5);

      const playerTimerEl = document.getElementById('player-timer-pill');
      if (playerTimerEl) {
        playerTimerEl.textContent = ui.timeLeft > 0 ? `⏱️ ${ui.timeLeft}s` : '🔒 Tijd is om';
        playerTimerEl.classList.toggle('closed-pill', ui.timeLeft <= 0);
      }

      // When shared server deadline passes: close question cleanly across TV, Player & Host!
      if (remMs <= 0) {
        const closeKey = `${room.gameId}:${q.id}:${room.questionClosesAt}`;
        if (ui.role === 'host' && ui.hostAuthed && room.questionOpen && ui.autoClosedKey !== closeKey) {
          ui.autoClosedKey = closeKey;
          Sync.setHostMeta({
            questionOpen: false,
            questionClosedAt: Number(room.questionClosesAt)
          });
        }
        if (prevTimeLeft > 0 && (ui.role === 'player' || ui.role === 'tv')) {
          render();
        }
      }
    }
  }

  // =========================================================================
  // ROLE 0: HOME PORTAL
  // =========================================================================

  function renderHomePortal() {
    const badge = connectionBadgeInfo();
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
          <input class="portal-room-input" id="portal-room-input" type="text" maxlength="14" value="${escapeAttr(ui.roomCode)}" />
          <span class="cloud-status-pill ${badge.cls}">
            ${badge.text}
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
              <div class="players-ornament-grid ${players.length > 6 ? 'is-many-players' : ''}">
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
      const stats = getConfirmedSubmissionStats(q);
      const qAnswers = (room?.answers && room.answers[q.id]) || {};
      const qClosed = isQuestionClosed();
      const limit = Number(q.timeLimit) || 25;
      const remSec = room?.settings?.timerEnabled && room?.questionClosesAt
        ? Math.ceil(getQuestionRemainingMs() / 1000)
        : limit;
      ui.timeLeft = remSec;
      const circ = 2 * Math.PI * 22;
      const offset = circ * (1 - Math.min(1, remSec / limit));
      const icons = ['🥂', '⭐', '🎆', '🎉'];
      const letters = ['A', 'B', 'C', 'D'];

      const hasMcPhotoOpts = q.type === 'mc' && Array.isArray(q.optionImages) && q.optionImages.some(Boolean);
      const qCardExtraClass = q.type === 'mc'
        ? (hasMcPhotoOpts ? 'has-mc-photos' : 'has-mc')
        : 'has-open-approx';

      body = `
        <div class="question-layout">
          <div class="glass-card question-main-card ${qCardExtraClass}">
            <div class="question-top-row">
              <div class="question-badges">
                <span class="meta-pill gold">Vraag ${(room.questionIndex || 0) + 1} / ${qs.length}</span>
                <span class="meta-pill pine">${escapeHtml(q.category)}</span>
                <span class="meta-pill crimson">${diff.label}</span>
                ${q.type === 'open' ? `<span class="meta-pill">✨ Spellingsfouten toegestaan</span>` : ''}
                ${qClosed ? `<span class="meta-pill closed-pill" id="tv-closed-badge">🔒 Vraag gesloten${isTimerExpired() ? ' · Tijd is om' : ''}</span>` : ''}
              </div>
              ${room?.settings?.timerEnabled ? `
                <div class="timer-ring-wrap">
                  <div class="timer-ring ${remSec <= 5 ? 'urgent' : ''}" id="tv-timer-ring">
                    <svg viewBox="0 0 52 52">
                      <circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4"/>
                      <circle id="tv-timer-circle" cx="26" cy="26" r="22" fill="none" stroke="#f4c46a"
                              stroke-width="4" stroke-linecap="round"
                              stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
                    </svg>
                    <span class="timer-ring-num tabular" id="tv-timer-num">${remSec}</span>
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
                      const txt = q.options && q.options[idx];
                      return `
                        <div class="mc-photo-card opt-${idx}">
                          <div class="mc-photo-img-wrap">
                            ${imgSrc
                              ? `<img src="${escapeAttr(imgSrc)}" alt="Optie ${letters[idx]}" />`
                              : `<div class="mc-photo-empty">📷</div>`}
                            <div class="mc-photo-badge opt-${idx}">${letters[idx]}</div>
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
              <div class="open-approx-box">
                <span style="font-size:16px; color:var(--cream-soft); font-weight:600;">
                  ${qClosed
                    ? '🔒 Inzenden is gesloten — wachten tot de quizleider het antwoord onthult...'
                    : (q.type === 'approx' ? '🎯 Schattingen komen live binnen...' : '✍️ Antwoorden komen live binnen...')}
                </span>
                <span class="meta-pill gold tabular">${stats.confirmedCount} / ${stats.total} binnen</span>
              </div>
            `}
          </div>

          <div class="answered-strip">
            <div class="answered-chips">
              ${players.length === 0 ? `<span style="color:var(--silver); font-size:13px;">Wachten op deelnemers...</span>` : players.map((p) => {
                const ans = qAnswers[p.id];
                const done = Boolean(ans && (!ans.gameId || !room?.gameId || ans.gameId === room.gameId));
                return `
                  <div class="answered-chip ${done ? 'done' : ''}">
                    ${avatarHTML(p.avatar, 'xs')}
                    <span>${escapeHtml(p.name)}</span>
                    ${done ? '<span style="color:#8ee0c1; font-weight:700;">✅ Ontvangen</span>' : '<span style="opacity:0.45;">•••</span>'}
                  </div>
                `;
              }).join('')}
            </div>
            <div class="answered-strip-actions">
              <span class="meta-pill gold tabular" id="tv-answered-counter">${stats.confirmedCount}/${stats.total} klaar</span>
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
        <div class="tv-reveal-layout ${approxHTML ? 'has-approx-scale' : ''} ${results.length > 6 ? 'is-many-players' : ''}">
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

          <div class="qscore-grid ${results.length > 6 ? 'is-many-players' : ''}">
            ${results.map((r) => `
              <div class="qscore-card ${r.isCorrect ? 'is-correct' : 'is-wrong'}">
                ${avatarHTML(r.player.avatar, 'md')}
                <div class="qscore-info">
                  <div class="qscore-name">
                    ${escapeHtml(r.player.name)}
                    ${r.isCorrect ? '<span style="color:#8ee0c1;">✓</span>' : '<span style="color:#f29498;">✗</span>'}
                  </div>
                  <div class="qscore-answer-text" title="${escapeAttr(r.displayAnswer)}">${escapeHtml(r.displayAnswer)}</div>
                  ${renderResultBadgeHTML(r)}
                </div>
                <div class="qscore-points tabular ${r.points > 0 ? 'plus' : 'zero'}">+${r.points}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (phase === 'leaderboard') {
      if (isScoreHiddenByAfterwardsMode()) {
        body = `
          <div class="glass-card leaderboard-card" style="text-align:center; padding:42px 24px;">
            <div style="font-size:52px; margin-bottom:10px;">🎁</div>
            <h1 class="lobby-title">Tussenstand blijft nog geheim!</h1>
            <p style="font-size:16px; color:var(--silver); margin-top:10px;">
              De quiz staat op <strong>Alles na afloop</strong> — alle antwoorden en scores worden pas aan het einde onthuld!
            </p>
          </div>
        `;
      } else {
        const board = computeLeaderboard({ onlyRevealed: true });
        const maxScore = Math.max(1, board[0]?.total || 1);
        body = `
          <div class="glass-card leaderboard-card">
            <div class="card-header-row">
              <div>
                <span class="meta-pill gold" style="margin-bottom:6px;">🏆 Tussenstand · Na vraag ${(room.questionIndex || 0) + 1} van ${qs.length}</span>
                <h1 class="lobby-title">Algemeen Klassement</h1>
              </div>
            </div>
            <div class="leaderboard-list ${board.length > 6 ? 'is-many-players' : ''}">
              ${board.map((p) => {
                const rank = p.rank || 1;
                const pct = Math.max(12, Math.round((p.total / maxScore) * 100));
                return `
                  <div class="lb-row ${rank === 1 ? 'rank-1' : ''}">
                    <div class="lb-rank">${rank === 1 ? '👑' : `#${rank}`}</div>
                    ${avatarHTML(p.avatar, 'sm')}
                    <div class="lb-name-wrap">
                      <span class="lb-name">${escapeHtml(p.name)}</span>
                      ${p.isTied ? `<span class="jury-badge-warn">gedeeld #${rank}</span>` : ''}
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
      }
    } else if (phase === 'podium') {
      const board = computeLeaderboard({ onlyRevealed: false });
      const place1 = board.filter((p) => p.rank === 1);
      const place2 = board.filter((p) => p.rank === 2);
      const place3 = board.filter((p) => p.rank === 3);
      const winnerTitle = place1.length === 0
        ? 'Gelukkig Nieuwjaar!'
        : place1.length === 1
          ? `🏆 ${escapeHtml(place1[0].name)} wint de Oudejaarsquiz! 🎉`
          : `🏆 Gedeelde 1e plaats: ${place1.map((p) => escapeHtml(p.name)).join(' & ')}! 🎉`;

      const renderPodiumBucket = (group, placeNum, avatarSize, isFirst) => {
        if (!group.length) return '';
        const tied = group.length > 1;
        return `
          <div class="podium-col place-${placeNum} ${isFirst ? 'is-winner-col' : ''}">
            ${isFirst ? '<div class="podium-spotlight-glow" aria-hidden="true"></div><div class="podium-crown">👑</div>' : ''}
            <div class="podium-avatars-row">
              ${group.map((p) => avatarHTML(p.avatar, tied ? 'sm' : avatarSize)).join('')}
            </div>
            <div class="podium-player-name ${isFirst ? 'is-first' : ''}">
              ${group.map((p) => escapeHtml(p.name)).join(' & ')}
            </div>
            <div class="podium-block">
              <div class="podium-rank-num">${placeNum}</div>
              ${tied ? `<div style="font-size:11px; color:var(--gold-light); font-weight:700;">gedeelde ${placeNum}e</div>` : ''}
              <div class="tabular podium-pts ${isFirst ? 'is-first' : ''}">${group[0].total} pt</div>
            </div>
          </div>
        `;
      };

      body = `
        <div class="podium-stage podium-celebrate">
          <div class="podium-hero-header">
            <span class="meta-pill gold podium-kicker">✨ De Grote Oudejaarsquiz · De Winnaar(s) ✨</span>
            <h1 class="podium-winner-headline">
              ${winnerTitle}
            </h1>
          </div>

          <div class="podium-columns">
            ${renderPodiumBucket(place2, 2, 'md', false)}
            ${renderPodiumBucket(place1, 1, 'lg', true)}
            ${renderPodiumBucket(place3, 3, 'md', false)}
          </div>

          <div class="podium-replay-bar">
            <button class="btn-glass podium-fanfare-btn" data-action="replay-fanfare">
              🎺 Speel fanfare &amp; confetti opnieuw
            </button>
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

    const stageKey = `${phase}:${room?.questionIndex || 0}:${room?.gameId || ''}`;
    const shouldAnimateBody = ui.lastTvStageKey !== stageKey;
    ui.lastTvStageKey = stageKey;

    return `
      <div class="tv-fullscreen-shell tv-phase-${escapeAttr(phase)}">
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
              <span class="meta-pill tabular" id="topbar-elapsed">⏱️ 00:00 / 30:00</span>
              <span class="meta-pill tabular" id="topbar-clock">20:15</span>
              <button class="tv-topbar-btn" data-action="toggle-fullscreen" title="Volledig scherm">⛶</button>
              <button class="tv-topbar-btn" data-action="enter-role" data-role="home" title="Terug naar startscherm">← Start</button>
            </div>
          </header>
        ` : ''}
        <div class="tv-screen-body ${shouldAnimateBody ? 'tv-anim-in' : ''}">${body}</div>
      </div>

      ${phase === 'standby' ? `
        <div class="tv-corner-exit">
          <button class="btn-glass" style="padding:7px 13px; font-size:12px;" data-action="toggle-fullscreen">
            ⛶ Volledig scherm
          </button>
          <button class="btn-glass" style="padding:7px 13px; font-size:12px;" data-action="enter-role" data-role="home">
            ← Startscherm
          </button>
        </div>
      ` : ''}
    `;
  }

  // =========================================================================
  // ROLE 2: PURE PLAYER SCREEN (NON-DESTRUCTIVE, CONFIRMED DELIVERY, NO SPOILERS)
  // =========================================================================

  function getPlayerConfirmedAnswer(q) {
    if (!room || !q) return null;
    const ans = room?.answers?.[q.id]?.[ui.playerId];
    if (!ans) return null;
    if (ans.gameId && room.gameId && ans.gameId !== room.gameId) return null;
    return ans;
  }

  function computePlayerHeaderScoreText() {
    if (isScoreHiddenByAfterwardsMode()) {
      return 'Score volgt na afloop';
    }
    const board = computeLeaderboard({ onlyRevealed: true });
    const me = board.find((p) => p.id === ui.playerId);
    const myRank = me ? me.rank : 1;
    const myTotal = me ? me.total : 0;
    const rankPrefix = me?.isTied ? `Gedeeld #${myRank}` : `Plek #${myRank}`;
    return `${rankPrefix} · ${myTotal} pt`;
  }

  function computePlayerViewKey() {
    if (!room) return 'empty';
    const joinedPlayer = room?.players && room.players[ui.playerId];
    const phase = room?.phase || 'standby';
    const gid = room?.gameId || 'g_default';
    if (!joinedPlayer || ui.playerEditingProfile) {
      return `join:${ui.roomCode}:${joinedPlayer ? 'edit' : 'new'}`;
    }
    if (phase === 'standby' || phase === 'lobby') {
      return `wait:${gid}:${phase}:${joinedPlayer.name}:${joinedPlayer.avatar}`;
    }
    const q = currentQuestion();
    const myAns = getPlayerConfirmedAnswer(q);
    if (phase === 'question') {
      if (myAns) {
        const recov = ui.recoveredConfirmedKey === `${gid}:${q.id}` ? '1' : '0';
        return `confirmed:${gid}:${q.id}:${myAns.submissionId || myAns.submittedAt}:${recov}`;
      }
      const closed = isQuestionClosed();
      const closedRej = ui.closedRejection && ui.closedRejection.gameId === gid && ui.closedRejection.qId === q.id ? 'rej' : '';
      return `q:${gid}:${q.id}:${q.type}:${closed ? 'closed' : 'open'}:${closedRej}:${room.settings?.timerEnabled ? 't1' : 't0'}`;
    }
    if (phase === 'reveal') {
      const myRes = evaluateQuestion(q).find((r) => r.player.id === ui.playerId);
      const resSig = myRes
        ? `${myRes.isCorrect}:${myRes.points}:${myRes.fuzzyApproved}:${myRes.juryStatus}:${myRes.partialMatches}`
        : 'none';
      return `reveal:${gid}:${q.id}:${resSig}`;
    }
    return `other:${gid}:${phase}:${computePlayerHeaderScoreText()}`;
  }

  function buildDeliveryBannerHTML(gid, q) {
    const pending = loadPending(gid, q.id);
    if (!pending) return '';
    if (pending.status === 'sending') {
      return `
        <div class="delivery-banner sending" role="status">
          <strong>⏳ Bezig met versturen...</strong>
          <span>Even geduld tot de quizserver jouw antwoord bevestigt.</span>
        </div>
      `;
    }
    if (pending.status === 'error') {
      return `
        <div class="delivery-banner error" role="alert">
          <strong>⚠️ Geen verbinding – probeer opnieuw</strong>
          <span>Nog niet verstuurd: <strong>${escapeHtml(pending.displayText || String(pending.value))}</strong>. Je invoer blijft bewaard.</span>
          <button type="button" class="btn-gold" style="padding:9px 14px; font-size:13px;" data-action="retry-submit">
            🔄 Opnieuw versturen
          </button>
        </div>
      `;
    }
    if (pending.status === 'closed') {
      return `
        <div class="delivery-banner closed" role="status">
          <strong>🔒 Vraag gesloten</strong>
          <span>De vraag was al gesloten voordat je antwoord aankwam.</span>
        </div>
      `;
    }
    return '';
  }

  function patchPlayerLiveParts() {
    if (!room) return;
    const scoreEl = document.getElementById('player-header-score');
    if (scoreEl) scoreEl.textContent = computePlayerHeaderScoreText();

    const connEl = document.getElementById('player-conn-pill');
    if (connEl) {
      const b = connectionBadgeInfo();
      connEl.className = `cloud-status-pill ${b.cls}`;
      connEl.textContent = b.text;
    }

    const joinBannerEl = document.getElementById('player-join-status-slot');
    if (joinBannerEl) {
      if (ui.joinStatus === 'sending') {
        joinBannerEl.innerHTML = `<div class="delivery-banner sending"><strong>⏳ Bezig met aanmelden...</strong></div>`;
      } else if (ui.joinStatus === 'error') {
        joinBannerEl.innerHTML = `<div class="delivery-banner error"><strong>⚠️ ${escapeHtml(ui.joinError || 'Geen verbinding – probeer opnieuw')}</strong></div>`;
      } else {
        joinBannerEl.innerHTML = '';
      }
      const joinBtn = document.querySelector('[data-action="player-join"]');
      if (joinBtn) joinBtn.disabled = ui.joinStatus === 'sending';
    }

    const deliverySlot = document.getElementById('player-delivery-slot');
    if (deliverySlot && room.phase === 'question') {
      const q = currentQuestion();
      const gid = room.gameId || 'g_default';
      deliverySlot.innerHTML = buildDeliveryBannerHTML(gid, q);
      const pending = loadPending(gid, q.id);
      const isSending = pending?.status === 'sending' || ui.submittingKey === `${gid}:${q.id}`;
      document.querySelectorAll('[data-action="submit-mc"], [data-action="submit-open"], [data-action="submit-approx"]').forEach((b) => {
        if (b.dataset.action === 'submit-approx') {
          const draft = loadDraft(gid, q.id);
          b.disabled = isSending || !isApproxDraftValid(q, draft);
        } else {
          b.disabled = isSending;
        }
      });
    }
  }

  function isApproxDraftValid(q, draft) {
    if (!draft || !draft.touched) return false;
    const raw = String(draft.rawText ?? '').trim();
    if (raw === '') return false;
    const num = Number(raw);
    if (!Number.isFinite(num)) return false;
    const min = Number(q.min) || 0;
    const max = Number(q.max) || 100;
    return num >= min && num <= max;
  }

  function renderPlayerScreen() {
    const joinedPlayer = room?.players && room.players[ui.playerId];
    const phase = room?.phase || 'standby';
    const gid = room?.gameId || 'g_default';
    const connBadge = connectionBadgeInfo();

    if (!joinedPlayer || ui.playerEditingProfile) {
      return `
        <div class="player-standalone-shell">
          <div class="player-card-container">
            <div style="text-align:center;">
              <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap;">
                <span class="meta-pill gold" style="font-size:12px;">📱 Deelnemer · Kamer ${escapeHtml(ui.roomCode)}</span>
                <span class="cloud-status-pill ${connBadge.cls}" id="player-conn-pill">${connBadge.text}</span>
              </div>
              <h1 style="font-family:var(--font-display); font-size:26px; color:var(--gold-light); margin-top:10px;">
                De Grote Oudejaarsquiz
              </h1>
              <p style="font-size:13px; color:var(--silver); margin-top:4px;">
                Vul je naam in en kies jouw gezellige Oud &amp; Nieuw poppetje
              </p>
            </div>

            <div class="field-group">
              <label class="field-label" for="join-name-input">Jouw Naam</label>
              <input class="player-input" id="join-name-input" type="text" maxlength="16"
                     value="${escapeAttr(ui.playerName)}" placeholder="Bijv. Sanne, Bram, Opa Henk..." autocomplete="off" />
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

            <div id="player-join-status-slot">
              ${ui.joinStatus === 'sending' ? `<div class="delivery-banner sending"><strong>⏳ Bezig met aanmelden...</strong></div>` : ''}
              ${ui.joinStatus === 'error' ? `<div class="delivery-banner error"><strong>⚠️ ${escapeHtml(ui.joinError || 'Geen verbinding – probeer opnieuw')}</strong></div>` : ''}
            </div>

            <button class="btn-festive" style="width:100%;" data-action="player-join" ${ui.joinStatus === 'sending' ? 'disabled' : ''}>
              🥂 Doe mee met de quiz!
            </button>
          </div>
        </div>
      `;
    }

    const q = currentQuestion();
    const myAns = getPlayerConfirmedAnswer(q);
    const scoreText = computePlayerHeaderScoreText();

    const header = `
      <div class="player-header-strip">
        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
          ${avatarHTML(joinedPlayer.avatar, 'sm')}
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(joinedPlayer.name)}</div>
            <div style="font-size:12px; color:var(--gold-light);" id="player-header-score">${escapeHtml(scoreText)}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          <span class="cloud-status-pill ${connBadge.cls}" id="player-conn-pill" style="font-size:10.5px; padding:3px 7px;">${connBadge.text}</span>
          <button class="btn-glass" style="padding:6px 10px; font-size:12px;" data-action="player-edit-profile">
            ✏️
          </button>
        </div>
      </div>
    `;

    let inner = '';
    if (phase === 'standby' || phase === 'lobby') {
      inner = `
        <div class="glass-card" style="text-align:center; padding:26px 16px;">
          <div style="font-size:46px; margin-bottom:10px;">🥂</div>
          <h2 style="font-family:var(--font-display); font-size:24px; color:var(--gold-light);">Je doet mee!</h2>
          <p style="font-size:14px; color:var(--silver); margin-top:8px; line-height:1.55;">
            Kijk naar het grote TV-scherm. Zodra de quizleider de volgende vraag start, verschijnen hier automatisch je antwoordknoppen.
          </p>
        </div>
      `;
    } else if (phase === 'question') {
      const icons = ['🥂', '⭐', '🎆', '🎉'];
      const letters = ['A', 'B', 'C', 'D'];
      const qClosed = isQuestionClosed();

      if (myAns) {
        const wasRecovered = ui.recoveredConfirmedKey === `${gid}:${q.id}`;
        const ansLabel = q.type === 'mc'
          ? (q.options?.[myAns.value] ? `${letters[myAns.value]} · ${escapeHtml(q.options[myAns.value])}` : `Foto ${letters[myAns.value]}`)
          : (q.type === 'approx' ? `${escapeHtml(myAns.value)}${q.unit ? ' ' + escapeHtml(q.unit) : ''}` : escapeHtml(myAns.value));
        inner = `
          <div class="glass-card" style="text-align:center; padding:24px 16px; border-color:rgba(110,224,184,0.7); background:rgba(20,54,44,0.78);">
            <div style="font-size:46px; margin-bottom:8px;">✅</div>
            <h2 style="font-family:var(--font-display); font-size:24px; color:#96f2cc;">
              ${wasRecovered ? 'Al ontvangen!' : 'Ontvangen!'}
            </h2>
            <p style="font-size:13.5px; color:var(--cream-soft); margin-top:6px;">
              ${wasRecovered
                ? 'Jouw antwoord was al veilig opgeslagen op de quizserver. Even wachten tot het antwoord op TV verschijnt...'
                : 'Jouw antwoord is bevestigd binnengekomen! Even wachten tot de quizleider het juiste antwoord op TV onthult...'}
            </p>
            <div class="meta-pill gold" style="margin-top:14px;">
              Jouw antwoord: ${ansLabel}
            </div>
          </div>
        `;
      } else if (qClosed) {
        inner = `
          <div class="glass-card" style="text-align:center; padding:24px 16px; border-color:rgba(242,148,152,0.55); background:rgba(54,24,34,0.65);">
            <div style="font-size:46px; margin-bottom:8px;">🔒</div>
            <h2 style="font-family:var(--font-display); font-size:24px; color:#ffd7d9;">Vraag gesloten</h2>
            <p style="font-size:13.5px; color:var(--cream-soft); margin-top:6px; line-height:1.5;">
              ${isTimerExpired()
                ? 'De tijd voor deze vraag is voorbij. Je kunt geen antwoord meer insturen.'
                : 'De quizleider heeft deze vraag gesloten. Kijk naar het TV-scherm voor het vervolg!'}
            </p>
          </div>
        `;
      } else {
        const draft = loadDraft(gid, q.id);
        const pending = loadPending(gid, q.id);
        const isSending = pending?.status === 'sending' || ui.submittingKey === `${gid}:${q.id}`;
        let controls = '';

        if (q.type === 'mc') {
          const optImgs = Array.isArray(q.optionImages) ? q.optionImages : [];
          const hasOptImgs = optImgs.some(Boolean);
          const pendingIdx = pending ? Number(pending.value) : null;
          if (hasOptImgs) {
            controls = `
              <div class="mobile-mc-grid mobile-photo-grid">
                ${[0, 1, 2, 3].map((idx) => {
                  const imgSrc = optImgs[idx];
                  const txt = (q.options && q.options[idx]) || `Foto ${letters[idx]}`;
                  return `
                    <button type="button" class="mobile-mc-photo-btn ${pendingIdx === idx ? 'is-selected' : ''}" data-action="submit-mc" data-idx="${idx}" ${isSending ? 'disabled' : ''}>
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
                  <button type="button" class="mobile-mc-btn opt-${idx} ${pendingIdx === idx ? 'is-selected' : ''}" data-action="submit-mc" data-idx="${idx}" ${isSending ? 'disabled' : ''}>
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
          const savedText = draft?.text ?? (pending ? String(pending.value) : '');
          controls = `
            <div style="display:flex; flex-direction:column; gap:10px;">
              <div style="font-size:12px; color:#96f2cc; background:rgba(45,122,98,0.22); padding:9px 12px; border-radius:12px; border:1px solid rgba(110,224,184,0.3);">
                ✨ Kleine spellingsfoutjes zijn toegestaan!
              </div>
              <input class="player-input" id="open-answer-input" type="text" value="${escapeAttr(savedText)}" placeholder="Typ hier je antwoord..." autocomplete="off" />
              <button type="button" class="btn-festive" id="player-submit-btn" style="width:100%;" data-action="submit-open" ${isSending ? 'disabled' : ''}>
                Verstuur Antwoord ✨
              </button>
            </div>
          `;
        } else if (q.type === 'approx') {
          const min = Number(q.min) || 0;
          const max = Number(q.max) || 100;
          const neutralPos = Math.round((min + max) / 2);
          const hasDraft = Boolean(draft && draft.touched && String(draft.rawText ?? '').trim() !== '');
          const rawText = hasDraft ? String(draft.rawText) : (pending ? String(pending.value) : '');
          const parsedNum = rawText !== '' ? Number(rawText) : NaN;
          const valid = rawText !== '' && Number.isFinite(parsedNum) && parsedNum >= min && parsedNum <= max;
          const sliderVal = valid ? parsedNum : neutralPos;
          const previewText = valid
            ? `${parsedNum} <span style="font-size:14px;">${escapeHtml(q.unit || '')}</span>`
            : `<span style="font-size:20px; color:var(--silver);">Kies je schatting</span>`;
          const errText = rawText !== '' && !valid
            ? `Kies een getal tussen ${min} en ${max}${q.unit ? ' ' + escapeHtml(q.unit) : ''}.`
            : '';

          controls = `
            <div style="display:flex; flex-direction:column; gap:10px;">
              <div style="text-align:center; padding:12px; border-radius:16px; background:rgba(244,196,106,0.12); border:1px solid rgba(244,196,106,0.32);">
                <div style="font-size:11px; color:var(--silver); text-transform:uppercase;">Jouw schatting (${min} – ${max} ${escapeHtml(q.unit || '')})</div>
                <div class="tabular" id="approx-preview-num" style="font-family:var(--font-display); font-size:32px; font-weight:700; color:var(--gold-light); margin-top:4px;">
                  ${previewText}
                </div>
              </div>
              <input class="approx-slider ${valid ? '' : 'untouched'}" id="approx-slider-input" type="range" min="${min}" max="${max}" step="${q.step || 1}" value="${sliderVal}" />
              <input class="player-input tabular" id="approx-number-input" type="number" inputmode="numeric" min="${min}" max="${max}" step="${q.step || 1}" value="${escapeAttr(rawText)}" placeholder="Typ een getal (${min} – ${max})..." />
              <div class="field-error-text" id="approx-error-text">${errText}</div>
              <button type="button" class="btn-festive" id="player-submit-btn" style="width:100%;" data-action="submit-approx" ${isSending || !valid ? 'disabled' : ''}>
                🎯 Schatting Insturen
              </button>
            </div>
          `;
        }

        const remSec = room?.settings?.timerEnabled && room?.questionClosesAt
          ? Math.ceil(getQuestionRemainingMs() / 1000)
          : null;

        inner = `
          <div style="padding:12px 14px; border-radius:16px; background:rgba(255,255,255,0.05); border:1px solid rgba(244,196,106,0.2);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
              <span style="font-size:11px; color:var(--gold); font-weight:700;">
                VRAAG ${(room.questionIndex || 0) + 1} · ${escapeHtml(q.category)}
              </span>
              ${remSec !== null ? `<span class="meta-pill gold tabular" id="player-timer-pill" style="font-size:11px; padding:2px 8px;">⏱️ ${remSec}s</span>` : ''}
            </div>
            <div style="font-size:14px; line-height:1.45; color:var(--cream);">${escapeHtml(q.text)}</div>
          </div>
          <div id="player-delivery-slot">${buildDeliveryBannerHTML(gid, q)}</div>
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
          ${myRes ? `<div style="margin-top:6px;">${renderResultBadgeHTML(myRes)}</div>` : ''}
          <p style="font-size:13px; color:var(--silver); margin-top:10px;">
            Juiste antwoord: <strong style="color:var(--cream);">${escapeHtml(q.correctDisplay)}</strong>
          </p>
        </div>
      `;
    } else {
      if (isScoreHiddenByAfterwardsMode()) {
        inner = `
          <div class="glass-card" style="text-align:center; padding:26px 16px;">
            <div style="font-size:48px; margin-bottom:8px;">🎁</div>
            <h2 style="font-family:var(--font-display); font-size:24px; color:var(--gold-light);">
              Spannend — uitslag volgt!
            </h2>
            <p style="font-size:14px; color:var(--silver); margin-top:8px;">
              Alle punten worden pas na afloop bekendgemaakt. Kijk op de TV!
            </p>
          </div>
        `;
      } else {
        const board = computeLeaderboard({ onlyRevealed: phase !== 'podium' && phase !== 'review' });
        const me = board.find((p) => p.id === ui.playerId);
        const myRank = me ? me.rank : 1;
        const myTotal = me ? me.total : 0;
        const tiedTxt = me?.isTied ? 'gedeeld ' : '';
        inner = `
          <div class="glass-card" style="text-align:center; padding:26px 16px;">
            <div style="font-size:48px; margin-bottom:8px;">${myRank === 1 ? '👑' : '⭐'}</div>
            <h2 style="font-family:var(--font-display); font-size:24px; color:var(--gold-light);">
              ${phase === 'podium' ? `Je bent ${tiedTxt}#${myRank} geworden!` : `Jouw positie: ${tiedTxt}#${myRank}`}
            </h2>
            <p style="font-size:14px; color:var(--silver); margin-top:8px;">
              Totaalscore: <strong style="color:var(--cream);">${myTotal} punten</strong>. Kijk op de TV!
            </p>
          </div>
        `;
      }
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
    const stats = getConfirmedSubmissionStats(q);
    const phase = room?.phase || 'standby';
    const settings = room?.settings || {};
    const pacePct = Math.min(100, Math.round((getElapsedQuizSec() / 1800) * 100));
    const qClosed = phase === 'question' && isQuestionClosed();

    // Smart Primary Next Step Button
    let nextLabel = '🥂 Open QR-Lobby op TV';
    let nextAction = 'host-phase';
    let nextPhase = 'lobby';
    if (phase === 'lobby') { nextLabel = '▶ Start Vraag 1'; nextAction = 'host-start-quiz'; nextPhase = ''; }
    else if (phase === 'question') {
      nextLabel = settings.reviewMode === 'afterwards'
        ? '➡ Sluit & Volgende Vraag (Antwoorden achteraf)'
        : '✨ Sluit & Onthul Score op TV';
      nextAction = settings.reviewMode === 'afterwards' ? 'host-next-q' : 'host-phase';
      nextPhase = settings.reviewMode === 'afterwards' ? '' : 'reveal';
    } else if (phase === 'reveal') {
      nextLabel = '🏆 Toon Algemeen Klassement';
      nextAction = 'host-phase';
      nextPhase = 'leaderboard';
    } else if (phase === 'leaderboard') {
      nextLabel = (room.questionIndex || 0) < qs.length - 1 ? '➡ Start Volgende Vraag' : '🥇 Naar Eindpodium';
      nextAction = 'host-next-q';
      nextPhase = '';
    } else if (phase === 'podium') {
      nextLabel = '📋 Alle Antwoorden Doornemen';
      nextAction = 'host-phase';
      nextPhase = 'review';
    } else if (phase === 'review') {
      nextLabel = '⏱️ Terug naar Aftelklok';
      nextAction = 'host-phase';
      nextPhase = 'standby';
    }

    const showCloseWarning = ui.hostCloseWarning && ui.hostCloseWarning.qId === q.id && phase === 'question';
    const showLobbyPreserveNotice = phase === 'lobby' && hasAnyAnswersInCurrentGame();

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

            ${showLobbyPreserveNotice ? `
              <div class="host-info-banner">
                ℹ️ Je bent terug in de lobby — bestaande spelers, antwoorden en scores blijven gewoon bewaard.
                Wil je een helemaal nieuw spel starten? Klik rechts op <strong>🧹 Reset Spel</strong>.
              </div>
            ` : ''}

            ${showCloseWarning ? `
              <div class="host-warning-card" id="host-missing-warning">
                <div>
                  <strong>⚠️ Nog niet iedereen heeft ingestuurd (${stats.confirmedCount}/${stats.total}):</strong>
                  <div style="margin-top:4px; color:var(--gold-light);">
                    Ontbreekt nog: <strong>${escapeHtml(ui.hostCloseWarning.missingNames.join(', '))}</strong>
                  </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  <button class="btn-glass" style="flex:1; padding:8px 10px; font-size:12.5px;" data-action="host-recheck-answers">
                    🔄 Opnieuw controleren
                  </button>
                  <button class="btn-festive" style="flex:1; padding:8px 10px; font-size:12.5px;" data-action="host-confirm-close">
                    🔒 Toch sluiten &amp; doorgaan
                  </button>
                </div>
              </div>
            ` : ''}

            <button class="btn-festive" style="width:100%;" data-action="${nextAction}" ${nextPhase ? `data-phase="${nextPhase}"` : ''}>
              ${nextLabel}
            </button>

            ${phase === 'question' && !qClosed ? `
              <button class="btn-glass" style="width:100%; padding:9px 12px; font-size:12.5px;" data-action="host-close-question">
                🔒 Alleen vraag sluiten (zonder al te onthullen)
              </button>
            ` : ''}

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
              <span id="host-answered-counter">👥 DEELNEMERS (${stats.confirmedCount}/${stats.total} binnen)</span>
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
                        ${r.juryStatus === 'rejected' ? ' · <span style="color:#ff9ea3;">✗ jury afgekeurd</span>' : ''}
                        ${r.juryStatus === 'approved' ? ' · <span style="color:#96f2cc;">✓ jury goedgekeurd</span>' : ''}
                        ${r.isCorrect && r.fuzzyApproved && !r.juryStatus ? ' · ✨ typfout OK' : ''}
                        ${!r.isCorrect && r.borderline && !r.juryStatus ? '<span class="jury-badge-warn">⚠️ twijfelgeval</span>' : ''}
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
    const badge = connectionBadgeInfo();
    return `
      <div class="host-live-grid">
        <div class="host-panel">
          <div class="host-section-title">
            <span>🌐 ONLINE MULTIPLAYER (FIREBASE)</span>
            <span class="cloud-status-pill ${badge.cls}">
              ${badge.text}
            </span>
          </div>
          <p style="font-size:13.5px; color:var(--silver); line-height:1.55;">
            Verbinding met een gratis Firebase Realtime Database zorgt ervoor dat de TV, regie en alle telefoons live met elkaar synchroniseren.
          </p>

          <div class="field-group">
            <label class="field-label">Firebase Realtime Database URL</label>
            <input class="field-input" id="cfg-firebase-url" type="url" value="${escapeAttr(cfg.firebaseDbUrl)}"
                   placeholder="https://mijn-kerstquiz-default-rtdb.europe-west1.firebasedatabase.app" />
          </div>

          <div class="form-row-2">
            <div class="field-group">
              <label class="field-label">Kamercode</label>
              <input class="field-input" id="cfg-room-code" type="text" maxlength="14" value="${escapeAttr(ui.roomCode)}" />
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
          <div class="host-section-title"><span>🔗 DEELNEMER-LINK &amp; QR</span></div>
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
    const badge = connectionBadgeInfo();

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
            <span class="cloud-status-pill ${badge.cls}" id="host-conn-pill">${badge.text}</span>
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
  // MAIN RENDER (NON-DESTRUCTIVE FOR ACTIVE PLAYER FORMS!)
  // =========================================================================

  function bindPlayerFormListeners() {
    const gid = room?.gameId || 'g_default';

    // Keep typed name synced to localStorage without losing focus
    const joinNameInput = document.getElementById('join-name-input');
    if (joinNameInput) {
      joinNameInput.addEventListener('input', () => {
        ui.playerName = joinNameInput.value;
        saveLocalPlayerIdentity();
      });
      joinNameInput.addEventListener('focus', () => {
        setTimeout(() => joinNameInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 220);
      });
    }

    // Keep open-answer draft saved per (room, game, player, question)
    const openInput = document.getElementById('open-answer-input');
    if (openInput) {
      const q = currentQuestion();
      openInput.addEventListener('input', () => {
        saveDraft(gid, q.id, { type: 'open', text: openInput.value });
      });
      openInput.addEventListener('focus', () => {
        setTimeout(() => openInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 220);
      });
    }

    // Interactive approximation slider + number sync (starts untouched, allows intentional midpoint!)
    const slider = document.getElementById('approx-slider-input');
    const numInput = document.getElementById('approx-number-input');
    const preview = document.getElementById('approx-preview-num');
    const errEl = document.getElementById('approx-error-text');
    const submitBtn = document.getElementById('player-submit-btn');

    if (slider && numInput && preview) {
      const q = currentQuestion();
      const min = Number(q.min) || 0;
      const max = Number(q.max) || 100;
      const unit = escapeHtml(q.unit || '');

      const updateApproxUI = (rawStr, touched) => {
        const trimmed = String(rawStr ?? '').trim();
        const num = trimmed === '' ? NaN : Number(trimmed);
        const valid = touched && trimmed !== '' && Number.isFinite(num) && num >= min && num <= max;
        if (valid) {
          slider.value = String(num);
          slider.classList.remove('untouched');
          preview.innerHTML = `${num} <span style="font-size:14px;">${unit}</span>`;
          if (errEl) errEl.textContent = '';
          saveDraft(gid, q.id, { type: 'approx', rawText: trimmed, value: num, touched: true });
        } else {
          slider.classList.add('untouched');
          if (trimmed === '') {
            preview.innerHTML = `<span style="font-size:20px; color:var(--silver);">Kies je schatting</span>`;
            if (errEl) errEl.textContent = '';
            clearDraft(gid, q.id);
          } else {
            preview.innerHTML = `<span style="font-size:20px; color:#ff9ea3;">Ongeldig</span>`;
            if (errEl) errEl.textContent = `Kies een getal tussen ${min} en ${max}${q.unit ? ' ' + q.unit : ''}.`;
            saveDraft(gid, q.id, { type: 'approx', rawText: trimmed, value: null, touched: true });
          }
        }
        if (submitBtn) {
          const isSending = ui.submittingKey === `${gid}:${q.id}`;
          submitBtn.disabled = isSending || !valid;
        }
      };

      const activateFromSlider = () => {
        numInput.value = slider.value;
        updateApproxUI(slider.value, true);
      };
      slider.addEventListener('pointerdown', activateFromSlider);
      slider.addEventListener('touchstart', activateFromSlider, { passive: true });
      slider.addEventListener('input', activateFromSlider);
      slider.addEventListener('change', activateFromSlider);

      numInput.addEventListener('input', () => {
        updateApproxUI(numInput.value, numInput.value.trim() !== '');
      });
      numInput.addEventListener('focus', () => {
        setTimeout(() => numInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 220);
      });
    }
  }

  function render(force = false) {
    const root = document.getElementById('role-root');
    if (!root || !room) return;

    // Clean up stale drafts when starting a new game round
    if (room.gameId && ui.lastGameId && ui.lastGameId !== room.gameId) {
      cleanupStalePlayerStorage(room.gameId);
      ui.closedRejection = null;
      ui.recoveredConfirmedKey = null;
      ui.hostCloseWarning = null;
      ui.autoClosedKey = null;
    }
    if (room.gameId) ui.lastGameId = room.gameId;

    // Clear browser tab title per role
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
        Atmo.celebrateWinner();
      }
    }
    ui.lastPhase = room.phase;

    // CRITICAL P0 FIX: On Player screen, NEVER destroy active forms/inputs on unrelated room updates!
    if (ui.role === 'player') {
      const nextKey = computePlayerViewKey();
      if (!force && ui.lastPlayerViewKey === nextKey && root.children.length > 0) {
        patchPlayerLiveParts();
        updateClockDOM();
        return;
      }
      ui.lastPlayerViewKey = nextKey;
      root.innerHTML = renderPlayerScreen();
      bindPlayerFormListeners();
      updateClockDOM();
      return;
    }

    ui.lastPlayerViewKey = null;
    let nextHtml = '';
    if (ui.role === 'home') nextHtml = renderHomePortal();
    else if (ui.role === 'tv') nextHtml = renderTVScreen();
    else if (ui.role === 'host') nextHtml = renderHostDashboard();

    if (!force && ui.lastRenderedRole === ui.role && ui.lastRenderedHtml === nextHtml && root.children.length > 0) {
      updateClockDOM();
      return;
    }
    ui.lastRenderedRole = ui.role;
    ui.lastRenderedHtml = nextHtml;
    root.innerHTML = nextHtml;

    // Bind Editor file upload & JSON import inputs (Host Editor tab)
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
          render(true);
        } catch (_) {
          showToast('Kon foto niet lezen.');
        }
      });
    }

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
          render(true);
        } catch (_) {
          showToast('Kon foto niet lezen.');
        }
      });
    });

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
          render(true);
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
            render(true);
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
  // CONFIRMED SUBMISSION & LOST-ACK RECOVERY FLOW
  // =========================================================================

  async function submitPlayerAnswerFlow(q, value, displayText) {
    if (!room || !q) return;
    const gid = room.gameId || 'g_default';
    const subKey = `${gid}:${q.id}`;

    if (ui.submittingKey === subKey) return; // Prevent double-tap!
    if (getPlayerConfirmedAnswer(q)) {
      render(true);
      return;
    }
    if (isQuestionClosed()) {
      ui.closedRejection = { gameId: gid, qId: q.id, reason: 'closed' };
      clearPending(gid, q.id);
      render(true);
      showToast('🔒 Deze vraag is al gesloten.');
      return;
    }

    const existingPending = loadPending(gid, q.id);
    const submissionId = existingPending?.submissionId ||
      `sub_${gid}_${q.id}_${ui.playerId}_${Date.now().toString(36)}`;
    const limit = Number(q.timeLimit) || 25;
    const speedRatio = room.settings?.timerEnabled && room.questionClosesAt
      ? Math.max(0.3, Math.min(1, getQuestionRemainingMs() / (limit * 1000)))
      : 0.75;

    ui.submittingKey = subKey;
    savePending(gid, q.id, {
      submissionId,
      gameId: gid,
      qId: q.id,
      value,
      displayText,
      speedRatio,
      status: 'sending',
      errorMsg: ''
    });
    patchPlayerLiveParts();

    const res = await Sync.submitPlayerAnswer({
      gameId: gid,
      qId: q.id,
      playerId: ui.playerId,
      submissionId,
      value,
      speedRatio
    });

    ui.submittingKey = null;

    if (res.ok && (res.status === 'confirmed' || res.status === 'already_confirmed')) {
      clearDraft(gid, q.id);
      clearPending(gid, q.id);
      if (res.status === 'already_confirmed') {
        ui.recoveredConfirmedKey = subKey;
      }
      Atmo.playChime('join');
      showToast(res.status === 'already_confirmed' ? '✅ Al ontvangen!' : '✅ Ontvangen!');
      render(true);
      return;
    }

    if (res.status === 'closed') {
      clearPending(gid, q.id);
      ui.closedRejection = { gameId: gid, qId: q.id, reason: res.reason };
      showToast('🔒 Vraag gesloten — je antwoord kon niet meer worden ingestuurd.');
      render(true);
      return;
    }

    // Network/HTTP error: keep draft & pending answer visibly intact for safe retry!
    savePending(gid, q.id, {
      submissionId,
      gameId: gid,
      qId: q.id,
      value,
      displayText,
      speedRatio,
      status: 'error',
      errorMsg: res.error || 'Geen verbinding – probeer opnieuw'
    });
    showToast('⚠️ Geen verbinding – probeer opnieuw.');
    patchPlayerLiveParts();
  }

  async function reconcilePendingSubmissions() {
    if (ui.role !== 'player' || !room || ui.reconcilingPending) return;
    const gid = room.gameId || 'g_default';
    const q = currentQuestion();
    if (!q) return;
    const pending = loadPending(gid, q.id);
    if (!pending || pending.status === 'sending') return;

    ui.reconcilingPending = true;
    try {
      const check = await Sync.checkExistingAnswerOnServer(pending.gameId, pending.qId, ui.playerId);
      if (!check.reachable) return;

      if (check.status === 'already_confirmed') {
        clearDraft(pending.gameId, pending.qId);
        clearPending(pending.gameId, pending.qId);
        ui.recoveredConfirmedKey = `${pending.gameId}:${pending.qId}`;
        showToast('✅ Jouw antwoord was al veilig ontvangen!');
        render(true);
        return;
      }
      if (check.status === 'closed') {
        clearPending(pending.gameId, pending.qId);
        ui.closedRejection = { gameId: pending.gameId, qId: pending.qId, reason: 'closed' };
        render(true);
        return;
      }
      if (check.status === 'open_not_sent') {
        // Still the exact same game & open question -> safe automatic retry with same submissionId!
        await submitPlayerAnswerFlow(q, pending.value, pending.displayText);
      }
    } finally {
      ui.reconcilingPending = false;
    }
  }

  // =========================================================================
  // HOST PHASE TRANSITION HELPERS (WITH PRE-REVEAL SERVER VERIFICATION)
  // =========================================================================

  async function openQuestionAsHost(nextIdx, isStartOfQuiz = false) {
    const qs = getQuestions();
    const safeIdx = Math.max(0, Math.min(qs.length - 1, Number(nextIdx) || 0));
    const targetQ = qs[safeIdx];
    const now = Sync.getServerNow();
    const limit = Number(targetQ?.timeLimit) || 25;
    const timerOn = Boolean(room?.settings?.timerEnabled);
    ui.hostCloseWarning = null;
    ui.autoClosedKey = null;

    const metaPatch = {
      phase: 'question',
      questionIndex: safeIdx,
      questionOpen: true,
      questionOpenedAt: now,
      questionClosesAt: timerOn ? now + limit * 1000 : null,
      questionClosedAt: null
    };
    if (isStartOfQuiz || !room?.quizStartedAt) {
      metaPatch.quizStartedAt = now;
    }
    await Sync.setHostMeta(metaPatch);
  }

  async function executeHostCloseAndAdvance(targetAction, targetPhase) {
    const q = currentQuestion();
    const now = Sync.getServerNow();
    ui.hostCloseWarning = null;

    if (targetAction === 'host-next-q') {
      const qs = getQuestions();
      if ((room.questionIndex || 0) < qs.length - 1) {
        await openQuestionAsHost((room.questionIndex || 0) + 1, false);
      } else {
        await Sync.setHostMeta({
          phase: 'podium',
          questionOpen: false,
          questionClosedAt: now
        });
      }
      return;
    }

    const extra = {};
    if (targetPhase === 'reveal' && q) {
      extra[`revealedQuestions/${q.id}`] = true;
    }
    await Sync.setHostMeta({
      phase: targetPhase,
      questionOpen: false,
      questionClosedAt: now
    }, extra);
  }

  async function requestHostCloseOrReveal(targetAction, targetPhase, force = false) {
    // Re-fetch authoritative server state BEFORE revealing or advancing!
    await Sync.refreshNow('pre_reveal_verify');
    const q = currentQuestion();
    const stats = getConfirmedSubmissionStats(q);

    if (!force && room?.phase === 'question' && stats.total > 0 && stats.missingPlayers.length > 0) {
      ui.hostCloseWarning = {
        qId: q.id,
        targetAction,
        targetPhase,
        missingNames: stats.missingPlayers.map((p) => p.name)
      };
      render(true);
      return;
    }
    await executeHostCloseAndAdvance(targetAction, targetPhase);
  }

  // =========================================================================
  // EVENT HANDLERS (APP + QUESTION EDITOR)
  // =========================================================================

  async function handleAction(btn) {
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
          Sync.ensureHostRoomSeeded();
          render(true);
        } else {
          ui.pinError = 'Onjuiste PIN-code. Probeer het opnieuw.';
          render(true);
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
        render(true);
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

      // Host Live Pacing (targeted atomic meta patches — NEVER overwrite players/answers!)
      case 'host-phase': {
        const nextPhase = btn.dataset.phase;
        if (nextPhase === 'question') {
          await openQuestionAsHost(room?.questionIndex || 0, false);
        } else if (room?.phase === 'question' && nextPhase === 'reveal') {
          await requestHostCloseOrReveal('host-phase', 'reveal', false);
        } else {
          ui.hostCloseWarning = null;
          const extra = {};
          if (nextPhase === 'reveal') {
            const q = currentQuestion();
            if (q) extra[`revealedQuestions/${q.id}`] = true;
          }
          await Sync.setHostMeta({
            phase: nextPhase,
            questionOpen: false
          }, extra);
        }
        break;
      }

      case 'host-close-question': {
        await Sync.refreshNow('manual_close_check');
        await Sync.setHostMeta({
          questionOpen: false,
          questionClosedAt: Sync.getServerNow()
        });
        showToast('🔒 Vraag gesloten — spelers kunnen niet meer insturen.');
        break;
      }

      case 'host-recheck-answers': {
        await Sync.refreshNow('host_manual_recheck');
        const q = currentQuestion();
        const stats = getConfirmedSubmissionStats(q);
        if (stats.missingPlayers.length === 0) {
          ui.hostCloseWarning = null;
          showToast(`✅ Alle ${stats.total}/${stats.total} antwoorden zijn binnen!`);
        } else if (ui.hostCloseWarning) {
          ui.hostCloseWarning.missingNames = stats.missingPlayers.map((p) => p.name);
          showToast(`ℹ️ Nu ${stats.confirmedCount}/${stats.total} binnen.`);
        }
        render(true);
        break;
      }

      case 'host-confirm-close': {
        if (!ui.hostCloseWarning) return;
        const { targetAction, targetPhase } = ui.hostCloseWarning;
        await requestHostCloseOrReveal(targetAction, targetPhase, true);
        break;
      }

      case 'host-start-quiz':
        await openQuestionAsHost(0, true);
        break;

      case 'host-next-q':
        if (room?.phase === 'question') {
          await requestHostCloseOrReveal('host-next-q', '', false);
        } else {
          await executeHostCloseAndAdvance('host-next-q', '');
        }
        break;

      case 'host-pick-q':
        await openQuestionAsHost(Number(btn.dataset.qidx), false);
        break;

      case 'seed-demo':
        await Sync.seedDemoPlayers();
        showToast('✨ 6 demo-spelers & antwoorden toegevoegd om direct te testen!');
        break;

      case 'clear-players':
        if (!window.confirm('Alle deelnemers, antwoorden en punten wissen en schoon opnieuw beginnen?\n\n(Alle 16 vragen en foto\'s blijven gewoon staan!)')) {
          return;
        }
        ui.hostCloseWarning = null;
        await Sync.clearAllPlayersAndAnswers();
        showToast('🧹 Spel gereset — alle spelers en punten zijn gewist!');
        break;

      case 'kick-player':
        await Sync.removePlayer(btn.dataset.pid);
        break;

      case 'toggle-jury': {
        const qid = btn.dataset.qid;
        const pid = btn.dataset.pid;
        const q = getQuestions().find((x) => x.id === qid);
        if (!q) return;
        const cur = evaluateQuestion(q).find((r) => r.player.id === pid);
        if (q.partialParts) {
          const curCount = cur?.partialMatches ?? 0;
          const nextVal = curCount === 2 ? 1 : curCount === 1 ? 0 : 2;
          await Sync.setJuryOverride(qid, pid, nextVal);
        } else {
          await Sync.setJuryOverride(qid, pid, !(cur?.isCorrect));
        }
        break;
      }

      case 'set-setting':
        await Sync.setSetting(btn.dataset.key, btn.dataset.val);
        break;

      case 'set-bool-setting': {
        const val = btn.dataset.val === 'true';
        await Sync.setSetting(btn.dataset.key, val);
        if (btn.dataset.key === 'timerEnabled' && room?.phase === 'question' && room?.questionOpen) {
          const q = currentQuestion();
          const now = Sync.getServerNow();
          const limit = Number(q.timeLimit) || 25;
          await Sync.setHostMeta({
            questionOpenedAt: now,
            questionClosesAt: val ? now + limit * 1000 : null
          });
        }
        break;
      }

      case 'toggle-setting':
        await Sync.setSetting(btn.dataset.key, !(room?.settings?.[btn.dataset.key] !== false));
        break;

      case 'save-cloud-config': {
        const fbUrl = document.getElementById('cfg-firebase-url')?.value || '';
        const newCode = (document.getElementById('cfg-room-code')?.value || ui.roomCode).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'NY2027';
        const newPin = document.getElementById('cfg-host-pin')?.value || '2026';
        Sync.saveCloudConfig({ firebaseDbUrl: fbUrl, hostPin: newPin });
        ui.roomCode = newCode;
        navigateRole('host', newCode);
        showToast(fbUrl.trim() ? '🟢 Cloud-instellingen opgeslagen — verbinden...' : '✅ Instellingen opgeslagen.');
        break;
      }

      // Player Interactions (NO DOM destroy on avatar pick; confirmed async join & submit!)
      case 'pick-avatar': {
        const nameInput = document.getElementById('join-name-input');
        if (nameInput) ui.playerName = nameInput.value;
        ui.playerAvatar = btn.dataset.avatar;
        saveLocalPlayerIdentity();
        document.querySelectorAll('.avatar-pick-btn').forEach((el) => {
          el.classList.toggle('selected', el.dataset.avatar === ui.playerAvatar);
        });
        break;
      }

      case 'player-join': {
        if (ui.joinStatus === 'sending') return;
        const nameInput = document.getElementById('join-name-input');
        const name = (nameInput?.value || ui.playerName || '').trim();
        if (!name) {
          showToast('✏️ Vul eerst even je naam in!');
          nameInput?.focus();
          return;
        }
        ui.playerName = name;
        saveLocalPlayerIdentity();
        ui.joinStatus = 'sending';
        ui.joinError = '';
        patchPlayerLiveParts();

        const res = await Sync.joinPlayer({ id: ui.playerId, name: ui.playerName, avatar: ui.playerAvatar });
        if (res.ok && res.status === 'confirmed') {
          ui.joinStatus = 'idle';
          ui.joinError = '';
          ui.playerEditingProfile = false;
          Atmo.playChime('join');
          showToast(`🥂 Welkom ${name}! Je staat op het TV-scherm!`);
          render(true);
        } else {
          ui.joinStatus = 'error';
          ui.joinError = res.error || 'Geen verbinding – probeer opnieuw.';
          showToast('⚠️ Aanmelden mislukt – geen verbinding.');
          patchPlayerLiveParts();
        }
        break;
      }

      case 'player-edit-profile':
        ui.playerEditingProfile = true;
        ui.joinStatus = 'idle';
        ui.joinError = '';
        render(true);
        break;

      case 'submit-mc': {
        const q = currentQuestion();
        const idx = Number(btn.dataset.idx);
        const letters = ['A', 'B', 'C', 'D'];
        const label = q.options?.[idx] ? `${letters[idx]} · ${q.options[idx]}` : `Foto ${letters[idx]}`;
        await submitPlayerAnswerFlow(q, idx, label);
        break;
      }

      case 'submit-open': {
        const q = currentQuestion();
        const inputEl = document.getElementById('open-answer-input');
        const val = (inputEl?.value || '').trim();
        if (!val) {
          showToast('✍️ Typ eerst een antwoord in!');
          inputEl?.focus();
          return;
        }
        await submitPlayerAnswerFlow(q, val, val);
        break;
      }

      case 'submit-approx': {
        const q = currentQuestion();
        const inputEl = document.getElementById('approx-number-input');
        const raw = String(inputEl?.value ?? '').trim();
        const min = Number(q.min) || 0;
        const max = Number(q.max) || 100;
        if (raw === '') {
          showToast('🎯 Kies eerst jouw schatting!');
          return;
        }
        const val = Number(raw);
        if (!Number.isFinite(val) || val < min || val > max) {
          showToast(`⚠️ Kies een getal tussen ${min} en ${max}.`);
          return;
        }
        await submitPlayerAnswerFlow(q, val, `${val}${q.unit ? ' ' + q.unit : ''}`);
        break;
      }

      case 'retry-submit': {
        const q = currentQuestion();
        const gid = room?.gameId || 'g_default';
        const pending = loadPending(gid, q.id);
        if (!pending) return;
        await submitPlayerAnswerFlow(q, pending.value, pending.displayText);
        break;
      }

      case 'replay-fanfare': {
        Atmo.celebrateWinner();
        const stage = document.querySelector('.podium-stage');
        if (stage) {
          stage.classList.remove('podium-celebrate');
          void stage.offsetWidth;
          stage.classList.add('podium-celebrate');
        }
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
            render(true);
          }, 450);
        }
        render(true);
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
          render(true);
        }
        break;
      }
      case 'new':
        Editor.startNewQuestion();
        render(true);
        break;
      case 'set-type':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('type', el.dataset.val);
        render(true);
        break;
      case 'set-diff':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('difficulty', Number(el.dataset.val));
        render(true);
        break;
      case 'set-media':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('mediaType', el.dataset.val || null);
        render(true);
        break;
      case 'set-correct-mc':
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('correctIndex', Number(el.dataset.idx));
        render(true);
        break;
      case 'clear-opt-img': {
        Editor.syncDraftFromDOM();
        const d = Editor.getDraft();
        if (d && Array.isArray(d.optionImages)) {
          d.optionImages[Number(el.dataset.idx)] = '';
        }
        render(true);
        break;
      }
      case 'clear-reveal-img': {
        Editor.syncDraftFromDOM();
        Editor.setDraftProp('revealImage', '');
        render(true);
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
      // Keep host missing-player warning live-updated when late answers arrive!
      if (ui.role === 'host' && ui.hostCloseWarning && room?.phase === 'question') {
        const q = currentQuestion();
        if (q && q.id === ui.hostCloseWarning.qId) {
          const stats = getConfirmedSubmissionStats(q);
          if (stats.missingPlayers.length === 0) {
            ui.hostCloseWarning = null;
          } else {
            ui.hostCloseWarning.missingNames = stats.missingPlayers.map((p) => p.name);
          }
        }
      }
      render();
    });

    let prevConnConnected = false;
    Sync.subscribeConnection((conn) => {
      const justReconnected = !prevConnConnected && Boolean(conn.connected);
      prevConnConnected = Boolean(conn.connected);
      if (ui.role === 'player') {
        patchPlayerLiveParts();
        if (justReconnected) {
          reconcilePendingSubmissions();
        }
      } else if (ui.role === 'host') {
        const pill = document.getElementById('host-conn-pill');
        if (pill) {
          const b = connectionBadgeInfo();
          pill.className = `cloud-status-pill ${b.cls}`;
          pill.textContent = b.text;
        }
      }
    });

    Sync.connect(ui.roomCode, ui.role);
    if (ui.role === 'host' && ui.hostAuthed) {
      Sync.ensureHostRoomSeeded();
    }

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

    window.addEventListener('online', () => reconcilePendingSubmissions());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reconcilePendingSubmissions();
    });

    clockInterval = setInterval(updateClockDOM, 400);
  });
})();
