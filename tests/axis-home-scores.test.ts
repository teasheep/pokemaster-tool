// 首頁補分數 (2026-12-23 抓問題 W04 W07 W08 N05)
import { describe, expect, it } from "vitest";
import { lacksScore, nextToScore, NO_SCORES, scoreKey, withScore, type ScoreMap } from "@/components/axis/home/use-scores";
import { sortAxes } from "@/components/axis/home/filter";
import { damageSplit, readStats } from "@/lib/axis/damage-split";
import type { AxisCardData } from "@/components/axis/home/card-data";

const card = (o: Partial<AxisCardData>): AxisCardData => ({ key: "a", id: "a", videoId: null, kind: "mine", score: null, stats: null, engine: "e1", empty: false, date: "d", dcId: "gvg-8110-1-5-2", label: { mode: "dc" }, ...o }) as AxisCardData;
const stats = (pts?: number) => ({ v: 1 as const, all: { p: [1, 1, 1], s: [0, 0, 0] }, foes: [], pairs: [], pf: [], ...(pts ? { pts } : {}) }) as never;

describe("首頁補分數", () => {
  it("空的軸不算; 沒分數 / 道館戰沒有「分」要算", () => {
    expect(lacksScore(card({ empty: true }))).toBe(false);
    expect(lacksScore(card({}))).toBe(true);
    expect(lacksScore(card({ score: 5, label: { mode: "gvg" } as never }))).toBe(true);
    expect(lacksScore(card({ score: 5, stats: stats(9), label: { mode: "gvg" } as never }))).toBe(false);
  });
  it("只存了傷害的道館對戰 (第 1 次以前沒有「分」) 要補算; 還沒補到的排在有分的後面", () => {
    const g = { mode: "gvg" } as never;
    const old = card({ key: "old", dcId: "gvg-8010-1-5-2", score: 15_900_000, stats: stats(), label: g });
    expect(lacksScore(old)).toBe(true);
    expect(lacksScore({ ...old, stats: stats(33000) })).toBe(false);
    expect(lacksScore({ ...old, score: null })).toBe(true);
    expect(sortAxes([old, card({ key: "pts", score: 1, stats: stats(33848), label: g })], "score").map((c) => c.key)).toEqual(["pts", "old"]);
  });
  it("引擎換版 → 自己的軸重算一次; 同一版不再算", () => {
    const a = card({ score: 5 }), b = card({ key: "b", id: "b", score: 6, engine: "e2" });
    expect(nextToScore([a, b], NO_SCORES)?.key).toBe("a");
    const got: ScoreMap = new Map([[scoreKey(a), { score: 5, stats: null, engine: "e2" }]]);
    expect(nextToScore([a, b], got)).toBeNull();
  });
  it("引擎換版分數變了: 自己的直接換成新的 (明細一起), 別人的不動; 改過的軸不吃舊的那一次", () => {
    const a = card({ score: 100, stats: stats(1) });
    const got: ScoreMap = new Map([[scoreKey(a), { score: 90, stats: stats(2), engine: "e2" }]]);
    expect(withScore(a, got)).toMatchObject({ score: 90, stats: { pts: 2 } });
    expect(withScore({ ...a, kind: "shared" } as AxisCardData, got)).toMatchObject({ score: 100, stats: { pts: 1 } });
    expect(withScore({ ...a, date: "d2" }, got).score).toBe(100);
    expect(withScore(a, new Map([[scoreKey(a), { score: null, stats: null, engine: null, error: true }]])).score).toBe(100);
  });
  it("分數換成新的 → 跟影片差幾成也照新的算", () => {
    const a = card({ score: 50, videoScore: 100, gap: -0.5 });
    const at = (score: number): ScoreMap => new Map([[scoreKey(a), { score, stats: null, engine: "e2" }]]);
    expect(withScore(a, at(100)).gap).toBeNull();
    expect(withScore(a, at(110)).gap).toBeCloseTo(0.1);
  });
  it("道館戰存「分」, 排序照分", () => {
    const row = { i: 0, actor: 0, dmg: 10, per: [10], cat: "physical" } as never;
    expect(readStats(JSON.parse(JSON.stringify(damageSplit({ rows: [row], gym: { points: 349014.2 } }))))?.pts).toBe(349014);
    const g = { mode: "gvg" } as never;
    const xs = [card({ key: "x", score: 9e8, label: g }), card({ key: "y", score: 1, stats: stats(200), label: g }), card({ key: "z", score: 1, stats: stats(300), label: g })];
    expect(sortAxes(xs, "score").map((c) => c.key)).toEqual(["z", "y", "x"]);
  });
});
