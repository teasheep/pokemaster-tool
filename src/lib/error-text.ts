// 錯誤 → 給使用者看的一句 (2026-12-23 L69: 斷線時跳「TypeError: Failed to fetch」)。
// 我們自己丟的訊息是繁中, 原樣顯示; 瀏覽器 / 資料庫的英文一律不上畫面 (原文留在 console 查問題用)。

const NETWORK = /failed to fetch|networkerror|load failed|network request failed|fetch failed/i;

export function errText(e: unknown): string | undefined {
  const msg = typeof e === "string" ? e : ((e as { message?: string } | null | undefined)?.message ?? "");
  if (!msg) return undefined;
  if (/[\u4e00-\u9fff]/.test(msg)) return msg;
  console.warn("[error]", msg);
  return NETWORK.test(msg) || (typeof navigator !== "undefined" && navigator.onLine === false) ? "網路連線中斷" : undefined;
}
