// 選拍組時的裝備標籤 (2026-12-23 使用者:「做標籤的篩選阿 火阿 主角阿 等等 可以一鍵加入符合標籤的這些拍組」)
//   標籤 = 遊戲裝備上的那一組 (skill-gear.json 的 tags: 屬性 18 / 地區 9 / 身分 8), 不是圖鑑的主題
//   同一排 = 或, 不同排 = 且 (站上篩選同一條); 純邏輯, 不可以標 "use client"
import { ALL_TYPES } from "@/data/sync-pairs";
import type { GearTag, GearTagKind, SkillGearData } from "@/lib/axis/skill-gear";
import type { ClientPairRecord } from "./types";

export const TAG_KINDS: { key: GearTagKind; label: string }[] = [
  { key: "type", label: "屬性" },
  { key: "region", label: "地區" },
  { key: "class", label: "身分" },
];

type Tagged = Pick<ClientPairRecord, "pairId" | "type" | "themes">;

/** 這一對的標籤。主角 (player-*) 在圖鑑是自己的編號, skill-gear.json 查不到 → 屬性 + 「主角」(圖鑑的 Main Character 跟「主角」標籤逐對一樣) */
export function gearTagsOf(p: Tagged, data: Pick<SkillGearData, "tags" | "pairs">): readonly number[] {
  const known = data.pairs[p.pairId];
  if (known) return known;
  const type = ALL_TYPES.indexOf(p.type as (typeof ALL_TYPES)[number]) + 1;
  return data.tags
    .filter((t) => (t.kind === "type" ? t.type === type : t.kind === "class" && t.name === "主角" && !!p.themes?.includes("Main Character")))
    .map((t) => t.id);
}

export type TagPick = ReadonlySet<number>;

/** 照標籤篩; skip = 那一排不算 (算那一排每個標籤的數量用) */
export function matchTags(own: readonly number[], pick: TagPick, tags: readonly GearTag[], skip?: GearTagKind): boolean {
  return TAG_KINDS.every(({ key }) => {
    if (key === skip) return true;
    const want = tags.filter((t) => t.kind === key && pick.has(t.id));
    return !want.length || want.some((t) => own.includes(t.id));
  });
}

/** 每個標籤還有幾對 (其他兩排照選好的算, 自己那一排不算) */
export function tagCounts(owns: readonly (readonly number[])[], pick: TagPick, tags: readonly GearTag[]): Map<number, number> {
  const out = new Map(tags.map((t) => [t.id, 0]));
  const kindOf = new Map(tags.map((t) => [t.id, t.kind]));
  for (const own of owns) {
    const ok = Object.fromEntries(TAG_KINDS.map(({ key }) => [key, matchTags(own, pick, tags, key)])) as Record<GearTagKind, boolean>;
    for (const id of own) if (kindOf.has(id) && ok[kindOf.get(id)!]) out.set(id, out.get(id)! + 1);
  }
  return out;
}

/** 一鍵加入 / 移除: 已經套別套的跳過 (要換就點那張卡); 都加了才變成移除 (只移除篩出來的) */
export function bulkPlan(shown: readonly string[], chosen: ReadonlySet<string>, inOther: (id: string) => boolean): { kind: "add" | "remove"; ids: string[] } | null {
  const add = shown.filter((id) => !chosen.has(id) && !inOther(id));
  if (add.length) return { kind: "add", ids: add };
  const remove = shown.filter((id) => chosen.has(id));
  return remove.length ? { kind: "remove", ids: remove } : null;
}
