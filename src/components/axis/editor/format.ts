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
/** 同上, 但只到秒 (m:ss) —— 出招列表的時間欄: 只拿來看順序, 不用看到小數 (2026-12-11 使用者:「不用讓使用者知道幾秒」) */
export function clockS(limitMs: number, ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  const left = Math.floor(Math.max(0, limitMs - ms) / 1000);
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}
/** 戰鬥開始後第幾秒 */
export const sec = (ms: number | null | undefined) => (ms == null ? "—" : `${(ms / 1000).toFixed(1)} 秒`);
