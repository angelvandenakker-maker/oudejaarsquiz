/* ==========================================================================
   KERSTQUIZ 2026 — Eenvoudige Vragen-Editor (Quizleider)
   Ondersteunt: Multiple Choice, Open vraag, Benaderingsvraag, Foto & Video
   ========================================================================== */

window.KerstEditor = (function () {
  const CATEGORIES_2026 = [
    '⛷️ Olympische Winterspelen 2026 (Schaatsen)',
    '⚽ WK Voetbal 2026',
    '🏅 Sport 2026',
    '🏛️ Politiek 2026',
    '🌍 Gebeurtenissen NL & Buitenland 2026',
    '🎵 Muziek 2026',
    '📺 TV & Entertainment 2026',
    '🌿 Biologie',
    '📚 Literatuur',
    '🗺️ Aardrijkskunde',
    '🥂 Oud & Nieuw & Familie'
  ];

  let selectedId = null;
  let draft = null;

  function blankQuestion() {
    return {
      id: 'q_' + Date.now().toString(36),
      round: 'Ronde 1 · Terugblik 2026',
      category: CATEGORIES_2026[0],
      type: 'mc', // 'mc' | 'open' | 'approx'
      mediaType: null, // null | 'photo' | 'video'
      mediaUrl: '',
      mediaStartSec: 0,
      mediaCaption: '',
      difficulty: 2,
      timeLimit: 25,
      text: '',
      options: ['', '', '', ''],
      optionImages: ['', '', '', ''],
      correctIndex: 0,
      acceptedAnswers: [''],
      correctNumber: 100,
      unit: 'stuks',
      min: 0,
      max: 200,
      step: 1,
      correctDisplay: '',
      funFact: '',
      revealImage: ''
    };
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function ensureDraft(questions) {
    if (!draft) {
      if (questions.length > 0) {
        selectedId = questions[0].id;
        draft = normalizeDraft(questions[0]);
      } else {
        selectedId = null;
        draft = blankQuestion();
      }
    }
    return draft;
  }

  function normalizeDraft(q) {
    const base = blankQuestion();
    return {
      ...base,
      ...clone(q),
      options: Array.isArray(q.options) && q.options.length === 4 ? [...q.options] : ['', '', '', ''],
      optionImages: Array.isArray(q.optionImages) && q.optionImages.length === 4 ? [...q.optionImages] : ['', '', '', ''],
      acceptedAnswers: Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length ? [...q.acceptedAnswers] : [q.correctDisplay || '']
    };
  }

  function selectQuestion(q) {
    selectedId = q.id;
    draft = normalizeDraft(q);
  }

  function startNewQuestion() {
    selectedId = '__NEW__';
    draft = blankQuestion();
  }

  function parseYouTubeEmbed(url, startSec = 0) {
    if (!url) return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    if (!match) return null;
    const start = Math.max(0, Number(startSec) || 0);
    return `https://www.youtube.com/embed/${match[1]}?start=${start}&rel=0&modestbranding=1`;
  }

  /**
   * Resizes uploaded image file client-side into compact JPEG DataURL so it works
   * smoothly in both LocalStorage and Firebase Realtime Database!
   */
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 960;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function render(questions) {
    const d = ensureDraft(questions);
    const totalMinutes = Math.round(questions.length * 1.6);
    const ytPreview = d.mediaType === 'video' ? parseYouTubeEmbed(d.mediaUrl, d.mediaStartSec) : null;

    return `
      <div class="editor-grid">
        <!-- LEFT COLUMN: QUESTION LIST -->
        <div class="host-panel">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div>
              <div class="host-section-title">📋 VRAGENLIJST (${questions.length})</div>
              <div style="font-size:12px; color:var(--silver); margin-top:2px;">
                Geschatte speelduur: <strong style="color:${totalMinutes > 32 ? '#ff999e' : '#96f2cc'};">~${totalMinutes} min</strong> (doel: max. 30 min)
              </div>
            </div>
            <button class="btn-festive" style="padding:9px 16px; font-size:13px;" data-editor="new">
              + Nieuwe Vraag
            </button>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px; max-height:520px; overflow-y:auto; padding-right:2px;">
            ${questions.map((q, idx) => {
              const typeBadge = q.type === 'mc' ? 'MC' : q.type === 'open' ? 'Open' : 'Benadering';
              const mediaIcon = q.mediaType === 'photo' ? ' 📷' : q.mediaType === 'video' ? ' 🎬' : '';
              const stars = '⭐'.repeat(q.difficulty || 1);
              return `
                <div class="editor-list-item ${selectedId === q.id ? 'active' : ''}" data-editor="select" data-qid="${q.id}">
                  <div class="editor-item-num">${idx + 1}</div>
                  <div class="editor-item-info">
                    <div class="editor-item-title">${escapeHtml(q.text || '(Naamloze vraag)')}</div>
                    <div class="editor-item-meta">${typeBadge}${mediaIcon} · ${stars} · ${escapeHtml(q.category)}</div>
                  </div>
                  <div class="editor-mini-actions">
                    <button class="mini-icon-btn" title="Omhoog" data-editor="move-up" data-idx="${idx}">↑</button>
                    <button class="mini-icon-btn" title="Omlaag" data-editor="move-down" data-idx="${idx}">↓</button>
                    <button class="mini-icon-btn danger" title="Verwijderen" data-editor="delete" data-qid="${q.id}">🗑️</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; padding-top:8px; border-top:1px solid rgba(244,196,106,0.16);">
            <button class="btn-glass" style="flex:1; padding:8px 12px; font-size:12px;" data-editor="export">⬇️ Backup (JSON)</button>
            <label class="btn-glass" style="flex:1; padding:8px 12px; font-size:12px; cursor:pointer; text-align:center;">
              ⬆️ Importeer JSON
              <input type="file" accept="application/json" id="editor-import-input" style="display:none;" />
            </label>
            <button class="btn-glass" style="padding:8px 12px; font-size:12px;" data-editor="reset" title="Herstel 2026 voorbeeldvragen">↺ Reset</button>
          </div>
        </div>

        <!-- RIGHT COLUMN: EASY QUESTION BUILDER FORM -->
        <div class="host-panel">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <div class="host-section-title" style="font-size:13px;">
              ${selectedId === '__NEW__' ? '✨ NIEUWE VRAAG TOEVOEGEN' : '✏️ VRAAG BEWERKEN'}
            </div>
            <span class="meta-pill gold" style="font-size:11px;">Synchroniseert direct met TV & Telefoons</span>
          </div>

          <!-- Type Switcher -->
          <div class="field-group">
            <label class="field-label">1. Kies het type vraag</label>
            <div class="seg-control">
              <button type="button" class="seg-btn ${d.type === 'mc' ? 'active' : ''}" data-editor="set-type" data-val="mc">🔘 Multiple Choice</button>
              <button type="button" class="seg-btn ${d.type === 'open' ? 'active' : ''}" data-editor="set-type" data-val="open">✍️ Open (Typfout mag)</button>
              <button type="button" class="seg-btn ${d.type === 'approx' ? 'active' : ''}" data-editor="set-type" data-val="approx">🎯 Benaderingsvraag</button>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Onderwerp / Categorie (2026)</label>
            <select class="field-select" id="ed-category">
              ${CATEGORIES_2026.map((c) => `<option value="${escapeAttr(c)}" ${d.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
              ${!CATEGORIES_2026.includes(d.category) && d.category ? `<option value="${escapeAttr(d.category)}" selected>${escapeHtml(d.category)}</option>` : ''}
            </select>
          </div>

          <div class="form-row-2">
            <div class="field-group">
              <label class="field-label">Moeilijkheidsgraad (Punten)</label>
              <div class="seg-control">
                <button type="button" class="seg-btn ${d.difficulty === 1 ? 'active' : ''}" data-editor="set-diff" data-val="1">⭐ 1 pt</button>
                <button type="button" class="seg-btn ${d.difficulty === 2 ? 'active' : ''}" data-editor="set-diff" data-val="2">⭐⭐ 2 pt</button>
                <button type="button" class="seg-btn ${d.difficulty === 3 ? 'active' : ''}" data-editor="set-diff" data-val="3">⭐⭐⭐ 3 pt</button>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">Tijdslimiet (optioneel, staat standaard uit)</label>
              <input class="field-input tabular" id="ed-time" type="number" min="10" max="120" value="${d.timeLimit || 25}" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">2. De Vraagtekst (zichtbaar op TV & telefoon)</label>
            <textarea class="field-textarea" id="ed-text" placeholder="Typ hier jouw leuke Oud & Nieuw vraag over 2026...">${escapeHtml(d.text)}</textarea>
          </div>

          <!-- Media Picker: None / Photo / Video -->
          <div class="field-group">
            <label class="field-label">3. Foto of Video toevoegen (optioneel)</label>
            <div class="seg-control">
              <button type="button" class="seg-btn ${!d.mediaType ? 'active' : ''}" data-editor="set-media" data-val="">Geen media</button>
              <button type="button" class="seg-btn ${d.mediaType === 'photo' ? 'active' : ''}" data-editor="set-media" data-val="photo">📷 Foto-vraag</button>
              <button type="button" class="seg-btn ${d.mediaType === 'video' ? 'active' : ''}" data-editor="set-media" data-val="video">🎬 Video-vraag</button>
            </div>
          </div>

          ${d.mediaType === 'photo' ? `
            <div class="host-section" style="gap:10px;">
              <div class="form-row-2">
                <div class="field-group">
                  <label class="field-label">Upload een foto vanaf apparaat</label>
                  <label class="btn-glass" style="padding:10px 14px; font-size:13px; cursor:pointer; text-align:center;">
                    📁 Kies Foto (JPG/PNG)
                    <input type="file" accept="image/*" id="ed-photo-file" style="display:none;" />
                  </label>
                </div>
                <div class="field-group">
                  <label class="field-label">Of plak een Foto-URL</label>
                  <input class="field-input" id="ed-media-url" type="url" value="${escapeAttr(d.mediaUrl || '')}" placeholder="https://..." />
                </div>
              </div>
              <input class="field-input" id="ed-media-caption" type="text" value="${escapeAttr(d.mediaCaption || '')}" placeholder="Label bij foto (bijv. Foto-vraag · Schaatsen 2026)" />
              ${d.mediaUrl ? `<img class="media-preview-thumb" src="${escapeAttr(d.mediaUrl)}" alt="Voorbeeld" />` : ''}
            </div>
          ` : ''}

          ${d.mediaType === 'video' ? `
            <div class="host-section" style="gap:10px;">
              <div class="form-row-2">
                <div class="field-group">
                  <label class="field-label">YouTube-link of directe MP4-link</label>
                  <input class="field-input" id="ed-media-url" type="url" value="${escapeAttr(d.mediaUrl || '')}" placeholder="https://www.youtube.com/watch?v=..." />
                </div>
                <div class="field-group">
                  <label class="field-label">Starttijd in seconden (YouTube)</label>
                  <input class="field-input tabular" id="ed-media-start" type="number" min="0" value="${d.mediaStartSec || 0}" />
                </div>
              </div>
              <input class="field-input" id="ed-media-caption" type="text" value="${escapeAttr(d.mediaCaption || '')}" placeholder="Label bij video (bijv. Video-fragment · Muziek 2026)" />
              ${ytPreview ? `<div style="font-size:12px; color:#96f2cc;">✓ YouTube-video herkend! Speelt straks direct op het TV-scherm af.</div>` : ''}
            </div>
          ` : ''}

          <!-- Dynamic Answer Fields per Question Type -->
          ${d.type === 'mc' ? `
            <div class="field-group">
              <label class="field-label">4. Antwoordopties A t/m D (klik op A/B/C/D voor het goede antwoord · je mag bij elk antwoord ook een foto zetten!)</label>
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${['A', 'B', 'C', 'D'].map((ltr, i) => {
                  const optImg = (d.optionImages && d.optionImages[i]) || '';
                  return `
                    <div class="mc-editor-card">
                      <div class="mc-editor-row">
                        <button type="button" class="mc-correct-radio ${d.correctIndex === i ? 'selected' : ''}"
                                data-editor="set-correct-mc" data-idx="${i}" title="Markeer als goed antwoord">
                          ${d.correctIndex === i ? '✓' : ltr}
                        </button>
                        <input class="field-input" id="ed-opt-${i}" type="text"
                               value="${escapeAttr(d.options[i] || '')}" placeholder="Tekst optie ${ltr} (mag leeg als je een foto kiest)..." />
                        <label class="btn-glass" style="padding:8px 11px; font-size:12px; cursor:pointer; white-space:nowrap;" title="Kies een foto voor optie ${ltr}">
                          📷 Foto
                          <input type="file" accept="image/*" class="ed-opt-file" data-opt-idx="${i}" style="display:none;" />
                        </label>
                      </div>
                      <div class="mc-editor-photo-row">
                        ${optImg ? `<img class="mc-editor-thumb" src="${escapeAttr(optImg)}" alt="Optie ${ltr}" />` : ''}
                        <input class="field-input" id="ed-opt-img-${i}" type="url" style="padding:6px 10px; font-size:12px;"
                               value="${escapeAttr(optImg.startsWith('data:') ? '' : optImg)}"
                               placeholder="${optImg.startsWith('data:') ? '✓ Foto geüpload vanaf computer (of plak afbeeldingsadres)' : 'Of plak Afbeeldingsadres (niet Linkadres!) voor optie ' + ltr + '...'}" />
                        ${optImg ? `<button type="button" class="mini-icon-btn danger" data-editor="clear-opt-img" data-idx="${i}" title="Foto verwijderen">✕</button>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${d.type === 'open' ? `
            <div class="field-group">
              <label class="field-label">4. Goede antwoorden (komma-gescheiden · spellingsfoutjes gaan automatisch goed!)</label>
              <input class="field-input" id="ed-open-answers" type="text"
                     value="${escapeAttr((d.acceptedAnswers || []).join(', '))}"
                     placeholder="Bijv. Sagrada Familia, La Sagrada Familia" />
            </div>
          ` : ''}

          ${d.type === 'approx' ? `
            <div class="form-row-2">
              <div class="field-group">
                <label class="field-label">4. Exacte juiste getal</label>
                <input class="field-input tabular" id="ed-approx-num" type="number" value="${d.correctNumber}" />
              </div>
              <div class="field-group">
                <label class="field-label">Eenheid (bijv. km, jaar, wedstrijden)</label>
                <input class="field-input" id="ed-approx-unit" type="text" value="${escapeAttr(d.unit || '')}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field-group">
                <label class="field-label">Schaal Minimum (op schuifbalk)</label>
                <input class="field-input tabular" id="ed-approx-min" type="number" value="${d.min}" />
              </div>
              <div class="field-group">
                <label class="field-label">Schaal Maximum (op schuifbalk)</label>
                <input class="field-input tabular" id="ed-approx-max" type="number" value="${d.max}" />
              </div>
            </div>
          ` : ''}

          <div class="field-group">
            <label class="field-label">Leuk weetje / korte uitleg (verschijnt na onthulling op TV)</label>
            <input class="field-input" id="ed-funfact" type="text" value="${escapeAttr(d.funFact || '')}" placeholder="Optioneel leuk achtergrondweetje..." />
          </div>

          <div class="field-group" style="padding:12px 14px; border-radius:14px; background:rgba(7,13,30,0.45); border:1px solid rgba(244,196,106,0.2);">
            <label class="field-label">📷 Foto bij het antwoord (optioneel · verschijnt pas bij onthulling op TV)</label>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <label class="btn-glass" style="padding:8px 12px; font-size:12px; cursor:pointer; white-space:nowrap;">
                📁 Kies Antwoord-foto
                <input type="file" id="ed-reveal-file" accept="image/*" style="display:none;" />
              </label>
              <input class="field-input" id="ed-reveal-url" type="text" style="flex:1; min-width:180px; font-size:12px; padding:8px 10px;"
                     value="${d.revealImage && !d.revealImage.startsWith('data:') ? escapeAttr(d.revealImage) : ''}"
                     placeholder="${d.revealImage && d.revealImage.startsWith('data:') ? '✓ Antwoord-foto geüpload vanaf computer' : 'Of plak Afbeeldingsadres (leeg = gebruikt vraagplaatje)...'}" />
              ${d.revealImage ? `<button type="button" class="mini-icon-btn danger" data-editor="clear-reveal-img" title="Antwoord-foto verwijderen">✕</button>` : ''}
            </div>
            ${d.revealImage ? `
              <div style="margin-top:8px;">
                <img src="${escapeAttr(d.revealImage)}" alt="Voorbeeld antwoord-foto" style="max-height:92px; max-width:180px; object-fit:contain; border-radius:10px; border:1px solid rgba(244,196,106,0.4); background:rgba(0,0,0,0.35);" />
              </div>
            ` : ''}
          </div>

          <div style="display:flex; gap:10px; justify-content:flex-end; padding-top:6px;">
            <button type="button" class="btn-festive" data-editor="save">
              💾 Vraag Opslaan in Quiz
            </button>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Captures current live input values from the DOM into `draft` before switching tabs or saving
   */
  function syncDraftFromDOM() {
    if (!draft) return;
    const val = (id) => document.getElementById(id)?.value;
    if (val('ed-category') !== undefined) draft.category = val('ed-category');
    if (val('ed-round') !== undefined) draft.round = val('ed-round').trim() || 'Kerstquiz 2026';
    if (val('ed-time') !== undefined) draft.timeLimit = Math.max(10, Math.min(120, Number(val('ed-time')) || 25));
    if (val('ed-text') !== undefined) draft.text = val('ed-text').trim();
    if (val('ed-funfact') !== undefined) draft.funFact = val('ed-funfact').trim();
    if (val('ed-reveal-url') !== undefined) {
      const rUrl = val('ed-reveal-url').trim();
      if (rUrl) {
        draft.revealImage = rUrl;
      } else if (draft.revealImage && !draft.revealImage.startsWith('data:')) {
        draft.revealImage = '';
      }
    }
    if (val('ed-media-url') !== undefined) draft.mediaUrl = val('ed-media-url').trim();
    if (val('ed-media-caption') !== undefined) draft.mediaCaption = val('ed-media-caption').trim();
    if (val('ed-media-start') !== undefined) draft.mediaStartSec = Math.max(0, Number(val('ed-media-start')) || 0);

    if (draft.type === 'mc') {
      if (!Array.isArray(draft.optionImages)) draft.optionImages = ['', '', '', ''];
      for (let i = 0; i < 4; i++) {
        if (val(`ed-opt-${i}`) !== undefined) draft.options[i] = val(`ed-opt-${i}`).trim();
        const imgUrlInput = val(`ed-opt-img-${i}`);
        if (imgUrlInput !== undefined && imgUrlInput.trim()) {
          draft.optionImages[i] = imgUrlInput.trim();
        }
      }
      const ltr = ['A', 'B', 'C', 'D'][draft.correctIndex] || 'A';
      const txt = draft.options[draft.correctIndex];
      draft.correctDisplay = txt ? `${ltr} · ${txt}` : `Foto ${ltr}`;
    } else if (draft.type === 'open') {
      if (val('ed-open-answers') !== undefined) {
        draft.acceptedAnswers = val('ed-open-answers').split(',').map((s) => s.trim()).filter(Boolean);
        draft.correctDisplay = draft.acceptedAnswers[0] || '';
      }
    } else if (draft.type === 'approx') {
      if (val('ed-approx-num') !== undefined) draft.correctNumber = Number(val('ed-approx-num')) || 0;
      if (val('ed-approx-unit') !== undefined) draft.unit = val('ed-approx-unit').trim();
      if (val('ed-approx-min') !== undefined) draft.min = Number(val('ed-approx-min')) || 0;
      if (val('ed-approx-max') !== undefined) draft.max = Number(val('ed-approx-max')) || 100;
      draft.correctDisplay = `${draft.correctNumber}${draft.unit ? ' ' + draft.unit : ''}`;
    }
  }

  function saveCurrentDraft(questions) {
    syncDraftFromDOM();
    if (!draft.text) {
      return { ok: false, error: 'Vul eerst een vraagtekst in!' };
    }
    if (draft.type === 'mc') {
      const filledCount = [0, 1, 2, 3].filter((i) => Boolean(draft.options[i] || (draft.optionImages && draft.optionImages[i]))).length;
      if (filledCount < 2) {
        return { ok: false, error: 'Vul minstens 2 antwoordopties (tekst of foto) in bij Multiple Choice.' };
      }
    }
    if (draft.type === 'open' && (!draft.acceptedAnswers || draft.acceptedAnswers.length === 0)) {
      return { ok: false, error: 'Vul minstens één goed antwoord in.' };
    }

    const toSave = clone(draft);
    if (toSave.mediaType && !toSave.mediaCaption) {
      toSave.mediaCaption = toSave.mediaType === 'photo' ? 'Foto-vraag' : 'Video-vraag';
    }

    const nextList = clone(questions);
    const existingIdx = nextList.findIndex((x) => x.id === toSave.id);
    if (existingIdx >= 0) {
      nextList[existingIdx] = toSave;
    } else {
      nextList.push(toSave);
    }
    selectedId = toSave.id;
    draft = normalizeDraft(toSave);
    window.KerstSync.saveQuestions(nextList);
    return { ok: true, list: nextList };
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  return {
    render,
    selectQuestion,
    startNewQuestion,
    syncDraftFromDOM,
    saveCurrentDraft,
    compressImageFile,
    parseYouTubeEmbed,
    getDraft: () => draft,
    setDraftProp: (k, v) => { if (draft) draft[k] = v; },
    clearSelection: () => { selectedId = null; draft = null; }
  };
})();
