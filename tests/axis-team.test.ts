// 排軸工具 · 隊伍的純邏輯 (src/components/axis/team/team-state.ts)
import { describe, expect, it } from "vitest";

import {
  gradeOptions,
  gridOf,
  idOfType,
  levelOptions,
  nextState,
  ordersOf,
  potentialFromCollection,
  starOptions,
  stateFromCollection,
  typeOfId,
} from "@/components/axis/team/team-state";
import { LEVEL_OPTIONS } from "@/lib/collection-entry";

const five = { basePotential: 5, hasAwakening: true, hasSixEx: true, hasExRole: true };
const three = { basePotential: 3, hasAwakening: false, hasSixEx: false, hasExRole: false };
const def = { level: 200, bonusLevel: 10, currentRarity: 6, exRoleEnabled: true };

describe("屬性編號 ↔ 屬性 (引擎 1..18 = ALL_TYPES 的順序)", () => {
  it("一般 = 1、格鬥 = 7、妖精 = 18", () => {
    expect(typeOfId(1)).toBe("normal");
    expect(typeOfId(7)).toBe("fighting");
    expect(typeOfId(18)).toBe("fairy");
    expect(idOfType("fighting")).toBe(7);
    expect(typeOfId(0)).toBeNull();
    expect(idOfType("???")).toBeNull();
  });
});

describe("練度的選項 (跟拍組側板同一套規則)", () => {
  it("寶數: 能超覺醒的才有 6-10", () => {
    expect(gradeOptions(five)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(gradeOptions(three)).toEqual([1, 2, 3, 4, 5]);
  });
  it("星數: 原始星級 → 5★ (能 6★EX 的才有 6)", () => {
    expect(starOptions(three)).toEqual([3, 4, 5]);
    expect(starOptions(five)).toEqual([5, 6]);
    // 圖鑑說到不了、但引擎 / 別人的軸給了: 照實列出來 (不然下拉空白, 改別的欄位還會被夾掉)
    expect(starOptions(three, 6)).toEqual([3, 4, 5, 6]);
    expect(starOptions(five, 4)).toEqual([4, 5, 6]);
    expect(gradeOptions(three, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(nextState({ level: 200, bonusLevel: 5, currentRarity: 6, exRoleEnabled: false }, { bonusLevel: 3 }, three).currentRarity).toBe(6);
  });
  it("等級: 全站的合法值 (不含收藏的「未設定」Lv1); 清單外的值照實列出來", () => {
    expect(levelOptions(200)).toEqual(LEVEL_OPTIONS.filter((n) => n > 1));
    expect(levelOptions(120)).toContain(120);
  });
  it("石盤: 沒給 = 寶數上限; 超覺醒算寶5", () => {
    expect(gridOf({ ...def, bonusLevel: 3 })).toBe(3);
    expect(gridOf({ ...def, bonusLevel: 10 })).toBe(5);
    expect(gridOf({ ...def, bonusLevel: 10, syncGrid: 2 })).toBe(2);
  });
});

describe("nextState: 改一個欄位之後還是遊戲裡成立的練度", () => {
  it("寶數往下調, 石盤跟著夾", () => {
    expect(nextState({ ...def, syncGrid: 5 }, { bonusLevel: 2 }, five).syncGrid).toBe(2);
  });
  it("降到 5★ 就沒有 EX 體系; 沒有 EX 體系的拍組永遠 false", () => {
    expect(nextState(def, { currentRarity: 5 }, five).exRoleEnabled).toBe(false);
    expect(nextState({ ...def, currentRarity: 5 }, { exRoleEnabled: true }, three).exRoleEnabled).toBe(false);
  });
  it("不能超覺醒的拍組寶數夾在 5", () => {
    // 往上調不能超過圖鑑 (現在的值本來就在圖鑑外的, 見 starOptions 那一條)
    expect(nextState({ ...def, currentRarity: 5, bonusLevel: 5 }, { bonusLevel: 10 }, three).bonusLevel).toBe(5);
  });
});

describe("迎擊順位", () => {
  it("長度對不上 = 遊戲預設", () => {
    expect(ordersOf([], 3)).toEqual([2, 1, 3]);
    expect(ordersOf([1, 2, 3], 3)).toEqual([1, 2, 3]);
  });
});

describe("帶入我的練度 (收藏 → 排軸)", () => {
  const e = { level: 180, promotion: 6, potential: 5, superAwakening: 2, syncGrid: 4, exRoleUnlocked: true, luckySkills: [] };
  it("寶數 / 超覺醒 / 星數 / 等級 / 石盤 / EX 體系", () => {
    expect(stateFromCollection(e, five, def)).toEqual({ level: 180, bonusLevel: 7, currentRarity: 6, exRoleEnabled: true, syncGrid: 4 });
  });
  it("寶0 = 沒有這一對", () => {
    expect(stateFromCollection({ ...e, potential: 0, superAwakening: 0 }, five, def)).toBeNull();
  });
  it("Lv1 (未設定) 與石盤 0 不帶, 照引擎預設", () => {
    const s = stateFromCollection({ ...e, level: 1, syncGrid: 0 }, five, def)!;
    expect(s.level).toBe(200);
    expect(s.syncGrid).toBeUndefined();
  });
  it("收藏的石盤比寶數允許的高 → 夾回來", () => {
    expect(stateFromCollection({ ...e, potential: 2, superAwakening: 0, syncGrid: 5 }, five, def)!.syncGrid).toBe(2);
  });
  it("潛能: 沒記 / 引擎預設那個也有 = 照預設; 否則挑第一個引擎認得的", () => {
    const known = new Set([13010602, 15010101]);
    expect(potentialFromCollection([], 13010602, known)).toBeUndefined();
    expect(potentialFromCollection(["15010101", "13010602"], 13010602, known)).toBeUndefined();
    expect(potentialFromCollection(["99999999", "15010101"], 13010602, known)).toBe(15010101);
    expect(potentialFromCollection(["99999999"], 13010602, known)).toBe(99999999);
  });
});
