// 連續攻擊的要害每一段一個事件 (sim 2026-12-18; 使用者 12/18 選「引擎改成每段各自算」):
//   #353 ykyzwHD7ouk 飛水手裡劍 5 段只有第 1 段要害 —— 引擎回 crit|<actor>|<招>|<敵人>|hit#<第幾段>, 每一段一筆
//   畫面: 同一招打同一隻的那幾段收成一格 = 要害圖 + 幾段有要害 (1/5), 點開才是一段一段的開關 (跟多選一 PickCell 同一個樣子)
//   舊的軸: 整招一個開關 (crit|…|<敵人>#0) 引擎照舊套到每一段; 寫逐段的值時一起拿掉, 改回預設才改得回來。舊引擎 (沒有 hit) = 照舊一顆開關
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { critRunKey, critRuns, legacyCritId, setChances, type CritChance } from "@/lib/axis/chances";

const hit = (k: number, extra: Partial<CritChance> = {}, foe = 0): CritChance =>
  ({ id: `crit|2|594|${foe}|hit#${k}`, what: "crit", kind: "crit", label: "要害", target: foe, hit: k, p: 0.05, def: false, on: false, set: false, ...extra }) as CritChance;
const whole: CritChance = { id: "crit|1|617|0#0", what: "crit", kind: "crit", label: "要害", target: 0, p: 0.05, def: false, on: false, set: false };

describe("critRuns: 同一招打同一隻的那幾段收成一格", () => {
  it("key = id 去掉 #第幾段; foe = 敵人; 照第幾段排", () => {
    const runs = critRuns([hit(2), hit(0), whole, hit(1), hit(4), hit(3)]);
    expect([...runs.keys()]).toEqual(["crit|2|594|0|hit"]);
    const g = runs.get("crit|2|594|0|hit")!;
    expect(g.foe).toBe(0);
    expect(g.hits.map((c) => c.hit)).toEqual([0, 1, 2, 3, 4]);
    expect(critRunKey(hit(3))).toBe("crit|2|594|0|hit");
  });
  it("整招一個的要害 (舊引擎 / 單段的招) 不收, 只有一段的也不收", () => {
    expect(critRunKey(whole)).toBeNull();
    expect(critRuns([whole]).size).toBe(0);
    expect(critRuns([hit(0)]).size).toBe(0);
  });
  it("打好幾隻 = 一隻一格", () => {
    const runs = critRuns([hit(0, {}, 0), hit(1, {}, 0), hit(0, {}, 1), hit(1, {}, 1)]);
    expect([...runs.values()].map((g) => g.foe)).toEqual([0, 1]);
  });
});

describe("setChances: 逐段的值寫進去時拿掉舊的整招開關", () => {
  it("legacyCritId: crit|2|594|0|hit#3 → crit|2|594|0#0; 不是逐段的 = null", () => {
    expect(legacyCritId("crit|2|594|0|hit#3")).toBe("crit|2|594|0#0");
    expect(legacyCritId("crit|1|617|0#0")).toBeNull();
  });
  it("舊的軸 (整招要害 = 每一段都亮) 改第 2 段: 舊開關拿掉, 其他段照現在的值寫, 只改的那一段變", () => {
    const old = { "crit|2|594|0#0": true, "proc|2|x|0#0": true };
    const hits = [0, 1, 2, 3, 4].map((k) => hit(k, { on: true, set: true }));
    const next = setChances(old, hits.map((c, k) => [c, k === 1 ? false : c.on]));
    expect(next).toEqual({ "proc|2|x|0#0": true, "crit|2|594|0|hit#0": true, "crit|2|594|0|hit#2": true, "crit|2|594|0|hit#3": true, "crit|2|594|0|hit#4": true });
  });
  it("整格改回預設 = 逐段的鍵與舊開關都拿掉", () => {
    const set = { "crit|2|594|0#0": true, "crit|2|594|0|hit#0": true };
    const hits = [0, 1, 2, 3, 4].map((k) => hit(k, { on: true, set: true }));
    expect(setChances(set, hits.map((c) => [c, c.def]))).toBeUndefined();
  });
  it("其他事件 (整招一個的要害) 照舊: 改回預設 = 拿掉那一鍵", () => {
    expect(setChances(undefined, [[whole, true]])).toEqual({ "crit|1|617|0#0": true });
    expect(setChances({ "crit|1|617|0#0": true }, [[{ ...whole, on: true, set: true }, false]])).toBeUndefined();
  });
});

describe("畫面: 收成一格的長相跟多選一一樣, 一次送那一格的每一段", () => {
  const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  const card = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
  it("排軸頁: chanceToggles 先收逐段要害 (CritCell), 格子寫 幾段/總段數, 不寫字", () => {
    expect(list).toMatch(/const cruns = critRuns\(shown\)/);
    expect(list).toMatch(/<CritCell key=\{ck\}/);
    expect(list).toMatch(/\{on\}\/\{hits\.length\}/);
    // 點一段 = 送整格 (沒點的照現在的值), 改回預設 = 每一段送預設
    expect(list).toMatch(/send\(\(x, k\) => \(k === j \? !x\.on : x\.on\)\)/);
    expect(list).toMatch(/send\(\(c\) => c\.def\)/);
    expect(list).not.toMatch(/第 \$\{j \+ 1\} 段/);
  });
  it("圖卡: 逐段要害收成一顆 (每一段都有 = 一顆圖; 只有幾段 = 圖 + 1/5; 一段都沒有 = 不畫)", () => {
    expect(card).toMatch(/const runs = critRuns\(all0\)/);
    expect(card).toMatch(/count: `\$\{n\}\/\$\{g\.hits\.length\}`/);
    expect(card).toMatch(/if \(!n\) continue;/);
  });
});
