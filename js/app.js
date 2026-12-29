/**
 * app.js - 奇門星語・新中式國風水彩 2D 動態卡片 Demo 主控制器
 * 完全獨立於舊版 qimen-web-app，使用本地 DemoStore (qimen_card_demo_v1)。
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
import { TtsEngine } from './tts-engine.js';
import { DemoStore } from './demo-store.js';
import { buildGentleReadingScript, buildPalaceWhisper, buildReverseReviewScript } from './dialogue-engine.js';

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

function toast(msg, ms = 2800) {
  const area = $('#toast-area');
  if (!area) return;
  const el = document.createElement('div');
  el.className = 'toast-msg';
  el.textContent = msg;
  area.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.25s ease';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 260);
  }, ms);
}

function todayLocalIsoMinute() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function baguaRingSvg() {
  return `
    <svg class="bagua-halo-ring" viewBox="0 0 360 360" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="180" cy="180" r="168" stroke="#f2cf84" stroke-width="1.1" stroke-dasharray="6 8" opacity="0.72"/>
      <circle cx="180" cy="180" r="154" stroke="#d9ad5b" stroke-width="1.5" opacity="0.82"/>
      <g stroke="#f2cf84" stroke-width="1.2" opacity="0.78">
        <line x1="180" y1="12" x2="180" y2="42"/>
        <line x1="180" y1="318" x2="180" y2="348"/>
        <line x1="12" y1="180" x2="42" y2="180"/>
        <line x1="318" y1="180" x2="348" y2="180"/>
        <line x1="61" y1="61" x2="82" y2="82"/>
        <line x1="278" y1="278" x2="299" y2="299"/>
        <line x1="299" y1="61" x2="278" y2="82"/>
        <line x1="82" y1="278" x2="61" y2="299"/>
      </g>
      <polygon points="180,26 289,71 334,180 289,289 180,334 71,289 26,180 71,71" stroke="#f2cf84" stroke-width="1" opacity="0.54"/>
    </svg>
    <svg class="bagua-halo-ring-inner" viewBox="0 0 320 320" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="160" cy="160" r="146" stroke="#7eb5a6" stroke-width="1" stroke-dasharray="4 7" opacity="0.72"/>
      <circle cx="160" cy="160" r="126" stroke="#f2cf84" stroke-width="0.9" stroke-dasharray="2 10" opacity="0.58"/>
      <polygon points="160,22 258,258 62,258" stroke="#f2cf84" stroke-width="0.7" opacity="0.32"/>
      <polygon points="160,298 62,62 258,62" stroke="#7eb5a6" stroke-width="0.7" opacity="0.32"/>
    </svg>
  `;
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
  autoPlay: false,
  autoTimer: null,
  deckFilter: 'ALL',
  activeReviewId: null,
  revScript: null,
  revSceneIdx: 0,
  editingPalaceNum: null,
  reportTarget: null,
  tipsExpanded: false
};

let particleSystem = null;

// ---------- 2.5D 動態角色卡建置與傾斜物理 ----------
function buildMentorCardHtml(slotKey, mood = 'calm') {
  const char = getActiveCharacter();
  const mediaType = char.mediaTypes?.[mood] || 'image';
  const src = char.assets[mood] || char.assets.calm;
  const moodLabel = char.moodLabels?.[mood] || '澄靜傾聽';
  const mediaEl = mediaType === 'video'
    ? `<video class="mentor-media" src="${esc(src)}" autoplay loop muted playsinline></video>`
    : `<img class="mentor-media" src="${esc(src)}" alt="${esc(char.name)} - ${esc(moodLabel)}" draggable="false" />`;

  return `
    <div class="mentor-stage-wrap" data-mentor-wrap="${slotKey}">
      ${baguaRingSvg()}
      <div class="mentor-card-float ${slotKey === 'review' ? 'mentor-compact' : ''}">
        <span class="talisman-orb talisman-float-1" aria-hidden="true"></span>
        <span class="talisman-orb talisman-float-2" aria-hidden="true"></span>
        <span class="talisman-orb talisman-float-3" aria-hidden="true"></span>
        <div class="mentor-card-tilt" data-tilt-card="${slotKey}">
          ${mediaEl}
          <div class="holo-foil-layer"></div>
          <div class="mentor-blink-veil"></div>
          <div class="mentor-inner-frame"></div>
          <div class="mentor-card-caption">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="cinnabar-seal text-[9px] px-1.5 py-0.5 rounded">${esc(char.sealText)}</span>
              <span class="font-serif-tc text-xs font-bold text-amber-100 truncate">${esc(char.name)}</span>
            </div>
            <span class="text-[10px] text-emerald-200/90 shrink-0">${esc(moodLabel)}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function attachTiltPhysics(containerEl) {
  if (!containerEl) return;
  const card = containerEl.querySelector('.mentor-card-tilt');
  if (!card) return;

  const setTilt = (clientX, clientY) => {
    card.classList.add('is-pointer-active');
    const rect = card.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
    card.style.setProperty('--ry', `${(nx * 10).toFixed(2)}deg`);
    card.style.setProperty('--rx', `${(-ny * 9).toFixed(2)}deg`);
    card.style.setProperty('--gx', `${(50 + nx * 38).toFixed(1)}%`);
    card.style.setProperty('--gy', `${(40 + ny * 34).toFixed(1)}%`);
  };

  const resetTilt = () => {
    card.classList.remove('is-pointer-active');
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
    card.style.setProperty('--gx', '50%');
    card.style.setProperty('--gy', '35%');
  };

  card.addEventListener('pointerenter', (e) => setTilt(e.clientX, e.clientY));
  card.addEventListener('pointermove', (e) => setTilt(e.clientX, e.clientY));
  card.addEventListener('pointerleave', resetTilt);
  card.addEventListener('touchstart', (e) => {
    if (e.touches?.[0]) setTilt(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  card.addEventListener('touchmove', (e) => {
    if (e.touches?.[0]) setTilt(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  card.addEventListener('touchend', resetTilt);
}

function renderMentorInto(slotSelector, slotKey, mood = 'calm') {
  const slot = $(slotSelector);
  if (!slot) return;
  slot.innerHTML = buildMentorCardHtml(slotKey, mood);
  attachTiltPhysics(slot);
}

function refreshAllCharLabels() {
  const char = getActiveCharacter();
  $$('.js-char-name').forEach((el) => { el.textContent = char.name; });
  $$('.js-char-title').forEach((el) => { el.textContent = char.title; });
  $$('.js-char-seal').forEach((el) => { el.textContent = char.sealText; });
  const enterBtn = $('#btn-enter-stage');
  if (enterBtn) enterBtn.textContent = `請${char.name}為我解盤 →`;
  renderMentorInto('#cast-mentor-slot', 'cast', 'calm');
  renderMentorInto('#stage-mentor-slot', 'stage', state.currentMood);
  if (!$('#deck-review-pane').classList.contains('hidden')) {
    renderMentorInto('#review-mentor-slot', 'review', 'calm');
  }
}

function applyMoodTheme(moodKey, verdict = '') {
  state.currentMood = moodKey;
  const root = document.documentElement;
  if (verdict) {
    const theme = getThemeForVerdict(verdict);
    root.style.setProperty('--mood-glow', theme.glow);
    root.style.setProperty('--mood-border', theme.border);
    if (particleSystem) particleSystem.setMood(theme.key === 'daji' ? 'daji' : moodKey);
  } else {
    const glowMap = {
      calm: 'rgba(126, 181, 166, 0.4)',
      joy: 'rgba(232, 185, 88, 0.48)',
      thoughtful: 'rgba(130, 160, 192, 0.42)'
    };
    root.style.setProperty('--mood-glow', glowMap[moodKey] || glowMap.calm);
    if (particleSystem) particleSystem.setMood(moodKey);
  }

  const char = getActiveCharacter();
  const badge = $('#stage-mood-badge');
  if (badge) badge.textContent = char.moodLabels?.[moodKey] || '澄靜傾聽';

  renderMentorInto('#stage-mentor-slot', 'stage', moodKey);
  const card = $('#stage-mentor-slot .mentor-card-tilt');
  if (card) card.classList.add('mentor-mood-pulse');
}

// ---------- TTS 狀態同步 ----------
function syncTtsButtons() {
  const on = TtsEngine.isEnabled();
  const icon = on ? '🔊' : '🔇';
  $('#tts-header-icon').textContent = icon;
  $('#tts-header-label').textContent = on ? '朗讀開啟' : '朗讀靜音';
  $('#tts-dlg-icon').textContent = icon;
  $('#tts-dlg-label').textContent = on ? '朗讀開啟' : '靜音中';
}

function handleToggleTts() {
  if (!TtsEngine.isSupported()) {
    toast('此瀏覽器不支援語音朗讀功能', 3000);
    return;
  }
  const next = TtsEngine.toggle();
  syncTtsButtons();
  if (next) {
    toast('已開啟溫柔語音朗讀');
    const curText = $('#avg-speaker-text')?.textContent || '';
    if (state.activeView === 'stage' && curText) TtsEngine.speak(curText);
  } else {
    toast('已切換為靜音');
  }
}

// ---------- 視圖切換 ----------
function switchView(name) {
  state.activeView = name;
  TtsEngine.stop();
  stopAutoPlay();

  $$('.view-section').forEach((s) => s.classList.add('hidden'));
  $(`#view-${name}`)?.classList.remove('hidden');
  $$('[data-nav]').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === name);
  });

  if (name === 'deck') {
    $('#deck-list-pane').classList.remove('hidden');
    $('#deck-review-pane').classList.add('hidden');
    renderDeckList();
  } else if (name === 'mantras') {
    renderMantrasGrid();
  } else if (name === 'stage' && !state.currentReading) {
    // 若尚未起局直接點進解盤頁，自動載入最新一筆示範卡或即時起一局
    const firstRec = state.db.records[0];
    if (firstRec) {
      loadRecordIntoStage(firstRec);
    } else {
      performCastFlip({ autoAdvanceMsg: true });
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- 九宮 3D 翻牌渲染 ----------
function flagClass(f) {
  if (f === '日干') return 'flag-day';
  if (f === '時干') return 'flag-hour';
  if (f === '馬星') return 'flag-ma';
  return 'flag-warn';
}

function renderPalaceGrid3D(selector, palaces, { flipped = false, highlightList = [], compact = false, onClickPalace = null } = {}) {
  const grid = $(selector);
  if (!grid) return;

  const list = LUOSHU_ORDER.map((num) => {
    const p = palaces?.[String(num)] || { palace: num, name: `第${num}宮`, tianGan: '', diGan: '', star: '', door: '', god: '', flags: [] };
    const isCenter = num === 5;
    const isHighlighted = highlightList.includes(num);
    const flagsHtml = (p.flags || []).slice(0, compact ? 2 : 3).map((f) => `<span class="palace-flag ${flagClass(f)}">${esc(f)}</span>`).join('');
    return `
      <div class="palace-card-3d ${flipped ? 'flipped' : ''} ${isHighlighted ? 'palace-speaking' : ''}" data-palace-num="${num}">
        <div class="palace-card-inner">
          <div class="palace-face palace-back">
            <img src="${CARD_BACK_URL}" alt="符卡背面" loading="eager" />
          </div>
          <div class="palace-face palace-front ${isCenter ? 'center-palace' : ''}">
            <div class="flex items-center justify-between gap-1 text-[10px]">
              <span class="font-serif-tc font-bold text-[#3f515b]">${esc(String(p.name || `第${num}宮`).slice(0, compact ? 2 : 3))}</span>
              <span class="text-[#9e6c20] font-bold truncate">${esc(p.god || '')}</span>
            </div>
            <div class="flex items-center justify-between gap-1 my-auto">
              <div class="min-w-0">
                <div class="text-[11px] ${compact ? 'text-[10px]' : 'sm:text-xs'} font-bold text-[#203038] truncate">${esc(p.star || '中宮')}</div>
                <div class="text-[11px] ${compact ? 'text-[10px]' : 'sm:text-xs'} font-bold text-[#2c6d5c] truncate">${esc(p.door || (isCenter ? '寄坤二' : ''))}</div>
              </div>
              <div class="text-right shrink-0 leading-tight">
                <div class="text-sm ${compact ? 'text-xs' : 'sm:text-base'} font-serif-tc font-bold text-[#9c3a2f]">${esc(p.tianGan || '')}</div>
                <div class="text-[10px] text-[#5c6d75]">${esc(p.diGan || '')}</div>
              </div>
            </div>
            <div class="flex flex-wrap gap-0.5 min-h-[12px]">${flagsHtml}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  grid.innerHTML = list;
  $$('.palace-card-3d', grid).forEach((cardEl) => {
    cardEl.onclick = () => {
      const pNum = Number(cardEl.dataset.palaceNum);
      if (onClickPalace && palaces?.[String(pNum)]) {
        onClickPalace(palaces[String(pNum)], cardEl);
      }
    };
  });
}

function animateFlipSequence(selector) {
  const cards = $$(`${selector} .palace-card-3d`);
  cards.forEach((c) => c.classList.remove('flipped'));
  // 讓瀏覽器先繪製背面，再依序翻開
  requestAnimationFrame(() => {
    cards.forEach((card, idx) => {
      setTimeout(() => {
        card.classList.add('flipped');
      }, 120 + idx * 85);
    });
  });
}

// ---------- VIEW 1: 召喚起局 ----------
function performCastFlip({ autoAdvanceMsg = false } = {}) {
  const dtVal = $('#input-cast-time').value;
  const dateObj = dtVal ? new Date(dtVal) : new Date();
  if (isNaN(dateObj.getTime())) {
    toast('請選擇有效的起局日期與時間');
    return;
  }

  let chart;
  try {
    chart = castQimenFromDate(dateObj);
  } catch (err) {
    toast('排盤失敗：' + err.message, 4000);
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
  $('#cast-zhifu-label').textContent = `值符：${chart.zhifu_zhishi?.split('/')[0]?.trim() || ''}｜值使：${chart.zhifu_zhishi?.split('/')[1]?.trim() || ''}（點任意符卡可檢視與微調）`;
  $('#btn-reflip-all').classList.remove('hidden');
  $('#cast-cta-wrap').classList.remove('hidden');

  renderPalaceGrid3D('#cast-palace-grid', chart.palaces, {
    flipped: false,
    onClickPalace: (palace) => openPalaceEditor(palace)
  });
  animateFlipSequence('#cast-palace-grid');

  const char = getActiveCharacter();
  $('#cast-whisper-line').textContent = `符陣已開啟。點任意一張宮位卡可微調，或直接請${char.name}為你解讀！`;
  if (!autoAdvanceMsg) toast('九宮符陣已起局翻開 ✨');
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

// ---------- VIEW 2: 星語解盤舞台（AVG 對話） ----------
function enterReadingStage() {
  if (!state.currentChart) performCastFlip();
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

  $('#stage-q-title').textContent = rec.question_title;
  $('#stage-cat-pill').textContent = rec.category;
  $('#stage-ganzhi-mini').textContent = rec.ganzhi_info;
  renderStageScene(0);
}

function setMentorSpeaking(slotSelector, speaking) {
  const wrap = $(`${slotSelector} .mentor-stage-wrap`);
  if (wrap) wrap.classList.toggle('is-speaking', Boolean(speaking));
}

function stopTyping() {
  if (state.typeTimer) {
    clearInterval(state.typeTimer);
    state.typeTimer = null;
  }
  state.isTyping = false;
  setMentorSpeaking('#stage-mentor-slot', false);
  setMentorSpeaking('#review-mentor-slot', false);
}

function typeDialogueText(el, fullText, onComplete) {
  stopTyping();
  el.textContent = '';
  const chars = Array.from(String(fullText || ''));
  let i = 0;
  state.isTyping = true;
  if (el.id === 'avg-speaker-text') setMentorSpeaking('#stage-mentor-slot', true);
  if (el.id === 'rev-mentor-text') setMentorSpeaking('#review-mentor-slot', true);
  state.typeTimer = setInterval(() => {
    i += 1;
    el.textContent = chars.slice(0, i).join('');
    if (i >= chars.length) {
      stopTyping();
      if (onComplete) onComplete();
    }
  }, 28);
}

function stopAutoPlay() {
  state.autoPlay = false;
  if (state.autoTimer) {
    clearTimeout(state.autoTimer);
    state.autoTimer = null;
  }
  const btn = $('#btn-autoplay-dialogue');
  if (btn) btn.textContent = '▶ 自動播放';
}

function renderVerdictCard(reading, scene) {
  const slot = $('#stage-verdict-box');
  if (!slot || !reading) return;
  const theme = getThemeForVerdict(reading.verdict_level);
  const symbols = String(reading.key_symbols || '').split(',').filter(Boolean);
  const tipsScene = reading.scenes.find((s) => s.popupType === 'tips');
  const tips = tipsScene?.popupData?.tips || [];
  const showTipsOpen = scene.popupType === 'tips' || state.tipsExpanded;

  slot.innerHTML = `
    <div class="guofeng-panel rounded-2xl p-4 sm:p-5 space-y-3.5 fade-in-up" style="border-color:${theme.border};">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="cinnabar-seal w-12 h-12 rounded-2xl text-base shrink-0">${esc(theme.seal)}</div>
          <div class="min-w-0">
            <div class="text-[11px] text-amber-100/75">本卦的評價</div>
            <div class="font-serif-tc text-lg sm:text-xl font-bold text-amber-100">${esc(reading.verdict_level)}</div>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${symbols.map((s) => `<span class="text-[11px] px-2.5 py-1 rounded-full bg-amber-200/12 text-amber-100 border border-amber-200/28">${esc(s)}</span>`).join('')}
        </div>
      </div>

      <p class="text-xs sm:text-sm text-amber-50/88 leading-relaxed border-t border-amber-200/15 pt-3">
        ${esc(reading.summary || '')}
      </p>

      <div class="xuan-card rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div class="min-w-0">
          <div class="text-[10px] text-amber-900/75 font-semibold">✦ 推估應期與檢核書籤</div>
          <div class="font-serif-tc text-xs sm:text-sm font-bold text-[#1e2d36]">${esc(reading.predicted_timing || '氣場轉換前後')}</div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button id="btn-verdict-ics" type="button" class="btn-gold px-3 py-1.5 rounded-lg text-[11px]">📅 加入行事曆 (.ics)</button>
          ${tips.length ? `<button id="btn-toggle-tips" type="button" class="px-3 py-1.5 rounded-lg bg-[#223640] text-amber-100 text-[11px] font-medium">${showTipsOpen ? '收起錦囊' : '查看三張錦囊'}</button>` : ''}
        </div>
      </div>

      <div id="stage-tips-slot" class="${showTipsOpen && tips.length ? '' : 'hidden'} grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
        ${tips.map((t, i) => `
          <div class="tip-card space-y-1">
            <div class="flex items-center justify-between">
              <span class="cinnabar-seal text-[9px] px-1.5 py-0.5 rounded">錦囊 ${i + 1}</span>
              <span class="text-[10px] text-[#8f6b2c]">✦</span>
            </div>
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
    toast('已下載行事曆提醒檔 (.ics)');
  });

  $('#btn-toggle-tips')?.addEventListener('click', () => {
    state.tipsExpanded = !state.tipsExpanded;
    renderVerdictCard(reading, scene);
  });
}

function renderStageScene(idx) {
  const reading = state.currentReading;
  if (!reading || !reading.scenes?.length) return;
  const clamped = Math.max(0, Math.min(reading.scenes.length - 1, idx));
  state.sceneIndex = clamped;
  const scene = reading.scenes[clamped];

  $('#stage-scene-label').textContent = scene.title;
  $('#avg-sub-hint').textContent = scene.subHint || '';

  applyMoodTheme(scene.mood, clamped === 0 ? reading.verdict_level : '');
  renderVerdictCard(reading, scene);

  renderPalaceGrid3D('#stage-palace-grid', state.currentChart?.palaces || {}, {
    flipped: true,
    compact: false,
    highlightList: scene.highlightPalaces || [],
    onClickPalace: (palace) => {
      stopAutoPlay();
      const whisper = buildPalaceWhisper(palace);
      renderPalaceGrid3D('#stage-palace-grid', state.currentChart?.palaces || {}, {
        flipped: true,
        compact: false,
        highlightList: [palace.palace],
        onClickPalace: (p2) => {
          typeDialogueText($('#avg-speaker-text'), buildPalaceWhisper(p2));
          TtsEngine.speak(buildPalaceWhisper(p2));
        }
      });
      typeDialogueText($('#avg-speaker-text'), whisper);
      TtsEngine.speak(whisper);
    }
  });

  // 進度圓點
  $('#stage-progress-dots').innerHTML = reading.scenes.map((_, i) => `
    <span class="inline-block h-1.5 rounded-full transition-all duration-300 ${i === clamped ? 'w-5 bg-amber-300' : (i < clamped ? 'w-2 bg-amber-300/60' : 'w-2 bg-slate-500/50')}"></span>
  `).join('');

  const isLast = clamped === reading.scenes.length - 1;
  $('#btn-scene-prev').disabled = clamped === 0;
  $('#btn-scene-prev').style.opacity = clamped === 0 ? '0.45' : '1';
  $('#btn-scene-next-label').textContent = isLast ? '重頭再聽' : '下一幕';
  $('#stage-final-actions').classList.toggle('hidden', !isLast);

  if (state.autoTimer) clearTimeout(state.autoTimer);
  typeDialogueText($('#avg-speaker-text'), scene.speakerLine, () => {
    if (state.autoPlay && !isLast) {
      state.autoTimer = setTimeout(() => renderStageScene(state.sceneIndex + 1), 2200);
    } else if (state.autoPlay && isLast) {
      stopAutoPlay();
    }
  });

  TtsEngine.speak(scene.speakerLine);
}

function saveCurrentReadingToDeck() {
  if (state.savedRecordId) {
    toast('這張命運卡已經收錄在卡冊中囉！');
    return state.savedRecordId;
  }
  if (!state.currentChart || !state.currentReading) {
    toast('請先起局解盤再收錄喔');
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
  toast('已收錄至「命運卡冊」✨');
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

// ---------- VIEW 3: 命運卡冊 & 覆盤旅程 ----------
function updateDueChip() {
  const today = new Date().toISOString().slice(0, 10);
  const dueCount = state.db.records.filter((r) => r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today).length;
  const chip = $('#cast-due-chip');
  if (!chip) return;
  if (dueCount > 0) {
    chip.textContent = `✦ 有 ${dueCount} 張卡待回顧`;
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
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-amber-100/65 guofeng-panel rounded-2xl text-sm">此分類暫無命運卡，去「召喚起局」抽一張新卡吧！</div>`;
    return;
  }

  grid.innerHTML = filtered.map((r) => {
    const theme = getThemeForVerdict(r.verdict_level);
    const logsCount = state.db.logs.filter((l) => l.record_id === r.record_id).length;
    const isDue = r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today;
    const isPivot = r.event_role === '階段過程與轉折鋪墊';

    return `
      <article class="destiny-deck-card guofeng-panel p-4 flex flex-col justify-between gap-3 cursor-pointer" data-open-review="${esc(r.record_id)}" style="border-color:${isPivot ? 'rgba(242,207,132,0.82)' : theme.border};">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span class="cinnabar-seal text-[10px] px-2 py-0.5 rounded-md">${esc(theme.seal)}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-amber-100/85">${esc(r.category)}</span>
            </div>
            ${isDue
              ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-300/40">待追蹤</span>`
              : `<span class="text-[10px] text-emerald-200/80">${esc(r.status)}</span>`}
          </div>
          <h3 class="font-serif-tc text-base font-bold text-amber-50 leading-snug">${esc(r.question_title)}</h3>
          <p class="text-xs text-slate-200/78 line-clamp-3 leading-relaxed">${esc(r.summary || '')}</p>
        </div>

        <div class="pt-2.5 border-t border-amber-200/15 space-y-1.5">
          <div class="flex flex-wrap gap-1">
            ${String(r.key_symbols || '').split(',').filter(Boolean).slice(0, 4).map((s) => `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-200/10 text-amber-100/80">${esc(s)}</span>`).join('')}
          </div>
          <div class="flex items-center justify-between text-[11px] text-amber-100/65">
            <span>${esc(String(r.divination_time || '').slice(0, 10))}</span>
            <span>${logsCount} 個節點 · 點擊覆盤 →</span>
          </div>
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
    listEl.innerHTML = `<p class="text-xs text-slate-300/70 py-2">尚未貼上任何過程節點卡。有進展、卡關或靈感時，隨時回來留一張卡片吧。</p>`;
    return;
  }
  const typeColors = {
    '進度推進': 'border-emerald-300/40 bg-emerald-400/10 text-emerald-200',
    '遇到關卡': 'border-rose-300/40 bg-rose-400/10 text-rose-200',
    '找到解法': 'border-sky-300/40 bg-sky-400/10 text-sky-200',
    '做法轉向': 'border-amber-300/50 bg-amber-400/10 text-amber-200',
    '命運轉折點': 'border-amber-200/75 bg-amber-300/20 text-amber-100'
  };
  listEl.innerHTML = logs.map((l) => `
    <div class="rounded-xl p-3 border ${typeColors[l.log_type] || 'border-amber-200/25 bg-black/20 text-amber-50'} space-y-1">
      <div class="flex items-center justify-between text-[11px]">
        <span class="font-bold">${esc(l.log_type)}</span>
        <span class="opacity-75">${esc(l.log_date || '')}</span>
      </div>
      <p class="text-xs text-amber-50/92 leading-relaxed">${esc(l.content)}</p>
      ${l.matched_symbols ? `<div class="text-[10px] opacity-80">對應符號：${esc(l.matched_symbols)}</div>` : ''}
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
  $('#rev-step-badge').textContent = '覆盤陪伴中';

  renderMentorInto('#review-mentor-slot', 'review', theme.mood);
  renderPalaceGrid3D('#rev-palace-grid', rec.palaces || {}, { flipped: true, compact: false });
  renderReviewTimeline(recordId);

  const introText = rec.ai_reverse_review
    ? `我們曾一起回看這張卡：「${rec.ai_reverse_review}」若你又有新的體悟，隨時可以補充節點並重新觸發反推喔。`
    : `歡迎回到「${rec.question_title}」。現在過得怎麼樣呢？先在右邊貼上一張過程節點卡，或寫下後來的真實發展，我再陪你一起揭曉當時的伏筆吧。`;
  typeDialogueText($('#rev-mentor-text'), introText);
}

function playRevScene(idx) {
  if (!state.revScript?.scenes?.length) return;
  const clamped = Math.max(0, Math.min(state.revScript.scenes.length - 1, idx));
  state.revSceneIdx = clamped;
  const sc = state.revScript.scenes[clamped];

  $('#rev-step-badge').textContent = sc.title;
  renderMentorInto('#review-mentor-slot', 'review', sc.mood);
  const rec = state.db.records.find((r) => r.record_id === state.activeReviewId);
  if (rec) {
    renderPalaceGrid3D('#rev-palace-grid', rec.palaces || {}, {
      flipped: true,
      compact: false,
      highlightList: sc.highlightPalaces || []
    });
  }

  typeDialogueText($('#rev-mentor-text'), sc.speakerLine);
  TtsEngine.speak(sc.speakerLine);

  const isLast = clamped === state.revScript.scenes.length - 1;
  $('#rev-dialogue-progress').textContent = `第 ${clamped + 1} / ${state.revScript.scenes.length} 幕`;
  $('#rev-dialogue-nav').classList.toggle('hidden', isLast);
  $('#rev-mint-box').classList.toggle('hidden', !isLast);
  if (isLast) {
    $('#rev-mint-text').textContent = state.revScript.extracted_mantra;
  }
}

// ---------- VIEW 4: 金色心法牌組 ----------
function renderMantrasGrid() {
  const grid = $('#mantras-cards-grid');
  if (!grid) return;
  const list = state.db.mantras || [];
  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-amber-100/65 guofeng-panel rounded-2xl text-sm">還沒有收藏的心法卡，去「命運卡冊」完成一次覆盤即可鑄造！</div>`;
    return;
  }
  grid.innerHTML = list.map((m) => `
    <article class="gold-mantra-card flex flex-col justify-between gap-3">
      <div class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="cinnabar-seal text-[10px] px-2 py-0.5 rounded-md">${esc(m.tag || '心法')}</span>
          <button data-del-mantra="${esc(m.id)}" class="text-[11px] text-amber-100/50 hover:text-rose-300" title="移除此心法卡">&times;</button>
        </div>
        <p class="font-serif-tc text-sm sm:text-[15px] leading-relaxed text-amber-50">${esc(m.text)}</p>
      </div>
      <div class="pt-2 border-t border-amber-200/20 flex items-center justify-between text-[10px] text-amber-200/70">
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
          if (st === 'listening') toast('🎙 請開始說話（再點一次停止）', 2200);
        },
        onError: (msg) => toast(msg, 4200)
      });
    };
  });
}

// ---------- 初始化與事件綁定 ----------
function init() {
  particleSystem = createWatercolorParticles($('#bg-particles'));
  $('#input-cast-time').value = todayLocalIsoMinute();
  syncTtsButtons();
  updateDueChip();
  refreshAllCharLabels();

  // 預設呈現 9 張國風符卡背面等待翻牌
  renderPalaceGrid3D('#cast-palace-grid', {}, { flipped: false });

  // 導覽切換
  $$('[data-nav]').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.nav);
  });
  $('#cast-due-chip').onclick = () => {
    state.deckFilter = '進行中';
    switchView('deck');
  };

  // 起局
  $('#btn-set-now').onclick = () => {
    $('#input-cast-time').value = todayLocalIsoMinute();
    if (state.castFlipped) performCastFlip();
  };
  $('#btn-cast-flip').onclick = () => performCastFlip();
  $('#btn-reflip-all').onclick = () => animateFlipSequence('#cast-palace-grid');
  $('#btn-enter-stage').onclick = () => enterReadingStage();

  // 單宮微調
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
    toast(`已微調 ${state.currentChart.palaces[n].name}`);
  };

  // 解盤舞台對話框控制
  $('#btn-tts-header').onclick = handleToggleTts;
  $('#btn-tts-dialogue').onclick = handleToggleTts;

  $('#btn-autoplay-dialogue').onclick = () => {
    if (state.autoPlay) {
      stopAutoPlay();
    } else {
      state.autoPlay = true;
      $('#btn-autoplay-dialogue').textContent = '⏸ 暫停播放';
      if (!state.isTyping && state.currentReading && state.sceneIndex < state.currentReading.scenes.length - 1) {
        renderStageScene(state.sceneIndex + 1);
      }
    }
  };

  const advanceScene = () => {
    if (!state.currentReading) return;
    if (state.isTyping) {
      stopTyping();
      $('#avg-speaker-text').textContent = state.currentReading.scenes[state.sceneIndex].speakerLine;
      return;
    }
    const nextIdx = state.sceneIndex + 1;
    if (nextIdx < state.currentReading.scenes.length) {
      renderStageScene(nextIdx);
    } else {
      renderStageScene(0);
    }
  };

  $('#avg-dialogue-box').onclick = (e) => {
    if (e.target.closest('#dialogue-controls-stop') || e.target.closest('#dialogue-nav-stop') || e.target.closest('#stage-final-actions')) return;
    advanceScene();
  };
  $('#btn-scene-next').onclick = () => advanceScene();
  $('#btn-scene-prev').onclick = () => {
    stopAutoPlay();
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
    toast('已下載行事曆提醒檔 (.ics)');
  };

  // 卡冊篩選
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

  // 覆盤旅程操作
  $('#btn-back-deck').onclick = () => {
    TtsEngine.stop();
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
    toast('已下載行事曆提醒檔 (.ics)');
  };
  $('#btn-add-rev-log').onclick = () => {
    const content = $('#rev-log-content').value.trim();
    if (!content) return toast('請先寫下這一個過程節點喔');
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
    toast('已貼上過程節點卡 ✨');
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
    toast('已儲存覆盤內容');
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
    toast('已鑄造並收進「金色心法牌組」✨');
  };
  $('#btn-delete-deck-card').onclick = () => {
    if (!state.activeReviewId) return;
    state.db = DemoStore.deleteRecord(state.activeReviewId);
    state.activeReviewId = null;
    updateDueChip();
    $('#deck-review-pane').classList.add('hidden');
    $('#deck-list-pane').classList.remove('hidden');
    renderDeckList();
    toast('已移除此張卡片');
  };

  // 心法牌組操作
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
    toast('已鑄造金色心法卡 ✨');
  };
  $('#btn-reset-demo-data').onclick = () => {
    state.db = DemoStore.reset();
    updateDueChip();
    renderMantrasGrid();
    renderDeckList();
    toast('已還原示範卡冊資料');
  };

  // 角色換裝 ／ Google Flow 預覽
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
        toast(`已即時預覽 ${mood} ${label}！`);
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
      $(`#swap-status-${m}`).textContent = '目前：預設國風水彩圖';
    });
    refreshAllCharLabels();
    toast('已還原預設角色雲青');
  };

  // 通用關閉 modal
  $$('[data-close]').forEach((btn) => {
    btn.onclick = () => $(`#${btn.dataset.close}`)?.classList.add('hidden');
  });

  bindVoiceButtons();
}

init();
