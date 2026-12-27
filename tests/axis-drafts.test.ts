// 避免帳號底下堆廢棄的軸 (2026-12-23 使用者:「就是現在的模式 其他使用者帳號底下也會出現或塞一大堆的廢棄軸」→「很棒 照你的走」)
//   1. 選完關卡是草稿 (/axes/new), 按儲存才建檔   3. 同一關同一隊收成一列
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import type { AxisCardData } from "@/components/axis/home/card-data";
import { axesFacets, cardText, EMPTY_AXES_FILTER, groupVersions, sortGroups, versionKey } from "@/components/axis/home/filter";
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
    expect(ed.match(/copyAxis\(sb/g)).toHaveLength(1); // 存到我的軸 (首頁清單同一支)
  });
});

describe("同一關同一隊收成一列", () => {
  const a = card("a", { score: 10, date: "2026-12-20" });
  const b = card("b", { score: 30, date: "2026-12-01" }, ["3", "1", "2"]);
  const c = card("c", { score: null, date: "2026-12-22" });
  it("不看順序; 分數最高的在外面, 最新 = 這幾份裡最後改的", () => {
    const [g, ...rest] = groupVersions([a, b, c]);
    expect(rest).toEqual([]);
    expect(g!.top.key).toBe("b");
    expect(g!.others.map((x) => x.key)).toEqual(["a", "c"]);
    const other = card("d", { score: 20, date: "2026-12-21" }, ["1", "2", "9"]);
    expect(sortGroups(groupVersions([a, b, c, other]), "new").map((x) => x.top.key)).toEqual(["b", "d"]);
    expect(sortGroups(groupVersions([a, b, other]), "new").map((x) => x.top.key)).toEqual(["d", "b"]);
    expect(sortGroups(groupVersions([a, b, other]), "score").map((x) => x.top.key)).toEqual(["b", "d"]);
  });
  it("不同關 / 不同期 / 不同人 / 沒選滿三對的不收在一起", () => {
    expect(versionKey(a)).not.toBe(versionKey(card("e", { stage: 1 })));
    expect(versionKey(a)).not.toBe(versionKey(card("e", { dcId: "8111" })));
    const by = (displayName: string) => card(displayName, { kind: "shared", author: { displayName, lineName: null, avatarUrl: null } });
    expect(versionKey(by("甲"))).not.toBe(versionKey(by("乙")));
    // 影片軸: 不同頻道的不收 (2026-12-24 Aozoros 的小霞 Ex2 被收進 Silicrex 那一列); load-home 要把頻道帶進來
    const ch = (channel: string) => card("v", { kind: "video", channel });
    expect(versionKey(ch("甲"))).not.toBe(versionKey(ch("乙")));
    expect(versionKey(ch("甲"))).toBe(versionKey(ch("甲")));
    expect(fs.readFileSync("src/components/axis/home/load-home.ts", "utf8")).toContain("channel: v.source.author?.trim() || null");
    expect(groupVersions([card("x", {}, ["1"]), card("y", {}, ["1"]), card("z", {}, [])])).toHaveLength(3);
  });
  it("展開的記號不跟著「哪一份最高」變", () => {
    expect(groupVersions([a, b])[0]!.token).toBe(groupVersions([{ ...a, score: 99 }, b])[0]!.token);
  });
  it("篩選的數字 = 列數", () => {
    const cards = [a, b, c, card("d", {}, ["1", "2", "9"])];
    const text = new Map(cards.map((x) => [x.key, cardText(x, (id) => id)]));
    const f = axesFacets(cards, EMPTY_AXES_FILTER, text, null, versionKey);
    expect(f.modes.all).toBe(2);
    expect(f.pairs.find((p) => p.pairId === "1")?.n).toBe(2);
    expect(f.pairs.find((p) => p.pairId === "3")?.n).toBe(1);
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
