/* ==========================================================================
   KERSTQUIZ 2026 — Dual Realtime Sync Engine (Multi-Tab + Online Firebase)
   ========================================================================== */

window.KerstSync = (function () {
  const QUESTIONS_STORAGE_KEY = 'oudennieuw2026_questions_v1';
  const SETTINGS_STORAGE_KEY = 'oudennieuw2026_cloud_v1';

  let roomCode = (window.KerstConfig && window.KerstConfig.defaultRoomCode) || 'NY2027';
  let firebaseUrl = '';
  let channel = null;
  let eventSource = null;
  let localPollTimer = null;
  let cloudPollTimer = null;
  let localPollBusy = false;
  let lastRemoteUpdatedAt = 0;
  let listeners = [];
  let currentRoomState = null;

  function isLocalServerMode() {
    if (firebaseUrl) return false;
    const h = window.location.hostname;
    return (h === 'localhost' || h === '127.0.0.1') && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
  }

  function safeSetStorage(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
  }

  function loadCloudConfig() {
    const saved = safeJSON(localStorage.getItem(SETTINGS_STORAGE_KEY));
    const urlParam = new URLSearchParams(window.location.search).get('db');
    firebaseUrl = (urlParam || saved?.firebaseDbUrl || window.KerstConfig?.firebaseDbUrl || '').replace(/\/+$/, '');
    return {
      firebaseDbUrl: firebaseUrl,
      hostPin: saved?.hostPin || window.KerstConfig?.defaultHostPin || '2026'
    };
  }

  function saveCloudConfig({ firebaseDbUrl, hostPin }) {
    const current = loadCloudConfig();
    const next = {
      firebaseDbUrl: (firebaseDbUrl !== undefined ? firebaseDbUrl : current.firebaseDbUrl).trim().replace(/\/+$/, ''),
      hostPin: (hostPin !== undefined ? hostPin : current.hostPin).trim() || '2026'
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    firebaseUrl = next.firebaseDbUrl;
    connect(roomCode);
    return next;
  }

  function safeJSON(str) {
    try { return str ? JSON.parse(str) : null; } catch (_) { return null; }
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // =========================================================================
  // QUESTION BANK STORAGE (CRUD for Quizmaster Question Editor)
  // =========================================================================

  function loadQuestions() {
    const saved = safeJSON(localStorage.getItem(QUESTIONS_STORAGE_KEY));
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return clone(window.KerstData.questions);
  }

  function saveQuestions(list) {
    safeSetStorage(QUESTIONS_STORAGE_KEY, JSON.stringify(list));
    if (currentRoomState) {
      updateRoomState((draft) => {
        draft.questions = clone(list);
        if (draft.questionIndex >= draft.questions.length) {
          draft.questionIndex = Math.max(0, draft.questions.length - 1);
        }
      });
    }
  }

  function resetDefaultQuestions() {
    localStorage.removeItem(QUESTIONS_STORAGE_KEY);
    const fresh = clone(window.KerstData.questions);
    saveQuestions(fresh);
    return fresh;
  }

  // =========================================================================
  // DEFAULT ROOM STATE
  // =========================================================================

  function createDefaultRoomState(code) {
    return {
      roomCode: code,
      phase: 'standby', // 'standby' | 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'podium' | 'review'
      questionIndex: 0,
      timerStartedAt: null,
      videoPlaying: false,
      quizStartedAt: null,
      settings: {
        scoringMode: 'difficulty', // 'difficulty' | 'speed' | 'combo'
        reviewMode: 'immediate',   // 'immediate' | 'afterwards'
        clockMode: 'countdown',    // 'countdown' (naar 2027) | 'clock' (gewone klok)
        timerEnabled: false,       // Standaard GEEN tijdslimiet per vraag (quizleider bepaalt tempo)
        snowMode: 'soft',          // 'off' | 'soft' (zacht gouden vuurwerk) | 'flurry' (feestelijk)
        garlandOn: true,
        soundOn: true
      },
      // Real joined players map: { [playerId]: { id, name, avatar, joinedAt } }
      players: {},
      // Live submitted answers: { [qId]: { [playerId]: { value, submittedAt, speedRatio } } }
      answers: {},
      // Quizmaster manual spelling jury overrides: { [qId]: { [playerId]: boolean } }
      juryOverrides: {},
      // Active questions synced from host to TV & all player phones
      questions: loadQuestions(),
      updatedAt: Date.now()
    };
  }

  function roomStorageKey(code) {
    return `kerstquiz2026_room_${code.toUpperCase()}`;
  }

  // =========================================================================
  // CONNECTION (LOCAL BROADCASTCHANNEL + OPTIONAL FIREBASE SSE)
  // =========================================================================

  function notify() {
    listeners.forEach((fn) => {
      try { fn(currentRoomState); } catch (err) { console.error(err); }
    });
  }

  function disconnect() {
    if (channel) {
      try { channel.close(); } catch (_) {}
      channel = null;
    }
    if (eventSource) {
      try { eventSource.close(); } catch (_) {}
      eventSource = null;
    }
    if (localPollTimer) {
      clearInterval(localPollTimer);
      localPollTimer = null;
    }
    if (cloudPollTimer) {
      clearInterval(cloudPollTimer);
      cloudPollTimer = null;
    }
    localPollBusy = false;
    lastRemoteUpdatedAt = 0;
  }

  function applyRemoteState(remote) {
    if (!remote || !remote.roomCode) return;
    const normalized = normalizeRemoteState(remote);
    const remoteTs = Number(normalized.updatedAt) || 0;
    if (remoteTs && remoteTs < lastRemoteUpdatedAt) return;
    lastRemoteUpdatedAt = Math.max(lastRemoteUpdatedAt, remoteTs);
    currentRoomState = normalized;
    safeSetStorage(roomStorageKey(roomCode), JSON.stringify(currentRoomState));
    notify();
  }

  function pollLocalServer(initial) {
    if (!isLocalServerMode() || localPollBusy) return;
    localPollBusy = true;
    const url = initial
      ? `/api/room/${roomCode}`
      : `/api/room/${roomCode}?since=${lastRemoteUpdatedAt}`;
    fetch(url, { cache: 'no-store' })
      .then((r) => {
        if (r.status === 204) {
          // Server has no state yet: seed if this browser is host or already has saved room state
          const roleParam = new URLSearchParams(window.location.search).get('role');
          if (initial && (roleParam === 'host' || localStorage.getItem(QUESTIONS_STORAGE_KEY))) {
            pushToLocalServer(currentRoomState);
          }
          return null;
        }
        if (r.status === 304 || !r.ok) return null;
        return r.json();
      })
      .then((remote) => {
        if (remote && remote.roomCode) {
          const remoteTs = Number(remote.updatedAt) || 0;
          const localTs = Number(currentRoomState?.updatedAt) || 0;
          if (initial || remoteTs > lastRemoteUpdatedAt || remoteTs > localTs) {
            applyRemoteState(remote);
          }
        }
      })
      .catch(() => {})
      .finally(() => { localPollBusy = false; });
  }

  function connect(code) {
    disconnect();
    roomCode = (code || 'NY2027').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'NY2027';
    loadCloudConfig();

    // Load local snapshot immediately so UI renders without waiting
    const savedRoom = safeJSON(localStorage.getItem(roomStorageKey(roomCode)));
    currentRoomState = savedRoom && savedRoom.questions ? savedRoom : createDefaultRoomState(roomCode);
    currentRoomState.roomCode = roomCode;
    safeSetStorage(roomStorageKey(roomCode), JSON.stringify(currentRoomState));

    // 1. Local same-browser multi-tab realtime transport
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(`kerstquiz_room_${roomCode}`);
      channel.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'ROOM_SYNC' && ev.data.state) {
          currentRoomState = ev.data.state;
          lastRemoteUpdatedAt = Math.max(lastRemoteUpdatedAt, Number(currentRoomState.updatedAt) || 0);
          notify();
        }
      };
    }

    // 2. Local preview server cross-browser sync (Chrome <-> Edge <-> Firefox <-> Incognito)
    if (isLocalServerMode()) {
      pollLocalServer(true);
      localPollTimer = setInterval(() => pollLocalServer(false), 450);
    }

    // 3. Online Firebase Realtime Database SSE + fallback poll (if configured)
    if (firebaseUrl) {
      const endpoint = `${firebaseUrl}/rooms/${roomCode}.json`;
      const fetchCloud = (seedIfEmpty) => {
        fetch(endpoint, { cache: 'no-store' })
          .then((r) => r.json())
          .then((remote) => {
            if (remote && remote.roomCode) {
              const remoteTs = Number(remote.updatedAt) || 0;
              if (seedIfEmpty || remoteTs > lastRemoteUpdatedAt) {
                applyRemoteState(remote);
              }
            } else if (seedIfEmpty) {
              pushToFirebase(currentRoomState);
            }
          })
          .catch(() => {});
      };

      fetchCloud(true);

      try {
        eventSource = new EventSource(endpoint);
        const handleCloudEvent = (e) => {
          const payload = safeJSON(e.data);
          if (!payload) return;
          if (payload.path === '/' && payload.data && payload.data.roomCode) {
            applyRemoteState(payload.data);
          } else if (payload.path) {
            fetchCloud(false);
          }
        };
        eventSource.addEventListener('put', handleCloudEvent);
        eventSource.addEventListener('patch', handleCloudEvent);
      } catch (_) {}

      // Gentle fallback poll in case mobile browser suspends SSE
      cloudPollTimer = setInterval(() => fetchCloud(false), 2500);
    }

    notify();
    return currentRoomState;
  }

  function normalizeRemoteState(remote) {
    const base = createDefaultRoomState(roomCode);
    return {
      ...base,
      ...remote,
      settings: { ...base.settings, ...(remote.settings || {}) },
      players: remote.players || {},
      answers: remote.answers || {},
      juryOverrides: remote.juryOverrides || {},
      questions: Array.isArray(remote.questions) && remote.questions.length ? remote.questions : base.questions
    };
  }

  function pushToLocalServer(stateObj) {
    if (!isLocalServerMode()) return;
    fetch(`/api/room/${roomCode}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stateObj)
    })
      .then((r) => r.ok ? r.json() : null)
      .then((res) => {
        if (res && res.updatedAt) {
          lastRemoteUpdatedAt = Math.max(lastRemoteUpdatedAt, Number(res.updatedAt));
        }
      })
      .catch(() => {});
  }

  function patchLocalServer(subPath, data) {
    if (!isLocalServerMode()) return;
    fetch(`/api/room/${roomCode}/${subPath}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    })
      .then((r) => r.ok ? r.json() : null)
      .then((res) => {
        if (res && res.ok && res.updatedAt) {
          lastRemoteUpdatedAt = Math.max(lastRemoteUpdatedAt, Number(res.updatedAt));
        } else if (res && res.reason === 'no-room') {
          pushToLocalServer(currentRoomState);
        }
      })
      .catch(() => {});
  }

  function pushToFirebase(stateObj) {
    if (!firebaseUrl) return;
    fetch(`${firebaseUrl}/rooms/${roomCode}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stateObj)
    }).catch(() => {});
  }

  function patchFirebase(subPath, data) {
    if (!firebaseUrl) return;
    fetch(`${firebaseUrl}/rooms/${roomCode}/${subPath}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).catch(() => {});
    fetch(`${firebaseUrl}/rooms/${roomCode}/updatedAt.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Date.now())
    }).catch(() => {});
  }

  function broadcastLocal(stateObj) {
    safeSetStorage(roomStorageKey(roomCode), JSON.stringify(stateObj));
    if (channel) {
      try { channel.postMessage({ type: 'ROOM_SYNC', state: stateObj }); } catch (_) {}
    }
  }

  // Listen to cross-tab storage fallback too
  window.addEventListener('storage', (e) => {
    if (e.key === roomStorageKey(roomCode) && e.newValue) {
      const next = safeJSON(e.newValue);
      if (next) {
        currentRoomState = next;
        notify();
      }
    }
  });

  // Safety heartbeat: guarantees local tabs stay in sync even if a webview skips BroadcastChannel
  setInterval(() => {
    if (!roomCode || firebaseUrl) return;
    const saved = safeJSON(localStorage.getItem(roomStorageKey(roomCode)));
    if (saved && saved.updatedAt && (!currentRoomState || saved.updatedAt > (currentRoomState.updatedAt || 0))) {
      currentRoomState = saved;
      notify();
    }
  }, 600);

  // =========================================================================
  // MUTATIONS (Host updates & atomic Player updates)
  // =========================================================================

  function updateRoomState(mutator) {
    if (!currentRoomState) connect(roomCode);
    const draft = clone(currentRoomState);
    mutator(draft);
    draft.updatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
    lastRemoteUpdatedAt = draft.updatedAt;
    currentRoomState = draft;
    broadcastLocal(currentRoomState);
    pushToLocalServer(currentRoomState);
    pushToFirebase(currentRoomState);
    notify();
  }

  function joinPlayer(player) {
    if (!currentRoomState) connect(roomCode);
    const draft = clone(currentRoomState);
    if (!draft.players) draft.players = {};
    draft.players[player.id] = {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      joinedAt: Date.now()
    };
    draft.updatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
    lastRemoteUpdatedAt = draft.updatedAt;
    currentRoomState = draft;
    broadcastLocal(currentRoomState);
    patchLocalServer(`players/${encodeURIComponent(player.id)}`, draft.players[player.id]);
    patchFirebase(`players/${player.id}`, draft.players[player.id]);
    notify();
  }

  function submitPlayerAnswer(qId, playerId, answerObj) {
    if (!currentRoomState) connect(roomCode);
    const draft = clone(currentRoomState);
    if (!draft.answers) draft.answers = {};
    if (!draft.answers[qId]) draft.answers[qId] = {};
    draft.answers[qId][playerId] = {
      ...answerObj,
      submittedAt: Date.now()
    };
    draft.updatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
    lastRemoteUpdatedAt = draft.updatedAt;
    currentRoomState = draft;
    broadcastLocal(currentRoomState);
    patchLocalServer(`answers/${encodeURIComponent(qId)}/${encodeURIComponent(playerId)}`, draft.answers[qId][playerId]);
    patchFirebase(`answers/${qId}/${playerId}`, draft.answers[qId][playerId]);
    notify();
  }

  function removePlayer(playerId) {
    updateRoomState((draft) => {
      if (draft.players) delete draft.players[playerId];
    });
  }

  function seedDemoPlayers() {
    updateRoomState((draft) => {
      const demos = window.KerstData.initialPlayers;
      demos.forEach((p, idx) => {
        draft.players[p.id] = {
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          isDemo: true,
          joinedAt: Date.now() + idx
        };
      });
      // Seed realistic sample answers for demo players across starter questions
      draft.questions.forEach((q) => {
        if (!q.simulatedAnswers) return;
        if (!draft.answers[q.id]) draft.answers[q.id] = {};
        Object.entries(q.simulatedAnswers).forEach(([pid, ans]) => {
          if (!draft.answers[q.id][pid]) {
            draft.answers[q.id][pid] = {
              value: ans.value,
              speedRatio: ans.speedRatio,
              submittedAt: Date.now()
            };
          }
        });
      });
    });
  }

  function clearAllPlayersAndAnswers() {
    updateRoomState((draft) => {
      draft.players = {};
      draft.answers = {};
      draft.juryOverrides = {};
      draft.phase = 'lobby';
      draft.questionIndex = 0;
      draft.quizStartedAt = null;
      draft.timerStartedAt = null;
    });
  }

  /**
   * Builds the shareable join URL for QR codes (carries room code & cloud DB if set)
   */
  function getJoinUrl() {
    const base = window.location.origin === 'null'
      ? window.location.href.split('?')[0]
      : `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('role', 'player');
    params.set('room', roomCode);
    if (firebaseUrl && firebaseUrl !== (window.KerstConfig?.firebaseDbUrl || '').replace(/\/+$/, '')) {
      params.set('db', firebaseUrl);
    }
    return `${base}?${params.toString()}`;
  }

  function getRoleUrl(role) {
    const base = window.location.origin === 'null'
      ? window.location.href.split('?')[0]
      : `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('role', role);
    params.set('room', roomCode);
    return `${base}?${params.toString()}`;
  }

  function subscribe(fn) {
    listeners.push(fn);
    if (currentRoomState) fn(currentRoomState);
    return () => { listeners = listeners.filter((x) => x !== fn); };
  }

  return {
    connect,
    subscribe,
    getState: () => currentRoomState,
    getRoomCode: () => roomCode,
    isCloudActive: () => !!firebaseUrl,
    loadCloudConfig,
    saveCloudConfig,
    loadQuestions,
    saveQuestions,
    resetDefaultQuestions,
    updateRoomState,
    joinPlayer,
    submitPlayerAnswer,
    removePlayer,
    seedDemoPlayers,
    clearAllPlayersAndAnswers,
    getJoinUrl,
    getRoleUrl
  };
})();
