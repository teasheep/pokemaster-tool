// 公開的遊戲資料 (src/data/game) = 計算引擎看到的 —— 全拍組 / 全關卡逐欄比對
//   招式 / 石盤 / 關卡在這個 repo, 計算引擎自己讀同一個上游的原始檔; 只更新一邊的話畫面跟算出來的分數會對不起來, 而且沒有徵兆。
//   引擎不在這個 repo → 只有旁邊放著引擎的那台電腦會真的跑 (ENGINE_ROOT, 預設 ../poma-sim), 其他地方整組跳過
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import { gridBoard } from "@/lib/game/grid";
import { loadGamePairs } from "@/lib/game/data";
import { gamePair } from "@/lib/game/pairs";
import { pairStats } from "@/lib/game/stats";
import { gameStageInfo, gameStages } from "@/lib/game/stages";
import { generalPotentials, loadPotentials } from "@/lib/pairs/potentials";

const ROOT = path.resolve(process.env.ENGINE_ROOT ?? "../poma-sim");
const here = fs.existsSync(path.join(ROOT, "data/raw/pomatools/pairs")) && fs.existsSync(path.join(ROOT, "lab/run.mjs"));
const SKIP = JSON.parse(fs.readFileSync("src/data/game/skipped.json", "utf8")) as { pairs: string[]; cookies: string[] };
type Any = Record<string, never> & { [k: string]: unknown };
type Lab = { labTeam(dc: string, stage: number, team: unknown[]): Any[]; labStageInfo(dc: string, stage: number): Any };
const load = (p: string) => import(/* @vite-ignore */ pathToFileURL(path.join(ROOT, p)).href);
/** 只比這幾個鍵 (引擎那邊多給的不管) */
const pick = (o: Any, like: object) => Object.fromEntries(Object.keys(like).map((k) => [k, o[k]]));
/** 只列不一樣的那幾個值 (同一個欄位路徑合成一行 + 幾筆, 不然整份印出來什麼都看不到) */
const diffs = (list: [string, unknown, unknown][]) => {
  const by = new Map<string, { n: number; first: string }>();
  const walk = (key: string, at: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (a && b && typeof a === "object" && typeof b === "object" && Object.keys(a).length === Object.keys(b).length) return Object.keys(a).forEach((k) => walk(key, `${at}.${Array.isArray(a) ? "#" : k}`, (a as Any)[k], (b as Any)[k]));
    const e = by.get(at) ?? { n: 0, first: `${key}: 公開 ${JSON.stringify(a)?.slice(0, 160)} / 引擎 ${JSON.stringify(b)?.slice(0, 160)}` };
    e.n++;
    by.set(at, e);
  };
  for (const [k, a, b] of list) walk(k, "", a, b);
  return [...by].map(([at, e]) => `${at} ×${e.n} ${e.first}`);
};
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);

describe.skipIf(!here)("公開的遊戲資料 = 引擎看到的", () => {
  let lab: Lab, api: { pairIds(): string[]; gridBoard(id: string, b: number, sg: number | null): Any }, ids: string[];
  beforeAll(async () => {
    lab = (await load("lab/run.mjs")) as unknown as Lab;
    api = (await load("web/api.mjs")) as typeof api;
    // 只少比這次跳過的那幾對 (圖鑑還沒有, scripts/build-game-data.mjs 印出來的那份), 其他一對都不能少
    const all = api.pairIds().map(String);
    ids = all.filter((id) => !SKIP.pairs.includes(id));
    expect(all.filter((id) => !ids.includes(id)).sort()).toEqual([...SKIP.pairs].sort());
    expect(ids.slice().sort()).toEqual(Object.keys(await loadGamePairs()).sort());
  }, 60_000);

  // 名稱不比: 引擎用上游的短名 (「赤紅」), 站上用全名 (「美極套裝赤紅」); 命中率引擎沒有給出來
  //   formMoves 是站上多給的 (引擎的清單沒有)
  const mine = (e: Any) => ({ ...e, name: undefined, formMoves: undefined, moves: (e.moves as Any[]).map((m) => ({ ...m, acc: undefined })) });
  // 引擎把這兩招 (解除我方的異常狀態) 當成不用選人; 遊戲裡要選一位隊友 (目標代號 0)
  const CURE = new Set([18501, 19090]);
  it("每一對的招式 / 拍招 / 練度 / 潛能", async () => {
    const out: [string, unknown, unknown][] = [];
    for (const id of ids) {
      const [theirs] = lab.labTeam("8110", 0, [{ id }]);
      const ours = await gamePair({ id }, theirs.grid as string[], (theirs.moves as Any[]).map((m) => Number(m.moveId)));
      const clean = (e: Any) => sorted({ ...pick(e, ours), moves: (e.moves as Any[]).map((m, k) => ({ ...pick(m, ours.moves[k] ?? m), ...(CURE.has(Number(m.moveId)) ? { ally: true } : {}) })), sync: pick(e.sync as Any, ours.sync) });
      out.push([id, sorted(mine(ours as unknown as Any)), sorted(mine(clean(theirs) as Any))]);
    }
    expect(diffs(out)).toEqual([]);
  }, 120_000);

  it("每一對的能力值 (各等級 / 寶數 / 星數 / EX 體系)", async () => {
    const V = (await load("src/engine/vendor/pomatools-core.js")) as { getFinalStatValue(raw: unknown, st: unknown, k: string, i: number, o: object): number };
    const pairs = await loadGamePairs(), out: [string, unknown, unknown][] = [];
    const KEYS = ["hp", "atk", "def", "spa", "spd", "spe"];
    for (const id of ids) {
      const raw = JSON.parse(fs.readFileSync(path.join(ROOT, `data/raw/pomatools/pairs/${id}.json`), "utf8")), p = pairs[id];
      for (const [level, bonusLevel, up, ex] of [[1, 1, 0, 0], [37, 3, 0, 0], [140, 5, 1, 0], [150, 7, 0, 1], [200, 8, 1, 1], [200, 9, 9, 1], [200, 10, 9, 0]]) {
        if (bonusLevel > 5 && !p.awakening) continue;
        const st = { level, bonusLevel, currentRarity: Math.min(p.sixEx ? 6 : 5, p.rarity + up), exRoleEnabled: !!ex };
        out.push([`${id} ${JSON.stringify(st)}`, pairStats(p, st), KEYS.map((k) => V.getFinalStatValue(raw, { ...st, potential: 0, gridData: [] }, k, 0, {}))]);
      }
    }
    expect(diffs(out)).toEqual([]);
  });

  it("每一對的石盤 (寶1–5)", async () => {
    const out: [string, unknown, unknown][] = [];
    for (const id of ids) for (const b of [1, 2, 3, 4, 5]) out.push([`${id} 寶${b}`, sorted(await gridBoard(id, b)), sorted(api.gridBoard(id, b, null))]);
    for (const sg of [0, 3, 5]) out.push([`段數 ${sg}`, sorted(await gridBoard(ids[0], 4, sg)), sorted(api.gridBoard(ids[0], 4, sg))]);
    expect(diffs(out)).toEqual([]);
  }, 120_000);

  it("每一關的對手 / 會的招 / 規則 / HP / 券", async () => {
    const out: [string, unknown, unknown][] = [];
    const add = async (dc: string, i: number) => {
      const ours = await gameStageInfo(dc, i), theirs = lab.labStageInfo(dc, i);
      const gym = ours.gym && pick(theirs.gym as Any, ours.gym);
      out.push([`${dc}#${i}`, sorted(ours), sorted({ ...pick(theirs, ours), ...(gym ? { gym } : {}) })]);
    };
    const { dcs, gvg } = await gameStages();
    for (const d of dcs) for (const s of d.stages) await add(d.id, s.i);
    for (const e of gvg ?? []) for (let s = 1; s <= 8; s++) for (let r = 1; r <= 18; r++) await add(`gvg-${e.id}-${s}-${r}-${r <= 3 ? 3 : (r % 3) + 1}`, 0);
    expect(diffs(out)).toEqual([]);
  }, 120_000);

  it("關卡清單", async () => {
    const f = path.join(ROOT, "site/public/data/stages.json");
    if (!fs.existsSync(f)) return;
    const theirs = JSON.parse(fs.readFileSync(f, "utf8")) as { dcs: Any[]; gvg: Any[] };
    // 名稱站上照官方寫「第N次道館對戰」, 引擎那份是「第N回道館戰」
    for (const d of theirs.gvg as unknown as { title: string }[]) d.title = String(d.title).replace(/^第(\d+)回道館戰$/, "第$1次道館對戰");
    const ours = await gameStages();
    const rows = (t: Any[], o: { id: string }[]) => t.map((d): [string, unknown, unknown] => { const m = o.find((x) => x.id === d.id) as unknown as Any; return [String(d.id), sorted(m), m && sorted({ ...pick(d, m), stages: (d.stages as Any[]).map((s, k) => ({ ...pick(s, (m.stages as Any[])[k]), foes: (s.foes as Any[]).map((x, j) => pick(x, ((m.stages as Any[])[k].foes as Any[])[j])) })) })]; });
    expect(diffs([...rows(theirs.dcs, ours.dcs), ...rows(theirs.gvg, ours.gvg ?? [])])).toEqual([]);
  });

  it("一般潛能", async () => {
    const { generalPotentials: theirs } = (await load("lab/contrib.mjs")) as { generalPotentials(): unknown };
    // 圖示不比: 引擎把 酥脆 / 香脆 兩種餅乾的顏色寫反了, 站上這一份跟上游核對過 (scripts/build-potentials.mjs)
    const bare = (g: unknown) => (g as Any[]).map(({ cookie: _c, ...x }) => (void _c, sorted(x)));
    expect(bare(generalPotentials(await loadPotentials()))).toEqual(bare(theirs()));
  });
});
