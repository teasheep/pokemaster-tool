// 多選一 = 一格 + 一個選單 (2026-12-13 使用者:「這個隨機要手動選到需要的也太難選 這種細節都幫我改好」)
//   原本點一下 = 換下一個選項 (七選一要點到第六下、看不到有哪些); 現在點格子 = 選單, 每個選項 = 圖 + 機率, 點一下就是它 (最多兩下)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { chanceTarget, pickRunKey, pickRuns, screenOrder, setChances, sharedFoeKeys, toggleChance, type PickChance } from "@/lib/axis/chances";
import type { Chance } from "@/lib/axis/engine-types";

const OPTS = ["攻擊 -1", "防禦 -1", "特攻 -1"];
const pick = (seg: string, n: number, k: number, extra: Partial<PickChance> = {}): PickChance => ({
  id: `rank|2|atk/def/spa|-1|${seg}#${n}`, what: "pick", kind: "rank", options: OPTS, probs: [0.5, 0.3, 0.2], def: 0, pick: k, set: false, ...extra,
});
const flinch = (target: number): Chance => ({ id: `proc|0|畏縮|${target}`, what: "effect", label: "對手畏縮", target, p: 0.3, def: false, on: false, set: false });

describe("setChances: 一次寫好幾個 (整格改回預設 = 復原一步)", () => {
  it("選了預設那個 = 拿掉那一鍵; 全部回到預設 = undefined", () => {
    const a = pick("0", 0, 0), b = pick("0", 1, 0);
    const set = setChances(undefined, [[a, 2], [b, 1]]);
    expect(set).toEqual({ [a.id]: 2, [b.id]: 1 });
    expect(setChances(set, [[{ ...a, pick: 2, set: true }, 0], [{ ...b, pick: 1, set: true }, 0]])).toBeUndefined();
  });
  it("以前三隻共用一個的開關: 動到其中一隻就攤成一隻一個, 那一隻改回預設才改得回來", () => {
    const st = (f: number): Chance => ({ ...pick("0", 0, 1, { set: true, def: 2 }), id: `status|1|randomStatus|畏縮/混亂/束縛|${f}#0`, target: f });
    const old = "status|1|randomStatus|畏縮/混亂/束縛#0";
    expect(sharedFoeKeys(st(1).id)?.old).toBe(old);
    expect(setChances({ [old]: 1, x: true }, [[st(1), 2]])).toEqual({ x: true, [st(0).id]: 1, [st(2).id]: 1 });
    expect(setChances({ [old]: 1, [st(2).id]: 0 }, [[st(0), 0]])).toEqual({ [st(0).id]: 0, [st(1).id]: 1, [st(2).id]: 0 });
    expect(setChances({ [old]: 1 }, [0, 1, 2].map((f) => [st(f), 2]))).toBeUndefined();
    // 只打到一隻 (沒有第幾隻那一段) 照舊
    expect(setChances({ [old]: 1 }, [[{ ...st(0), id: old }, 2]])).toBeUndefined();
  });
  it("toggleChance 照舊 (是 / 否對調; 多選一 = 下一個)", () => {
    expect(toggleChance(undefined, flinch(0))).toEqual({ "proc|0|畏縮|0": true });
    expect(toggleChance(undefined, pick("0", 0, 0))).toEqual({ [pick("0", 0, 0).id]: 1 });
  });
});

describe("抽我方的多選一 (side ally, id 那一段 a<第幾對>)", () => {
  it("一樣收成一組, ally = true, foe = 第幾對", () => {
    const runs = pickRuns([pick("a1", 0, 0, { side: "ally" }), pick("a1", 1, 2, { side: "ally" }), pick("0", 0, 0), pick("0", 1, 1)]);
    const ally = runs.get("rank|2|atk/def/spa|-1|a1")!;
    expect(ally).toMatchObject({ foe: 1, ally: true });
    expect(ally.picks).toHaveLength(2);
    expect(runs.get("rank|2|atk/def/spa|-1|0")).toMatchObject({ foe: 0, ally: false });
    expect(pickRunKey(pick("a1", 0, 0))).toBe("rank|2|atk/def/spa|-1|a1");
  });
  it("chanceTarget: target 優先; 多選一沒給 target 照 id; 對手讓我方中的 (kind foe) 算我方", () => {
    expect(chanceTarget(pick("a2", 3, 0))).toEqual({ at: 2, ally: true });
    expect(chanceTarget(pick("1", 0, 0))).toEqual({ at: 1, ally: false });
    expect(chanceTarget({ ...flinch(2), kind: "foe" })).toEqual({ at: 2, ally: true });
    expect(chanceTarget({ id: "crit|x", what: "crit", label: "要害", p: 0.1, def: false, on: false, set: false })).toBeNull();
  });
});

describe("單體招式連抽 (id 沒有第幾隻那一段, 影片庫 yt_RB2xJTgQ2L8 第 3 招 10 次)", () => {
  const single = (n: number): PickChance => ({ ...pick("x", n, 0), id: `rank|2|atk/def/spa|-1#${n}` });
  it("一樣收成一格; foe = target (沒有 = undefined); 只有一次的照舊不收", () => {
    const runs = pickRuns([single(0), single(1), single(2)]);
    expect([...runs.keys()]).toEqual(["rank|2|atk/def/spa|-1"]);
    expect(runs.get("rank|2|atk/def/spa|-1")).toMatchObject({ foe: undefined, ally: false });
    expect(runs.get("rank|2|atk/def/spa|-1")!.picks).toHaveLength(3);
    expect(pickRunKey(single(4))).toBe("rank|2|atk/def/spa|-1");
    expect(pickRuns([{ ...single(0), target: 1 }, { ...single(1), target: 1 }]).get("rank|2|atk/def/spa|-1")!.foe).toBe(1);
    // 三選一的異常 (status|1|randomStatus|畏縮/混亂/束縛#0) 只有一次 = 一格自己的選單
    expect(pickRuns([{ ...single(0), id: "status|1|randomStatus|畏縮/混亂/束縛#0" }]).size).toBe(0);
  });
  it("帶第幾隻的照舊分開 (中 / 右各一格)", () => {
    expect([...pickRuns([pick("0", 0, 0), pick("0", 1, 0), pick("1", 0, 0), pick("1", 1, 0)]).keys()]).toEqual(["rank|2|atk/def/spa|-1|0", "rank|2|atk/def/spa|-1|1"]);
  });
  it("chanceTarget: 沒有第幾隻那一段 = 不知道", () => {
    expect(chanceTarget(single(3))).toBeNull();
  });
});

describe("同一種落在好幾隻: 照畫面 左 中 右 (引擎是 中 右 左)", () => {
  it("對手: 2 (左) → 0 (中) → 1 (右); 不同種的照引擎給的先後; 我方照隊伍順序", () => {
    const crit: Chance = { id: "crit|x", what: "crit", label: "要害", p: 0.1, def: false, on: false, set: false };
    const out = screenOrder([flinch(0), crit, flinch(1), flinch(2)]);
    expect(out.map((c) => c.id)).toEqual(["proc|0|畏縮|2", "proc|0|畏縮|0", "proc|0|畏縮|1", "crit|x"]);
    const ally = screenOrder([pick("a2", 0, 0), pick("a0", 0, 0), pick("a1", 0, 0)].map((c) => ({ ...c, id: c.id.replace(/#0$/, "") })));
    expect(ally.map((c) => chanceTarget(c)!.at)).toEqual([0, 1, 2]);
  });
});

describe("畫面: PickCell", () => {
  const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  const cell = list.slice(list.indexOf("function PickCell("), list.indexOf("/** 舊的強制旗標"));
  it("點格子 = 選單 (Popover), 每個選項一顆 = 圖 + 機率, 點一下就是它", () => {
    expect(cell).toContain("<Popover.Root");
    expect(cell).toMatch(/c\.options\.map\(\(o, j\) =>/);
    expect(cell).toContain("onSet([[c, j]]);");
    expect(cell).toContain("aria-pressed={c.pick === j}");
  });
  it("選項 ≥44px (手機); 只有一次的選完就收起來", () => {
    expect(cell).toContain("pointer-coarse:h-11 pointer-coarse:min-w-11");
    expect(cell).toContain("if (one) setOpen(false);");
  });
  it("改過才有 ↺ 整格改回預設 (一次寫)", () => {
    expect(cell).toMatch(/editable && changed && \(/);
    expect(cell).toContain("onSet(picks.map((c) => [c, c.def]))");
  });
  it("在抽屜 (modal) 裡就掛進那個抽屜 (body 上會被捲動鎖卡住)", () => {
    expect(cell).toContain('closest<HTMLElement>("[role=dialog]")');
    expect(cell).toContain("<Popover.Portal container={box ?? undefined}>");
    expect(cell).toContain("collisionBoundary={box ?? undefined}");
  });
  it("多選一不再是「點一下換下一個」", () => {
    expect(list).not.toMatch(/toggleChance\(/);
    expect(list).not.toContain("function PickRun(");
  });
  it("三個入口 (我方那一招 / 開場 / 敵方那一格) 都一次寫", () => {
    expect(list).toContain("onSet: (xs) => edit((d) => setCmdChances(d, i, setChances(d.script[i]?.chances, xs))),");
    expect(list).toContain("onSet: (xs) => edit((d) => setOpenChances(d, setChances(d.openChances, xs))),");
    expect(list).toMatch(/onChance=\{\(xs\) => edit\(\(d\) => setFoeChances\(d, `\$\{x\.foe\}:\$\{x\.n\}`, setChances\(/);
  });
  it("一律圖 + 數字, 選單裡不寫說明", () => {
    expect(cell).not.toMatch(/點一下|選一個|請選/);
  });
});
