// 招式說明 = 一個 modal, 兩個入口 (2026-12-13 使用者:「招式詳細文字都用統一的icon 點了會跳 modal 之類的 排版可以更像遊戲 這樣可以不用那麼多重複地展開工作」
//   ; 更正:「列表不再展開 還是可以展開 只是不用展開那麼多層」)
//   出招列表點開的那一招: 只展開一層, 最下面一顆 ⓘ (原本的「詳細」第二層拿掉); 出招鍵: 長按 / 右鍵 (原本浮在出招鍵上面的 InfoCard 拿掉)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");
const list = read("src/components/axis/editor/axis-list.tsx");
const pad = read("src/components/axis/editor/battle-pad.tsx");
const info = read("src/components/axis/editor/move-info.tsx");
const detail = list.slice(list.indexOf("function RowDetail("), list.indexOf("function DetailHead("));

describe("出招列表: 只展開一層", () => {
  it("沒有第二層「詳細」", () => {
    expect(detail).not.toMatch(/setMore|aria-expanded=\{more\}|>\s*詳細\s*</);
  });
  it("點開那一招沒有 ⓘ / 往前 / 往後 / 垃圾桶 (12/14: 說明 = 長按或右鍵, 換位置 = 拖曳, 刪 = 那一列右邊的 ×)", () => {
    expect(detail).not.toMatch(/MoveInfoButton|aria-label="往前"|aria-label="往後"|Trash2/);
    expect(list).not.toContain("MoveInfoButton");
  });
  it("列表自己掛一個 modal: 右鍵 = MoveLine 的 onContextMenu, 觸控長按沒移動 = 拖曳那一支的 onHold", () => {
    expect(list).toContain("<MoveInfoDialog of={moveInfo} onClose={() => setMoveInfo(null)} />");
    expect(list).toContain("onContextMenu={onInfo && ((e) => (e.preventDefault(), onInfo()))}");
    expect(list).toContain('onHold: (src) => void (src.kind === "me" && infoFor(src.i)?.()),');
    expect(read("src/components/axis/editor/row-drag.ts")).toContain("if (touch && !moved) return void latest.current.onHold?.(src);");
  });
});

describe("出招鍵: 長按 / 右鍵 = 同一個 modal", () => {
  it("沒有浮在出招鍵上面的說明卡", () => {
    expect(pad).not.toMatch(/function InfoCard|<InfoCard/);
    expect(pad).toContain("<MoveInfoDialog of={infoOf(info)} onClose={() => setInfo(null)} />");
  });
  it("modal 那一條的顏色 = 招式鍵的顏色 (同一支 moveHex; 拍招照拍招屬性)", () => {
    expect(pad).toMatch(/export function moveColor\([\s\S]{0,200}return moveHex\(m, typeId \?\? m\.typeId\)/);
    expect(list).toContain("color: moveColor(pair, m, typeId)");
  });
});

describe("modal 的長相照遊戲", () => {
  it("最上面一條 = 招式鍵同一個上色 (ax-key-fill + --mv) + 屬性徽章 + 名字 (DialogTitle)", () => {
    expect(info).toMatch(/"--mv": color/);
    expect(info).toContain("ax-key-fill");
    expect(info).toContain("typeIconUrl(type)");
    expect(info).toMatch(/<DialogTitle[^>]*>\{name\}<\/DialogTitle>/);
  });
  it("一律走 AxisDialog (桌機置中 / 手機底部抽屜), 說明全文不截斷", () => {
    expect(info).toContain("<AxisDialog");
    expect(info).toMatch(/whitespace-pre-wrap[^"]*">\{desc\}/);
    expect(info).not.toMatch(/line-clamp|truncate[^"]*">\{desc\}/);
  });
});
