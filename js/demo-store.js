/**
 * demo-store.js - 獨立測試環境資料層（僅使用 localStorage: qimen_card_demo_v1）
 * 完全不碰觸舊版 qimen-web-app 的本地資料或 Supabase 正式雲端資料庫。
 */

const DEMO_STORAGE_KEY = 'qimen_card_demo_v1';

function buildSeedPalaces(override = {}) {
  const base = {
    '1': { palace: 1, name: '坎一宮', dir: '正北', element: '水', tianGan: '壬', diGan: '庚', star: '天蓬', door: '休門', god: '太陰', flags: [] },
    '2': { palace: 2, name: '坤二宮', dir: '西南', element: '土', tianGan: '戊/丙', diGan: '辛/丙', star: '天芮(禽)', door: '死門', god: '騰蛇', flags: ['空亡'] },
    '3': { palace: 3, name: '震三宮', dir: '正東', element: '木', tianGan: '戊', diGan: '丁', star: '天沖', door: '傷門', god: '白虎', flags: ['日干', '擊刑'] },
    '4': { palace: 4, name: '巽四宮', dir: '東南', element: '木', tianGan: '癸', diGan: '乙', star: '天輔', door: '杜門', god: '六合', flags: ['馬星'] },
    '5': { palace: 5, name: '中五宮', dir: '中宮', element: '土', tianGan: '', diGan: '丙', star: '天禽(寄坤)', door: '', god: '', flags: [] },
    '6': { palace: 6, name: '乾六宮', dir: '西北', element: '金', tianGan: '庚', diGan: '戊', star: '天心', door: '開門', god: '值符', flags: [] },
    '7': { palace: 7, name: '兌七宮', dir: '正西', element: '金', tianGan: '丁', diGan: '癸', star: '天柱', door: '驚門', god: '九天', flags: ['時干'] },
    '8': { palace: 8, name: '艮八宮', dir: '東北', element: '土', tianGan: '乙', diGan: '壬', star: '天任', door: '生門', god: '九地', flags: [] },
    '9': { palace: 9, name: '離九宮', dir: '正南', element: '火', tianGan: '辛', diGan: '己', star: '天英', door: '景門', god: '玄武', flags: ['擊刑'] }
  };
  Object.keys(override).forEach((k) => {
    base[k] = { ...base[k], ...override[k] };
  });
  return base;
}

function getDemoSeed() {
  const now = new Date();
  const addDaysIso = (d) => new Date(now.getTime() + d * 86400000).toISOString().slice(0, 10);

  return {
    records: [
      {
        record_id: 'DC-2026-001',
        created_at: '2026-10-12T09:15:00.000Z',
        divination_time: '2026-10-12T09:15',
        category: '事業職場',
        question_title: '原職位瓶頸與轉向評估',
        question_detail: '工作裡一直覺得施展不開，想問是否該放下執著、迎接新的合作方向。',
        ganzhi_info: '丙午年 戊戌月 戊子日 丁巳時｜寒露上元 陰遁六局',
        zhifu_zhishi: '天柱 / 驚門',
        palaces: buildSeedPalaces(),
        key_symbols: '日干落震,戊擊刑,馬星,六合,開門',
        verdict_level: '暗藏波折',
        summary: '眼前的卡關不是否定你，而是溫柔地推著你離開過度消耗的舊環境；巽宮的驛馬與六合，正在遠處替你點亮新的合作燈火。',
        predicted_timing: '2026 年 11 月中旬（驛馬引動）',
        predicted_timing_date: '2026-11-15',
        full_report_md: '### ★ 雲青速懂結論\n這段時期的疲憊是真實的，不必勉強自己硬撐。盤象顯示舊跑道已經把你能學的養分都給完了，接下來適合輕輕放手、騰出雙手迎接下一段合作。\n\n### 一、關鍵宮位呼應\n- **震三宮（日干・戊擊刑）**：代表當下的內耗與壓力感。\n- **巽四宮（六合・馬星）**：預告離開原地後，反而更容易遇見氣味相投的夥伴。\n- **乾六宮（值符・開門）**：大方向仍有貴人照應，轉身並不孤單。\n\n### 二、溫柔行動錦囊\n1. 先整理手邊作品與資源，給自己一個體面的收尾。\n2. 主動約信任的家人或朋友聊聊，你的靈感會在對話中萌芽。',
        status: '已結案',
        next_remind_date: '',
        event_role: '階段過程與轉折鋪墊',
        actual_outcome: '平靜離職並休息兩週後，與家人深入對談，正式啟動輕資產小店合作規劃。',
        accuracy_rating: '完全應驗',
        actual_timing: '2026 年 11 月中旬',
        review_reflection: '原來當時以為的低谷，其實是留白給我轉彎的起點。',
        ai_reverse_review: '回看這一局，震三宮的「擊刑」溫柔地提醒了內耗的源頭，而巽四宮早早藏著「六合與馬星」——離職從來不是終點，而是讓你遇見新合夥人的過渡橋樑。'
      },
      {
        record_id: 'DC-2026-002',
        created_at: '2026-12-08T14:20:00.000Z',
        divination_time: '2026-12-08T14:20',
        category: '創業開店',
        question_title: '與家人合夥小店選址方向',
        question_detail: '在考量兩個街角的店面，希望租金壓力不要太大、又能留住溫暖的熟客。',
        ganzhi_info: '丙午年 己亥月 乙亥日 癸未時｜大雪上元 陰遁四局',
        zhifu_zhishi: '天任 / 生門',
        palaces: buildSeedPalaces({
          '8': { palace: 8, name: '艮八宮', dir: '東北', element: '土', tianGan: '乙', diGan: '戊', star: '天任', door: '生門', god: '值符', flags: ['日干'] },
          '4': { palace: 4, name: '巽四宮', dir: '東南', element: '木', tianGan: '癸', diGan: '辛', star: '天輔', door: '杜門', god: '六合', flags: ['時干'] },
          '6': { palace: 6, name: '乾六宮', dir: '西北', element: '金', tianGan: '丙', diGan: '壬', star: '天心', door: '休門', god: '太陰', flags: ['空亡'] }
        }),
        key_symbols: '生門,值符,天任,六合,空亡',
        verdict_level: '順利進取',
        summary: '艮八宮值符配生門，這件事有穩穩成長的溫度。只要前期把分工與租金緩衝寫清楚，慢慢走反而走得最遠。',
        predicted_timing: '2027 年 1 月上旬（選址拍板）',
        predicted_timing_date: addDaysIso(10),
        full_report_md: '### ★ 雲青速懂結論\n這是一盤很踏實的局。生門帶著「天任星」的穩健能量，代表適合小而美、重回頭客的經營方式，不必追求一次到位的大場面。\n\n### 一、關鍵宮位呼應\n- **艮八宮（日干・值符・生門）**：主心穩則事穩，適合溫柔深耕。\n- **巽四宮（時干・六合・杜門）**：前期合作細節與成本試算宜低調完備。\n\n### 二、溫柔行動錦囊\n1. 先寫一份彼此安心的簡易分工備忘錄。\n2. 優先挑選固定支出輕巧、動線順眼的空間。',
        status: '進行中',
        next_remind_date: addDaysIso(0),
        event_role: '尚未定論',
        actual_outcome: '',
        accuracy_rating: '未填寫',
        actual_timing: '',
        review_reflection: '',
        ai_reverse_review: ''
      },
      {
        record_id: 'DC-2026-003',
        created_at: '2026-12-22T20:10:00.000Z',
        divination_time: '2026-12-22T20:10',
        category: '感情機緣',
        question_title: '與重要的人重新對話的時機',
        question_detail: '心裡還留有一點牽掛，不知道現在適不適合主動傳一封輕柔的訊息問候。',
        ganzhi_info: '丙午年 庚子月 乙亥日 丙戌時｜冬至下元 陽遁四局',
        zhifu_zhishi: '天心 / 開門',
        palaces: buildSeedPalaces({
          '1': { palace: 1, name: '坎一宮', dir: '正北', element: '水', tianGan: '乙', diGan: '丁', star: '天沖', door: '驚門', god: '六合', flags: ['日干'] },
          '2': { palace: 2, name: '坤二宮', dir: '西南', element: '土', tianGan: '庚', diGan: '丙', star: '天心', door: '杜門', god: '值符', flags: ['空亡', '馬星', '門迫'] },
          '4': { palace: 4, name: '巽四宮', dir: '東南', element: '木', tianGan: '丙', diGan: '戊', star: '天芮(禽)', door: '生門', god: '九地', flags: ['時干'] }
        }),
        key_symbols: '乙加丁,六合,空亡,馬星,生門',
        verdict_level: '膠著防守',
        summary: '你的心意很真誠，但對方那邊正處於需要安靜喘息的節奏裡。先給彼此多一點呼吸的空間，等情緒像墨色一樣靜下來，再輕輕敲門會更好。',
        predicted_timing: '2027 年 1 月中旬後（轉趨明朗）',
        predicted_timing_date: addDaysIso(18),
        full_report_md: '### ★ 雲青速懂結論\n日干落坎一宮逢六合，代表這份牽掛仍在心底流淌；但坤二宮逢空亡與門迫，現在太急著開口反而容易讓雙方有壓力。\n\n### 一、關鍵宮位呼應\n- **坎一宮（日干・乙加丁・六合）**：你帶有溫和善意，只想好好說說話。\n- **坤二宮（值符・空亡・馬星）**：對方的近況正有變動，暫時還在整理情緒。\n- **巽四宮（時干・生門・九地）**：放慢腳步、用時間沉澱，反而留住生機。\n\n### 二、溫柔行動錦囊\n1. 若想聯繫，傳一句沒有壓力的問候就好，不急著要答案。\n2. 把這幾週的注意力輕輕拉回自己身上，照顧好睡眠與心情。',
        status: '進行中',
        next_remind_date: addDaysIso(7),
        event_role: '尚未定論',
        actual_outcome: '',
        accuracy_rating: '未填寫',
        actual_timing: '',
        review_reflection: '',
        ai_reverse_review: ''
      }
    ],
    logs: [
      {
        log_id: 'LOG-D-01',
        record_id: 'DC-2026-001',
        log_date: '2026-10-28',
        log_type: '遇到關卡',
        content: '會議溝通再次卡住，突然很清楚自己不再適合這個消耗的節奏。',
        matched_symbols: '戊擊刑'
      },
      {
        log_id: 'LOG-D-02',
        record_id: 'DC-2026-001',
        log_date: '2026-11-18',
        log_type: '命運轉折點',
        content: '安頓好離職手續後，意外與家人聊出合夥開小店的溫馨共識。',
        matched_symbols: '馬星,六合'
      },
      {
        log_id: 'LOG-D-03',
        record_id: 'DC-2026-002',
        log_date: '2026-12-16',
        log_type: '做法轉向',
        content: '放下原本大坪數的想法，改看巷弄裡光線好、租金輕鬆的小店面。',
        matched_symbols: '生門,杜門'
      }
    ],
    edges: [
      {
        edge_id: 'EDGE-D-01',
        source_record_id: 'DC-2026-001',
        target_record_id: 'DC-2026-002',
        relation_type: '觸發轉折',
        note: '放手舊職位，才騰出雙手迎來合夥小店'
      }
    ],
    mantras: [
      {
        id: 'MT-G-01',
        tag: '轉折',
        text: '日干擊刑逢驛馬，不必死守消耗之地；溫柔轉身，新緣分往往在下一宮等著你。',
        source_title: '原職位瓶頸與轉向評估',
        created_at: '2026-11-20'
      },
      {
        id: 'MT-G-02',
        tag: '求財',
        text: '生門臨天任而杜門相隨，輕巧慢走、留住緩衝金，比一次重壓更長久安穩。',
        source_title: '與家人合夥小店選址方向',
        created_at: '2026-12-16'
      }
    ]
  };
}

export const DemoStore = {
  load() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (!raw) {
        const seed = getDemoSeed();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      return {
        records: Array.isArray(parsed.records) ? parsed.records : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        edges: Array.isArray(parsed.edges) ? parsed.edges : [],
        mantras: Array.isArray(parsed.mantras) ? parsed.mantras : []
      };
    } catch {
      return getDemoSeed();
    }
  },

  save(data) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
    } catch {}
  },

  reset() {
    const seed = getDemoSeed();
    this.save(seed);
    return seed;
  },

  addRecord(record) {
    const db = this.load();
    db.records.unshift(record);
    this.save(db);
    return db;
  },

  updateRecord(recordId, patch) {
    const db = this.load();
    db.records = db.records.map((r) => r.record_id === recordId ? { ...r, ...patch } : r);
    this.save(db);
    return db;
  },

  deleteRecord(recordId) {
    const db = this.load();
    db.records = db.records.filter((r) => r.record_id !== recordId);
    db.logs = db.logs.filter((l) => l.record_id !== recordId);
    db.edges = db.edges.filter((e) => e.source_record_id !== recordId && e.target_record_id !== recordId);
    this.save(db);
    return db;
  },

  addLog(log) {
    const db = this.load();
    db.logs.push(log);
    this.save(db);
    return db;
  },

  addMantra(mantra) {
    const db = this.load();
    db.mantras.unshift(mantra);
    this.save(db);
    return db;
  },

  deleteMantra(id) {
    const db = this.load();
    db.mantras = db.mantras.filter((m) => m.id !== id);
    this.save(db);
    return db;
  }
};
