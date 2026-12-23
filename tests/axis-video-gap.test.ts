// 影片軸跑完有落差要看得到 (2026-12-14 使用者:「這種跑完有落差的 要做出提示」)
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gapText, heroGap, listGap, rowVideoOff, videoGap } from "@/lib/axis/video-gap";
import { emptyDoc, normalizeDoc } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { EnginePair } from "@/lib/axis/engine-types";

describe("videoGap (排軸頁的總分)", () => {
  it("影片落在引擎區間內 = 不標", () => {
    expect(videoGap(80_000_000, 78_000_000, 82_000_000)).toBeNull();
  });
  it("影片比區間高 = 用上緣算, 負的 (引擎少)", () => {
    expect(videoGap(85_335_438, 76_000_000, 78_274_027)).toBeCloseTo(-0.0827, 3);
  });
  it("影片比區間低 = 用下緣算, 正的", () => {
    expect(videoGap(100, 110, 120)).toBeCloseTo(0.1, 6);
  });
  it("道館戰比分數 (單值)", () => {
    expect(videoGap(125_000, 125_000, 125_000)).toBeNull();
    expect(videoGap(125_000, 100_000, 100_000)).toBeCloseTo(-0.2, 6);
  });
  it("沒有影片分數 = 不標", () => {
    expect(videoGap(undefined, 1, 2)).toBeNull();
    expect(videoGap(0, 1, 2)).toBeNull();
  });
});

describe("listGap (首頁清單)", () => {
  it("差 2% 以內不標", () => {
    expect(listGap(100_000, 101_900)).toBeNull();
    expect(listGap(100_000, 97_900)).toBeCloseTo(-0.021, 6);
  });
  it("文字只有數字", () => {
    expect(gapText(-0.0827)).toBe("−8.3%");
    expect(gapText(0.021)).toBe("+2.1%");
    // 差很小也不寫成 0.0% (存 12,414,059、重算 12,417,580)
    expect(gapText(12417580 / 12414059 - 1)).toBe("+0.03%");
    expect(gapText(-0.0003)).toBe("−0.03%");
    expect(gapText(-0.0005)).toBe("−0.1%");
    expect(gapText(1 / 12414059)).toBe("<0.01%");
  });
});

describe("接在哪裡", () => {
  it("video-gap.ts 不可以標 use client (首頁卡片在 server 端組)", () => {
    expect(readFileSync("src/lib/axis/video-gap.ts", "utf8")).not.toMatch(/^["']use client["']/m);
  });
  it("排軸頁的總分與首頁清單都吃它", () => {
    expect(readFileSync("src/components/axis/editor/stage-hero.tsx", "utf8")).toContain("heroGap(doc.videoScore");
    expect(readFileSync("src/components/axis/home/load-home.ts", "utf8")).toContain("listGap(r.doc.videoScore, r.score)");
  });
});

describe("每一招: 影片每一隻的數字 (vd) 對引擎每一隻的區間", () => {
  // 引擎的順序 0 中 / 1 右 / 2 左; vd 是畫面的 左 中 右
  const r = { per: [5_000_000, 5_600_000, 5_000_000], perLo: [4_900_000, 5_500_000, 4_900_000], perHi: [5_100_000, 5_700_000, 5_100_000] };
  it("都在區間內 = 沒有琥珀點", () => {
    expect(rowVideoOff({ L: 5_000_000, C: 4_950_000, R: 5_650_000 }, r)).toEqual([]);
  });
  it("有一隻在外面 = 只回那一隻 (位置照畫面)", () => {
    expect(rowVideoOff({ L: 5_294_870, C: 5_000_000, R: 5_654_550 }, r)).toEqual([{ pos: "L", video: 5_294_870, lo: 4_900_000, hi: 5_100_000 }]);
  });
  it("差 1–3 分 = 遊戲自己的浮點捨去, 不標 (qHP6 #19: 引擎上限 8,493,861 / 8,743,681, 影片 8,493,862 / 8,743,682)", () => {
    const q = { per: [8_000_000, 8_200_000, 8_000_000], perLo: [7_644_475, 7_869_312, 7_644_475], perHi: [8_493_861, 8_743_681, 8_493_861] };
    expect(rowVideoOff({ C: 8_493_862, R: 8_743_682, L: 7_644_472 }, q)).toEqual([]);
    // 真的差 (0.01% 以上) 照樣標
    expect(rowVideoOff({ C: 8_494_900 }, q)).toEqual([{ pos: "C", video: 8_494_900, lo: 7_644_475, hi: 8_493_861 }]);
    // 小數字: 最少放寬 3 分
    const small = { per: [0, 0, 95], perLo: [0, 0, 90], perHi: [0, 0, 96] };
    expect(rowVideoOff({ L: 99 }, small)).toEqual([]);
    expect(rowVideoOff({ L: 100 }, small)).toEqual([{ pos: "L", video: 100, lo: 90, hi: 96 }]);
  });
  it("總分 / 道館戰分數照舊嚴格比 (videoGap 沒有放寬)", () => {
    expect(videoGap(125_001, 125_000, 125_000)).not.toBeNull();
  });
  it("沒有 vd / 引擎沒那一隻 = 不比", () => {
    expect(rowVideoOff(undefined, r)).toEqual([]);
    expect(rowVideoOff({ L: 1 }, { per: [5] })).toEqual([]);
  });
  it("讀進來只留 左 中 右 的非負數字; vd 不送引擎", () => {
    const doc = normalizeDoc({ ...emptyDoc("lab-8100-26", 0), team: [{ id: "1" }], orders: [], script: [{ actor: 0, moveId: 1, vt: 3, vd: { L: 10, X: 3, C: -1, R: "9" } }, { actor: 0, moveId: 1, vd: { Q: 1 } }] } as never)!;
    expect(doc.script[0]!.vd).toEqual({ L: 10 });
    expect(doc.script[1]!.vd).toBeUndefined();
    const pairs = [{ id: "1", state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] }] as unknown as EnginePair[];
    expect(JSON.stringify(toRunBody(doc, pairs, null)!.script)).not.toMatch(/"vd"|"vt"/);
  });
});

describe("heroGap (總分旁邊那一個)", () => {
  it("差不到 0.5% 不標 (原本跟影片一樣也寫橘色的 −0.0%)", () => {
    expect(heroGap(347_833, 349_014, 349_014)).toBeNull();
    expect(heroGap(100_000, 99_000, 99_000)).toBeCloseTo(-0.01, 6);
  });
});
