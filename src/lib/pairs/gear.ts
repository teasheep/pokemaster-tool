// 拍組的裝備 (0098): 一套 = 物攻白值 / 特攻白值 / 招式傷害 % / 拍招傷害 %, 套用到幾組拍組
//   2026-12-23 使用者:「最簡單的 招式+0~45% 拍招+0~45% 物攻白質 0~100 特攻白質 0~100 這樣子 然後可以選套用到哪些拍組」
//   四格的意思 = 排軸「填數值」(GearSet.flat) 那四格, 上限 / 名稱 / 圖也是同一份 (FLAT_MAX / GEAR_VALUES)
//   這個檔不可以標 "use client" (匯出圖與測試也 import)
import { FLAT_MAX, GEAR_VALUE_KEYS, GEAR_VALUES, snapTo, type GearValueKey } from "@/lib/axis/gear-set";
import type { FlatGear } from "@/lib/axis/engine-types";

export type GearValues = Record<GearValueKey, number>;
/** 一套 (自己的) */
export type GearSetRow = GearValues & { id: string; name: string };
/** 一隻拍組身上的那一套 (看別人的時候只有這個) */
export type PairGearView = GearValues & { name: string };

/** 名稱最多幾個字 (= 0098 的 check) */
export const GEAR_NAME_MAX = 12;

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

/** 「物攻白值 +100 / 拍招傷害 +36%」 (title) —— 只寫有填的 */
export const gearTitle = (g: GearValues) =>
  GEAR_VALUE_KEYS.filter((k) => g[k] > 0).map((k) => `${GEAR_VALUES[k].name} +${g[k]}${GEAR_VALUES[k].unit}`).join(" / ");
export const gearEmpty = (g: GearValues) => GEAR_VALUE_KEYS.every((k) => g[k] <= 0);
/** 選單 / 卡面上這一套叫什麼: 沒取名的 = 裝備 + 第幾套 */
export const gearLabel = (sets: readonly GearSetRow[], id: string) => {
  const i = sets.findIndex((s) => s.id === id);
  return i < 0 ? "" : sets[i]!.name || `裝備 ${i + 1}`;
};

type DbSet = { id: string; name: string; move_pct: number; sync_pct: number; atk: number; spa: number };
export const gearFromDb = (r: Omit<DbSet, "id">): PairGearView => ({ name: r.name, move: r.move_pct, sync: r.sync_pct, atk: r.atk, spa: r.spa });
export const gearToDb = (s: GearSetRow): DbSet => ({ id: s.id, name: s.name, move_pct: s.move, sync_pct: s.sync, atk: s.atk, spa: s.spa });

/** 0098 還沒套上 (表 / 函式不存在) = 當作沒有這個功能, 整塊不畫; 其他錯誤才是真的讀取失敗 */
export const gearMissing = (message: string) => /could not find the (table|function)|does not exist/i.test(message);

/** 存一套之後哪幾列要動: 沒在這一套的 = 套上去 (在別套的一起換過來), 不在新名單裡的 = 拿掉 */
export function gearPairDiff(byPair: ReadonlyMap<string, string>, setId: string, pairIds: readonly string[]) {
  const want = new Set(pairIds);
  return {
    add: [...want].filter((id) => byPair.get(id) !== setId),
    remove: [...byPair].filter(([id, s]) => s === setId && !want.has(id)).map(([id]) => id),
  };
}
