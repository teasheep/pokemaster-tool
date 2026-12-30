// 更新日誌 (/updates) 的內容, 新的放最前面。
//   2026-12-24 使用者:「這種新功能還是需要有圖片指引 沒必要在新手教學那邊放 但需要有地方 所以幫我開一下更新日誌」
//   只放「不看圖不知道去哪裡按」的新功能; 小修正與改文案不放
//   圖 = scripts/dev/update-shots.node.mjs (假資料), steps 的順序 = 圖上的 ①②③
//   入口還隱藏著的功能 (排軸工具 / 裝備) 不要寫進來
import type shots from "./update-shots.json";

export type ShotId = keyof typeof shots;
export type UpdateStep = {
  shot: ShotId;
  /** 只在手機 / 只在電腦出現 (兩邊的畫面長得不一樣時) */
  on?: "m" | "pc";
  steps: string[];
  /** 手機的圖上標的東西不一樣時 */
  mSteps?: string[];
};
export type Update = {
  /** 網址 /updates#<id>, 貼給別人直接到這一則 —— 發出去之後不要改 */
  id: string;
  /** 上線日 YYYY-MM-DD */
  date: string;
  title: string;
  /** 在哪裡 */
  where: string;
  parts: UpdateStep[];
  /** 新拍組的 id (照上線日排): 列出卡面 / 名稱 / 上線日, 不用截圖。名稱與日期讀圖鑑, 不在這裡再寫一次 */
  pairs?: string[];
};

export const UPDATES: Update[] = [
  {
    id: "pairs-2027-01",
    date: "2026-12-30",
    title: "1 月新拍組",
    where: "拍組 → 所有遊戲拍組",
    parts: [],
    pairs: ["10369000000", "10369000001", "10113000002", "10244400000", "10357900000", "10294900000"],
  },
  {
    id: "gear",
    date: "2026-12-25",
    title: "裝備套裝",
    where: "我的資源 → 裝備套裝",
    parts: [
      { shot: "gear-list", on: "m", steps: ["開啟「裝備套裝」", "新增套裝"] },
      {
        shot: "gear-form",
        steps: ["新增套裝", "填寫備註，最多 10 個字，道館成員可檢視", "設定白值與傷害加成（自動儲存）", "依屬性、地區、身分標籤篩選，可全部裝備", "點選拍組即可裝備或卸下"],
        mSteps: ["填寫備註，最多 10 個字，道館成員可檢視", "設定白值與傷害加成（自動儲存）", "依屬性、地區、身分標籤篩選，可全部裝備", "點選拍組即可裝備或卸下"],
      },
      { shot: "gear-panel", steps: ["更換拍組的裝備套裝", "編輯套裝內容"] },
    ],
  },
  {
    id: "compare-gear",
    date: "2026-12-25",
    title: "裝備比較",
    where: "道館 → 成員與拍組 → 比較",
    parts: [{ shot: "gear-compare", steps: ["切換至「裝備」，粗體為該欄最高值"] }],
  },
  {
    id: "plan-tabs",
    date: "2026-11-08",
    title: "排刀表分頁與必要拍組",
    where: "道館 → 道館對戰 → 排刀表",
    parts: [
      { shot: "plan", steps: ["新增分頁，全館可檢視，僅建立者可編輯", "指派出戰成員"] },
      { shot: "plan-pick", steps: ["優先列出必要拍組，寶數不足以橘色標示"] },
    ],
  },
  {
    id: "compare",
    date: "2026-11-06",
    title: "成員比較",
    where: "道館 → 成員與拍組 → 比較",
    parts: [{ shot: "compare", steps: ["指定比較拍組", "依寶數排序，可設定多個排序條件", "下載比較圖片"] }],
  },
  {
    id: "potential",
    date: "2026-09-29",
    title: "潛能與備註",
    where: "拍組 → 選擇拍組",
    parts: [{ shot: "potential", steps: ["設定潛能，最多 5 個", "填寫備註，道館成員可檢視"] }],
  },
];
