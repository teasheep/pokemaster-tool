// 排軸清單的傷害明細 (2026-12-19 使用者:「分出哪些是物理傷害 哪些是特殊傷害 然後分別對三隻造成了多少傷害」
//   「還有我方的三隻分別出了多少傷害跟比例」「讓物理特殊也變成可以篩選的狀態」「排序就看當下篩選什麼」「考慮後續軸變多以後的分頁問題」)
//   壞掉沒有徵兆: 物理 / 特殊算反、全體招式的三隻加錯、篩選漏掉還沒算過的軸、存檔時把清單的「最新」洗掉
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { damageClass, damageSplit, damageTypeIds, MINOR_SHARE, readStats, sum, type AxisStats } from "@/lib/axis/damage-split";
import type { EngineResult, Row } from "@/lib/axis/engine-types";
import { ICON_OF } from "@/lib/axis/status-icons";
import type { AxisCardData } from "@/components/axis/home/card-data";
import {
  clampPage, EMPTY_AXES_FILTER, filterAxes, openToken, PAGE_SIZE, parseAxesFilter, parseOpen, parsePage, parseTab, serializeAxesFilter, serializeOpen, sortAxes, sortValue,
} from "@/components/axis/home/filter";

const row = (o: Partial<Row> & { actor: number; per: number[] }): Row =>
  ({ i: 0, sync: false, moveId: 1, t: 0, wall: 0, dmg: o.per.reduce((a, b) => a + b, 0), lo: null, hi: null, ...o }) as unknown as Row;
const result = (rows: Row[]) => ({ rows }) as Pick<EngineResult, "rows">;

describe("damageSplit", () => {
  // 三隻對手 (per = 中 / 右 / 左): 第 0 對物理全體、第 1 對特殊單體打中、第 2 對變化招 (沒有傷害)
  const r = result([
    row({ actor: 0, cat: "physical", per: [100, 200, 300], perLo: [90, 180, 270], perHi: [110, 220, 330] }),
    row({ actor: 1, cat: "special", per: [1000, 0, 0], perLo: [900, 0, 0], perHi: [1100, 0, 0] }),
    row({ actor: 2, per: [0, 0, 0] }),
    row({ actor: 0, cat: "special", per: [0, 50, 0] }),
  ]);
  const st = damageSplit(r)!;
  it("物理 / 特殊 × 全部 / 每一隻 / 每一對都對得上", () => {
    expect(st.all.p).toEqual([540, 660, 600]);
    expect(st.all.s).toEqual([950, 1150, 1050]);
    expect(st.foes.map((f) => sum(f)[2])).toEqual([1100, 250, 300]);
    expect(st.pairs.map((p) => sum(p)[2])).toEqual([650, 1000, 0]);
    // 交叉那一格: 第 0 對打右邊那隻 = 物理 200 + 特殊 50
    expect(st.pf[0][1].p[2]).toBe(200);
    expect(st.pf[0][1].s[2]).toBe(50);
    // 每一對的合計 = 那一對每一隻加起來; 每一隻的合計 = 每一對加起來
    for (let k = 0; k < 3; k++) expect(st.pf[k]?.reduce((a, x) => a + sum(x)[2], 0) ?? 0).toBe(sum(st.pairs[k])[2]);
    for (let i = 0; i < 3; i++) expect(st.pf.reduce((a, xs) => a + (xs[i] ? sum(xs[i])[2] : 0), 0)).toBe(sum(st.foes[i])[2]);
  });
  it("期望值的合計 = 總分 (每一列 per 的加總)", () => {
    expect(sum(st.all)[2]).toBe(r.rows.reduce((a, x) => a + x.dmg, 0));
  });
  it("屬性照引擎回的 ty 加總 (不看招式表), 多的在前; 星晶算一般; 引擎沒有回 = 沒有這一欄", () => {
    const t = damageSplit(result([row({ actor: 0, cat: "physical", per: [100], ty: 10 }), row({ actor: 1, cat: "special", per: [300], ty: 99 }), row({ actor: 1, cat: "special", per: [50], ty: 1 })]))!;
    expect(t.ty).toEqual([[1, 350], [10, 100]]);
    expect(damageTypeIds(t)).toEqual([1]);
    expect(damageTypeIds({ ...t, ty: [[1, 60], [10, 40]] })).toEqual([1, 10]);
    expect(readStats(t)?.ty).toEqual(t.ty);
    expect(readStats({ ...t, ty: [["x", 1], [99, 5]] })?.ty).toBeUndefined();
    expect([st.ty, damageTypeIds(st), damageTypeIds(null)]).toEqual([undefined, [], []]);
  });
  it("單體關只有一隻; 沒有 perLo / perHi 的列照整列的 lo / hi 比例", () => {
    const one = damageSplit(result([row({ actor: 1, cat: "special", per: [1000], lo: 800, hi: 1200 })]))!;
    expect(one.foes).toHaveLength(1);
    expect(one.all.s).toEqual([800, 1200, 1000]);
  });
  it("舊引擎 (每一列都沒有 cat) / 沒有傷害 = null, 不要硬分", () => {
    expect(damageSplit(result([row({ actor: 0, per: [100] })]))).toBeNull();
    expect(damageSplit(result([]))).toBeNull();
    expect(damageSplit(null)).toBeNull();
  });
  it("存得進 axes.stats 的 check (≤ 4000 bytes): 三對 × 三隻、九位數都放得下", () => {
    const big = damageSplit(
      result([0, 1, 2].flatMap((a) => [row({ actor: a, cat: "physical", per: [123456789, 123456789, 123456789], perLo: [111111111, 111111111, 111111111], perHi: [133333333, 133333333, 133333333] }), row({ actor: a, cat: "special", per: [987654321, 987654321, 987654321] })])),
    )!;
    expect(Buffer.byteLength(JSON.stringify(big))).toBeLessThan(4000);
    const sql = fs.readFileSync("supabase/migrations/0094_axis_stats.sql", "utf8");
    expect(sql).toMatch(/octet_length\(stats::text\) <= 4000/);
  });
});

describe("damageClass / readStats", () => {
  const mk = (p: number, s: number): AxisStats => ({ v: 1, all: { p: [p, p, p], s: [s, s, s] }, foes: [], pairs: [], pf: [] });
  it("少的那一邊 < 1/3 = 算多的那一邊, 兩邊差不多才是混合 (12/19 使用者:「如果只有一點點就沒關係」)", () => {
    expect(MINOR_SHARE).toBeCloseTo(1 / 3);
    // 12/19 屬性軸的實際比例: 地面 9.8% 特殊 / 草 15.5% 特殊 = 物理; 幽靈 16.4% 物理 / 惡（特殊）11.6% 物理 = 特殊; 飛行 44% 特殊 = 混合
    expect(damageClass(mk(902, 98))).toBe("physical");
    expect(damageClass(mk(845, 155))).toBe("physical");
    expect(damageClass(mk(164, 836))).toBe("special");
    expect(damageClass(mk(116, 884))).toBe("special");
    expect(damageClass(mk(560, 440))).toBe("mixed");
    expect(damageClass(mk(630, 370))).toBe("mixed");
    // 線上: 33% 還算多的那一邊, 34% 就是混合
    expect(damageClass(mk(670, 330))).toBe("physical");
    expect(damageClass(mk(340, 660))).toBe("mixed");
    expect(damageClass(mk(0, 0))).toBeNull();
    expect(damageClass(null)).toBeNull();
  });
  it("清單那一列 (屬性後面) / 篩選 / 明細的 物攻 / 特攻 / 混合 圖 = 遊戲的物理 / 特殊威力增強圖 (12/23 使用者), 跟 ICON_OF 的物理 / 特殊同一組", () => {
    const icon = fs.readFileSync("src/components/axis/home/damage-class-icon.tsx", "utf8");
    expect(icon).toMatch(new RegExp(`physical: \\["${ICON_OF["物理"]}"\\]`));
    expect(icon).toMatch(new RegExp(`special: \\["${ICON_OF["特殊"]}"\\]`));
    expect(icon).toMatch(/mixed: \["boost_physical", "boost_special"\]/);
    const row = fs.readFileSync("src/components/axis/home/axis-card.tsx", "utf8");
    expect(row).toMatch(/<DamageClassIcon cls=\{head\.cls\}/);
    for (const f of ["axes-filter-bar.tsx", "axis-breakdown.tsx"]) expect(fs.readFileSync(`src/components/axis/home/${f}`, "utf8")).toMatch(/<DamageClassIcon/);
  });
  it("讀回來的形狀不保證: 讀不懂 = null, 不丟例外", () => {
    expect(readStats(null)).toBeNull();
    expect(readStats({ v: 2 })).toBeNull();
    expect(readStats({ v: 1, all: { p: [1, 2], s: [0, 0, 0] }, foes: [], pairs: [] })).toBeNull();
    expect(readStats(mk(1, 2))).toEqual(mk(1, 2));
    // pf 是 12/19 同一天加的: 沒有也讀得動 (空的)
    expect(readStats({ v: 1, all: { p: [1, 1, 1], s: [0, 0, 0] }, foes: [], pairs: [] })?.pf).toEqual([]);
  });
  it("damage-split.ts 沒有 runtime import、沒標 use client (補資料的腳本用 node 直接 import)", () => {
    const src = fs.readFileSync("src/lib/axis/damage-split.ts", "utf8");
    expect(src).not.toMatch(/^\s*["']use client["']/m);
    for (const m of src.matchAll(/^import .+$/gm)) expect(m[0]).toMatch(/^import type /);
  });
});

// ── 清單: 物理 / 特殊篩選、排序看當下篩選什麼、展開的列與第幾頁進網址 ──
const card = (key: string, p: number | null, s = 0, score: number | null = p == null ? null : p + s): AxisCardData =>
  ({
    key, kind: "mine", id: `${key}0000-0000-0000-0000-000000000000`.slice(0, 36), videoId: null, dcId: "8110", stage: 0,
    label: { mode: "strong", modeLabel: "", period: "", periodKey: "", periodStart: null, stage: "", stageKey: 0, round: "", roundKey: null, tickets: null, weakId: null },
    title: key, score, stats: p == null ? null : { v: 1, all: { p: [p, p, p], s: [s, s, s] }, foes: [], pairs: [], pf: [] },
    date: null, faces: [], author: null, channel: null, visibility: null, gymName: null, videoUrl: null,
  }) as unknown as AxisCardData;

describe("清單的傷害篩選與排序", () => {
  const cards = [card("a", 1000, 0), card("b", 50, 950), card("c", 600, 500), card("d", null), card("e", 2000, 100)];
  const text = new Map<string, string>();
  it("物理 / 特殊 / 混合; 還沒有明細的不列", () => {
    const f = (dmg: "physical" | "special" | "mixed") => filterAxes(cards, { ...EMPTY_AXES_FILTER, dmg: [dmg] }, text).map((c) => c.key);
    expect(f("physical")).toEqual(["a", "e"]);
    expect(f("special")).toEqual(["b"]);
    expect(f("mixed")).toEqual(["c"]);
    expect(filterAxes(cards, EMPTY_AXES_FILTER, text)).toHaveLength(5);
  });
  it("排序看當下篩選什麼: 選了特殊 = 照特殊傷害排, 沒選 = 照分數", () => {
    expect(sortAxes(cards, "score", "special").map((c) => c.key)).toEqual(["b", "c", "e", "a", "d"]);
    expect(sortAxes(cards, "score").map((c) => c.key)).toEqual(["e", "c", "a", "b", "d"]);
    expect(sortValue(cards[3], "physical")).toBeNull();
  });
  it("dmg 進網址, 讀回來一樣; 亂塞的值不篩", () => {
    const f = { ...EMPTY_AXES_FILTER, dmg: ["special" as const] };
    expect(parseAxesFilter(serializeAxesFilter(f) as Record<string, string>)).toEqual(f);
    expect(parseAxesFilter({ dmg: "magic" }).dmg).toEqual([]);
  });
  it("展開的列 / 第幾頁: 寫進去讀得回來; 第 1 頁不寫; 超過最後一頁 = 最後一頁", () => {
    const toks = [openToken({ id: "1234abcd-0000-0000-0000-000000000000", videoId: null }), openToken({ id: null, videoId: "guRIVFTm6I0" })];
    expect(toks).toEqual(["1234abcd", "v.guRIVFTm6I0"]);
    expect(parseOpen(serializeOpen(toks)!)).toEqual(toks);
    expect(parseOpen("<script>,1234abcd")).toEqual(["1234abcd"]);
    expect(["3", "0", "-1", "abc", "1234", undefined].map(parsePage)).toEqual([3, 1, 1, 1, 1, 1]);
    expect(["videos", "shared", "nope", undefined].map(parseTab)).toEqual(["videos", "shared", null, null]);
    expect(clampPage(9, PAGE_SIZE * 2 + 1)).toBe(3);
    expect(clampPage(undefined, 0)).toBe(1);
  });
});

describe("存檔與補明細", () => {
  const rows = fs.readFileSync("src/lib/axis/rows.ts", "utf8");
  const sql = fs.readFileSync("supabase/migrations/0094_axis_stats.sql", "utf8");
  it("只補 stats / score / engine 時 updated_at 不動 (清單的「最新」不被打開過的軸洗掉)", () => {
    expect(sql).toMatch(/array\['stats', 'score', 'engine', 'updated_at'\]/);
    expect(sql).toMatch(/drop trigger if exists axes_set_updated_at on public\.axes/);
  });
  it("清單讀 axes 用 *, 不明列 stats (0094 還沒套時整份清單 400)", () => {
    expect(rows).toMatch(/const COLS = "\*";/);
  });
  it("補明細 0094 還沒套 = 什麼都不寫 (不退回只寫分數: 舊 trigger 會改 updated_at)", () => {
    const at = rows.indexOf("export async function saveAxisStats");
    const fn = rows.slice(at, rows.indexOf("export async function saveAxisOdds", at));
    expect(fn.match(/\.update\(/g)).toHaveLength(1);
  });
  it("排軸頁存檔帶 stats; 沒動過也補一次", () => {
    const ed = fs.readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8");
    expect(ed).toContain("{ score, engine: fp, stats: JSON.parse(statsJson) }");
    expect(ed).toMatch(/saveAxisStats\(sb, axisId/);
  });
});
