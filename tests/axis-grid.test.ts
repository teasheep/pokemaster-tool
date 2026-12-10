// 排軸工具 · 石盤格子的規則 (src/components/axis/team/grid-state.ts)
import { describe, expect, it } from "vitest";

import { fixGrid, gridCap, gridProblems, litOf, manualOf, reachable, toggleCell, usedEnergy, type GridCell } from "@/components/axis/team/grid-state";

const cell = (cellId: string, x: number, y: number, energy: number, level = 1, extra: Partial<GridCell> = {}): GridCell => ({
  cellId, x, y, energy, level, kind: "stat", name: cellId, free: false, selectable: true, ...extra,
});
// 中心 (0,0) 往右一條路 A(自動) → B → C; 中心上面一格 D (能量 0 的擴大格, 寶2); 左邊遠處 F (碰不到)
const A = cell("A", 1, 0, 0, 1, { free: true, selectable: false });
const B = cell("B", 2, 0, 5);
const C = cell("C", 3, 0, 10, 3);
const D = cell("D", 0, 1, 0, 2);
const F = cell("F", -3, 0, 3);
const cells = [A, B, C, D, F];
const opt = { bonusLevel: 5, cap: 70 };

describe("亮著的格子 / 能量", () => {
  it("自動格一定亮著、不花能量; 存檔只存手動點的", () => {
    expect([...litOf(cells, [])]).toEqual(["A"]);
    expect(usedEnergy(cells, litOf(cells, ["B", "C"]))).toBe(15);
    expect(manualOf(cells, ["A", "C", "B", "不在盤上"])).toEqual(["B", "C"]);
  });
  it("段數 → 能量上限 60/62/…/70", () => {
    expect(gridCap(0)).toBe(60);
    expect(gridCap(2)).toBe(64);
    expect(gridCap(5)).toBe(70);
  });
  it("走得到的格子: 從中心與自動格出發", () => {
    expect(reachable(cells, litOf(cells, ["B", "C"])).has("C")).toBe(true);
    expect(reachable(cells, litOf(cells, ["C"])).has("C")).toBe(false);
  });
});

describe("點一格", () => {
  it("相鄰才能點 (中心 / 自動格 / 已點的格子旁邊)", () => {
    expect(toggleCell(cells, [], "B", opt)).toEqual({ ok: true, picked: ["B"] });
    expect(toggleCell(cells, [], "D", opt)).toEqual({ ok: true, picked: ["D"] });
    expect(toggleCell(cells, [], "C", opt)).toMatchObject({ ok: false, why: "要先點旁邊的格子" });
    expect(toggleCell(cells, [], "F", opt)).toMatchObject({ ok: false });
  });
  it("寶數不夠點不了", () => {
    expect(toggleCell(cells, ["B"], "C", { bonusLevel: 2, cap: 70 })).toMatchObject({ ok: false, why: "寶3 才能點" });
    expect(toggleCell(cells, [], "D", { bonusLevel: 1, cap: 70 })).toMatchObject({ ok: false, why: "寶2 才能點" });
  });
  it("超覺醒當寶5", () => {
    expect(toggleCell(cells, ["B"], "C", { bonusLevel: 9, cap: 70 }).ok).toBe(true);
  });
  it("能量不夠點不了", () => {
    expect(toggleCell(cells, ["B"], "C", { bonusLevel: 5, cap: 12 })).toMatchObject({ ok: false });
  });
  it("拿掉會讓後面斷開的不能拿; 末端的可以拿", () => {
    expect(toggleCell(cells, ["B", "C"], "B", opt)).toMatchObject({ ok: false });
    expect(toggleCell(cells, ["B", "C"], "C", opt)).toEqual({ ok: true, picked: ["B"] });
  });
  it("引擎標 selectable=false 的格子點不了", () => {
    const X = cell("X", 1, 0, 0, 1, { selectable: false });
    expect(toggleCell([X], [], "X", opt)).toMatchObject({ ok: false, why: "這一格不能點" });
  });
  it("學院拍組: 學招格最多 3 格 (第 4 格擋下; 拿掉一格就又能點)", () => {
    const L = (id: string, x: number) => ({ ...cell(id, x, 0, 0, 1), kind: "learn" as const });
    const ls = [L("L1", 1), L("L2", 2), L("L3", 3), L("L4", 4)];
    expect(toggleCell(ls, ["L1", "L2", "L3"], "L4", opt)).toMatchObject({ ok: false, why: "學招格最多 3 格" });
    expect(toggleCell(ls, ["L1", "L2", "L3"], "L3", opt)).toEqual({ ok: true, picked: ["L1", "L2"] });
    expect(toggleCell(ls, ["L1", "L2"], "L3", opt)).toEqual({ ok: true, picked: ["L1", "L2", "L3"] });
  });
  it("自動格不能動", () => {
    expect(toggleCell(cells, [], "A", opt).ok).toBe(false);
  });
});

describe("改了寶數 / 段數之後, 存著的格子", () => {
  it("寶數不夠的、斷開的標出來; 能量超過的只報數字", () => {
    expect(gridProblems(cells, ["B", "C"], { bonusLevel: 2, cap: 70 })).toMatchObject({ locked: ["C"], cut: [], used: 5 });
    expect(gridProblems(cells, ["C"], opt)).toMatchObject({ locked: [], cut: ["C"] });
    expect(gridProblems(cells, ["B", "C"], { bonusLevel: 5, cap: 12 })).toMatchObject({ over: 3 });
  });
  it("按一下才拿掉 (寶數不夠 + 斷開); 能量超過的不幫他挑", () => {
    expect(fixGrid(cells, ["B", "C", "D"], { bonusLevel: 2, cap: 70 })).toEqual(["B", "D"]);
    expect(fixGrid(cells, ["B", "C"], { bonusLevel: 5, cap: 12 })).toEqual(["B", "C"]);
  });
});
