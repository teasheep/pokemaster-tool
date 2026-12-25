// 裝備套裝 (0098; 12/24 前叫「裝備」, 一件一件登記的那一份 = gear-items.ts): 一套 = 物攻白值 / 特攻白值 / 招式傷害 % / 拍招傷害 %, 套用到幾組拍組
//   2026-12-23 使用者:「最簡單的 招式+0~45% 拍招+0~45% 物攻白質 0~100 特攻白質 0~100 這樣子 然後可以選套用到哪些拍組」
//   四格的意思 = 排軸「填數值」(GearSet.flat) 那四格, 上限 / 名稱 / 圖也是同一份 (FLAT_MAX / GEAR_VALUES)
//   這個檔不可以標 "use client" (匯出圖與測試也 import)
import { FLAT_MAX, GEAR_VALUE_KEYS, GEAR_VALUES, snapTo, type GearValueKey } from "@/lib/axis/gear-set";
import type { FlatGear } from "@/lib/axis/engine-types";

export type GearValues = Record<GearValueKey, number>;
/** 一套 (自己的) */
export type GearSetRow = GearValues & { id: string; name: string; /** 備註 (0100): 「麻痺時」「無傷」這種 —— 條件不成立就沒那麼多; undefined = 資料庫還沒有這一欄 / 還沒寫過 */ note?: string; /** 建立時間 (排順序用; 刪掉又復原的要回到原本的位置) */ at: string };
/** 一隻拍組身上的那一套 (看別人的時候只有這個) */
export type PairGearView = GearValues & { name: string; note?: string };

/** 名稱最多幾個字 (= 0098 的 check) */
export const GEAR_NAME_MAX = 12;
/** 備註最多幾個字 (= 0100 的 check): 比較表 / 排刀選人一行剛好放得下 (9px × 10 = 90px), 不截斷 */
export const GEAR_NOTE_MAX = 10;

const int = (v: unknown, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(hi, Math.round(n))) : 0;
};

const stat = (v: unknown) => snapTo(int(v, FLAT_MAX.stat), GEAR_VALUES.atk.step, FLAT_MAX.stat);

/** 夾進範圍: 白值是 5 的倍數 (= 0098 的 check); 招式先佔, 拍招最多到 45 − 招式 (cleanFlat 同一個順序) */
export function cleanGear(x: Partial<Record<keyof GearValues, unknown>>): GearValues {
  const move = int(x.move, FLAT_MAX.pct);
  return { move, sync: int(x.sync, FLAT_MAX.pct - move), atk: stat(x.atk), spa: stat(x.spa) };
}

/** 四格 ↔ 排軸「填數值」那一份 */
export const gearToFlat = (g: GearValues): FlatGear => ({ stat: g.atk, spa: g.spa, move: g.move, sync: g.sync });
export const gearFromFlat = (f: FlatGear): GearValues => cleanGear({ move: f.move, sync: f.sync, atk: f.stat, spa: f.spa ?? f.stat });

/** 「物攻白值 +100 / 拍招傷害 +36% / 麻痺時」 (title) —— 只寫有填的 */
export const gearTitle = (g: GearValues & { note?: string }) =>
  [...GEAR_VALUE_KEYS.filter((k) => g[k] > 0).map((k) => `${GEAR_VALUES[k].name} +${g[k]}${GEAR_VALUES[k].unit}`), ...(g.note ? [g.note] : [])].join(" / ");
/** 一群人的同一隻拍組, 四種數字各自的最高 (比較表 / 下載圖把最高的標深); 都沒有 = 0 */
export function gearTops(list: readonly (GearValues | null | undefined)[]): GearValues {
  const top: GearValues = { atk: 0, spa: 0, move: 0, sync: 0 };
  for (const g of list) if (g) for (const k of GEAR_VALUE_KEYS) top[k] = Math.max(top[k], g[k]);
  return top;
}

export const gearEmpty = (g: GearValues) => GEAR_VALUE_KEYS.every((k) => g[k] <= 0);
/** 選單 / 卡面上這一套叫什麼: 沒取名的 = 套裝 + 第幾套 */
export const gearLabel = (sets: readonly GearSetRow[], id: string) => {
  const i = sets.findIndex((s) => s.id === id);
  return i < 0 ? "" : sets[i]!.name.trim() || `套裝 ${i + 1}`;
};

export type DbSet = { id: string; name: string; move_pct: number; sync_pct: number; atk: number; spa: number; note?: string; created_at: string };
export const gearFromDb = (r: Omit<DbSet, "id" | "created_at">): PairGearView => ({ name: r.name, move: r.move_pct, sync: r.sync_pct, atk: r.atk, spa: r.spa, ...(r.note === undefined ? {} : { note: r.note }) });
// 名稱在這裡才修: 注音輸入到一半會超過字數, 也不能邊打邊去空白
export const gearToDb = (s: GearSetRow): DbSet => ({ id: s.id, name: s.name.trim().slice(0, GEAR_NAME_MAX), move_pct: s.move, sync_pct: s.sync, atk: s.atk, spa: s.spa, created_at: s.at, ...(s.note === undefined ? {} : { note: [...s.note.trim()].slice(0, GEAR_NOTE_MAX).join("") }) });
/** 一次送好幾套: 有一套帶備註就每一套都帶 (欄位不一樣的一起送, 缺的那幾列會被寫成 null) */
export const gearRows = (sets: readonly GearSetRow[]): DbSet[] => {
  const rows = sets.map(gearToDb);
  return rows.some((r) => r.note !== undefined) ? rows.map((r) => ({ ...r, note: r.note ?? "" })) : rows;
};

/** 0098 還沒套上 (表 / 函式不存在) = 當作沒有這個功能, 整塊不畫; 其他錯誤才是真的讀取失敗 */
export const gearMissing = (message: string) => /could not find the (table|function)|does not exist/i.test(message);

/** 自己的裝備: 幾套 (照建立順序) + 哪一隻套了哪一套 */
export type GearData = { sets: readonly GearSetRow[]; byPair: ReadonlyMap<string, string> };
/** 一次變更 (改了就存, 全部的寫入都是這一種): 那一套 / 那一隻最後變成什麼; null = 刪掉 / 不套 */
export type GearPatch = { sets: Record<string, GearSetRow | null>; pairs: Record<string, string | null> };

export const mergeGear = (a: GearPatch, b: GearPatch): GearPatch => ({ sets: { ...a.sets, ...b.sets }, pairs: { ...a.pairs, ...b.pairs } });

export function applyGear(d: GearData, p: GearPatch): GearData {
  const sets = new Map(d.sets.map((s) => [s.id, s]));
  for (const [id, s] of Object.entries(p.sets)) if (s) sets.set(id, s); else sets.delete(id);
  const byPair = new Map(d.byPair);
  for (const [id, s] of Object.entries(p.pairs)) if (s) byPair.set(id, s); else byPair.delete(id);
  for (const [id, s] of byPair) if (!sets.has(s)) byPair.delete(id);
  return { sets: [...sets.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1)), byPair };
}

/** 刪掉一套 = 套用的一起拿掉 (資料庫會跟著刪; 寫出來才蓋得掉同一批還沒送的「套上去」) */
export const dropGear = (d: GearData, setId: string): GearPatch => ({
  sets: { [setId]: null },
  pairs: Object.fromEntries([...d.byPair].filter(([, s]) => s === setId).map(([p]) => [p, null])),
});

/** 復原一次變更: 只還原「現在還是那次改成的樣子」的 —— 之後又改過的不動, 原本那一套已經不在的也不動 */
export function undoGear(before: GearData, done: GearPatch, now: GearData): GearPatch {
  const sets: GearPatch["sets"] = {};
  for (const [id, s] of Object.entries(done.sets)) if (!s && !now.sets.some((x) => x.id === id)) sets[id] = before.sets.find((x) => x.id === id) ?? null;
  const alive = new Set([...now.sets.map((s) => s.id), ...Object.keys(sets).filter((id) => sets[id])]);
  const pairs: GearPatch["pairs"] = {};
  for (const [id, to] of Object.entries(done.pairs)) {
    const was = before.byPair.get(id) ?? null;
    if ((now.byPair.get(id) ?? null) === to && was !== to && (was === null || alive.has(was))) pairs[id] = was;
  }
  return { sets, pairs };
}
