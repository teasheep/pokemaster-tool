// 排軸頁的數字與顏色 (純函式; 不可以標 "use client" 也沒差, 這裡沒有 React)

/** 傷害: 一萬以上寫「萬」(使用者講的是「大約 X 萬」) */
export function wan(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (Math.abs(n) < 1e4) return String(Math.round(n));
  const w = n / 1e4;
  return `${w >= 100 ? Math.round(w).toLocaleString("en-US") : w.toFixed(1)}萬`;
}

/** 遊戲畫面上的倒數 (limit − 戰鬥時間), m:ss.s */
export function clock(limitMs: number, ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  const left = Math.max(0, limitMs - ms) / 1000;
  const m = Math.floor(left / 60);
  const s = left - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`;
}
/** 戰鬥開始後第幾秒 */
export const sec = (ms: number | null | undefined) => (ms == null ? "—" : `${(ms / 1000).toFixed(1)} 秒`);

/** 三對的顏色 (出招列的左邊條 / 出招鍵) —— 照編制順序 */
export const ACTOR_BAR = ["bg-sky-500", "bg-amber-500", "bg-emerald-500"] as const;
export const ACTOR_SOFT = [
  "bg-sky-500/10 border-sky-500/40 hover:bg-sky-500/20",
  "bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/20",
  "bg-emerald-500/10 border-emerald-500/40 hover:bg-emerald-500/20",
] as const;

/** 效果欄的顏色 (lane = 場地類 / 鬥陣 / 我方 / 對手) */
export const LANE_FILL: Record<string, string> = {
  field: "bg-amber-400",
  circle: "bg-violet-500",
  ally: "bg-sky-400",
  foe: "bg-rose-500",
  other: "bg-slate-400",
};
