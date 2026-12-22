// 排軸: 機率事件「過半預設 + 逐項開關」(sim c42a7589, run 的 chance: "majority")
//   2026-12-12 使用者:「命中率不是這樣用的= = 不要幫使用者判斷機率的東西 超過50%就預設中 低於50%就預設不中 但都要有開關讓使用者開」
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { chanceName, chanceShown, chanceSource, legacyForced, setFoeChances, setOpenChances, toggleChance } from "@/lib/axis/chances";
import { emptyDoc, normalizeDoc } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { Chance, EnginePair } from "@/lib/axis/engine-types";

const hit = (over: Partial<Chance> = {}): Chance => ({ id: "acc|0|223|0#0", what: "hit", label: "命中", target: 0, p: 0.5, def: true, on: true, set: false, ...over }) as Chance;
const crit: Chance = { id: "crit|0|223|0#0", what: "crit", label: "要害", target: 0, p: 0.05, def: false, on: false, set: false };

describe("點一下送什麼回去", () => {
  it("跟預設反過來 = 寫進去; 再點一下回到預設 = 把那一鍵拿掉", () => {
    const off = toggleChance(undefined, hit());
    expect(off).toEqual({ "acc|0|223|0#0": false });
    expect(toggleChance(off, hit({ on: false, set: true }))).toBeUndefined();
    expect(toggleChance({ other: true }, crit)).toEqual({ other: true, "crit|0|223|0#0": true });
  });
  it("多選一 = 換下一個, 繞回預設就拿掉", () => {
    const pick: Chance = { id: "pick|x", what: "pick", options: ["灼傷", "麻痺", "中毒"], probs: [0.4, 0.3, 0.3], def: 0, pick: 2, set: true };
    expect(toggleChance({ "pick|x": 2 }, pick)).toBeUndefined();
    expect(toggleChance(undefined, { ...pick, pick: 0, set: false })).toEqual({ "pick|x": 1 });
  });
});

describe("畫什麼", () => {
  it("只畫真的會擲骰的 (0 < p < 1), 改過的一定留著", () => {
    expect(chanceShown(hit())).toBe(true);
    expect(chanceShown(hit({ p: 1 }))).toBe(false);
    expect(chanceShown(hit({ p: 1, set: true }))).toBe(true);
  });
  it("圖的名字: 要害 / 命中 / 拿掉「對手」的效果 / 被動的從 id 取效果名", () => {
    expect(chanceName(crit)).toBe("要害");
    expect(chanceName(hit())).toBe("命中");
    expect(chanceName({ ...crit, id: "fx|1", what: "effect", label: "對手畏縮", p: 0.3 } as Chance)).toBe("畏縮");
    const passive = { ...crit, id: "proc|2|驅勁能量：招式後招式次數回復2|anyMove|0#0", what: "effect", label: "追加效果", p: 0.3 } as Chance;
    expect(chanceName(passive)).toBe("招式後招式次數回復2");
    expect(chanceSource(passive)).toBe("驅勁能量");
    // 新引擎 (sim d718e6fe): label = 效果名, source = 被動名
    const passive2 = { ...passive, label: "招式後招式次數回復2", source: "驅勁能量" } as Chance;
    expect(chanceName(passive2)).toBe("招式後招式次數回復2");
    expect(chanceSource(passive2)).toBe("驅勁能量");
  });
  it("舊的強制旗標認得出來 (畫一顆「改回照機率」)", () => {
    expect(legacyForced({ actor: 0, crit: false })).toEqual({ crit: true, procs: false, para: false });
    expect(legacyForced({ actor: 0, passiveProcs: true, paraSkip: true })).toEqual({ crit: false, procs: true, para: true });
  });
});

describe("存檔 / 送引擎", () => {
  const pairs = [{ id: "1", state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] }] as unknown as EnginePair[];
  it("送引擎一律 chance: majority, 改過的開關一起送", () => {
    const doc = { ...emptyDoc("gvg-8110-7-12-3", 0), team: [{ id: "1", state: null, grid: null }], script: [{ actor: 0, moveId: 1, chances: { a: false } }], foeChances: { "0:2": { b: true } }, openChances: { c: true } };
    const body = toRunBody(doc, pairs, null)!;
    expect(body.chance).toBe("majority");
    expect(body.script[0]!.chances).toEqual({ a: false });
    expect(body.foeChances).toEqual({ "0:2": { b: true } });
    expect(body.openChances).toEqual({ c: true });
  });
  it("讀回來: 格式不對的丟掉, 空的不留", () => {
    const d = normalizeDoc({
      ...emptyDoc("x", 0), team: [{ id: "1", state: null, grid: null }],
      script: [{ actor: 0, chances: { ok: true, n: 3, bad: "x", big: 12 } }, { actor: 0, chances: { bad: "y" } }],
      foeChances: { "0:1": { a: false }, nope: { a: true }, "1:2": {} }, openChances: [],
    })!;
    expect(d.script[0]!.chances).toEqual({ ok: true, n: 3 });
    expect("chances" in d.script[1]!).toBe(false);
    expect(d.foeChances).toEqual({ "0:1": { a: false } });
    expect(d.openChances).toBeUndefined();
  });
  it("敵方那一格 / 開場寫回 doc, 改回預設就整格拿掉", () => {
    const d0 = emptyDoc("x", 0);
    const d1 = setFoeChances(d0, "0:2", { a: true });
    expect(d1.foeChances).toEqual({ "0:2": { a: true } });
    expect("foeChances" in setFoeChances(d1, "0:2", undefined)).toBe(false);
    expect("openChances" in setOpenChances({ ...d0, openChances: { a: true } }, undefined)).toBe(false);
  });
});

describe("畫面: 新引擎只用機率開關", () => {
  const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  it("有 chances 就走 chanceToggles, 要害三段切換只留給舊引擎", () => {
    expect(list).toMatch(/if \(r\?\.chances\) \{/);
    expect(list).toMatch(/const showCrit = !r\?\.chances &&/);
    expect(list).toMatch(/function chanceToggles/);
  });
  it("敵方那一格的麻痺有開關時, 選單不再給一次「麻痺沒動」", () => {
    expect(list).toMatch(/av\.para && !it\.chances\?\.some\(\(c\) => c\.what === "para"\)/);
  });
  it("總分用引擎的 lo / hi (照目前的開關)", () => {
    expect(readFileSync("src/components/axis/editor/stage-hero.tsx", "utf8")).toMatch(/result\.lo != null && result\.hi != null \? \[result\.lo, result\.hi\]/);
  });
});

describe("改機率不動影片的敵方出招", () => {
  it("setCmdChances 留著 doc.enemy (patchCmd 會拿掉, 那是給改出招用的)", async () => {
    const { setCmdChances } = await import("@/lib/axis/chances");
    const doc = { ...emptyDoc("gvg-x", 0), team: [{ id: "1", state: null, grid: null }], script: [{ actor: 0, moveId: 1 }], enemy: [{ t: 1000, foe: 0, moveId: 9 }] };
    const d = setCmdChances(doc, 0, { a: true });
    expect(d.enemy).toEqual(doc.enemy);
    expect(d.script[0]!.chances).toEqual({ a: true });
    expect("chances" in setCmdChances(d, 0, undefined).script[0]!).toBe(false);
  });
});

// gym 12/12: 開關上「看得到的只能是圖示 + %」(使用者:「加一個icon 讓我點 … 旁邊寫個機率 … 不需要那麼多文字」) —— 名字只在 title, 沒有遊戲圖的也不退回文字
describe("機率開關一律是圖", () => {
  it("引擎會給的效果名都分得到一張存在的圖", async () => {
    const { effectIconFile } = await import("@/lib/axis/status-icons");
    const cases: Record<string, string> = {
      招式後招式次數回復2: "effect_move_restore", // 被動 (sim d718e6fe 的 label)
      "計量槽 +2": "effect_gauge_restore",
      "攻擊/特攻 -1": "stat_atk_down", // opLabel 的能力變化 (對手 前綴 chanceName 已拿掉)
      "我方全體攻擊/特攻 +2": "stat_atk",
      "要害 +1": "stat_crit",
      對手麻痺: "abnormal_paralysis",
      "對手灼傷/麻痺/中毒任一": "abnormal_burn", // 寫在最前面的那一個
      對手畏縮: "hindrance_flinch",
      下次必中要害: "special_sure_crit_next",
      效果絕佳提升: "special_super_effective_up_next",
      火屬性抵抗降低: "rebuff_down_02",
      屬性抵抗降低: "effect_rebuff_down",
      攻擊時HP回復: "effect_heal", // 看「時」後面那一段, 不是攻擊提升
      拍招倒數縮短1: "effect_sync_countdown",
      倒下: "effect_ko", // 這一下打倒了 / 沒打倒 (影片軸 chances["ko|…"])
      反衝傷害無效: "effect_other",
      追加效果: "effect_other",
    };
    for (const [name, file] of Object.entries(cases)) expect([name, effectIconFile(name)]).toEqual([name, file]);
    for (const file of new Set(Object.values(cases))) expect(readFileSync(`public/reference/ui/battle/${file}.webp`).length).toBeGreaterThan(100);
  });
  it("IconToggle 沒有寫字的退路; 對象 (哪一隻 / 哪一對) 也是圖", () => {
    const src = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
    const body = src.slice(src.indexOf("function IconToggle("), src.indexOf("function FxMark("));
    expect(body).toContain("toggleItem(m.name)");
    expect(body).not.toContain("shortLabel(m.name)");
    expect(body).not.toMatch(/\{m\.tag\}/);
    expect(src).toMatch(/type Mark = \{ name: string; p\?: number \| null; tag\?: Tag \| null \}/);
    expect(src).toContain("<FoePosDots foe={t} />");
    // 我方那一對 = 小卡面 (敵方那一列打到誰 / 對手讓我方中的狀態, 共用 allyTag)
    expect(src).toMatch(/const allyTag = \(t: number \| undefined\): Tag \| null =>\s+t != null && teamNames\[t\] \? \{ node: <PairFace/);
    expect(src).toContain("tagOf={allyTag}");
  });
});
