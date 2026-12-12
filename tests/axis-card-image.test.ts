import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// 匯出圖卡出招那一行 = 排軸頁收著那一列 (axis-list.tsx 的 MoveLine) 逐項同一套 ——
// 2026-12-12 使用者:「那些中束縛 晚一點才開始 差一點就吃到 這類的通通拿掉 你加一個icon … 旁邊寫個機率」
describe("匯出圖卡: 不確定的東西 = 遊戲的圖 + 機率, 不寫字", () => {
  const src = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
  it("出招那一行不寫「要害 N% / 不要害 / 發生 / 沒動 / 手動 / 晚一點才開始」", () => {
    expect(src).not.toMatch(/`要害 \$\{/);
    expect(src).not.toMatch(/text: "(要害|不要害|發生|沒動|手動)"/);
    expect(src).not.toMatch(/"晚一點才開始"|"剛結束"/);
    expect(src).toMatch(/function drawToggle/);
  });
  it("出招那一行沒有骰子 (骰子只剩傷害區間)", () => {
    expect(src).not.toMatch(/dice: true/);
  });
  it("對手身上的效果 (「中束縛」) 拿掉位置再找圖", () => {
    expect(src).toMatch(/\^\(\[中右左\]\)/);
  });
});
