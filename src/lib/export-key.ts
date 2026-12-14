import "server-only";

// 「資料連線」的個人金鑰 (profiles.export_token, 0037): /api/export 與 /api/mcp 共用同一把、同一套讀法
//   金鑰跟著人走; 兩支都不在 middleware 的保護範圍 (PUBLIC_ROUTES), 授權就靠這裡
import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/types";

/**
 * 金鑰候選, 依偏好排序: Authorization: Bearer 先, 網址的 ?key= (或 ?token=) 次之。
 * 為什麼要有標頭這條 — 網址裡的 query 會進 Cloudflare 存取記錄、瀏覽器歷史,
 * 以及使用者把網址貼給 AI 工具的那段對話; 標頭這三個地方都不會留。
 * 為什麼 ?key= 不能拔 — 既有對外功能, 而且有的 AI 工具 (claude.ai 自訂連接器) 只填得了網址。
 * **回傳陣列而不是單一值**是刻意的: 標頭若無條件優先, 一個「本來會成功」的舊 ?key= 網址,
 * 只要客戶端自己帶了不相干的 Authorization (代理伺服器、瀏覽器擴充、公司網路都可能加) 就會從 200 變 403。
 */
export function readKeys(req: Request): string[] {
  const out: string[] = [];
  const bearer = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (bearer) out.push(bearer);
  const url = new URL(req.url);
  const fromQuery = (url.searchParams.get("key") ?? url.searchParams.get("token"))?.trim();
  if (fromQuery && fromQuery !== bearer) out.push(fromQuery);
  return out;
}

/** service role 的 client (金鑰本身就是授權憑證; 查到誰就只輸出「那個人看得到的」) —— 伺服器沒設定 = null */
export function serviceDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return null;
  return createClient<Database>(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

/** 依序試候選 (通常只有一個; 兩個都給時標頭先), 第一個查得到人的就是它 */
export async function keyOwner(
  db: NonNullable<ReturnType<typeof serviceDb>>,
  keys: string[],
): Promise<{ id: string; display_name: string | null } | null> {
  for (const candidate of keys) {
    const { data } = await db.from("profiles").select("id, display_name").eq("export_token", candidate).maybeSingle();
    if (data) return data;
  }
  return null;
}
