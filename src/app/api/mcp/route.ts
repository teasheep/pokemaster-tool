// 教練休息室的 MCP (給 AI 用; 道館資料 + 排軸): POST /api/mcp —— 工具與協定在 lib/axis/mcp.ts, 這裡只管授權、額度與 HTTP
//   接法 (「資料連線」頁有可以複製的指令):
//     Claude Code: claude mcp add --transport http pm-gym https://pokemaster-tool.com/api/mcp --header "Authorization: Bearer <金鑰>"
//     claude.ai / Claude Desktop 自訂連接器: https://pokemaster-tool.com/api/mcp?key=<金鑰> (只填得了網址)
//   授權: 「資料連線」的個人金鑰 (lib/export-key.ts, 跟 /api/export 同一把) —— 這支在 middleware 的 PUBLIC_ROUTES, 自己擋
//   ⚠ 金鑰只用來認人 + 算額度; 工具全部唯讀。道館 / 個人資料只有 get_gym、get_owned_pairs 兩支讀, 範圍 = /api/export 那一份 (lib/gym/export-data.ts, 自己濾待核准的人)
import { NextResponse } from "next/server";

import { engine, runDoc } from "@/lib/axis/engine";
import { handleRpc, type McpDeps } from "@/lib/axis/mcp";
import { keyOwner, readKeys, serviceDb } from "@/lib/export-key";
import { exportData } from "@/lib/gym/export-data";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { taipeiToday } from "@/components/axis/home/stage-text";

export const dynamic = "force-dynamic";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
};
const reply = (body: unknown, status = 200) =>
  new NextResponse(body == null ? null : JSON.stringify(body), {
    status,
    headers: { ...(body == null ? {} : { "content-type": "application/json; charset=utf-8" }), "cache-control": "no-store", "x-content-type-options": "nosniff", ...CORS },
  });
const rpcError = (code: number, message: string) => ({ jsonrpc: "2.0", id: null, error: { code, message } });

/** 每把金鑰一分鐘的次數 (同一個 isolate 裡算; 引擎跑一份軸幾十到幾百毫秒, 這是擋迴圈狂打, 不是精準計費) */
const MCP_LIMITS = { call: 120, run: 40 } as const;
const buckets = new Map<string, { reset: number; call: number; run: number }>();
function limiter(owner: string) {
  return (kind: "call" | "run") => {
    const now = Date.now();
    let b = buckets.get(owner);
    if (!b || b.reset <= now) {
      if (buckets.size > 2000) buckets.clear();
      b = { reset: now + 60_000, call: 0, run: 0 };
      buckets.set(owner, b);
    }
    if (++b[kind] > MCP_LIMITS[kind]) throw new Error(kind === "run" ? "計算次數已達上限，請於一分鐘後再試" : "請求過於頻繁，請稍後再試");
  };
}

export async function OPTIONS() {
  return reply(null, 204);
}

/** 瀏覽器打開 = 去「資料連線」頁 (接法在那裡); MCP 客戶端的 GET (要 SSE) 照規格回 405 */
export async function GET(req: Request) {
  if ((req.headers.get("accept") ?? "").includes("text/html")) return NextResponse.redirect(new URL("/connect", req.url), 302);
  return new NextResponse(JSON.stringify({ error: "MCP endpoint: POST JSON-RPC here (Streamable HTTP, no SSE)" }), {
    status: 405, headers: { allow: "POST, OPTIONS", "content-type": "application/json", ...CORS },
  });
}

export async function POST(req: Request) {
  if (+(req.headers.get("content-length") ?? 0) > 200_000) return reply(rpcError(-32600, "Request too large"), 413);
  const keys = readKeys(req);
  if (!keys.length) return reply(rpcError(-32001, "缺少金鑰：請以標頭 Authorization: Bearer <金鑰>, 或網址 ?key=<金鑰> (網站「資料連線」頁)"), 401);
  const db = serviceDb();
  if (!db) return reply(rpcError(-32603, "伺服器未設定"), 500);
  const owner = await keyOwner(db, keys);
  if (!owner) return reply(rpcError(-32001, "金鑰無效 (網站「資料連線」頁可以重設)"), 403);

  let msg: unknown;
  try {
    msg = await req.json();
  } catch {
    return reply(rpcError(-32700, "Parse error"), 400);
  }
  const deps: McpDeps = {
    engine,
    runDoc: (doc) => runDoc(doc),
    pairs: loadPairsForClient,
    data: (withGyms) => exportData(db, owner, withGyms),
    origin: new URL(req.url).origin,
    today: taipeiToday,
    limit: limiter(owner.id),
  };
  if (Array.isArray(msg)) {
    if (!msg.length || msg.length > 20) return reply(rpcError(-32600, "Invalid Request"), 400);
    const out = (await Promise.all(msg.map((m) => handleRpc(m, deps)))).filter(Boolean);
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await handleRpc(msg as Parameters<typeof handleRpc>[0], deps);
  return out ? reply(out) : reply(null, 202);
}
