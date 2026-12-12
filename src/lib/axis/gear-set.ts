// 排軸工具 · 裝備 = 整隊一套三件 (遊戲規則: 一隊共用 手繩 / 領巾 / 胸針, 三對穿同一套;
//   poma-sim research/gear.md「装備編成」; 2026-12-12 使用者:「裝備一隊只能裝一組 這種最基本的遊戲規則」)
//   每一件各自是: 一般裝備 (一個屬性, ★3 Lv15) / 技能裝備 (主題 1-3 個 + 白值 + 詞條) / 沒穿
//   逐對判斷 (引擎 gear.js resolveGear 做, 這裡只為了畫面標得出來): 一般裝備屬性跟這一對不同 = 白值 ×50% (捨去);
//   技能裝備的主題沒有一個跟這一對相符 = 整件不生效
//   這個檔不可以標 "use client" (doc.ts / engine.ts 在 server 端也 import)
import type { GearPiece, GearSet, GearSlot, PairGear, SkillPiece, TeamGear } from "./engine-types";

export const SET_SLOTS: GearSlot[] = ["Bracelet", "Bandana", "Pin"];

/** 一般裝備 ★3 Lv15 的白值 (引擎 DeckItemParam; 屬性不同 ×50% 捨去) */
export const TYPE_GEAR_STATS: Record<GearSlot, [string, number][]> = {
  Bracelet: [["atk", 60], ["def", 20]],
  Bandana: [["spa", 60], ["spd", 20]],
  Pin: [["hp", 70], ["spe", 20]],
};

/** 預設 = 三件都是這一關弱點屬性的一般裝備 ★3 (遊戲裡大部分人會穿的; sim 12/12 建議); 不知道弱點 = null (交給引擎的舊預設) */
export function defaultGearSet(weak: number | null | undefined): GearSet | null {
  if (!weak || weak < 1 || weak > 18) return null;
  return Object.fromEntries(SET_SLOTS.map((s) => [s, { kind: "type", type: weak }])) as GearSet;
}

/** 這一份軸實際穿的那一套 (沒改過 = 預設) */
export function effectiveGearSet(set: GearSet | undefined, weak: number | null | undefined): GearSet | null {
  return set ?? defaultGearSet(weak);
}

const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : null;
};

function cleanSkill(x: SkillPiece): Extract<GearPiece, { kind: "skill" }> {
  const stats = Object.fromEntries(Object.entries(x.stats ?? {}).flatMap(([k, v]) => (Number(v) > 0 ? [[k, Math.round(Number(v))]] : [])));
  const tags = Array.isArray(x.tags) ? x.tags.map(Number).filter(Number.isInteger).slice(0, 5) : [];
  const skills = Array.isArray(x.skills) ? x.skills.map(Number).filter(Number.isInteger).slice(0, 3) : [];
  return { kind: "skill", stats, tags, skills, ...(x.match === false && !tags.length ? { match: false } : {}) };
}

function cleanPiece(x: unknown): GearPiece | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Partial<GearPiece> & SkillPiece;
  if (p.kind === "type") {
    const type = int(p.type, 1, 18);
    return type == null ? null : { kind: "type", type, ...(p.rarity != null && p.rarity !== 3 ? { rarity: int(p.rarity, 1, 3)! } : {}) };
  }
  if (p.kind === "skill") return cleanSkill(p);
  return null;
}

/** 讀回來的形狀不保證: 三件各自清一次; 不是物件 = undefined (照預設) */
export function normalizeGearSet(x: unknown): GearSet | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  return Object.fromEntries(SET_SLOTS.map((s) => [s, cleanPiece(o[s])])) as GearSet;
}

/** 舊的軸 (12/12 以前): 每一對各自一套 (team[k].gear) / 整隊的 teamGear 字串 → 一套
 *  - 有一對設了裝備 → 拿第一個設了的那一對 (影片軸三對本來就是同一套 —— sim 12/12 比過)
 *  - 「自己屬性」(type: "own") 沒辦法變成一套 (一件只有一個屬性) → 預設
 *  - 整隊 none = 都沒穿; type:<n> = 三件都是那個屬性; type = 預設 */
export function legacyGearSet(pairGears: (PairGear | null | undefined)[], teamGear: TeamGear | undefined): GearSet | undefined {
  const g = pairGears.find((x) => x != null);
  if (g) {
    if (g.kind === "none") return { Bracelet: null, Bandana: null, Pin: null };
    if (g.kind === "skill") return Object.fromEntries(SET_SLOTS.map((s) => [s, g.slots[s] ? cleanSkill(g.slots[s]!) : null])) as GearSet;
    if (g.kind === "type" && typeof g.type === "number") return Object.fromEntries(SET_SLOTS.map((s) => [s, { kind: "type", type: g.type }])) as GearSet;
    return undefined;
  }
  if (teamGear === "none") return { Bracelet: null, Bandana: null, Pin: null };
  if (teamGear?.startsWith("type:")) {
    const t = Number(teamGear.slice(5));
    return Object.fromEntries(SET_SLOTS.map((s) => [s, { kind: "type", type: t }])) as GearSet;
  }
  return undefined;
}

/** 一件對一對的效果: full = 全吃 / half = 一般裝備屬性不同 (白值一半) / off = 技能裝備主題不符 (不生效) / none = 沒穿 */
export type PieceEffect = "full" | "half" | "off" | "none";
export function pieceEffect(p: GearPiece | null, pair: { type: number | null; themes: readonly number[] }): PieceEffect {
  if (!p) return "none";
  if (p.kind === "type") return pair.type == null || p.type === pair.type ? "full" : "half";
  const tags = p.tags ?? [];
  if (tags.length) return tags.some((t) => pair.themes.includes(t)) ? "full" : "off";
  return p.match === false ? "off" : "full";
}

/** 一般裝備一件給這一對的白值 */
export function typePieceStats(slot: GearSlot, p: Extract<GearPiece, { kind: "type" }>, pairType: number | null): [string, number][] {
  const half = pairType != null && p.type !== pairType;
  return TYPE_GEAR_STATS[slot].map(([k, v]) => [k, half ? Math.floor(v / 2) : v]);
}

/** 兩套一不一樣 (選回預設 = 存 undefined, 不算改過) */
export function sameGearSet(a: GearSet | null | undefined, b: GearSet | null | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** 送給引擎 (poma-sim lab/run.mjs checkTeamGear): { Bracelet, Bandana, Pin }, 一件 null = 沒穿 */
export function gearSetBody(set: GearSet): Record<GearSlot, unknown> {
  return Object.fromEntries(
    SET_SLOTS.map((s) => {
      const p = set[s];
      if (!p) return [s, null];
      if (p.kind === "type") return [s, { kind: "type", type: p.type, rarity: p.rarity ?? 3, level: 15 }];
      // 主題: 有設 = 逐對判斷; 沒設而且是舊的「主題不符」= match: false (引擎當成整件不生效); 都沒有 = 當作相符
      return [s, { kind: "skill", stats: p.stats ?? {}, skills: p.skills ?? [], ...(p.tags?.length ? { tags: p.tags } : p.match === false ? { match: false } : { tags: [] }) }];
    }),
  ) as Record<GearSlot, unknown>;
}
