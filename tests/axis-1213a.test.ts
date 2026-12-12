// 排軸頁 12/13 (gym 1213a): 道館戰影片分數寫「分」/ 多選一收成每一隻一格 / 對手讓我方中的狀態標那一對的卡面 / 極巨·太晶招置中
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { pickCounts, pickRunKey, pickRuns, type PickChance } from "@/lib/axis/chances";
import type { Chance } from "@/lib/axis/engine-types";

const read = (p: string) => readFileSync(p, "utf8");
const OPTS = ["攻擊 -1", "防禦 -1", "特攻 -1", "特防 -1", "速度 -1", "命中 -1", "閃避 -1"];
const pick = (foe: number, n: number, k: number, set = false): PickChance => ({
  id: `rank|2|atk/def/spa/spd/spe/acc/eva|-1|${foe}#${n}`, what: "pick", kind: "rank", options: OPTS, probs: OPTS.map(() => 1 / 7), def: 0, pick: k, set,
});

describe("多選一收成每一隻一格 (sim fyxi: 娜姿「隨機降 10 次能力」× 三隻 = 30 顆)", () => {
  it("同一隻的那幾次一組; 第幾隻照 id (有 target 以 target 為準); 只有一次的不收", () => {
    const list: Chance[] = [pick(0, 0, 0), pick(1, 0, 2), pick(0, 1, 2), pick(1, 1, 2), pick(2, 0, 1), { id: "crit|x", what: "crit", label: "要害", p: 0.05, def: false, on: false, set: false }];
    const runs = pickRuns(list);
    expect([...runs.keys()]).toEqual(["rank|2|atk/def/spa/spd/spe/acc/eva|-1|0", "rank|2|atk/def/spa/spd/spe/acc/eva|-1|1"]);
    expect(runs.get("rank|2|atk/def/spa/spd/spe/acc/eva|-1|1")!.foe).toBe(1);
    expect(runs.get("rank|2|atk/def/spa/spd/spe/acc/eva|-1|0")!.picks.map((c) => c.id.split("#")[1])).toEqual(["0", "1"]);
    expect(pickRunKey(list[5]!)).toBeNull();
    expect(pickRuns([{ ...pick(0, 0, 0), target: 2 }, { ...pick(0, 1, 0), target: 2 }]).get("rank|2|atk/def/spa/spd/spe/acc/eva|-1|0")!.foe).toBe(2);
  });
  it("一格裡寫的是抽到了什麼 × 幾次 (照選項順序, 0 次不列)", () => {
    expect(pickCounts([pick(0, 0, 2), pick(0, 1, 0), pick(0, 2, 2), pick(0, 3, 6)])).toEqual([
      { option: "攻擊 -1", n: 1 }, { option: "特攻 -1", n: 2 }, { option: "閃避 -1", n: 1 },
    ]);
  });
  it("畫面: 一格 = 對手的點 + 能力圖 × 次數 (改過琥珀點), 點開才一次一次選", () => {
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toContain("function PickRun(");
    expect(list).toContain("<PickRun key={rk} picks={run.picks} tag={tagOf(run.foe)}");
    expect(list).toMatch(/aria-expanded=\{open\}/);
    expect(list).toContain("{x.n > 1 && <span");
    expect(read("src/lib/axis/chances.ts")).not.toMatch(/^"use client"/m);
  });
});

describe("對手讓我方中的 (kind foe: 中毒 / 劇毒 / 灼傷, sim 0fa73d26) 標那一對的小卡面", () => {
  it("一律標 (不管有幾顆); 不是對手的三個點", () => {
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toContain('const tag = c.kind === "foe" && allyTagOf ? allyTagOf(c.target)');
    expect(list).toContain("allyTagOf: allyTag,");
    // 敵方那一列打到我方誰, 跟這裡同一顆卡面
    expect(list).toContain("tagOf={allyTag}");
  });
});

describe("道館戰的影片分數是「分」(sim 7elx), 傷害挑戰 / 激鬥照舊寫傷害", () => {
  it("gvg = 千分位 + 分; 其他 = 萬", () => {
    const hero = read("src/components/axis/editor/stage-hero.tsx");
    expect(hero).toContain('modeOf(doc.dcId) === "gvg" ? (');
    expect(hero).toContain('{doc.videoScore.toLocaleString("en-US")} 分</span>');
    expect(hero).toContain("{wan(doc.videoScore)}");
  });
});

describe("極巨 / 太晶招在那一對的欄裡置中 (12/13 使用者「極巨招跟太晶招還是置中 比置左好一點」)", () => {
  it("四招下面那一排 justify-center", () => {
    expect(read("src/components/axis/editor/battle-pad.tsx")).toContain('<div className="flex flex-wrap justify-center gap-1">');
  });
});
