// 排軸工具 · 裝備直接填數值 (2026-12-15 使用者:「裝備的地方再多一個直接填數值 … 白值 跟 招式加成 拍招加成 三個」「原本的功能還是要在」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { cleanFlat, defaultGearSet, FLAT_MAX, flatFromPieces, gearSetBody, normalizeGearSet } from "@/lib/axis/gear-set";

describe("裝備直接填數值", () => {
  it("上限: 白值 100 (三件加起來), 招式 + 拍招 ≤ 45 —— 跟引擎 checkFlatGear 同一組數字", () => {
    expect(FLAT_MAX).toMatchObject({ stat: 100, pct: 45, slotPct: 5 });
    expect(cleanFlat({ stat: 180, move: 30, sync: 30 })).toEqual({ stat: 100, move: 30, sync: 15 });
    expect(cleanFlat({ stat: -5, move: "x", sync: 12.6 })).toEqual({ stat: 0, move: 0, sync: 13 });
    expect(cleanFlat(null)).toBeUndefined();
    // 引擎那一份 (本機才讀得到; 數字要一樣)
    let engine = "";
    try {
      engine = readFileSync("C:/code/poma-sim/lab/run.mjs", "utf8");
    } catch {
      return;
    }
    expect(engine).toMatch(/FLAT_GEAR_MAX = \{ stat: 100, pct: 45 \}/);
  });

  it("送引擎: { flat: { atk, spa, move, sync } } (白值攻擊特攻都加); 三件照樣存著", () => {
    const set = { ...defaultGearSet(2)!, flat: { stat: 80, move: 20, sync: 25 } };
    expect(gearSetBody(set)).toEqual({ flat: { atk: 80, spa: 80, move: 20, sync: 25 } });
    const back = normalizeGearSet(JSON.parse(JSON.stringify(set)))!;
    expect(back.flat).toEqual({ stat: 80, move: 20, sync: 25 });
    expect(back.Bracelet).toEqual({ kind: "type", type: 2 });
    // 沒有 flat = 照舊三件
    expect(gearSetBody(defaultGearSet(2)!)).toHaveProperty("Bracelet");
    expect(normalizeGearSet(defaultGearSet(2))).not.toHaveProperty("flat");
  });

  it("切到數值的起點 = 三件全吃時攻擊 / 特攻取大的那個 (一般 ★3 = 60; 技能滿白值 = 100)", () => {
    expect(flatFromPieces(defaultGearSet(5))).toEqual({ stat: 60, move: 0, sync: 0 });
    const skill = { Bracelet: { kind: "skill" as const, stats: { atk: 80 } }, Bandana: { kind: "skill" as const, stats: { spa: 70 } }, Pin: { kind: "skill" as const, stats: { atk: 20, hp: 90 } } };
    expect(flatFromPieces(skill).stat).toBe(100);
    expect(flatFromPieces(null).stat).toBe(0);
  });

  it("modal 有「三件 / 數值」, 數值是 白值 / 招式 / 拍招 三列; 匯出圖卡也畫得出來", () => {
    const ui = readFileSync("src/components/axis/team/gear-set.tsx", "utf8");
    expect(ui).toMatch(/\["set", "三件"\], \["flat", "數值"\]/);
    expect(ui).toMatch(/\["stat", "白值", ""\], \["move", "招式", "%"\], \["sync", "拍招", "%"\]/);
    expect(ui).toMatch(/function FlatEditor/);
    const card = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
    expect(card).toMatch(/m\.gearFlat/);
  });
});
