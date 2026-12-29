# 角色與 Google Flow 動畫替換指南

這是一個獨立的 **新中式國風水彩 2D 動態卡片 Demo**。所有角色圖片與影片都集中在單一設定檔管理，日後您用 **Google Flow** 或其他工具做好角色後，**1 分鐘內即可完成替換**！

## 1. 先在網頁內「免改程式」即時預覽
打開網站右上角的 **「角色換裝」** 按鈕，可以直接從電腦／手機挑選：
- `.png` / `.jpg` / `.webp`（靜態水彩立繪）
- `.mp4` / `.webm`（Google Flow 匯出的 3～6 秒循環角色微動影片）

系統會立刻把您的素材套進 2.5D 動態卡片框（保留呼吸微擺、八卦星環、金箔反光與粒子氛圍），讓您當場確認效果！

## 2. 永久替換檔案路徑
若確定採用新版角色，請將檔案放到下方位置（或將新檔交給我，我幫您一併複製與調整）：

```
qimen-card-demo/
├── assets/
│   ├── characters/
│   │   ├── mentor_calm.jpg        # 澄靜傾聽（平靜表情或 calm.mp4）
│   │   ├── mentor_joy.jpg         # 溫煦吉兆（微笑表情或 joy.mp4）
│   │   └── mentor_thoughtful.jpg  # 柔聲叮嚀（沉思表情或 thoughtful.mp4）
│   └── ui/
│       └── card_back_guofeng.jpg  # 九宮格符卡背面（3:4 直向）
└── js/
    └── character-config.js        # 修改 name / title / sealText / mediaType 與路徑
```

## 3. Google Flow 製作建議規格
- **比例**：直向 `3:4`（最貼合 2D 角色卡片框）
- **長度**：約 4～6 秒、**首尾動作平緩可無縫循環**（輕微呼吸、衣袂微揚、眨眼、微微笑意）
- **格式**：`.mp4`（H.264）或 `.webm`，建議單支檔案壓在 3～6 MB 以內讓手機秒開。
- **切換為影片模式**：在 `js/character-config.js` 將 `mediaType: 'image'` 改為 `mediaType: 'video'`，並把 `assets` 副檔名改為 `.mp4` 即可。
