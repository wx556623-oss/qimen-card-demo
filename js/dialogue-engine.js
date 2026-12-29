/**
 * dialogue-engine.js - 溫柔引導對話劇本引擎（依實際九宮盤面即時生成多幕 AVG 腳本）
 * - 完全依據真實排出的九宮（日干、時干、值符、空亡、馬星、門迫、擊刑）演算溫柔解析
 * - 嚴格以起局西元時間為起點往未來推估應期（例如 2026-12 起局 -> 2027 年 1 月）
 * - 另提供「覆盤真相揭曉・導師反推」劇本與可收藏的金色斷卦心法卡
 */

const AUSPICIOUS_DOORS = ['開門', '休門', '生門'];
const CAUTION_DOORS = ['死門', '驚門', '傷門'];
const AUSPICIOUS_STARS = ['天心', '天任', '天輔', '天禽(寄坤)', '天禽'];

const DOOR_METAPHORS = {
  '開門': '一扇敞開的窗，象徵機會、坦誠溝通與新的開始',
  '休門': '一盞溫茶的休憩時刻，適合順勢調整、修養與柔順協調',
  '生門': '破土而出的新芽，帶著務實生長、穩定累積的溫暖力量',
  '傷門': '風吹過竹林的銳利感，提醒留意情緒摩擦或動作太急',
  '杜門': '輕輕掩上的庭院門，代表適合先低調蓄力、把細節準備妥當',
  '景門': '黃昏映照的紅霞，事情容易被看見，也適合釐清表面與內心',
  '死門': '冬日安靜沉睡的土壤，象徵先暫緩強推、好好沉澱舊課題',
  '驚門': '風鈴忽然作響，心裡容易有些不安或反覆揣測，記得先安住自己'
};

const GOD_METAPHORS = {
  '值符': '穩重可靠的貴人氣場，大方向有人照看',
  '騰蛇': '思緒繞來繞去、容易多想的小波動',
  '太陰': '柔和細膩的暗中助力，適合低調醞釀',
  '六合': '連結、善意與合作的柔軟絲線',
  '白虎': '節奏偏快、壓力略高的提醒，放慢一步會更穩',
  '玄武': '資訊還帶一層薄霧，先求真實再下決定',
  '九地': '踏實緩慢、厚積薄發的大地節奏',
  '九天': '視野開闊、適合往遠處或新方向伸展的氣息'
};

function findPalaceByFlag(palaces, flag) {
  return Object.values(palaces || {}).find((p) => Array.isArray(p.flags) && p.flags.includes(flag)) || null;
}

function findPalaceByGod(palaces, god) {
  return Object.values(palaces || {}).find((p) => p.god === god) || null;
}

function formatFutureDate(baseIsoStr, daysToAdd) {
  const clean = String(baseIsoStr || '').slice(0, 10);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? new Date(`${clean}T12:00:00`) : new Date();
  d.setDate(d.getDate() + daysToAdd);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const phase = d.getDate() <= 10 ? '上旬' : (d.getDate() <= 20 ? '中旬' : '下旬');
  return {
    ymd,
    label: `${d.getFullYear()} 年 ${d.getMonth() + 1} 月${phase}`
  };
}

function collectKeySymbols(palaces) {
  const list = [];
  const dayP = findPalaceByFlag(palaces, '日干');
  if (dayP) list.push(`日干落${dayP.name.slice(0, 1)}`);
  if (dayP?.door) list.push(dayP.door);
  if (dayP?.god) list.push(dayP.god);
  Object.values(palaces || {}).forEach((p) => {
    (p.flags || []).forEach((f) => {
      if (['空亡', '馬星', '門迫', '擊刑'].includes(f) && !list.includes(f)) {
        list.push(f);
      }
    });
  });
  return list.slice(0, 6).join(',');
}

/**
 * 依據真實奇門盤面產出 5 幕溫柔引導 AVG 對話劇本
 */
export function buildGentleReadingScript(chart, question = {}) {
  const palaces = chart?.palaces || {};
  const title = (question.title || '你心中的這件事').trim();
  const category = question.category || '生活決策';
  const castTime = question.divination_time || new Date().toISOString().slice(0, 16);

  const dayP = findPalaceByFlag(palaces, '日干') || palaces['1'];
  const hourP = findPalaceByFlag(palaces, '時干') || palaces['8'];
  const zhifuP = findPalaceByGod(palaces, '值符') || palaces['6'];
  const maP = findPalaceByFlag(palaces, '馬星');
  const kongList = Object.values(palaces).filter((p) => (p.flags || []).includes('空亡'));
  const riskFlags = [];
  if ((dayP?.flags || []).includes('空亡')) riskFlags.push('空亡');
  if ((dayP?.flags || []).includes('擊刑')) riskFlags.push('擊刑');
  if ((dayP?.flags || []).includes('門迫')) riskFlags.push('門迫');

  // 溫和評分推斷吉凶
  let score = 0;
  if (dayP && AUSPICIOUS_DOORS.includes(dayP.door)) score += 2;
  if (dayP && CAUTION_DOORS.includes(dayP.door)) score -= 1.5;
  if (dayP && AUSPICIOUS_STARS.includes(dayP.star)) score += 1;
  if (hourP && AUSPICIOUS_DOORS.includes(hourP.door)) score += 1.2;
  if (hourP && CAUTION_DOORS.includes(hourP.door)) score -= 0.8;
  score -= riskFlags.length * 1.1;
  if (maP) score += 0.3;

  let verdict = '膠著防守';
  let mood = 'calm';
  let verdictLine = '';
  let daysOut = 14;

  if (score >= 2.8) {
    verdict = '大吉';
    mood = 'joy';
    daysOut = 9;
    verdictLine = `關於「${title}」，這是一幅令人安心的畫面。能量正在朝著支持你的方向聚攏，你可以帶著微笑與信心，踏實地往前走一步。`;
  } else if (score >= 1.2) {
    verdict = '順利進取';
    mood = 'joy';
    daysOut = 12;
    verdictLine = `關於「${title}」，整體是溫和向上的。不必急著把所有事情一次做到滿分，照著你舒服的節奏穩步推進，路會越走越亮。`;
  } else if (score >= -0.2) {
    verdict = '暗藏波折';
    mood = 'thoughtful';
    daysOut = 18;
    verdictLine = `關於「${title}」，此刻像是微風起霧的清晨。方向並不是壞的，只是過程中可能會有一些小拉扯，記得先留一點溫柔的緩衝給自己。`;
  } else if (score >= -1.8) {
    verdict = '膠著防守';
    mood = 'calm';
    daysOut = 21;
    verdictLine = `關於「${title}」，目前比較像是在等一壺茶慢慢溫熱。不需要急著逼自己立刻得到答案，先安靜觀察、照顧好手邊的節奏，會比硬推輕鬆許多。`;
  } else {
    verdict = '凶險避開';
    mood = 'thoughtful';
    daysOut = 28;
    verdictLine = `關於「${title}」，這盤在溫柔地保護你喔。眼下如果硬要往前衝，容易讓自己覺得委屈或耗神；先輕輕停下來避開鋒芒，把力氣留給更適合你的時機。`;
  }

  const timingObj = formatFutureDate(castTime, daysOut);
  const timingHint = maP
    ? `約 ${timingObj.label}（${maP.name}驛馬牽動變化）`
    : (kongList.length ? `約 ${timingObj.label}（待空亡填實、氣場明朗）` : `約 ${timingObj.label}（節氣氣場轉換前後）`);

  const dayDesc = dayP
    ? `代表你自己的宮位落在【${dayP.name}】，身邊伴著「${dayP.door || '靜氣'}」與「${dayP.god || '微光'}」。${DOOR_METAPHORS[dayP.door] || '氣場平穩沉靜'}；而${dayP.god ? GOD_METAPHORS[dayP.god] || '' : '內心正在整理方向'}。`
    : '你此刻的心緒正處在柔和整理之中。';

  const hourDesc = hourP && hourP.palace !== dayP?.palace
    ? `至於這件事目前的發展，落在【${hourP.name}】，帶著「${hourP.door || '安靜'}」與「${hourP.star || ''}」的氣息。${riskFlags.length ? `留意盤面上出現「${riskFlags.join('、')}」，它不是壞徵兆，只是提醒你放慢語氣、別勉強自己。` : '與你本宮的呼應不算衝突，只要多一份耐心就能理清脈絡。'}`
    : `貴人與大局方向由【${zhifuP?.name || '值符宮'}】照看著，帶著「${zhifuP?.star || ''}」與「${zhifuP?.door || ''}」，代表你並非孤身面對。`;

  const tips = [
    {
      title: riskFlags.length ? '先卸下一點急迫感' : '順著微光先跨一小步',
      body: riskFlags.length
        ? `盤上有「${riskFlags.join('、')}」訊號，這幾天不適合在疲憊或情緒波動時做重大決定。先睡一覺、整理呼吸，再回頭看會清楚很多。`
        : `既然「${dayP?.door || '吉氣'}」站在你身邊，可以試著先做一件風險最低的小嘗試，讓現實給你溫柔的回饋。`
    },
    {
      title: '把需求說得柔軟而清楚',
      body: `對「${category}」而言，配合「${hourP?.name || '事體宮'}」的象意，把你的顧慮與界線溫和地寫下來或表達出來，會少掉許多不必要的猜測。`
    },
    {
      title: '給未來留一張回顧書籤',
      body: `我已幫你在「${timingObj.label}」前後做了一個小記號。到時候回來翻開這張命運卡，你會更清楚看見這盤曾經提醒過你的伏筆。`
    }
  ];

  const keySymbols = collectKeySymbols(palaces);
  const fullReportMd = [
    `### ★ 雲青速懂結論（${verdict}）`,
    verdictLine,
    '',
    `### 一、核心宮位溫柔解析`,
    `- **${dayP?.name || '日干宮'}（你此刻的狀態）**：天干 ${dayP?.tianGan || '—'}／地干 ${dayP?.diGan || '—'}，${dayP?.star || ''}、${dayP?.door || ''}、${dayP?.god || ''}。${DOOR_METAPHORS[dayP?.door] || ''}`,
    `- **${hourP?.name || '時干宮'}（事情的走勢）**：${hourP?.star || ''}、${hourP?.door || ''}、${hourP?.god || ''}。${GOD_METAPHORS[hourP?.god] || ''}`,
    zhifuP ? `- **${zhifuP.name}（值符貴人）**：${zhifuP.star}／${zhifuP.door}，象徵這段旅程裡仍有一股穩定的支持力量。` : '',
    kongList.length ? `- **空亡提醒**：${kongList.map((p) => p.name).join('、')}，代表相關消息或條件還在路上，不必急著定論。` : '',
    '',
    `### 二、關鍵應期與轉折預告`,
    `- **推估時間**：${timingHint}`,
    `- **檢核日期**：${timingObj.ymd}`,
    '',
    `### 三、三張溫柔錦囊`,
    ...tips.map((t, i) => `${i + 1}. **${t.title}**：${t.body}`),
    '',
    '> *溫馨提示：此 Demo 版本使用內建真實排盤演算生成溫柔示範解析，後續接上正式雲端通道即可切換為完整 AI 深度解盤。*'
  ].filter(Boolean).join('\n');

  const scenes = [
    {
      id: 'scene-1',
      title: '第一幕・靜心定盤',
      mood,
      highlightPalaces: [dayP?.palace].filter(Boolean),
      speakerLine: verdictLine,
      subHint: `點擊對話框繼續，我們一起看看 ${dayP?.name || '九宮'} 藏著什麼線索`,
      popupType: 'verdict',
      popupData: { verdict, keySymbols }
    },
    {
      id: 'scene-2',
      title: '第二幕・你此刻的光景',
      mood: 'calm',
      highlightPalaces: [dayP?.palace, zhifuP?.palace].filter(Boolean),
      speakerLine: dayDesc,
      subHint: '畫面上亮起的九宮符卡，正是你此刻能量所在的宮位（也可點擊其他符卡細看）'
    },
    {
      id: 'scene-3',
      title: '第三幕・事情的呼吸節奏',
      mood: riskFlags.length ? 'thoughtful' : 'calm',
      highlightPalaces: [hourP?.palace, ...kongList.slice(0, 1).map((p) => p.palace)].filter(Boolean),
      speakerLine: hourDesc,
      subHint: kongList.length ? '空亡不是「沒有」，而是像未開的信封，等待時間到了自然揭曉' : '順著事情原本的節奏走，反而省下很多力氣'
    },
    {
      id: 'scene-4',
      title: '第四幕・時間預言書籤',
      mood: maP ? 'joy' : 'calm',
      highlightPalaces: maP ? [maP.palace] : (kongList.length ? [kongList[0].palace] : [dayP?.palace].filter(Boolean)),
      speakerLine: `如果問什麼時候會更明朗呢？我幫你推算出大約在「${timingHint}」。別把它當作壓力期限，把它當作我們相約回來檢視進度的溫柔書籤吧。`,
      subHint: '你可以將這個日期一鍵加入手機行事曆',
      popupType: 'timing',
      popupData: { timingText: timingHint, timingDate: timingObj.ymd }
    },
    {
      id: 'scene-5',
      title: '第五幕・三張隨身錦囊',
      mood: 'joy',
      highlightPalaces: [dayP?.palace, hourP?.palace, zhifuP?.palace].filter(Boolean),
      speakerLine: '臨走前，我替你摺好了三張小錦囊。你可以點開翻閱它們，也別忘了把這張命運卡收進卡冊，等事情有新進展時，隨時回來找我一起覆盤喔。',
      subHint: '點擊上方錦囊卡翻開細節，或選擇下一步',
      popupType: 'tips',
      popupData: { tips }
    }
  ];

  return {
    verdict_level: verdict,
    summary: verdictLine,
    predicted_timing: timingHint,
    predicted_timing_date: timingObj.ymd,
    key_symbols: keySymbols,
    full_report_md: fullReportMd,
    scenes
  };
}

/**
 * 單張宮位卡被點擊時，雲青給予的溫柔短註解
 */
export function buildPalaceWhisper(palace) {
  if (!palace) return '這張符卡靜靜地亮著，等待你傾聽它的故事。';
  const doorNote = palace.door ? (DOOR_METAPHORS[palace.door] || palace.door) : '中宮沉靜，氣息寄託於坤二宮';
  const flags = (palace.flags || []).length ? `，並帶有「${palace.flags.join('、')}」的特別提醒` : '';
  return `你輕輕翻開了【${palace.name}】（${palace.tianGan || '—'}/${palace.diGan || '—'}，${palace.star || ''}・${palace.door || '中宮'}・${palace.god || '無'}）。這裡像徵${doorNote}${flags}。`;
}

/**
 * 覆盤「真相揭曉・溫柔反推」劇本引擎
 */
export function buildReverseReviewScript(record, logs = []) {
  const palaces = record?.palaces || {};
  const dayP = findPalaceByFlag(palaces, '日干') || palaces['1'];
  const pivotLog = logs.find((l) => l.log_type === '命運轉折點' || l.log_type === '做法轉向') || logs[logs.length - 1];
  const isPivot = record.event_role === '階段過程與轉折鋪墊';
  const outcomeShort = (record.actual_outcome || '你走過了一段不容易的歷程').slice(0, 60);

  const mantra = isPivot
    ? `當${dayP?.name || '本宮'}遇${(record.key_symbols || '轉折訊號').split(',')[1] || '波動'}時，每一次卡關都可能是為下一段更好的路鋪設臺階。`
    : `回看「${record.category || '此事'}」：${dayP?.door || '門象'}與${dayP?.god || '神助'}的節奏，比一時的情緒更值得信任。`;

  const scenes = [
    {
      id: 'rev-1',
      title: '覆盤・重啟記憶星光',
      mood: 'calm',
      highlightPalaces: [dayP?.palace].filter(Boolean),
      speakerLine: `歡迎回來。我們一起把「${record.question_title}」這張舊卡片擦亮吧。你後來走到了「${outcomeShort}」，辛苦你了。`
    },
    {
      id: 'rev-2',
      title: '覆盤・盤面與現實的伏筆',
      mood: isPivot ? 'joy' : 'thoughtful',
      highlightPalaces: [dayP?.palace, findPalaceByFlag(palaces, '馬星')?.palace, findPalaceByFlag(palaces, '空亡')?.palace].filter(Boolean),
      speakerLine: pivotLog
        ? `你曾記錄下「${pivotLog.content}」——對照當時的【${dayP?.name || '原宮'}】與「${record.key_symbols || '盤面符號'}」，${isPivot ? '原來那並不是終點，而是盤面早已預告的溫柔轉彎。' : '現實正溫順地印證了當時給你的提醒呢。'}`
        : `回望當時【${dayP?.name || '原宮'}】裡的「${dayP?.door || ''}」與「${dayP?.god || ''}」，每一次經歷都在替你累積下一局的直覺與底氣。`
    },
    {
      id: 'rev-3',
      title: '覆盤・鑄造專屬金色心法卡',
      mood: 'joy',
      highlightPalaces: [dayP?.palace].filter(Boolean),
      speakerLine: `我幫你把這段真實體悟，凝鍊成了一張屬於你的金色斷卦心法卡：「${mantra}」要收進你的心法牌組嗎？`
    }
  ];

  return {
    scenes,
    extracted_mantra: mantra,
    ai_reverse_review: scenes.map((s) => `**${s.title}**：${s.speakerLine}`).join('\n\n')
  };
}
