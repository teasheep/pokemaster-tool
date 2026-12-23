// 影片軸的敵方出招: 每個模式都送 enemy, 跟畫面的「敵方照影片」同一條 (followsVideoEnemy)
//   2026-12-12 前科: 只有道館戰送, 激鬥 / 傷害挑戰的影片軸畫面寫照影片、引擎照 AI (sim 測試軸 4,359 萬 vs 5,705 萬)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { emptyDoc, followsVideoEnemy } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { EnginePair } from "@/lib/axis/engine-types";

const pairs = [{ id: "1", state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] }] as unknown as EnginePair[];
const team = [{ id: "1", state: null, grid: null }];
const enemy = [{ t: 12000, foe: 0, moveId: 7 }];

describe("送不送影片的敵方出招", () => {
  for (const dcId of ["gvg-8110-7-12-3", "lab-8100-26", "dc-123"]) {
    it(`${dcId}: 有 doc.enemy 就送 enemy, 不送 enemyEdit`, () => {
      const doc = { ...emptyDoc(dcId, 0), team, enemy, enemyEdit: [{ foe: 0, n: 1, moveId: 3 }] };
      const body = toRunBody(doc as never, pairs, null)!;
      expect(body.enemy).toEqual(enemy);
      expect("enemyEdit" in body).toBe(false);
      expect(followsVideoEnemy(doc as never)).toBe(true);
    });
  }
  it("沒有影片: 送使用者改的那幾次; carry / cheer 只給道館戰", () => {
    const doc = { ...emptyDoc("lab-8100-26", 0), team, enemyEdit: [{ foe: 0, n: 1, moveId: 3 }] };
    const body = toRunBody(doc as never, pairs, null)!;
    expect("enemy" in body).toBe(false);
    expect(body.enemyEdit).toHaveLength(1);
    expect("carry" in body).toBe(false);
  });
  it("畫面上的「敵方照影片」與能不能改敵方出招都吃同一支", () => {
    // 2026-12-13 起「敵方照影片」在最下面的資訊卡 (axis-info.tsx), 由 axis-editor 算好傳進去
    const editor = readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8");
    const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
    expect(editor).toMatch(/videoEnemy: followsVideoEnemy\(doc\)/);
    // 影片軸改過出招之後, 引擎接著排的那幾動也改得動 (照影片的那幾動沒有 avail, 本來就點不開)
    expect(list).toMatch(/editable=\{editable && hasAiFoes\(doc\)\}/);
    expect(editor + list).not.toMatch(/doc\.enemy\?\.length/);
  });
});
