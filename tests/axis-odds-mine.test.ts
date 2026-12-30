// 自己的軸的機率 / 難易度: 分段算, 存在 axes.stats 的 odds (2026-12-27)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { AxisCardData } from "@/components/axis/home/card-data";
import { NO_ODDS, nextForOdds, nextJob, ODDS_OFF, withOdds } from "@/components/axis/home/use-odds";
import { nextToScore, NO_SCORES, scoreKey } from "@/components/axis/home/use-scores";
import { readStats, type AxisStats } from "@/lib/axis/damage-split";
import { engineDown, engineLacks } from "@/lib/axis/engine";
import odds from "@/data/video-axis-odds.json";
import { sameDoc, samePlay, videoSeconds, foldOdds, oddsPart, readStoredOdds, type AxisOp, type OddsTodo } from "@/lib/axis/odds";
import { saveAxisOdds } from "@/lib/axis/rows";

const DOC = { team: [], carry: null } as never;
const seeds = (n: number, from = 0) => Array.from({ length: n }, (_, k) => from + k + 1);
const STATS = { v: 1 as const, all: { p: [1, 2, 1], s: [0, 0, 0] }, foes: [], pairs: [], pf: [], pts: 9 } as never;
const RACE = { i: 1, n: 4 }, CALM: AxisOp = { races: [], tail: { i: 9, left: 12, share: 0.4 } };
const todo = (o: Partial<OddsTodo> = {}): OddsTodo => ({ v: 4, op: CALM, forced: 0, blind: 0, win: seeds(50), rolled: 200, ...o });

const OLD = STATS as AxisStats;

describe("分段", () => {
  it("先算難易度和 200 次; 成功不到 12 次就多擲 (最多 1000), 夠了才找是哪幾件", () => {
    expect(oddsPart(null)).toEqual({ step: "start" });
    expect(oddsPart(todo({ win: seeds(3) }))).toEqual({ step: "more", from: 200 });
    expect(oddsPart(todo({ win: seeds(3), rolled: 1000 }))).toMatchObject({ step: "keys", rolled: 1000 });
    expect(oddsPart(todo())).toMatchObject({ step: "keys", rolled: 200 });
  });
  it("接起來: 穩定的一段就好; 其他存到一半, 最後一段收成一份", () => {
    expect(foldOdds(null, { step: "start" }, { op: { races: [RACE, RACE, RACE] }, forced: 0, blind: 0, rolled: 200, win: seeds(196) }, DOC)).toEqual({ v: 4, p: 0.98, op: { races: [RACE, RACE, RACE] }, keys: [], tags: [] });
    const a = foldOdds(null, { step: "start" }, { op: { races: [{ ...RACE, left: 0.6 }] }, forced: 2, blind: 0, rolled: 200, win: seeds(5) }, DOC) as { todo: OddsTodo };
    expect(readStoredOdds({ odds: a })).toMatchObject({ done: false, odds: null, todo: { op: { races: [{ i: 1, n: 4, left: 0.6 }] }, rolled: 200 } });
    const b = foldOdds(a.todo, oddsPart(a.todo), { rolled: 400, win: seeds(9, 200) }, DOC) as { todo: OddsTodo };
    expect([b.todo.win.length, b.todo.rolled]).toEqual([14, 400]);
    const key = { i: 0, t: 8, what: "effect", name: "麻痺", p: 0.3 };
    const c = foldOdds(b.todo, oddsPart(b.todo), { p: 0.035, rest: 0.95, keys: [key] }, DOC);
    expect(c).toEqual({ v: 4, p: 0.035, op: { races: [{ i: 1, n: 4, left: 0.6 }] }, keys: [key], tags: ["restart", "status"], rest: 0.95, forced: 2 });
    expect(readStoredOdds(JSON.parse(JSON.stringify({ odds: c })))).toMatchObject({ done: true, odds: { p: 0.035, forced: 2 } });
  });
  it("不寫的也記下來, 不會一直重算; 沒有往前 = 丟錯, 不會無限迴圈", () => {
    expect(foldOdds(null, { step: "start" }, { empty: true }, DOC)).toEqual({ none: true });
    expect(foldOdds(todo({ blind: 30, win: [] }), { step: "keys", win: [], rolled: 1000 }, { p: 0, rest: 0, keys: [] }, DOC)).toEqual({ none: true });
    expect(readStoredOdds({ odds: { none: true } })).toEqual({ odds: null, todo: null, done: true });
    expect(() => foldOdds(todo(), { step: "more", from: 200 }, { rolled: 200, win: [] }, DOC)).toThrow();
    expect(() => foldOdds(null, { step: "start" }, { rolled: 200, win: [] }, DOC)).toThrow(); // 舊引擎沒有搶拍
  });
  it("讀不懂的 = 重算; 傷害明細照舊讀得到", () => {
    for (const odds of [undefined, null, 3, { todo: { at: 1 } }, { v: 1, p: 0.5, keys: [], tags: [] }, { v: 4, p: 9 }]) expect(readStoredOdds({ odds })).toMatchObject({ done: false, todo: null });
    expect(readStats({ ...(STATS as object), odds: { none: true } })?.pts).toBe(9);
  });
});

describe("存: 不蓋掉別人剛存的傷害明細, 不動「最後更新」", () => {
  /** 一列的假資料庫: 條件都符合才寫 */
  const db = (row: Record<string, unknown>) => {
    const conds: [string, unknown][] = [];
    let patch: Record<string, unknown> = {};
    const at = (k: string) => (k === "stats->all" ? JSON.stringify((row.stats as { all: unknown }).all) : k === "stats->>pts" ? ((row.stats as { pts?: number }).pts ?? null) : row[k]);
    const q = {
      update: (p: Record<string, unknown>) => ((patch = p), q),
      eq: (k: string, v: unknown) => (conds.push([k, v]), q),
      filter: (k: string, _op: string, v: unknown) => (conds.push([k, v]), q),
      select: async () => (conds.every(([k, v]) => at(k) === v) ? (Object.assign(row, patch), { data: [{ id: row.id }], error: null }) : { data: [], error: null }),
    };
    return { sb: { from: () => q } as never, sent: () => patch };
  };
  const READ = { id: "a", stats: STATS, engine: "e1", updatedAt: "t1" };
  const live = (o = {}) => ({ id: "a", stats: STATS, engine: "e1", updated_at: "t1", ...o });
  it("沒人動過 = 寫進去, 只送 stats, 原本的明細都在", async () => {
    const row = live(), d = db(row);
    expect(await saveAxisOdds(d.sb, READ, { none: true })).toBe(true);
    expect(Object.keys(d.sent())).toEqual(["stats"]);
    expect(row.stats).toEqual({ ...(STATS as object), odds: { none: true } });
  });
  it("算的期間內容又存過 / 換了引擎 / 明細剛補上「分」 = 不寫, 那邊存的留著", async () => {
    const fresh = { ...(STATS as object), pts: 12 };
    for (const o of [{ updated_at: "t2" }, { engine: "e2" }, { stats: fresh }, { stats: { ...(STATS as object), all: { p: [5, 5, 5], s: [0, 0, 0] } } }]) {
      const row = live(o), before = JSON.stringify(row);
      expect(await saveAxisOdds(db(row).sb, READ, { none: true })).toBe(false);
      expect(JSON.stringify(row)).toBe(before);
    }
  });
  it("只動 stats 的更新不算改過這份軸 (0094 的 trigger)", () => {
    expect(readFileSync("supabase/migrations/0094_axis_stats.sql", "utf8")).toMatch(/array\['stats', 'score', 'engine', 'updated_at'\]/);
  });
});

describe("首頁補算", () => {
  const STATS = { ...(OLD as object), ty: [[1, 1]] } as unknown as AxisStats;
  it("舊的明細沒有屬性 = 自己的軸補算一次, 引擎沒換也要; 算過還是沒有就不再試", () => {
    const c = card({ stats: OLD, score: 5, label: { mode: "dc" } as never });
    expect(nextToScore([c], new Map(), "e1")).toBe(c);
    expect(nextToScore([c], new Map([[scoreKey(c), { score: 5, stats: OLD, engine: "e1" }]]), "e1")).toBeNull();
    expect(nextToScore([{ ...c, kind: "shared" }], new Map(), "e1")).toBeNull();
  });
  const card = (o: Partial<AxisCardData>) => ({ key: "a", id: "a", kind: "mine", stats: STATS, engine: "e1", date: "d", ...o }) as AxisCardData;
  it("只算自己的、有明細的、還沒算完的; 引擎沒有這個方法 = 整頁都不再試", () => {
    expect(nextForOdds([card({ oddsDone: true }), card({ key: "b", kind: "shared" }), card({ key: "c", stats: null }), card({ key: "d", empty: true }), card({ key: "e" })], NO_ODDS, NO_SCORES)?.key).toBe("e");
    expect(nextForOdds([card({})], new Map([[scoreKey(card({})), null]]), NO_SCORES)).toBeNull();
    expect(nextForOdds([card({})], new Map([[ODDS_OFF, null]]), NO_SCORES)).toBeNull();
  });
  it("分數剛換成新引擎的 = 重算; 算好的補到那一列", () => {
    const c = card({ oddsDone: true });
    expect(nextForOdds([c], NO_ODDS, new Map([[scoreKey(c), { score: 1, stats: STATS, engine: "e2" }]]))).toBe(c);
    const odds = { v: 4 as const, p: 0.5, op: CALM, keys: [], tags: [] };
    expect(withOdds(c, new Map([[scoreKey(c), odds]])).odds).toBe(odds);
  });
  it("順序: 這一頁的分數 → 這一頁的機率 → 其他頁照清單順序 (先分數再機率); 換頁 = 看得到的先", () => {
    const L = { mode: "dc" } as never, mk = (key: string, engine = "e1") => card({ key, id: key, score: 5, engine, label: L });
    const a = mk("a"), b = mk("b", "e0"), c = mk("c"), d = mk("d", "e0"), all = [a, b, c, d];
    const scored = new Map(), odds = new Map(), order: string[] = [];
    const step = (seen: AxisCardData[], stop = 99) => {
      for (let k = 0; k < stop; k++) {
        const j = nextJob(seen, all, scored, odds, "e1");
        if (j.score) { order.push("分" + j.score.key); scored.set(scoreKey(j.score), { score: 6, stats: STATS, engine: "e1" }); }
        else if (j.odds) { order.push("機" + j.odds.key); odds.set(scoreKey(j.odds), null); }
        else return;
      }
    };
    step([a, b], 4);
    step([d]);
    expect(order).toEqual(["分b", "機a", "機b", "機c", "分d", "機d"]);
  });
  it("引擎算不了機率 = 其他頁連分數也不算; 別人的不排進去", () => {
    const L = { mode: "dc" } as never, old = card({ key: "z", id: "z", score: 5, engine: "e0", label: L });
    expect(nextJob([], [old], NO_SCORES, new Map([[ODDS_OFF, null]]), "e1")).toEqual({ score: null, odds: null });
    expect(nextJob([], [{ ...old, kind: "shared" } as AxisCardData], NO_SCORES, NO_ODDS, "e1")).toEqual({ score: null, odds: null });
    expect(nextJob([], [old], NO_SCORES, NO_ODDS, "e1").score?.key).toBe("z");
  });
  it("引擎停著 / 舊版沒有這個方法 = 留空不記; 其他錯 = 記下來", () => {
    expect([new Error("計算暫時無法使用，請稍後再試。")].every(engineDown)).toBe(true);
    expect(engineLacks(new Error('The RPC receiver does not implement the method "odds".'))).toBe(true);
    expect(engineDown(new Error("boom")) || engineLacks(new Error("boom"))).toBe(false);
  });
  it("這一條只收自己的軸的 id, 不收傳來的整份; 不進 MCP", () => {
    const route = readFileSync("src/app/api/axis/[op]/route.ts", "utf8"), odds = route.slice(route.indexOf('op === "odds"'));
    expect(odds.slice(0, 400)).toMatch(/row\?\.mine/);
    expect(route.slice(route.indexOf("export async function POST"))).not.toMatch(/odds/i);
    expect(readFileSync("src/lib/axis/mcp.ts", "utf8")).not.toMatch(/oddsDoc|axis\/odds/);
  });
});

describe("影片上的秒數什麼時候算數", () => {
  const doc = (script: object[], ids = ["1", "2", "3"]) => ({ team: ids.map((id) => ({ id })), script }) as never;
  const a = [{ actor: 0, moveId: 5, vt: 3 }, { actor: 1, sync: true, vt: 9 }];
  it("出招與隊伍都跟影片一樣才算; 練度 / 秒數不同沒關係, 換招 / 少一招 / 換順序 / 換拍組 = 照引擎", () => {
    expect(samePlay(doc(a), doc(a.map((x) => ({ ...x, vt: undefined }))))).toBe(true);
    for (const b of [[{ actor: 0, moveId: 6 }, a[1]], [a[0]], [a[1], a[0]]]) expect(samePlay(doc(a), doc(b))).toBe(false);
    expect(samePlay(doc(a), doc(a, ["1", "2", "4"]))).toBe(false);
  });
  it("整份都跟影片一樣 = 直接用影片那一份機率 (影片秒數 / 分數 / 練度來源不比); 練度、裝備、開關改過就自己算", () => {
    const d = (o: object = {}) => ({ v: 1, dcId: "1", stage: 0, team: [{ id: "1", state: { bonusLevel: 5 } }], orders: [1], spans: [], script: [{ actor: 0, moveId: 5, vt: 3 }], ...o }) as never;
    expect(sameDoc(d(), d({ vtKind: "act", videoScore: 9, derived: {}, gearSet: undefined, carry: null, script: [{ vt: 4.2, moveId: 5, actor: 0 }] }))).toBe(true);
    for (const o of [{ team: [{ id: "1", state: { bonusLevel: 3 } }] }, { gearSet: { flat: { atk: 5 } } }, { script: [{ actor: 0, moveId: 5, chances: { "crit|0": true } }] }, { foeChances: { "0:1": { x: true } } }]) expect(sameDoc(d(), d(o))).toBe(false);
    const route = readFileSync("src/app/api/axis/[op]/route.ts", "utf8");
    expect(route).toContain('same === "all" ? readOdds(video) : null');
  });
  it("改過 = 不送; 沒量過 = 照每一招的秒數; 量過 = 帶著; 秒數不能用的那幾支 = 不送", () => {
    expect(videoSeconds(false, { end: 178 })).toBeUndefined();
    expect(videoSeconds(true, {})).toEqual({ end: undefined });
    expect(videoSeconds(true, { end: 178 })).toEqual({ end: 178 });
    expect(videoSeconds(true, { end: null })).toBeUndefined();
  });
  it("影片軸的資料: 量過的帶著秒數, 「剩幾秒」照它寫", () => {
    const all = odds as unknown as Record<string, { end?: number | null; op: { tail?: { left: number } } }>;
    expect(all["yt_RfmeXtJJHbA"].end).toBe(179.5);
    expect(all["yt_RfmeXtJJHbA"].op.tail?.left).toBe(0.5);
    expect(all["yt_n3dMLFhQzu0"].end).toBeNull();
    expect(all["yt_n3dMLFhQzu0"].op.tail).toBeUndefined();
  });
});
