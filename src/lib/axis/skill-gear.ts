// 技能裝備的全部可能值 (src/data/skill-gear.json, npm run data:build 產生) —— 排軸工具的裝備編輯器用
//   這個檔不可以標 "use client" (純資料與型別); 資料 118KB, 一律走 loadSkillGear() 的 dynamic import (只有打開技能裝備的人才載)
//   「生效」的判斷在引擎 (poma-sim gear.js resolveGear: 有設主題時, 主題跟拍組的主題有一個相符才生效); 這裡只是讓畫面標得出來
import type { GearSlot, SkillPiece } from "./engine-types";

export type GearTagKind = "type" | "region" | "class";
export type GearTag = { id: number; name: string; kind: GearTagKind; type?: number };
export type GearStatRange = { stat: string; min: number; max: number; guaranteed: boolean };
/** on = 作用在什麼 (招式 / 拍組招式 / 減傷); cond = 條件 (篩選用); best = 最高的那一階 (遊戲裡寫紅字) */
export type GearSkill = { id: number; name: string; desc: string; best: boolean; on: "move" | "sync" | "guard"; cond: GearCond; pct: number };
export type GearCond = "type" | "category" | "crit" | "status" | "weather" | "terrain" | "zone" | "field" | "self" | "all";
export type SkillGearData = { tags: GearTag[]; stats: Record<GearSlot, GearStatRange[]>; skills: GearSkill[]; pairs: Record<string, number[]> };

let cache: Promise<SkillGearData> | null = null;
export function loadSkillGear(): Promise<SkillGearData> {
  cache ??= import("@/data/skill-gear.json").then((m) => m.default as unknown as SkillGearData).catch((e) => {
    cache = null;
    throw e;
  });
  return cache;
}

export const GEAR_SLOTS: GearSlot[] = ["Bracelet", "Bandana", "Pin"];
/** 官方繁中: 技能手繩 / 技能領巾 / 技能胸針 */
export const GEAR_SLOT_ZH: Record<GearSlot, string> = { Bracelet: "手繩", Bandana: "領巾", Pin: "胸針" };
export const GEAR_ICON: Record<GearSlot, string> = {
  Bracelet: "/reference/ui/gear/skill_bracelet.webp",
  Bandana: "/reference/ui/gear/skill_bandana.webp",
  Pin: "/reference/ui/gear/skill_pin.webp",
};
/** 一般 (屬性) 裝備: 每個屬性 × 部位都是遊戲裡那一件自己的圖 (2026-12-12 使用者:「如果是屬性裝備有對應的圖示 不要混用」;
 *  scripts/fetch-type-gear-icons.mjs 從神奇寶貝百科抓的 ★3 那一張) —— 不要再畫成技能裝備的圖 + 角落屬性圖示 */
export const typeGearIcon = (type: string, slot: GearSlot) => `/reference/ui/gear/type_${type}_${slot.toLowerCase()}.webp`;
export const GEAR_STAT_ZH: Record<string, string> = { hp: "HP", atk: "攻擊", def: "防禦", spa: "特攻", spd: "特防", spe: "速度" };
/** 遊戲裡一件最多幾個主題 / 幾項能力值 / 幾個詞條 */
export const GEAR_MAX = { tags: 3, stats: 3, skills: 3 } as const;

export const GEAR_ON_ZH: Record<GearSkill["on"], string> = { move: "招式", sync: "拍組招式", guard: "減傷" };
export const GEAR_COND_ZH: Record<GearCond, string> = {
  all: "無條件",
  category: "物理 / 特殊",
  type: "屬性",
  crit: "要害",
  status: "對手狀態",
  weather: "天氣",
  terrain: "場地",
  zone: "領域",
  field: "場地變化",
  self: "自己的狀態",
};

/** 這一件生不生效: on = 主題有一個跟這一對相符 / off = 都不相符 (或舊的「主題不符」) / unset = 沒設主題 (當作相符) */
export function pieceActive(piece: SkillPiece | undefined, pairThemes: readonly number[]): "on" | "off" | "unset" {
  const tags = piece?.tags ?? [];
  if (tags.length) return tags.some((t) => pairThemes.includes(t)) ? "on" : "off";
  return piece?.match === false ? "off" : "unset";
}
