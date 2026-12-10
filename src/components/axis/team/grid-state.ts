// 排軸工具 · 石盤格子: 純邏輯 (相鄰 / 能量 / 點亮與取消) —— 不標 "use client", tests/axis-grid.test.ts 直接測
//   規則是遊戲的:
//     - 新點的格子要跟中心 (0,0) 或已點的格子相鄰 (座標是六角格的 axial 座標, 中心六格 = (0,0) 的六個鄰居)
//     - 用掉的能量不能超過上限 (石盤段數 60/62/…/70, 段數 ≤ 寶數)
//     - 寶數不夠的格子點不了
//     - 自動格 (free) 引擎本來就點亮, 不花能量, 也拿不掉
//     - 拿掉會讓別的格子跟中心斷開的不能拿 (一條路長出去的)
//     - 學院拍組: 整盤花寶珠不花能量, 學招格 (learn) 最多 3 格 (招式欄 4 格, sim-apfr: 確定的); 各色寶珠的上限是推測, 不擋
//   AxisPair.grid 存「手動點的格子」(不含自動格: 自動格跟著寶數變, 引擎自己會點)
import { SYNC_GRID_CAPS } from "@/lib/collection-entry";

/** 引擎回的一格 (GET /api/axis/grid?id=&b=) */
export type GridCell = {
  cellId: string;
  x: number;
  y: number;
  /** 要花多少能量 (0 = 擴大格 / 自動格) */
  energy: number;
  /** 要幾寶才能點 (1..5) */
  level: number;
  /** 種類 = 遊戲裡格子的顏色: stat 能力 / move 招式威力或命中 / sync 拍招威力 / max 極巨招式 / passive 被動 / moveEffect 招式多一個效果 / learn 學院的學招格 / other */
  kind: GridKind;
  name: string;
  /** 被動格才有 */
  desc?: string;
  moveId?: string;
  /** 這個寶數下引擎自動點亮 */
  free?: boolean;
  /** 這個寶數下可以手動點 */
  selectable?: boolean;
};
export type GridKind = "stat" | "move" | "sync" | "max" | "passive" | "moveEffect" | "learn" | "other";
/** 引擎 grid() 的回傳 (sim-fwyc): energy = 這個寶數 / 段數的能量上限; academy = 學院拍組 (整盤 0 能量, 改花寶珠, 上限是推測 → 不擋) */
export type GridBoard = { id: string; bonusLevel: number; syncGrid: number; energy: number; caps: number[]; academy: boolean; cells: GridCell[] };

const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const;
const key = (x: number, y: number) => `${x},${y}`;

/** 石盤段數 (0..5) → 能量上限 */
export const gridCap = (syncGrid: number) => SYNC_GRID_CAPS[Math.max(0, Math.min(5, syncGrid))]!;

/** 手動點的格子 (存檔的那一份): 不在這張盤上的、自動格都丟掉, 照盤上的順序 */
export function manualOf(cells: GridCell[], lit: Iterable<string>): string[] {
  const s = new Set(lit);
  return cells.filter((c) => !c.free && s.has(c.cellId)).map((c) => c.cellId);
}

/** 畫面上亮著的 = 自動格 + 手動點的 */
export function litOf(cells: GridCell[], picked: readonly string[]): Set<string> {
  const s = new Set(picked);
  return new Set(cells.filter((c) => c.free || s.has(c.cellId)).map((c) => c.cellId));
}

export function usedEnergy(cells: GridCell[], lit: ReadonlySet<string>): number {
  return cells.reduce((n, c) => n + (!c.free && lit.has(c.cellId) ? c.energy : 0), 0);
}

/** 從中心 + 自動格出發, 只走亮著的格子, 走得到的那些 (少數拍組的自動格不跟中心相連, 所以自動格也當起點) */
export function reachable(cells: GridCell[], lit: ReadonlySet<string>): Set<string> {
  const byPos = new Map(cells.filter((c) => lit.has(c.cellId)).map((c) => [key(c.x, c.y), c]));
  const seen = new Set(cells.filter((c) => c.free).map((c) => c.cellId));
  const q: [number, number][] = [[0, 0], ...cells.filter((c) => c.free).map((c) => [c.x, c.y] as [number, number])];
  while (q.length) {
    const [x, y] = q.pop()!;
    for (const [dx, dy] of NB) {
      const c = byPos.get(key(x + dx, y + dy));
      if (c && !seen.has(c.cellId)) {
        seen.add(c.cellId);
        q.push([c.x, c.y]);
      }
    }
  }
  return seen;
}

/** 這一格旁邊有沒有中心或亮著的格子 */
function touches(cells: GridCell[], lit: ReadonlySet<string>, c: GridCell): boolean {
  return NB.some(([dx, dy]) => {
    const x = c.x + dx, y = c.y + dy;
    return (x === 0 && y === 0) || cells.some((o) => o.x === x && o.y === y && lit.has(o.cellId));
  });
}

export type ToggleResult = { ok: true; picked: string[] } | { ok: false; why: string };

/** 學院拍組的學招格最多幾格 */
export const MAX_LEARN_CELLS = 3;

/** 點一格: 亮的 → 拿掉 (會斷開別格就不行); 暗的 → 點亮 (寶數 / 引擎的 selectable / 相鄰 / 學招格數 / 能量都要過) */
export function toggleCell(cells: GridCell[], picked: readonly string[], cellId: string, opt: { bonusLevel: number; cap: number }): ToggleResult {
  const c = cells.find((x) => x.cellId === cellId);
  if (!c) return { ok: false, why: "沒有這一格" };
  if (c.free) return { ok: false, why: "自動點亮的格子" };
  const lit = litOf(cells, picked);
  if (lit.has(cellId)) {
    lit.delete(cellId);
    const reach = reachable(cells, lit);
    if ([...lit].some((id) => !reach.has(id))) return { ok: false, why: "拿掉這一格, 後面點的會跟中心斷開" };
    return { ok: true, picked: manualOf(cells, lit) };
  }
  const lv = Math.min(5, Math.max(1, opt.bonusLevel));
  if (c.level > lv) return { ok: false, why: `寶${c.level} 才能點` };
  if (c.selectable === false) return { ok: false, why: "這一格不能點" };
  if (!touches(cells, lit, c)) return { ok: false, why: "要先點旁邊的格子" };
  if (c.kind === "learn" && cells.filter((o) => o.kind === "learn" && lit.has(o.cellId)).length >= MAX_LEARN_CELLS)
    return { ok: false, why: `學招格最多 ${MAX_LEARN_CELLS} 格` };
  const used = usedEnergy(cells, lit);
  if (used + c.energy > opt.cap) return { ok: false, why: `能量不夠 (剩 ${opt.cap - used}, 這一格要 ${c.energy})` };
  lit.add(cellId);
  return { ok: true, picked: manualOf(cells, lit) };
}

/**
 * 存著的格子現在還成不成立 (改了寶數 / 石盤段數之後): 寶數不夠的、跟中心斷開的、能量超過的。
 * 不自己幫使用者拿掉 —— 拿掉哪幾格是他的決定; 畫面標出來, 按一下才拿掉 (fixGrid)
 */
export function gridProblems(cells: GridCell[], picked: readonly string[], opt: { bonusLevel: number; cap: number }) {
  const lv = Math.min(5, Math.max(1, opt.bonusLevel));
  const byId = new Map(cells.map((c) => [c.cellId, c]));
  const locked = picked.filter((id) => (byId.get(id)?.level ?? 1) > lv);
  const lit = litOf(cells, picked.filter((id) => !locked.includes(id)));
  const reach = reachable(cells, lit);
  const cut = manualOf(cells, lit).filter((id) => !reach.has(id));
  const used = usedEnergy(cells, lit);
  return { locked, cut, used, over: Math.max(0, used - opt.cap) };
}

/** 拿掉寶數不夠與斷開的格子 (能量超過的那部分要使用者自己挑) */
export function fixGrid(cells: GridCell[], picked: readonly string[], opt: { bonusLevel: number; cap: number }): string[] {
  const { locked, cut } = gridProblems(cells, picked, opt);
  const drop = new Set([...locked, ...cut]);
  return manualOf(cells, picked.filter((id) => !drop.has(id)));
}

/** 畫圖: 平頂六角, y 朝上 (中心 (0,0)); 回傳每一格的中心點 (R = 六角的半徑) */
export function hexPos(c: { x: number; y: number }, R: number) {
  return { px: 1.5 * R * c.x, py: -Math.sqrt(3) * R * (c.y + c.x / 2) };
}
