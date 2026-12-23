// 畫面上的 HP % 照遊戲: 無條件進位的整數 (engine 2026-12-24 從影片 0dHMRW7TGeI 確認, 原本四捨五入 = 比影片少 1)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { cleanFoeCarry, foeCarryParts } from "@/lib/axis/carry";
import { hpLeftShown, hpPctShown } from "@/lib/axis/hp";

describe("HP % 的顯示", () => {
  it("無條件進位: 影片 0dHMRW7TGeI 開場 89.39 / 79.39 / 80.39 → 90 / 80 / 81", () => {
    expect([89.39, 79.39, 80.39].map(hpPctShown)).toEqual([90, 80, 81]);
    expect(foeCarryParts({ hpPct: 89.39 })).toEqual(["90%"]);
  });
  it("剩一點點 = 1%, 0 = 0 (倒下); 不會超過 100", () => {
    expect([0.01, 0.3, 1, 0, 100].map(hpPctShown)).toEqual([1, 1, 1, 0, 100]);
    expect(foeCarryParts({ hpPct: 0.3 })).toEqual(["1%"]);
    expect(foeCarryParts({ hpPct: 0 })).toEqual(["倒下"]);
    expect([hpLeftShown(0.2, 5e6), hpLeftShown(1, 5e6), hpLeftShown(0, 5e6), hpLeftShown(5e6, 5e6)]).toEqual([1, 1, 0, 100]);
  });
  it("沒滿就最多 99, 真的滿血才 100: 影片 p770uqRyR6g 掉 0.25% / 剩 99.85% 都寫 99", () => {
    expect([98.2, 99, 99.6, 99.75, 99.85, 99.99].map(hpPctShown)).toEqual([99, 99, 99, 99, 99, 99]);
    expect(foeCarryParts({ hpPct: 99.75 })).toEqual(["99%"]);
    expect([5e6 - 1, 5e6 * 0.9975, 5e6 * 0.9985].map((left) => hpLeftShown(left, 5e6))).toEqual([99, 99, 99]);
    // 設定 100% = 滿血, 引擎四捨五入成整數也還是 100
    for (const full of [123457, 1234567.4, 4999999.5, 8000001]) expect(hpLeftShown(Math.round(full), full)).toBe(100);
  });
  it("整數 % 不會因為小數誤差或引擎取整多 1", () => {
    for (let p = 1; p <= 100; p++) {
      expect(hpPctShown((p / 100) * 100)).toBe(p);
      // 引擎: 開場血量 = Math.round(滿血 × % / 100) (poma-sim gym-battle.js)
      for (const full of [123457, 1234567, 4999999, 8000001]) expect(hpLeftShown(Math.round((full * p) / 100), full)).toBe(p);
    }
  });
  it("戰鬥中的血條跟開場那一行是同一個數字", () => {
    for (const p of [89.39, 79.39, 80.39, 20.7961972667855, 84.538, 0.3]) expect(hpLeftShown(Math.round((1234567 * p) / 100), 1234567)).toBe(hpPctShown(p));
  });
  it("只改顯示: 存的值照舊", () => {
    expect(cleanFoeCarry({ hpPct: 89.39 })).toEqual({ hpPct: 89.39 });
  });
  it("寫 HP % 的地方 (開場 / 血條 / 匯出圖卡) 都走這一支, 不自己四捨五入", () => {
    for (const f of ["src/lib/axis/carry.ts", "src/components/axis/editor/opening-dialog.tsx", "src/components/axis/editor/live-state.tsx", "src/components/axis/editor/axis-card-image.ts"]) {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      expect(src, f).toMatch(/hpPctShown\(/);
      expect(src, f).not.toMatch(/Math\.round\((?:cur\.|c\.)?(?:hpPct|hp\)|hp\.pct|fo\.pct)/);
    }
  });
});
