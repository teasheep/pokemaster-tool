import { NextResponse } from "next/server";

import { exportData } from "@/lib/gym/export-data";
import { keyOwner, readKeys, serviceDb } from "@/lib/export-key";

export const dynamic = "force-dynamic";

/**
 * 個人資料匯出 (唯讀) — 給外部 AI 算排刀與資源分配。
 *
 *   GET /api/export        Authorization: Bearer <個人金鑰>   ← 建議
 *   GET /api/export?key=<個人金鑰>                            ← 相容, 不會拔掉
 *
 * 範圍 = 這把金鑰的主人看得到的東西: 他加入的每一個道館 (成員或顧問都算) 的
 * 成員練度/糖果/剩餘券/道館拍組/隊伍/進行中賽事, 加上他自己的收藏。
 * 不含 email、auth uid、邀請碼。
 */

// 金鑰的讀法 (標頭 / ?key=) 與查是誰: lib/export-key.ts (/api/mcp 共用同一把)

export async function GET(req: Request) {
  const keys = readKeys(req);
  if (keys.length === 0) {
    return NextResponse.json(
      { error: "缺少金鑰：請以標頭 Authorization: Bearer <金鑰>, 或網址 ?key=<金鑰>" },
      { status: 400 }
    );
  }

  const db = serviceDb();
  if (!db) {
    return NextResponse.json({ error: "伺服器未設定" }, { status: 500 });
  }
  const owner = await keyOwner(db, keys);
  if (!owner) return NextResponse.json({ error: "金鑰無效" }, { status: 403 });

  return NextResponse.json(await exportData(db, owner), { headers: { "cache-control": "no-store" } });
}
