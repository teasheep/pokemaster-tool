import { describe, expect, it } from "vitest";

import { emptyDoc, type AxisDoc } from "@/lib/axis/doc";
import type { Span } from "@/lib/axis/engine-types";
import { colId, columnsOf, covers, effectiveSpans, insertCmd, moveCmd, paint, patchCmd, removeCmd, removePair, replacePair, resetEffect, type SpanCol } from "@/lib/axis/spans";

// 引擎回來的樣子 (影片軸 gvg5 馬志士收尾那一份的前段)
const ENGINE: Span[] = [
  { effect: "zone", value: "龍之領域", label: "龍之領域", from: 0, to: 2 },
  { effect: "zone", value: "大地領域", ex: true, label: "EX 大地領域", from: 3, to: 9 },
  { effect: "gaugeAccel", value: true, label: "計量槽加速", from: 3, to: 5 },
];
const N = 10;
const col = (effect: string, value: Span["value"], ex = false): SpanCol => columnsOf(ENGINE, []).find((c) => c.id === colId(effect, value, ex))!;

describe("效果區間的逐招微調", () => {
  it("欄: 每個效果的每一種值一欄, 場地類在前", () => {
    const cols = columnsOf(ENGINE, []);
    expect(cols.map((c) => c.label)).toEqual(["龍之領域", "EX 大地領域", "計量槽加速"]);
  });

  it("引擎判吃不到的那一招自己打開 = 整個 key 釘下來, 同一招的別的值讓位", () => {
    // 第 3 招引擎判 EX 大地領域, 使用者說時間上還在龍之領域
    const user = paint([], ENGINE, col("zone", "龍之領域"), 3, 3, true, N);
    expect(user.every((s) => s.effect === "zone")).toBe(true);
    const eff = effectiveSpans(user, ENGINE);
    expect(covers(eff, col("zone", "龍之領域"), 3)).toBe(true);
    expect(covers(eff, col("zone", "大地領域", true), 3)).toBe(false);
    expect(covers(eff, col("zone", "大地領域", true), 4)).toBe(true);
    // 沒動的 key 照引擎
    expect(covers(eff, col("gaugeAccel", true), 4)).toBe(true);
    expect(user).toContainEqual(expect.objectContaining({ value: "龍之領域", from: 0, to: 3 }));
  });

  it("一個 key 每一格都關掉 = value false (引擎就整個拿掉), 欄還留著才點得回來", () => {
    const user = paint([], ENGINE, col("gaugeAccel", true), 0, N - 1, false, N);
    expect(user).toEqual([{ effect: "gaugeAccel", value: false, label: "計量槽加速", from: 0, to: N - 1 }]);
    expect(effectiveSpans(user, ENGINE).some((s) => s.effect === "gaugeAccel")).toBe(false);
    expect(columnsOf([], user, columnsOf(ENGINE, [])).some((c) => c.effect === "gaugeAccel")).toBe(true);
    // 再打開一格
    const back = paint(user, ENGINE, col("gaugeAccel", true), 7, 7, true, N);
    expect(back).toEqual([{ effect: "gaugeAccel", value: true, label: "計量槽加速", from: 7, to: 7 }]);
  });

  it("拖一段 (a > b 也可以)", () => {
    const user = paint([], ENGINE, col("gaugeAccel", true), 8, 6, true, N);
    expect(user).toEqual([{ effect: "gaugeAccel", value: true, label: "計量槽加速", from: 3, to: 8 }]);
  });

  it("回到引擎的判斷", () => {
    const user = paint([], ENGINE, col("gaugeAccel", true), 0, 0, true, N);
    expect(resetEffect(user, "gaugeAccel")).toEqual([]);
  });
});

describe("出招改了, 釘過的區間跟著位置挪", () => {
  const doc = (spans: Span[]): AxisDoc => ({ ...emptyDoc("8110", 0), team: [{ id: "a", state: null, grid: null, gear: null }], script: Array.from({ length: 4 }, () => ({ actor: 0, moveId: 1 })), spans, enemy: [{ t: 1, foe: 0 }] });
  const z = (from: number, to: number): Span => ({ effect: "zone", value: "龍之領域", from, to });

  it("插在中間: 後面的往後挪; 影片的敵方出招推不出位置 (一招秒數都沒有) 才拿掉", () => {
    const d = insertCmd(doc([z(0, 1), z(3, 3)]), 2, { actor: 0, moveId: 2 });
    expect(d.spans.map((s) => [s.from, s.to])).toEqual([[0, 1], [4, 4]]);
    expect(d.enemy).toBeUndefined();
  });
  it("加在最後: 一路蓋到最後一招的效果延伸過去", () => {
    expect(insertCmd(doc([z(1, 3)]), 4, { actor: 0, moveId: 2 }).spans).toEqual([z(1, 4)]);
    expect(insertCmd(doc([z(0, 1)]), 4, { actor: 0, moveId: 2 }).spans).toEqual([z(0, 1)]);
  });
  it("刪一招: 後面的往前, 整段只剩那一招的就消失", () => {
    expect(removeCmd(doc([z(0, 1), z(2, 2), z(3, 3)]), 2).spans.map((s) => [s.from, s.to])).toEqual([[0, 1], [2, 2]]);
  });
  it("換位置不動區間", () => {
    const d = doc([z(0, 1)]);
    expect(moveCmd(d, 0, 3).spans).toEqual(d.spans);
  });
  it("旗標: false 拿掉, 但要害的 false = 不要害要留著", () => {
    let d = patchCmd(doc([]), 1, { passiveProcs: true, crit: false });
    expect(d.script[1]).toEqual({ actor: 0, moveId: 1, passiveProcs: true, crit: false });
    d = patchCmd(d, 1, { passiveProcs: false, crit: undefined });
    expect(d.script[1]).toEqual({ actor: 0, moveId: 1 });
  });
  it("換掉 / 拿掉一對: 那一對的出招一起走, 後面的人 actor 往前補", () => {
    const d: AxisDoc = { ...emptyDoc("8110", 0), team: ["a", "b", "c"].map((id) => ({ id, state: null, grid: null, gear: null })), script: [{ actor: 0, moveId: 1 }, { actor: 1, moveId: 2 }, { actor: 2, moveId: 3 }], spans: [] };
    expect(removePair(d, 1).script).toEqual([{ actor: 0, moveId: 1 }, { actor: 1, moveId: 3 }]);
    expect(replacePair(d, 1, "x").script).toEqual([{ actor: 0, moveId: 1 }, { actor: 2, moveId: 3 }]);
    expect(replacePair(d, 1, "x").team[1].id).toBe("x");
  });
});
