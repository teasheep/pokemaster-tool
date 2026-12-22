// 排軸用的公開遊戲資料 (src/data/game, src/lib/game) —— 形狀 + 不可以進前端 bundle (石盤 1.8 MB)
//   跟引擎逐欄比對的在 game-data-engine.test.ts (只有旁邊有引擎的電腦跑得到)
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { loadGamePairs, loadGrids, loadGymFoes, loadMoves, TARGET_ZH } from "@/lib/game/data";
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
  it("只給 server 端用: 標 use client 的檔案不可以 import lib/game 或 data/game", () => {
    const bad = files("src").filter((f) => { const s = fs.readFileSync(f, "utf8"); return /^["']use client["']/m.test(s) && /^import (?!type)[^;]*["']@\/(lib|data)\/game\//m.test(s); });
    expect(bad).toEqual([]);
  });
});
