// 排軸首頁的機率 / 難易度 / 標籤 (2026-12-27)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { filterAxes, axesFacets, cardText, parseAxesFilter, serializeAxesFilter, EMPTY_AXES_FILTER } from "@/components/axis/home/filter";
import type { AxisCardData } from "@/components/axis/home/card-data";
import odds from "@/data/video-axis-odds.json";
import stats from "@/data/video-axis-stats.json";
import { docTags, easeOf, easeWhy, oddsBand, oddsLines, oddsShown, oddsTags, oddsText, readOdds, type AxisOdds } from "@/lib/axis/odds";

const O = (p: number, x: Partial<AxisOdds> = {}): AxisOdds => ({ v: 4, p, op: { races: [] }, keys: [], tags: [], ...x });

describe("機率的寫法: 不寫得比準度細", () => {
  it("95% 以上 = 穩定, 10% 以上取整十, 5–10% = 約 5%, 以下 = < 5%", () => {
    expect([1, 0.95, 0.949, 0.87, 0.34, 0.1, 0.099, 0.05, 0.049, 0].map(oddsText)).toEqual(["穩定", "穩定", "約 90%", "約 90%", "約 30%", "約 10%", "約 5%", "約 5%", "< 5%", "< 5%"]);
  });
  it("篩選的分級跟畫面上的值一致", () => {
    for (let i = 0; i <= 1000; i++) {
      const p = i / 1000, n = oddsShown(p);
      expect(oddsBand(p)).toBe(n === 100 ? "sure" : n >= 50 ? "high" : n >= 10 ? "low" : "rare");
    }
    expect(oddsBand(0.46)).toBe("high"); // 畫面寫「約 50%」
    expect(oddsBand(0.44)).toBe("low");
  });
});

describe("難易度 = 搶拍幾次 + 最後一招剩幾秒", () => {
  const races = (n: number) => Array.from({ length: n }, (_, k) => ({ i: k, n: k + 3, left: 0.8 })), tail = (left: number) => ({ i: 9, left, share: 0.3 });
  it("簡單 / 普通 / 困難; 兩樣都不知道 = 不標", () => {
    expect([easeOf({ races: [], tail: tail(2.1) }), easeOf({ races: [], tail: tail(2) }), easeOf({ races: [], tail: tail(0.5) })]).toEqual(["easy", "mid", "hard"]);
    expect([easeOf({ races: races(1) }), easeOf({ races: races(1), tail: tail(8) }), easeOf({ races: races(1), tail: tail(1.5) }), easeOf({ races: races(2) })]).toEqual(["mid", "mid", "hard", "hard"]);
    expect(easeOf({ races: [] })).toBeNull();
    expect([easeWhy({ races: races(2), tail: tail(0.7) }), easeWhy({ races: [], tail: tail(5) }), easeWhy({ races: races(1), tail: tail(83) })]).toEqual(["搶拍 2 · 剩 0.7 秒", "剩 5.0 秒", "搶拍 1"]);
  });
  it("清單上只有一顆難易度, 沒有「剩 N 秒」「搶拍」的標籤 (使用者 12/29)", () => {
    const src = readFileSync("src/components/axis/home/row-tags.tsx", "utf8"), tags = src.slice(src.indexOf("function OddsTags"), src.indexOf("// ---- 展開那一塊"));
    expect(tags).toContain("EASE_LABELS[ease]");
    expect(tags).not.toMatch(/搶拍|壓秒|剩 |toFixed/);
  });
  it("以前引擎猜的那一版當沒有", () => {
    expect(readOdds({ v: 4, p: 0.5, ease: "hard", op: { races: races(1), guess: true } })).toEqual({ v: 4, p: 0.5, op: { races: races(1) }, keys: [], tags: [] });
    expect(readOdds({ v: 2, p: 0.5, op: { races: races(1) } })).toBeNull();
  });
});

describe("標籤", () => {
  const k = (t: number, x = {}) => ({ i: 0, t, what: "effect", name: "招式後招式次數回復2", p: 0.3, ...x });
  it("開場重開: 關鍵的都在前 30 秒; 穩定的不標", () => {
    expect(oddsTags(0.3, [k(5), k(20)])).toEqual(["restart"]);
    expect(oddsTags(0.3, [k(5), k(31)])).toEqual([]);
    expect(oddsTags(0.96, [k(5)])).toEqual([]);
    expect(oddsTags(0.3, [])).toEqual([]);
    expect(oddsTags(0.1, [k(5)], 0.4)).toEqual([]); // 後面還有別的要靠運氣
  });
  it("異常: 要對手中才算, 「沒中才對」與對手的行動不算", () => {
    expect(oddsTags(0.3, [k(60, { name: "對手麻痺" })])).toEqual(["status"]);
    expect(oddsTags(0.3, [k(60, { name: "對手畏縮", on: false })])).toEqual([]);
    expect(oddsTags(0.3, [{ foe: 0, t: 60, what: "effect", name: "麻痺", p: 0.3 }])).toEqual([]);
  });
  it("看內容的: 對手有異常 / 妨害才加成的裝備、接力、三對都寶3 以下", () => {
    const team = (g: (number | undefined)[]) => g.map((bonusLevel, i) => ({ id: String(i), state: bonusLevel == null ? {} : { bonusLevel } })) as never;
    const gear = (when: string) => ({ flat: { stat: 100, move: 0, sync: 0, when: [{ on: "move", when, pct: 12 }] } }) as never;
    expect(docTags({ team: team([5, 5, 5]), gearSet: gear("麻痺"), carry: null })).toEqual(["gear"]);
    for (const w of ["無傷", "物理", "電氣場地", "自己異常"]) expect(docTags({ team: team([5, 5, 5]), gearSet: gear(w), carry: null })).toEqual([]);
    expect(docTags({ team: team([3, 1, 2]), carry: [null, null, null] as never })).toEqual(["relay", "low"]);
    expect(docTags({ team: team([3, 1, undefined]), carry: null })).toEqual([]);
  });
});

it("展開那一列: 整組的寫至少幾次, 「沒中才對」寫未X, 剩下的寫其他", () => {
  const text = (o: AxisOdds) => oddsLines(o).map((l) => [l.at, l.name, l.p, l.note].filter(Boolean).join(" "));
  expect(text(O(0.03, { rest: 0.42, keys: [
    { i: 0, t: 8, what: "effect", name: "招式後招式次數回復2", p: 0.3 },
    { i: 1, to: 22, t: 12, what: "effect", name: "招式後招式次數回復2", p: 0.3, n: 8, min: 4 },
    { i: 2, t: 20, what: "effect", name: "對手灼傷", p: 0.9, on: false, n: 2 },
    { foe: 1, t: 65, what: "hit", name: "命中", p: 0.8, on: false },
  ] }))).toEqual(["第 1 招 招式次數回復 30%", "第 2–23 招 招式次數回復 30% 至少 4/8", "第 3 招 對手未灼傷 90% ×2", "對手 1:05 未命中 80%", "其他 約 40%"]);
  // 剩下的穩定 = 不寫; 一項都沒有 = 什麼都不列
  expect(text(O(0.3, { rest: 0.97, keys: [{ i: 0, t: 8, what: "effect", name: "麻痺", p: 0.3 }] }))).toEqual(["第 1 招 麻痺 30%"]);
  expect(text(O(0.7, { rest: 0.7 }))).toEqual([]);
});

describe("篩選", () => {
  const card = (key: string, o: AxisOdds | null): AxisCardData =>
    ({ key, kind: "video", id: null, videoId: key, dcId: "8110", stage: 0, label: { mode: "strong", modeLabel: "激鬥訓練", period: "", periodKey: "8110", periodStart: null, stage: "", stageKey: 0, round: "", weakId: 10 }, title: key, score: 1, stats: null, odds: o, date: null, faces: [], author: null, channel: null, visibility: null, gymName: null, videoUrl: null }) as unknown as AxisCardData;
  const CARDS = [card("a", O(0.97)), card("b", O(0.32, { op: { races: [{ i: 0, n: 3 }] }, tags: ["restart", "gear"] })), card("c", O(0.03, { op: { races: [], tail: { i: 9, left: 1.2, share: 0.3 } }, tags: ["relay"] })), card("d", null)];
  const TEXT = new Map(CARDS.map((c) => [c.key, cardText(c, () => null)]));
  const F = (x: object) => ({ ...EMPTY_AXES_FILTER, ...x });
  const keys = (x: object) => filterAxes(CARDS, F(x), TEXT).map((c) => c.key).join("");
  it("同一排 = 或, 不同排 = 且; 還沒算過的不列", () => {
    expect(keys({})).toBe("abcd");
    expect(keys({ op: ["hard"] })).toBe("");
    expect(keys({ op: ["mid", "hard"] })).toBe("bc");
    expect(keys({ odds: ["low", "rare"], tag: ["relay"] })).toBe("c");
    expect(keys({ tag: ["gear", "relay"] })).toBe("bc");
  });
  it("選項的數字 = 只換那一排時的份數", () => {
    const f = axesFacets(CARDS, F({ op: ["mid"] }), TEXT);
    expect(f.op).toEqual({ easy: 0, mid: 2, hard: 0 });
    expect(f.odds).toEqual({ sure: 0, high: 0, low: 1, rare: 1 });
    expect(f.tag).toEqual({ restart: 1, status: 0, gear: 1, relay: 1, low: 0 });
  });
  it("網址: 來回一樣, 看不懂的丟掉", () => {
    const f = parseAxesFilter({ op: "hard,mid,race", odds: "low", tag: "gear,zzz" });
    expect([f.op, f.odds, f.tag]).toEqual([["hard", "mid"], ["low"], ["gear"]]);
    expect(serializeAxesFilter(f)).toMatchObject({ op: "hard,mid", odds: "low", tag: "gear" });
  });
});

describe("影片軸的資料", () => {
  it("每一份都讀得懂, 而且跟傷害明細是同一批軸", () => {
    // null = 基準本身打不出來 (唱歌轉招每一次都當沒中), 刻意不寫
    for (const [id, x] of Object.entries(odds)) if (x) expect(readOdds(x), id).not.toBeNull();
    expect(Object.values(odds).filter((x) => !x).length).toBeLessThanOrEqual(5);
    expect(Object.keys(stats).filter((id) => !(id in odds))).toEqual([]);
  });
  it("列出來的跟左邊的機率不矛盾: 相乘 × 其他 = 機率", () => {
    const tail = (p: number, n: number, min: number) => { let d = [1]; for (let k = 0; k < n; k++) d = Array.from({ length: d.length + 1 }, (_, m) => (d[m] ?? 0) * (1 - p) + (d[m - 1] ?? 0) * p); return d.slice(min).reduce((a, x) => a + x, 0); };
    for (const [id, x] of Object.entries(odds)) {
      const o = readOdds(x);
      if (!o?.keys.length) continue;
      const all = o.keys.reduce((a, k) => a * (k.min != null ? tail(k.p, k.n!, k.min) : k.p ** (k.n ?? 1)), 1) * (o.rest ?? 1);
      expect(Math.abs(all - o.p), `${id} ${all} ${o.p}`).toBeLessThan(0.1); // 擲 200 次本身的誤差
    }
  });
  it("讀不懂的 = null", () => {
    for (const x of [null, {}, { v: 4, p: 2, op: { races: [] } }, { v: 4, p: 0.5 }, { v: 1, p: 0.5, op: { races: [] } }]) expect(readOdds(x)).toBeNull();
  });
});

it("機率 / 操作只在首頁與排軸頁的「明細」視窗; 改過出招就不拿存著的那一份來配", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  for (const f of walk("src/components/axis/editor")) {
    if (/axis-(details|editor)\.tsx$/.test(f)) continue;
    expect(readFileSync(f, "utf8"), f).not.toMatch(/axis\/odds|RowDetails/);
  }
  expect(readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8")).toContain("odds={!dirty && base === row.doc ? odds : null}");
});
