/**
 * character-config.js - 角色與素材熱插拔設定（同時支援靜態圖片與 Google Flow 循環影片）
 *
 * 後續若您使用 Google Flow 或其他工具製作了新的角色動畫（.mp4 / .webm 或 .png / .webp），
 * 只需將檔案放入 assets/characters/ 並修改下方路徑與 mediaType，無需改動主程式邏輯。
 */

export const CARD_BACK_URL = './assets/ui/card_back_guofeng.jpg';

export const DEFAULT_CHARACTER = {
  id: 'yunqing',
  name: '雲青',
  title: '奇門星語師',
  sealText: '星語',
  greeting: '歡迎來到奇門星語閣。深呼吸一下，把你此刻最掛心的事交給我，我們一張一張翻開來看。',
  // 'image' | 'video' — 使用 Google Flow 匯出的 mp4/webm 循環動畫時可設為 'video'
  mediaType: 'image',
  assets: {
    calm: './assets/characters/mentor_calm_cutout.png',
    joy: './assets/characters/mentor_joy_cutout.png',
    thoughtful: './assets/characters/mentor_thoughtful_cutout.png'
  },
  // 每個情緒對應的卡片氛圍色系（控制外框光暈、粒子色彩與印章色）
  moodLabels: {
    calm: '澄靜傾聽',
    joy: '溫煦吉兆',
    thoughtful: '柔聲叮嚀'
  }
};

export const VERDICT_THEMES = {
  '大吉': {
    key: 'daji',
    mood: 'joy',
    seal: '大吉',
    accent: '#d49d3a',
    accentSoft: 'rgba(212, 157, 58, 0.22)',
    border: 'rgba(226, 178, 86, 0.72)',
    glow: 'rgba(232, 185, 88, 0.45)',
    particleColors: ['#f3cf7a', '#f7e4b2', '#e8a87c', '#9ec5b6']
  },
  '順利進取': {
    key: 'shunli',
    mood: 'joy',
    seal: '順勢',
    accent: '#5d9e89',
    accentSoft: 'rgba(93, 158, 137, 0.2)',
    border: 'rgba(130, 189, 169, 0.65)',
    glow: 'rgba(110, 179, 156, 0.4)',
    particleColors: ['#b7dfcf', '#e9c97b', '#ffffff', '#84b9aa']
  },
  '暗藏波折': {
    key: 'bozhe',
    mood: 'thoughtful',
    seal: '謹微',
    accent: '#b8764a',
    accentSoft: 'rgba(184, 118, 74, 0.22)',
    border: 'rgba(212, 152, 108, 0.6)',
    glow: 'rgba(196, 128, 82, 0.35)',
    particleColors: ['#e3b68f', '#c9d7df', '#f2d99b', '#8aa5b8']
  },
  '膠著防守': {
    key: 'jiaozhe',
    mood: 'calm',
    seal: '靜守',
    accent: '#5f7e9c',
    accentSoft: 'rgba(95, 126, 156, 0.22)',
    border: 'rgba(138, 168, 198, 0.6)',
    glow: 'rgba(104, 138, 172, 0.35)',
    particleColors: ['#b8cee2', '#d7e2ea', '#e8cf8a', '#7c9cb8']
  },
  '凶險避開': {
    key: 'xiongxian',
    mood: 'thoughtful',
    seal: '避鋒',
    accent: '#a9514a',
    accentSoft: 'rgba(169, 81, 74, 0.2)',
    border: 'rgba(202, 112, 104, 0.6)',
    glow: 'rgba(176, 86, 78, 0.35)',
    particleColors: ['#d6938c', '#c3cbd6', '#e6c88a', '#8c9fb0']
  }
};

export function getThemeForVerdict(verdict = '') {
  return VERDICT_THEMES[verdict] || VERDICT_THEMES['順利進取'];
}

// 執行期角色換裝預覽（不寫入後端，重新整理即還原預設素材）
let runtimeCharacter = {
  ...DEFAULT_CHARACTER,
  assets: { ...DEFAULT_CHARACTER.assets },
  mediaTypes: {
    calm: DEFAULT_CHARACTER.mediaType,
    joy: DEFAULT_CHARACTER.mediaType,
    thoughtful: DEFAULT_CHARACTER.mediaType
  },
  objectUrls: []
};

export function getActiveCharacter() {
  return runtimeCharacter;
}

export function setRuntimeCharacterMeta({ name, title, sealText }) {
  if (typeof name === 'string' && name.trim()) runtimeCharacter.name = name.trim();
  if (typeof title === 'string' && title.trim()) runtimeCharacter.title = title.trim();
  if (typeof sealText === 'string' && sealText.trim()) runtimeCharacter.sealText = sealText.trim().slice(0, 4);
  return runtimeCharacter;
}

export function setRuntimeMoodAsset(mood, file) {
  if (!file || !['calm', 'joy', 'thoughtful'].includes(mood)) return null;
  const url = URL.createObjectURL(file);
  runtimeCharacter.objectUrls.push(url);
  const isVideo = /^video\//i.test(file.type) || /\.(mp4|webm|mov)$/i.test(file.name);
  runtimeCharacter.assets[mood] = url;
  runtimeCharacter.mediaTypes[mood] = isVideo ? 'video' : 'image';
  return { mood, url, mediaType: runtimeCharacter.mediaTypes[mood], fileName: file.name };
}

export function resetRuntimeCharacter() {
  runtimeCharacter.objectUrls.forEach((u) => {
    try { URL.revokeObjectURL(u); } catch {}
  });
  runtimeCharacter = {
    ...DEFAULT_CHARACTER,
    assets: { ...DEFAULT_CHARACTER.assets },
    mediaTypes: {
      calm: DEFAULT_CHARACTER.mediaType,
      joy: DEFAULT_CHARACTER.mediaType,
      thoughtful: DEFAULT_CHARACTER.mediaType
    },
    objectUrls: []
  };
  return runtimeCharacter;
}
