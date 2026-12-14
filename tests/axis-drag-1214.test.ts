// 12/14 使用者 (排軸頁出招列表):
//   「接在第 N 招後面」「這種顯示方式跟表示方式都不要 幫我改成右邊全部的技能是可以拖曳的 然後可以自己根據這個關卡的對手技能增加或減少對面的出招」
//   「有拖曳以後 也不需要原本的上下箭頭 然後垃圾桶改成X 固定在右邊這樣」
//   「拍招按鈕再大一點 然後右邊如果是拍招的話 用原本遊戲的那個icon 不要用自己話的醜醜六邊形 然後加個淺淺的底色」
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dropSlot } from "@/components/axis/editor/row-drag";
import { addVideoFoe, removeVideoFoe } from "@/lib/axis/foe-order";
import { enemyForRun, type AxisDoc } from "@/lib/axis/doc";

const read = (f: string) => readFileSync(f, "utf8").split("\r\n").join("\n");
const list = read("src/components/axis/editor/axis-list.tsx");
const pad = read("src/components/axis/editor/battle-pad.tsx");
const editor = read("src/components/axis/editor/axis-editor.tsx");
const css = read("src/app/globals.css");

describe("拖曳的落點", () => {
  it("= 中線在指標上面的有幾個", () => {
    expect(dropSlot([10, 30, 50], 0)).toBe(0);
    expect(dropSlot([10, 30, 50], 31)).toBe(2);
    expect(dropSlot([10, 30, 50], 99)).toBe(3);
  });
});

describe("影片軸: 加 / 拿掉對手的一動", () => {
  const base = {
    dcId: 1, stage: 1, team: [], spans: [],
    script: [{ actor: 0, moveId: 1, vt: 5 }, { actor: 0, moveId: 2, vt: 10 }, { actor: 0, moveId: 3, vt: 15 }],
    enemy: [{ t: 7, foe: 0, moveId: 9 }, { t: 12, foe: 1, moveId: 8 }],
  } as unknown as AxisDoc;
  it("加在最後 (接在我方第 n−1 招後面): 整份補上 after, 新的那一筆 pinned + added; 送引擎時 added / pinned 拿掉", () => {
    const d = addVideoFoe(base, { t: 15.1, foe: 2, moveId: 7 }, 2, [0, 1]);
    expect(d.enemy!.map((e) => e.after)).toEqual([0, 1, 2]);
    expect(d.enemy![2]).toMatchObject({ foe: 2, moveId: 7, pinned: true, added: true });
    const run = enemyForRun(d)!;
    expect(run.map((e) => e.after)).toEqual([0, 1, 2]);
    expect(run.some((e) => "added" in e || "pinned" in e)).toBe(false);
  });
  it("拍招也加得進去 (sync: true)", () => {
    expect(addVideoFoe(base, { t: 1, foe: 0, moveId: 50, sync: true }, -1, [0, 1]).enemy![0]).toMatchObject({ moveId: 50, sync: true, after: -1 });
  });
  it("拿掉第 j 動; 其他照舊", () => {
    expect(removeVideoFoe(base, 0).enemy).toEqual([base.enemy![1]]);
    expect(removeVideoFoe(base, 5)).toBe(base);
  });
});

describe("畫面", () => {
  it("沒有「接在第 N 招後面」: 新的一招一律接在最後", () => {
    expect(pad).not.toMatch(/onClearAfter|第 \{after \+ 1\} 招後/);
    expect(editor).toContain("const at = doc.script.length;");
    expect(editor).not.toMatch(/after=\{sel\}|onClearAfter/);
    expect(list).not.toContain("選了這一招 = 新的一招接在它後面");
  });
  it("沒有往前 / 往後 / 垃圾桶; 每一列右邊固定一個 × (第 5 欄, 可以改才有寬度)", () => {
    expect(list).not.toMatch(/<ArrowUp|<ArrowDown|<Trash2/);
    expect(list).toContain('{onRemove && <RowX title="刪掉這一招" onClick={onRemove} />}');
    expect(list).toContain('{onRemove && <RowX title="拿掉這一動" onClick={onRemove} />}');
    expect(list).toContain("_auto_var(--ax-xcol,0px)]");
    expect(list).toContain('editable && "[--ax-xcol:1.25rem]"');
  });
  it("我方的招 / 對手的一動都拖得動; 放開之後補的那一下 click 吃掉", () => {
    expect(list).toContain('onDragStart={editable ? (e) => dragStart(e, { kind: "me", i }) : undefined}');
    expect(list).toContain("onClickCapture={onClickCapture}");
    expect(css).toMatch(/\.axis-ui li\[data-dragging\] \{[^}]*animation: none/);
  });
  it("影片軸 (與 AI 軸, tests/axis-foe-add-remove.test.ts) 可以加對手的一動 (這一關牠會的招 + 拍招)", () => {
    expect(list).toMatch(/\{editable && \(\s*<AddFoe/);
    expect(list).toContain("followsVideoEnemy(d) ? addVideoFoe(d, ");
    expect(list).toMatch(/function AddFoe\([\s\S]{0,1600}fm\?\.moves\.map[\s\S]{0,400}fm\?\.sync/);
  });
  it("拍招 = 遊戲的拍招圖示 + 淺淺的金色底; 出招鍵的拍招六角放大", () => {
    expect(list).toContain('src="/reference/ui/sync_icon.webp"');
    expect(list).not.toContain("HEX_POINTS");
    expect(list).toContain('cmd.sync ? "bg-(--ax-sync)/12');
    expect(css).toMatch(/@container \(min-width: 15rem\) \{ \.ax-keys \{ --g: 6px; --r: 29px; \} \}/);
  });
});

describe("這份軸的資訊 = 標題旁邊一顆 ⓘ (12/14 「不要在佔用下半部的空間」)", () => {
  const hero = read("src/components/axis/editor/stage-hero.tsx");
  const info = read("src/components/axis/editor/axis-info.tsx");
  it("下半部沒有那一行; 出招鍵上面那一條也沒有; 標題旁邊才有", () => {
    expect(editor).not.toContain("<AxisInfoBar");
    expect(info).not.toContain("export function AxisInfoBar");
    expect(editor).toMatch(/info=\{<AxisInfoButton d=\{axisInfo\}/);
    expect(editor.match(/<AxisInfoButton/g)?.length).toBe(1);
    expect(hero).toMatch(/\{hero\.boss\}<\/h1>\s*\{info\}/);
  });
});

