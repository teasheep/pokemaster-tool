// 排軸工具 · 裝備直接填數值 (2026-12-15 使用者:「裝備的地方再多一個直接填數值 … 白值 跟 招式加成 拍招加成 三個」「原本的功能還是要在」)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

import { cleanFlat, defaultGearSet, FLAT_MAX, FLAT_WHEN, flatCells, flatFromPieces, flatNotes, flatValues, gearSetBody, gearTotals, noteText, pairGearTotals, normalizeGearSet, setFlatValue } from "@/lib/axis/gear-set";
import type { FlatGear } from "@/lib/axis/engine-types";
import { statusIconOf } from "@/lib/axis/status-icons";

/** 畫面上看到的: 四格的數字 + 備註的幾行 */
const cellsOf = (f: FlatGear) => flatCells(f).map((c) => c.value + c.unit);
const notesOf = (f: FlatGear, names: Record<string, string> = {}) => flatNotes(f, (id) => names[id]).map(noteText);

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

  it("modal 有「選裝備 / 填數值」, 數值是四格加減輸入框 (沒有拉桿); 匯出圖卡也畫得出來", () => {
    const ui = readFileSync("src/components/axis/team/gear-set.tsx", "utf8");
    expect(ui).toMatch(/\["set", "選擇裝備"\], \["flat", "輸入數值"\]/);
    expect(ui).toMatch(/<StepField /);
    expect(ui + readFileSync("src/components/axis/step-field.tsx", "utf8")).not.toMatch(/type="range"/);
    expect(ui).toMatch(/function FlatEditor/);
    const card = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
    expect(card).toMatch(/m\.gearFlat/);
  });

  it("改的是草稿, 按「儲存」才寫進軸 (2026-12-23 使用者:「不要切過去就直接改計算 加個確定或儲存比較合理」)", () => {
    const ui = readFileSync("src/components/axis/team/gear-set.tsx", "utf8").replace(/\r\n/g, "\n");
    const dialog = ui.slice(ui.indexOf("export function GearSetDialog"), ui.indexOf("function FlatEditor"));
    expect(dialog.match(/[^a-zA-Z.]onChange\((?!f\b)/g)).toHaveLength(1);
    expect(dialog).toContain("if (dirty) onChange(isDefault ? undefined : next);");
  });

  it("合計 = 每一對實際拿到的: 影片 gn7-MawijmY 能力表上的 +HP / +攻擊 … 逐項一樣", () => {
    const data = JSON.parse(readFileSync("src/data/skill-gear.json", "utf8"));
    const p = (stats: Record<string, number>, tags: number[], skills: number[]) => ({ kind: "skill" as const, stats, tags, skills });
    const set = {
      Bracelet: p({ hp: 15, atk: 80 }, [20030001, 20010018, 20010008], [30010303, 30011303, 30010303]),
      Bandana: p({ spa: 65, spd: 10 }, [20010016, 20010012, 20020003], [30013204, 30013204, 30013203]),
      Pin: p({ hp: 40, atk: 15 }, [20030001, 20010003, 20030003], [30010303, 30012803, 30013503]),
    };
    const of = (id: string) => pairGearTotals(set, { type: null, themes: data.pairs[id] }, data.skills);
    expect(of("10243410000").stats).toEqual({ hp: 55, atk: 95 }); // 小優: 領巾主題不符
    expect(of("10130410000")).toMatchObject({ stats: { hp: 55, atk: 95, spa: 65, spd: 10 }, move: 29, sync: 0 }); // 莎莉娜: 全部生效
    expect(of("10245800000")).toMatchObject({ stats: { spa: 65, spd: 10 }, move: 11, sync: 0 }); // 瑪俐: 只有領巾
    // 一般裝備屬性不同 = 白值一半
    expect(pairGearTotals(defaultGearSet(16)!, { type: 16, themes: [] }, null).stats).toMatchObject({ atk: 60, spa: 60 });
    expect(pairGearTotals(defaultGearSet(16)!, { type: 1, themes: [] }, null).stats).toMatchObject({ atk: 30, spa: 30 });
  });

  // 2026-12-16 影片軸 guRIVFTm6I0: 從每一下傷害反推出 攻 90 / 特攻 100 / 對手麻痺時招式 +21% / 混亂時 +12% —— 三個數字寫不出來
  describe("反推出來的裝備: 攻擊 ≠ 特攻 + 條件詞條", () => {
    const flat = { stat: 90, spa: 100, move: 0, sync: 0, when: [{ on: "move" as const, when: "麻痺", pct: 21 }, { on: "move" as const, when: "混亂", pct: 12 }] };
    const set = { Bracelet: null, Bandana: null, Pin: null, flat };

    it("存 → 讀 → 送引擎都帶著; 特攻一樣就不存 spa, 沒有條件就沒有 when", () => {
      const back = normalizeGearSet(JSON.parse(JSON.stringify(set)))!;
      expect(back.flat).toEqual(flat);
      expect(gearSetBody(back)).toEqual({ flat: { atk: 90, spa: 100, move: 0, sync: 0, when: flat.when } });
      expect(gearTotals(back, null)).toEqual({ stats: { atk: 90, spa: 100 }, move: 33, sync: 0 });
      expect(cleanFlat({ stat: 80, spa: 80, move: 5, sync: 0, when: [] })).toEqual({ stat: 80, move: 5, sync: 0 });
    });

    it("認不得的 / 重複的條件丟掉, 固定 + 條件 合計 ≤ 45; 認得的條件跟引擎同一串, 每一個都有圖", async () => {
      const bad = { stat: 0, move: 10, sync: 5, when: [{ on: "move", when: "麻痺", pct: 21 }, { on: "move", when: "麻痺", pct: 3 }, { on: "hp", when: "混亂", pct: 3 }, { on: "move", when: "感冒", pct: 3 }, { on: "sync", when: "混亂", pct: 20 }] };
      expect(cleanFlat(bad)!.when).toEqual([{ on: "move", when: "麻痺", pct: 21 }, { on: "sync", when: "混亂", pct: 9 }]);
      // 異常 / 妨害 = 好幾種狀態的總稱, 遊戲沒有圖 (一個字的方塊)
      for (const w of FLAT_WHEN.filter((x) => x !== "異常" && x !== "妨害")) {
        const ic = statusIconOf(w);
        expect(ic.kind, w).toBe("img");
        if (ic.kind === "img") expect(existsSync(`public${ic.src}`), ic.src).toBe(true); // 少一張圖 = 線上破圖
      }
      const both = cleanFlat({ stat: 0, move: 0, sync: 0, when: [{ on: "sync", when: "異常妨害", pct: 3 }] })!;
      expect(notesOf(both)).toEqual(["對手異常狀態妨害：拍招傷害 3%"]);
      // 引擎那一份 (本機才讀得到)
      const path = "C:/code/poma-sim/src/engine/gear.js";
      if (!existsSync(path)) return;
      const engine = (await import(/* @vite-ignore */ pathToFileURL(path).href)) as { FLAT_WHEN: Record<string, unknown> };
      expect([...FLAT_WHEN].sort()).toEqual(Object.keys(engine.FLAT_WHEN).sort());
    });

    it("固定四格, 數字 = 沒條件的 + 有條件的; 條件寫在備註", () => {
      expect(flatCells(flat).map((c) => [c.key, c.value + c.unit])).toEqual([["atk", "90"], ["spa", "100"], ["move", "33%"], ["sync", "0%"]]);
      expect(notesOf(flat)).toEqual(["對手麻痺：招式傷害 21%", "對手混亂：招式傷害 12%"]);
      expect(flatCells({ stat: 80, move: 20, sync: 25 }).map((c) => c.title)).toEqual(["物攻白值 +80", "特攻白值 +80", "招式傷害 +20%", "拍招傷害 +25%"]);
      expect(notesOf({ stat: 80, move: 20, sync: 25 })).toEqual([]);
    });

    // 2026-12-16 影片軸 zahuuj9t5N8: 小陽的招式比波琵多 9%、拍招多 4% = 有一件的主題只有小陽相符, 影片分不出是哪個主題 → 寫「誰」
    it("只有那一對吃得到 (who): when 可以不寫, 同一類不同對各一條; 沒有 when 也沒有 who 的丟掉; 備註寫牠的名字", () => {
      const who = "10122900000";
      const raw = { stat: 90, spa: 0, move: 3, sync: 0, when: [{ on: "move", when: "鋼鐵領域", pct: 4 }, { on: "move", who, pct: 9 }, { on: "sync", who, pct: 4 }, { on: "move", who, pct: 1 }, { on: "move", pct: 5 }, { on: "sync", who: "小陽", pct: 5 }] };
      const f = cleanFlat(JSON.parse(JSON.stringify(raw)))!;
      expect(f.when).toEqual([{ on: "move", when: "鋼鐵領域", pct: 4 }, { on: "move", who, pct: 9 }, { on: "sync", who, pct: 4 }]);
      expect(gearSetBody({ Bracelet: null, Bandana: null, Pin: null, flat: f })).toEqual({ flat: { atk: 90, spa: 0, move: 3, sync: 0, when: f.when } });
      expect(cellsOf(f)).toEqual(["90", "0", "16%", "4%"]);
      expect(notesOf(f, { [who]: "小陽（冠軍） & 奈克洛茲瑪" })).toEqual(["鋼鐵領域：招式傷害 4%", "小陽（冠軍） & 奈克洛茲瑪：招式傷害 9%、拍招傷害 4%"]);
    });

    // 2026-12-17 影片軸 v8JrrlwQwoE: 莎莉娜的白值 +100、瑪俐 +20 = 手繩的主題只有莎莉娜相符
    it("45% 是每一對各自算: 兩對各吃到同一件的 +20% 不加兩次; 整隊的加上任何一對的都不超過 45 (9vG_Ps54Of8)", () => {
      const [a, b] = ["10017000003", "10286800000"];
      const pcts = (when: object[], move = 9) => cleanFlat({ stat: 0, move, sync: 0, when })?.when?.map((w) => w.pct);
      expect(pcts([{ on: "move", when: "玉蟲領域", pct: 3 }, { on: "move", who: a, pct: 20 }, { on: "move", who: b, pct: 20 }])).toEqual([3, 20, 20]);
      expect(pcts([{ on: "move", who: a, pct: 40 }, { on: "move", who: b, pct: 10 }, { on: "move", when: "要害", pct: 20 }])).toEqual([36, 10]);
      const f = cleanFlat({ stat: 0, move: 9, sync: 0, when: [{ on: "move", when: "玉蟲領域", pct: 3 }, { on: "move", who: a, pct: 20 }, { on: "move", who: b, pct: 20 }] })!;
      expect([flatValues(f), flatValues(f, ["10119900000"])]).toMatchObject([{ move: 32, sync: 0 }, { move: 12, sync: 0 }]);
    });

    it("只有那一對吃到的白值 (on: stat): 要有 who; 跟整隊的合起來 ≤ 100, 不佔 45%; 併進物攻與特攻那兩格", () => {
      const who = "10130410000";
      const f = cleanFlat({ stat: 20, move: 0, sync: 0, when: [{ on: "stat", who, pct: 90 }, { on: "stat", who, pct: 5 }, { on: "stat", pct: 30 }, { on: "move", when: "惡顏領域", pct: 45 }] })!;
      expect(f.when).toEqual([{ on: "stat", who, pct: 80 }, { on: "move", when: "惡顏領域", pct: 45 }]);
      expect(cellsOf(f)).toEqual(["100", "100", "45%", "0%"]);
      expect(notesOf(f, { [who]: "莎莉娜" })).toEqual(["惡顏領域：招式傷害 45%", "莎莉娜：物攻白值 80、特攻白值 80"]);
      expect(gearSetBody({ Bracelet: null, Bandana: null, Pin: null, flat: f })).toEqual({ flat: { atk: 20, spa: 20, move: 0, sync: 0, when: f.when } });
    });

    // 2026-12-25 引擎 #50: 領巾的主題只有一對相符 = 只有牠的特攻多
    it("只加攻擊 / 只加特攻 (on: atk / spa): 要有 who, 不寫 when; 各自跟整隊那一項 + 同一對的 stat 合起來 ≤ 100, 不佔 45%; 併進那一格, 各取拿到最多的那一對", async () => {
      const who = "10123900000", other = "10130410000";
      const raw = { stat: 60, spa: 30, move: 40, sync: 0, when: [
        { on: "spa", who, when: "麻痺", pct: 55 }, { on: "spa", who, pct: 5 }, { on: "atk", who, pct: 80 }, { on: "stat", who, pct: 10 },
        { on: "spa", pct: 20 }, { on: "spa", who: other, pct: 90 }, { on: "move", when: "要害", pct: 9 }] };
      const f = cleanFlat(raw)!;
      expect(f.when).toEqual([{ on: "spa", who, pct: 55 }, { on: "atk", who, pct: 30 }, { on: "stat", who, pct: 10 }, { on: "spa", who: other, pct: 70 }, { on: "move", when: "要害", pct: 5 }]);
      expect(cellsOf(f)).toEqual(["100", "100", "45%", "0%"]);
      const set = { Bracelet: null, Bandana: null, Pin: null, flat: f };
      expect(normalizeGearSet(JSON.parse(JSON.stringify(set)))!.flat).toEqual(f);
      const body = gearSetBody(set) as { flat: object };
      expect(body).toEqual({ flat: { atk: 60, spa: 30, move: 40, sync: 0, when: f.when } });
      expect(notesOf(f, { [who]: "小光", [other]: "莎莉娜" })).toEqual(["擊中要害：招式傷害 5%", "小光：物攻白值 40、特攻白值 65", "莎莉娜：特攻白值 70"]);
      // 引擎收到的跟畫面存的一樣 (本機才讀得到)
      const path = "C:/code/poma-sim/lab/run.mjs";
      if (!existsSync(path)) return;
      const engine = (await import(/* @vite-ignore */ pathToFileURL(path).href)) as { checkFlatGear: (x: object) => object };
      expect(engine.checkFlatGear(body.flat)).toEqual(body.flat);
      expect(engine.checkFlatGear({ atk: raw.stat, ...raw })).toEqual(body.flat);
    });

    it("自己異常: 備註照詞條寫「異常狀態」, 圖跟「異常妨害」不同張", () => {
      const f = cleanFlat({ stat: 0, move: 0, sync: 0, when: [{ on: "move", when: "自己異常", pct: 4 }] })!;
      expect(notesOf(f)).toEqual(["異常狀態：招式傷害 4%"]);
      expect(statusIconOf("自己異常")).not.toEqual(statusIconOf("異常妨害"));
    });

    // 2026-12-22 影片軸 HWPhJRLrVTQ: 瑪俐的惡鬼之假跪真撞 滿血三發 ×1.19、被打到 97% 的那一發 ×1.14 = 詞條「無傷時招式威力提升5%」
    it("無傷 (自己 HP 全滿): 收得下、送得出去、算在每一對的 45% 裡; 寫在備註", () => {
      const who = "10130410000";
      const when = [{ on: "move" as const, when: "無傷", pct: 5 }, { on: "move" as const, who, pct: 6 }];
      const f = cleanFlat({ stat: 80, move: 14, sync: 0, when })!;
      expect(f.when).toEqual(when);
      expect(gearSetBody({ Bracelet: null, Bandana: null, Pin: null, flat: f })).toEqual({ flat: { atk: 80, spa: 80, move: 14, sync: 0, when } });
      expect(cellsOf(f)).toEqual(["80", "80", "25%", "0%"]);
      expect(notesOf(f, { [who]: "莎莉娜" })).toEqual(["無傷：招式傷害 5%", "莎莉娜：招式傷害 6%"]);
      expect([flatValues(f, [who]).move, flatValues(f, ["10245800000"]).move]).toEqual([25, 19]);
      expect(cleanFlat({ stat: 0, move: 42, sync: 0, when: [when[0]] })!.when).toEqual([{ on: "move", when: "無傷", pct: 3 }]);
      expect(statusIconOf("無傷")).toEqual({ kind: "img", src: "/reference/ui/battle/effect_hp_full.webp" });
    });

    it("物理 / 特殊 = 只有那一類的招式才加 (不是對手的狀態): 備註不寫「時」", () => {
      const f = cleanFlat({ stat: 100, spa: 0, move: 34, sync: 0, when: [{ on: "sync", when: "物理", pct: 3 }] })!;
      expect(cellsOf(f)).toEqual(["100", "0", "34%", "3%"]);
      expect(notesOf(f)).toEqual(["物理：拍招傷害 3%"]);
      const who = "10130410000";
      expect(notesOf({ ...f, when: [{ on: "move", when: "物理", who, pct: 3 }, { on: "move", when: "麻痺", who, pct: 9 }] }, { [who]: "莎莉娜" })).toEqual(["莎莉娜：物理招式傷害 3%、對手麻痺時招式傷害 9%"]);
      expect(statusIconOf("物理").kind).toBe("img");
      expect(statusIconOf("特殊").kind).toBe("img");
    });
  });

  // 2026-12-27 使用者 (截圖: 特攻 95 / 招式傷害 2%, 下面多一格「招式傷害 無傷 14%」):「無傷跟其他條件不要變成一個獨立的框了 … 你就寫在備註就好」
  describe("固定四格 + 備註", () => {
    const [a, b, c] = ["10250800000", "10242410000", "10012900000"];
    const names = { [a]: "甲", [b]: "乙", [c]: "丙" };
    const shot: FlatGear = { stat: 0, spa: 95, move: 2, sync: 0, when: [{ on: "move", when: "無傷", pct: 14 }] };
    // yt_-Ra-oApBo8Q
    const ra: FlatGear = { stat: 80, spa: 0, move: 0, sync: 0, when: [{ on: "stat", who: a, pct: 20 }, { on: "stat", who: c, pct: 20 }, { on: "move", when: "無傷", pct: 5 }, { on: "move", who: a, pct: 14 }, { on: "move", who: c, pct: 14 }] };

    it("截圖那一份 = 招式傷害 16%, 備註「無傷：招式傷害 14%」; 不同對的不加在一起", () => {
      expect(cellsOf(shot)).toEqual(["0", "95", "16%", "0%"]);
      expect(notesOf(shot)).toEqual(["無傷：招式傷害 14%"]);
      expect(cellsOf(ra)).toEqual(["100", "20", "19%", "0%"]);
      expect(notesOf(ra, names)).toEqual(["無傷：招式傷害 5%", "甲：物攻白值 20、特攻白值 20、招式傷害 14%", "丙：物攻白值 20、特攻白值 20、招式傷害 14%"]);
    });

    it("已經換掉的那一對不算、不寫", () => {
      expect(flatValues(ra, [b, "10130410000"])).toEqual({ atk: 80, spa: 0, move: 5, sync: 0 });
      expect(notesOf(ra, { [b]: "乙" })).toEqual(["無傷：招式傷害 5%"]);
    });

    it("改一格 = 只有那一格變成單純的數字, 其他格的條件照留", () => {
      expect(setFlatValue(shot, "move", 20)).toEqual({ stat: 0, spa: 95, move: 20, sync: 0 });
      expect(setFlatValue(shot, "spa", 90)).toEqual({ ...shot, spa: 90 });
      // 物攻 / 特攻都加的那一條: 只改物攻 = 特攻那一半留著, 特攻與招式看到的數字不變
      const f = setFlatValue(ra, "atk", 90);
      expect(f).toEqual({ stat: 90, spa: 0, move: 0, sync: 0, when: [{ on: "spa", who: a, pct: 20 }, { on: "spa", who: c, pct: 20 }, ...ra.when!.slice(2)] });
      expect(cellsOf(f)).toEqual(["90", "20", "19%", "0%"]);
      // 同一對本來就有只加特攻的 = 合起來, 不會掉一條
      const g = setFlatValue({ stat: 50, spa: 10, move: 0, sync: 0, when: [{ on: "stat", who: a, pct: 20 }, { on: "spa", who: a, pct: 30 }] }, "atk", 60);
      expect(g).toEqual({ stat: 60, spa: 10, move: 0, sync: 0, when: [{ on: "spa", who: a, pct: 50 }] });
      // 存進去的就是畫面上那個數字
      for (const k of ["atk", "spa", "move", "sync"] as const) expect(flatValues(setFlatValue(ra, k, 15))).toEqual({ ...flatValues(ra), [k]: 15 });
    });

    it("改回原本的數字 = 條件也回來 (打「16」會先經過「1」), 全部改回去就是原本那一份", () => {
      const one = setFlatValue(shot, "move", 1, shot);
      expect(one.when).toBeUndefined();
      expect(setFlatValue(one, "move", 16, shot)).toBe(shot);
      const two = setFlatValue(setFlatValue(ra, "atk", 90, ra), "move", 3, ra);
      expect(two.when).toEqual([{ on: "spa", who: a, pct: 20 }, { on: "spa", who: c, pct: 20 }]);
      expect(setFlatValue(setFlatValue(two, "move", 19, ra), "atk", 100, ra)).toBe(ra);
    });

    it("公開的影片軸: 併起來都不超過上限; 每一條條件都寫得進備註; 打開不動 = 原封不動 (本機才讀得到軸庫)", () => {
      const dir = "C:/code/poma-sim/data/axes/video";
      if (!existsSync(dir)) return;
      let n = 0;
      for (const f of readdirSync(dir)) {
        const x = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
        const g = normalizeGearSet(x.doc?.gearSet)?.flat;
        if (!g?.when) continue;
        n++;
        const team = x.doc.team.map((p: { id: string }) => p.id);
        const v = flatValues(g, team);
        expect(Math.max(v.atk, v.spa), x.id).toBeLessThanOrEqual(FLAT_MAX.stat);
        expect(v.move + v.sync, x.id).toBeLessThanOrEqual(FLAT_MAX.pct);
        const want = g.when.reduce((k, w) => k + (w.on === "stat" ? 2 : 1) * w.pct, 0);
        expect(flatNotes(g, (id) => (team.includes(id) ? id : undefined)).flatMap((r) => r.items).reduce((k, t) => k + Number(/ (\d+)%?$/.exec(t)![1]), 0), x.id).toBe(want);
        for (const k of ["atk", "spa", "move", "sync"] as const) expect(setFlatValue(g, k, v[k], g, team), x.id).toBe(g);
      }
      expect(n).toBeGreaterThan(400);
    });

    it("畫面: 編輯視窗沒有條件的格子, 備註在四格下面; 裝備鈕的備註在 title; 資訊視窗與圖卡都有備註", () => {
      const ui = readFileSync("src/components/axis/team/gear-set.tsx", "utf8");
      expect(ui).not.toMatch(/CondMarks|WhenIcon|statusIconOf/);
      expect(ui).toMatch(/\.\.\.notes\.map\(noteText\)\]\.join/);
      expect(ui).toMatch(/GEAR_VALUE_KEYS\.map\(\(k\) => \{/);
      expect(readFileSync("src/components/axis/editor/axis-info.tsx", "utf8")).toMatch(/<GearNotes notes=\{b\.gear\.notes\}/);
      expect(readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8")).toMatch(/flatNotes\(m\.gearFlat/);
    });
  });
});
