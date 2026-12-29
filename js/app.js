/**
 * app.js - 奇門星語・無邊框 WebGL Live2D 關節角色 Demo 主控制器 (v1.2.0)
 * - 角色無邊框置中，透過持久 WebGL 骨架網格執行肢體、呼吸、點頭與髮絲微動
 * - 切換幕次時零重建、零閃爍（本卦評價與符陣只渲染一次，僅平滑更新亮燈狀態）
 * - 已移除語音朗讀（TTS）與自動播放，介面極簡清晰
 */

import { castQimenFromDate } from './qimen-engine.js';
import { downloadRecordIcs } from './ics-export.js';
import { VoiceInput } from './voice-input.js';
import {
  CARD_BACK_URL,
  getActiveCharacter,
  getThemeForVerdict,
  setRuntimeCharacterMeta,
  setRuntimeMoodAsset,
  resetRuntimeCharacter
} from './character-config.js';
import { createWatercolorParticles } from './particles.js';
import { DemoStore } from './demo-store.js';
import { buildGentleReadingScript, buildPalaceWhisper, buildReverseReviewScript } from './dialogue-engine.js';
import { createLive2DCharacterRig } from './live2d-rig.js';

const LUOSHU_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMarkdown(md = '') {
  if (window.marked && typeof window.marked.parse === 'function') {
    return window.marked.parse(String(md || ''));
  }
  return `<p>${esc(md).replace(/\n/g, '<br>')}</p>`;
}

function toast(msg, ms = 2400) {
  const area = $('#toast-area');
  if (!area) return;
  const el = document.createElement('div');
  el.className = 'toast-msg';
  el.textContent = msg;
  area.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function todayLocalIsoMinute() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const state = {
  db: DemoStore.load(),
  activeView: 'cast',
  currentChart: null,
  currentReading: null,
  currentDraftMeta: null,
  savedRecordId: null,
  castFlipped: false,
  sceneIndex: 0,
  currentMood: 'calm',
  isTyping: false,
  typeTimer: null,
  deckFilter: 'ALL',
  activeReviewId: null,
  revScript: null,
  revSceneIdx: 0,
  editingPalaceNum: null,
  reportTarget: null,
  tipsExpanded: false,
  renderedVerdictKey: '',
  renderedPalaceKey: '',
  renderedRevPalaceKey: ''
};

let particleSystem = null;
const rigs = {
  cast: null,
  stage: null,
  review: null
};

// ---------- 持久無邊框 WebGL Live2D 角色實例管理 ----------
function ensureRig(slotKey, selector, maxHeight = 450) {
  const char = getActiveCharacter();
  const mood = slotKey === 'stage' ? state.currentMood : 'calm';
  const src = char.assets[mood] || char.assets.calm;
  const mediaType = char.mediaTypes?.[mood] || 'image';

  if (!rigs[slotKey]) {
    rigs[slotKey] = createLive2DCharacterRig($(selector), {
      initialSrc: src,
      mediaType,
      maxHeight
    });
  }
  return rigs[slotKey];
}

function setRigMood(slotKey, moodKey, verdict = '') {
  const char = getActiveCharacter();
  const src = char.assets[moodKey] || char.assets.calm;
  const mediaType = char.mediaTypes?.[moodKey] || 'image';

  if (slotKey === 'stage') {
    state.currentMood = moodKey;
    const badge = $('#stage-mood-badge');
    if (badge) badge.textContent = char.moodLabels?.[moodKey] || '澄靜傾聽';
    const root = document.documentElement;
    if (verdict) {
      const theme = getThemeForVerdict(verdict);
      root.style.setProperty('--mood-glow', theme.glow.replace(/0\.\d+\)/, '0.24)'));
      if (particleSystem) particleSystem.setMood(theme.key === 'daji' ? 'daji' : moodKey);
    } else {
      const glowMap = {
        calm: 'rgba(126, 181, 166, 0.24)',
        joy: 'rgba(232, 185, 88, 0.26)',
        thoughtful: 'rgba(126, 158, 190, 0.24)'
      };
      root.style.setProperty('--mood-glow', glowMap[moodKey] || glowMap.calm);
      if (particleSystem) particleSystem.setMood(moodKey);
    }
  }

  const rig = rigs[slotKey];
  if (rig) rig.setAsset(src, mediaType);
}

function refreshAllCharLabels() {
  const char = getActiveCharacter();
  $$('.js-char-name').forEach((el) => { el.textContent = char.name; });
  $$('.js-char-seal').forEach((el) => { el.textContent = char.sealText; });
  const enterBtn = $('#btn-enter-stage');
  if (enterBtn) enterBtn.textContent = `請${char.name}為我解盤`;

  if (rigs.cast) setRigMood('cast', 'calm');
  if (rigs.stage) setRigMood('stage', state.currentMood);
  if (rigs.review) setRigMood('review', 'calm');
}

// ---------- 打字機輸出（連動頭部微幅點頭韻律） ----------
function stopTyping() {
  if (state.typeTimer) {
    clearInterval(state.typeTimer);
    state.typeTimer = null;
  }
  state.isTyping = false;
  if (rigs.stage) rigs.stage.setSpeaking(false);
  if (rigs.review) rigs.review.setSpeaking(false);
}

function typeDialogueText(el, fullText) {
  stopTyping();
  el.textContent = '';
  const chars = Array.from(String(fullText || ''));
  let i = 0;
  state.isTyping = true;
  if (el.id === 'avg-speaker-text' && rigs.stage) rigs.stage.setSpeaking(true);
  if (el.id === 'rev-mentor-text' && rigs.review) rigs.review.setSpeaking(true);
  state.typeTimer = setInterval(() => {
    i += 1;
    el.textContent = chars.slice(0, i).join('');
    if (i >= chars.length) {
      stopTyping();
    }
  }, 26);
}

// ---------- 視圖切換 ----------
function switchView(name) {
  state.activeView = name;
  stopTyping();

  $$('.view-section').forEach((s) => s.classList.add('hidden'));
  $(`#view-${name}`)?.classList.remove('hidden');
  $$('[data-nav]').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === name);
  });

  if (name === 'cast') {
    ensureRig('cast', '#cast-mentor-slot', 450);
  } else if (name === 'stage') {
    ensureRig('stage', '#stage-mentor-slot', 450);
    if (!state.currentReading) {
      const firstRec = state.db.records[0];
      if (firstRec) loadRecordIntoStage(firstRec);
      else performCastFlip({ silent: true });
    }
  } else if (name === 'deck') {
    $('#deck-list-pane').classList.remove('hidden');
    $('#deck-review-pane').classList.add('hidden');
    renderDeckList();
  } else if (name === 'mantras') {
    renderMantrasGrid();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- 九宮 3D 翻牌符陣（支援局部 class-only 高亮更新，零閃爍） ----------
function flagClass(f) {
  if (f === '日干') return 'flag-day';
  if (f === '時干') return 'flag-hour';
  if (f === '馬星') return 'flag-ma';
  return 'flag-warn';
}

function renderPalaceGrid3D(selector, palaces, { flipped = false, highlightList = [], onClickPalace = null } = {}) {
  const grid = $(selector);
  if (!grid) return;

  grid.innerHTML = LUOSHU_ORDER.map((num) => {
    const p = palaces?.[String(num)] || { palace: num, name: `第${num}宮`, tianGan: '', diGan: '', star: '', door: '', god: '', flags: [] };
    const isCenter = num === 5;
    const isHighlighted = highlightList.includes(num);
    const flagsHtml = (p.flags || []).slice(0, 3).map((f) => `<span class="palace-flag ${flagClass(f)}">${esc(f)}</span>`).join('');
    return `
      <div class="palace-card-3d ${flipped ? 'flipped' : ''} ${isHighlighted ? 'palace-speaking' : ''}" data-palace-num="${num}">
        <div class="palace-card-inner">
          <div class="palace-face palace-back">
            <img src="${CARD_BACK_URL}" alt="符卡背面" loading="eager" />
          </div>
          <div class="palace-face palace-front ${isCenter ? 'center-palace' : ''}">
            <div class="flex items-center justify-between gap-1 text-[10px]">
              <span class="font-serif-tc font-bold text-[#3f515b]">${esc(String(p.name || `第${num}宮`).slice(0, 3))}</span>
              <span class="text-[#9e6c20] font-bold truncate">${esc(p.god || '')}</span>
            </div>
            <div class="flex items-center justify-between gap-1 my-auto">
              <div class="min-w-0">
                <div class="text-[11px] sm:text-xs font-bold text-[#203038] truncate">${esc(p.star || '中宮')}</div>
                <div class="text-[11px] sm:text-xs font-bold text-[#2c6d5c] truncate">${esc(p.door || (isCenter ? '寄坤二' : ''))}</div>
              </div>
              <div class="text-right shrink-0 leading-tight">
                <div class="text-sm sm:text-base font-serif-tc font-bold text-[#9c3a2f]">${esc(p.tianGan || '')}</div>
                <div class="text-[10px] text-[#5c6d75]">${esc(p.diGan || '')}</div>
              </div>
            </div>
            <div class="flex flex-wrap gap-0.5 min-h-[12px]">${flagsHtml}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  $$('.palace-card-3d', grid).forEach((cardEl) => {
    cardEl.onclick = () => {
      const pNum = Number(cardEl.dataset.palaceNum);
      if (onClickPalace && palaces?.[String(pNum)]) {
        onClickPalace(palaces[String(pNum)]);
      }
    };
  });
}

function updatePalaceHighlights(selector, highlightList = []) {
  $$(`${selector} .palace-card-3d`).forEach((cardEl) => {
    const num = Number(cardEl.dataset.palaceNum);
    cardEl.classList.toggle('palace-speaking', highlightList.includes(num));
  });
}

function animateFlipSequence(selector) {
  const cards = $$(`${selector} .palace-card-3d`);
  cards.forEach((c) => c.classList.remove('flipped'));
  requestAnimationFrame(() => {
    cards.forEach((card, idx) => {
      setTimeout(() => card.classList.add('flipped'), 100 + idx * 75);
    });
  });
}

// ---------- VIEW 1: 起局 ----------
function performCastFlip({ silent = false } = {}) {
  const dtVal = $('#input-cast-time').value;
  const dateObj = dtVal ? new Date(dtVal) : new Date();
  if (isNaN(dateObj.getTime())) {
    toast('請選擇有效的日期與時間');
    return;
  }

  let chart;
  try {
    chart = castQimenFromDate(dateObj);
  } catch (err) {
    toast('排盤失敗：' + err.message, 3600);
    return;
  }

  state.currentChart = chart;
  state.currentDraftMeta = {
    title: $('#input-q-title').value.trim() || '此刻心頭最掛心的事',
    category: $('#input-q-cat').value,
    detail: $('#input-q-detail').value.trim(),
    divination_time: dtVal || todayLocalIsoMinute()
  };
  state.savedRecordId = null;
  state.castFlipped = true;

  $('#cast-ganzhi-label').textContent = chart.ganzhi_info;
  $('#cast-zhifu-label').textContent = `值符：${chart.zhifu_zhishi?.split('/')[0]?.trim() || ''}｜值使：${chart.zhifu_zhishi?.split('/')[1]?.trim() || ''}`;
  $('#btn-reflip-all').classList.remove('hidden');
  $('#cast-cta-wrap').classList.remove('hidden');

  renderPalaceGrid3D('#cast-palace-grid', chart.palaces, {
    flipped: false,
    onClickPalace: (palace) => openPalaceEditor(palace)
  });
  animateFlipSequence('#cast-palace-grid');

  if (!silent) toast('九宮符陣已翻開');
}

function openPalaceEditor(palace) {
  state.editingPalaceNum = palace.palace;
  $('#mp-title').textContent = `微調 ${palace.name}`;
  $('#mp-tian').value = palace.tianGan || '';
  $('#mp-di').value = palace.diGan || '';
  $('#mp-star').value = palace.star || '';
  $('#mp-door').value = palace.door || '';
  $('#mp-god').value = palace.god || '';
  $('#modal-palace').classList.remove('hidden');
}

// ---------- VIEW 2: 解盤舞台（零閃爍單次渲染評價與符陣） ----------
function enterReadingStage() {
  if (!state.currentChart) performCastFlip({ silent: true });
  if (!state.currentChart) return;

  const meta = {
    title: $('#input-q-title').value.trim() || state.currentDraftMeta?.title || '此刻心頭最掛心的事',
    category: $('#input-q-cat').value || state.currentDraftMeta?.category || '生活方向',
    detail: $('#input-q-detail').value.trim(),
    divination_time: $('#input-cast-time').value || todayLocalIsoMinute()
  };
  state.currentDraftMeta = meta;
  state.currentReading = buildGentleReadingScript(state.currentChart, meta);
  state.sceneIndex = 0;
  state.savedRecordId = null;
  state.tipsExpanded = false;
  state.renderedVerdictKey = '';
  state.renderedPalaceKey = '';

  $('#stage-q-title').textContent = meta.title;
  $('#stage-cat-pill').textContent = meta.category;
  $('#stage-ganzhi-mini').textContent = state.currentChart.ganzhi_info;

  switchView('stage');
  renderStageScene(0);
}

function loadRecordIntoStage(rec) {
  state.currentChart = {
    palaces: rec.palaces,
    ganzhi_info: rec.ganzhi_info,
    zhifu_zhishi: rec.zhifu_zhishi
  };
  state.currentDraftMeta = {
    title: rec.question_title,
    category: rec.category,
    detail: rec.question_detail,
    divination_time: rec.divination_time
  };
  state.savedRecordId = rec.record_id;
  state.currentReading = buildGentleReadingScript(state.currentChart, state.currentDraftMeta);
  state.sceneIndex = 0;
  state.tipsExpanded = false;
  state.renderedVerdictKey = '';
  state.renderedPalaceKey = '';

  $('#stage-q-title').textContent = rec.question_title;
  $('#stage-cat-pill').textContent = rec.category;
  $('#stage-ganzhi-mini').textContent = rec.ganzhi_info;
  renderStageScene(0);
}

function ensureVerdictCardRendered(reading) {
  const key = `${state.currentDraftMeta?.title || ''}|${reading.verdict_level}|${reading.predicted_timing_date}`;
  if (state.renderedVerdictKey === key && $('#stage-verdict-box').children.length) {
    return;
  }
  state.renderedVerdictKey = key;

  const theme = getThemeForVerdict(reading.verdict_level);
  const tipsScene = reading.scenes.find((s) => s.popupType === 'tips');
  const tips = tipsScene?.popupData?.tips || [];

  $('#stage-verdict-box').innerHTML = `
    <div class="guofeng-panel rounded-2xl p-4 sm:p-5 space-y-3" style="border-color:${theme.border};">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="cinnabar-seal w-11 h-11 rounded-xl text-sm shrink-0">${esc(theme.seal)}</div>
          <div class="min-w-0">
            <div class="text-[11px] text-amber-100/65">本卦的評價</div>
            <div class="font-serif-tc text-lg font-bold text-amber-100">${esc(reading.verdict_level)}</div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0 text-xs">
          <button id="btn-verdict-ics" type="button" class="btn-ink px-3 py-1.5 rounded-lg">加入行事曆</button>
          ${tips.length ? `<button id="btn-toggle-tips" type="button" class="btn-ink px-3 py-1.5 rounded-lg">查看錦囊</button>` : ''}
        </div>
      </div>

      <p class="text-xs sm:text-sm text-amber-50/85 leading-relaxed border-t border-amber-200/12 pt-2.5">
        ${esc(reading.summary || '')}
      </p>

      <div class="text-[11px] text-amber-200/80">
        推估應期：${esc(reading.predicted_timing || '氣場轉換前後')}
      </div>

      <div id="stage-tips-slot" class="hidden grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
        ${tips.map((t, i) => `
          <div class="tip-card space-y-1">
            <div class="text-[10px] font-bold text-[#9c3a2f]">錦囊 ${i + 1}</div>
            <div class="font-serif-tc text-xs sm:text-sm font-bold text-[#1f2e36]">${esc(t.title)}</div>
            <p class="text-[11px] leading-relaxed text-[#42525b]">${esc(t.body)}</p>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  $('#btn-verdict-ics')?.addEventListener('click', () => {
    downloadRecordIcs({
      record: {
        record_id: state.savedRecordId || 'DEMO',
        question_title: state.currentDraftMeta?.title || '奇門星語問事',
        category: state.currentDraftMeta?.category || '',
        ganzhi_info: state.currentChart?.ganzhi_info || '',
        zhifu_zhishi: state.currentChart?.zhifu_zhishi || '',
        key_symbols: reading.key_symbols || '',
        predicted_timing: reading.predicted_timing || '',
        ai_summary: reading.summary || ''
      },
      dateStr: reading.predicted_timing_date,
      label: '應期檢核'
    });
    toast('已下載行事曆檔 (.ics)');
  });

  $('#btn-toggle-tips')?.addEventListener('click', () => {
    state.tipsExpanded = !state.tipsExpanded;
    syncTipsVisibility(reading.scenes[state.sceneIndex]);
  });
}

function syncTipsVisibility(scene) {
  const show = state.tipsExpanded || scene?.popupType === 'tips';
  const tipsSlot = $('#stage-tips-slot');
  const toggleBtn = $('#btn-toggle-tips');
  if (tipsSlot) tipsSlot.classList.toggle('hidden', !show);
  if (toggleBtn) toggleBtn.textContent = show ? '收起錦囊' : '查看錦囊';
}

function ensureStagePalaceGrid(highlightList = []) {
  const key = `${state.currentChart?.ganzhi_info || ''}`;
  if (state.renderedPalaceKey !== key || !$('#stage-palace-grid').children.length) {
    state.renderedPalaceKey = key;
    renderPalaceGrid3D('#stage-palace-grid', state.currentChart?.palaces || {}, {
      flipped: true,
      highlightList,
      onClickPalace: (palace) => {
        updatePalaceHighlights('#stage-palace-grid', [palace.palace]);
        typeDialogueText($('#avg-speaker-text'), buildPalaceWhisper(palace));
      }
    });
  } else {
    updatePalaceHighlights('#stage-palace-grid', highlightList);
  }
}

function renderStageScene(idx) {
  const reading = state.currentReading;
  if (!reading || !reading.scenes?.length) return;
  const clamped = Math.max(0, Math.min(reading.scenes.length - 1, idx));
  state.sceneIndex = clamped;
  const scene = reading.scenes[clamped];

  ensureRig('stage', '#stage-mentor-slot', 450);
  $('#stage-scene-label').textContent = scene.title;

  // 平滑 WebGL 交叉淡化情緒（不重建 DOM、不閃爍）
  setRigMood('stage', scene.mood, clamped === 0 ? reading.verdict_level : '');

  // 評價卡與符陣只建立一次，切換幕次只更新 class，徹底消除閃爍
  ensureVerdictCardRendered(reading);
  syncTipsVisibility(scene);
  ensureStagePalaceGrid(scene.highlightPalaces || []);

  // 進度點
  $('#stage-progress-dots').innerHTML = reading.scenes.map((_, i) => `
    <span class="inline-block h-1.5 rounded-full transition-all duration-300 ${i === clamped ? 'w-5 bg-amber-300' : (i < clamped ? 'w-2 bg-amber-300/60' : 'w-2 bg-slate-500/45')}"></span>
  `).join('');

  const isLast = clamped === reading.scenes.length - 1;
  $('#btn-scene-prev').disabled = clamped === 0;
  $('#btn-scene-prev').style.opacity = clamped === 0 ? '0.45' : '1';
  $('#btn-scene-next-label').textContent = isLast ? '重頭再聽' : '下一幕';
  $('#stage-final-actions').classList.toggle('hidden', !isLast);

  typeDialogueText($('#avg-speaker-text'), scene.speakerLine);
}

function saveCurrentReadingToDeck() {
  if (state.savedRecordId) {
    toast('已收錄在卡冊中');
    return state.savedRecordId;
  }
  if (!state.currentChart || !state.currentReading) {
    toast('請先起局解盤');
    return null;
  }
  const newId = `DC-${Date.now().toString().slice(-6)}`;
  const rec = {
    record_id: newId,
    created_at: new Date().toISOString(),
    divination_time: state.currentDraftMeta?.divination_time || todayLocalIsoMinute(),
    category: state.currentDraftMeta?.category || '生活方向',
    question_title: state.currentDraftMeta?.title || '未命名星語',
    question_detail: state.currentDraftMeta?.detail || '',
    ganzhi_info: state.currentChart.ganzhi_info || '',
    zhifu_zhishi: state.currentChart.zhifu_zhishi || '',
    palaces: state.currentChart.palaces || {},
    key_symbols: state.currentReading.key_symbols || '',
    verdict_level: state.currentReading.verdict_level || '順利進取',
    summary: state.currentReading.summary || '',
    predicted_timing: state.currentReading.predicted_timing || '',
    predicted_timing_date: state.currentReading.predicted_timing_date || '',
    full_report_md: state.currentReading.full_report_md || '',
    status: '進行中',
    next_remind_date: state.currentReading.predicted_timing_date || '',
    event_role: '尚未定論',
    actual_outcome: '',
    accuracy_rating: '未填寫',
    actual_timing: '',
    review_reflection: '',
    ai_reverse_review: ''
  };
  state.db = DemoStore.addRecord(rec);
  state.savedRecordId = newId;
  updateDueChip();
  toast('已收錄至命運卡冊');
  return newId;
}

// ---------- 完整報告彈窗 ----------
function openReportModal(data) {
  state.reportTarget = data;
  const theme = getThemeForVerdict(data.verdict_level);
  $('#rep-verdict-seal').textContent = theme.seal;
  $('#rep-cat').textContent = data.category || '';
  $('#rep-title').textContent = data.question_title || '奇門星語報告';
  $('#rep-meta').textContent = `${data.ganzhi_info || ''}｜${data.zhifu_zhishi || ''}`;
  $('#rep-body').innerHTML = renderMarkdown(data.full_report_md || '');
  $('#modal-report').classList.remove('hidden');
}

// ---------- VIEW 3: 卡冊與覆盤 ----------
function updateDueChip() {
  const today = new Date().toISOString().slice(0, 10);
  const dueCount = state.db.records.filter((r) => r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today).length;
  const chip = $('#cast-due-chip');
  if (!chip) return;
  if (dueCount > 0) {
    chip.textContent = `${dueCount} 張待覆盤`;
    chip.classList.remove('hidden');
  } else {
    chip.classList.add('hidden');
  }
}

function renderDeckList() {
  const grid = $('#deck-cards-grid');
  if (!grid) return;

  const today = new Date().toISOString().slice(0, 10);
  const filtered = state.db.records.filter((r) => {
    if (state.deckFilter === 'ALL') return true;
    if (state.deckFilter === 'PIVOT') return r.event_role === '階段過程與轉折鋪墊';
    return r.status === state.deckFilter;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-amber-100/60 guofeng-panel rounded-2xl text-sm">暫無紀錄</div>`;
    return;
  }

  grid.innerHTML = filtered.map((r) => {
    const theme = getThemeForVerdict(r.verdict_level);
    const logsCount = state.db.logs.filter((l) => l.record_id === r.record_id).length;
    const isDue = r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today;

    return `
      <article class="destiny-deck-card guofeng-panel p-4 flex flex-col justify-between gap-3 cursor-pointer" data-open-review="${esc(r.record_id)}" style="border-color:${theme.border};">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span class="cinnabar-seal text-[10px] px-2 py-0.5 rounded">${esc(theme.seal)}</span>
              <span class="text-[11px] text-amber-100/75">${esc(r.category)}</span>
            </div>
            <span class="text-[10px] ${isDue ? 'text-rose-300' : 'text-emerald-200/75'}">${isDue ? '待追蹤' : esc(r.status)}</span>
          </div>
          <h3 class="font-serif-tc text-base font-bold text-amber-50 leading-snug">${esc(r.question_title)}</h3>
          <p class="text-xs text-slate-200/75 line-clamp-2 leading-relaxed">${esc(r.summary || '')}</p>
        </div>

        <div class="pt-2 border-t border-amber-200/12 flex items-center justify-between text-[11px] text-amber-100/60">
          <span>${esc(String(r.divination_time || '').slice(0, 10))}</span>
          <span>${logsCount} 節點 · 覆盤</span>
        </div>
      </article>
    `;
  }).join('');

  $$('[data-open-review]', grid).forEach((el) => {
    el.onclick = () => openReviewJourney(el.dataset.openReview);
  });
}

function renderReviewTimeline(recordId) {
  const listEl = $('#rev-timeline-list');
  const logs = state.db.logs.filter((l) => l.record_id === recordId);
  if (!logs.length) {
    listEl.innerHTML = `<p class="text-xs text-slate-300/65 py-1">尚未新增過程節點。</p>`;
    return;
  }
  listEl.innerHTML = logs.map((l) => `
    <div class="rounded-xl p-3 border border-amber-200/18 bg-black/20 space-y-1">
      <div class="flex items-center justify-between text-[11px]">
        <span class="font-bold text-amber-200">${esc(l.log_type)}</span>
        <span class="text-slate-300/65">${esc(l.log_date || '')}</span>
      </div>
      <p class="text-xs text-amber-50/90 leading-relaxed">${esc(l.content)}</p>
      ${l.matched_symbols ? `<div class="text-[10px] text-emerald-200/75">符號：${esc(l.matched_symbols)}</div>` : ''}
    </div>
  `).join('');
}

function openReviewJourney(recordId) {
  const rec = state.db.records.find((r) => r.record_id === recordId);
  if (!rec) return;
  state.activeReviewId = recordId;
  state.revScript = null;
  state.revSceneIdx = 0;

  $('#deck-list-pane').classList.add('hidden');
  $('#deck-review-pane').classList.remove('hidden');

  const theme = getThemeForVerdict(rec.verdict_level);
  $('#rev-cat-tag').textContent = rec.category;
  $('#rev-verdict-seal').textContent = theme.seal;
  $('#rev-date-label').textContent = `${String(rec.divination_time || '').replace('T', ' ')}`;
  $('#rev-title').textContent = rec.question_title;
  $('#rev-summary').textContent = rec.summary || '';

  $('#rev-status').value = rec.status || '進行中';
  $('#rev-role').value = rec.event_role || '尚未定論';
  $('#rev-accuracy').value = rec.accuracy_rating || '未填寫';
  $('#rev-outcome').value = rec.actual_outcome || '';

  $('#rev-dialogue-nav').classList.add('hidden');
  $('#rev-mint-box').classList.add('hidden');
  $('#rev-step-badge').textContent = '覆盤中';

  ensureRig('review', '#review-mentor-slot', 360);
  setRigMood('review', theme.mood);
  if (state.renderedRevPalaceKey !== rec.record_id) {
    state.renderedRevPalaceKey = rec.record_id;
    renderPalaceGrid3D('#rev-palace-grid', rec.palaces || {}, { flipped: true });
  } else {
    updatePalaceHighlights('#rev-palace-grid', []);
  }
  renderReviewTimeline(recordId);

  const introText = rec.ai_reverse_review
    ? `我們曾回看這張卡：「${rec.ai_reverse_review}」`
    : `歡迎回到「${rec.question_title}」。寫下後來的發展，我陪你一起對照當時的伏筆。`;
  typeDialogueText($('#rev-mentor-text'), introText);
}

function playRevScene(idx) {
  if (!state.revScript?.scenes?.length) return;
  const clamped = Math.max(0, Math.min(state.revScript.scenes.length - 1, idx));
  state.revSceneIdx = clamped;
  const sc = state.revScript.scenes[clamped];

  $('#rev-step-badge').textContent = sc.title;
  setRigMood('review', sc.mood);
  updatePalaceHighlights('#rev-palace-grid', sc.highlightPalaces || []);
  typeDialogueText($('#rev-mentor-text'), sc.speakerLine);

  const isLast = clamped === state.revScript.scenes.length - 1;
  $('#rev-dialogue-progress').textContent = `${clamped + 1} / ${state.revScript.scenes.length}`;
  $('#rev-dialogue-nav').classList.toggle('hidden', isLast);
  $('#rev-mint-box').classList.toggle('hidden', !isLast);
  if (isLast) {
    $('#rev-mint-text').textContent = state.revScript.extracted_mantra;
  }
}

// ---------- VIEW 4: 心法牌組 ----------
function renderMantrasGrid() {
  const grid = $('#mantras-cards-grid');
  if (!grid) return;
  const list = state.db.mantras || [];
  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-amber-100/60 guofeng-panel rounded-2xl text-sm">尚無收藏的心法卡</div>`;
    return;
  }
  grid.innerHTML = list.map((m) => `
    <article class="gold-mantra-card flex flex-col justify-between gap-3">
      <div class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="cinnabar-seal text-[10px] px-2 py-0.5 rounded">${esc(m.tag || '心法')}</span>
          <button data-del-mantra="${esc(m.id)}" class="text-xs text-amber-100/50 hover:text-rose-300" title="移除">&times;</button>
        </div>
        <p class="font-serif-tc text-sm sm:text-[15px] leading-relaxed text-amber-50">${esc(m.text)}</p>
      </div>
      <div class="pt-2 border-t border-amber-200/15 flex items-center justify-between text-[10px] text-amber-200/65">
        <span class="truncate">${esc(m.source_title || '個人體悟')}</span>
        <span class="shrink-0">${esc(m.created_at || '')}</span>
      </div>
    </article>
  `).join('');

  $$('[data-del-mantra]', grid).forEach((btn) => {
    btn.onclick = () => {
      state.db = DemoStore.deleteMantra(btn.dataset.delMantra);
      renderMantrasGrid();
      toast('已移除心法卡');
    };
  });
}

// ---------- 語音輸入綁定 ----------
function bindVoiceButtons() {
  $$('.voice-btn').forEach((btn) => {
    btn.onclick = () => {
      const target = document.getElementById(btn.dataset.voiceTarget);
      VoiceInput.toggle(target, btn, {
        onStatus: (st) => {
          if (st === 'listening') toast('請開始說話（再點一次停止）', 2000);
        },
        onError: (msg) => toast(msg, 3600)
      });
    };
  });
}

// ---------- 初始化 ----------
function init() {
  particleSystem = createWatercolorParticles($('#bg-particles'));
  $('#input-cast-time').value = todayLocalIsoMinute();
  updateDueChip();
  refreshAllCharLabels();
  ensureRig('cast', '#cast-mentor-slot', 450);

  renderPalaceGrid3D('#cast-palace-grid', {}, { flipped: false });

  $$('[data-nav]').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.nav);
  });
  $('#cast-due-chip').onclick = () => {
    state.deckFilter = '進行中';
    switchView('deck');
  };

  $('#btn-set-now').onclick = () => {
    $('#input-cast-time').value = todayLocalIsoMinute();
    if (state.castFlipped) performCastFlip();
  };
  $('#btn-cast-flip').onclick = () => performCastFlip();
  $('#btn-reflip-all').onclick = () => animateFlipSequence('#cast-palace-grid');
  $('#btn-enter-stage').onclick = () => enterReadingStage();

  $('#btn-save-palace').onclick = () => {
    const n = String(state.editingPalaceNum || '');
    if (!n || !state.currentChart?.palaces?.[n]) return;
    state.currentChart.palaces[n] = {
      ...state.currentChart.palaces[n],
      tianGan: $('#mp-tian').value.trim(),
      diGan: $('#mp-di').value.trim(),
      star: $('#mp-star').value,
      door: $('#mp-door').value,
      god: $('#mp-god').value
    };
    renderPalaceGrid3D('#cast-palace-grid', state.currentChart.palaces, {
      flipped: true,
      onClickPalace: (palace) => openPalaceEditor(palace)
    });
    $('#modal-palace').classList.add('hidden');
    toast(`已更新 ${state.currentChart.palaces[n].name}`);
  };

  const advanceScene = () => {
    if (!state.currentReading) return;
    if (state.isTyping) {
      stopTyping();
      $('#avg-speaker-text').textContent = state.currentReading.scenes[state.sceneIndex].speakerLine;
      return;
    }
    const nextIdx = state.sceneIndex + 1;
    renderStageScene(nextIdx < state.currentReading.scenes.length ? nextIdx : 0);
  };

  $('#avg-dialogue-box').onclick = (e) => {
    if (e.target.closest('#dialogue-nav-stop') || e.target.closest('#stage-final-actions')) return;
    advanceScene();
  };
  $('#btn-scene-next').onclick = () => advanceScene();
  $('#btn-scene-prev').onclick = () => {
    if (state.sceneIndex > 0) renderStageScene(state.sceneIndex - 1);
  };

  $('#btn-save-to-deck').onclick = () => saveCurrentReadingToDeck();
  $('#btn-go-review-now').onclick = () => {
    const id = saveCurrentReadingToDeck();
    if (id) {
      switchView('deck');
      openReviewJourney(id);
    }
  };

  const showCurrentFullReport = () => {
    if (!state.currentReading) return;
    openReportModal({
      record_id: state.savedRecordId || 'DEMO',
      question_title: state.currentDraftMeta?.title || '奇門星語解盤',
      category: state.currentDraftMeta?.category || '',
      ganzhi_info: state.currentChart?.ganzhi_info || '',
      zhifu_zhishi: state.currentChart?.zhifu_zhishi || '',
      verdict_level: state.currentReading.verdict_level,
      predicted_timing_date: state.currentReading.predicted_timing_date,
      predicted_timing: state.currentReading.predicted_timing,
      full_report_md: state.currentReading.full_report_md
    });
  };
  $('#btn-open-full-report').onclick = showCurrentFullReport;
  $('#btn-final-full-report').onclick = showCurrentFullReport;

  $('#btn-rep-ics').onclick = () => {
    if (!state.reportTarget) return;
    downloadRecordIcs({
      record: state.reportTarget,
      dateStr: state.reportTarget.predicted_timing_date || state.reportTarget.next_remind_date,
      label: '應期檢核'
    });
    toast('已下載行事曆檔 (.ics)');
  };

  $$('[data-deck-filter]').forEach((btn) => {
    btn.onclick = () => {
      state.deckFilter = btn.dataset.deckFilter;
      $$('[data-deck-filter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.classList.toggle('btn-ink', !active);
      });
      renderDeckList();
    };
  });

  $('#btn-back-deck').onclick = () => {
    stopTyping();
    $('#deck-review-pane').classList.add('hidden');
    $('#deck-list-pane').classList.remove('hidden');
    renderDeckList();
  };
  $('#btn-review-open-report').onclick = () => {
    const rec = state.db.records.find((r) => r.record_id === state.activeReviewId);
    if (rec) openReportModal(rec);
  };
  $('#btn-review-ics').onclick = () => {
    const rec = state.db.records.find((r) => r.record_id === state.activeReviewId);
    if (!rec) return;
    downloadRecordIcs({ record: rec, dateStr: rec.next_remind_date || rec.predicted_timing_date, label: '覆盤回顧' });
    toast('已下載行事曆檔 (.ics)');
  };
  $('#btn-add-rev-log').onclick = () => {
    const content = $('#rev-log-content').value.trim();
    if (!content) return toast('請先輸入節點內容');
    state.db = DemoStore.addLog({
      log_id: `LOG-${Date.now().toString().slice(-6)}`,
      record_id: state.activeReviewId,
      log_date: new Date().toISOString().slice(0, 10),
      log_type: $('#rev-log-type').value,
      content,
      matched_symbols: $('#rev-log-symbols').value.trim()
    });
    $('#rev-log-content').value = '';
    $('#rev-log-symbols').value = '';
    renderReviewTimeline(state.activeReviewId);
    toast('已新增節點');
  };
  $('#btn-save-rev-outcome').onclick = () => {
    if (!state.activeReviewId) return;
    state.db = DemoStore.updateRecord(state.activeReviewId, {
      status: $('#rev-status').value,
      event_role: $('#rev-role').value,
      accuracy_rating: $('#rev-accuracy').value,
      actual_outcome: $('#rev-outcome').value.trim()
    });
    updateDueChip();
    toast('已儲存覆盤');
  };
  $('#btn-trigger-reverse').onclick = () => {
    if (!state.activeReviewId) return;
    state.db = DemoStore.updateRecord(state.activeReviewId, {
      status: $('#rev-status').value,
      event_role: $('#rev-role').value,
      accuracy_rating: $('#rev-accuracy').value,
      actual_outcome: $('#rev-outcome').value.trim()
    });
    const rec = state.db.records.find((r) => r.record_id === state.activeReviewId);
    const logs = state.db.logs.filter((l) => l.record_id === state.activeReviewId);
    state.revScript = buildReverseReviewScript(rec, logs);
    state.db = DemoStore.updateRecord(state.activeReviewId, {
      ai_reverse_review: state.revScript.ai_reverse_review
    });
    playRevScene(0);
  };
  $('#btn-rev-next-line').onclick = () => playRevScene(state.revSceneIdx + 1);
  $('#btn-mint-mantra').onclick = () => {
    if (!state.revScript?.extracted_mantra) return;
    const rec = state.db.records.find((r) => r.record_id === state.activeReviewId);
    state.db = DemoStore.addMantra({
      id: `MT-${Date.now().toString().slice(-6)}`,
      tag: rec?.category?.slice(0, 2) || '心法',
      text: state.revScript.extracted_mantra,
      source_title: rec?.question_title || '覆盤體悟',
      created_at: new Date().toISOString().slice(0, 10)
    });
    $('#rev-mint-box').classList.add('hidden');
    toast('已收進心法牌組');
  };
  $('#btn-delete-deck-card').onclick = () => {
    if (!state.activeReviewId) return;
    state.db = DemoStore.deleteRecord(state.activeReviewId);
    state.activeReviewId = null;
    updateDueChip();
    $('#deck-review-pane').classList.add('hidden');
    $('#deck-list-pane').classList.remove('hidden');
    renderDeckList();
    toast('已刪除');
  };

  $('#btn-add-mantra').onclick = () => {
    const text = $('#new-mantra-text').value.trim();
    if (!text) return toast('請輸入心法內容');
    state.db = DemoStore.addMantra({
      id: `MT-${Date.now().toString().slice(-6)}`,
      tag: $('#new-mantra-tag').value.trim() || '心法',
      text,
      source_title: '手動收藏',
      created_at: new Date().toISOString().slice(0, 10)
    });
    $('#new-mantra-text').value = '';
    $('#new-mantra-tag').value = '';
    renderMantrasGrid();
    toast('已新增心法卡');
  };
  $('#btn-reset-demo-data').onclick = () => {
    state.db = DemoStore.reset();
    updateDueChip();
    renderMantrasGrid();
    renderDeckList();
    toast('已還原示範資料');
  };

  $('#btn-open-swap').onclick = () => {
    const char = getActiveCharacter();
    $('#swap-char-name').value = char.name;
    $('#swap-char-title').value = char.title;
    $('#swap-char-seal').value = char.sealText;
    $('#modal-swap').classList.remove('hidden');
  };
  $$('[data-swap-mood]').forEach((input) => {
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const mood = input.dataset.swapMood;
      const res = setRuntimeMoodAsset(mood, file);
      if (res) {
        const label = res.mediaType === 'video' ? '循環影片' : '圖片';
        $(`#swap-status-${mood}`).textContent = `已套用 ${label}：${res.fileName}`;
        refreshAllCharLabels();
        toast(`已套用 ${mood} ${label}`);
      }
    };
  });
  $('#btn-apply-swap-meta').onclick = () => {
    setRuntimeCharacterMeta({
      name: $('#swap-char-name').value,
      title: $('#swap-char-title').value,
      sealText: $('#swap-char-seal').value
    });
    refreshAllCharLabels();
    $('#modal-swap').classList.add('hidden');
    toast('已套用角色設定');
  };
  $('#btn-reset-swap').onclick = () => {
    resetRuntimeCharacter();
    ['calm', 'joy', 'thoughtful'].forEach((m) => {
      $(`#swap-status-${m}`).textContent = '預設去背水彩立繪';
    });
    refreshAllCharLabels();
    toast('已還原預設角色');
  };

  $$('[data-close]').forEach((btn) => {
    btn.onclick = () => $(`#${btn.dataset.close}`)?.classList.add('hidden');
  });

  bindVoiceButtons();
}

init();
