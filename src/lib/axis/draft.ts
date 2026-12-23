// 還沒存完就離開的那一份 (2026-12-23): 改完 0.7 秒才存檔, 重新整理 / 關分頁時送出的請求會被瀏覽器中斷,
//   就算送得到, 重新整理的那一頁也可能比存檔先讀到舊的 → 離開的當下同步留一份在這台瀏覽器, 下次打開補存。
//   只收「離開之後資料庫沒有再存過」的 (at > updated_at): 之後在別台裝置改過的話, 以資料庫為準
import { normalizeDoc, type AxisDoc } from "./doc";
import type { AxisShare, AxisVisibility } from "./rows";

export type DraftMeta = { title: string; visibility: AxisVisibility; shares: AxisShare[]; note: string; videoUrl: string | null };
/** doc = null: 只改了名稱 / 分享, 出招沒動 */
export type AxisDraft = { at: number; doc: AxisDoc | null; meta: DraftMeta };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyOf = (id: string) => `pm-gym:axis-draft:v1:${id}`;
const local = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function writeDraft(id: string, d: AxisDraft, store: Store | null = local()) {
  try {
    store?.setItem(keyOf(id), JSON.stringify(d));
  } catch {
    // 容量滿了 / 隱私模式: 留不了就算了, 存檔請求照樣有送
  }
}

export function clearDraft(id: string, store: Store | null = local()) {
  try {
    store?.removeItem(keyOf(id));
  } catch {}
}

/** 讀一次就拿掉; 比資料庫舊的 / 讀不懂的 = null */
export function takeDraft(id: string, updatedAt: string, store: Store | null = local()): AxisDraft | null {
  try {
    const raw = store?.getItem(keyOf(id));
    if (!raw) return null;
    clearDraft(id, store);
    const d = JSON.parse(raw) as AxisDraft;
    if (!d.meta || !(d.at > Date.parse(updatedAt))) return null;
    return { ...d, doc: d.doc ? normalizeDoc(d.doc) : null };
  } catch {
    return null;
  }
}
