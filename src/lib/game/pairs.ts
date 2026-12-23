// 一對拍組在排軸裡的樣子: 招式欄 (說明 / 次數 / 計量槽…)、拍招、專屬潛能、預設練度
import type { EngineMove, EnginePair, PairState } from "@/lib/axis/engine-types";
import { loadPotentials, specialPotentials } from "@/lib/pairs/potentials";
import { loadGamePairs, loadGrids, loadMoves, type GameMove, type GamePair, type GamePairMove } from "./data";

/** 沒改過練度時: Lv200 / 寶5 (能超覺醒 = 超覺醒5) / 能 6★EX 就 6★EX / EX 體系開 */
export const defaultState = (p: GamePair): PairState => ({ level: 200, bonusLevel: p.awakening ? 10 : 5, currentRarity: p.sixEx ? 6 : p.rarity, exRoleEnabled: !!p.sixEx && p.exRole != null });
/** 主攻體系 (物理 / 特殊攻擊、技術、複合) */
const ATTACKERS = new Set([0, 1, 3, 6]);
/** 沒挑過潛能時: 主攻 擊中要害時威力提升2 / 輔助 首次上場時計數加速1 */
const defaultPotential = (p: GamePair) => (ATTACKERS.has(p.role) ? 13010602 : 15010101);

function moveOf(id: number, m: GameMove, flag: { tera?: true; mega?: true; max?: true } = {}): EngineMove {
  const own = m.desc.match(/【開放條件】\s*([^\n【]+)/)?.[1]?.trim() ?? null;
  return {
    moveId: id, name: m.name, typeId: m.type, power: m.power, acc: m.acc, gauge: flag.max ? 0 : m.gauge, uses: flag.max ? 1 : m.uses, trainer: !flag.max && !!m.trainer,
    category: m.category, target: String(m.target), ally: !flag.max && m.target === 0, charge: !flag.max && /等待攻擊狀態/.test(m.desc),
    extra: !!flag.tera || !!flag.mega || !!flag.max, ...(flag.max ? { max: true } : {}),
    unlock: flag.max ? null : flag.mega ? (own ? `拍招超級進化之後 · ${own}` : "拍招超級進化之後") : own, desc: m.desc,
  };
}

export type TeamAsk = { id: string; potential?: number | null; grid?: string[]; state?: { bonusLevel?: number; syncGrid?: number } };
/** grid = 這一對點了哪幾格 (學院拍組: 點了學招格才有那一招)
 *  learned = 引擎說它現在會哪幾招 (學院拍組點了超過 4 招時挑哪幾招、排第幾格照引擎); 沒給 = 照石盤的順序 */
export async function gamePair(ask: TeamAsk, grid: string[], learned?: number[]): Promise<Omit<EnginePair, "gridFrom" | "gaps">> {
  const [pairs, moves, grids, pot] = await Promise.all([loadGamePairs(), loadMoves(), loadGrids(), loadPotentials()]);
  const p = pairs[ask.id];
  if (!p) throw new Error(`沒有這一對拍組: ${ask.id}`);
  const list: GamePairMove[] = [...p.moves];
  if (p.academy) {
    const lit = new Set(grid);
    // 招式欄 4 格 → 本來會的以外最多再學幾招
    const learn = grids[ask.id].filter((c) => c[5] === "learn" && c[8] && lit.has(String(c[0])) && !list.some((m) => m.id === c[8]));
    if (learned) learn.sort((a, b) => (learned.indexOf(a[8]) + 1 || 99) - (learned.indexOf(b[8]) + 1 || 99));
    list.push(...learn.slice(0, Math.max(0, 4 - list.length)).map((c) => ({ id: c[8] })));
  }
  const sync = moves[p.sync];
  const known = new Set([...list.map((m) => m.id), ...(p.max ?? [])]);
  const formMoves = [...new Set((p.forms ?? []).flatMap((f) => f.moves ?? []))].filter((id) => !known.has(id) && moves[id]).map((id) => moveOf(id, moves[id]));
  return {
    id: ask.id, name: p.name, role: p.role, state: { ...defaultState(p), ...ask.state }, potential: ask.potential !== undefined ? ask.potential : defaultPotential(p),
    grid, special: specialPotentials(pot, ask.id),
    sync: { name: sync.name, typeId: sync.type || null, target: String(sync.target), desc: sync.desc, category: sync.category },
    moves: [...list.map((m) => moveOf(m.id, moves[m.id], m)), ...(p.max ?? []).map((id) => moveOf(id, moves[id], { max: true }))],
    ...(formMoves.length ? { formMoves } : {}),
  };
}
