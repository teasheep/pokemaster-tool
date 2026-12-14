// 全體招式的同一個事件收成一顆 (2026-12-14 使用者:「如果是全體的狀態或全體的效果 UI 可以再改善一下 不然三個都寫 看起來很冗」)
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { groupAllTargets } from "@/lib/axis/chances";
import type { Chance } from "@/lib/axis/engine-types";

const ev = (id: string, target: number | undefined, extra: Partial<Exclude<Chance, { what: "pick" }>> = {}): Chance => ({
  id, what: "effect", label: "對手畏縮", target, p: 0.3, def: false, on: false, set: false, ...extra,
});

describe("groupAllTargets", () => {
  it("三隻都一樣 = 一組, 點一下三個一起切", () => {
    const g = groupAllTargets([ev("a|0", 0), ev("a|1", 1), ev("a|2", 2)]);
    expect(g).toHaveLength(1);
    expect(g[0]!.targets).toEqual([0, 1, 2]);
    expect(g[0]!.ally).toBe(false);
  });

  it("改過其中一隻 = 那隻自己一組, 其他兩隻照舊收在一起", () => {
    const g = groupAllTargets([ev("a|0", 0), ev("a|1", 1, { on: true, set: true }), ev("a|2", 2)]);
    expect(g.map((x) => x.targets)).toEqual([[0, 2], [1]]);
  });

  it("機率不同的不收", () => {
    const g = groupAllTargets([ev("a|0", 0), ev("a|1", 1, { p: 0.5 })]);
    expect(g).toHaveLength(2);
  });

  it("不同種的事件不收在一起; 沒有對象的不收", () => {
    const crit = (id: string, t: number): Chance => ({ id, what: "crit", label: "要害", target: t, p: 0.3, def: false, on: false, set: false });
    const g = groupAllTargets([ev("a|0", 0), crit("c|0", 0), ev("a|1", 1), crit("c|1", 1), ev("solo", undefined), ev("solo2", undefined)]);
    expect(g.map((x) => x.members.map((m) => m.id))).toEqual([["a|0", "a|1"], ["c|0", "c|1"], ["solo"], ["solo2"]]);
  });

  it("對手讓我方中的 (kind foe) 算我方, 不跟對手的同名事件收在一起", () => {
    const g = groupAllTargets([ev("p|0", 0, { label: "中毒", kind: "foe" }), ev("p|1", 1, { label: "中毒", kind: "foe" }), ev("q|0", 0, { label: "中毒" })]);
    expect(g.map((x) => [x.targets, x.ally])).toEqual([[[0, 1], true], [[0], false]]);
  });

  it("多選一不收 (每一隻抽到什麼才是重點)", () => {
    const pick = (id: string, t: number): Chance => ({ id, what: "pick", target: t, options: ["攻擊", "防禦"], probs: [0.5, 0.5], def: 0, pick: 0, set: false });
    expect(groupAllTargets([pick("r|0", 0), pick("r|1", 1)])).toHaveLength(2);
  });
});

describe("收在哪裡", () => {
  const src = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  it("收著的那一列收, 點開那一招 (RowDetail / 抽屜) 一隻一顆 —— 逐隻改在那裡", () => {
    expect(src).toContain("random={randomOf(i, 19, !r?.chances, false, false)}");
    expect(src).toContain("group: !open");
  });
  it("chances.ts 不可以標 use client", () => {
    expect(readFileSync("src/lib/axis/chances.ts", "utf8")).not.toMatch(/^["']use client["']/m);
  });
});
