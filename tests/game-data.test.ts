// 排軸用的公開遊戲資料 (src/data/game, src/lib/game) —— 形狀 + 不可以進前端 bundle (石盤 1.8 MB)
//   跟引擎逐欄比對的在 game-data-engine.test.ts (只有旁邊有引擎的電腦跑得到)
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { loadGamePairs, loadGrids, loadGymFoes, loadMoves, lockedCells, TARGET_ZH, type GameCell } from "@/lib/game/data";
import { gridBoard } from "@/lib/game/grid";
import { gameStageInfo, gameStages } from "@/lib/game/stages";
import rules from "@/data/gvg-stage-rules.json";

const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));

describe("公開的遊戲資料", () => {
  it("每一對的招式都查得到名字與說明", async () => {
    const [pairs, moves, grids] = await Promise.all([loadGamePairs(), loadMoves(), loadGrids()]);
    const missing = Object.entries(pairs).flatMap(([id, p]) => [...p.moves.map((m) => m.id), ...(p.max ?? []), p.sync, ...(grids[id] ?? []).map((c) => c[8]).filter(Boolean)].filter((m) => !moves[m]?.name));
    expect(missing).toEqual([]);
    expect(Object.keys(pairs).length).toBeGreaterThan(650);
  });
  it("招式的目標代號都認得, 而且跟說明對得上 (自己 / 我方全體)", async () => {
    const all = Object.values(await loadMoves());
    expect([...new Set(all.map((m) => m.target))].filter((t) => !TARGET_ZH[t])).toEqual([]);
    const say = (t: string, re: RegExp) => { const l = all.filter((m) => TARGET_ZH[m.target] === t); return l.filter((m) => re.test(m.desc)).length / l.length; };
    expect(say("自己", /自己/)).toBeGreaterThan(0.95);
    expect(say("我方全體", /我方全體/)).toBe(1);
  });
  it("道館戰每一回都有規則 (npm run data:refresh)", async () => {
    const have = new Set(Object.values(rules.editions).map((e) => String(e.gvgId)));
    expect((await loadGymFoes()).map((e) => e.id).filter((id) => !have.has(id))).toEqual([]);
  });
  it("每週傷害挑戰: 進行中的那一關排第一, 打完的排最後", async () => {
    const { dcs } = await gameStages(Date.parse("2026-12-22T12:00:00+09:00"));
    expect(dcs[0].id).toMatch(/^cyc-/);
    expect(dcs[0].start <= "2026/12/22" && dcs[0].end >= "2026/12/22").toBe(true);
    expect(dcs.at(-1)!.end < "2026/12/22").toBe(true);
  });
  it("寶數越高點得到的格子越多; 關卡代號不對就報錯", async () => {
    const n = async (b: number) => (await gridBoard("10000000000", b)).cells.filter((c) => c.selectable).length;
    expect(await n(1)).toBeLessThan(await n(5));
    await expect(gameStageInfo("gvg-999-1-1-3", 0)).rejects.toThrow();
    await expect(gameStageInfo("cyc-1", 0)).rejects.toThrow();
  });
  it("第 2 次道館對戰: 基本分數第 9 輪起停在 200,000 (影片); 其他次照每一輪的表", async () => {
    const score = async (nth: string, round: number) => (await gameStageInfo(`gvg-${nth}-1-${round}-${round < 4 ? 3 : 2}`, 0)).gym?.score;
    expect([await score("8030", 7), await score("8030", 8), await score("8030", 9), await score("8030", 17)]).toEqual([175000, 200000, 200000, 200000]);
    expect(await score("8050", 9)).toBe(225000);
    // 第 1 次有自己的表 (解包 GvGRound; 影片結算 R3 30,000 / R5 50,000 / R6 60,000 / R7 75,000 / 第 9 輪 90,000)
    expect([await score("8010", 3), await score("8010", 5), await score("8010", 6), await score("8010", 7), await score("8010", 8), await score("8010", 9), await score("8010", 12)]).toEqual([30000, 50000, 60000, 75000, 90000, 90000, 90000]);
  });
  it("還沒開放的石盤格: 時間沒到不出現, 到了自己出現; 沒有日期的一直不出現", async () => {
    const all = JSON.parse(fs.readFileSync("src/data/game/grids.json", "utf8")) as Record<string, GameCell[]>;
    const gated = Object.entries(all).flatMap(([id, cs]) => cs.filter((c) => c.length > 9).map((c) => ({ id, cell: c[0], at: c[9] })));
    for (const g of gated) if (g.at !== null) expect(g.at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d\+08:00$/);
    const has = async (id: string, cell: number, now: number) => (await gridBoard(id, 5, null, now)).cells.some((c) => c.cellId === String(cell));
    // 每一個開放時間各挑一格 (全部都開放之後這裡是空的, 不算錯)
    for (const g of [...new Map(gated.map((x) => [x.at, x])).values()]) {
      const t = g.at ? Date.parse(g.at) : Date.parse("2099-01-01");
      expect(await has(g.id, g.cell, t - 1000)).toBe(false);
      expect(await has(g.id, g.cell, t)).toBe(g.at !== null);
      expect((await lockedCells(g.id, t - 1000)).has(String(g.cell))).toBe(true);
    }
    for (const cs of Object.values(await loadGrids(0))) expect(cs.some((c) => c.length > 9)).toBe(false);
  });
  it("圖鑑沒有的拍組不收 (跳過了哪幾對寫在 skipped.json)", async () => {
    const catalog = new Set((JSON.parse(fs.readFileSync("src/data/pomatools-pairs.json", "utf8")).records as { pairId: string }[]).map((r) => r.pairId));
    const pairs = await loadGamePairs(), gear = JSON.parse(fs.readFileSync("src/data/skill-gear.json", "utf8")).pairs as Record<string, unknown>;
    expect(Object.entries(pairs).filter(([id, p]) => !catalog.has(p.site ?? id)).map(([id]) => id)).toEqual([]);
    const skipped = (JSON.parse(fs.readFileSync("src/data/game/skipped.json", "utf8")) as { pairs: string[] }).pairs;
    // 圖鑑補上了就要重跑 npm run data:build
    expect(skipped.filter((id) => catalog.has(id) || pairs[id] || gear[id])).toEqual([]);
  });
  it("只給 server 端用: 標 use client 的檔案不可以 import lib/game 或 data/game", () => {
    const bad = files("src").filter((f) => { const s = fs.readFileSync(f, "utf8"); return /^["']use client["']/m.test(s) && /^import (?!type)[^;]*["']@\/(lib|data)\/game\//m.test(s); });
    expect(bad).toEqual([]);
  });
});
