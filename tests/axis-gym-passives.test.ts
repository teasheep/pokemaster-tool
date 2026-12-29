// 道館對戰的被動標籤 (2026-12-29 使用者:「道館對戰中的標籤可能還要幫我加上被動」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { AxisCardData } from "@/components/axis/home/card-data";
import { axesFacets, cardText, EMPTY_AXES_FILTER, filterAxes, parseAxesFilter } from "@/components/axis/home/filter";
import { stageText } from "@/components/axis/home/stage-text";
import rules from "@/data/gvg-stage-rules.json";
import { gymPassives } from "@/lib/game/stages";

describe("這一輪的被動", () => {
  it("Ex = 三輪一循環的那一個; 每一輪都有的收在展開那一塊", () => {
    // 第五次 夏伯: Ex4 特殊傷害0 → Ex5 非異常 → Ex6 計量槽, 之後照順序循環
    const tag = (r: number) => gymPassives(`gvg-8110-7-${r}-3`)!.tag;
    expect([7, 8, 9, 10, 15].map(tag)).toEqual(["特殊傷害0", "非異常或妨害時傷害0", "我方招式計量槽上限-2", "特殊傷害0", "我方招式計量槽上限-2"]);
    // 資料列到第 15 輪, 之後照循環推
    expect([16, 17, 18].map(tag)).toEqual([13, 14, 15].map(tag));
    const p = gymPassives("gvg-8110-7-7-1")!;
    expect(p.limit).toEqual(["特殊傷害0", "僅限一般屬性或效果絕佳", "我方效果絕佳時威力提升5"]);
    expect(p.leader).toEqual(["灼傷無效", "首次上場時永久變成晴天", "晴天時攻擊招式威力↓5", "火屬性替換", "減輕反衝傷害9"]);
  });
  it("R1–R3 沒有限制 = 這一輪新加的; 館主身上的只算到這一輪", () => {
    expect(gymPassives("gvg-8110-7-2-3")).toEqual({ tag: "首次上場時永久變成晴天", limit: [], leader: ["灼傷無效", "首次上場時永久變成晴天", "火屬性替換", "減輕反衝傷害9"] });
  });
  it("第一、二次寫成整句的 = 後面同一個效果的名稱; 每一輪都有標籤", () => {
    const all = new Set<string>();
    for (const e of Object.values(rules.editions)) for (const [i, s] of e.stages.entries()) for (const r of s.rounds) {
      const p = gymPassives(`gvg-${e.gvgId}-${i + 1}-${r.round}-3`)!;
      expect(p.tag, `${e.gvgId} ${i + 1} ${r.round}`).toBeTruthy();
      expect(parseAxesFilter({ mode: "gvg", passive: p.tag! }).passive).toEqual([p.tag]); // 網址讀得回來
      if (p.limit.length) all.add(p.tag!);
    }
    expect([...all].sort()).toEqual(["物理傷害0", "特殊傷害0", "非異常或妨害時傷害0", "非效果絕佳時傷害0", "我方招式計量槽上限-2", "寶可夢招式威力提升5"].sort());
  });
  it("不是道館對戰 = 沒有", () => {
    expect(gymPassives("8110")).toBeNull();
    expect(gymPassives("cyc-1")).toBeNull();
  });
});

it("篩選 / 搜尋得到; 換成別的種類就不算", () => {
  const card = (key: string, dcId: string): AxisCardData => ({
    key, kind: "mine", id: key, videoId: null, dcId, stage: 0, label: stageText(dcId, 0, null, {}), title: key, score: null, stats: null, date: null, passive: gymPassives(dcId)?.tag,
    faces: [], author: null, channel: null, visibility: "private", gymName: null, videoUrl: null,
  });
  const cards = [card("a", "gvg-8110-7-7-1"), card("b", "gvg-8110-7-8-1"), card("c", "8110")];
  const text = new Map(cards.map((c) => [c.key, cardText(c, () => null)]));
  const keys = (sp: Parameters<typeof parseAxesFilter>[0]) => filterAxes(cards, parseAxesFilter(sp), text).map((c) => c.key);
  expect(keys({ mode: "gvg", passive: "特殊傷害0" })).toEqual(["a"]);
  expect(keys({ q: "非異常" })).toEqual(["b"]);
  expect(parseAxesFilter({ mode: "dc", passive: "特殊傷害0" }).passive).toEqual([]);
  expect(axesFacets(cards, parseAxesFilter({ mode: "gvg", passive: "特殊傷害0" }), text).passives).toEqual(["非異常或妨害時傷害0", "特殊傷害0"].map((key) => ({ key, label: key, n: 1 })));
  expect(axesFacets(cards, EMPTY_AXES_FILTER, text).passives).toEqual([]);
  const more = [...cards, card("d", "gvg-8110-7-10-1")];
  expect(axesFacets(more, parseAxesFilter({ mode: "gvg" }), new Map(more.map((c) => [c.key, cardText(c, () => null)]))).passives.map((p) => p.key)).toEqual(["特殊傷害0", "非異常或妨害時傷害0"]);
});

it("還沒算過機率的也畫被動", () => {
  expect(readFileSync("src/components/axis/home/row-tags.tsx", "utf8")).toContain("if (!o && !card.passive) return null;");
});

it("三個分頁籤 = 誰看得到 (2026-12-29 使用者:「私人 部分公開 完全公開」), 圖跟分享視窗同一套", () => {
  const src = readFileSync("src/components/axis/home/axes-home.tsx", "utf8");
  expect(src).toMatch(/"個人", VISIBILITY_ICON\.private[\s\S]*"道館共享", VISIBILITY_ICON\.gym[\s\S]*"公開", Globe/);
});

it("手機首頁只留三排: 屬性在抽屜裡, 排序在清單上面, 分享 / 儲存至個人在 ⋯ (2026-12-29 使用者:「手機板是不是有很多東西可以簡化一下」)", () => {
  const read = (f: string) => readFileSync(`src/components/axis/home/${f}`, "utf8");
  const bar = read("axes-filter-bar.tsx");
  expect(bar).toMatch(/max-sm:hidden xl:flex-1" role="group" aria-label="屬性"/);
  expect(bar).toMatch(/\{dateRow\}\s*\{pairsRow\}\s*\{narrow && \([\s\S]*label="屬性"[\s\S]*更多/);
  expect(bar).toMatch(/<PairSearchPanel/); // 比較頁同一塊, 不另外刻
  expect(read("axes-home.tsx")).toMatch(/sm:hidden">[\s\S]{0,300}<AxesSortSelect/);
  expect(read("axis-card.tsx")).toMatch(/sm:hidden">\s*<RowMenu.* full \/>/);
  expect(read("row-actions.tsx")).toMatch(/full && mine[\s\S]*分享[\s\S]*full && !mine[\s\S]*儲存至個人/);
});
