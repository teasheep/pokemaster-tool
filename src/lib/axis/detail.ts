// 清單展開那一塊的「裝備」與「開場」(2026-12-27 使用者:「標籤也做清楚一點 然後加上可以點擊查看細節」: 指定裝備 / 接力 點開看得到是什麼)
//   server 端算好只送這幾行字, 不把整份 doc 送進清單; 裝備的名稱 / 備註跟資訊視窗同一套 (gear-set.ts)
import { cleanFoeCarry } from "./carry";
import type { AxisDoc } from "./doc";
import type { GymCarry } from "./engine-types";
import { effectiveGearSet, flatNotes, GEAR_VALUE_KEYS, GEAR_VALUES, gearTotals, type FlatNote } from "./gear-set";

/** 道館對戰這一輪的被動 (lib/game/stages.ts 的 gymPassives): tag = 清單上那一顆標籤 / 限制 / 館主身上的 */
export type GymPassives = { tag: string | null; limit: string[]; leader: string[] };

export type AxisDetail = {
  /** 道館對戰才有 */
  passives?: GymPassives | null;
  /** 整隊裝備的合計 (0 的不列) + 哪些有條件; null = 沒穿 */
  gear: { values: { name: string; icon: string; value: string }[]; notes: FlatNote[] } | null;
  /** 道館對戰接手時的開場: 每一隻 (左 中 右) 有設定的 + 聲援 */
  opening: { foe: string; carry: GymCarry }[];
  cheer: boolean;
  /** 我方每一招: 第幾對 + 招式名 (null = 拍招) */
  moves: [number, string | null][];
};
/** 對手照畫面 左 中 右 (引擎的第幾隻: 0 = 中, 1 = 右, 2 = 左) */
const SCREEN = [[2, "左"], [0, "中"], [1, "右"]] as const;

export function axisDetail(doc: Pick<AxisDoc, "gearSet" | "carry" | "cheer" | "team" | "script">, nameOf: (id: string) => string | undefined, skills?: Parameters<typeof gearTotals>[1], moveName: (id: number) => string | undefined = () => undefined): AxisDetail {
  // 沒改過 = 弱點屬性三件; 合計跟是哪個屬性無關
  const set = effectiveGearSet(doc.gearSet, 1), t = gearTotals(set, skills, doc.team.map((p) => p.id));
  const n = { atk: t.stats.atk ?? 0, spa: t.stats.spa ?? 0, move: t.move, sync: t.sync };
  const values = GEAR_VALUE_KEYS.filter((k) => n[k] > 0).map((k) => ({ name: GEAR_VALUES[k].name, icon: GEAR_VALUES[k].icon, value: `${n[k]}${GEAR_VALUES[k].unit}` }));
  return {
    gear: values.length ? { values, notes: set?.flat ? flatNotes(set.flat, nameOf) : [] } : null,
    opening: SCREEN.flatMap(([i, foe]) => {
      const carry = cleanFoeCarry(doc.carry?.[i]);
      return Object.keys(carry).length ? [{ foe, carry }] : [];
    }),
    cheer: !!doc.cheer,
    moves: doc.script.map((c) => [c.actor, c.sync ? null : (c.moveId != null && moveName(c.moveId)) || ""]),
  };
}
/** 讀回來的不保證形狀 */
export function readDetail(x: unknown): AxisDetail | null {
  const d = x as Partial<AxisDetail> | null;
  return d && typeof d === "object" && Array.isArray(d.opening) ? { gear: d.gear?.values && d.gear.notes ? d.gear : null, opening: d.opening, cheer: !!d.cheer, moves: Array.isArray(d.moves) ? d.moves : [], passives: Array.isArray(d.passives?.limit) && Array.isArray(d.passives.leader) ? d.passives : null } : null;
}
