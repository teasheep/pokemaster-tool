// 排軸頁 · 道館戰的開場狀態 (lib/axis/carry.ts) 與出招列表的「有沒有這種可能」(lib/axis/row-hints.ts)
//   2026-12-11 使用者:「道館戰可以預先輸入敵人的狀態」「很多效果如果拍組沒有不需要顯示讓他加」
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { ALL_CARRY_STATUSES, CARRY_STATS, CARRY_TYPE_ZH, cleanCarry, foeCarryParts, rebuffId, rebuffZh, setFoeCarry, toggleStatus } from "@/lib/axis/carry";
import { fxText, fxWhy, paraHint, procLabel, procsFromDesc, procsOf, usesEffect } from "@/lib/axis/row-hints";
import { TYPE_LABELS, ALL_TYPES } from "@/data/sync-pairs";

describe("開場狀態 (carry)", () => {
  it("沒設定 = null (doc 裡不留空物件)", () => {
    expect(cleanCarry([{}, {}, {}], 3)).toBeNull();
    expect(cleanCarry([{ hpPct: 100, ranks: { def: 0 }, rebuffs: { 電: 0 }, statuses: [] }], 1)).toBeNull();
    expect(cleanCarry(null, 3)).toBeNull();
  });

  it("值域照引擎: HP 0..100, 能力 ±6, 抵抗 −1..−3, 不認得的丟掉", () => {
    const out = cleanCarry([{ hpPct: 150, ranks: { def: -9, atk: 7, zzz: 2 } as never, rebuffs: { 電: -5, 火: 2, 不存在: -1 }, statuses: ["麻痺", "亂寫"] }], 1);
    expect(out).toEqual([{ ranks: { def: -6, atk: 6 }, rebuffs: { 電: -3 }, statuses: ["麻痺"] }]);
    expect(cleanCarry([{ hpPct: 40 }], 1)).toEqual([{ hpPct: 40 }]);
  });

  it("星晶抵抗也收 (太樂巴戈斯留給下一位的), 編號 99", () => {
    expect(cleanCarry([{ rebuffs: { 星晶: -5, 一般: -2 } }], 1)).toEqual([{ rebuffs: { 星晶: -3, 一般: -2 } }]);
    expect(rebuffZh(99)).toBe("星晶");
    expect(rebuffId("星晶")).toBe(99);
    expect(rebuffZh(0)).toBeNull();
    expect(rebuffId("不存在")).toBeNull();
    for (const d of ["down", "up"]) expect(existsSync(join("public/reference/ui/battle", `rebuff_${d}_99.webp`))).toBe(true);
  });

  it("異常只留一種 (後面的蓋掉前面的), 妨害 / 爆擊可以同時", () => {
    expect(cleanCarry([{ statuses: ["灼傷", "混亂", "麻痺", "物理爆傷"] }], 1)).toEqual([{ statuses: ["麻痺", "混亂", "物理爆傷"] }]);
    expect(toggleStatus(["灼傷", "混亂"], "麻痺")).toEqual(["麻痺", "混亂"]);
    expect(toggleStatus(["麻痺", "混亂"], "麻痺")).toEqual(["混亂"]);
    expect(toggleStatus(["混亂"], "束縛")).toEqual(["混亂", "束縛"]);
  });

  it("改一隻不動到其他隻; 全部清掉 = null", () => {
    const a = setFoeCarry(null, 3, 1, { hpPct: 50 });
    expect(a).toEqual([{}, { hpPct: 50 }, {}]);
    expect(setFoeCarry(a, 3, 1, {})).toBeNull();
  });

  it("屬性名 = 站上的 TYPE_LABELS (引擎的 rebuffs key 是繁中名)", () => {
    expect(CARRY_TYPE_ZH.slice(1)).toEqual(ALL_TYPES.map((t) => TYPE_LABELS[t]));
  });

  it("跟引擎的 cleanCarry 同一份清單 (poma-sim 在這台電腦上才比得到)", () => {
    let src = "";
    try {
      src = readFileSync(join("C:/code/poma-sim/src/modes/gym-battle.js"), "utf8");
    } catch {
      return; // 別台電腦 / CI 沒有引擎
    }
    const stats = src.match(/const CARRY_STATS = \[([^\]]+)\]/)?.[1] ?? "";
    for (const [k] of CARRY_STATS) expect(stats).toContain(`"${k}"`);
    const sts = src.match(/const CARRY_STATUSES = new Set\(\[([^\]]+)\]\)/)?.[1] ?? "";
    for (const s of ALL_CARRY_STATUSES) expect(sts).toContain(`"${s}"`);
    expect(src).toMatch(/CARRY_REBUFFS = new Set\(\[[^;]*"星晶"/);
  });

  it("摘要不寫滿血與 0 階", () => {
    expect(foeCarryParts({ hpPct: 60, statuses: ["麻痺", "特殊爆傷"], ranks: { def: -2 }, rebuffs: { 電: -3 } })).toEqual(["60%", "麻痺", "特殊爆擊", "防禦−2", "電抵抗−3"]);
    expect(foeCarryParts({ hpPct: 100 })).toEqual([]);
    expect(foeCarryParts({ hpPct: 0 })).toEqual(["倒下"]);
  });
});

describe("出招列表: 機率效果 / 場地", () => {
  it("讀招式說明的「有 X% 的機率會…」", () => {
    expect(procsFromDesc("給予對手傷害。有30%的機率會讓對手陷入畏縮狀態。")).toEqual([{ name: "畏縮", p: 0.3 }]);
    expect(procsFromDesc("有10%的機率會降低對手的特防1階段。")).toEqual([{ name: "特防↓", p: 0.1 }]);
    expect(procsFromDesc("給予對手傷害。")).toEqual([]);
    expect(procLabel([{ name: "畏縮", p: 0.3 }, { name: "防禦↓", p: 0.2 }])).toBe("畏縮 30% · 防禦↓ 20%");
  });

  it("引擎有給 procs 就照引擎 (含被動), 空陣列 = 沒有 (不退回讀說明)", () => {
    expect(procsOf({ procs: [{ name: "對手麻痺", p: 0.5 }] }, "有30%的機率會讓對手陷入畏縮狀態")).toEqual([{ name: "麻痺", p: 0.5 }]);
    // 被動: 寫它做什麼, 被動名留著 (開關的 title 用)
    expect(procsOf({ procs: [{ name: "呼喚幸福的七彩翅膀", effect: "對手畏縮", p: 0.5, passive: true }] }, "")).toEqual([{ name: "畏縮", p: 0.5, passive: true, source: "呼喚幸福的七彩翅膀" }]);
    // effect 只是泛稱「追加效果」(sim 實際回的) → 寫被動自己的名字
    expect(procsOf({ procs: [{ name: "驅勁能量：招式後招式次數回復2", effect: "追加效果", p: 0.3, passive: true }] }, "")[0]!.name).toBe("招式後招式次數回復2");
    expect(procsOf({ procs: [] }, "有30%的機率會讓對手陷入畏縮狀態")).toEqual([]);
    expect(procsOf({}, "有30%的機率會讓對手陷入畏縮狀態")).toEqual([{ name: "畏縮", p: 0.3 }]);
  });

  it("麻痺的提示: 只有引擎給 paraP 才是提示; 真的會麻痺的模式 (沒有 paraP) 不出提示", () => {
    expect(paraHint({ para: true, paraP: 0.3, paraBy: { foe: 0, moveId: 1, move: "放電", t: 40.3 } })).toEqual({ label: "麻痺 30%", p: 0.3, foe: 0, move: "放電", tMs: 40300 });
    expect(paraHint({ para: true, paraP: 1 })?.label).toBe("麻痺中");
    expect(paraHint({ para: true, paraP: 0.996 })?.label).toBe("麻痺 99%");
    expect(paraHint({ para: true })).toBeNull();
    expect(paraHint({ para: false, paraP: 0.5 })).toBeNull();
    expect(paraHint(null)).toBeNull();
  });

  it("跟這一招沒關係的效果不列 (rows[i].uses); 舊引擎沒這一欄 = 全列", () => {
    expect(usesEffect(undefined, "abnormal:0")).toBe(true);
    expect(usesEffect(null, "zone")).toBe(true);
    expect(usesEffect([], "zone")).toBe(false);
    expect(usesEffect(["abnormal:0", "circle:神奧:物理", "zone"], "abnormal:0")).toBe(true);
    expect(usesEffect(["zone"], "weather")).toBe(false);
  });

  it("場地 / 領域的一句話不寫秒數", () => {
    // name 是引擎的 (跟 spans 的 label 同一套, EX 已經寫在名字裡)
    // 12/15 起只放 title、用短名詞 (畫面上是 圖 + ↻ / + / → / 🚫; 使用者:「沒開成 這種 都換掉」)
    expect(fxText({ key: "zone", name: "EX 大地領域", ex: true, op: "open" })).toBe("EX 大地領域");
    expect(fxText({ key: "zone", name: "大地領域", ex: false, op: "refresh" })).toBe("大地領域：重置");
    expect(fxText({ key: "zone", name: "EX 大地領域", ex: true, op: "exExtend" })).toBe("EX 大地領域：延長");
    expect(fxText({ key: "zone", name: "龍之領域", ex: false, op: "fail", why: "ex" })).toBe("龍之領域：無效");
    expect(fxText({ key: "zone", name: "EX 大地領域", ex: true, op: "replace", from: "龍之領域" })).toBe("龍之領域 → EX 大地領域");
    expect(fxWhy({ key: "zone", name: "龍之領域", ex: false, op: "fail", why: "ex" })).toBe("EX 期間無法變更");
    expect(fxWhy({ key: "zone", name: "EX 大地領域", ex: true, op: "replace", from: "龍之領域" })).toBe("");
    for (const op of ["open", "refresh", "keep", "exExtend", "extend", "replace", "fail"] as const) {
      expect(fxText({ key: "k", name: "x", ex: false, op })).not.toMatch(/\d/);
      expect(fxWhy({ key: "k", name: "x", ex: false, op })).not.toMatch(/\d+\s*秒/);
    }
  });
});

describe("不確定的效果 = 圖示開關 (2026-12-12 使用者:「通通拿掉 你加一個icon 讓我點 … 旁邊寫個機率」)", () => {
  const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  it("收著那一列不寫「晚一點才開始 / 剛結束 / 發生 / 沒動 / 手動」", () => {
    expect(list).not.toMatch(/"晚一點才開始"/);
    expect(list).not.toMatch(/<span>發生<\/span>/);
    expect(list).not.toMatch(/<span>沒動<\/span>/);
    expect(list).not.toMatch(/>手動<\/span>/);
    expect(list).toMatch(/function IconToggle/);
  });
  it("對手身上的效果 (「中束縛」) 拿掉位置再找圖", () => {
    expect(list).toMatch(/\^\(\[中右左\]\)/);
  });
  it("裝備對誰有效只在裝備 modal 裡標, 每一對身上不再掛三個小圖", () => {
    expect(readFileSync("src/components/axis/team/gear-set.tsx", "utf8")).not.toMatch(/export function PairGearMarks/);
    expect(readFileSync("src/components/axis/editor/team-panel.tsx", "utf8")).not.toMatch(/PairGearMarks/);
    expect(readFileSync("src/components/axis/team/gear-set.tsx", "utf8")).toMatch(/function EffectFaces/);
  });
});

describe("排軸頁不給輸入秒數", () => {
  it("出招列表沒有「倒數幾秒才按」的輸入框", () => {
    const src = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
    expect(src).not.toMatch(/function WaitInput/);
    expect(src).not.toMatch(/inputMode="decimal"/);
    expect(src).not.toMatch(/差 \$\{/);
  });
});
