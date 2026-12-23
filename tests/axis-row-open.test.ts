// 出招列表: 點開沒有東西的招不給點開 (2026-12-23 使用者:「點開沒東西十分問號」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8").replace(/\r\n/g, "\n");

describe("點不點得開 = 點開那一塊有沒有東西", () => {
  it("那一列與手機抽屜都看 canOpen", () => {
    expect(src).toContain("const open = openable && sel === i;");
    expect(src).toContain("onClick={openable ? () => {");
    expect(src).toContain("sheet && sel != null && canOpen(sel);");
  });
  it("RowDetail 與 canOpen 用同一份條件 (多一區只改一邊 = 有東西卻點不開)", () => {
    expect(src.match(/= detailParts\(/g)).toHaveLength(2);
    const detail = src.slice(src.indexOf("function RowDetail({"), src.indexOf("/** 手機抽屜的標題"));
    expect(detail.match(/<Section label/g)).toHaveLength(5); // 效果 / 隨機 / 打 / 給 / 停用 —— 加一區就要一起加進 canOpen
  });
});
