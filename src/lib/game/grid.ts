// 拍檔石盤: 整張盤 + 哪幾格自動點亮 / 可以點 (遊戲規則; 點亮與取消的邏輯在 components/axis/team/grid-state.ts)
import type { GridBoard, GridKind } from "@/components/axis/team/grid-state";
import { SYNC_GRID_CAPS } from "@/lib/collection-entry";
import { loadGamePairs, loadGrids, loadPassives, type GameCell } from "./data";

const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const;

/** 自動點亮的格子: 0 能量、寶數夠, 是中心旁邊 6 格或前 10 格, 而且從中心一路連得過去 */
export function autoLit(cells: GameCell[], bonusLevel: number): Set<number> {
  const first = Math.min(...cells.map((c) => c[0]));
  const base = new Map(cells
    .filter(([id, x, y, energy, level]) => energy === 0 && level <= bonusLevel && (Math.abs(x) + Math.abs(y) + Math.abs(x + y) === 2 || id - first < 10))
    .map((c) => [`${c[1]},${c[2]}`, c]));
  const lit = new Set<number>(), queue: [number, number][] = [[0, 0]];
  for (let at = queue.pop(); at; at = queue.pop())
    for (const [dx, dy] of NB) {
      const c = base.get(`${at[0] + dx},${at[1] + dy}`);
      if (c && !lit.has(c[0])) { lit.add(c[0]); queue.push([c[1], c[2]]); }
    }
  return lit;
}

/** bonusLevel 1..10 (超覺醒 6..10 的石盤跟寶5 一樣), syncGrid 0..5 (沒給 = 寶數允許的最高段; 段數 ≤ 寶數) */
export async function gridBoard(id: string, bonusLevel: number, syncGrid: number | null = null, now = Date.now()): Promise<GridBoard> {
  const [pairs, grids, passives] = await Promise.all([loadGamePairs(), loadGrids(now), loadPassives()]);
  const cells = grids[id];
  if (!cells) throw new Error("沒有這一對拍組");
  const lv = Math.min(5, Math.max(1, bonusLevel)), academy = !!pairs[id].academy;
  const free = academy ? new Set<number>() : autoLit(cells, lv);
  return {
    id, bonusLevel: lv, syncGrid, energy: SYNC_GRID_CAPS[Math.min(lv, syncGrid ?? lv)], caps: [...SYNC_GRID_CAPS], academy,
    cells: cells.map(([cellId, x, y, energy, level, kind, name, passive, move]) => ({
      cellId: String(cellId), x, y, energy, level, kind: kind as GridKind, name,
      ...(passive ? { desc: passives[passive]?.[1] ?? "" } : {}), ...(move ? { moveId: move } : {}),
      free: free.has(cellId), selectable: level <= lv && (academy || (!free.has(cellId) && kind !== "learn")),
    })),
  };
}
