// 排軸頁還沒按儲存的那一份, 留在這台瀏覽器 (2026-12-23 內容不再自己存之後的保險: 手機會不經提示就把分頁收掉、電腦突然關機) ——
//   一份軸一格; 再打開 = 還在畫面上、照樣標「未儲存」(不跳「要不要恢復」), 儲存 / 還原 / 選了不儲存就清掉
//   不看資料庫是不是比較新: 別台裝置存過的那一版本來就還在 (還原 ↺ 看得到, 蓋掉之前也會進歷史)
import { normalizeDoc, type AxisDoc } from "./doc";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyOf = (id: string) => `pm-gym:axis-unsaved:v2:${id}`;
const local = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function writeDraft(id: string, doc: AxisDoc, store: Store | null = local()) {
  try {
    store?.setItem(keyOf(id), JSON.stringify(doc));
  } catch {
    // 容量滿了 / 隱私模式: 留不了就算了, 離開前照樣會提示
  }
}

export function clearDraft(id: string, store: Store | null = local()) {
  try {
    store?.removeItem(keyOf(id));
  } catch {}
}

/** 讀不懂的 = null */
export function readDraft(id: string, store: Store | null = local()): AxisDoc | null {
  try {
    const raw = store?.getItem(keyOf(id));
    return raw ? normalizeDoc(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
