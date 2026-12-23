// AI 軸加 / 拿掉對手的一動 (12/14 使用者「可以自己根據這個關卡的對手技能增加或減少對面的出招」; 引擎 enemyEdit add / remove, sim 892d73a8)
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import { enemyEditForRun } from "@/lib/axis/engine";
import { addAiFoe, moveAiFoeAdd, removeAiFoe, removeAiFoeAdd, shiftFoeAfter } from "@/lib/axis/foe-order";

const base = (extra: Partial<AxisDoc> = {}): AxisDoc => ({ v: 1, dcId: "8110", stage: 0, team: [], orders: [], script: [], spans: [], ...extra });

describe("doc: 拿掉 = enemyEdit remove, 多加 = foeAdds", () => {
  it("normalizeDoc 留得住 remove (那一格其他改法丟掉) 與 foeAdds, id 不合規則的丟掉", () => {
    const d = normalizeDoc({
      ...base(),
      enemyEdit: [{ foe: 0, n: 2, remove: true, moveId: 5 }, { foe: 1, n: 0, moveId: 7 }],
      foeAdds: [{ foe: 1, moveId: 280, after: 3, id: "a1" }, { foe: 0, moveId: 65, after: 0, id: "壞掉" }, { foe: 5, moveId: 1, after: 0, id: "a2" }],
    })!;
    expect(d.enemyEdit).toEqual([{ foe: 0, n: 2, remove: true }, { foe: 1, n: 0, moveId: 7 }]);
    expect(d.foeAdds).toEqual([{ foe: 1, moveId: 280, after: 3, id: "a1" }]);
  });
  it("送引擎: 多加的一動併進 enemyEdit 的 add", () => {
    expect(enemyEditForRun(base())).toEqual({});
    expect(enemyEditForRun(base({ enemyEdit: [{ foe: 0, n: 1, remove: true }], foeAdds: [{ foe: 2, moveId: 9, after: -1, id: "a1" }] }))).toEqual({
      enemyEdit: [{ foe: 0, n: 1, remove: true }, { foe: 2, add: true, moveId: 9, after: -1, id: "a1" }],
    });
  });
});

describe("foe-order: 加 / 拿掉 / 拖 / 我方插刪時跟著挪", () => {
  it("加: id 照順序編, 刪過的號碼不重用", () => {
    let d = addAiFoe(base(), 0, 65, 2);
    d = addAiFoe(d, 1, 280, 4);
    expect(d.foeAdds!.map((a) => a.id)).toEqual(["a1", "a2"]);
    d = removeAiFoeAdd(d, "a1");
    d = addAiFoe(d, 2, 1, 0);
    expect(d.foeAdds!.map((a) => a.id)).toEqual(["a2", "a3"]);
    expect(removeAiFoeAdd(removeAiFoeAdd(d, "a2"), "a3").foeAdds).toBeUndefined();
  });
  it("拖 = 改那一筆的 after; 我方插一招 → after 跟著 +1", () => {
    const d = moveAiFoeAdd(addAiFoe(base(), 0, 65, 2), "a1", 5);
    expect(d.foeAdds![0]!.after).toBe(5);
    expect(shiftFoeAfter(d, { insert: 3 }).foeAdds![0]!.after).toBe(6);
  });
  it("拿掉 AI 本來的那一格: 那一格原本改的招式 / 位置一起丟", () => {
    const d = removeAiFoe(base({ enemyEdit: [{ foe: 0, n: 1, moveId: 4, after: 2 }, { foe: 1, n: 0, moveId: 3 }] }), 0, 1);
    expect(d.enemyEdit).toEqual([{ foe: 0, n: 1, remove: true }, { foe: 1, n: 0, moveId: 3 }]);
  });
});

describe("出招列表", () => {
  const list = fs.readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  it("拿掉的那一格不畫; 多加的一動用 id 認 (n 是 null)", () => {
    expect(list).toContain("if (e.removed) continue;");
    expect(list).toContain("key: `a${e.id}`");
    expect(list).toContain("result.enemyRows.filter((e) => !e.removed).map((e) => (e.v != null ? `v${sent[e.v] ?? `?${e.v}`}` : e.added ? `a${e.id}` : `e${e.foe}:${e.n}`))");
  });
  it("＋ 對手: 影片軸 / AI 軸都有 (AI 軸寫 foeAdds)", () => {
    expect(list).not.toContain("{editable && followsVideoEnemy(doc) && (\n          <AddFoe");
    expect(list).toContain("edit((d) => addFoe(d, ");
    expect(list).toContain("onRemove={editable ? foeRemover(x) : undefined}");
  });
});
