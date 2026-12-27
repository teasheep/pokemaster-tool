// 清單一列的字分三層: 小字 (哪一場第幾關) / 主標 (VS 誰, 使用者自己取的名字優先) / 誰的・日期 (2026-12-27 使用者:「還是層級有點問題」)
//   ⚠ 這個檔不可以標 "use client" (測試與 server 都 import)
import type { AxisCardData } from "./card-data";
import { versionTime } from "./filter";
import { defaultTitle, stageHead } from "./stage-text";

/** 影片軸的標題 = 頻道 + 影片日期 (rows.ts 的 videoTitle); 存到我的軸沒改名的也是 */
const AUTO_VIDEO = /\d{4}\/\d{1,2}\/\d{1,2}(（第.+場）)?$/;

export type RowHead = { over: string; main: string; round: string | null; by: string | null; fromVideo: boolean };
export function rowHead(card: Pick<AxisCardData, "kind" | "label" | "title" | "fromVideo" | "date" | "author">, dated = false): RowHead {
  const h = stageHead(card.label), t = card.title.trim(), fromVideo = card.fromVideo != null;
  const auto = !t || t === defaultTitle(card.label), byVideo = card.kind === "video" || AUTO_VIDEO.test(t);
  const time = versionTime(card);
  const by = [byVideo ? t : fromVideo ? card.fromVideo || "來自影片" : null, card.kind === "mine" && (dated || !(byVideo || fromVideo)) ? time : null].filter(Boolean).join(" · ") || null;
  // 自己取的名字當主標, 關卡整句寫在小字
  if (!auto && !byVideo) return { over: [h.over, h.main, h.round].filter(Boolean).join(" · "), main: t, round: null, by, fromVideo };
  return { ...h, by, fromVideo };
}
