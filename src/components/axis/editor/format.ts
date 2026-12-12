// 排軸頁的數字與顏色 (純函式; 不可以標 "use client" 也沒差, 這裡沒有 React)

/** 傷害: 一萬以上寫「萬」(使用者講的是「大約 X 萬」) */
export function wan(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (Math.abs(n) < 1e4) return String(Math.round(n));
  const w = n / 1e4;
  return `${w >= 100 ? Math.round(w).toLocaleString("en-US") : w.toFixed(1)}萬`;
}

/** 傷害一律寫區間「低–高」(2026-12-12 使用者:「我說傷害要是區間 區間 怎麼又不見了呢」) —— 單位只寫一次 (「577–640萬」);
 *  兩頭寫出來一樣 (沒有亂數) 才寫單值。比例細條 / HP 條照中間值畫, 數字一律走這支 */
export function wanRange(lo: number | null | undefined, hi: number | null | undefined): string {
  if (lo == null || !Number.isFinite(lo)) return wan(hi);
  if (hi == null || !Number.isFinite(hi)) return wan(lo);
  if (hi < lo) [lo, hi] = [hi, lo];
  const a = wan(lo), b = wan(hi);
  if (a === b) return a;
  if (a.endsWith("萬") && b.endsWith("萬")) return `${a.slice(0, -1)}–${b}`;
  return `${a}–${b}`;
}
/** 一招的傷害區間 (引擎沒給 lo / hi 的 = 沒有亂數, 兩頭都是 dmg) */
export function rowRange(r: { dmg: number; lo: number | null; hi: number | null }): [number, number] {
  return [r.lo ?? r.dmg, r.hi ?? r.dmg];
}
/** 好幾招加起來的區間 (總分 / 每一對打了多少) */
export function sumRange(rows: readonly { dmg: number; lo: number | null; hi: number | null }[]): [number, number] {
  let lo = 0, hi = 0;
  for (const r of rows) {
    const [a, b] = rowRange(r);
    lo += a;
    hi += b;
  }
  return [lo, hi];
}

/** 一個總數 (總分 / 某一對打了多少) 的區間: 照那幾招的「低 / 高 ÷ 中間」等比例放 —— 總數裡可能還有不在 rows 裡的 (被動的追加傷害),
 *  用比例的話那一份也跟著帶區間, 而且中間值 = 引擎的總數本身 */
export function scaleRange(total: number, rows: readonly { dmg: number; lo: number | null; hi: number | null }[]): [number, number] {
  let mid = 0;
  for (const r of rows) mid += r.dmg;
  if (!(mid > 0)) return [total, total];
  const [lo, hi] = sumRange(rows);
  return [total * (lo / mid), total * (hi / mid)];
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
/** 影片軸: 引擎的時鐘跟影片差超過幾秒就標出來 (sim 12/12: 引擎比影片慢時, 最後幾招會靜靜變成「時間到」, 使用者看不出為什麼) */
export const VIDEO_GAP_S = 2;
/** 這一招的時間跟影片對不上: 差超過 VIDEO_GAP_S, 或引擎裡這一招根本沒出手 (時間到 / 沒算到) —— rowMs = Row.t (毫秒), vt = 影片上的秒數 */
export const videoOff = (vt: number, rowMs: number | null | undefined) => rowMs == null || Math.abs(rowMs / 1000 - vt) > VIDEO_GAP_S;
/** 戰鬥開始後第幾秒 */
export const sec = (ms: number | null | undefined) => (ms == null ? "—" : `${(ms / 1000).toFixed(1)} 秒`);
