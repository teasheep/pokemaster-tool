// 骰子浮動 (2026-12-16 使用者:「骰子骰到降防的這種運氣事件 就是不影響軸 但會讓傷害浮動的 可以嘗試在UI裡面標註顯示 但不用為此避免掉算法」):
//   引擎 diceRange (poma-sim tests/axis-dice-range.test.js) → result.dice (總分底下 🎲 + 區間) / rows[i].dice (細條後面淡淡一段 + title + 點開那一招的「隨機」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyDoc } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { EnginePair } from "@/lib/axis/engine-types";

const read = (p: string) => readFileSync(p, "utf8");
const pairs = [{ id: "1", state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] }] as unknown as EnginePair[];
const docOf = (dcId: string) => ({ ...emptyDoc(dcId, 0), team: [{ id: "1", state: null, grid: null }], script: [{ actor: 0, moveId: 1 }] });

describe("骰子浮動", () => {
  it("傷害挑戰 / 激鬥訓練送 diceRange, 道館戰不送 (分數是扣血封頂的點數)", () => {
    expect(toRunBody(docOf("8110"), pairs, null)!.diceRange).toBe(true);
    expect(toRunBody(docOf("cyc-1"), pairs, null)!.diceRange).toBe(true);
    expect(toRunBody(docOf("gvg-8110-7-12-3"), pairs, null)!.diceRange).toBeUndefined();
  });
  it("總分底下畫 🎲 + 區間, 每一列畫細條後面那一段 + 點開那一招的「隨機」", () => {
    const hero = read("src/components/axis/editor/stage-hero.tsx");
    expect(hero).toMatch(/result\.dice && \(/);
    expect(hero).toMatch(/wanRange\(result\.dice\.lo, result\.dice\.hi\)/);
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toMatch(/const dk = r\.dice/);
    expect(list).toMatch(/r\?\.dice && <span/);
  });
});
