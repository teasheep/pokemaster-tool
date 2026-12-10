// 排軸工具首頁 · 關卡代號 ⇄ 畫面上的字 (src/components/axis/home/stage-text.ts) 與卡片資料 (card-data.ts) —— mango
//   選關卡送出去的代號、卡片上的關卡字、新增軸的預設標題都是這一份; 對錯了沒有徵兆 (軸照樣建得起來, 只是關卡不對)
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { docFaces, faceOf } from "@/components/axis/home/card-data";
import {
  defaultTitle,
  gvgId,
  parseGvgId,
  periodsOf,
  periodStatus,
  sortPeriods,
  stageText,
  zhNth,
  type Period,
} from "@/components/axis/home/stage-text";
import { emptyDoc } from "@/lib/axis/doc";
import type { EngineStage, EngineStages } from "@/lib/axis/engine-types";

/** 引擎的頭目有帶 trainer (actorId), EngineStage 的型別沒寫到 */
const foe = (name: string, trainer?: string) => ({ monster: "m", name, ...(trainer ? { trainer } : {}) }) as EngineStage["foes"][number];
const st = (i: number, weakId: number, foes: EngineStage["foes"]): EngineStage => ({ i, weak: "", weakId, npcs: foes.length, theme: "", enemy: "", foes });

const SF: EngineStages = {
  dcs: [
    { id: "cyc-1030460600610010", title: "每週傷害挑戰「與黑連一起特訓！」", start: "2026/12/08", end: "2026/12/11", stages: [st(0, 7, [foe("勞模", "ch0014_01_cheren"), foe("a"), foe("b")])] },
    {
      id: "8110",
      title: "激鬥訓練！",
      start: "2026/12/12",
      end: "2026/12/19",
      stages: [st(0, 10, [foe("皮卡丘", "ch0244_00_hop")]), st(1, 11, [foe("捷克羅姆", "ch0089_00_n")]), st(2, 14, [foe("岩殿居蟹", "ch0080_00_yamaotoko")])],
    },
  ],
  gvg: [
    {
      id: "8110",
      nth: 5,
      title: "",
      start: "2026/12/03",
      end: "2026/12/10",
      provisional: false,
      stages: Array.from({ length: 8 }, (_, k) => ({ ...st(0, k + 1, [foe("f")]), leader: k === 2 ? "馬志士" : "未公布", rounds: 18, dataRounds: 15 })),
    },
  ],
};

describe("道館戰的關卡代號 (SPEC 第 2 節)", () => {
  it("gvg-<期>-<關>-<輪>-<券>; R1-R3 一律 3 張", () => {
    expect(gvgId({ edition: "8110", stage: 3, round: 15, tickets: 2 })).toBe("gvg-8110-3-15-2");
    expect(gvgId({ edition: "8110", stage: 3, round: 2, tickets: 1 })).toBe("gvg-8110-3-2-3");
  });
  it("讀得回來 (含 -r 後綴); 不是道館戰就是 null", () => {
    expect(parseGvgId("gvg-8110-3-15-2")).toEqual({ edition: "8110", stage: 3, round: 15, tickets: 2 });
    expect(parseGvgId("gvg-8110-3-15-2-r1")).toEqual({ edition: "8110", stage: 3, round: 15, tickets: 2 });
    expect(parseGvgId("cyc-1030460600610010")).toBeNull();
    expect(parseGvgId("8110")).toBeNull();
  });
  it("第幾次照站上的叫法", () => {
    expect([1, 5, 10, 12, 21].map(zhNth)).toEqual(["一", "五", "十", "十二", "二十一"]);
  });
});

describe("卡片上的關卡字 + 新增軸的預設標題", () => {
  it("道館戰: 第五次 / 第 3 關 館主 / Ex 才寫券", () => {
    const t = stageText("gvg-8110-3-15-2", 0, SF);
    expect(t).toMatchObject({ mode: "gvg", modeLabel: "道館戰", period: "第五次", stage: "第 3 關 馬志士", round: "Ex12 · 2 張", weakId: 3 });
    expect(defaultTitle(t)).toBe("第五次道館戰 第 3 關 馬志士 Ex12 · 2 張");
    expect(stageText("gvg-8110-1-2-3", 0, SF)).toMatchObject({ stage: "第 1 關", round: "R2" }); // 館主未公布不寫
  });
  it("每週傷害挑戰: VS 誰", () => {
    const t = stageText("cyc-1030460600610010", 0, SF);
    expect(t).toMatchObject({ modeLabel: "傷害挑戰", period: "VS 黑連", stage: null, weakId: 7 });
    expect(defaultTitle(t)).toBe("傷害挑戰 VS 黑連");
  });
  it("激鬥訓練: 沒有活動名就寫日期; 第幾關 VS 頭目 (名字表查得到寫訓練家)", () => {
    const t = stageText("8110", 1, SF, { ch0089_00_n: "N" });
    expect(t.period).toMatch(/12\/12$/);
    expect(t.stage).toBe("第 2 關 VS N");
    expect(defaultTitle(t)).toMatch(/^激鬥訓練 (2026\/)?12\/12 第 2 關 VS N$/);
    expect(stageText("8110", 2, SF).stage).toBe("第 3 關 VS 岩殿居蟹"); // 查不到訓練家 → 寶可夢
  });
  it("引擎清單沒有這一期 → 只寫種類, 不會整張卡壞掉; 影片軸自己帶的期別也認得", () => {
    const t = stageText("cyc-404", 0, SF);
    expect(t).toMatchObject({ modeLabel: "傷害挑戰", period: "", stage: null, weakId: null });
    expect(defaultTitle(t)).toBe("傷害挑戰");
    expect(stageText("gvg-8110-3-15-2", 0, null)).toMatchObject({ period: "", stage: "第 3 關", round: "Ex12 · 2 張" });
    expect(stageText("cyc-404", 0, SF, {}, [{ ...SF.dcs[0], id: "cyc-404" }]).period).toBe("VS 黑連");
  });
  it("預設標題不超過 axes.title 的 60 字", () => {
    const long = { ...SF.dcs[0], title: `每週傷害挑戰「與${"很長的名字".repeat(20)}一起特訓！」` };
    expect(defaultTitle(stageText(long.id, 0, { ...SF, dcs: [long] })).length).toBeLessThanOrEqual(60);
  });
});

describe("選關卡的期別", () => {
  it("立繪只畫圖鑑查得到的訓練家 (NPC 沒有圖, 不畫就不會 404); 沒給名字表照畫", () => {
    const named = periodsOf(SF, "strong", { ch0244_00_hop: "赫普", ch0089_00_n: "N" })[0];
    expect(named.stages.map((s) => s.art)).toEqual(["ch0244_00_hop", "ch0089_00_n", null]);
    expect(named.stages.map((s) => s.boss)).toEqual(["赫普", "N", "岩殿居蟹"]);
    expect(periodsOf(SF, "strong")[0].stages.map((s) => s.art)).toEqual(["ch0244_00_hop", "ch0089_00_n", "ch0080_00_yamaotoko"]);
  });
  it("傷害挑戰只收 cyc-, 激鬥訓練只收數字; 道館戰的第幾關從 1 開始", () => {
    expect(periodsOf(SF, "dc").map((p) => p.id)).toEqual(["cyc-1030460600610010"]);
    expect(periodsOf(SF, "strong").map((p) => p.id)).toEqual(["8110"]);
    const g = periodsOf(SF, "gvg")[0];
    expect(g).toMatchObject({ id: "8110", title: "第五次" });
    expect(g.stages.map((s) => s.key)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(g.stages[2]).toMatchObject({ boss: "馬志士", rounds: 18, dataRounds: 15 });
  });
  it("進行中 → 即將開始 (越快開始越前面) → 已結束 (越近越前面)", () => {
    const p = (id: string, start: string, end: string): Period => ({ mode: "strong", id, title: id, start, end, stages: [] });
    const today = "2026-12-10";
    const list = [p("past-old", "2026-10-01", "2026-10-08"), p("soon-late", "2026-12-20", "2026-12-27"), p("live", "2026-12-08", "2026-12-11"), p("past-new", "2026-11-19", "2026-11-26"), p("soon", "2026-12-12", "2026-12-19")];
    expect(sortPeriods(list, today).map((x) => x.id)).toEqual(["live", "soon", "soon-late", "past-new", "past-old"]);
    expect(periodStatus({ start: "2026-12-03", end: "2026-12-10" }, today)).toBe("live"); // 最後一天還算進行中
  });
});

describe("卡片資料", () => {
  it("練度沒改過 = 不標寶數與星數; 最多三對", () => {
    expect(faceOf("10116900000", null)).toEqual({ pairId: "10116900000", grade: null, star: null });
    expect(faceOf("1", { level: 200, bonusLevel: 8, currentRarity: 6, exRoleEnabled: true })).toEqual({ pairId: "1", grade: 8, star: 6 });
    const doc = { ...emptyDoc("8110", 0), team: ["1", "2", "3", "4"].map((id) => ({ id, state: null, grid: null, gear: null })) };
    expect(docFaces(doc).map((f) => f.pairId)).toEqual(["1", "2", "3"]);
    expect(docFaces(emptyDoc("8110", 0))).toEqual([]);
  });
  it("server 也 import 的檔不可以標 use client; 假資料只在本機 next dev", () => {
    for (const f of ["src/components/axis/home/stage-text.ts", "src/components/axis/home/card-data.ts", "src/components/axis/home/demo.ts"]) {
      expect(fs.readFileSync(f, "utf8"), f).not.toMatch(/^\s*["']use client["']/m);
    }
    expect(fs.readFileSync("src/components/axis/home/load-home.ts", "utf8")).toMatch(/^import "server-only";/);
    expect(fs.readFileSync("src/app/axes/page.tsx", "utf8")).toContain('process.env.NODE_ENV !== "production" && sp.demo === "1"');
  });
});
