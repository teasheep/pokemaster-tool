// 影片軸: 引擎算的跟影片差多少 (2026-12-14 使用者:「這種跑完有落差的 要做出提示」)
//   畫面只標數字 (琥珀色 + 差幾 %), 不寫說明; 這個檔不可以標 "use client" (首頁的卡片在 server 端組)

/** 影片分數落在引擎區間外 → 差幾 (用最近的那一端算; 正 = 引擎比影片多, 負 = 少); 區間內 = null */
export function videoGap(video: number | null | undefined, lo: number | null | undefined, hi: number | null | undefined): number | null {
  if (!video || video <= 0 || lo == null || hi == null) return null;
  if (video >= Math.min(lo, hi) && video <= Math.max(lo, hi)) return null;
  const near = video < Math.min(lo, hi) ? Math.min(lo, hi) : Math.max(lo, hi);
  return (near - video) / video;
}

/** 首頁清單只有一個分數 (存檔時的引擎分數): 差超過 2% 才標 */
export const LIST_GAP = 0.02;
export function listGap(video: number | null | undefined, score: number | null | undefined): number | null {
  if (!video || video <= 0 || score == null) return null;
  const d = (score - video) / video;
  return Math.abs(d) > LIST_GAP ? d : null;
}

/** 那一招: 影片上每一隻的數字 (Cmd.vd, 畫面 左 中 右) 對引擎每一隻的區間 (perLo / perHi; 引擎的順序 0 中 / 1 右 / 2 左)
 *  回落在區間外的那幾隻 (空 = 都對得上); 引擎沒有那一隻的數字就不比 */
const FOE_OF = { L: 2, C: 0, R: 1 } as const;
export type VideoOff = { pos: "L" | "C" | "R"; video: number; lo: number; hi: number };
export function rowVideoOff(
  vd: Partial<Record<"L" | "C" | "R", number>> | undefined,
  r: { per?: number[]; perLo?: (number | null)[]; perHi?: (number | null)[] } | null | undefined,
): VideoOff[] {
  if (!vd || !r?.per) return [];
  const out: VideoOff[] = [];
  for (const pos of ["L", "C", "R"] as const) {
    const video = vd[pos];
    const f = FOE_OF[pos];
    const mid = r.per[f];
    if (video == null || mid == null) continue;
    const lo = r.perLo?.[f] ?? mid;
    const hi = r.perHi?.[f] ?? mid;
    if (videoGap(video, lo, hi) != null) out.push({ pos, video, lo, hi });
  }
  return out;
}

/** −8.3% / +2.1% */
export const gapText = (d: number): string => `${d > 0 ? "+" : "−"}${Math.abs(d * 100).toFixed(1)}%`;
