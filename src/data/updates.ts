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
};

export const UPDATES: Update[] = [
  {
    id: "gear",
    date: "2026-12-24",
    title: "裝備套裝",
    where: "我的資源 → 裝備套裝",
    parts: [
      { shot: "gear-list", on: "m", steps: ["裝備套裝", "新增一套"] },
      {
        shot: "gear-form",
        steps: ["新增一套", "填四個數字，改了就存", "用屬性、地區、身分篩選，可以一次全部加入", "點拍組＝套用，再點一次＝拿掉"],
        mSteps: ["填四個數字，改了就存", "用屬性、地區、身分篩選，可以一次全部加入", "點拍組＝套用，再點一次＝拿掉"],
      },
      { shot: "gear-panel", steps: ["拍組側板可以直接換一套", "修改這一套"] },
    ],
  },
  {
    id: "compare-gear",
    date: "2026-12-24",
    title: "比較全館的裝備",
    where: "道館 → 成員與拍組 → 比較",
    parts: [{ shot: "gear-compare", steps: ["切到「裝備」，粗體＝這一欄最高"] }],
  },
  {
    id: "plan-tabs",
    date: "2026-11-08",
    title: "排刀表分頁、必要拍組",
    where: "道館 → 道館戰 → 排刀表",
    parts: [
      { shot: "plan", steps: ["新增自己的分頁，全館看得到、只有自己能改", "指派成員"] },
      { shot: "plan-pick", steps: ["必要拍組排在上面，寶數不夠的是橘字"] },
    ],
  },
  {
    id: "compare",
    date: "2026-11-06",
    title: "成員比較",
    where: "道館 → 成員與拍組 → 比較",
    parts: [{ shot: "compare", steps: ["選要比的拍組", "點拍組＝照寶數排序，可以疊好幾層", "下載圖片"] }],
  },
  {
    id: "potential",
    date: "2026-09-29",
    title: "潛能、備註",
    where: "拍組 → 點一張卡",
    parts: [{ shot: "potential", steps: ["最多五個潛能", "備註，道館成員看得到"] }],
  },
];
