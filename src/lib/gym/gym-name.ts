// 道館名稱的規則 —— 跟資料庫的 check 是同一條 (0005: char_length(trim(name)) between 1 and 50)。
// 建館 (gyms-client 的輸入框) 與改名 (gym-switcher 的鉛筆) 都照這一份; tests/gym-rename.test.ts 釘住三邊一致。
// 這個檔不可以標 "use client" (測試與 server 端也會 import)。

export const GYM_NAME_MAX = 50;

/** 去頭尾空白; 空的或超過上限回 null (= 不送出) */
export function cleanGymName(raw: string): string | null {
  const v = raw.trim();
  if (v.length < 1 || v.length > GYM_NAME_MAX) return null;
  return v;
}
