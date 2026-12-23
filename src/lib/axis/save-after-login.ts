// 訪客按「存到我的軸」→ 登入 → 回來接著存, 不用再按一次 (12/23 W32)
//   記在 sessionStorage (同一個分頁, 用一次就丟, 15 分鐘內) —— ⚠ 不要改成網址參數: 那樣別人貼一條連結就能在你帳號裡建軸
const KEY = "pm-gym:axis-save-after-login";
const TTL = 15 * 60_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const session = (): Store | null => (typeof window === "undefined" ? null : window.sessionStorage);

export function askSaveAfterLogin(id: string, now: number, store: Store | null = session()) {
  try {
    store?.setItem(KEY, JSON.stringify({ id, at: now }));
  } catch {}
}
/** 剛剛是不是要存這一份 (問一次就清掉) */
export function takeSaveAfterLogin(id: string, now: number, store: Store | null = session()): boolean {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return false;
    store!.removeItem(KEY);
    const v = JSON.parse(raw) as { id?: string; at?: number };
    return v.id === id && now - (v.at ?? 0) < TTL;
  } catch {
    return false;
  }
}
