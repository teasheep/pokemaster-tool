// 12/14 使用者:「你還是去學遊戲好了 這種會跟著狀態變換的招式 就直接幫我變換過去 然後拍招再小一點點 跟其他招間距小多一點
//   然後太晶招跟拍招一樣 用icon 加把兩邊的稍微有點間距的挪開」「招式字 … 4個中文字加一個標點符合一行左右的大小」
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import type { EngineMove, EnginePair } from "@/lib/axis/engine-types";
import { slotsOf } from "@/lib/axis/pad-slots";

const mv = (moveId: number, name: string, x: Partial<EngineMove> = {}): EngineMove => ({
  moveId, name, typeId: 11, power: 0, gauge: 2, uses: null, trainer: false, category: "status", target: 0, ally: false, role: "status",
  scoring: null, charge: false, unlock: null, chips: [], desc: "", ...x,
});
const pair = (moves: EngineMove[]) => ({ moves }) as unknown as EnginePair;
const FORM = "目前的形態沒有這一招 (選形態之後招式欄整組換掉)";
// 大吾 & 代歐奇希斯 (引擎實際回的順序與 why, 8110 第 1 關)
const deoxys = pair([
  mv(10901, "試試看吧!"), mv(10907, "著重攻擊!"), mv(10908, "速戰速決!"), mv(10909, "徹底防禦!"),
  mv(354, "精神突進"), mv(182, "守住"), mv(428, "意念頭錘"), mv(322, "宇宙力量"), mv(105, "自我再生"), mv(104, "影子分身"), mv(334, "鐵壁"),
]);
const names = (xs: (EngineMove | null)[]) => xs.map((m) => m?.name ?? null);

describe("四格照目前的狀態換 (pad-slots.ts)", () => {
  it("代歐奇希斯: 還沒選形態 = 四個選形態的招; 選了攻擊形態 = 四格整組換掉, 其他形態的招不出現", () => {
    const start = slotsOf(deoxys, Object.fromEntries([354, 182, 428, 322, 105, 104, 334].map((id) => [id, { ok: false, why: FORM }])));
    expect(names(start.slots)).toEqual(["試試看吧!", "著重攻擊!", "速戰速決!", "徹底防禦!"]);
    expect(start.rest).toEqual([]);
    const atk = slotsOf(deoxys, Object.fromEntries([10901, 10907, 10908, 10909, 105, 104, 334].map((id) => [id, { ok: false, why: FORM }])));
    expect(names(atk.slots)).toEqual(["精神突進", "守住", "意念頭錘", "宇宙力量"]);
    expect(atk.rest).toEqual([]);
  });
  it("超級進化: 換掉的那一格原地換成超級進化之後的招, 其他格不動", () => {
    const absol = pair([mv(44, "咬住"), mv(289, "搶奪"), mv(6131, "出奇一擊・正"), mv(10487, "還沒有結束!"), mv(6132, "出奇一擊・反", { extra: true, unlock: "拍招超級進化之後 · 自己的HP不到50%時" })]);
    const before = slotsOf(absol, { 6132: { ok: false, why: "超級進化之後才有這一招" } });
    expect(names(before.slots)).toEqual(["咬住", "搶奪", "出奇一擊・正", "還沒有結束!"]);
    expect(before.tera).toBeNull();
    const after = slotsOf(absol, { 6131: { ok: false, why: "超級進化之後這一格換成別的招式了" }, 6132: { ok: false, why: "還沒開放 (自己的HP不到50%時)" } });
    expect(names(after.slots)).toEqual(["咬住", "搶奪", "出奇一擊・反", "還沒有結束!"]);
  });
  it("太晶招不佔格, 極巨招排在下面; 舊引擎 (沒有 avail) 照前四招", () => {
    const p = pair([mv(1, "a"), mv(2, "b"), mv(3, "c"), mv(4, "d"), mv(5, "太晶爆發", { extra: true }), mv(6, "極巨閃電", { extra: true, max: true })]);
    const r = slotsOf(p, {});
    expect(names(r.slots)).toEqual(["a", "b", "c", "d"]);
    expect(r.tera?.name).toBe("太晶爆發");
    expect(names(r.rest)).toEqual(["極巨閃電"]);
    expect(names(slotsOf(deoxys, undefined).slots)).toEqual(["試試看吧!", "著重攻擊!", "速戰速決!", "徹底防禦!"]);
  });
});

describe("試排的三個版本拿掉了 (12/14「你給我的三個都沒辦法看」), 留圓鍵", () => {
  it("沒有切換、沒有 data-ax-pad", () => {
    expect(fs.existsSync("src/components/axis/editor/pad-variants.tsx")).toBe(false);
    expect(fs.readFileSync("src/app/globals.css", "utf8")).not.toContain("data-ax-pad");
  });
});

describe("鎖住的招 = 兩條細線打一個 X (12/14「用鎖鍊鎖X型」→「鎖鏈細細的兩條就好 不用那麼多細節」)", () => {
  const pad = fs.readFileSync("src/components/axis/editor/battle-pad.tsx", "utf8");
  it("一角拉到對角的兩條線, 線寬不跟著拉伸; 鎖頭圖示不再用", () => {
    const c = pad.slice(pad.indexOf("function ChainX()"), pad.indexOf("function ChainX()") + 700);
    expect(c).toContain('d="M6 8 L94 92 M94 8 L6 92"');
    expect(c).toContain('vectorEffect="non-scaling-stroke"');
    expect(c).not.toMatch(/<rect/);
    expect(pad).toContain("{locked && <ChainX />}");
    expect(pad).not.toMatch(/<Lock /);
  });
});

describe("出招鍵: 太晶 / 極巨在四招下面一排", () => {
  const pad = fs.readFileSync("src/components/axis/editor/battle-pad.tsx", "utf8");
  it("太晶也在那一排 (不嵌進四招中間), 多一顆寶石 (屬性圖)", () => {
    expect(pad).toContain('<div className="ax-keys">');
    expect(pad).toContain("const extra = tera ? [tera, ...rest] : rest;");
    expect(pad).not.toMatch(/function TeraKey|data-tera/);
    const t = pad.slice(pad.indexOf("function SpecialKey("), pad.indexOf("function SpecialKey(") + 2200);
    expect(t).toContain("typeGlyphUrl(type)");
    expect(t).toContain("<Pips n={s.cost} wait={s.wait} />");
    expect(t).toContain("{s.left}/{m.uses}");
    expect(t).toContain("label={m.name}");
  });
  it("計量槽格數回到次數那一行 (桌機也是), 圓的上緣那一份拿掉", () => {
    expect(pad).not.toContain("ax-key-pips");
    expect(fs.readFileSync("src/app/globals.css", "utf8")).not.toContain("ax-key-pips");
  });
});
