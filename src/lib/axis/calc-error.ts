// 排軸算不出分數時畫面上那一句 (12/23 文字總表 37 / 38): 技術細節只留在 console, 不上畫面
//   不可以標 "use client" (server 的 page.tsx 也用)
export const CALC_FAIL = "計算暫時無法使用，請稍後再試。";
export const DOC_UNREADABLE = "無法讀取此排軸。";

/** /api/axis/run 沒成功: 400 = 送過去的那一份軸讀不懂, 其他 = 計算那邊的問題 */
export function calcErrorText(status: number, detail?: string): string {
  if (status === 401) return "請先登入";
  console.error("[排軸計算]", status, detail ?? "");
  return status === 400 ? DOC_UNREADABLE : CALC_FAIL;
}
