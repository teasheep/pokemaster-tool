// 排軸頁的用詞: 圖 + 數字 + 短名詞, 不寫口語 (2026-12-15 使用者:「很多白話文 我覺得太白話了 很掉價 … 打不出傷害 沒開成 這種 都換掉
//   我寧願你只用 icon 也不要這麼白話」)
//   場地那一招 = 圖 + ↻ / + / → / 🚫 (FxMark); 0 傷害 = 🚫 (+ 那一輪的規則原文); 敵方無法行動 = 狀態圖; 引擎的「同步倒數還剩 3, 歸零再放」= 拍招圖 + ⏳ + 3
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { skipView } from "@/lib/axis/row-hints";

const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
const card = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
// 註解不算 (講前科的時候會引用原本的字)
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("排軸頁不寫口語", () => {
  it("出招列表 / 匯出圖卡沒有「打不出傷害 / 沒開成 / 沒重算 / 重新計時 / 沒動 / 照 AI / 照影片 / 對手 N 動 / 吃到」", () => {
    for (const src of [code(list), code(card)]) {
      expect(src).not.toMatch(/打不出傷害|沒開成|沒重算|重新計時|照 AI|>照影片|對手 \{|對手 \$\{|吃到/);
      expect(src).not.toMatch(/"沒動"|>\s*沒動\s*</);
    }
  });

  it("引擎的略過原因翻成短的: 拍招倒數 = 拍招圖 + 數字 (+ 沙漏 = 等歸零再放)", () => {
    expect(skipView("同步倒數還剩 3, 歸零再放")).toEqual({ sync: 3, wait: true, title: "拍招倒數 3：歸零後施放" });
    expect(skipView("同步倒數還剩 2")).toEqual({ sync: 2, wait: false, title: "拍招倒數 2" });
    expect(skipView("沒有次數")).toMatchObject({ text: "次數 0" });
    expect(skipView("沒打中")).toMatchObject({ text: "未命中" });
    expect(skipView("對手全倒")).toMatchObject({ text: "對手全倒" });
  });
});
