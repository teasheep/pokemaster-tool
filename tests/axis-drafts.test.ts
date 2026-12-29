// 避免帳號底下堆廢棄的軸 (2026-12-23 使用者:「就是現在的模式 其他使用者帳號底下也會出現或塞一大堆的廢棄軸」→「很棒 照你的走」)
//   1. 選完關卡是草稿 (/axes/new), 按儲存才建檔
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import type { AxisCardData } from "@/components/axis/home/card-data";
import { axesFacets, cardText, EMPTY_AXES_FILTER } from "@/components/axis/home/filter";
import { stageText } from "@/components/axis/home/stage-text";
import { DRAFT_ID, draftPath, draftRow } from "@/lib/axis/rows";

const read = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const card = (key: string, o: Partial<AxisCardData> = {}, ids = ["1", "2", "3"]): AxisCardData => {
  const dcId = o.dcId ?? "8110";
  return {
    key, kind: "mine", id: `${key.padEnd(8, "0")}-0000-4000-8000-000000000000`, videoId: null, dcId, stage: 0, label: stageText(dcId, o.stage ?? 0, null, {}), title: key, score: null, stats: null, date: null,
    faces: ids.map((pairId) => ({ pairId, grade: null, star: null })), author: null, channel: null, visibility: "private", gymName: null, videoUrl: null, ...o,
  };
};

describe("新的軸: 按儲存才建檔", () => {
  it("網址帶關卡; 看不懂的網址 = null", () => {
    expect(draftPath("gvg-8110-4-14-3", 0)).toBe(`/axes/${DRAFT_ID}?dc=gvg-8110-4-14-3&s=0`);
    const r = draftRow("gvg-8110-4-14-3", "0")!;
    expect([r.id, r.dcId, r.stage, r.mine, r.doc.script.length]).toEqual([DRAFT_ID, "gvg-8110-4-14-3", 0, true, 0]);
    for (const [dc, s] of [[undefined, "0"], ["a b", "0"], ["8110", undefined], ["8110", "x"], ["../x", "1"]] as const) expect(draftRow(dc, s)).toBeNull();
  });
  it("首頁選完關卡不寫資料庫", () => {
    const src = read("src/components/axis/home/axes-home.tsx");
    const pick = src.slice(src.indexOf("const onPick ="), src.indexOf("const rename ="));
    expect(pick).toContain("open(draftPath(s.dcId, s.stage))");
    expect(pick).not.toContain("createAxis");
  });
  it("排軸頁: 建檔只有一條路 = 按儲存", () => {
    const ed = read("src/components/axis/editor/axis-editor.tsx");
    const save = ed.slice(ed.indexOf("const saveMine ="), ed.indexOf("const settled ="));
    expect(save).toContain("createAxis(sb, d, { title: (anew && meta.title) || stageLabel"); // anew = 原本那一份被刪掉, 使用者按「另存一份」
    expect(ed.match(/createAxis\(sb/g)).toHaveLength(1); // 儲存
    expect(ed.match(/copyAxis\(sb/g)).toHaveLength(1); // 儲存至個人 (首頁清單同一支)
  });
});

describe("一份軸一列 (2026-12-29 使用者:「把收納這個邏輯完全拿掉好了 因為不同的軸不同的東西太多了」)", () => {
  it("同一關同一隊也各自一列, 篩選的數字 = 份數", () => {
    const cards = [card("a", { score: 10 }), card("b", { score: 30 }, ["3", "1", "2"]), card("c")];
    const f = axesFacets(cards, EMPTY_AXES_FILTER, new Map(cards.map((x) => [x.key, cardText(x, (id) => id)])));
    expect(f.modes.all).toBe(3);
    expect(f.pairs.find((p) => p.pairId === "3")?.n).toBe(3);
  });
  it("沒有「另有 N 個版本」", () => {
    for (const f of ["axes-home.tsx", "axis-card.tsx", "filter.ts"]) expect(read(`src/components/axis/home/${f}`).replace(/^\s*\/\/.*$/gm, ""), f).not.toMatch(/個版本|groupVersions|versionKey/);
  });
});

describe("從影片存下來的", () => {
  it("清單標「來自影片」, 搜尋得到頻道; 自己排的沒有", () => {
    expect(cardText(card("a", { fromVideo: "某頻道" }), () => null)).toContain("某頻道");
    expect(cardText(card("a"), () => null)).not.toContain("來自影片");
  });
  it("同一支影片再存一次先問; 只找自己的那一份", () => {
    expect(read("src/components/axis/editor/axis-editor.tsx")).toContain("if (had) return setDupId(had);");
    const rows = read("src/lib/axis/rows.ts");
    expect(rows.slice(rows.indexOf("export async function myCopyOf"))).toMatch(/^[\s\S]{0,400}\.eq\("user_id", me\)\.eq\("forked_from", forkedFrom\)/);
  });
});
