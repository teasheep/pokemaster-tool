// 排軸工具 · 隊伍: 純邏輯 (練度的選項與上限、引擎預設 vs 使用者改過的值、從 /pairs 收藏帶入)
//   這個檔不標 "use client" 也不 import 任何元件 —— tests/axis-team.test.ts 直接測它
//   練度的軸跟全站同一條 (AGENTS「練度欄位只留遊戲裡真的有的」): bonusLevel 1-5 = 寶1-5, 6-10 = 超覺醒1-5
import { LEVEL_OPTIONS, SYNC_GRID_CAPS } from "@/lib/collection-entry";
import { ALL_TYPES } from "@/data/sync-pairs";
import type { AxisPair } from "@/lib/axis/doc";
import { defaultOrders } from "@/lib/axis/doc";
import type { EnginePair, PairState } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { SyncPairType } from "@/lib/supabase/types";

type PairMeta = Pick<ClientPairRecord, "basePotential" | "hasAwakening" | "hasSixEx" | "hasExRole">;

/** 引擎的屬性編號 1..18 = ALL_TYPES 的順序 (一般 … 妖精, 與官方 TYPE_0NN 圖示同號) */
export function typeOfId(id: number | null | undefined): SyncPairType | null {
  return id && id >= 1 && id <= ALL_TYPES.length ? ALL_TYPES[id - 1]! : null;
}
export function idOfType(t: string | null | undefined): number | null {
  const i = t ? ALL_TYPES.indexOf(t as SyncPairType) : -1;
  return i >= 0 ? i + 1 : null;
}

export function gradeText(bonusLevel: number): string {
  return bonusLevel > 5 ? `超覺醒${Math.min(5, bonusLevel - 5)}` : `寶${Math.max(1, bonusLevel)}`;
}
/** 寶數下拉: 寶1-5, 能超覺醒的再加超覺醒1-5 (排軸一定是有這一對, 沒有「未持有」) */
/** current = 現在的值 (引擎的預設 / 別人的軸): 圖鑑說到不了、但引擎給了的也列出來 —— 不然下拉是一片空白 (Radix Select 找不到值),
 *  而且改別的欄位時 nextState 會把它悄悄夾掉 (例: 可爾妮 & 豪力 圖鑑 hasSixEx=false, 引擎預設 6★EX) */
export function gradeOptions(p: PairMeta, current?: number): number[] {
  const top = Math.max(p.hasAwakening ? 10 : 5, Math.min(10, current ?? 0));
  return Array.from({ length: top }, (_, i) => i + 1);
}
/** 原始星級 (3-5) */
export function baseStarOf(p: PairMeta): number {
  return Math.max(3, Math.min(5, p.basePotential ?? 5));
}
/** 星數只能從原始星級升到 5★, 能 6★EX 的再加 6 */
export function starOptions(p: PairMeta, current?: number): number[] {
  const out: number[] = [];
  const top = Math.max(p.hasSixEx ? 6 : 5, Math.min(6, current ?? 0));
  for (let s = Math.min(baseStarOf(p), Math.max(3, current ?? 5)); s <= top; s++) out.push(s);
  return out;
}
/** 等級: 全站的合法值 (140/150/180/200; Lv1 是收藏的「未設定」, 排軸不用)。
 *  別人的軸 / 影片軸可能是清單外的數字 —— 照實列出來, 不然下拉會是一片空白 (Radix Select 找不到值) */
export function levelOptions(current?: number): number[] {
  const base = LEVEL_OPTIONS.filter((n) => n > 1) as number[];
  return current && !base.includes(current) ? [...base, current].sort((a, b) => a - b) : base;
}
/** 石盤段數的上限 = 寶數 (超覺醒算寶5) */
export function gridMaxOf(bonusLevel: number): number {
  return Math.min(5, Math.max(1, bonusLevel));
}
/** 石盤段數: 沒給 = 寶數允許的上限 (引擎的預設) */
export function gridOf(s: PairState): number {
  const max = gridMaxOf(s.bonusLevel);
  return Math.min(max, s.syncGrid ?? max);
}
export const gridLabel = (i: number) => String(SYNC_GRID_CAPS[Math.max(0, Math.min(5, i))]);

/** 畫面上看到的練度: 使用者改過的 > 引擎預設; 兩個都沒有 (引擎還在讀) = null */
export function effState(p: AxisPair | undefined, e: EnginePair | null | undefined): PairState | null {
  return p?.state ?? e?.state ?? null;
}
/** 畫面上看到的潛能: undefined = 預設 (引擎的), null = 不帶 */
export function effPotential(p: AxisPair | undefined, e: EnginePair | null | undefined): number | null {
  if (p && p.potential !== undefined) return p.potential;
  return e?.potential ?? null;
}

/** 改一個欄位 → 一份完整、遊戲裡成立的練度 (寶數往下調時石盤夾回來; EX 體系要 6★EX 而且這一對有) */
export function nextState(cur: PairState, change: Partial<PairState>, p: PairMeta): PairState {
  const s = { ...cur, ...change };
  const stars = starOptions(p, cur.currentRarity);
  s.currentRarity = Math.max(stars[0]!, Math.min(stars[stars.length - 1]!, s.currentRarity));
  s.bonusLevel = Math.max(1, Math.min(gradeOptions(p, cur.bonusLevel).length, s.bonusLevel));
  s.exRoleEnabled = !!p.hasExRole && s.currentRarity >= 6 && s.exRoleEnabled;
  if (s.syncGrid != null) s.syncGrid = Math.max(0, Math.min(gridMaxOf(s.bonusLevel), s.syncGrid));
  return s;
}

/** 迎擊順位 (長度跟隊伍不一樣 = 遊戲預設) */
export function ordersOf(orders: number[], n: number): number[] {
  return orders.length === n ? orders : defaultOrders(n);
}

/** /pairs 收藏裡跟練度有關的那幾欄 (user_collection; 讀法照 lib/collection.ts) */
export type CollectionPick = {
  level: number;
  promotion: number;
  potential: number;
  superAwakening: number;
  syncGrid: number;
  exRoleUnlocked: boolean;
  luckySkills: string[];
};

/**
 * 收藏 → 排軸的練度。沒有這一對 (寶0) = null。
 * 收藏裡「還沒設定」的值不帶, 照引擎預設:
 *   - 等級 Lv1 = 收藏的「未設定」(AGENTS LEVEL_OPTIONS)
 *   - 石盤 0 (= 60) 是每張卡的起點, 大部分人沒設過 —— 帶進來會把石盤整個關掉
 */
export function stateFromCollection(e: CollectionPick, p: PairMeta, def: PairState): PairState | null {
  const grade = e.superAwakening > 0 ? 5 + Math.min(5, e.superAwakening) : Math.min(5, e.potential);
  if (grade < 1) return null;
  const s: PairState = {
    level: e.level > 1 ? e.level : def.level,
    bonusLevel: p.hasAwakening ? grade : Math.min(5, grade),
    currentRarity: e.promotion || baseStarOf(p),
    exRoleEnabled: e.exRoleUnlocked,
    ...(e.syncGrid > 0 ? { syncGrid: e.syncGrid } : {}),
  };
  return nextState(s, {}, p);
}

/**
 * 收藏的潛能 (最多 5 個, 遊戲裡拿過的) → 排軸要的一個。
 * 沒記 = undefined (照引擎預設); 引擎預設那個也在裡面 = 照預設; 否則挑第一個引擎認得的。
 */
export function potentialFromCollection(lucky: string[], def: number | null, known: ReadonlySet<number>): number | undefined {
  const ids = lucky.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return undefined;
  if (def != null && ids.includes(def)) return undefined;
  return ids.find((id) => known.has(id)) ?? ids[0];
}
