// 影片軸: 引擎算的跟影片差多少 (2026-12-14 使用者:「這種跑完有落差的 要做出提示」)
//   畫面只標數字 (琥珀色 + 差幾 %), 不寫說明; 這個檔不可以標 "use client" (首頁的卡片在 server 端組)

/** 影片分數落在引擎區間外 → 差幾 (用最近的那一端算; 正 = 引擎比影片多, 負 = 少); 區間內 = null */
export function videoGap(video: number | null | undefined, lo: number | null | undefined, hi: number | null | undefined): number | null {
  if (!video || video <= 0 || lo == null || hi == null) return null;
  if (video >= Math.min(lo, hi) && video <= Math.max(lo, hi)) return null;
  const near = video < Math.min(lo, hi) ? Math.min(lo, hi) : Math.max(lo, hi);
  return (near - video) / video;
}

/** 差不到 0.5% 不標 (跟影片一樣時原本會寫橘色的「−0.0%」) —— 總分與道館戰分數; 逐招的比對 (rowVideoOff) 照舊嚴格 */
export const HERO_GAP = 0.005;
export function heroGap(video: number | null | undefined, lo: number | null | undefined, hi: number | null | undefined): number | null {
  const d = videoGap(video, lo, hi);
  return d != null && Math.abs(d) >= HERO_GAP ? d : null;
}

/** 首頁清單只有一個分數 (存檔時的引擎分數): 差超過 2% 才標 */
export const LIST_GAP = 0.02;
export function listGap(video: number | null | undefined, score: number | null | undefined): number | null {
  if (!video || video <= 0 || score == null) return null;
  const d = (score - video) / video;
  return Math.abs(d) > LIST_GAP ? d : null;
}

/** 那一招: 影片上每一隻的數字 (Cmd.vd, 畫面 左 中 右) 對引擎每一隻的區間 (perLo / perHi; 引擎的順序 0 中 / 1 右 / 2 左)
 *  回落在區間外的那幾隻 (空 = 都對得上); 引擎沒有那一隻的數字就不比
 *  兩端各放寬 FLOAT_SLACK: 遊戲自己的浮點捨去 —— 16 支影片軸 273 下落在亂數格點上的, 208 下 = 引擎的捨去、其餘差 1–3 分
 *  (乘積在 10⁻⁷ 量級的差, 遊戲乘的順序 / 精度跟引擎不同; 2026-12-15 qHP6 #19: 精確乘積 8,493,861.58, 影片 8,493,862) —— 差 1 分不是練度不對 */
const FOE_OF = { L: 2, C: 0, R: 1 } as const;
export const floatSlack = (video: number): number => Math.max(3, video * 1e-6);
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
    const s = floatSlack(video);
    if (videoGap(video, Math.min(lo, hi) - s, Math.max(lo, hi) + s) != null) out.push({ pos, video, lo, hi });
  }
  return out;
}

/** −8.3% / +2.1%; 四捨五入會變成 0.0 的多寫一位 (+0.03%), 再小寫 <0.01% —— 分數真的不一樣, 不可以寫成 0 */
export function gapText(d: number): string {
  if (!d) return "0.0%";
  const p = Math.abs(d * 100);
  if (p < 0.005) return "<0.01%";
  const one = p.toFixed(1);
  return `${d > 0 ? "+" : "−"}${one === "0.0" ? p.toFixed(2) : one}%`;
}
