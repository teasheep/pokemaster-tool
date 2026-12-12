// 排軸工具: 前端拿引擎資料的唯一入口 (/api/axis/<op>) —— 引擎本身在 sim 那邊 (lib/axis/engine.ts)
//   GET  stages / index / videos / potentials / stage?dc=&s= / grid?id=&b=&s= (一對的整張石盤, s = 石盤段數 0..5 可省)
//   POST team { dcId, stage, team: [{ id, potential?, grid? }] } → 三對的招式與預設練度
//   POST run  { doc: AxisDoc }                                    → { pairs, result } (沒改過的練度 / 潛能 / 石盤用引擎預設)
//   授權: 要登入 (不在 middleware 的 PUBLIC_ROUTES; 這裡自己再擋一次, AGENTS「middleware 樂觀放行」)
//   ⚠ 有連結就能看 (免登入) 的軸之後由 gym 另外開一條唯讀的路, 不要把這支整個放進 PUBLIC_ROUTES
import { NextResponse } from "next/server";

import { normalizeDoc } from "@/lib/axis/doc";
import { engine, runDoc } from "@/lib/axis/engine";
import { getSessionUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const ok = (data: unknown, cache = "private, no-store") => NextResponse.json(data, { headers: { "cache-control": cache } });

export async function GET(req: Request, ctx: { params: Promise<{ op: string }> }) {
  if (!(await getSessionUser())) return bad("請先登入", 401);
  const { op } = await ctx.params;
  const url = new URL(req.url);
  try {
    const e = await engine();
    if (op === "stages") return ok(await e.stages(), "private, max-age=300");
    if (op === "index") return ok(await e.index(), "private, max-age=300");
    if (op === "videos") return ok(await e.videos(), "private, max-age=300");
    if (op === "potentials") return ok(await e.potentials(), "private, max-age=3600");
    if (op === "stage") {
      const dc = url.searchParams.get("dc"), s = Number(url.searchParams.get("s") ?? 0);
      if (!dc || !Number.isInteger(s) || s < 0 || s > 20) return bad("關卡不對");
      return ok(await e.stage(dc, s), "private, max-age=300");
    }
    if (op === "grid") {
      const id = url.searchParams.get("id") ?? "", b = Number(url.searchParams.get("b") ?? 5), s = url.searchParams.get("s");
      if (!/^\d{6,14}$/.test(id) || !Number.isInteger(b) || b < 1 || b > 10) return bad("拍組 / 寶數不對");
      if (s != null && !/^[0-5]$/.test(s)) return bad("石盤段數不對");
      return ok(await e.grid(id, b, s == null ? null : Number(s)), "private, max-age=3600");
    }
    return bad("沒有這個資料", 404);
  } catch (err) {
    return bad(String((err as Error)?.message ?? err), 502);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ op: string }> }) {
  const t0 = Date.now();
  if (!(await getSessionUser())) return bad("請先登入", 401);
  const auth = Date.now() - t0;
  const { op } = await ctx.params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("格式不對");
  try {
    const e = await engine();
    if (op === "team") {
      const team = Array.isArray(body.team) ? (body.team as { id: string; potential?: number | null; grid?: string[] }[]).slice(0, 3) : [];
      if (typeof body.dcId !== "string" || !Number.isInteger(body.stage)) return bad("關卡不對");
      return ok(team.length ? await e.team(body.dcId, body.stage as number, team) : []);
    }
    if (op === "run") {
      const doc = normalizeDoc(body.doc);
      if (!doc) return bad("軸的格式不對");
      // 每一段花多久寫在 Server-Timing (devtools 的 Network → Timing 看得到; 點一招之後卡在哪一段, 量這個)
      const timing: Record<string, number> = { auth };
      const res = ok(await runDoc(doc, timing));
      res.headers.set("server-timing", Object.entries(timing).map(([k, v]) => `${k};dur=${v}`).join(", "));
      return res;
    }
    return bad("沒有這個動作", 404);
  } catch (err) {
    return bad(String((err as Error)?.message ?? err), 502);
  }
}
