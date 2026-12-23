// 畫面上的 HP % —— 照遊戲血條旁的數字: 無條件進位的整數 (engine 2026-12-24 從影片確認: 89.39 / 79.39 / 80.39 → 90 / 80 / 81)。
//   沒滿就最多 99%, 真的滿血才寫 100 (engine 2026-12-24 影片 p770uqRyR6g: 掉 0.25% 就寫 99; 剩 99.85% 也寫 99)。
//   剩一點點 = 1%, 0 = 倒下。只管顯示, 存的值 (carry.hpPct) 與送引擎的都不動。⚠ 新的地方要寫 HP % 一律走這裡, 不要自己 Math.round。
//   (server 端也 import, 不可以標 use client)

/** 小數誤差 (0.07 * 100 = 7.000000000000001 不可以變成 8) */
const EPS = 1e-6;

/** 沒滿的: 進位, 1–99 */
const up = (pct: number) => Math.min(99, Math.max(1, Math.ceil(pct - EPS)));

/** 已經是 % 的 (0–100) → 要寫的整數 */
export function hpPctShown(pct: number): number {
  if (pct >= 100 - EPS) return 100;
  return pct > 0 ? up(pct) : 0;
}

/** 剩的血 / 滿血 → 要寫的整數。引擎把「滿血 × 開場 %」四捨五入成整數血量, 會多出最多半點 —— 先扣掉, 不然設定 89% 會寫成 90% */
export function hpLeftShown(left: number, full: number): number {
  // 血量是整數, 少 1 就是沒滿; 滿血本身帶小數時, 四捨五入差的那不到半點還是滿血
  if (full > 0 && left >= full - 0.5) return 100;
  return left > 0 && full > 0 ? up(((left - 0.5) / full) * 100) : 0;
}
