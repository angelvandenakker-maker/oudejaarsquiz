/* ==========================================================================
   KERSTQUIZ 2026 — Authoritative Realtime Sync Engine v2
   - Gerichte atomaire PATCH/PUT updates (nooit de hele kamer overschrijven)
   - Server als bron van waarheid (geen clock-skew drops, fetchSeq-bescherming)
   - Echte bevestiging per aanmelding & inzending (sending -> confirmed / error / closed)
   - Lost-ACK herstel + stabiele submissionId + gameId-isolatie
   - Serverklok-synchronisatie voor eerlijke gedeelde timer-sluiting
   ========================================================================== */

window.KerstSync = (function () {
  const QUESTIONS_STORAGE_KEY = 'oudennieuw2026_questions_v1';
  const SETTINGS_STORAGE_KEY = 'oudennieuw2026_cloud_v1';
  const MAX_LOGS = 200;

  let roomCode = (window.KerstConfig && window.KerstConfig.defaultRoomCode) || 'NY2027';
  let activeRole = 'home';
  let firebaseUrl = '';
  let backendOrigin = ''; // Firebase URL or local http://localhost:PORT
  let eventSource = null;
  let sseReconnectTimer = null;
  let pollTimer = null;
  let clockSyncTimer = null;
  let pollInFlight = false;
  let fetchSeq = 0;
  let lastAppliedSeq = 0;
  let serverOffsetMs = 0;
  let testClockSkewMs = 0;
  let listeners = [];
  let connectionListeners = [];
  let rawRoomState = null;
  let currentRoomState = null;
  let lastCommittedFingerprint = '';
  let hasServerSnapshot = false;
  let logs = [];

  const connectionState = {
    mode: 'offline',      // 'firebase' | 'local-server' | 'offline'
    status: 'connecting', // 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'error'
    connected: false,
    lastSyncedAt: 0,
    lastError: '',
    serverOffsetMs: 0
  };

  function logEvent(type, detail) {
    const entry = { ts: Date.now(), serverNow: getServerNow(), type, detail };
    logs.push(entry);
    if (logs.length > MAX_LOGS) logs.shift();
    window.__QUIZ_SYNC_LOGS = logs;
  }

  function safeJSON(str) {
    try { return str ? JSON.parse(str) : null; } catch (_) { return null; }
  }

  function clone(obj) {
    return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
  }

  function safeSetStorage(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
  }

  function newGameId() {
    return 'g_' + getServerNow().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function getClientNow() {
    return Date.now() + testClockSkewMs;
  }

  function getServerNow() {
    return Math.round(getClientNow() + serverOffsetMs);
  }

  function setConnectionStatus(patch) {
    Object.assign(connectionState, patch);
    connectionState.serverOffsetMs = serverOffsetMs;
    connectionListeners.forEach((fn) => {
      try { fn({ ...connectionState }); } catch (_) {}
    });
  }

  function isLocalHttpHost() {
    const h = window.location.hostname;
    return (h === 'localhost' || h === '127.0.0.1') &&
      (window.location.protocol === 'http:' || window.location.protocol === 'https:');
  }

  function loadCloudConfig() {
    const saved = safeJSON(localStorage.getItem(SETTINGS_STORAGE_KEY));
    const urlParams = new URLSearchParams(window.location.search);
    const urlParam = urlParams.get('db');
    if (urlParam === 'local') {
      firebaseUrl = '';
    } else {
      firebaseUrl = (urlParam || saved?.firebaseDbUrl || window.KerstConfig?.firebaseDbUrl || '').trim().replace(/\/+$/, '');
    }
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
    safeSetStorage(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    firebaseUrl = next.firebaseDbUrl;
    connect(roomCode, activeRole);
    return next;
  }

  function resolveBackendOrigin() {
    if (firebaseUrl) return { origin: firebaseUrl, mode: 'firebase' };
    if (isLocalHttpHost()) return { origin: window.location.origin, mode: 'local-server' };
    return { origin: '', mode: 'offline' };
  }

  function roomBaseUrl(code = roomCode) {
    return `${backendOrigin}/rooms/${encodeURIComponent(code)}`;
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
    const clampedIdx = currentRoomState
      ? Math.min(currentRoomState.questionIndex || 0, Math.max(0, list.length - 1))
      : 0;
    return patchRoom({
      questions: clone(list),
      'meta/questionIndex': clampedIdx
    });
  }

  function resetDefaultQuestions() {
    try { localStorage.removeItem(QUESTIONS_STORAGE_KEY); } catch (_) {}
    const fresh = clone(window.KerstData.questions);
    saveQuestions(fresh);
    return fresh;
  }

  // =========================================================================
  // NORMALIZATION (Supports BOTH legacy NY2027 shape & new gameId-isolated shape)
  // =========================================================================

  function createDefaultRoomState(code) {
    const gid = 'g_default';
    return {
      roomCode: code,
      gameId: gid,
      meta: {
        phase: 'standby',
        questionIndex: 0,
        questionOpen: false,
        questionOpenedAt: null,
        questionClosesAt: null,
        questionClosedAt: null,
        quizStartedAt: null
      },
      phase: 'standby',
      questionIndex: 0,
      questionOpen: false,
      questionOpenedAt: null,
      questionClosesAt: null,
      questionClosedAt: null,
      timerStartedAt: null,
      quizStartedAt: null,
      settings: {
        scoringMode: 'difficulty',
        reviewMode: 'immediate',
        clockMode: 'countdown',
        timerEnabled: false,
        snowMode: 'soft',
        garlandOn: true,
        soundOn: true
      },
      revealedQuestions: {},
      players: {},
      answers: {},
      juryOverrides: {},
      questions: loadQuestions(),
      updatedAt: 0
    };
  }

  function normalizeRemoteState(remote) {
    const base = createDefaultRoomState(roomCode);
    if (!remote || typeof remote !== 'object') return base;

    const meta = (remote.meta && typeof remote.meta === 'object') ? remote.meta : {};
    const phase = meta.phase || remote.phase || 'standby';
    const questionIndex = Number(meta.questionIndex !== undefined ? meta.questionIndex : (remote.questionIndex || 0));
    const questionOpenedAt = meta.questionOpenedAt !== undefined ? meta.questionOpenedAt : (remote.timerStartedAt || null);
    const questionClosesAt = meta.questionClosesAt !== undefined ? meta.questionClosesAt : null;
    const questionClosedAt = meta.questionClosedAt !== undefined ? meta.questionClosedAt : null;
    const questionOpen = meta.questionOpen !== undefined
      ? Boolean(meta.questionOpen)
      : (phase === 'question');
    const quizStartedAt = meta.quizStartedAt !== undefined ? meta.quizStartedAt : (remote.quizStartedAt || null);
    const gameId = remote.gameId || 'g_legacy';

    // Support both new answers[gameId][qId][pid] and legacy answers[qId][pid]
    let activeAnswers = {};
    if (remote.answers && typeof remote.answers === 'object') {
      if (remote.gameId && remote.answers[gameId] && typeof remote.answers[gameId] === 'object') {
        activeAnswers = clone(remote.answers[gameId]);
      } else if (!remote.gameId) {
        // Legacy room shape without gameId
        activeAnswers = clone(remote.answers);
      }
    }

    let activeJury = {};
    if (remote.juryOverrides && typeof remote.juryOverrides === 'object') {
      if (remote.gameId && remote.juryOverrides[gameId] && typeof remote.juryOverrides[gameId] === 'object') {
        activeJury = clone(remote.juryOverrides[gameId]);
      } else if (!remote.gameId) {
        activeJury = clone(remote.juryOverrides);
      }
    }

    const questions = Array.isArray(remote.questions) && remote.questions.length
      ? remote.questions
      : base.questions;

    const revealedQuestions = (remote.revealedQuestions && typeof remote.revealedQuestions === 'object')
      ? { ...remote.revealedQuestions }
      : {};

    return {
      roomCode: remote.roomCode || roomCode,
      gameId,
      meta: {
        phase,
        questionIndex,
        questionOpen,
        questionOpenedAt,
        questionClosesAt,
        questionClosedAt,
        quizStartedAt
      },
      phase,
      questionIndex,
      questionOpen,
      questionOpenedAt,
      questionClosesAt,
      questionClosedAt,
      timerStartedAt: questionOpenedAt,
      quizStartedAt,
      settings: { ...base.settings, ...(remote.settings || {}) },
      revealedQuestions,
      players: (remote.players && typeof remote.players === 'object') ? clone(remote.players) : {},
      answers: activeAnswers,
      juryOverrides: activeJury,
      questions,
      updatedAt: Number(remote.updatedAt) || 0
    };
  }

  function roomStorageKey(code) {
    return `kerstquiz2026_room_${code.toUpperCase()}`;
  }

  // =========================================================================
  // DEEP PATH APPLY FOR FIREBASE SSE SUB-PATH EVENTS
  // =========================================================================

  function setDeepPath(obj, segments, value) {
    if (!obj || typeof obj !== 'object') obj = {};
    if (!segments.length) return value && typeof value === 'object' ? value : obj;
    let cur = obj;
    for (let i = 0; i < segments.length - 1; i++) {
      const k = segments[i];
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k];
    }
    const last = segments[segments.length - 1];
    if (value === null || value === undefined) {
      delete cur[last];
    } else {
      cur[last] = value;
    }
    return obj;
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function mergeDeepAt(obj, segments, value) {
    if (!isPlainObject(value)) return setDeepPath(obj, segments, value);
    let cur = obj;
    for (let i = 0; i < segments.length; i++) {
      const k = segments[i];
      if (!isPlainObject(cur[k])) cur[k] = {};
      cur = cur[k];
    }
    Object.entries(value).forEach(([childK, childV]) => {
      const subSegs = childK.split('/').filter(Boolean);
      if (subSegs.length > 1) {
        mergeDeepAt(cur, subSegs, childV);
      } else if (childV === null || childV === undefined) {
        delete cur[childK];
      } else if (isPlainObject(childV) && isPlainObject(cur[childK])) {
        mergeDeepAt(cur, [childK], childV);
      } else {
        cur[childK] = childV;
      }
    });
    return obj;
  }

  function patchDeepPath(obj, segments, patchObj) {
    if (!isPlainObject(patchObj)) return obj;
    Object.entries(patchObj).forEach(([k, v]) => {
      const subSegs = [...segments, ...k.split('/').filter(Boolean)];
      if (v === null || v === undefined || !isPlainObject(v)) {
        obj = setDeepPath(obj, subSegs, v);
      } else {
        obj = mergeDeepAt(obj, subSegs, v);
      }
    });
    return obj;
  }

  function stateFingerprint(st) {
    if (!st) return '';
    // Exclude volatile updatedAt timestamp so identical server snapshots never trigger pointless re-renders
    return JSON.stringify({
      roomCode: st.roomCode,
      gameId: st.gameId,
      meta: st.meta,
      settings: st.settings,
      revealedQuestions: st.revealedQuestions,
      players: st.players,
      answers: st.answers,
      juryOverrides: st.juryOverrides,
      questions: st.questions
    });
  }

  function commitRawState(nextRaw, source) {
    rawRoomState = nextRaw && typeof nextRaw === 'object' ? nextRaw : { roomCode };
    const nextNormalized = normalizeRemoteState(rawRoomState);
    const nextFp = stateFingerprint(nextNormalized);
    currentRoomState = nextNormalized;
    if (nextFp === lastCommittedFingerprint) {
      return; // Nothing actually changed -> skip storage write & DOM re-render (prevents TV/Host flicker!)
    }
    lastCommittedFingerprint = nextFp;
    safeSetStorage(roomStorageKey(roomCode), JSON.stringify(currentRoomState));
    logEvent('state_commit', {
      source,
      phase: currentRoomState.phase,
      qIdx: currentRoomState.questionIndex,
      gameId: currentRoomState.gameId,
      players: Object.keys(currentRoomState.players || {}).length
    });
    notify();
  }

  function notify() {
    listeners.forEach((fn) => {
      try { fn(currentRoomState); } catch (err) { console.error(err); }
    });
  }

  // =========================================================================
  // FETCH WITH TIMEOUT & SERVER CLOCK CALIBRATION
  // =========================================================================

  function updateClockOffsetFromResponse(res, t0, t1) {
    const xServer = res.headers.get('X-Server-Time');
    if (xServer && !isNaN(Number(xServer))) {
      const serverMs = Number(xServer);
      const mid = Math.round((t0 + t1) / 2);
      serverOffsetMs = serverMs - mid;
      connectionState.serverOffsetMs = serverOffsetMs;
      return;
    }
    const dateHeader = res.headers.get('Date');
    if (dateHeader && serverOffsetMs === 0) {
      const parsed = Date.parse(dateHeader);
      if (!isNaN(parsed)) {
        const mid = Math.round((t0 + t1) / 2);
        serverOffsetMs = parsed - mid;
        connectionState.serverOffsetMs = serverOffsetMs;
      }
    }
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const t0 = getClientNow();
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        ...options,
        signal: controller ? controller.signal : undefined
      });
      const t1 = getClientNow();
      updateClockOffsetFromResponse(res, t0, t1);
      return res;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function calibrateServerClock() {
    if (!backendOrigin) return;
    try {
      const t0 = getClientNow();
      const res = await fetchWithTimeout(`${roomBaseUrl()}/_clock.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ '.sv': 'timestamp' })
      }, 5000);
      const t1 = getClientNow();
      if (res.ok) {
        const data = await res.json();
        const serverMs = Number(data);
        if (!isNaN(serverMs) && serverMs > 1000000000000) {
          serverOffsetMs = serverMs - Math.round((t0 + t1) / 2);
          connectionState.serverOffsetMs = serverOffsetMs;
          logEvent('clock_sync', { serverOffsetMs, rttMs: t1 - t0 });
        }
      }
    } catch (_) {}
  }

  // =========================================================================
  // AUTHORITATIVE SERVER REFRESH (NEVER FILTERS BY CLIENT CLOCK!)
  // =========================================================================

  async function refreshFromServer(options = {}) {
    if (!backendOrigin) {
      setConnectionStatus({ status: 'offline', connected: false });
      return { ok: false, error: 'Geen server geconfigureerd' };
    }
    if (options.skipIfBusy && pollInFlight) return { ok: true, skipped: true };

    const seq = ++fetchSeq;
    pollInFlight = true;
    try {
      const res = await fetchWithTimeout(`${roomBaseUrl()}.json`, { method: 'GET' }, 7000);
      if (!res.ok) {
        setConnectionStatus({ status: 'error', connected: false, lastError: `HTTP ${res.status}` });
        logEvent('refresh_http_error', { status: res.status });
        return { ok: false, httpStatus: res.status };
      }
      const remote = await res.json();
      if (seq < lastAppliedSeq) {
        return { ok: true, stale: true };
      }
      lastAppliedSeq = seq;
      setConnectionStatus({ status: 'connected', connected: true, lastSyncedAt: Date.now(), lastError: '' });

      if (remote && typeof remote === 'object' && (remote.roomCode || remote.meta || remote.phase || remote.players || remote.questions)) {
        hasServerSnapshot = true;
        commitRawState(remote, options.source || 'refresh');
        return { ok: true, state: currentRoomState };
      }

      // Room does not exist yet on server: ONLY seed if this client is authenticated host!
      if (remote === null && activeRole === 'host' && options.allowSeed) {
        const seed = buildFreshRoomPayload(roomCode);
        delete seed.answers;
        const seedRes = await fetchWithTimeout(`${roomBaseUrl()}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(seed)
        }, 7000);
        if (seedRes.ok) {
          hasServerSnapshot = true;
          const savedSeed = await seedRes.json();
          commitRawState(savedSeed || seed, 'host_seed');
          return { ok: true, state: currentRoomState, seeded: true };
        }
      }

      hasServerSnapshot = true;
      return { ok: true, empty: true, state: currentRoomState };
    } catch (err) {
      setConnectionStatus({
        status: navigator.onLine === false ? 'offline' : 'error',
        connected: false,
        lastError: err?.message || 'Netwerkfout'
      });
      logEvent('refresh_error', { message: err?.message || 'network' });
      return { ok: false, error: err?.message || 'Netwerkfout' };
    } finally {
      pollInFlight = false;
    }
  }

  function buildFreshRoomPayload(code) {
    const gid = newGameId();
    return {
      roomCode: code,
      gameId: gid,
      meta: {
        phase: 'standby',
        questionIndex: 0,
        questionOpen: false,
        questionOpenedAt: null,
        questionClosesAt: null,
        questionClosedAt: null,
        quizStartedAt: null
      },
      settings: {
        scoringMode: 'difficulty',
        reviewMode: 'immediate',
        clockMode: 'countdown',
        timerEnabled: false,
        snowMode: 'soft',
        garlandOn: true,
        soundOn: true
      },
      revealedQuestions: {},
      players: {},
      answers: {},
      juryOverrides: {},
      questions: loadQuestions(),
      updatedAt: { '.sv': 'timestamp' }
    };
  }

  // =========================================================================
  // CONNECTION LIFECYCLE (SSE + RECONCILIATION POLL + RESUME HANDLERS)
  // =========================================================================

  function disconnect() {
    if (eventSource) {
      try { eventSource.close(); } catch (_) {}
      eventSource = null;
    }
    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer);
      sseReconnectTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (clockSyncTimer) {
      clearInterval(clockSyncTimer);
      clockSyncTimer = null;
    }
    pollInFlight = false;
    hasServerSnapshot = false;
    lastCommittedFingerprint = '';
  }

  function startFirebaseSSE() {
    if (connectionState.mode !== 'firebase' || !backendOrigin || typeof EventSource === 'undefined') return;
    if (eventSource) {
      try { eventSource.close(); } catch (_) {}
      eventSource = null;
    }
    const endpoint = `${roomBaseUrl()}.json`;
    try {
      eventSource = new EventSource(endpoint);
      eventSource.onopen = () => {
        setConnectionStatus({ status: 'connected', connected: true, lastSyncedAt: Date.now(), lastError: '' });
        logEvent('sse_open', { roomCode });
      };
      const applyStreamEvent = (kind, e) => {
        const payload = safeJSON(e.data);
        if (!payload || typeof payload.path !== 'string') return;
        setConnectionStatus({ status: 'connected', connected: true, lastSyncedAt: Date.now(), lastError: '' });
        const segs = payload.path.split('/').filter(Boolean);
        // Ignore clock ping sub-path noise
        if (segs[0] === '_clock') return;
        if (segs.length === 0 && kind === 'put') {
          if (payload.data && typeof payload.data === 'object') {
            lastAppliedSeq = ++fetchSeq;
            hasServerSnapshot = true;
            commitRawState(payload.data, 'sse_put_root');
          }
          return;
        }
        const baseRaw = rawRoomState ? clone(rawRoomState) : { roomCode };
        const nextRaw = kind === 'patch'
          ? patchDeepPath(baseRaw, segs, payload.data)
          : setDeepPath(baseRaw, segs, payload.data);
        lastAppliedSeq = ++fetchSeq;
        hasServerSnapshot = true;
        commitRawState(nextRaw, `sse_${kind}:${payload.path}`);
      };
      eventSource.addEventListener('put', (e) => applyStreamEvent('put', e));
      eventSource.addEventListener('patch', (e) => applyStreamEvent('patch', e));
      eventSource.onerror = () => {
        if (eventSource) {
          try { eventSource.close(); } catch (_) {}
          eventSource = null;
        }
        setConnectionStatus({
          status: navigator.onLine === false ? 'offline' : 'reconnecting',
          connected: false
        });
        logEvent('sse_error', { online: navigator.onLine });
        clearTimeout(sseReconnectTimer);
        sseReconnectTimer = setTimeout(() => {
          startFirebaseSSE();
          refreshFromServer({ source: 'sse_reconnect' });
        }, 2000);
      };
    } catch (_) {}
  }

  function connect(code, role) {
    disconnect();
    roomCode = (code || 'NY2027').toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'NY2027';
    if (role) activeRole = role;
    loadCloudConfig();
    const resolved = resolveBackendOrigin();
    backendOrigin = resolved.origin;
    setConnectionStatus({
      mode: resolved.mode,
      status: backendOrigin ? 'connecting' : 'offline',
      connected: false,
      lastError: ''
    });

    // Load cached snapshot immediately so UI renders cleanly without blocking
    const savedRoom = safeJSON(localStorage.getItem(roomStorageKey(roomCode)));
    if (savedRoom && savedRoom.roomCode === roomCode) {
      rawRoomState = savedRoom;
      currentRoomState = normalizeRemoteState(savedRoom);
    } else {
      rawRoomState = buildFreshRoomPayload(roomCode);
      currentRoomState = normalizeRemoteState(rawRoomState);
    }

    if (backendOrigin) {
      calibrateServerClock();
      refreshFromServer({ allowSeed: false, source: 'initial_connect' });
      if (resolved.mode === 'firebase') {
        startFirebaseSSE();
        // Reconciliation poll guarantees sync even if mobile OS pauses SSE
        pollTimer = setInterval(() => {
          refreshFromServer({ skipIfBusy: true, source: 'cloud_reconcile' });
        }, 1600);
      } else {
        pollTimer = setInterval(() => {
          refreshFromServer({ skipIfBusy: true, source: 'local_poll' });
        }, 350);
      }
      clockSyncTimer = setInterval(calibrateServerClock, 30000);
    }

    notify();
    return currentRoomState;
  }

  // Resume & reconnect handlers (screen lock, background tab, network restore)
  function handleResume(reason) {
    if (!backendOrigin) return;
    logEvent('client_resume', { reason, online: navigator.onLine });
    if (connectionState.mode === 'firebase' && !eventSource) {
      startFirebaseSSE();
    }
    calibrateServerClock();
    refreshFromServer({ source: reason });
  }

  window.addEventListener('online', () => handleResume('online'));
  window.addEventListener('offline', () => {
    setConnectionStatus({ status: 'offline', connected: false, lastError: 'Geen internetverbinding' });
    logEvent('client_offline', {});
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') handleResume('visibility_visible');
  });
  window.addEventListener('pageshow', () => handleResume('pageshow'));
  window.addEventListener('focus', () => handleResume('window_focus'));

  // =========================================================================
  // TARGETED ATOMIC WRITES (NEVER OVERWRITE THE WHOLE ROOM!)
  // =========================================================================

  async function patchRoom(patchMap) {
    if (!currentRoomState) connect(roomCode, activeRole);
    const fullPatch = { ...patchMap, updatedAt: { '.sv': 'timestamp' } };

    if (!backendOrigin) {
      // Offline fallback: apply locally only
      const nextRaw = patchDeepPath(clone(rawRoomState || { roomCode }), [], fullPatch);
      commitRawState(nextRaw, 'local_patch');
      return { ok: false, status: 'offline', error: 'Geen server verbonden' };
    }

    try {
      const res = await fetchWithTimeout(`${roomBaseUrl()}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullPatch)
      }, 8000);
      if (!res.ok) {
        logEvent('patch_failed', { status: res.status, keys: Object.keys(patchMap) });
        return { ok: false, status: 'error', httpStatus: res.status };
      }
      const returned = await res.json().catch(() => fullPatch);
      // Merge confirmed patch immediately into local state
      const applied = patchDeepPath(clone(rawRoomState || { roomCode }), [], returned || fullPatch);
      lastAppliedSeq = ++fetchSeq;
      commitRawState(applied, 'patch_confirmed');
      setConnectionStatus({ status: 'connected', connected: true, lastSyncedAt: Date.now(), lastError: '' });
      return { ok: true, status: 'confirmed', data: returned };
    } catch (err) {
      setConnectionStatus({
        status: navigator.onLine === false ? 'offline' : 'error',
        connected: false,
        lastError: err?.message || 'Netwerkfout'
      });
      logEvent('patch_error', { message: err?.message || 'network' });
      return { ok: false, status: 'error', error: err?.message || 'Netwerkfout' };
    }
  }

  // Host targeted helpers — NEVER clobber players or answers!
  async function setHostMeta(metaFields, extraPatches = {}) {
    // Ensure room exists with gameId before host starts operating
    if (!rawRoomState || !rawRoomState.gameId) {
      const ensuredGameId = currentRoomState?.gameId || newGameId();
      extraPatches.gameId = ensuredGameId;
      extraPatches.roomCode = roomCode;
      if (!rawRoomState?.questions) {
        extraPatches.questions = loadQuestions();
      }
    }
    const patch = { ...extraPatches };
    Object.entries(metaFields).forEach(([k, v]) => {
      patch[`meta/${k}`] = v;
    });
    return patchRoom(patch);
  }

  async function setSetting(key, value) {
    return patchRoom({ [`settings/${key}`]: value });
  }

  async function setJuryOverride(qId, playerId, value) {
    const gid = currentRoomState?.gameId || 'g_default';
    return patchRoom({ [`juryOverrides/${gid}/${qId}/${playerId}`]: value });
  }

  async function removePlayer(playerId) {
    return patchRoom({ [`players/${playerId}`]: null });
  }

  async function seedDemoPlayers() {
    const gid = currentRoomState?.gameId || newGameId();
    const patch = { roomCode, gameId: gid };
    const demos = window.KerstData.initialPlayers;
    const now = getServerNow();
    demos.forEach((p, idx) => {
      patch[`players/${p.id}`] = {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isDemo: true,
        gameId: gid,
        joinedAt: now + idx
      };
    });
    const qs = currentRoomState?.questions || loadQuestions();
    qs.forEach((q) => {
      if (!q.simulatedAnswers) return;
      Object.entries(q.simulatedAnswers).forEach(([pid, ans]) => {
        if (!currentRoomState?.answers?.[q.id]?.[pid]) {
          patch[`answers/${gid}/${q.id}/${pid}`] = {
            value: ans.value,
            submissionId: `demo_${gid}_${q.id}_${pid}`,
            gameId: gid,
            qId: q.id,
            playerId: pid,
            speedRatio: ans.speedRatio,
            submittedAt: now
          };
        }
      });
    });
    return patchRoom(patch);
  }

  async function clearAllPlayersAndAnswers() {
    const freshGameId = newGameId();
    return patchRoom({
      roomCode,
      gameId: freshGameId,
      players: null,
      answers: null,
      juryOverrides: null,
      revealedQuestions: null,
      meta: {
        phase: 'lobby',
        questionIndex: 0,
        questionOpen: false,
        questionOpenedAt: null,
        questionClosesAt: null,
        questionClosedAt: null,
        quizStartedAt: null
      }
    });
  }

  // =========================================================================
  // CONFIRMED PLAYER JOIN & ANSWER SUBMISSION (NO FAKE OPTIMISTIC SUCCESS!)
  // =========================================================================

  async function joinPlayer(player) {
    if (!currentRoomState) connect(roomCode, 'player');
    if (!backendOrigin) {
      return { ok: false, status: 'error', error: 'Geen verbinding met de quizserver.' };
    }
    logEvent('join_start', { playerId: player.id, name: player.name });

    // Fetch latest room first so we join under the authoritative gameId
    const fresh = await refreshFromServer({ source: 'pre_join' });
    if (!fresh.ok) {
      return { ok: false, status: 'error', httpStatus: fresh.httpStatus, error: 'Geen verbinding – probeer opnieuw.' };
    }

    const gid = currentRoomState?.gameId || 'g_default';
    const record = {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      gameId: gid,
      joinedAt: { '.sv': 'timestamp' }
    };

    const res = await patchRoom({
      roomCode,
      [`players/${player.id}`]: record
    });
    if (!res.ok) {
      logEvent('join_error', { playerId: player.id, httpStatus: res.httpStatus });
      return { ok: false, status: 'error', httpStatus: res.httpStatus, error: 'Aanmelden mislukt – probeer opnieuw.' };
    }
    logEvent('join_confirmed', { playerId: player.id });
    return { ok: true, status: 'confirmed', player: currentRoomState.players[player.id] };
  }

  /**
   * Checks server-side answer presence & question status BEFORE writing,
   * then writes atomically to /rooms/{roomCode}/answers/{gameId}/{qId}/{playerId}.json.
   * Returns:
   *   { ok: true,  status: 'confirmed' | 'already_confirmed', answer }
   *   { ok: false, status: 'closed', reason }
   *   { ok: false, status: 'error', httpStatus?, error }
   */
  async function submitPlayerAnswer({ gameId, qId, playerId, submissionId, value, speedRatio }) {
    if (!currentRoomState) connect(roomCode, 'player');
    if (!backendOrigin) {
      return { ok: false, status: 'error', error: 'Geen verbinding – probeer opnieuw.' };
    }
    const targetGameId = gameId || currentRoomState?.gameId || 'g_default';
    const subId = submissionId || `sub_${targetGameId}_${qId}_${playerId}`;

    logEvent('submit_start', { gameId: targetGameId, qId, playerId, submissionId: subId });

    // Step 1: Check authoritative server state first (recovers lost ACKs & prevents late/stale writes!)
    const checkRes = await refreshFromServer({ source: 'pre_submit_check' });
    if (!checkRes.ok) {
      logEvent('submit_offline', { qId, playerId, httpStatus: checkRes.httpStatus });
      return { ok: false, status: 'error', httpStatus: checkRes.httpStatus, error: 'Geen verbinding – probeer opnieuw.' };
    }

    const serverState = currentRoomState;
    // 1a. Already confirmed on server for this exact (gameId, qId, playerId)? (Lost-ACK or double-tap!)
    const existing = serverState?.gameId === targetGameId
      ? serverState?.answers?.[qId]?.[playerId]
      : null;
    if (existing) {
      logEvent('submit_already_confirmed', { gameId: targetGameId, qId, playerId });
      return { ok: true, status: 'already_confirmed', answer: existing };
    }

    // 1b. Same game round & same open question?
    if (serverState.gameId !== targetGameId) {
      logEvent('submit_rejected_game_changed', { expected: targetGameId, actual: serverState.gameId });
      return { ok: false, status: 'closed', reason: 'game_changed' };
    }
    const qs = serverState.questions || [];
    const activeQ = qs[Math.max(0, Math.min(qs.length - 1, serverState.questionIndex || 0))];
    if (serverState.phase !== 'question' || !serverState.questionOpen || !activeQ || activeQ.id !== qId) {
      logEvent('submit_rejected_closed', { phase: serverState.phase, open: serverState.questionOpen, activeQ: activeQ?.id, qId });
      return { ok: false, status: 'closed', reason: 'question_closed' };
    }
    // 1c. Shared server-time timer deadline check
    if (serverState.settings?.timerEnabled && serverState.questionClosesAt) {
      const serverNow = getServerNow();
      if (serverNow > Number(serverState.questionClosesAt)) {
        logEvent('submit_rejected_timer', { serverNow, closesAt: serverState.questionClosesAt });
        return { ok: false, status: 'closed', reason: 'timer_expired' };
      }
    }

    // Step 2: Atomic targeted PUT to /answers/{gameId}/{qId}/{playerId}.json
    const payload = {
      value,
      submissionId: subId,
      gameId: targetGameId,
      qId,
      playerId,
      speedRatio: Number(speedRatio) || 0.65,
      submittedAt: { '.sv': 'timestamp' }
    };

    const answerUrl = `${roomBaseUrl()}/answers/${encodeURIComponent(targetGameId)}/${encodeURIComponent(qId)}/${encodeURIComponent(playerId)}.json`;
    try {
      const res = await fetchWithTimeout(answerUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }, 8000);

      if (res.ok) {
        const saved = await res.json().catch(() => payload);
        const nextRaw = setDeepPath(clone(rawRoomState || { roomCode }), ['answers', targetGameId, qId, playerId], saved);
        lastAppliedSeq = ++fetchSeq;
        commitRawState(nextRaw, 'submit_confirmed');
        setConnectionStatus({ status: 'connected', connected: true, lastSyncedAt: Date.now(), lastError: '' });
        logEvent('submit_confirmed', { gameId: targetGameId, qId, playerId, submittedAt: saved?.submittedAt });
        return { ok: true, status: 'confirmed', answer: saved };
      }

      // Server rejected with 403/409 (e.g. already saved or question closed by rules)
      if (res.status === 403 || res.status === 409) {
        const recheck = await refreshFromServer({ source: 'post_reject_recheck' });
        const confirmedNow = recheck.ok && currentRoomState?.gameId === targetGameId
          ? currentRoomState?.answers?.[qId]?.[playerId]
          : null;
        if (confirmedNow) {
          logEvent('submit_already_confirmed_after_reject', { qId, playerId });
          return { ok: true, status: 'already_confirmed', answer: confirmedNow };
        }
        logEvent('submit_closed_by_server', { qId, playerId, httpStatus: res.status });
        return { ok: false, status: 'closed', httpStatus: res.status, reason: 'server_rejected' };
      }

      // 5xx or lost-ACK (e.g. 504): Do NOT falsely claim confirmed! Keep draft & let retry reconcile!
      logEvent('submit_http_error', { qId, playerId, httpStatus: res.status });
      return { ok: false, status: 'error', httpStatus: res.status, error: 'Geen verbinding – probeer opnieuw.' };
    } catch (err) {
      setConnectionStatus({
        status: navigator.onLine === false ? 'offline' : 'error',
        connected: false,
        lastError: err?.message || 'Netwerkfout'
      });
      logEvent('submit_network_error', { qId, playerId, message: err?.message || 'network' });
      return { ok: false, status: 'error', error: 'Geen verbinding – probeer opnieuw.' };
    }
  }

  /**
   * Reconciles a pending answer after network restore / resume WITHOUT double-writing.
   */
  async function checkExistingAnswerOnServer(gameId, qId, playerId) {
    const res = await refreshFromServer({ source: 'reconcile_pending' });
    if (!res.ok) return { reachable: false };
    const st = currentRoomState;
    const existing = st?.gameId === gameId ? st?.answers?.[qId]?.[playerId] : null;
    if (existing) {
      return { reachable: true, status: 'already_confirmed', answer: existing };
    }
    const qs = st?.questions || [];
    const activeQ = qs[Math.max(0, Math.min(qs.length - 1, st?.questionIndex || 0))];
    const timerExpired = Boolean(st?.settings?.timerEnabled && st?.questionClosesAt && getServerNow() > Number(st.questionClosesAt));
    const stillOpen = st?.gameId === gameId && st?.phase === 'question' && st?.questionOpen && activeQ?.id === qId && !timerExpired;
    return {
      reachable: true,
      status: stillOpen ? 'open_not_sent' : 'closed',
      gameChanged: st?.gameId !== gameId
    };
  }

  // =========================================================================
  // SHAREABLE URLS & SUBSCRIPTIONS
  // =========================================================================

  function getJoinUrl() {
    const base = window.location.origin === 'null'
      ? window.location.href.split('?')[0]
      : `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('role', 'player');
    params.set('room', roomCode);
    const defaultDb = (window.KerstConfig?.firebaseDbUrl || '').replace(/\/+$/, '');
    if (firebaseUrl && firebaseUrl !== defaultDb) {
      params.set('db', firebaseUrl);
    } else if (!firebaseUrl && new URLSearchParams(window.location.search).get('db') === 'local') {
      params.set('db', 'local');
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
    const dbParam = new URLSearchParams(window.location.search).get('db');
    if (dbParam) params.set('db', dbParam);
    return `${base}?${params.toString()}`;
  }

  function subscribe(fn) {
    listeners.push(fn);
    if (currentRoomState) fn(currentRoomState);
    return () => { listeners = listeners.filter((x) => x !== fn); };
  }

  function subscribeConnection(fn) {
    connectionListeners.push(fn);
    fn({ ...connectionState });
    return () => { connectionListeners = connectionListeners.filter((x) => x !== fn); };
  }

  return {
    connect,
    disconnect,
    subscribe,
    subscribeConnection,
    refreshNow: (source = 'manual_check') => refreshFromServer({ source }),
    ensureHostRoomSeeded: () => refreshFromServer({ allowSeed: true, source: 'host_auth_seed' }),
    getState: () => currentRoomState,
    getRoomCode: () => roomCode,
    getServerNow,
    getConnectionState: () => ({ ...connectionState }),
    isCloudActive: () => connectionState.mode === 'firebase' && connectionState.connected,
    isCloudConfigured: () => !!firebaseUrl,
    hasServerSnapshot: () => hasServerSnapshot,
    loadCloudConfig,
    saveCloudConfig,
    loadQuestions,
    saveQuestions,
    resetDefaultQuestions,
    setHostMeta,
    setSetting,
    setJuryOverride,
    joinPlayer,
    submitPlayerAnswer,
    checkExistingAnswerOnServer,
    removePlayer,
    seedDemoPlayers,
    clearAllPlayersAndAnswers,
    getJoinUrl,
    getRoleUrl,
    getLogs: () => [...logs],
    _setTestClockSkew: (ms) => { testClockSkewMs = Number(ms) || 0; }
  };
})();
