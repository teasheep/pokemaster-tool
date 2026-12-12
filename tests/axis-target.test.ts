// 排軸: 單體招式打對面哪一隻 (2026-12-12 使用者:「攻擊招式要可以選打對面哪一隻欸」「給山葵能不能是箭頭 然後給那個拍組的圖示」)
//   照遊戲: 先點對手選目標, 之後的單體招式打牠; 收著那一列 = 三個點 (點了換下一隻); 給隊友 = 箭頭 + 那一對的卡面
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { Cmd, EnginePair } from "@/lib/axis/engine-types";
import { aimAt, aimable, liveAim, nextTarget, withAim } from "@/lib/axis/target";

const mv = (moveId: number, target: string, ally = false) => ({ moveId, name: `m${moveId}`, target, ally }) as unknown as EnginePair["moves"][number];
const pair = (syncDesc = "給予對手傷害", syncTarget?: string): EnginePair =>
  ({ id: "p", name: "p", moves: [mv(1, "2"), mv(2, "3"), mv(3, "2", true), mv(4, "0")], sync: { name: "s", typeId: 1, desc: syncDesc, ...(syncTarget != null ? { target: syncTarget } : {}) } }) as unknown as EnginePair;
const P = [pair(), pair("給予對手全體傷害"), pair("給予對手全體傷害", "2")];

describe("哪些招吃目標", () => {
  it("對手單體 (引擎 target 2) 才吃; 全體 / 給隊友 / 自己不吃", () => {
    expect(aimable({ actor: 0, moveId: 1 }, P[0])).toBe(true);
    expect(aimable({ actor: 0, moveId: 2 }, P[0])).toBe(false);
    expect(aimable({ actor: 0, moveId: 3 }, P[0])).toBe(false);
    expect(aimable({ actor: 0, moveId: 4 }, P[0])).toBe(false);
  });
  it("拍招: 引擎給了 sync.target 就照它, 沒給看說明有沒有寫全體", () => {
    expect(aimable({ actor: 0, sync: true }, P[0])).toBe(true);
    expect(aimable({ actor: 1, sync: true }, P[1])).toBe(false);
    expect(aimable({ actor: 2, sync: true }, P[2])).toBe(true);
  });
});

describe("這一刻瞄準誰", () => {
  const script: Cmd[] = [{ actor: 0, moveId: 1, target: 2 }, { actor: 0, moveId: 2 }, { actor: 0, moveId: 4 }];
  it("前面最後一招單體打的那隻 (中間夾了全體 / 輔助照樣); 都沒有 = 中", () => {
    expect(aimAt(script, 3, P)).toBe(2);
    expect(aimAt(script, 0, P)).toBe(0);
    expect(aimAt([{ actor: 0, moveId: 1 }], 1, P)).toBe(0);
  });
  it("牠倒下了 = 還活著的第一隻 (跟引擎 retarget 一樣)", () => {
    expect(liveAim(2, [false, false, true], 3)).toBe(0);
    expect(liveAim(0, [true, false, false], 3)).toBe(1);
    expect(liveAim(1, [false, false, false], 3)).toBe(1);
  });
  it("新的一招: 單體才帶目標, 中 (0) 不存", () => {
    expect(withAim({ actor: 0, moveId: 1 }, 1, P[0])).toEqual({ actor: 0, moveId: 1, target: 1 });
    expect(withAim({ actor: 0, moveId: 1 }, 0, P[0])).toEqual({ actor: 0, moveId: 1 });
    expect(withAim({ actor: 0, moveId: 2 }, 1, P[0])).toEqual({ actor: 0, moveId: 2 });
  });
  it("點三個點 = 照畫面由左到右換下一隻, 倒下的跳過", () => {
    expect(nextTarget(2, 3, [])).toBe(0); // 左 → 中
    expect(nextTarget(0, 3, [])).toBe(1); // 中 → 右
    expect(nextTarget(1, 3, [])).toBe(2); // 右 → 左
    expect(nextTarget(0, 3, [1])).toBe(2);
    expect(nextTarget(0, 2, [])).toBe(1);
  });
});

describe("畫面", () => {
  const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  const editor = readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8");
  const live = readFileSync("src/components/axis/editor/live-state.tsx", "utf8");
  it("出招鍵: 對手那一排點得到 (準星), 新的一招帶上目標", () => {
    expect(editor).toMatch(/<FoeRow live=\{live\} foes=\{foes\} aim=\{editable && nFoes > 1 \? aim : null\} onAim=/);
    expect(editor).toContain("const c = withAim(cmd, aim, enginePairsAll[cmd.actor]);");
    expect(editor).toContain("edit((d) => insertCmd(d, at, c));");
    expect(live).toContain("function AimMark(");
    expect(live).toMatch(/pickable = aim != null && !!onAim && !hp\?\.fainted/);
  });
  it("收著那一列: 打誰 = 三個點, 給誰 = 箭頭 + 卡面 (不寫「打中」「給山葵」)", () => {
    expect(list).toContain("<TargetDots");
    expect(list).not.toMatch(/`打\$\{FOE_POS\[cmd\.target\]/);
    expect(list).not.toMatch(/`給\$\{ally\}`/);
    expect(list).toMatch(/<ArrowRight className="size-3" aria-hidden \/>\s*\{ally\.face\}/);
  });
});
