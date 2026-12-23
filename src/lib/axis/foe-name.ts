/** 對手的名字: 「訓練家 & 寶可夢」, 查不到訓練家 (或兩個一樣) 就只寫一個; 都沒有 = 空字串 —— 排軸頁 / 開場 / 圖卡同一條 (12/14 使用者:「文字部分一律是拍組的完整名稱」) */
export const foeFullName = (trainer: string | null | undefined, mon: string | null | undefined): string =>
  trainer && mon && trainer !== mon ? `${trainer} & ${mon}` : mon || trainer || "";
