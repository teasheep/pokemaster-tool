// 排軸工具首頁 · 關卡代號 ⇄ 畫面上的字 (src/components/axis/home/stage-text.ts) 與卡片資料 (card-data.ts) —— mango
//   選關卡送出去的代號、卡片上的關卡字、新增軸的預設標題都是這一份; 對錯了沒有徵兆 (軸照樣建得起來, 只是關卡不對)
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { docFaces, faceOf, type AxisCardData } from "@/components/axis/home/card-data";
import {
  axesFacets,
  axisTypes,
  cardText,
  defaultTab,
  EMPTY_AXES_FILTER,
  filterAxes,
  groupByMode,
  hasAxesFilter,
  orderByMode,
  panelCount,
  parseAxesFilter,
  parseTab,
  serializeAxesFilter,
  shownDay,
  soleDmg,
  sortAxes,
  sortLabel,
  type AxesFilter,
} from "@/components/axis/home/filter";
import {
  defaultTitle,
  gvgId,
  parseGvgId,
  periodsOf,
  periodStatus,
  shownTitle,
  sortPeriods,
  stageHead,
  stageText,
  zhNth,
  type Period,
} from "@/components/axis/home/stage-text";
import { rowHead } from "@/components/axis/home/row-head";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import { emptyDoc } from "@/lib/axis/doc";
import type { EngineStage, EngineStages } from "@/lib/axis/engine-types";

/** 引擎的頭目有帶 trainer (actorId), EngineStage 的型別沒寫到 */
const foe = (name: string, trainer?: string) => ({ monster: "m", name, ...(trainer ? { trainer } : {}) }) as EngineStage["foes"][number];
const st = (i: number, weakId: number, foes: EngineStage["foes"]): EngineStage => ({ i, weak: "", weakId, npcs: foes.length, theme: "", enemy: "", foes });

const SF: EngineStages = {
  dcs: [
    { id: "cyc-1030460600610010", title: "每週傷害挑戰「與黑連一起特訓！」", start: "2026/12/08", end: "2026/12/11", stages: [st(0, 7, [foe("勞模", "ch0014_01_cheren"), foe("a"), foe("b")])] },
    {
      id: "8110",
      title: "激鬥訓練！",
      start: "2026/12/12",
      end: "2026/12/19",
      stages: [st(0, 10, [foe("皮卡丘", "ch0244_00_hop")]), st(1, 11, [foe("捷克羅姆", "ch0089_00_n")]), st(2, 14, [foe("岩殿居蟹", "ch0080_00_yamaotoko")])],
    },
  ],
  gvg: [
    {
      id: "8110",
      nth: 5,
      title: "",
      start: "2026/12/03",
      end: "2026/12/10",
      provisional: false,
      stages: Array.from({ length: 8 }, (_, k) => ({ ...st(0, k + 1, [foe("f")]), leader: k === 2 ? "馬志士" : "未公布", rounds: 18, dataRounds: 15 })),
    },
  ],
};

describe("道館戰的關卡代號 (SPEC 第 2 節)", () => {
  it("gvg-<期>-<關>-<輪>-<券>; R1-R3 一律 3 張", () => {
    expect(gvgId({ edition: "8110", stage: 3, round: 15, tickets: 2 })).toBe("gvg-8110-3-15-2");
    expect(gvgId({ edition: "8110", stage: 3, round: 2, tickets: 1 })).toBe("gvg-8110-3-2-3");
  });
  it("讀得回來 (含 -r 後綴); 不是道館戰就是 null", () => {
    expect(parseGvgId("gvg-8110-3-15-2")).toEqual({ edition: "8110", stage: 3, round: 15, tickets: 2 });
    expect(parseGvgId("gvg-8110-3-15-2-r1")).toEqual({ edition: "8110", stage: 3, round: 15, tickets: 2 });
    expect(parseGvgId("cyc-1030460600610010")).toBeNull();
    expect(parseGvgId("8110")).toBeNull();
  });
  it("第幾次照站上的叫法", () => {
    expect([1, 5, 10, 12, 21].map(zhNth)).toEqual(["一", "五", "十", "十二", "二十一"]);
  });
});

describe("卡片上的關卡字 + 新增軸的預設標題", () => {
  it("道館對戰不寫第幾關 (12/27 使用者:「第X關不要 反而會跟倫次搞混」); 以前存著的預設標題換成現在的寫法, 自己取的名字不動", () => {
    const t = stageText("gvg-8110-3-15-2", 0, SF), now = defaultTitle(t);
    for (const old of ["第五次道館戰 第 3 關 馬志士 Ex12 · 2 張", "第五次道館對戰 第 3 關 馬志士 Ex12 · 2 張", "第五次道館對戰 第 3 關 Ex12 · 2 張", now]) expect(shownTitle(old, t)).toBe(now);
    for (const mine of ["第 3 關 練習", "第五次道館對戰 第 3 關 馬志士 Ex12 · 2 張 乙隊", ""]) expect(shownTitle(mine, t)).toBe(mine);
    const s = stageText("8110", 1, SF);
    expect(shownTitle(defaultTitle(s), s)).toContain("第 2 關");
    expect(Object.values(stageHead(t)).join(" ")).not.toMatch(/第 \d+ 關/);
    for (const f of ["home/stage-text.ts", "stage-picker.tsx"]) expect(fs.readFileSync(`src/components/axis/${f}`, "utf8")).not.toContain("第 ${g.stage} 關");
    expect(fs.readFileSync("src/app/axes/[id]/hero.ts", "utf8")).toMatch(/mode === "gvg" \? \[`\$\{st\.period\}道館對戰`, st\.round/);
  });
  it("道館戰: 第五次 / 館主 / Ex 才寫券", () => {
    const t = stageText("gvg-8110-3-15-2", 0, SF);
    expect(t).toMatchObject({ mode: "gvg", modeLabel: "道館對戰", period: "第五次", stage: "馬志士", round: "Ex12 · 2 張", weakId: 3 });
    expect(defaultTitle(t)).toBe("第五次道館對戰 馬志士 Ex12 · 2 張");
    expect(stageText("gvg-8110-1-2-3", 0, SF)).toMatchObject({ stage: TYPE_LABELS[T(1)], round: "R2" }); // 館主未公布 = 寫弱點屬性
  });
  it("每週傷害挑戰: VS 誰", () => {
    const t = stageText("cyc-1030460600610010", 0, SF);
    expect(t).toMatchObject({ modeLabel: "傷害挑戰", period: "VS 黑連", stage: null, weakId: 7 });
    expect(defaultTitle(t)).toBe("傷害挑戰 VS 黑連");
  });
  it("激鬥訓練: 沒有活動名就寫日期; 第幾關 VS 頭目 (名字表查得到寫訓練家)", () => {
    const t = stageText("8110", 1, SF, { ch0089_00_n: "N" });
    expect(t.period).toMatch(/12\/12$/);
    expect(t.stage).toBe("第 2 關 VS N");
    expect(defaultTitle(t)).toMatch(/^激鬥訓練 (2026\/)?12\/12 第 2 關 VS N$/);
    expect(stageText("8110", 2, SF).stage).toBe("第 3 關 VS 岩殿居蟹"); // 查不到訓練家 → 寶可夢
  });
  it("引擎清單沒有這一期 → 只寫種類, 不會整張卡壞掉; 影片軸自己帶的期別也認得", () => {
    const t = stageText("cyc-404", 0, SF);
    expect(t).toMatchObject({ modeLabel: "傷害挑戰", period: "", stage: null, weakId: null });
    expect(defaultTitle(t)).toBe("傷害挑戰");
    expect(stageText("gvg-8110-3-15-2", 0, null)).toMatchObject({ period: "", stage: null, round: "Ex12 · 2 張" });
    expect(stageText("cyc-404", 0, SF, {}, [{ ...SF.dcs[0], id: "cyc-404" }]).period).toBe("VS 黑連");
  });
  it("預設標題不超過 axes.title 的 60 字", () => {
    const long = { ...SF.dcs[0], title: `每週傷害挑戰「與${"很長的名字".repeat(20)}一起特訓！」` };
    expect(defaultTitle(stageText(long.id, 0, { ...SF, dcs: [long] })).length).toBeLessThanOrEqual(60);
  });
});

describe("選關卡的期別", () => {
  it("立繪只畫圖鑑查得到的訓練家 (NPC 沒有圖, 不畫就不會 404); 沒給名字表照畫", () => {
    const named = periodsOf(SF, "strong", { ch0244_00_hop: "赫普", ch0089_00_n: "N" })[0];
    expect(named.stages.map((s) => s.art)).toEqual(["ch0244_00_hop", "ch0089_00_n", null]);
    expect(named.stages.map((s) => s.boss)).toEqual(["赫普", "N", "岩殿居蟹"]);
    expect(periodsOf(SF, "strong")[0].stages.map((s) => s.art)).toEqual(["ch0244_00_hop", "ch0089_00_n", "ch0080_00_yamaotoko"]);
  });
  it("傷害挑戰只收 cyc-, 激鬥訓練只收數字; 道館戰的第幾關從 1 開始", () => {
    expect(periodsOf(SF, "dc").map((p) => p.id)).toEqual(["cyc-1030460600610010"]);
    expect(periodsOf(SF, "strong").map((p) => p.id)).toEqual(["8110"]);
    const g = periodsOf(SF, "gvg")[0];
    expect(g).toMatchObject({ id: "8110", title: "第五次" });
    expect(g.stages.map((s) => s.key)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(g.stages[2]).toMatchObject({ boss: "馬志士", rounds: 18, dataRounds: 15 });
  });
  it("進行中 → 即將開始 (越快開始越前面) → 已結束 (越近越前面)", () => {
    const p = (id: string, start: string, end: string): Period => ({ mode: "strong", id, title: id, start, end, stages: [] });
    const today = "2026-12-10";
    const list = [p("past-old", "2026-10-01", "2026-10-08"), p("soon-late", "2026-12-20", "2026-12-27"), p("live", "2026-12-08", "2026-12-11"), p("past-new", "2026-11-19", "2026-11-26"), p("soon", "2026-12-12", "2026-12-19")];
    expect(sortPeriods(list, today).map((x) => x.id)).toEqual(["live", "soon", "soon-late", "past-new", "past-old"]);
    expect(periodStatus({ start: "2026-12-03", end: "2026-12-10" }, today)).toBe("live"); // 最後一天還算進行中
  });
});

describe("卡片資料", () => {
  it("練度沒改過 = 不標寶數與星數; 最多三對", () => {
    expect(faceOf("10116900000", null)).toEqual({ pairId: "10116900000", grade: null, star: null });
    expect(faceOf("1", { level: 200, bonusLevel: 8, currentRarity: 6, exRoleEnabled: true })).toEqual({ pairId: "1", grade: 8, star: 6 });
    const doc = { ...emptyDoc("8110", 0), team: ["1", "2", "3", "4"].map((id) => ({ id, state: null, grid: null, gear: null })) };
    expect(docFaces(doc).map((f) => f.pairId)).toEqual(["1", "2", "3"]);
    expect(docFaces(emptyDoc("8110", 0))).toEqual([]);
  });
  it("server 也 import 的檔不可以標 use client; 假資料只在本機 next dev", () => {
    for (const f of ["src/components/axis/home/stage-text.ts", "src/components/axis/home/card-data.ts", "src/components/axis/home/demo.ts", "src/components/axis/home/filter.ts"]) {
      expect(fs.readFileSync(f, "utf8"), f).not.toMatch(/^\s*["']use client["']/m);
    }
    expect(fs.readFileSync("src/components/axis/home/load-home.ts", "utf8")).toMatch(/^import "server-only";/);
    expect(fs.readFileSync("src/app/axes/page.tsx", "utf8")).toContain('process.env.NODE_ENV !== "production" && sp.demo === "1"');
  });
});

// ── 首頁的篩選 (home/filter.ts, 2026-12-13 使用者:「排軸工具進去的地方要做篩選」) ──
//   壞掉沒有徵兆: 網址對了但重新整理不篩 / 數字算錯 (點了剩 0 份) / 選項跟著打字跳來跳去
const T = (weakId: number) => ALL_TYPES[weakId - 1]!;
const NAMES: Record<string, string> = { p1: "阿桔 & 毒蠍", p2: "小剛 & 大岩蛇", p3: "Ｎ & 捷克羅姆", p4: "莉佳 & 臭臭花" };
const nameOf = (id: string) => NAMES[id] ?? null;
/** 卡片照真的那一條路組 (stageText), 所以這裡也一起驗了 stageText 給的 periodKey / stageKey */
function card(key: string, kind: AxisCardData["kind"], dcId: string, stage: number, pairs: string[], extra: Partial<AxisCardData> = {}): AxisCardData {
  return {
    key,
    kind,
    id: kind === "video" ? null : key,
    videoId: kind === "video" ? key : null,
    dcId,
    stage,
    label: stageText(dcId, stage, SF),
    title: key,
    score: null,
    stats: null,
    date: null,
    faces: pairs.map((pairId) => ({ pairId, grade: null, star: null })),
    author: null,
    channel: null,
    visibility: null,
    gymName: null,
    videoUrl: null,
    ...extra,
  };
}
const CARDS = [
  card("a", "mine", "gvg-8110-5-15-2", 0, ["p1", "p2"], { title: "阿桔 Ex4 2張" }),
  card("b", "mine", "gvg-8110-3-15-2", 0, ["p2", "p4"]),
  card("c", "video", "cyc-1030460600610010", 0, ["p3"], { channel: "ChannelX" }),
  card("d", "shared", "8110", 1, ["p3", "p4"], { author: { displayName: "小智", lineName: "皮卡丘訓練家", avatarUrl: null } }),
  card("e", "video", "8110", 2, ["p1"]),
];
const TEXT = new Map(CARDS.map((c) => [c.key, cardText(c, nameOf)]));
const keys = (cs: AxisCardData[]) => cs.map((c) => c.key);
const F = (f: Partial<AxesFilter>): AxesFilter => ({ ...EMPTY_AXES_FILTER, ...f });
/** 寫回網址的那一份 (null = 不寫) → 讀網址的那一份 */
const sp = (o: Record<string, string | null>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Record<string, string>;

describe("首頁篩選: 關卡字給的篩選鍵", () => {
  it("道館戰 = 期別 id + 第幾關; 傷害挑戰沒有關; 激鬥好幾關才有關 (同一個數字在道館戰是期別、在激鬥是關卡代號, 篩選一律先看種類)", () => {
    expect(stageText("gvg-8110-3-15-2", 0, SF)).toMatchObject({ periodKey: "8110", periodStart: "2026-12-03", stageKey: 3 });
    expect(stageText("cyc-1030460600610010", 0, SF)).toMatchObject({ periodKey: "cyc-1030460600610010", periodStart: "2026-12-08", stageKey: null });
    expect(stageText("8110", 1, SF)).toMatchObject({ mode: "strong", periodKey: "8110", periodStart: "2026-12-12", stageKey: 1 });
    const one = { ...SF, dcs: [{ ...SF.dcs[1], id: "8120", stages: [SF.dcs[1].stages[0]] }] };
    expect(stageText("8120", 0, one)).toMatchObject({ stage: null, stageKey: null });
  });
  it("引擎清單沒有這一期: 照代號給期別 (篩選不漏掉它), 沒有開始日", () => {
    expect(stageText("cyc-404", 0, SF)).toMatchObject({ periodKey: "cyc-404", periodStart: null, stageKey: null });
    expect(stageText("gvg-8100-2-3-3", 0, SF)).toMatchObject({ periodKey: "8100", periodStart: null, stageKey: 2 });
  });
});

describe("首頁篩選: 網址", () => {
  it("讀得回來; 沒帶 = 不篩", () => {
    expect(parseAxesFilter({})).toEqual(EMPTY_AXES_FILTER);
    expect(parseAxesFilter({ mode: "gvg", type: "fire", period: "8110", stage: "5", q: "阿桔" })).toEqual({ ...EMPTY_AXES_FILTER, mode: "gvg", type: ["fire"], period: ["8110"], stage: [5], q: "阿桔" });
    expect(parseAxesFilter({ mode: ["dc", "gvg"] }).mode).toBe("dc");
  });
  it("手改網址塞垃圾 = 那一項不篩; 期別 / 第幾關要先有種類; 搜尋最多 200 字 (要放得下一條 YouTube 連結)", () => {
    const f = parseAxesFilter({ mode: "custom", type: "yy", period: "8110", stage: "3", q: "長".repeat(300) });
    expect(f).toEqual({ ...EMPTY_AXES_FILTER, q: "長".repeat(200) });
    expect(parseAxesFilter({ mode: "gvg", period: "<b>", stage: "abc" })).toMatchObject({ period: [], stage: [] });
    expect(parseAxesFilter({ mode: "gvg", stage: "123" }).stage).toEqual([]);
  });
  it("寫回網址: 沒選的不寫; 搜尋去頭尾空白; 期別 / 第幾關沒有種類不寫; 讀回來一樣", () => {
    expect(serializeAxesFilter(EMPTY_AXES_FILTER)).toEqual({ mode: null, type: null, weak: null, period: null, stage: null, q: null, round: null, tix: null, passive: null, pairs: null, own: null, dmg: null, op: null, odds: null, tag: null, from: null, to: null, sort: null });
    expect(serializeAxesFilter(F({ q: "  小剛 " })).q).toBe("小剛");
    expect(serializeAxesFilter(F({ period: ["8110"], stage: [3] }))).toMatchObject({ period: null, stage: null });
    const full = { mode: "strong", type: "ghost", weak: "dark", period: "8110", stage: "0", q: "N", round: null, tix: null, passive: null, pairs: "p1,p3", own: "1", dmg: "physical", op: "tight", odds: "low", tag: "gear", from: "2026-12-01", to: "2026-12-10", sort: "score" } as const;
    expect(serializeAxesFilter(parseAxesFilter(sp(full)))).toEqual(full);
    const g = { mode: "gvg", type: null, weak: null, period: null, stage: null, q: null, round: "15", tix: "2", passive: null, pairs: null, own: null, dmg: null, op: null, odds: null, tag: null, from: null, to: null, sort: null } as const;
    expect(serializeAxesFilter(parseAxesFilter(sp(g)))).toEqual(g);
  });
  it("清除鈕只在真的有篩的時候出現", () => {
    expect(hasAxesFilter(EMPTY_AXES_FILTER)).toBe(false);
    expect(hasAxesFilter(F({ q: "   " }))).toBe(false);
    expect(hasAxesFilter(F({ mode: "dc" }))).toBe(true);
    expect(hasAxesFilter(F({ type: ["fire"] }))).toBe(true);
  });
});

describe("首頁篩選: 篩出來的", () => {
  it("種類 → 第幾關; 沒有種類的期別 / 關不算數; 順序照原本的", () => {
    expect(keys(filterAxes(CARDS, F({ mode: "gvg" }), TEXT))).toEqual(["a", "b"]);
    expect(keys(filterAxes(CARDS, F({ mode: "gvg", stage: [5] }), TEXT))).toEqual(["a"]);
    expect(keys(filterAxes(CARDS, F({ mode: "strong", period: ["8110"], stage: [2] }), TEXT))).toEqual(["e"]);
    expect(keys(filterAxes(CARDS, F({ period: ["8110"], stage: [5] }), TEXT))).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("屬性: 還沒算過傷害的 = 先當關卡弱點", () => {
    expect(keys(filterAxes(CARDS, F({ type: [T(5)] }), TEXT))).toEqual(["a"]);
    expect(keys(filterAxes(CARDS, F({ type: [T(7)] }), TEXT))).toEqual(["c"]);
  });
  it("搜尋: 拍組的名字 / 標題 / 關卡字 / 誰的; 好幾個字 = 都要有; 全形半形大小寫一樣", () => {
    expect(keys(filterAxes(CARDS, F({ q: "小剛" }), TEXT))).toEqual(["a", "b"]);
    expect(keys(filterAxes(CARDS, F({ q: "大岩蛇 馬志士" }), TEXT))).toEqual(["b"]);
    expect(keys(filterAxes(CARDS, F({ q: "n" }), TEXT))).toEqual(["c", "d"]); // 「Ｎ & 捷克羅姆」
    expect(keys(filterAxes(CARDS, F({ q: "ＣＨＡＮＮＥＬｘ" }), TEXT))).toEqual(["c"]);
    expect(keys(filterAxes(CARDS, F({ q: "小智" }), TEXT))).toEqual(["d"]);
    expect(keys(filterAxes(CARDS, F({ q: "Ex4" }), TEXT))).toEqual(["a"]);
    expect(keys(filterAxes(CARDS, F({ q: "傷害挑戰" }), TEXT))).toEqual(["c"]);
    expect(keys(filterAxes(CARDS, F({ q: "   " }), TEXT))).toHaveLength(CARDS.length);
  });
  it("資訊視窗的字也搜得到: 影片連結 (哪一種寫法都行) / 影片編號 / 影片原標題 / 備註 (2026-12-25)", () => {
    const v = card("yt", "video", "8110", 0, ["p1"], { videoUrl: "https://www.youtube.com/watch?v=enkY2HsxCNk&t=12", videoTitle: "Fire 96M / 炎トリプル 9696万" });
    const n = card("n", "mine", "8110", 0, ["p2"], { note: "開場先放招式計量槽加速" });
    const cs = [...CARDS, v, n];
    const text = new Map(cs.map((c) => [c.key, cardText(c, nameOf)]));
    const find = (q: string) => keys(filterAxes(cs, parseAxesFilter(sp(serializeAxesFilter(F({ q })))), text));
    for (const q of [
      "https://www.youtube.com/watch?v=enkY2HsxCNk", "https://youtu.be/enkY2HsxCNk?si=abcdefgh", "https://m.youtube.com/watch?app=desktop&v=enkY2HsxCNk&list=PLabcdefghijklmnopqrstuvwxyz0123456&index=3",
      "youtube.com/shorts/enkY2HsxCNk", "https://www.youtube.com/live/enkY2HsxCNk", "enkY2HsxCNk", "9696万", "fire 96m",
    ]) expect(find(q), q).toEqual(["yt"]);
    expect(find("https://youtu.be/AAAAAAAAAAA")).toEqual([]);
    expect(find("計量槽加速")).toEqual(["n"]);
  });
  it("B 站 / X / Reddit 的連結也是哪一種寫法都找得到; App 複製出來的前面有標題也行 (2026-12-27)", () => {
    const vid = (key: string, videoUrl: string) => card(key, "video", "8110", 0, ["p1"], { videoUrl });
    const cs = [
      ...CARDS, vid("bili", "https://www.bilibili.com/video/BV1L23T65E43"), vid("bili3", "https://www.bilibili.com/video/BV1AxvWB4EXN?p=3"), vid("yt", "https://www.youtube.com/watch?v=enkY2HsxCNk"),
      vid("x", "https://x.com/i/status/2109650729325703572"), vid("rd", "https://www.reddit.com/comments/1yc6ywr/"),
    ];
    const text = new Map(cs.map((c) => [c.key, cardText(c, nameOf)]));
    const find = (q: string) => keys(filterAxes(cs, parseAxesFilter(sp(serializeAxesFilter(F({ q })))), text));
    const want: Record<string, string[]> = {
      bili: ["https://www.bilibili.com/video/BV1L23T65E43?p=1", "https://www.bilibili.com/video/BV1L23T65E43/?spm_id_from=333.1387.homepage.video_card.click&vd_source=0123456789abcdef0123456789abcdef", "https://m.bilibili.com/video/BV1L23T65E43", "https://b23.tv/BV1L23T65E43",
        "https://player.bilibili.com/player.html?isOutside=true&bvid=BV1L23T65E43&p=1", "BV1L23T65E43", "【寶可夢大師EX 妖精】 https://www.bilibili.com/video/BV1L23T65E43/?share_source=copy_web", "【寶可夢大師EX】https://www.bilibili.com/video/BV1L23T65E43"],
      bili3: ["https://www.bilibili.com/video/BV1AxvWB4EXN?p=3", "https://www.bilibili.com/video/BV1AxvWB4EXN"],
      x: ["https://x.com/someone/status/2109650729325703572?s=20", "https://twitter.com/someone/status/2109650729325703572/video/1", "https://x.com/i/web/status/2109650729325703572", "2109650729325703572"],
      rd: ["https://www.reddit.com/r/PokemonMasters/comments/1yc6ywr/some_title_here/?utm_source=share&utm_medium=web3x", "https://old.reddit.com/r/PokemonMasters/comments/1yc6ywr/", "https://redd.it/1yc6ywr", "https://www.reddit.com/comments/1yc6ywr/"],
      yt: ["某某的影片 https://youtu.be/enkY2HsxCNk?si=abc"],
    };
    for (const [key, qs] of Object.entries(want)) for (const q of qs) expect(find(q), q).toEqual([key]);
    for (const q of ["https://www.bilibili.com/video/BV1111111111", "https://x.com/a/status/2109650729325703573", "https://redd.it/zzzzzzz"]) expect(find(q), q).toEqual([]);
  });
  it("圖鑑查不到的拍組不會冒出 null 字樣", () => {
    expect(cardText(card("x", "mine", "8110", 0, ["zz"]), nameOf)).not.toContain("null");
  });
});

describe("首頁篩選: 每個選項的數字", () => {
  it("種類的數字: 沒選著的不看期別 / 關 (換過去就清掉), 選著的 = 清單的份數 (2026-12-27: 面板選了次數與券, 分段寫 34、清單 6 份)", () => {
    const all = { all: 5, gvg: 2, dc: 1, strong: 2 };
    expect(axesFacets(CARDS, EMPTY_AXES_FILTER, TEXT).modes).toEqual(all);
    expect(axesFacets(CARDS, F({ mode: "gvg", stage: [5] }), TEXT).modes).toEqual({ ...all, gvg: 1 });
    for (const f of [F({ mode: "gvg", stage: [3], type: [T(3), T(5)] }), F({ mode: "gvg", tix: [2], round: [15] }), F({ mode: "strong", period: ["8110"], stage: [2] }), F({ mode: "gvg", period: ["9999"] }), F({ mode: "dc", q: "黑連" })])
      expect(axesFacets(CARDS, f, TEXT).modes[f.mode!]).toBe(filterAxes(CARDS, f, TEXT).length);
    // 弱點選兩個: 兩顆的數字加起來 = 清單的份數
    const two = F({ mode: "gvg", stage: [3], type: [T(3), T(5)] });
    const ty = axesFacets(CARDS, two, TEXT).types;
    expect(ty.get(T(3))! + ty.get(T(5))!).toBe(filterAxes(CARDS, two, TEXT).length);
    expect(axesFacets(CARDS, F({ q: "小剛" }), TEXT).modes).toEqual({ all: 2, gvg: 2, dc: 0, strong: 0 });
  });
  it("屬性的數字跟著種類走", () => {
    const t = axesFacets(CARDS, F({ mode: "gvg" }), TEXT).types;
    expect([t.get("all"), t.get(T(3)), t.get(T(5)), t.get(T(7))]).toEqual([2, 1, 1, 0]);
  });
  it("沒選種類 = 沒有期別 / 關; 只有一期 = 不用選期別就列出關 (館主有寫就寫)", () => {
    expect(axesFacets(CARDS, EMPTY_AXES_FILTER, TEXT)).toMatchObject({ periods: [], stages: [] });
    const g = axesFacets(CARDS, F({ mode: "gvg" }), TEXT);
    expect(g.periods).toEqual([{ key: "8110", label: "第五次", n: 2 }]);
    expect(g.stages).toEqual([
      { key: 3, label: "馬志士", n: 1, types: [T(3)] },
      { key: 5, label: TYPE_LABELS[T(5)], n: 1, types: [T(5)] },
    ]);
    expect(axesFacets(CARDS, F({ mode: "strong" }), TEXT).stages.map((s) => s.label)).toEqual(["第 2 關 VS 捷克羅姆", "第 3 關 VS 岩殿居蟹"]);
  });
  it("選項不跟著屬性 / 搜尋增減 (打字時那一排不會跳), 數字才變; 選了的關也照樣列出別的關", () => {
    expect(axesFacets(CARDS, F({ mode: "gvg", type: [T(3)] }), TEXT).stages.map((s) => [s.key, s.n])).toEqual([
      [3, 1],
      [5, 0],
    ]);
    expect(axesFacets(CARDS, F({ mode: "gvg", stage: [5] }), TEXT).stages.map((s) => [s.key, s.n])).toEqual([
      [3, 1],
      [5, 1],
    ]);
  });
  it("好幾期: 新的在前, 沒選期別就不列關; 同一關好幾期 = 每一期的館主都寫", () => {
    const old = card("f", "video", "gvg-8100-3-15-2", 0, ["p2"]);
    const cs = [...CARDS, old];
    const text = new Map(cs.map((c) => [c.key, cardText(c, nameOf)]));
    const g = axesFacets(cs, F({ mode: "gvg" }), text);
    expect(g.periods.map((p) => [p.key, p.label, p.n])).toEqual([
      ["8110", "第五次", 2],
      ["8100", "8100", 1],
    ]);
    expect(g.stages).toEqual([]);
    expect(axesFacets(cs, F({ mode: "gvg", stage: [3] }), text).stages).toEqual([
      { key: 3, label: "馬志士", n: 2, types: [T(3)] },
      { key: 5, label: TYPE_LABELS[T(5)], n: 1, types: [T(5)] },
    ]);
    expect(axesFacets(cs, F({ mode: "gvg", period: ["8100"] }), text).stages).toEqual([{ key: 3, label: "館主", n: 1, types: [] }]);
  });
  it("網址帶進來、清單裡已經沒有的期別 / 關也列出來 (n = 0), 不然取消不掉", () => {
    const f = axesFacets(CARDS, F({ mode: "gvg", period: ["9999"], stage: [7] }), TEXT);
    expect(f.periods).toContainEqual({ key: "9999", label: "9999", n: 0 });
    expect(f.stages).toEqual([{ key: 7, label: "館主", n: 0, types: [] }]);
    expect(axesFacets(CARDS, F({ mode: "strong", period: ["8110"], stage: [9] }), TEXT).stages.at(-1)).toEqual({ key: 9, label: "第 10 關", n: 0 });
  });
});

// ── 12/14 使用者:「篩選要做得好一點 要可以搜尋 做更多類型的篩選等等 因為之後會有很~多的軸」「道館賽分數不要跟傷害戰分數混在一起」 ──
describe("首頁篩選 (12/14): 輪 / 券 / 拍組 / 只看我有的 / 排序 / 照種類分段", () => {
  it("網址: 輪與券只在道館戰; 拍組最多三對、去重、塞垃圾不收; own 只認 1; 排序不認得 = 最新", () => {
    expect(parseAxesFilter({ round: "15", tix: "2" })).toMatchObject({ round: [], tix: [] });
    expect(parseAxesFilter({ mode: "gvg", round: "0", tix: "4" })).toMatchObject({ round: [], tix: [] });
    expect(parseAxesFilter({ pairs: "p1,p1,<x>,p2,p3,p4" }).pairs).toEqual(["p1", "p2", "p3"]);
    expect(parseAxesFilter({ own: "yes" }).own).toBe(false);
    expect(parseAxesFilter({ sort: "hot" }).sort).toBe("new");
    expect(serializeAxesFilter(F({ round: [15], tix: [2] }))).toMatchObject({ round: null, tix: null });
  });
  it("清除鈕: 拍組 / 只看我有的算在篩; 排序不算", () => {
    expect(hasAxesFilter(F({ pairs: ["p1"] }))).toBe(true);
    expect(hasAxesFilter(F({ own: true }))).toBe(true);
    expect(hasAxesFilter(F({ sort: "score" }))).toBe(false);
  });
  it("關卡字帶輪與券 (R1-R3 不算券)", () => {
    expect(stageText("gvg-8110-5-15-2", 0, SF)).toMatchObject({ roundKey: 15, tickets: 2 });
    expect(stageText("gvg-8110-5-2-3", 0, SF)).toMatchObject({ roundKey: 2, tickets: null });
    expect(stageText("8110", 1, SF)).toMatchObject({ roundKey: null, tickets: null });
  });
  it("輪 / 券", () => {
    const cs = [...CARDS, card("g", "video", "gvg-8110-5-5-1", 0, ["p1"]), card("h", "video", "gvg-8110-5-2-3", 0, ["p2"])];
    const text = new Map(cs.map((c) => [c.key, cardText(c, nameOf)]));
    expect(keys(filterAxes(cs, F({ mode: "gvg", round: [15] }), text))).toEqual(["a", "b"]);
    expect(keys(filterAxes(cs, F({ mode: "gvg", tix: [1] }), text))).toEqual(["g"]);
    const f = axesFacets(cs, F({ mode: "gvg" }), text);
    expect(f.rounds).toEqual([
      { key: 2, label: "R2", n: 1 },
      { key: 5, label: "Ex2", n: 1 },
      { key: 15, label: "Ex12", n: 2 },
    ]);
    expect(f.tix).toEqual([
      { key: 1, label: "1 張", n: 1 },
      { key: 2, label: "2 張", n: 2 },
    ]);
    // 沒選道館戰 = 輪與券不篩也不列
    expect(keys(filterAxes(cs, F({ round: [15] }), text))).toHaveLength(cs.length);
    expect(axesFacets(cs, EMPTY_AXES_FILTER, text)).toMatchObject({ rounds: [], tix: [] });
  });
  it("拍組: 隊伍裡要有選的每一對; 那一排 = 選了的在前, 其他照「加上牠還剩幾份」多到少, 0 份的不列", () => {
    expect(keys(filterAxes(CARDS, F({ pairs: ["p3"] }), TEXT))).toEqual(["c", "d"]);
    expect(keys(filterAxes(CARDS, F({ pairs: ["p3", "p4"] }), TEXT))).toEqual(["d"]);
    expect(axesFacets(CARDS, EMPTY_AXES_FILTER, TEXT).pairs).toEqual([
      { pairId: "p1", n: 2 },
      { pairId: "p2", n: 2 },
      { pairId: "p3", n: 2 },
      { pairId: "p4", n: 2 },
    ]);
    expect(axesFacets(CARDS, F({ pairs: ["p4"] }), TEXT).pairs).toEqual([
      { pairId: "p4", n: 2 },
      { pairId: "p2", n: 1 },
      { pairId: "p3", n: 1 },
    ]);
  });
  it("只看我有的: 三對都有才算; 收藏還沒到 = 不篩、不給數字", () => {
    const owned = new Set(["p1", "p2", "p3"]);
    expect(keys(filterAxes(CARDS, F({ own: true }), TEXT, owned))).toEqual(["a", "c", "e"]);
    expect(axesFacets(CARDS, F({ mode: "gvg" }), TEXT, owned).own).toBe(1);
    expect(keys(filterAxes(CARDS, F({ own: true }), TEXT, null))).toHaveLength(CARDS.length);
    expect(axesFacets(CARDS, EMPTY_AXES_FILTER, TEXT, null).own).toBeNull();
  });
  it("搜尋: 屬性名 / 不打空白也找得到", () => {
    expect(keys(filterAxes(CARDS, F({ q: "第5關" }), TEXT))).toEqual(["a"]);
    expect(keys(filterAxes(CARDS, F({ q: "2張" }), TEXT))).toEqual(["a", "b"]);
  });
  it("排序: 最新 = 日期新的在前 (沒有日期照分數); 分數 = 高的在前, 沒有分數的最後; 同分照原本的順序", () => {
    const cs = [card("x", "mine", "8110", 0, [], { score: 5, date: "2026-12-01" }), card("y", "mine", "8110", 0, [], { score: 9, date: null }), card("z", "mine", "8110", 0, [], { score: null, date: "2026-12-10" }), card("w", "mine", "8110", 0, [], { score: 9 })];
    expect(keys(sortAxes(cs, "new"))).toEqual(["z", "x", "y", "w"]);
    expect(keys(sortAxes(cs, "score"))).toEqual(["y", "w", "x", "z"]);
    // 反過來排: 沒有日期 / 沒有分數的還是在最後
    expect(keys(sortAxes(cs, "old"))).toEqual(["x", "z", "y", "w"]);
    expect(keys(sortAxes(cs, "low"))).toEqual(["x", "y", "w", "z"]);
  });
  it("日期看那一列寫的那一天: 從影片存下來的 = 影片日期, 其他 = 台北的編輯日; 範圍含頭尾, 只填一邊 / 填反都可以, 沒有日期的不列", () => {
    const cs = [
      card("v", "video", "8110", 0, [], { date: "2026-12-08" }),
      card("m", "mine", "8110", 0, [], { date: "2026-12-27T03:00:00Z", title: "修羅 2026/12/8（第二場）" }),
      card("e", "mine", "8110", 0, [], { date: "2026-12-09T17:00:00Z", title: "自己取的" }), // 台北 12/10 01:00
      card("n", "video", "8110", 0, [], { date: null }),
    ];
    expect(cs.map(shownDay)).toEqual(["2026-12-08", "2026-12-08", "2026-12-10", null]);
    const text = new Map(cs.map((c) => [c.key, ""]));
    const got = (from: string | null, to: string | null) => keys(filterAxes(cs, F({ from, to }), text));
    expect(got("2026-12-08", "2026-12-08")).toEqual(["v", "m"]);
    expect(got("2026-12-09", null)).toEqual(["e"]);
    expect(got(null, "2026-12-09")).toEqual(["v", "m"]);
    expect(got("2026-12-10", "2026-12-08")).toEqual(["v", "m", "e"]);
    expect(keys(sortAxes(cs, "date"))).toEqual(["e", "v", "m", "n"]);
    expect(keys(sortAxes(cs, "new"))[0]).toBe("m"); // 最近編輯
    expect(parseAxesFilter({ from: "2026-02-31", to: "12/8" })).toMatchObject({ from: null, to: null });
    expect([hasAxesFilter(F({ to: "2026-12-08" })), panelCount(F({ from: "2026-12-01", to: "2026-12-08" }))]).toEqual([true, 1]);
  });
  it("照種類分段: 道館戰 → 傷害挑戰 → 激鬥訓練, 沒有的不列 (道館戰的分數不跟傷害排在一起)", () => {
    expect(groupByMode(CARDS).map((g) => [g.mode, keys(g.cards)])).toEqual([
      ["gvg", ["a", "b"]],
      ["dc", ["c"]],
      ["strong", ["d", "e"]],
    ]);
  });
});

describe("首頁重排 (2026-12-23 使用者:「排軸首頁還是太亂了」「那個分頁的位置 如果不往下滑 完全不會發現」)", () => {
  const home = fs.readFileSync("src/components/axis/home/axes-home.tsx", "utf8").replace(/\r\n/g, "\n");
  it("一次一份清單, 頁碼在清單上面而且黏著 (跟搜尋 / 排序 / 篩選同一條)", () => {
    expect(home).toContain('role="tablist"');
    expect(home).not.toMatch(/<Section\b/);
    expect(home).toMatch(/sticky top-14[\s\S]*?<AxesToolbar[\s\S]*?<Stepper[\s\S]*?<AxesFilterRows[\s\S]*?rows\.map/);
  });
  it("種類之間照樣不混 (12/14), 只是排成一條", () => {
    const xs = [["a", "dc"], ["b", "gvg"], ["c", "dc"], ["d", "strong"]].map(([key, mode]) => ({ key, label: { mode } })) as never[];
    expect(orderByMode(xs).map((c: { key: string }) => c.key)).toEqual(["b", "a", "c", "d"]);
  });
  it("道館戰不標跟影片差幾 % (影片是打倒分數、存的是傷害: +15866.7%)", () => {
    expect(fs.readFileSync("src/components/axis/home/load-home.ts", "utf8")).toContain('modeOf(r.dcId) === "gvg" ? null : listGap(');
  });
  it("排軸頁的返回: 桌機也有, 回到剛剛那一份清單", () => {
    const ed = fs.readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8");
    expect(ed).toMatch(/aria-label="返回"[\s\S]{0,260}readAxesUrl\(\)/);
    expect(home.indexOf("rememberAxesUrl(window")).toBeGreaterThan(home.indexOf("  useUrlState({"));
  });
});

describe("屬性 = 打出來的傷害, 不是關卡弱點 (2026-12-27 使用者:「有些一般系可以跨屬打道館 … 主要還是看他打的是什麼屬性傷害才對」)", () => {
  const ty = (t: [number, number][], p = 1, s = 0) => ({ v: 1 as const, all: { p: [p, p, p] as [number, number, number], s: [s, s, s] as [number, number, number] }, foes: [], pairs: [], pf: [], ty: t });
  const a = CARDS[0]; // 弱點 5
  const cross = { ...a, stats: ty([[1, 90], [5, 10]]) }, two = { ...a, stats: ty([[1, 60], [5, 40]], 0, 1) };
  it("最多的那一個; 第二多也有 1/3 = 兩個都算, 兩邊都篩得到; 沒有資料 = 關卡弱點", () => {
    expect([axisTypes(cross), axisTypes(two), axisTypes({ ...a, stats: null })]).toEqual([[T(1)], [T(1), T(5)], [T(5)]]);
    expect(filterAxes([cross], F({ type: [T(5)] }), TEXT)).toHaveLength(0);
    for (const t of [1, 5]) expect(filterAxes([two], F({ type: [T(t)] }), TEXT)).toHaveLength(1);
    const f = axesFacets([two], F({}), TEXT);
    expect([f.types.get("all"), f.types.get(T(1)), f.types.get(T(5))]).toEqual([1, 1, 1]);
  });
  it("關卡弱點另外一排; 搜尋兩個都比對", () => {
    expect(filterAxes([cross], F({ weak: [T(5)] }), TEXT)).toHaveLength(1);
    expect(filterAxes([cross], F({ weak: [T(1)] }), TEXT)).toHaveLength(0);
    expect(axesFacets([cross], F({}), TEXT).weak.filter((w) => w.n)).toEqual([{ key: T(5), n: 1 }]);
    expect(panelCount(F({ weak: [T(5)] }))).toBe(1);
    for (const t of [1, 5]) expect(filterAxes([cross], F({ q: `${TYPE_LABELS[T(t)]}屬性` }), new Map([[cross.key, cardText(cross, nameOf)]]))).toHaveLength(1);
  });
  it("主標 = 屬性 + 物理 / 特殊, 哪一關是小字; 自己取的名字照舊當主標", () => {
    const h = rowHead({ ...cross, kind: "video", title: "x 2026/12/17" });
    expect(h).toMatchObject({ main: `${TYPE_LABELS[T(1)]} 物理`, types: [T(1)], cls: "physical", named: false });
    expect(h.over).toBe(`第五次道館對戰 · ${TYPE_LABELS[T(5)]}`);
    expect(rowHead({ ...two, kind: "video", title: "" }).main).toBe(`${TYPE_LABELS[T(1)]}・${TYPE_LABELS[T(5)]} 特殊`);
    expect(rowHead({ ...cross, kind: "mine", title: "火隊練習" })).toMatchObject({ main: "火隊練習", named: true, cls: "physical" });
  });
});

describe("首頁篩選跟拍組頁同一套 (2026-12-27 使用者:「這一塊的UI再重構一下 有人說很難找 跟其他地方的篩選邏輯也有差」)", () => {
  const bar = fs.readFileSync("src/components/axis/home/axes-filter-bar.tsx", "utf8").replace(/\r\n/g, "\n");
  it("同一排選好幾個 = 或, 不同排 = 且; 拍組照舊都要有", () => {
    expect(keys(filterAxes(CARDS, F({ type: [T(3), T(5)] }), TEXT))).toEqual(["a", "b"]);
    expect(keys(filterAxes(CARDS, F({ mode: "gvg", stage: [3, 5], type: [T(5)] }), TEXT))).toEqual(["a"]);
    expect(keys(filterAxes(CARDS, F({ mode: "strong", stage: [1, 2] }), TEXT))).toEqual(["d", "e"]);
    expect(keys(filterAxes(CARDS, F({ pairs: ["p3", "p4"] }), TEXT))).toEqual(["d"]);
  });
  it("選項的數字 = 只選它剩幾份, 不受同一排已經選的影響", () => {
    const t = axesFacets(CARDS, F({ mode: "gvg", type: [T(3)] }), TEXT).types;
    expect([t.get("all"), t.get(T(3)), t.get(T(5))]).toEqual([2, 1, 1]);
  });
  it("網址: 逗號分隔, 讀回來一樣; 去重、垃圾那一個不收、其他照收; 以前的單一值照樣讀得懂", () => {
    const f = { mode: "gvg", type: "fire,water", weak: "ice,rock", period: "8110,8100", stage: "3,5", q: null, round: "2,15", tix: "1,3", passive: "特殊傷害0,物理傷害0", pairs: null, own: null, dmg: "physical,mixed", op: "race,tight", odds: "low,rare", tag: "relay", from: null, to: null, sort: null };
    expect(serializeAxesFilter(parseAxesFilter(sp(f)))).toEqual(f);
    expect(parseAxesFilter({ mode: "gvg", type: "fire,yy,fire", stage: "3,abc,5", dmg: "special,x" })).toMatchObject({ type: ["fire"], stage: [3, 5], dmg: ["special"] });
    expect(parseAxesFilter({ type: "fire" }).type).toEqual(["fire"]);
  });
  it("只選物理或特殊一類 = 「分數」照那一類排; 兩類都選 = 照分數", () => {
    expect(sortLabel("score", F({ dmg: ["physical"] }))).toBe("物理傷害高到低");
    expect(sortLabel("low", F({ dmg: ["physical", "special"] }))).toBe("分數低到高");
    expect([soleDmg(F({ dmg: ["special"] })), soleDmg(F({ dmg: ["special", "mixed"] })), soleDmg(EMPTY_AXES_FILTER)]).toEqual(["special", null, null]);
  });
  it("篩選鈕上的數字只算面板裡的 (種類 / 屬性 / 搜尋在外面看得到); 換了種類留下來的不算", () => {
    expect(panelCount(F({ mode: "gvg", type: [T(3)], q: "x", dmg: ["mixed"], stage: [3, 5], tix: [1], pairs: ["p1"], own: true }))).toBe(6);
    expect(panelCount(F({ stage: [3], round: [5] }))).toBe(0);
  });
  it("自己一份軸都沒有 = 打開停在影片軸; 網址寫了 tab 照網址", () => {
    expect([defaultTab(0), defaultTab(3), parseTab(undefined), parseTab("mine")]).toEqual(["videos", "mine", null, "mine"]);
  });
  it("零件用拍組頁那一份, 順序一樣; 每一排都有名稱; 屬性在面板外面, 弱點在面板裡", () => {
    expect(bar).toMatch(/import \{[^}]*Chip, FacetGroup, FILTER_PANEL, FilterClear, FilterSearch, FilterSort, FilterToggle[^}]*\} from "@\/components\/pair-filter-bar"/);
    expect(bar).toMatch(/<FilterSearch[\s\S]*?<AxesSortSelect [\s\S]*?<FilterToggle[\s\S]*?<FilterClear/);
    for (const label of ["傷害", "拍組", "次數", "關卡", "輪", "券"]) expect(bar).toContain(`"${label}"`);
    expect(bar.slice(bar.indexOf("const fields"), bar.indexOf("  return (\n    <div"))).not.toContain("TypeCountRow");
  });
});
