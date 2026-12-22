// 一對拍組的全部遊戲資料 (給 MCP 的 get_pair / 依效果找拍組): 能力值 / 被動 / 招式 / 主題 / 形態 / 石盤 / 專屬潛能
import type { PairState } from "@/lib/axis/engine-types";
import { loadPotentials } from "@/lib/pairs/potentials";
import { loadGamePairs, loadGrids, loadMoves, loadPassives, loadThemes, TARGET_ZH, TYPE_ZH, type GameForm, type GameMove, type GamePair } from "./data";
import { gridBoard } from "./grid";
import { defaultState } from "./pairs";
import { pairStats, STAT_ZH } from "./stats";

export const ROLE_ZH = ["物理攻擊", "特殊攻擊", "輔助", "技術", "速戰", "場地", "複合"];
const FORM_ZH: Record<GameForm["kind"], string> = { mega: "超級進化", change: "形態變化", max: "極巨化", sync: "拍組招式後的形態", primal: "原始回歸", tera: "太晶化" };
const CAT_ZH = { physical: "物理", special: "特殊", status: "變化" } as const;
const KIND_ZH: Record<string, string> = { stat: "能力值", move: "招式威力", sync: "拍組招式威力", max: "極巨招式威力", passive: "被動", moveEffect: "招式追加效果", learn: "學會招式" };

let siteIds: Promise<Map<string, string>> | null = null;
/** 站上圖鑑的 id → 遊戲資料的 id (只有主角的拍組不一樣); 沒有遊戲資料 = null */
export async function gameId(id: string): Promise<string | null> {
  const pairs = await loadGamePairs();
  if (pairs[id]) return id;
  siteIds ??= Promise.resolve(new Map(Object.entries(pairs).filter(([, p]) => p.site).reverse().map(([k, p]) => [p.site!, k])));
  return (await siteIds).get(id) ?? null;
}

function moveOut(id: number, m: GameMove, flag?: string) {
  return {
    moveId: id, name: m.name, type: TYPE_ZH[m.type] || null, category: CAT_ZH[m.category], power: m.power || null, accuracy: m.acc, gauge: m.gauge, uses: m.uses,
    target: TARGET_ZH[m.target], ...(m.trainer ? { trainer_move: true } : {}), ...(flag ? { only_when: flag } : {}), desc: m.desc,
  };
}

export async function pairDetail(id: string, opt: { state?: Partial<PairState>; grid?: boolean } = {}) {
  const [pairs, moves, passives, themes, pot] = await Promise.all([loadGamePairs(), loadMoves(), loadPassives(), loadThemes(), loadPotentials()]);
  const p = pairs[id];
  if (!p) throw new Error(`沒有這一對的遊戲資料: ${id}`);
  const passive = (x: number) => ({ id: x, name: passives[x][0], desc: passives[x][1] });
  const state = { ...defaultState(p), ...opt.state };
  const flag = (m: GamePair["moves"][number]) => (m.tera ? "太晶化" : m.mega ? "拍組招式超級進化之後" : m.form ? "換形態之後" : undefined);
  const s = moves[p.sync];
  const board = opt.grid ? await gridBoard(id, 5, state.syncGrid ?? null) : null;
  return {
    id: p.site ?? id, name: p.name, type: TYPE_ZH[p.type], weak: TYPE_ZH[p.weak], role: ROLE_ZH[p.role], ...(p.exRole != null ? { ex_role: ROLE_ZH[p.exRole] } : {}),
    star: p.rarity, six_ex: !!p.sixEx, super_awakening: !!p.awakening, ...(p.academy ? { academy: true } : {}),
    state, stats: Object.fromEntries(pairStats(p, state).map((v, i) => [STAT_ZH[i], v])),
    moves: [...p.moves.map((m) => moveOut(m.id, moves[m.id], flag(m))), ...(p.max ?? []).map((m) => ({ ...moveOut(m, moves[m], "極巨化"), max_move: true }))],
    sync_move: moveOut(p.sync, s),
    passives: p.passives.map(passive),
    ...(p.awakenPassive ? { super_awakening_passive: { ...passive(p.awakenPassive), unlock: "超覺醒5" } } : {}),
    themes: p.themes.map(([t, b]) => ({
      id: t, name: themes[t],
      bonus: [b.hp && `我方全體最大HP +${b.hp}`, b.type && `我方全體使出${themes[t]}屬性攻擊時 攻擊・特攻 +${b.type}`, b.atk && `我方全體攻擊・特攻 +${b.atk}`, b.spe && `我方全體速度 +${b.spe}`].filter(Boolean),
    })),
    ...(p.forms?.length ? {
      forms: p.forms.map((f) => ({
        kind: FORM_ZH[f.kind], name: f.name, ...(f.type ? { type: TYPE_ZH[f.type] } : {}), ...(f.weak ? { weak: TYPE_ZH[f.weak] } : {}),
        ...(f.scale ? { stats_percent: Object.fromEntries(f.scale.map((v, i) => [STAT_ZH[i], v]).filter(([, v]) => v !== 100)) } : {}),
        ...(f.gained ? { gained_passives: f.gained.map(passive) } : {}), ...(f.lost ? { lost_passives: f.lost.map((x) => passives[x][0]) } : {}),
        ...(f.moves ? { moves: f.moves.map((m) => moves[m].name) } : {}), ...(f.sync ? { sync_move: moveOut(f.sync, moves[f.sync]) } : {}),
      })),
    } : {}),
    special_potentials: (pot.pairs[p.site ?? id] ?? []).map((c) => ({ cookie: c.label, options: c.skills.map((x) => ({ id: +x, name: pot.skills[x][0], desc: pot.skills[x][1] })) })),
    ...(board ? {
      grid: {
        energy: board.energy, note: "能量 0 的格子寶數夠就自動點亮; 其他要從中心一路連過去",
        cells: board.cells.map((c) => ({ id: c.cellId, x: c.x, y: c.y, energy: c.energy, needs_grade: c.level, kind: KIND_ZH[c.kind] ?? c.kind, name: c.name, ...(c.desc ? { desc: c.desc } : {}), ...(c.moveId ? { moveId: c.moveId } : {}) })),
      },
    } : {}),
  };
}

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
/** 招式 / 拍招 / 被動 / 石盤的名稱或說明裡有這段字的拍組 → 哪裡有 (words 全部都要在同一條裡) */
export async function findEffect(text: string): Promise<Map<string, string[]>> {
  const words = text.split(/\s+/).map(norm).filter(Boolean);
  const [pairs, moves, passives, grids] = await Promise.all([loadGamePairs(), loadMoves(), loadPassives(), loadGrids()]);
  const hit = (name: string, desc: string) => { const t = norm(name + desc); return words.every((w) => t.includes(w)); };
  const okMove = new Set(Object.keys(moves).filter((k) => hit(moves[k].name, moves[k].desc)).map(Number));
  const okPassive = new Set(Object.keys(passives).filter((k) => hit(...passives[k])).map(Number));
  const out = new Map<string, string[]>();
  for (const [id, p] of Object.entries(pairs)) {
    const at = new Set<string>();
    for (const m of [...p.moves.map((x) => x.id), ...(p.max ?? [])]) if (okMove.has(m)) at.add(`招式「${moves[m].name}」`);
    for (const m of [p.sync, ...(p.forms ?? []).flatMap((f) => f.sync ?? [])]) if (okMove.has(m)) at.add(`拍組招式「${moves[m].name}」`);
    for (const x of [...p.passives, ...(p.forms ?? []).flatMap((f) => f.gained ?? [])]) if (okPassive.has(x)) at.add(`被動「${passives[x][0]}」`);
    if (p.awakenPassive && okPassive.has(p.awakenPassive)) at.add(`超覺醒5「${passives[p.awakenPassive][0]}」`);
    for (const c of grids[id] ?? []) if (c[7] && okPassive.has(c[7])) at.add(`石盤「${c[6]}」`);
    if (at.size) out.set(p.site ?? id, [...at]);
  }
  return out;
}
