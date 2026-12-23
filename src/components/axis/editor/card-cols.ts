// 圖卡的出招要不要分兩欄 (純函式, 測試要 import)
//   寬圖縮到手機寬只剩 64% 的字 —— 只有一欄排下來長到不能看 (高 > 寬的 2 倍) 才換, 平常的軸 (我方 28 招以內) 一定是一欄 (12/23 W44)
export const ONE_COL_MOVES = 28;
export const twoMoveCols = (moves: number, h: number, w: number) => moves > ONE_COL_MOVES && h > 2 * w;
