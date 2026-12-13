// 那一招的細節 (12/13 使用者:「中間這塊的使用體驗很差 沒有確實把層級還有跟其他東西分開 很難理解這在幹嘛 … 不用這麼擠阿 這個區域還要上下拉動的體驗真的很爛欸」)
//   桌機: 展開在那一列底下 (那一列 + 細節一張卡), 不再畫在右邊中間; 手機 (< sm): 底部抽屜
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");
const list = read("src/components/axis/editor/axis-list.tsx");
const editor = read("src/components/axis/editor/axis-editor.tsx");
const detail = list.slice(list.indexOf("function RowDetail("), list.indexOf("function DetailHead("));

describe("不再畫在桌機右邊中間 (inspector portal)", () => {
  it("沒有 portal / inspector; 右邊中間一律是每一對打了幾成", () => {
    expect(list).not.toMatch(/createPortal|inspector[=?:]/);
    expect(editor).not.toMatch(/inspector|setInspector/);
    expect(editor).toMatch(/lg:row-start-3[^"]*">\s*<TeamShare /);
  });
});

describe("展開在那一列底下: 那一列 + 細節一張卡", () => {
  it("同一塊底色包住那一列與細節; 點開的那一列不再重複開關", () => {
    expect(list).toContain(`<div className={cn(open && "rounded-xl bg-(--ax-fill-2)")}>`);
    expect(list).toContain("{open && !narrow && detailOf(i)}");
    expect(list).toContain("toggles={open && !narrow ? [] : [...randomOf(i), ...chipsOf(i, false)]}");
  });
  it("細節不設高度、不在裡面捲", () => {
    expect(detail).not.toMatch(/overflow-y-auto|overflow-auto|max-h-|scroll-fade/);
  });
  it("層級: 中間一項一列 (標籤對齊時間欄), 最下面才是詳細 · 往前 / 往後 / 刪", () => {
    expect(list).toMatch(/function Section\(\{ label, children \}[\s\S]{0,200}col-span-2 flex min-h-8 items-center justify-end/);
    const body = detail.indexOf("<Section label=\"效果\">");
    const foot = detail.indexOf("aria-label=\"往前\"");
    expect(body).toBeGreaterThan(0);
    expect(foot).toBeGreaterThan(body);
    expect(detail.indexOf("<Section label=\"打\">")).toBeLessThan(foot);
  });
  it("碼錶 (當作有出手) 在時機那一列, 不在隨機", () => {
    expect(list).toContain("random={randomOf(i, 19, !r?.chances, false)}");
    expect(list).toContain("force={forceToggle(i, 19)}");
    expect(detail).toMatch(/<Section label="時機">\s*\{force\}/);
  });
});

describe("手機 (< sm): 底部抽屜", () => {
  it("同一份細節, 標題是 DetailHead (DialogTitle); 關掉照舊選著, 刪掉一起關", () => {
    expect(list).toContain('const narrow = useMedia("(max-width: 639.98px)");');
    expect(list).toMatch(/<AxisDialog\s+open\s+onOpenChange=\{\(o\) => !o && setSheet\(false\)\}/);
    expect(list).toContain("{detailOf(i, true)}");
    expect(list).toMatch(/function DetailHead\([\s\S]{0,900}<DialogTitle/);
    expect(detail).toContain("if (sheet) onClose?.();");
  });
});

describe("出招鍵上面那一條: 「接在第 N 招後面」跟我方全體的場地分開", () => {
  it("場地前面一條細線", () => {
    expect(read("src/components/axis/editor/battle-pad.tsx")).toMatch(/<span aria-hidden className="mx-1\.5 h-4 w-px shrink-0 bg-\(--ax-line\) lg:mx-3" \/>\s*<span className="flex min-w-0 overflow-hidden">\{fieldIcons\}<\/span>/);
  });
});
