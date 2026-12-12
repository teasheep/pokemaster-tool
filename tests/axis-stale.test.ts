// 排軸: 引擎還在算的那段時間, 舊結果照「哪一招還是同一招」對到現在的軸上 (lib/axis/stale.ts; 2026-12-12 第四輪「卡一下 然後所有東西動一下 畫面閃一下」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { alignResult, alignScript, optimisticAvail, pendingBefore } from "@/lib/axis/stale";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Avail, Cmd, EngineResult, Row } from "@/lib/axis/engine-types";

const c = (actor: number, moveId: number): Cmd => ({ actor, moveId });
const doc = (script: Cmd[]): AxisDoc => ({ v: 1, dcId: "x", stage: 0, team: [], orders: [], script, spans: [] });
const row = (i: number, dmg: number): Row => ({ i, actor: 0, sync: false, moveId: 1, t: i * 1000, wall: null, dmg, lo: dmg, hi: dmg, crit: null, miss: false, late: false, lock: null, gauge: null, cd: null, skip: null, passives: [] });
const result = (rows: Row[], spans: EngineResult["spans"] = []): EngineResult =>
  ({ score: 0, perActor: [], rows, foes: [], limit: 180_000, opening: null, end: { t: 0, gauge: null, cd: null }, spans }) as unknown as EngineResult;

describe("alignScript", () => {
  it("接在最後: 前面全部照舊, 新的那一招沒有對應", () => {
    expect(alignScript([c(0, 1), c(1, 2)], [c(0, 1), c(1, 2), c(2, 3)])).toEqual([0, 1, null]);
  });
  it("插在中間: 前後相同的照舊 (後面那幾招往後挪一格)", () => {
    expect(alignScript([c(0, 1), c(1, 2), c(2, 3)], [c(0, 1), c(0, 9), c(1, 2), c(2, 3)])).toEqual([0, null, 1, 2]);
  });
  it("刪掉一招: 剩下的對回原本的位置", () => {
    expect(alignScript([c(0, 1), c(1, 2), c(2, 3)], [c(0, 1), c(2, 3)])).toEqual([0, 2]);
  });
  it("改了一招 (例如開關): 那一招沒有對應", () => {
    expect(alignScript([c(0, 1), c(1, 2)], [c(0, 1), { ...c(1, 2), crit: true }])).toEqual([0, null]);
  });
});

describe("alignResult", () => {
  it("插在中間: 後面每一列拿的是自己那一招的數字, 不是舊的第 i 招 (原本對錯列)", () => {
    const prev = doc([c(0, 1), c(1, 2), c(2, 3)]);
    const next = doc([c(0, 1), c(0, 9), c(1, 2), c(2, 3)]);
    const r = alignResult(result([row(0, 10), row(1, 20), row(2, 30)]), prev, next)!;
    expect(r.rows.map((x) => [x.i, x.dmg])).toEqual([[0, 10], [2, 20], [3, 30]]);
  });
  it("效果區間的頭尾跟著挪 (中間夾的新招照樣算在區間裡)", () => {
    const prev = doc([c(0, 1), c(1, 2), c(2, 3)]);
    const next = doc([c(0, 1), c(0, 9), c(1, 2), c(2, 3)]);
    const r = alignResult(result([], [{ effect: "e", value: true, from: 0, to: 2 }]), prev, next)!;
    expect(r.spans).toEqual([{ effect: "e", value: true, from: 0, to: 3 }]);
  });
  it("同一份軸 = 原封不動 (同一個物件, memo 不會白算)", () => {
    const d = doc([c(0, 1)]);
    const res = result([row(0, 1)]);
    expect(alignResult(res, d, d)).toBe(res);
  });
});

describe("出招鍵的樂觀狀態", () => {
  const avail: Avail = {
    t: 0, cd: 0, gauge: 5, sync: [true, true, true], syncWhy: [null, null, null],
    moves: { 0: { 1: { ok: true, left: 1, cost: 2 }, 2: { ok: true, left: null, cost: 1 } } },
  };
  it("剛按的那一招: 次數 -1 (到 0 = 不能按) / 計量槽扣掉", () => {
    const a = optimisticAvail(avail, [c(0, 1)])!;
    expect(a.moves[0]![1]).toMatchObject({ left: 0, ok: false });
    expect(a.gauge).toBe(3);
    expect(avail.moves[0]![1]!.left).toBe(1); // 不改到原本那一份
  });
  it("拍招按了 = 三對都還不能放", () => {
    expect(optimisticAvail(avail, [{ actor: 1, sync: true }])!.sync).toEqual([false, false, false]);
  });
  it("還沒算到的那一段 = 緊接在 at 前面、沒有對應的那幾招", () => {
    expect(pendingBefore([0, 1, null, null], 4)).toEqual([2, 3]);
    expect(pendingBefore([0, null, 1], 3)).toEqual([]);
  });
});

describe("算的期間不淡、不閃 (原本整塊淡到 70% / 每一列淡到 40%, 結果回來再亮回來)", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("出招鍵 / 傷害 / 每一對打了幾成 都沒有 stale 時的 opacity", () => {
    expect(read("src/components/axis/editor/battle-pad.tsx")).not.toMatch(/stale && "opacity-/);
    expect(read("src/components/axis/editor/axis-list.tsx")).not.toMatch(/stale && "opacity-/);
    expect(read("src/components/axis/editor/axis-editor.tsx")).not.toMatch(/stale && "opacity-/);
  });
  it("分數旁的轉圈是絕對定位 (出現 / 消失不推分數)", () => {
    expect(read("src/components/axis/editor/stage-hero.tsx")).toMatch(/Loader2[^>]*className="absolute/);
  });
});
