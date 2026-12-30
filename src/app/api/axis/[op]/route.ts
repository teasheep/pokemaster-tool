// 排軸工具: 前端拿排軸資料的唯一入口 (/api/axis/<op>) —— 遊戲資料在 lib/game, 要算的才叫計算引擎 (lib/axis/engine.ts)
//   GET  stages / videos (影片軸清單, 沒有出招) / stage?dc=&s= / grid?id=&b=&s= (一對的整張石盤, s = 石盤段數 0..5 可省)
//        stats?id=<軸> | stats?video=<影片軸> → { stats, score, engine } (排軸清單展開那一列的傷害明細; 還沒存過明細的才叫:
//        軸照 RLS 讀 (看得到才算), 自己的軸算完存回去, 引擎換版分數變了也直接換 (saveAxisStats, 不動 updated_at))
//        odds?id=<自己的軸> → { done, odds } | { wait } | { off }: 機率 / 難易度算一段存一段 (lib/axis/odds.ts), 沒 done 就再叫一次
//          一段要 2–10 秒 CPU: 只收自己的軸的 id (內容從資料庫讀, 不收傳來的整份), 同一人一次一段 + 每分鐘上限, 不進 MCP
//        detail?id= | detail?video= → { gear, opening }: 清單展開那一塊的裝備合計與開場狀態 (lib/axis/detail.ts)
//        copy?id= | copy?video=     → { id, title, doc, videoUrl }: 清單上的「存到我的軸」要的整份 (存 = 前端照 RLS 寫自己的)
//   POST team { dcId, stage, team: [{ id, potential?, grid? }] } → 三對的招式與預設練度
//   POST run  { doc: AxisDoc }                                    → { pairs, result } (沒改過的練度 / 潛能 / 石盤用引擎預設)
//   授權: 要登入 (不在 middleware 的 PUBLIC_ROUTES; 這裡自己再擋一次, AGENTS「middleware 樂觀放行」)
//   ⚠ 有連結就能看 (免登入) 的軸之後由 gym 另外開一條唯讀的路, 不要把這支整個放進 PUBLIC_ROUTES
import { gymPassives } from "@/lib/game/stages";
import { NextResponse } from "next/server";

import { damageSplit } from "@/lib/axis/damage-split";
import { docFromVideo, normalizeDoc, withVideoTimes, type AxisDoc } from "@/lib/axis/doc";
import { engine, engineDown, engineLacks, oddsDoc, runDoc, type AxisEngine } from "@/lib/axis/engine";
import { foldOdds, oddsPart, readOdds, sameDoc, samePlay, videoSeconds, type AxisOp, type StoredOdds } from "@/lib/axis/odds";
import { axisDetail } from "@/lib/axis/detail";
import { loadMoves } from "@/lib/game/data";
import { getAxis, saveAxisOdds, saveAxisStats, videoRow, type AxisRow } from "@/lib/axis/rows";
import { loadSkillGear } from "@/lib/axis/skill-gear";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { pairName } from "@/lib/pairs/name";
import videoOdds from "@/data/video-axis-odds.json";
import { createClient, getSessionUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const ok = (data: unknown, cache = "private, no-store") => NextResponse.json(data, { headers: { "cache-control": cache } });

/** 機率那一條: 同一個人一次一段、一分鐘 ODDS_PER_MIN 段 (同一個 isolate 裡算, 擋迴圈狂打) */
const ODDS_PER_MIN = 30;
const oddsUse = new Map<string, { reset: number; n: number; busy: number }>();
function oddsTurn(who: string): (() => void) | null {
  const now = Date.now();
  let u = oddsUse.get(who);
  if (!u || u.reset <= now) {
    if (oddsUse.size > 2000) oddsUse.clear();
    oddsUse.set(who, (u = { reset: now + 60_000, n: 0, busy: u?.busy ?? 0 }));
  }
  // 一段最久十幾秒; 60 秒還沒還 = 那次請求斷了, 不要一直卡著
  if (u.busy > now - 60_000 || u.n >= ODDS_PER_MIN) return null;
  u.n++;
  u.busy = now;
  const mine = now;
  return () => {
    const x = oddsUse.get(who);
    if (x?.busy === mine) x.busy = 0;
  };
}

const videoIdOf = (row: AxisRow) => (row.forkedFrom?.startsWith("v:") ? row.forkedFrom.slice(2) : null);

/** 從影片軸存下來、隊伍 / 出招 / 對手的順序都沒改過: 影片上的秒數與搶拍才算數 (改過 = false, 照引擎); "all" = 整份都沒改, 機率也用影片那一份 */
async function asOnVideo(e: AxisEngine, row: AxisRow, doc: AxisDoc) {
  const id = videoIdOf(row), v = id && !doc.enemyEdited ? await e.video(id).catch(() => null) : null, from = v ? docFromVideo(v) : null;
  return !!from && samePlay(from, doc) && (sameDoc(from, doc) ? "all" : true);
}

/** 操作只寫看影片讀到的 (引擎猜的搶拍四成會錯, 一律不用): 跟影片一樣 = 用影片軸那一份 */
function opFromVideo(row: AxisRow, op: AxisOp, same: boolean): AxisOp {
  const id = videoIdOf(row);
  if (!id) return { races: [], ...(op.tail && !row.doc.enemyEdited ? { tail: op.tail } : {}) };
  return (same && readOdds((videoOdds as Record<string, unknown>)[id])?.op) || { races: [] };
}

/** 12/12 以前從影片軸複製的: 跟排軸頁一樣先補影片上的秒數 (敵方照順序插), 不然算出來跟打開那一頁的不一樣 */
async function docToRun(e: AxisEngine, row: AxisRow) {
  const fromVideo = row.doc.script.some((c) => c.vt != null) ? null : videoIdOf(row);
  const v = fromVideo ? await e.video(fromVideo).catch(() => null) : null;
  return v ? withVideoTimes(row.doc, v) : row.doc;
}

export async function GET(req: Request, ctx: { params: Promise<{ op: string }> }) {
  const user = await getSessionUser();
  if (!user) return bad("請先登入", 401);
  const { op } = await ctx.params;
  const url = new URL(req.url);
  try {
    const e = await engine();
    if (op === "stages") return ok(await e.stages(), "private, max-age=300");
    if (op === "videos") return ok(await e.videoIndex(), "private, max-age=300");
    if (op === "stage") {
      const dc = url.searchParams.get("dc"), s = Number(url.searchParams.get("s") ?? 0);
      if (!dc || !Number.isInteger(s) || s < 0 || s > 20) return bad("關卡無效");
      return ok(await e.stage(dc, s), "private, max-age=300");
    }
    if (op === "grid") {
      const id = url.searchParams.get("id") ?? "", b = Number(url.searchParams.get("b") ?? 5), s = url.searchParams.get("s");
      if (!/^\d{6,14}$/.test(id) || !Number.isInteger(b) || b < 1 || b > 10) return bad("拍組或寶數無效");
      if (s != null && !/^[0-5]$/.test(s)) return bad("石盤力量無效");
      return ok(await e.grid(id, b, s == null ? null : Number(s)), "private, max-age=3600");
    }
    if (op === "stats") {
      const id = url.searchParams.get("id"), vid = url.searchParams.get("video");
      if (id) {
        const sb = await createClient();
        const row = await getAxis(sb, id, user.id);
        if (!row) return bad("找不到此排軸", 404);
        const { result } = await runDoc(await docToRun(e, row));
        const out = { stats: damageSplit(result, row.doc.team.length), score: result?.score ?? null, engine: result?.engine ?? null };
        // 引擎換版後分數不一樣 = 直接換 (12/23 使用者:「不用 直接換」); 沒算出分數不寫, 算的期間內容被改過也不寫 (舊分數不可以配到新內容)
        // 引擎還沒換 (沒有屬性): 不要把一樣的東西又寫一次, 那會把算好的機率一起洗掉
        const same = row.engine === out.engine && row.stats && !row.stats.ty && !out.stats?.ty;
        if (row.mine && out.score != null && !same) await saveAxisStats(sb, row.id, out, row.updatedAt);
        return ok(out);
      }
      if (vid && /^[\w:-]{1,80}$/.test(vid)) {
        const v = await e.video(vid);
        const doc = v ? docFromVideo(v) : null;
        if (!doc) return bad("找不到此排軸", 404);
        const { result } = await runDoc(doc);
        return ok({ stats: damageSplit(result, doc.team.length), score: result?.score ?? null, engine: result?.engine ?? null }, "private, max-age=300");
      }
      return bad("缺少 id 或 video");
    }
    if (op === "detail" || op === "copy") {
      const id = url.searchParams.get("id"), vid = url.searchParams.get("video");
      const video = !id && vid && /^[\w:-]{1,80}$/.test(vid) ? await e.video(vid) : null;
      const row = id ? await getAxis(await createClient(), id, user.id) : video ? videoRow(video) : null;
      if (!row) return bad("找不到此排軸", 404);
      if (op === "copy") return ok({ id: row.id, title: row.title, doc: row.doc, videoUrl: row.videoUrl });
      const names = new Map((await loadPairsForClient()).map((p) => [p.pairId, pairName(p)]));
      const moves = await loadMoves();
      return ok({ ...axisDetail(row.doc, (p) => names.get(p), (await loadSkillGear().catch(() => null))?.skills, (m) => moves[m]?.name), passives: gymPassives(row.dcId) });
    }
    if (op === "odds") {
      const sb = await createClient();
      const row = await getAxis(sb, url.searchParams.get("id") ?? "", user.id);
      if (!row?.mine) return bad("找不到此排軸", 404);
      if (row.odds.done) return ok({ done: true, odds: row.odds.odds });
      if (!row.stats) return ok({ off: true }); // 還沒有分數 (那一條先算)
      const free = oddsTurn(user.id);
      if (!free) return ok({ wait: true });
      try {
        const part = oddsPart(row.odds.todo);
        let next: StoredOdds;
        try {
          const doc = await docToRun(e, row), same = await asOnVideo(e, row, doc);
          const video = (videoOdds as Record<string, unknown>)[videoIdOf(row) ?? ""], ready = same === "all" ? readOdds(video) : null;
          if (ready) return ok((await saveAxisOdds(sb, row, ready)) ? { done: true, odds: ready } : { off: true });
          const r = await oddsDoc(doc, { ...part, engine: row.engine }, videoSeconds(!!same, video));
          // 存著的分數是舊引擎的: 等分數換新 (stats 那一條), 不然會配到兩版
          if (r.engine && r.engine !== row.engine) return ok({ off: true });
          if (part.step === "start" && !r.empty && !r.op) return ok({ off: true, all: true }); // 引擎還是沒有搶拍的那一版: 不記
          if (r.op) r.op = opFromVideo(row, r.op, !!same);
          next = foldOdds(row.odds.todo, part, r, row.doc);
        } catch (err) {
          // 引擎停著 / 線上還是沒有這個方法的那一版: 安靜留空, 不記, 這一頁也不再試別份
          if (engineDown(err) || engineLacks(err)) return ok({ off: true, all: true });
          console.error("[排軸機率]", row.id, err);
          next = { none: true };
        }
        if (!(await saveAxisOdds(sb, row, next))) return ok({ off: true }); // 算的期間又存過: 這次不算了, 下次打開首頁再說
        return ok("todo" in next ? { done: false } : { done: true, odds: "none" in next ? null : next });
      } finally {
        free();
      }
    }
    return bad("無此資料", 404);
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
  if (!body) return bad("格式無效");
  try {
    const e = await engine();
    if (op === "team") {
      const team = Array.isArray(body.team) ? (body.team as { id: string; potential?: number | null; grid?: string[] }[]).slice(0, 3) : [];
      if (typeof body.dcId !== "string" || !Number.isInteger(body.stage)) return bad("關卡無效");
      return ok(team.length ? await e.team(body.dcId, body.stage as number, team) : []);
    }
    if (op === "run") {
      const doc = normalizeDoc(body.doc);
      if (!doc) return bad("排軸格式無效");
      // 每一段花多久寫在 Server-Timing (devtools 的 Network → Timing 看得到; 點一招之後卡在哪一段, 量這個)
      const timing: Record<string, number> = { auth };
      const res = ok(await runDoc(doc, timing));
      res.headers.set("server-timing", Object.entries(timing).map(([k, v]) => `${k};dur=${v}`).join(", "));
      return res;
    }
    return bad("無此操作", 404);
  } catch (err) {
    return bad(String((err as Error)?.message ?? err), 502);
  }
}
