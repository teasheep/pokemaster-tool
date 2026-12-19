// 排軸工具: 前端拿引擎資料的唯一入口 (/api/axis/<op>) —— 引擎本身在 sim 那邊 (lib/axis/engine.ts)
//   GET  stages / index / videos / potentials / stage?dc=&s= / grid?id=&b=&s= (一對的整張石盤, s = 石盤段數 0..5 可省)
//        stats?id=<軸> | stats?video=<影片軸> → { stats, score, engine } (排軸清單展開那一列的傷害明細; 還沒存過明細的才叫:
//        軸照 RLS 讀 (看得到才算), 自己的軸算完順手存回去 (saveAxisStats, 不動 updated_at))
//   POST team { dcId, stage, team: [{ id, potential?, grid? }] } → 三對的招式與預設練度
//   POST run  { doc: AxisDoc }                                    → { pairs, result } (沒改過的練度 / 潛能 / 石盤用引擎預設)
//   授權: 要登入 (不在 middleware 的 PUBLIC_ROUTES; 這裡自己再擋一次, AGENTS「middleware 樂觀放行」)
//   ⚠ 有連結就能看 (免登入) 的軸之後由 gym 另外開一條唯讀的路, 不要把這支整個放進 PUBLIC_ROUTES
import { NextResponse } from "next/server";

import { damageSplit } from "@/lib/axis/damage-split";
import { docFromVideo, normalizeDoc, withVideoTimes } from "@/lib/axis/doc";
import { engine, runDoc } from "@/lib/axis/engine";
import { getAxis, saveAxisStats } from "@/lib/axis/rows";
import { createClient, getSessionUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const ok = (data: unknown, cache = "private, no-store") => NextResponse.json(data, { headers: { "cache-control": cache } });

export async function GET(req: Request, ctx: { params: Promise<{ op: string }> }) {
  const user = await getSessionUser();
  if (!user) return bad("請先登入", 401);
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
    if (op === "stats") {
      const id = url.searchParams.get("id"), vid = url.searchParams.get("video");
      if (id) {
        const sb = await createClient();
        const row = await getAxis(sb, id, user.id);
        if (!row) return bad("找不到這份軸", 404);
        // 12/12 以前從影片軸複製的: 跟排軸頁一樣先補影片上的秒數 (敵方照順序插), 不然算出來跟打開那一頁的不一樣
        const fromVideo = row.forkedFrom?.startsWith("v:") && !row.doc.script.some((c) => c.vt != null) ? row.forkedFrom.slice(2) : null;
        const v = fromVideo ? (await e.videos().catch(() => null))?.axes.find((a) => a.id === fromVideo) : null;
        const { result } = await runDoc(v ? withVideoTimes(row.doc, v) : row.doc);
        const out = { stats: damageSplit(result, row.doc.team.length), score: result?.score ?? null, engine: result?.engine ?? null };
        if (row.mine && result) await saveAxisStats(sb, row.id, out);
        return ok(out);
      }
      if (vid && /^[\w:-]{1,80}$/.test(vid)) {
        const v = (await e.videos()).axes.find((a) => a.id === vid);
        const doc = v ? docFromVideo(v) : null;
        if (!doc) return bad("找不到這份影片軸", 404);
        const { result } = await runDoc(doc);
        return ok({ stats: damageSplit(result, doc.team.length), score: result?.score ?? null, engine: result?.engine ?? null }, "private, max-age=300");
      }
      return bad("要給 id 或 video");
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
