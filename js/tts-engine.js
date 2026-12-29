/**
 * tts-engine.js - 溫柔引導語音朗讀引擎（Web Speech Synthesis）
 * - 預設靜音（enabled = false），使用者點擊喇叭圖示即可隨時開啟／關閉
 * - 優先挑選繁體中文（zh-TW）溫柔語音
 */

const STORAGE_KEY_TTS = 'qimen_card_demo_tts_enabled';

function getSynth() {
  return (typeof window !== 'undefined' && 'speechSynthesis' in window)
    ? window.speechSynthesis
    : null;
}

function pickGentleChineseVoice(synth) {
  const voices = synth.getVoices ? synth.getVoices() : [];
  if (!voices.length) return null;
  const tw = voices.filter((v) => /zh[-_]TW/i.test(v.lang));
  if (tw.length) {
    const preferred = tw.find((v) => /hsiao|mei|yating|han|natural|google/i.test(v.name));
    return preferred || tw[0];
  }
  const zh = voices.filter((v) => /^zh/i.test(v.lang));
  return zh[0] || null;
}

function cleanTextForSpeech(text = '') {
  return String(text || '')
    .replace(/[#*_`~>|]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export const TtsEngine = {
  isSupported() {
    return Boolean(getSynth());
  },

  isEnabled() {
    try {
      return localStorage.getItem(STORAGE_KEY_TTS) === 'true';
    } catch {
      return false;
    }
  },

  setEnabled(flag) {
    const next = Boolean(flag);
    try {
      localStorage.setItem(STORAGE_KEY_TTS, String(next));
    } catch {}
    if (!next) this.stop();
    return next;
  },

  toggle() {
    return this.setEnabled(!this.isEnabled());
  },

  stop() {
    const synth = getSynth();
    if (synth) {
      try { synth.cancel(); } catch {}
    }
  },

  speak(text, { onStart, onEnd } = {}) {
    if (!this.isEnabled()) return false;
    const synth = getSynth();
    if (!synth) return false;
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) return false;

    try {
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      const voice = pickGentleChineseVoice(synth);
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'zh-TW';
      utter.rate = 0.96;
      utter.pitch = 1.03;
      utter.volume = 0.95;
      utter.onstart = () => { if (onStart) onStart(); };
      utter.onend = () => { if (onEnd) onEnd(); };
      utter.onerror = () => { if (onEnd) onEnd(); };
      synth.speak(utter);
      return true;
    } catch {
      return false;
    }
  }
};
