// 清單一列的字分三層: 小字 (哪一場第幾關 誰) / 主標 (打的是什麼屬性的物理 / 特殊, 使用者自己取的名字優先) / 誰的・日期
//   2026-12-27 使用者:「我不需要知道他打的是哪一關 主要還是看他打的是什麼屬性傷害才對」—— 第一版的主標是「VS 夏伯」
//   ⚠ 這個檔不可以標 "use client" (測試與 server 都 import)
import { TYPE_LABELS } from "@/data/sync-pairs";
import { DAMAGE_CLASS_LABELS, damageClass, type DamageClass } from "@/lib/axis/damage-split";
import type { SyncPairType } from "@/lib/supabase/types";

import type { AxisCardData } from "./card-data";
import { axisTypes, versionTime } from "./filter";
import { defaultTitle, stageHead } from "./stage-text";

/** 影片軸的標題 = 頻道 + 影片日期 (rows.ts 的 videoTitle); 存到我的軸沒改名的也是 */
const AUTO_VIDEO = /\d{4}\/\d{1,2}\/\d{1,2}(（第.+場）)?$/;

export type RowHead = {
  /** 哪一場第幾關 誰 */
  over: string;
  main: string;
  /** 道館的輪與張數 */
  round: string | null;
  by: string | null;
  fromVideo: boolean;
  /** 打的屬性 (還沒算過 = 關卡弱點) / 物理・特殊・混合 (還沒算過 = null) */
  types: SyncPairType[];
  cls: DamageClass | null;
  /** 主標是自己取的名字 (屬性只剩圖) */
  named: boolean;
};
export function rowHead(card: Pick<AxisCardData, "kind" | "label" | "title" | "fromVideo" | "date" | "author" | "stats">, dated = false): RowHead {
  const h = stageHead(card.label), t = card.title.trim(), fromVideo = card.fromVideo != null;
  const named = !!t && t !== defaultTitle(card.label) && card.kind !== "video" && !AUTO_VIDEO.test(t);
  const byVideo = card.kind === "video" || AUTO_VIDEO.test(t), time = versionTime(card);
  const by = [byVideo ? t : fromVideo ? card.fromVideo || "來自影片" : null, card.kind === "mine" && (dated || !(byVideo || fromVideo)) ? time : null].filter(Boolean).join(" · ") || null;
  const types = axisTypes(card), cls = damageClass(card.stats);
  const dmg = [types.map((x) => TYPE_LABELS[x]).join("・"), cls && DAMAGE_CLASS_LABELS[cls]].filter(Boolean).join(" ");
  const stage = [h.over, h.main].filter(Boolean).join(h.over && card.label.mode === "gvg" ? " " : " · ");
  return { over: named || dmg ? stage : h.over, main: named ? t : dmg || h.main, round: h.round, by, fromVideo, types, cls, named };
}
