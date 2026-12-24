// 裝備清單 (0099): 一件 = 遊戲裡的一件技能裝備 (部位 / 主題 / 白值 / 詞條), 同一件只填一次
//   2026-12-24 使用者:「先平行做一個可以填三件裝備的介面放在資源裡面 但不會計入比較、選人」
//   跟裝備套裝 (gear.ts) 互不影響, 只有本人看得到。範圍 = src/data/skill-gear.json (遊戲資料)
//   這個檔不可以標 "use client" (測試與 server 也 import)
import type { GearSlot, SkillPiece } from "@/lib/axis/engine-types";
import { GEAR_MAX, GEAR_SLOT_ZH, GEAR_STAT_ZH, type GearStatRange, type SkillGearData } from "@/lib/axis/skill-gear";
import { matchTags, type TagPick } from "./gear-tags";

/** 白值的順序 = 遊戲那一欄由上到下 */
export const ITEM_STATS = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
export type ItemStat = (typeof ITEM_STATS)[number];
export type GearItem = {
  id: string;
  slot: GearSlot;
  tags: number[];
  stats: Partial<Record<ItemStat, number>>;
  skills: number[];
  /** 建立時間 (新的在前面; 刪掉又復原的回到原本的位置) */
  at: string;
};
export type DbItem = { id: string; slot: string; tags: number[]; skills: number[]; created_at: string } & Record<ItemStat, number>;
/** 一次變更: 那一件最後變成什麼; null = 刪掉 */
export type ItemPatch = Record<string, GearItem | null>;

export const STEP = 5;

export const itemEmpty = (x: GearItem) => !x.tags.length && !x.skills.length && !ITEM_STATS.some((k) => x.stats[k]);

/** 打字的數字 → 這一項在遊戲裡可能的值 (5 的倍數, 不低於下限; 0 / 空白 = 沒有這一項) */
export const snapStat = (raw: number, r: Pick<GearStatRange, "min" | "max">) =>
  Number.isFinite(raw) && raw > 0 ? Math.max(r.min, Math.min(r.max, Math.round(raw / STEP) * STEP)) : 0;

/** 換部位: 新的部位抽不到的白值拿掉, 主題與詞條留著 */
export function withSlot(x: GearItem, slot: GearSlot, stats: SkillGearData["stats"]): GearItem {
  const kept = ITEM_STATS.flatMap((k) => {
    const v = x.stats[k];
    const r = stats[slot].find((s) => s.stat === k);
    return v && r && v >= r.min && v <= r.max ? [[k, v] as const] : [];
  });
  return { ...x, slot, stats: Object.fromEntries(kept) };
}

export const itemPiece = (x: GearItem): SkillPiece => ({ tags: x.tags, stats: x.stats, skills: x.skills });
export const withPiece = (x: GearItem, p: SkillPiece): GearItem => ({
  ...x,
  tags: (p.tags ?? []).slice(0, GEAR_MAX.tags),
  skills: (p.skills ?? []).slice(0, GEAR_MAX.skills),
  stats: Object.fromEntries(ITEM_STATS.flatMap((k) => (p.stats?.[k] ? [[k, p.stats[k]!] as const] : []))),
});

export const itemFromDb = (r: DbItem): GearItem => ({
  id: r.id,
  slot: r.slot as GearSlot,
  tags: r.tags ?? [],
  skills: r.skills ?? [],
  stats: Object.fromEntries(ITEM_STATS.flatMap((k) => (r[k] > 0 ? [[k, r[k]] as const] : []))),
  at: r.created_at,
});
export const itemToDb = (x: GearItem): DbItem => ({
  id: x.id, slot: x.slot, tags: x.tags, skills: x.skills, created_at: x.at,
  ...(Object.fromEntries(ITEM_STATS.map((k) => [k, x.stats[k] ?? 0])) as Record<ItemStat, number>),
});

/** 新的在前面 */
export function applyItems(list: readonly GearItem[], p: ItemPatch): GearItem[] {
  const m = new Map(list.map((x) => [x.id, x]));
  for (const [id, x] of Object.entries(p)) if (x) m.set(id, x); else m.delete(id);
  return [...m.values()].sort((a, b) => (a.at > b.at ? -1 : a.at < b.at ? 1 : a.id < b.id ? -1 : 1));
}

export type ItemFilter = { slot: GearSlot | "all"; tags: TagPick; query: string };

/** 這一件的字 (搜尋用): 部位 / 主題 / 白值名 / 詞條名與說明 */
export function itemText(x: GearItem, data: Pick<SkillGearData, "tags" | "skills">): string {
  const tag = (id: number) => data.tags.find((t) => t.id === id)?.name ?? "";
  const skill = (id: number) => { const s = data.skills.find((k) => k.id === id); return s ? `${s.name} ${s.desc}` : ""; };
  return [GEAR_SLOT_ZH[x.slot], ...x.tags.map(tag), ...ITEM_STATS.filter((k) => x.stats[k]).map((k) => GEAR_STAT_ZH[k]), ...x.skills.map(skill)].join(" ").toLowerCase();
}

/** 部位 + 搜尋 (空格 = 都要有); 主題另外算 (數量要「自己那一排不算」) */
export const matchText = (text: string, query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w));
export const matchItem = (x: GearItem, f: ItemFilter, data: Pick<SkillGearData, "tags" | "skills">) =>
  (f.slot === "all" || x.slot === f.slot) && matchTags(x.tags, f.tags, data.tags) && matchText(itemText(x, data), f.query);
